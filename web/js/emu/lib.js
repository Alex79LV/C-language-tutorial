/* «Компьютер» вокруг процессора: загрузка программы, библиотека Си, прерывания BIOS и DOS, шаг вперёд и назад.

   Функции библиотеки (printf, strlen…) не имеют машинного кода. У каждой есть адрес в служебной области,
   и когда процессор попадает на него командой call, вместо команды выполняется функция на JavaScript,
   а затем обычный возврат. Поэтому вызов библиотеки в пошаговом режиме — один шаг.
   Так же устроены прерывания 8086: таблица векторов указывает на F000:номер, где стоит «заглушка».
   Программа может записать в таблицу свой обработчик — тогда выполнится он.

   Раскладка памяти:
     8086 — один сегмент 0700h (как программа .COM): 0080h служебная область, 0100h код и данные, стек от FFFEh вниз;
     486  — 0x0100 служебная область, 0x1000 код и данные, затем куча, стек от 0x100000 вниз.
   Наружу: Emu.Machine, Emu.HEADERS (заголовки для компилятора). */
'use strict';
(function (root) {
  const E = root.Emu;
  const { CpuFault } = E;
  const EAX = 0, ECX = 1, EDX = 2, EBX = 3, EBP = 5;
  const CS = 1, SS = 2, DS = 3, ES = 0;

  /** Программе нужен ввод, а его нет: шаг отменяется целиком и повторится, когда ввод появится. */
  class WaitInput extends Error {}
  /** Программа завершилась. */
  class Exit extends Error { constructor(code) { super('exit'); this.code = code; } }

  /* ---------------------------------------------------------------- аргументы функции библиотеки */
  /* Читает аргументы вызова по соглашению cdecl: они лежат в стеке сразу за адресом возврата. */
  class Args {
    constructor(m) {
      this.m = m; this.cpu = m.cpu; this.w = m.cpu.word;
      this.p = this.cpu.sp + this.w;
    }
    raw(n) {
      const a = this.cpu.lin(SS, this.p);
      this.p += Math.ceil(n / this.w) * this.w;
      return this.cpu.rd(a, n);
    }
    uint() { return this.raw(this.w); }
    int() { const v = this.raw(this.w); return this.w === 2 ? (v << 16) >> 16 : v | 0; }
    ulong() { return this.raw(4); }
    long() { return this.raw(4) | 0; }
    double() {
      const lo = this.raw(4), hi = this.raw(4), dv = new DataView(new ArrayBuffer(8));
      dv.setUint32(0, lo, true); dv.setUint32(4, hi, true);
      return dv.getFloat64(0, true);
    }
  }

  /* ---------------------------------------------------------------- библиотека Си */
  const LIB = {};
  const data = (m, p) => m.cpu.lin(DS, p);
  const rb = (m, p) => m.cpu.rd(data(m, p), 1);
  const wb = (m, p, v) => m.cpu.wr(data(m, p), v, 1);
  /** Строка Си по указателю p как массив байтов (без нуля). */
  function cstr(m, p) {
    const out = [];
    for (let c; (c = rb(m, p)) !== 0; p++) { out.push(c); if (out.length > 65535) throw new CpuFault('string is not terminated', 'У строки нет завершающего нуля'); }
    return out;
  }
  /** Печать по формату printf. Возвращает массив байтов. Аргументы читаются из a (Args). */
  function formatC(m, fmt, a) {
    const out = [];
    const enc = new TextEncoder();
    for (let i = 0; i < fmt.length; i++) {
      if (fmt[i] !== 37) { out.push(fmt[i]); continue; }
      i++;
      const f = { minus: false, plus: false, space: false, zero: false, alt: false };
      for (;; i++) {
        const c = fmt[i];
        if (c === 45) f.minus = true; else if (c === 43) f.plus = true; else if (c === 32) f.space = true; else if (c === 48) f.zero = true; else if (c === 35) f.alt = true; else break;
      }
      const number = () => {
        if (fmt[i] === 42) { i++; return a.int(); }
        let n = 0, any = false;
        while (fmt[i] >= 48 && fmt[i] <= 57) { n = n * 10 + fmt[i++] - 48; any = true; }
        return any ? n : null;
      };
      let width = number(), prec = null;
      if (width != null && width < 0) { f.minus = true; width = -width; }
      if (fmt[i] === 46) { i++; prec = number(); if (prec == null) prec = 0; }
      let long = false, half = 0;
      while (fmt[i] === 108 || fmt[i] === 104 || fmt[i] === 122 || fmt[i] === 116) { if (fmt[i] === 108) long = true; if (fmt[i] === 104) half++; i++; }
      const conv = String.fromCharCode(fmt[i]);
      let body, sign = '';
      const digits = (s) => { if (prec != null) { f.zero = false; s = s.padStart(prec, '0'); if (prec === 0 && s === '0') s = ''; } return s; };
      const small = (v, signed) => half === 1 ? (signed ? (v << 16) >> 16 : v & 0xFFFF) : half >= 2 ? (signed ? (v << 24) >> 24 : v & 0xFF) : v;
      switch (conv) {
        case 'd': case 'i': {
          const v = small(long ? a.long() : a.int(), true);
          sign = v < 0 ? '-' : f.plus ? '+' : f.space ? ' ' : '';
          body = digits(String(Math.abs(v)));
          break;
        }
        case 'u': body = digits(String(small(long ? a.ulong() : a.uint(), false))); break;
        case 'x': case 'X': case 'o': {
          const v = small(long ? a.ulong() : a.uint(), false);
          body = digits(v.toString(conv === 'o' ? 8 : 16));
          if (f.alt && v) sign = conv === 'o' ? '0' : '0' + conv;
          if (conv === 'X') body = body.toUpperCase();
          break;
        }
        case 'p': body = a.uint().toString(16).toUpperCase().padStart(m.cpu.word * 2, '0'); break;
        case 'c': body = null; { const s = [a.int() & 255]; pad(s); } break;
        case 's': { let s = cstr(m, a.uint()); if (prec != null) s = s.slice(0, prec); f.zero = false; pad(s); body = null; break; }
        case 'f': case 'g': case 'e': {
          if (m.cpu.bits === 16) throw new CpuFault(`printf: %${conv} is not supported`, 'Вещественные числа в режиме 8086 не поддерживаются');
          const v = a.double(); sign = v < 0 ? '-' : '';
          body = conv === 'f' ? Math.abs(v).toFixed(prec == null ? 6 : prec) : conv === 'e' ? Math.abs(v).toExponential(prec == null ? 6 : prec) : String(Math.abs(v));
          break;
        }
        case '%': out.push(37); continue;
        default: throw new CpuFault(`printf: unknown conversion %${conv}`, `Спецификатор %${conv} не поддерживается`);
      }
      if (body != null) {
        if (f.zero && !f.minus && width != null) body = body.padStart(width - sign.length, '0');
        pad(Array.from(enc.encode(sign + body)));
      }
      function pad(s) {
        const n = Math.max(0, (width || 0) - s.length), sp = new Array(n).fill(32);
        out.push(...(f.minus ? s.concat(sp) : sp.concat(s)));
      }
    }
    return out;
  }
  function writeStr(m, p, bytes) { bytes.forEach((b, i) => wb(m, p + i, b)); wb(m, p + bytes.length, 0); }

  LIB.printf = (m, a) => { const f = cstr(m, a.uint()); const s = formatC(m, f, a); m.write(s); return s.length; };
  LIB.sprintf = (m, a) => { const d = a.uint(), f = cstr(m, a.uint()); const s = formatC(m, f, a); writeStr(m, d, s); return s.length; };
  LIB.puts = (m, a) => { m.write(cstr(m, a.uint()).concat(10)); return 0; };
  LIB.putchar = (m, a) => { const c = a.int() & 255; m.write([c]); return c; };
  LIB.getchar = (m) => m.getc();
  /* Разбор по формату scanf: пробелы, %d %i %u %x %o %c %s %[набор] %n %% с шириной, %ld и %hd.
     src — источник символов: peek() и next(), -1 означает конец. Возвращает число прочитанных значений. */
  function scanC(m, a, f, src) {
    let n = 0;
    const isSpace = (c) => c === 32 || (c >= 9 && c <= 13);
    const skip = () => { while (isSpace(src.peek())) src.next(); };
    for (let i = 0; i < f.length; i++) {
      if (isSpace(f[i])) { skip(); continue; }
      if (f[i] !== 37) { if (src.peek() !== f[i]) return n; src.next(); continue; }
      i++;
      let w = 0, long = false, half = false, star = false;
      if (f[i] === 42) { star = true; i++; }
      while (f[i] >= 48 && f[i] <= 57) w = w * 10 + f[i++] - 48;
      while (f[i] === 108 || f[i] === 104) { if (f[i] === 108) long = true; else half = true; i++; }
      const conv = String.fromCharCode(f[i]);
      if (conv === 'c') {
        const c = src.next();
        if (c < 0) return n || -1;
        if (!star) { wb(m, a.uint(), c); n++; }
        continue;
      }
      let s = '';
      if (conv === 'n') { m.cpu.wr(data(m, a.uint()), src.count || 0, m.cpu.word); continue; }
      if (conv === '[') {                       // набор символов: %[a-z], %[^,]
        let j = i + 1, not = false, set = new Set();
        if (f[j] === 94) { not = true; j++; }
        for (let first = true; f[j] !== 93 || first; j++, first = false) {
          if (j >= f.length) throw new CpuFault('scanf: missing ]', 'В формате нет закрывающей скобки ]');
          if (f[j + 1] === 45 && f[j + 2] !== 93 && f[j + 2] != null) { for (let c = f[j]; c <= f[j + 2]; c++) set.add(c); j += 2; } else set.add(f[j]);
        }
        i = j;
        while (src.peek() >= 0 && set.has(src.peek()) !== not && (!w || s.length < w)) s += String.fromCharCode(src.next());
        if (!s) return n || (src.peek() < 0 ? -1 : 0);
        if (!star) { writeStr(m, a.uint(), Array.from(s, c => c.charCodeAt(0))); n++; }
        continue;
      }
      skip();
      if (conv === '%') { if (src.peek() !== 37) return n; src.next(); continue; }
      if (src.peek() < 0) return n || -1;
      if (conv === 's') {
        while (src.peek() >= 0 && !isSpace(src.peek()) && (!w || s.length < w)) s += String.fromCharCode(src.next());
        if (!star) { writeStr(m, a.uint(), Array.from(s, c => c.charCodeAt(0))); n++; }
        continue;
      }
      let base = conv === 'x' || conv === 'X' ? 16 : conv === 'o' ? 8 : 10;
      const ok = (c) => base === 16 ? /[0-9a-fA-F]/.test(c) : base === 8 ? /[0-7]/.test(c) : /[0-9]/.test(c);
      for (;;) {
        const c = src.peek();
        if (c < 0 || (w && s.length >= w)) break;
        const ch = String.fromCharCode(c);
        if (ok(ch) || (!s && (ch === '-' || ch === '+'))) s += String.fromCharCode(src.next());
        else if ((ch === 'x' || ch === 'X') && /^[-+]?0$/.test(s) && (base === 16 || conv === 'i')) { base = 16; src.next(); }     // 0x1F
        else break;
      }
      if (!/[0-9a-fA-F]/.test(s)) return n;
      if (!star) { m.cpu.wr(data(m, a.uint()), parseInt(s, base), long ? 4 : half ? 2 : m.cpu.word); n++; }
    }
    return n;
  }
  LIB.scanf = (m, a) => scanC(m, a, cstr(m, a.uint()), {
    count: 0,
    next() { this.count++; return m.getc(); },
    peek: () => { const save = m.host.pos, c = m.getc(); m.host.pos = save; return c; },
  });
  LIB.sscanf = (m, a) => {
    const s = cstr(m, a.uint());
    let i = 0;
    return scanC(m, a, cstr(m, a.uint()), { get count() { return i; }, peek: () => i < s.length ? s[i] : -1, next: () => i < s.length ? s[i++] : -1 });
  };
  LIB.strlen = (m, a) => cstr(m, a.uint()).length;
  LIB.strcpy = (m, a) => { const d = a.uint(); writeStr(m, d, cstr(m, a.uint())); return d; };
  LIB.strcat = (m, a) => { const d = a.uint(), s = cstr(m, a.uint()); writeStr(m, d + cstr(m, d).length, s); return d; };
  LIB.strncpy = (m, a) => { const d = a.uint(), s = cstr(m, a.uint()), n = a.uint(); for (let i = 0; i < n; i++) wb(m, d + i, s[i] || 0); return d; };
  const cmpBytes = (x, y, n) => { for (let i = 0; i < n; i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p < q ? -1 : 1; if (!p) return 0; } return 0; };
  LIB.strcmp = (m, a) => cmpBytes(cstr(m, a.uint()), cstr(m, a.uint()), 65536);
  LIB.strncmp = (m, a) => { const x = cstr(m, a.uint()), y = cstr(m, a.uint()); return cmpBytes(x, y, a.uint()); };
  LIB.strchr = (m, a) => { const p = a.uint(), c = a.int() & 255, s = cstr(m, p).concat(0), i = s.indexOf(c); return i < 0 ? 0 : p + i; };
  LIB.memset = (m, a) => { const d = a.uint(), c = a.int(), n = a.uint(); for (let i = 0; i < n; i++) wb(m, d + i, c); return d; };
  LIB.memcpy = (m, a) => { const d = a.uint(), s = a.uint(), n = a.uint(); const b = []; for (let i = 0; i < n; i++) b.push(rb(m, s + i)); b.forEach((v, i) => wb(m, d + i, v)); return d; };
  LIB.memmove = LIB.memcpy;
  LIB.memcmp = (m, a) => { const p = a.uint(), q = a.uint(), n = a.uint(); for (let i = 0; i < n; i++) { const d = rb(m, p + i) - rb(m, q + i); if (d) return d < 0 ? -1 : 1; } return 0; };
  LIB.snprintf = (m, a) => { const d = a.uint(), n = a.uint(), f = cstr(m, a.uint()); const s = formatC(m, f, a); if (n) writeStr(m, d, s.slice(0, n - 1)); return s.length; };
  LIB.strrchr = (m, a) => { const p = a.uint(), c = a.int() & 255, s = cstr(m, p).concat(0), i = s.lastIndexOf(c); return i < 0 ? 0 : p + i; };
  LIB.strstr = (m, a) => { const p = a.uint(), s = cstr(m, p), q = cstr(m, a.uint()); for (let i = 0; i + q.length <= s.length; i++) if (q.every((c, j) => s[i + j] === c)) return p + i; return 0; };
  LIB.strcspn = (m, a) => { const s = cstr(m, a.uint()), r = cstr(m, a.uint()), i = s.findIndex(c => r.includes(c)); return i < 0 ? s.length : i; };
  LIB.strspn = (m, a) => { const s = cstr(m, a.uint()), r = cstr(m, a.uint()), i = s.findIndex(c => !r.includes(c)); return i < 0 ? s.length : i; };
  LIB.strtok = (m, a) => {                   // как в Си, помнит место между вызовами
    let p = a.uint();
    const del = cstr(m, a.uint()).concat(0);
    if (!p) p = m.host.tok;
    if (!p) return 0;
    while (rb(m, p) && del.includes(rb(m, p))) p++;
    if (!rb(m, p)) { m.host.tok = 0; return 0; }
    const start = p;
    while (!del.includes(rb(m, p))) p++;
    if (rb(m, p)) { wb(m, p, 0); m.host.tok = p + 1; } else m.host.tok = 0;
    return start;
  };
  /* Число в начале строки; адрес первого непрочитанного символа пишется по указателю end. */
  const strto = (m, a) => {
    const p = a.uint(), end = a.uint(), base = a.int(), s = String.fromCharCode(...cstr(m, p));
    const re = base === 16 ? /^\s*[-+]?(?:0[xX](?=[0-9a-fA-F]))?[0-9a-fA-F]+/ : base === 0 ? /^\s*[-+]?(?:0[xX][0-9a-fA-F]+|[0-9]+)/ : /^\s*[-+]?[0-9]+/;
    const t = (re.exec(s) || [''])[0], neg = /-/.test(t), body = t.replace(/[-+\s]/g, '');
    let v = 0;
    if (body) v = /^0[xX]/.test(body) ? parseInt(body, 16) : base === 0 && /^0[0-7]+$/.test(body) ? parseInt(body, 8) : parseInt(body, base || 10);
    if (end) m.cpu.wr(data(m, end), p + t.length, m.cpu.word);
    return neg ? -v : v;
  };
  LIB.strtol = (m, a) => Math.max(-2147483648, Math.min(2147483647, strto(m, a)));
  LIB.strtoul = strto;
  LIB.fgets = (m, a) => {
    const d = a.uint(), n = a.int(), s = [];
    while (s.length < n - 1) { const c = m.getc(); if (c < 0) break; s.push(c); if (c === 10) break; }
    if (!s.length) return 0;
    writeStr(m, d, s);
    return d;
  };
  /* fprintf и fputs: первый (у fputs — второй) аргумент — поток. stderr — 2 у встроенного компилятора
     или &_iob[2] у кода gcc; его вывод идёт в консоль, но не в stdout (m.write с err = true). */
  LIB.fprintf = (m, a) => { const f = a.uint(); const s = formatC(m, cstr(m, a.uint()), a); m.write(s, m.isStderr(f)); return s.length; };
  LIB.fputs = (m, a) => { const s = cstr(m, a.uint()); m.write(s, m.isStderr(a.uint())); return 0; };
  LIB.atoi = (m, a) => parseInt(String.fromCharCode(...cstr(m, a.uint())), 10) | 0;
  LIB.abs = (m, a) => Math.abs(a.int());
  LIB.rand = (m) => { m.host.seed = (Math.imul(m.host.seed, 214013) + 2531011) >>> 0; return (m.host.seed >>> 16) & 0x7FFF; };
  LIB.srand = (m, a) => { m.host.seed = a.uint(); return 0; };
  LIB.exit = (m, a) => { throw new Exit(a.int()); };
  LIB.abort = () => { throw new Exit(3); };
  LIB.malloc = (m, a) => m.malloc(a.uint());
  LIB.calloc = (m, a) => { const n = a.uint() * a.uint(), p = m.malloc(n); if (p) for (let i = 0; i < n; i++) wb(m, p + i, 0); return p; };
  LIB.realloc = (m, a) => { const p = a.uint(), n = a.uint(), q = m.malloc(n); if (p && q) for (let i = 0; i < Math.min(n, m.host.blocks.get(p) || 0); i++) wb(m, q + i, rb(m, p + i)); return q; };
  LIB.free = () => 0;
  const ctype = (f) => (m, a) => { const c = a.int(); return c >= 0 && f(String.fromCharCode(c)) ? 1 : 0; };
  LIB.isdigit = ctype(c => /[0-9]/.test(c)); LIB.isalpha = ctype(c => /[A-Za-z]/.test(c)); LIB.isalnum = ctype(c => /[A-Za-z0-9]/.test(c));
  LIB.isspace = ctype(c => /[ \t\n\v\f\r]/.test(c)); LIB.isupper = ctype(c => /[A-Z]/.test(c)); LIB.islower = ctype(c => /[a-z]/.test(c));
  LIB.ispunct = ctype(c => /[!-\/:-@\[-`{-~]/.test(c)); LIB.isxdigit = ctype(c => /[0-9a-fA-F]/.test(c)); LIB.isprint = ctype(c => /[ -~]/.test(c));
  LIB.toupper = (m, a) => { const c = a.int(); return c >= 97 && c <= 122 ? c - 32 : c; };
  LIB.tolower = (m, a) => { const c = a.int(); return c >= 65 && c <= 90 ? c + 32 : c; };
  LIB.__chkstk_ms = () => 0;               // проверка стека перед большим кадром: ничего не меняет
  LIB.__main = () => 0;                      // gcc вызывает её в начале main; в настоящей программе она готовит библиотеку
  /* 32-битная арифметика для 8086: настоящие компиляторы тоже вызывают для неё служебные функции. */
  const LONG = { _lmul: (x, y) => Math.imul(x, y), _ldiv: (x, y) => x / y, _lmod: (x, y) => x % y };
  for (const k in LONG) LIB[k] = (m, a) => { const x = a.long(), y = a.long(); if (!y && k !== '_lmul') throw new CpuFault('divide error: division by zero', 'Деление на ноль'); return Math.trunc(LONG[k](x, y)) | 0; };
  LIB._uldiv = (m, a) => { const x = a.ulong(), y = a.ulong(); if (!y) throw new CpuFault('divide error: division by zero', 'Деление на ноль'); return Math.floor(x / y); };
  LIB._ulmod = (m, a) => { const x = a.ulong(), y = a.ulong(); if (!y) throw new CpuFault('divide error: division by zero', 'Деление на ноль'); return x % y; };
  const RETURNS_LONG = new Set(['_lmul', '_ldiv', '_lmod', '_uldiv', '_ulmod', 'strtol', 'strtoul']);
  /* Служебные функции gcc, которые обязаны сохранить все регистры, в том числе EAX. */
  const KEEPS_REGS = new Set(['__chkstk_ms', '__main']);
  const NAMES = Object.keys(LIB);
  E.LIB = LIB;

  /* ---------------------------------------------------------------- заголовки для компилятора */
  const COMMON = `
typedef unsigned int size_t;
#define NULL ((void*)0)
`;
  /** Заголовки Си для процессора с bits-битным int. Объявлено только то, что есть в LIB. */
  E.headers = function (bits) {
    const i32 = bits === 16 ? 'long' : 'int';
    const texts = {
      'stdio.h': COMMON + `#define EOF (-1)
int printf(const char *fmt, ...); int sprintf(char *s, const char *fmt, ...); int puts(const char *s); int putchar(int c);
int getchar(void); int scanf(const char *fmt, ...); int sscanf(const char *s, const char *fmt, ...);
int fprintf(void *file, const char *fmt, ...); int snprintf(char *s, size_t n, const char *fmt, ...);
#define stdin ((void*)0)
#define stdout ((void*)1)
#define stderr ((void*)2)
char *fgets(char *s, int n, void *file); int fputs(const char *s, void *file);
`,
      'stdlib.h': COMMON + `#define EXIT_SUCCESS 0
#define EXIT_FAILURE 1
#define RAND_MAX 32767
int atoi(const char *s); long strtol(const char *s, char **end, int base); unsigned long strtoul(const char *s, char **end, int base); int abs(int x); int rand(void); void srand(unsigned int seed); void exit(int code); void abort(void);
void *malloc(size_t n); void *calloc(size_t n, size_t size); void *realloc(void *p, size_t n); void free(void *p);
`,
      'string.h': COMMON + `size_t strlen(const char *s); char *strcpy(char *d, const char *s); char *strcat(char *d, const char *s);
char *strncpy(char *d, const char *s, size_t n); int strcmp(const char *a, const char *b); int strncmp(const char *a, const char *b, size_t n);
char *strchr(const char *s, int c); char *strrchr(const char *s, int c); char *strstr(const char *s, const char *t); char *strtok(char *s, const char *d);
size_t strcspn(const char *s, const char *r); size_t strspn(const char *s, const char *r); void *memset(void *p, int c, size_t n); void *memcpy(void *d, const void *s, size_t n);
void *memmove(void *d, const void *s, size_t n); int memcmp(const void *a, const void *b, size_t n);
`,
      'ctype.h': `int isdigit(int c); int isalpha(int c); int isalnum(int c); int isspace(int c); int isupper(int c); int islower(int c);
int ispunct(int c); int isxdigit(int c); int isprint(int c); int toupper(int c); int tolower(int c);
`,
      'stddef.h': COMMON + 'typedef int ptrdiff_t;\n#define offsetof(t, f) __builtin_offsetof(t, f)\n',
      'stdbool.h': '#define bool _Bool\n#define true 1\n#define false 0\n',
      'limits.h': `#define CHAR_BIT 8
#define SCHAR_MIN (-128)
#define SCHAR_MAX 127
#define UCHAR_MAX 255
#define CHAR_MIN (-128)
#define CHAR_MAX 127
#define SHRT_MIN (-32767-1)
#define SHRT_MAX 32767
#define USHRT_MAX 65535
` + (bits === 16 ? '#define INT_MIN (-32767-1)\n#define INT_MAX 32767\n#define UINT_MAX 65535U\n' : '#define INT_MIN (-2147483647-1)\n#define INT_MAX 2147483647\n#define UINT_MAX 4294967295U\n')
        + '#define LONG_MIN (-2147483647L-1)\n#define LONG_MAX 2147483647L\n#define ULONG_MAX 4294967295UL\n',
      'stdint.h': `typedef signed char int8_t; typedef unsigned char uint8_t; typedef short int16_t; typedef unsigned short uint16_t;
typedef ${i32} int32_t; typedef unsigned ${i32} uint32_t; typedef int intptr_t; typedef unsigned int uintptr_t;
typedef signed char int_fast8_t; typedef unsigned char uint_fast8_t;
#define INT8_MIN (-128)
#define INT8_MAX 127
#define UINT8_MAX 255
#define INT16_MIN (-32767-1)
#define INT16_MAX 32767
#define UINT16_MAX 65535
#define INT32_MIN (-2147483647L-1)
#define INT32_MAX 2147483647L
#define UINT32_MAX 4294967295UL
#define UINT32_C(x) (x ## UL)
#define INT32_C(x) (x ## L)
`,
      'stdarg.h': `typedef char *va_list;
#define __slot(t) ((sizeof(t) + sizeof(int) - 1) & ~(sizeof(int) - 1))
#define va_start(ap, last) ((ap) = (char *)&(last) + __slot(last))
#define va_arg(ap, t) (*(t *)(((ap) += __slot(t)) - __slot(t)))
#define va_end(ap) ((void)0)
`,
    };
    return Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, { text }]));
  };

  /* ---------------------------------------------------------------- прерывания BIOS и DOS */
  const ax = (c) => c.getReg(EAX, 2);
  const setAL = (c, v) => c.setReg(0, v, 1);
  const ah = (c) => c.getReg(4, 1);
  const unsupported = (n, f) => new CpuFault(`INT ${E.hex(n, 2)}h function ${E.hex(f, 2)}h is not supported`, 'Эту функцию прерывания эмулятор не поддерживает');
  const INTS = {
    /* Видео: вывод символов. Режимы, курсор и прокрутка принимаются, но экран — обычная консоль. */
    0x10: (m, c) => {
      switch (ah(c)) {
        case 0x0E: m.write([c.getReg(0, 1)]); return;
        case 0x09: case 0x0A: m.write(new Array(c.getReg(ECX, 2)).fill(c.getReg(0, 1))); return;
        case 0x13: { const n = c.getReg(ECX, 2), p = c.getReg(EBP, 2), b = []; for (let i = 0; i < n; i++) b.push(c.rd(c.lin(ES, p + i), 1)); m.write(b); return; }
        case 0x00: case 0x01: case 0x02: case 0x05: case 0x06: case 0x07: case 0x0B: return;
        case 0x03: c.setReg(EDX, 0, 2); return;
        case 0x0F: c.setReg(EAX, 0x5003, 2); return;
      }
      throw unsupported(0x10, ah(c));
    },
    0x11: (m, c) => c.setReg(EAX, 0x21, 2),
    0x12: (m, c) => c.setReg(EAX, 640, 2),
    0x16: (m, c) => {
      switch (ah(c)) {
        case 0x00: case 0x10: c.setReg(EAX, m.key(), 2); return;
        case 0x01: case 0x11: c.flags.zf = m.hasInput() ? 0 : 1; if (m.hasInput()) setAL(c, m.host.input[m.host.pos]); return;
      }
      throw unsupported(0x16, ah(c));
    },
    0x1A: (m, c) => { const t = Math.floor(m.cpu.steps / 50); c.setReg(ECX, t >> 16, 2); c.setReg(EDX, t, 2); setAL(c, 0); },
    0x20: () => { throw new Exit(0); },
    0x21: (m, c) => {
      const dsdx = () => c.getReg(EDX, 2);
      switch (ah(c)) {
        case 0x01: { const k = m.key() & 255; m.write([k]); setAL(c, k); return; }
        case 0x02: m.write([c.getReg(EDX, 1)]); setAL(c, c.getReg(EDX, 1)); return;
        case 0x06: if (c.getReg(EDX, 1) === 0xFF) { c.flags.zf = m.hasInput() ? 0 : 1; if (m.hasInput()) setAL(c, m.key()); } else m.write([c.getReg(EDX, 1)]); return;
        case 0x07: case 0x08: setAL(c, m.key()); return;
        case 0x09: {
          const b = [];
          for (let p = dsdx(); ; p++) { const v = c.rd(c.lin(DS, p), 1); if (v === 0x24) break; b.push(v); if (b.length > 65535) throw new CpuFault("string has no '$' terminator", 'Строка для функции 09h должна кончаться символом $'); }
          m.write(b); setAL(c, 0x24);
          return;
        }
        case 0x0A: {
          const p = dsdx(), max = c.rd(c.lin(DS, p), 1), b = [];
          for (;;) { const k = m.key() & 255; if (k === 13) break; if (b.length < max - 1) { b.push(k); m.write([k]); } }
          c.wr(c.lin(DS, p + 1), b.length, 1);
          b.concat(13).forEach((v, i) => c.wr(c.lin(DS, p + 2 + i), v, 1));
          return;
        }
        case 0x0B: setAL(c, m.hasInput() ? 0xFF : 0); return;
        case 0x25: c.wr(c.getReg(0, 1) * 4, dsdx(), 2); c.wr(c.getReg(0, 1) * 4 + 2, c.seg[DS], 2); return;
        case 0x35: c.setReg(EBX, c.rd(c.getReg(0, 1) * 4, 2), 2); c.seg[ES] = c.rd(c.getReg(0, 1) * 4 + 2, 2); return;
        case 0x2A: { const d = new Date(); c.setReg(ECX, d.getFullYear(), 2); c.setReg(EDX, ((d.getMonth() + 1) << 8) | d.getDate(), 2); setAL(c, d.getDay()); return; }
        case 0x2C: { const d = new Date(); c.setReg(ECX, (d.getHours() << 8) | d.getMinutes(), 2); c.setReg(EDX, d.getSeconds() << 8, 2); return; }
        case 0x30: c.setReg(EAX, 5, 2); return;
        case 0x00: throw new Exit(0);
        case 0x4C: throw new Exit(c.getReg(0, 1));
      }
      throw unsupported(0x21, ah(c));
    },
  };
  E.INTS = INTS;

  /* ---------------------------------------------------------------- машина */
  const HISTORY = 20000;           // сколько шагов можно отменить

  class Machine {
    /**
     * asmText — программа на ассемблере. opt: { model, stdin, onOutput }.
     * Исключение AsmError — текст не собрался.
     */
    constructor(asmText, opt) {
      this.model = opt.model;
      const bits = opt.model === '8086' ? 16 : 32;
      const stub = bits === 16 ? 0x80 : 0x100;
      const external = (name) => {
        const n = name.replace(/^_/, '');
        const i = NAMES.indexOf(n in LIB ? n : name);
        return i < 0 ? null : stub + i;
      };
      this.prog = E.assemble(asmText, { model: opt.model, external });
      this.external = external;
      this.stub = stub;
      this.bits = bits;
      this.reset(opt.stdin || '');
    }
    /** Загружает программу заново: память, регистры, ввод и вывод — как при запуске. */
    reset(stdin) {
      const c = this.cpu = new E.Cpu(this.model), prog = this.prog;
      this.host = { pos: 0, input: Array.from(new TextEncoder().encode(stdin)), eof: false, seed: 1, tok: 0, heap: 0, blocks: new Map() };
      this.output = [];                           // консоль: stdout и stderr вперемешку, как на экране
      this.stdout = [];                           // только stdout — его сравнивают тесты
      this.iob = prog.symbols && prog.symbols.has('__iob') ? prog.symbols.get('__iob') : null;   // только у кода gcc
      this.history = [];
      this.state = 'ready';                       // ready | waiting | done | fault | halted
      this.exitCode = null; this.fault = null;
      const SEGMENT = 0x0700;
      const base = this.bits === 16 ? SEGMENT * 16 : 0;
      c.mem.set(prog.bytes, base + prog.origin);
      if (this.bits === 16) {
        c.seg.fill(SEGMENT, 0, 4);
        c.mem[base] = 0xCD; c.mem[base + 1] = 0x20;   // как в DOS: ret из программы попадает на int 20h
        for (let n = 0; n < 256; n++) { c.mem[n * 4] = n; c.mem[n * 4 + 2] = 0x00; c.mem[n * 4 + 3] = 0xF0; }
        for (let n = 0; n < 256; n++) c.hooks.set(0xF0000 + n, (cpu) => this.bios(n, cpu));
        c.sp = 0xFFFE;
        this.stackTop = 0xFFFE;
        c.ip = prog.entry != null ? prog.entry : prog.origin;
        c.regs[ECX] = prog.bytes.length;
      } else {
        c.seg.set([0x2B, 0x23, 0x2B, 0x2B, 0x2B, 0x2B]);
        c.sp = 0x100000;
        c.ip = prog.entry != null ? prog.entry : prog.origin;
        const exitStub = 0xF0;
        c.hooks.set(exitStub, (cpu) => { throw new Exit(cpu.regs[EAX] | 0); });
        c.push(exitStub);
        this.stackTop = 0x100000 - 4;
      }
      NAMES.forEach((n, i) => c.hooks.set(base + this.stub + i, (cpu) => this.library(n, cpu)));
      this.host.heap = (prog.end + 31) & ~15;
      c.journal = null;
    }
    /** Выполняет функцию библиотеки и возвращается из неё, как это сделала бы команда ret. */
    library(name, cpu) {
      const r = LIB[name](this, new Args(this)) || 0;
      if (!KEEPS_REGS.has(name)) cpu.setReg(EAX, r, cpu.word);
      if (RETURNS_LONG.has(name) && cpu.word === 2) cpu.setReg(EDX, r >>> 16, 2);
      cpu.jump(cpu.pop());
    }
    /** Прерывание BIOS или DOS номер n: снимает со стека адрес возврата и флаги, затем выполняет функцию. */
    bios(n, cpu) {
      const ip = cpu.pop(), cs = cpu.pop(), fl = cpu.pop();
      cpu.setFlags(fl);
      cpu.seg[CS] = cs; cpu.jump(ip);
      if (!INTS[n]) throw new CpuFault(`interrupt ${E.hex(n, 2)}h has no handler`, n === 0 ? 'Деление на ноль' : 'У этого прерывания нет обработчика');
      INTS[n](this, cpu);
    }
    /** Пишет байты в консоль; если err не задан — ещё и в stdout. Слишком много вывода — CpuFault. */
    write(bytes, err) {
      for (const b of bytes) this.output.push(b);
      if (!err) for (const b of bytes) this.stdout.push(b);
      if (this.output.length > 200000) throw new CpuFault('too much output', 'Слишком много вывода: похоже на бесконечный цикл');
    }
    /** true, если f — поток stderr: 2 у встроенного компилятора, &_iob[2] (FILE msvcrt — 32 байта) у кода gcc. */
    isStderr(f) { return f === 2 || (this.iob !== null && f === this.iob + 64); }
    /** Следующий байт ввода; -1 — конец ввода. Без данных шаг откладывается. */
    getc() {
      const h = this.host;
      if (h.pos < h.input.length) return h.input[h.pos++];
      if (h.eof) {
        // _flag — поле со смещением 12 в FILE msvcrt, _IOEOF = 0x10. Запись через wr8 попадает в журнал шага.
        if (this.iob !== null) this.cpu.wr8(this.iob + 12, this.cpu.mem[this.iob + 12] | 0x10);
        return -1;
      }
      throw new WaitInput();
    }
    /** Клавиша для DOS и BIOS: конец строки превращается в код клавиши Enter (13). */
    key() { const c = this.getc(); return c === 10 ? 0x1C0D : c < 0 ? 0x1A : c; }
    hasInput() { return this.host.pos < this.host.input.length; }
    malloc(n) {
      const h = this.host, p = h.heap, size = Math.max(16, (n + 15) & ~15);
      if (p + size > this.cpu.sp - 1024) return 0;
      h.heap += size; h.blocks.set(p, n);
      return p;
    }
    /** Только stdout текстом — для сравнения с машиной и gcc. */
    stdoutText() { return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(this.stdout)).replace(/\r\n?/g, '\n'); }
    /** Вывод программы в консоль текстом (stdout и stderr). */
    text() { return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(this.output)).replace(/\r\n?/g, '\n'); }
    /** Добавляет ввод и снимает ожидание. */
    feed(text) { this.host.input.push(...new TextEncoder().encode(text)); if (this.state === 'waiting') this.state = 'ready'; }
    feedEof() { this.host.eof = true; if (this.state === 'waiting') this.state = 'ready'; }

    /**
     * Один шаг. record:true сохраняет его для шага назад. Возвращает true, если можно продолжать.
     * Ошибки процессора не выбрасываются: машина переходит в состояние fault.
     */
    step(record) {
      if (this.state !== 'ready') return false;
      const c = this.cpu, st = c.save();
      const h = this.host, host = { pos: h.pos, seed: h.seed, tok: h.tok, heap: h.heap, out: this.output.length, out1: this.stdout.length };
      c.journal = [];
      try {
        c.step();
        if (c.halted) this.state = 'halted';
      } catch (e) {
        if (e instanceof WaitInput) {
          this.undo({ st, journal: c.journal, host });
          c.journal = null;
          this.state = 'waiting';
          return false;
        }
        if (e instanceof Exit) { this.state = 'done'; this.exitCode = e.code; }
        else if (e instanceof CpuFault) { this.state = 'fault'; this.fault = e; }
        else { c.journal = null; throw e; }
      }
      if (record) {
        this.history.push({ st, journal: c.journal, host });
        if (this.history.length > HISTORY) this.history.splice(0, HISTORY / 4);
      }
      c.journal = null;
      return this.state === 'ready';
    }
    undo(rec) {
      this.cpu.restore(rec.st, rec.journal);
      const h = this.host;
      h.pos = rec.host.pos; h.seed = rec.host.seed; h.tok = rec.host.tok; h.heap = rec.host.heap;
      this.output.length = rec.host.out;
      this.stdout.length = rec.host.out1;
    }
    /** Шаг назад. false — отменять нечего. */
    back() {
      const rec = this.history.pop();
      if (!rec) return false;
      this.undo(rec);
      this.state = 'ready'; this.exitCode = null; this.fault = null;
      return true;
    }
  }
  E.Machine = Machine;

  /* Начало программы для ассемблера, полученного от gcc: вызов main(argc, argv) и выход.
     __imp___iob — таблица потоков библиотеки Windows: по ней gcc находит stdin и stdout. */
  E.GCC_START = ['\t.entry _start', '_start:', '\tpush\tOFFSET FLAT:__argv', '\tpush\t1', '\tcall\t_main', '\tpush\teax', '\tcall\t_exit',
    '\t.data', '__argv:', '\t.long LCprog, 0', 'LCprog:', '\t.ascii "prog\\0"', '\t.align 4', '__imp___iob:', '\t.long __iob', '__iob:', '\t.space 96', '\t.text', ''].join('\n');
})(typeof window !== 'undefined' ? window : globalThis);
