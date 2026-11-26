/* Компилятор Си -> ассемблер (синтаксис Intel) для вкладки Emulator.

   Разбор и проверку типов делает тот же код, что и в учебной машине (CVM.preprocess, CVM.parse), здесь только
   порождение команд. Код нарочно простой и без оптимизаций: каждая конструкция Си узнаётся в листинге.

   Соглашения:
     - значение выражения оказывается в EAX (486) или AX (8086); long на 8086 — в паре DX:AX;
     - char и short после загрузки расширены до int;
     - адрес вычисляемого объекта — в EAX/EDX (486) или BX, SI (8086);
     - вызовы cdecl: аргументы в стеке справа налево, стек чистит вызывающий; кадр адресуется через EBP/BP;
     - структура передаётся копией в стеке, а возвращается через скрытый указатель — первый аргумент.
   На 8086 int и указатель — 2 байта, long — 4. Нет: float и double, long long, битовых полей, массивов
   переменной длины. Для них выдаётся ошибка компиляции с подсказкой.
   Наружу: Emu.compileC(src, model) -> { asm, warnings, funcs, globals }. */
'use strict';
(function (root) {
  const E = root.Emu, C = root.CVM;
  const { T, unq, isInt, isPtr, isScalar, CError } = C;

  const INV = { e: 'ne', ne: 'e', l: 'ge', ge: 'l', g: 'le', le: 'g', b: 'ae', ae: 'b', a: 'be', be: 'a' };
  const CMP_S = { '==': 'e', '!=': 'ne', '<': 'l', '>': 'g', '<=': 'le', '>=': 'ge' };
  const CMP_U = { '==': 'e', '!=': 'ne', '<': 'b', '>': 'a', '<=': 'be', '>=': 'ae' };
  const SIMPLE_OPS = { '+': 'add', '-': 'sub', '&': 'and', '|': 'or', '^': 'xor' };
  const PTR = { 1: 'BYTE PTR ', 2: 'WORD PTR ', 4: 'DWORD PTR ' };

  const decay = (t) => { const u = unq(t); return u.kind === 'array' ? C.ptr(u.of) : u.kind === 'func' ? C.ptr(u) : u; };
  const isStruct = (t) => ['struct', 'union'].includes(unq(t).kind);
  const isAgg = (t) => isStruct(t) || unq(t).kind === 'array';
  /** Ошибка «компилятор этого не умеет»; node нужен для номера строки. */
  function unsup(node, what, ru) {
    throw new CError(`${what} is not supported by the built-in compiler\n${ru}. Встроенный компилятор этого не умеет`, node && node.line || 1, node && node.col || 1);
  }
  /** Приводит число к диапазону целого типа. */
  function wrap(v, t) {
    const u = C.intOf(t), n = BigInt(Math.trunc(Number(v)));
    if (u === T.bool) return n === 0n ? 0 : 1;
    const bits = (u.size || 4) * 8;
    return Number(u.kind === 'int' && u.signed ? BigInt.asIntN(bits, n) : BigInt.asUintN(bits, n));
  }
  const log2 = (v) => { const n = Math.log2(v); return Number.isInteger(n) ? n : -1; };

  class Gen {
    constructor(prog, model) {
      this.prog = prog;
      this.W = model === '8086' ? 2 : 4;
      const r = this.W === 2 ? { A: 'ax', C: 'cx', D: 'dx', BP: 'bp', SP: 'sp' } : { A: 'eax', C: 'ecx', D: 'edx', BP: 'ebp', SP: 'esp' };
      Object.assign(this, r);
      this.out = [];            // строки текущей функции
      this.labels = 0;
      this.labelOf = new Map(); // символ -> метка в ассемблере
      this.funcs = [];
      this.globals = [];
      this.line = 0;
      this.statics = 0;
    }
    /* -------- печать */
    i(text, comment) { this.out.push('\t' + text.replace(' ', '\t') + (comment ? '\t; ' + comment : '')); }
    lab(name) { this.out.push(name + ':'); }
    newLabel() { return 'L' + (++this.labels); }
    /** Отмечает, что дальше идёт код строки Си. */
    loc(line) { if (line && line !== this.line) { this.line = line; this.out.push(`\t.loc 1 ${line} 0`); } }
    off(sym) { return 'OFFSET FLAT:' + sym; }

    /* -------- типы и константы */
    checkType(t, node) {
      const u = unq(t);
      if (u.kind === 'float') unsup(node, `type '${C.typeName(u)}'`, 'Вещественные типы float и double');
      if (u === T.llong || u === T.ullong) unsup(node, `type '${C.typeName(u)}'`, 'Тип long long');
    }
    /** Размер значения типа в регистрах: 1, 2, 4. */
    sz(t) { const u = unq(t); return u.kind === 'enum' ? T.int.size : u.kind === 'ptr' || u.kind === 'array' || u.kind === 'func' ? this.W : u.size; }
    signed(t) { const u = unq(t); return u.kind === 'int' ? u.signed : u.kind === 'enum'; }
    isLong(t) { return this.W === 2 && this.sz(t) === 4 && isScalar(decay(t)); }
    /** Значение целой константы или null, если выражение не константа. */
    fold(e) {
      switch (e.k) {
        case 'num':
          if (unq(e.type).kind === 'float' || typeof e.v === 'bigint') return null;
          return e.v;
        case 'cast': { if (!isInt(e.type) && !isPtr(e.type)) return null; const v = this.fold(e.e); return v == null ? null : isPtr(e.type) ? v : wrap(v, e.type); }
        case 'un': {
          if (e.op === '*' || !isInt(e.type)) return null;
          const v = this.fold(e.e);
          if (v == null) return null;
          return wrap(e.op === '-' ? -v : e.op === '~' ? ~v : e.op === '!' ? (v ? 0 : 1) : v, e.type);
        }
        case 'bin': {
          if (!e.ct || e.scale || e.pdiff || !isInt(e.ct) || isPtr(decay(e.l.type))) return null;
          let a = this.fold(e.l), b = this.fold(e.r);
          if (a == null || b == null) return null;
          a = wrap(a, e.ct); if (e.op !== '<<' && e.op !== '>>') b = wrap(b, e.ct);
          switch (e.op) {
            case '+': return wrap(a + b, e.type); case '-': return wrap(a - b, e.type);
            case '*': return wrap(BigInt(a) * BigInt(b), e.type);
            case '/': return b ? wrap(Math.trunc(a / b), e.type) : null; case '%': return b ? wrap(a % b, e.type) : null;
            case '&': return wrap(BigInt(a) & BigInt(b), e.type); case '|': return wrap(BigInt(a) | BigInt(b), e.type); case '^': return wrap(BigInt(a) ^ BigInt(b), e.type);
            case '<<': return wrap(BigInt(a) << BigInt(b), e.type); case '>>': return wrap(BigInt(a) >> BigInt(b), e.type);
            case '<': return a < b ? 1 : 0; case '>': return a > b ? 1 : 0; case '<=': return a <= b ? 1 : 0; case '>=': return a >= b ? 1 : 0;
            case '==': return a === b ? 1 : 0; case '!=': return a !== b ? 1 : 0;
          }
          return null;
        }
      }
      return null;
    }

    /* -------- адреса
       Режим адресации: { regs, sym, disp, cm }: [sym + regs + disp]; cm — имя переменной для комментария.
       direct:true — адрес известен без вычислений (кадр или глобальная переменная). */
    ref(m, size, extra) {
      const d = m.disp + (extra || 0);
      let s = m.sym || '';
      if (m.regs) s += (s ? '+' : '') + m.regs;
      if (d || !s) s += d < 0 ? String(d) : (s ? '+' : '') + d;
      return (PTR[size] || '') + '[' + s + ']';
    }
    /** Режим адресации без порождения кода или null. */
    directMode(e) {
      switch (e.k) {
        case 'tmp': return { regs: this.BP, sym: null, disp: e.off, direct: true };
        case 'id': {
          const s = e.sym;
          if (s.kind === 'func') return null;
          if (this.offs.has(s)) return { regs: this.BP, sym: null, disp: this.offs.get(s), cm: s.name, direct: true };
          return { regs: '', sym: this.symLabel(s), disp: 0, cm: s.name, direct: true };
        }
        case 'mem': {
          if (e.arrow) return null;
          const m = this.directMode(e.e);
          return m && Object.assign({}, m, { disp: m.disp + e.offset, cm: m.cm && m.cm + '.' + e.field.name });
        }
        case 'idx': {
          if (unq(e.a.type).kind !== 'array') return null;
          const c = this.fold(e.i), m = c == null ? null : this.directMode(e.a);
          return m && Object.assign({}, m, { disp: m.disp + c * this.scale(e), cm: m.cm && `${m.cm}[${c}]` });
        }
        case 'str': return { regs: '', sym: this.strLabel(e.lit), disp: 0, direct: true };
      }
      return null;
    }
    scale(e) { if (typeof e.scale !== 'number') unsup(e, 'variable length array', 'Массив переменной длины'); return e.scale; }
    symLabel(s) {
      let l = this.labelOf.get(s);
      if (!l) { l = '_' + s.name; this.labelOf.set(s, l); }
      return l;
    }
    strLabel(lit) { return 'LC' + lit.id; }
    /** Переменная-указатель, которую можно прямо загрузить в адресный регистр. */
    simplePtr(e) {
      while (e.k === 'cast' && isPtr(e.type) && isPtr(decay(e.e.type)) && unq(e.e.type).kind === 'ptr') e = e.e;
      return unq(e.type).kind === 'ptr' ? this.directMode(e) : null;
    }
    /** Режим «через простой указатель»: *p, p->x, p[3]. Не трогает EAX/AX. null — так нельзя. */
    cheapMode(e) {
      let p = null, disp = 0;
      if (e.k === 'un' && e.op === '*') p = e.e;
      else if (e.k === 'mem' && e.arrow) { p = e.e; disp = e.offset; }
      else if (e.k === 'idx' && unq(e.a.type).kind === 'ptr') { const c = this.fold(e.i); if (c == null) return null; p = e.a; disp = c * this.scale(e); }
      if (!p) return null;
      const m = this.simplePtr(p);
      if (!m) return null;
      const r = this.W === 4 ? 'edx' : 'bx';
      return () => { this.i(`mov ${r}, ${this.ref(m, this.W)}`, m.cm); return { regs: r, sym: null, disp }; };
    }
    /** Режим адресации lvalue. Может породить код; портит EAX, EDX (486) или AX, BX, SI (8086). */
    lval(e) {
      const d = this.directMode(e);
      if (d) return d;
      switch (e.k) {
        case 'un': return this.ptrMode(e.e);
        case 'mem': {
          if (e.field.isBitfield) unsup(e, 'bit-field', 'Битовые поля');
          let m;
          if (e.arrow) m = this.ptrMode(e.e);
          else if (['id', 'idx', 'mem', 'un', 'str', 'complit'].includes(e.e.k)) m = this.lval(e.e);
          else { this.gen(e.e); m = this.regMode(); }
          return Object.assign({}, m, { disp: m.disp + e.offset, direct: false, cm: null });
        }
        case 'idx': return this.idxMode(e);
        case 'complit': return this.complit(e);
        default: this.gen(e); return this.regMode();
      }
    }
    /** Адрес из EAX/AX в режим адресации. */
    regMode() {
      if (this.W === 4) return { regs: 'eax', sym: null, disp: 0 };
      this.i('mov bx, ax');
      return { regs: 'bx', sym: null, disp: 0 };
    }
    /** Режим адресации объекта, на который указывает выражение-указатель e. */
    ptrMode(e) {
      if (unq(e.type).kind === 'array') return this.lval(e);
      if (e.k === 'addr' && !(e.e.k === 'id' && e.e.sym.kind === 'func')) return this.lval(e.e);
      if (e.k === 'cast' && isPtr(e.type) && isPtr(decay(e.e.type))) return this.ptrMode(e.e);
      if (e.k === 'bin' && e.scale && (e.op === '+' || e.op === '-') && isPtr(decay(e.l.type))) {
        const c = this.fold(e.r);
        if (c != null) { const m = this.ptrMode(e.l); return Object.assign({}, m, { disp: m.disp + (e.op === '+' ? c : -c) * this.scale(e), direct: false, cm: null }); }
      }
      const m = this.simplePtr(e);
      if (m) {
        const r = this.W === 4 ? 'eax' : 'bx';
        this.i(`mov ${r}, ${this.ref(m, this.W)}`, m.cm);
        return { regs: r, sym: null, disp: 0 };
      }
      this.gen(e);
      return this.regMode();
    }
    /** Умножает A на scale (шаг указателя). */
    scaleA(n) {
      if (n === 1) return;
      const k = log2(n);
      if (this.W === 4) { if (k > 0) this.i(`shl eax, ${k}`); else this.i(`imul eax, eax, ${n}`); return; }
      if (k === 1 || k === 2) { for (let j = 0; j < k; j++) this.i('shl ax, 1'); } else if (k > 0) { this.i(`mov cl, ${k}`); this.i('shl ax, cl'); } else { this.i(`mov cx, ${n}`); this.i('mul cx'); }
    }
    idxMode(e) {
      const n = this.scale(e), c = this.fold(e.i);
      if (c != null) { const m = this.ptrMode(e.a); return Object.assign({}, m, { disp: m.disp + c * n, direct: false, cm: null }); }
      const index = () => { this.gen(e.i); this.conv(e.i.type, T.int); };
      const easy = this.W === 4 && [1, 2, 4, 8].includes(n);
      const arr = unq(e.a.type).kind === 'array' ? this.directMode(e.a) : null;
      if (arr) {
        index();
        if (this.W === 4) {
          if (!easy) this.scaleA(n);
          const r = easy && n > 1 ? `eax*${n}` : 'eax';
          return { regs: arr.regs ? arr.regs + '+' + r : r, sym: arr.sym, disp: arr.disp, cm: arr.cm && arr.cm + '[]' };
        }
        this.scaleA(n);
        if (arr.regs) { this.i('mov si, ax'); return { regs: 'bp+si', sym: null, disp: arr.disp, cm: arr.cm && arr.cm + '[]' }; }
        this.i('mov bx, ax');
        return { regs: 'bx', sym: arr.sym, disp: arr.disp, cm: arr.cm && arr.cm + '[]' };
      }
      const p = this.simplePtr(e.a);
      if (p) {
        index();
        if (!easy) this.scaleA(n);
        if (this.W === 4) { this.i(`mov edx, ${this.ref(p, 4)}`, p.cm); return { regs: easy && n > 1 ? `edx+eax*${n}` : 'edx+eax', sym: null, disp: 0 }; }
        this.i(`mov bx, ${this.ref(p, 2)}`, p.cm); this.i('mov si, ax');
        return { regs: 'bx+si', sym: null, disp: 0 };
      }
      // Общий случай: адрес строки матрицы, поле-массив через указатель и тому подобное.
      this.genAddr(e.a);
      this.i(`push ${this.A}`);
      index();
      if (!easy) this.scaleA(n);
      if (this.W === 4) { this.i('pop edx'); return { regs: easy && n > 1 ? `edx+eax*${n}` : 'edx+eax', sym: null, disp: 0 }; }
      this.i('pop bx'); this.i('mov si, ax');
      return { regs: 'bx+si', sym: null, disp: 0 };
    }
    /** Значение указателя или адрес массива в A. */
    genAddr(e) {
      if (unq(e.type).kind === 'array') this.leaMode(this.lval(e)); else this.gen(e);
    }
    /** Адрес режима m — в A. */
    leaMode(m) {
      if (!m.regs) { this.i(`mov ${this.A}, ${this.off(m.sym)}${m.disp ? (m.disp > 0 ? '+' : '') + m.disp : ''}`, m.cm && '&' + m.cm); return; }
      if (!m.sym && !m.disp && m.regs === this.A) return;
      if (!m.sym && !m.disp && m.regs === 'bx') { this.i('mov ax, bx'); return; }
      this.i(`lea ${this.A}, ${this.ref(m)}`, m.cm && '&' + m.cm);
    }

    /* -------- загрузка, запись, преобразования */
    load(m, t) {
      this.checkType(t);
      const s = this.sz(t), sg = this.signed(t);
      if (this.W === 4) {
        if (s === 4) this.i(`mov eax, ${this.ref(m, 4)}`, m.cm);
        else this.i(`${sg ? 'movsx' : 'movzx'} eax, ${this.ref(m, s)}`, m.cm);
        return;
      }
      if (s === 4) { this.i(`mov ax, ${this.ref(m, 2)}`, m.cm); this.i(`mov dx, ${this.ref(m, 2, 2)}`); }
      else if (s === 2) this.i(`mov ax, ${this.ref(m, 2)}`, m.cm);
      else { this.i(`mov al, ${this.ref(m, 1)}`, m.cm); this.i(sg ? 'cbw' : 'xor ah, ah'); }
    }
    /** Записывает регистр (A или C) по режиму m. */
    store(m, t, reg) {
      const s = this.sz(t), r = reg || 'a';
      if (this.W === 2 && s === 4) { this.i(`mov ${this.ref(m, 2)}, ax`, m.cm); this.i(`mov ${this.ref(m, 2, 2)}, dx`); return; }
      const name = s === 1 ? r + 'l' : s === 2 ? r + 'x' : 'e' + r + 'x';
      this.i(`mov ${this.ref(m, s)}, ${name}`, m.cm);
    }
    storeImm(m, t, v) {
      const s = this.sz(t);
      if (this.W === 2 && s === 4) { this.i(`mov ${this.ref(m, 2)}, ${v & 0xFFFF}`, m.cm); this.i(`mov ${this.ref(m, 2, 2)}, ${(v >> 16) & 0xFFFF}`); return; }
      this.i(`mov ${this.ref(m, s)}, ${v}`, m.cm);
    }
    /** Преобразует значение в A из типа from в тип to. */
    conv(from, to) {
      const f = decay(from), t = unq(to);
      if (t.kind === 'void') return;
      this.checkType(t); this.checkType(f);
      if (t === T.bool) { if (f !== T.bool) this.toBool(f); return; }
      const fs = this.sz(f), ts = this.sz(t);
      if (this.W === 4) {
        if (ts === 4) return;
        if (fs < ts || (fs === ts && this.signed(f) === this.signed(t))) return;
        if (fs < ts || ts < 4) this.i(`${this.signed(t) ? 'movsx' : 'movzx'} eax, ${ts === 1 ? 'al' : 'ax'}`);
        return;
      }
      if (ts === 4) { if (fs < 4) this.i(this.signed(f) || (fs === 1 && f.kind === 'int') ? (this.signed(f) ? 'cwd' : 'xor dx, dx') : 'xor dx, dx'); return; }
      if (ts === 2) return;
      if (fs === 1 && this.signed(f) === this.signed(t)) return;
      this.i(this.signed(t) ? 'cbw' : 'xor ah, ah');
    }
    /** Ненулевое значение в A превращает в 1. */
    toBool(f) {
      if (this.W === 4) { this.i('test eax, eax'); this.i('setne al'); this.i('movzx eax, al'); return; }
      if (this.isLong(f)) this.i('or ax, dx');
      this.i('neg ax'); this.i('sbb ax, ax'); this.i('neg ax');
    }
    /** Операнд размера W, который можно подставить прямо в команду: число или переменная. null — нельзя. */
    operand(e, ct) {
      const c = this.fold(e);
      if (c != null) return String(wrap(c, ct || e.type));
      if (e.k === 'str' || (e.k === 'id' && e.sym.kind === 'func')) return null;
      const u = unq(e.type);
      if ((isInt(u) || u.kind === 'ptr') && this.sz(u) === this.W && u !== T.bool) { const m = this.directMode(e); if (m) { this.opCm = m.cm; return this.ref(m, this.W); } }
      return null;
    }

    /* -------- выражения */
    /** Вычисляет ради побочных эффектов. */
    genVoid(e) {
      switch (e.k) {
        case 'assign': this.assign(e, false); return;
        case 'pre': case 'post': this.incdec(e, false); return;
        case 'comma': this.genVoid(e.l); this.genVoid(e.r); return;
        case 'cast': if (unq(e.type).kind === 'void') { this.genVoid(e.e); return; } break;
        case 'num': case 'id': case 'str': return;
      }
      this.gen(e);
    }
    /** Значение e в A; для структур — адрес. */
    gen(e) {
      const t = decay(e.type);
      if (!isStruct(t)) this.checkType(t, e);
      const c = this.fold(e);
      if (c != null && isScalar(t)) return this.genNum(c, t);
      switch (e.k) {
        case 'str': this.i(`mov ${this.A}, ${this.off(this.strLabel(e.lit))}`); return;
        case 'id': if (e.sym.kind === 'func') { this.i(`mov ${this.A}, ${this.off(this.funcLabel(e.sym))}`); return; }   // falls through
        case 'tmp': case 'idx': case 'mem': case 'complit': return this.genLv(e);
        case 'un': return e.op === '*' ? this.genLv(e) : this.unary(e);
        case 'addr':
          if (e.e.k === 'id' && e.e.sym.kind === 'func') return this.gen(e.e);
          this.leaMode(this.lval(e.e));
          return;
        case 'cast':
          if (unq(e.type).kind === 'void') return this.genVoid(e.e);
          this.gen(e.e);
          if (!isStruct(e.type)) this.conv(e.e.type, e.type);
          return;
        case 'bin': return this.binary(e);
        case 'assign': return this.assign(e, true);
        case 'pre': case 'post': return this.incdec(e, true);
        case 'comma': this.genVoid(e.l); return this.gen(e.r);
        case 'cond': {
          const a = this.newLabel(), b = this.newLabel(), end = this.newLabel();
          this.cond(e.c, a, b, a);
          const struct = isStruct(e.type), isVoid = unq(e.type).kind === 'void';
          this.lab(a); if (isVoid) this.genVoid(e.a); else { this.gen(e.a); if (!struct) this.conv(e.a.type, e.type); }
          this.i(`jmp ${end}`);
          this.lab(b); if (isVoid) this.genVoid(e.b); else { this.gen(e.b); if (!struct) this.conv(e.b.type, e.type); }
          this.lab(end);
          return;
        }
        case 'call': return this.call(e);
        case 'vsize': unsup(e, 'variable length array', 'Массив переменной длины');
      }
      unsup(e, `expression '${e.k}'`, 'Выражение этого вида');
    }
    genNum(v, t) {
      if (this.isLong(t)) { this.i(`mov ax, ${v & 0xFFFF}`); this.i(`mov dx, ${(v >> 16) & 0xFFFF}`); return; }
      if (v === 0) this.i(`xor ${this.A}, ${this.A}`); else this.i(`mov ${this.A}, ${v}`);
    }
    genLv(e) {
      const u = unq(e.type);
      if (e.k === 'mem' && e.field.isBitfield) unsup(e, 'bit-field', 'Битовые поля');
      const m = this.lval(e);
      if (u.kind === 'array' || u.kind === 'struct' || u.kind === 'union' || u.kind === 'func') this.leaMode(m);
      else this.load(m, u);
    }
    unary(e) {
      if (e.op === '!') return this.boolValue(e);
      this.gen(e.e);
      this.conv(e.e.type, e.type);
      if (e.op === '+') return;
      if (this.isLong(e.type)) {
        if (e.op === '-') { this.i('neg dx'); this.i('neg ax'); this.i('sbb dx, 0'); } else { this.i('not ax'); this.i('not dx'); }
      } else this.i(`${e.op === '-' ? 'neg' : 'not'} ${this.A}`);
    }
    /** Логическое значение 0 или 1. */
    boolValue(e) {
      if (this.W === 4 && e.k === 'bin' && e.op in CMP_S) { const cc = this.compare(e); this.i(`set${cc} al`); this.i('movzx eax, al'); return; }
      const t = this.newLabel(), f = this.newLabel(), end = this.newLabel();
      this.cond(e, t, f, t);
      this.lab(t); this.i(`mov ${this.A}, 1`); this.i(`jmp ${end}`);
      this.lab(f); this.i(`xor ${this.A}, ${this.A}`);
      this.lab(end);
    }
    /** Левый операнд в A, правый — в возвращаемом тексте (число, память или C). Оба приведены к типу ct. */
    pair(l, r, ct) {
      const simple = this.operand(r, ct);
      if (simple != null) { const cm = this.opCm; this.gen(l); this.conv(l.type, ct); this.opCm = cm; return simple; }
      this.gen(l); this.conv(l.type, ct);
      this.i(`push ${this.A}`);
      this.gen(r); this.conv(r.type, ct);
      this.i(`mov ${this.C}, ${this.A}`);
      this.i(`pop ${this.A}`);
      return this.C;
    }
    /** То же для long на 8086: левый в DX:AX, правый в BX:CX. */
    pairLong(l, r, ct) {
      this.gen(l); this.conv(l.type, ct);
      const c = this.fold(r);
      if (c != null) { const v = wrap(c, ct); this.i(`mov cx, ${v & 0xFFFF}`); this.i(`mov bx, ${(v >> 16) & 0xFFFF}`); return; }
      this.i('push dx'); this.i('push ax');
      this.gen(r); this.conv(r.type, ct);
      this.i('mov cx, ax'); this.i('mov bx, dx');
      this.i('pop ax'); this.i('pop dx');
    }
    binary(e) {
      const op = e.op, L = decay(e.l.type), R = decay(e.r.type);
      if (op === '&&' || op === '||' || op in CMP_S) return this.boolValue(e);
      if (e.pdiff) {
        const o = this.pair(e.l, e.r, T.uint);
        this.i(`sub ${this.A}, ${o}`);
        const n = this.scale(e), k = log2(n);
        if (n === 1) return;
        if (k > 0 && (this.W === 4 || k === 1)) this.i(`sar ${this.A}, ${k}`);
        else if (k > 0) { this.i(`mov cl, ${k}`); this.i('sar ax, cl'); }
        else { this.i(`mov ${this.C}, ${n}`); this.i(this.W === 4 ? 'cdq' : 'cwd'); this.i(`idiv ${this.C}`); }
        return;
      }
      if (e.scale) {                                  // указатель ± целое
        const n = this.scale(e), [p, k] = isPtr(L) ? [e.l, e.r] : [e.r, e.l];
        const c = this.fold(k);
        if (c != null) { this.gen(p); if (c) this.i(`${op === '+' ? 'add' : 'sub'} ${this.A}, ${c * n}`); return; }
        this.gen(p);
        this.i(`push ${this.A}`);
        this.gen(k); this.conv(k.type, T.int);
        this.scaleA(n);
        this.i(`mov ${this.C}, ${this.A}`); this.i(`pop ${this.A}`);
        this.i(`${op === '+' ? 'add' : 'sub'} ${this.A}, ${this.C}`);
        return;
      }
      const ct = e.ct;
      if (this.isLong(ct)) return this.binaryLong(e, ct);
      if (op === '<<' || op === '>>') {
        const c = this.fold(e.r);
        if (c != null) { this.gen(e.l); this.conv(e.l.type, ct); this.shiftImm(op, ct, c); return; }
        this.gen(e.l); this.conv(e.l.type, ct);
        this.i(`push ${this.A}`);
        this.gen(e.r); this.conv(e.r.type, T.int);
        this.i(`mov ${this.C}, ${this.A}`); this.i(`pop ${this.A}`);
        this.i(`${op === '<<' ? 'shl' : this.signed(ct) ? 'sar' : 'shr'} ${this.A}, cl`);
        return;
      }
      const o = this.pair(e.l, e.r, ct);
      this.arith(op, ct, o);
    }
    shiftImm(op, ct, n) {
      const mn = op === '<<' ? 'shl' : this.signed(ct) ? 'sar' : 'shr';
      if (n === 0) return;
      if (this.W === 4 || n === 1) this.i(`${mn} ${this.A}, ${n}`);
      else { this.i(`mov cl, ${n}`); this.i(`${mn} ax, cl`); }
    }
    /** A = A op o для чисел размера W. */
    arith(op, ct, o) {
      const A = this.A, cm = /\[/.test(o) ? this.opCm : null;
      if (op in SIMPLE_OPS) { this.i(`${SIMPLE_OPS[op]} ${A}, ${o}`, cm); return; }
      const num = /^-?\d+$/.test(o) ? Number(o) : null, k = num > 0 ? log2(num) : -1;
      if (op === '*') {
        if (num === 1) return;
        if (k > 0) return this.shiftImm('<<', ct, k);
        if (this.W === 4) { this.i(num != null ? `imul eax, eax, ${o}` : `imul eax, ${o}`, cm); return; }
        if (num != null) { this.i(`mov cx, ${o}`); o = 'cx'; }
        this.i(`${this.signed(ct) ? 'imul' : 'mul'} ${o}`, cm);
        return;
      }
      if (!this.signed(ct) && k >= 0) { if (op === '/') { if (k) this.shiftImm('>>', ct, k); } else this.i(`and ${A}, ${num - 1}`); return; }
      if (num != null) { this.i(`mov ${this.C}, ${o}`); o = this.C; }
      if (this.signed(ct)) this.i(this.W === 4 ? 'cdq' : 'cwd'); else this.i(`xor ${this.D}, ${this.D}`);
      this.i(`${this.signed(ct) ? 'idiv' : 'div'} ${o}`, cm);
      if (op === '%') this.i(`mov ${A}, ${this.D}`, 'remainder');
    }
    binaryLong(e, ct) {
      const op = e.op;
      if (op === '<<' || op === '>>') {
        this.gen(e.l); this.conv(e.l.type, ct);
        const c = this.fold(e.r);
        if (c != null) this.i(`mov cx, ${c}`);
        else { this.i('push dx'); this.i('push ax'); this.gen(e.r); this.conv(e.r.type, T.int); this.i('mov cx, ax'); this.i('pop ax'); this.i('pop dx'); }
        const top = this.newLabel(), end = this.newLabel();
        this.i(`jcxz ${end}`);
        this.lab(top);
        if (op === '<<') { this.i('shl ax, 1'); this.i('rcl dx, 1'); } else { this.i(`${this.signed(ct) ? 'sar' : 'shr'} dx, 1`); this.i('rcr ax, 1'); }
        this.i(`loop ${top}`);
        this.lab(end);
        return;
      }
      this.pairLong(e.l, e.r, ct);
      if (op in SIMPLE_OPS) {
        this.i(`${SIMPLE_OPS[op]} ax, cx`);
        this.i(`${op === '+' ? 'adc' : op === '-' ? 'sbb' : SIMPLE_OPS[op]} dx, bx`);
        return;
      }
      this.i('push bx'); this.i('push cx'); this.i('push dx'); this.i('push ax');
      const s = this.signed(ct);
      this.i(`call ${op === '*' ? '__lmul' : op === '/' ? (s ? '__ldiv' : '__uldiv') : s ? '__lmod' : '__ulmod'}`);
      this.i('add sp, 8');
    }
    /** Сравнение чисел размера W: порождает cmp и возвращает условие «истина». */
    compare(e) {
      const ptr = isPtr(decay(e.l.type)) || isPtr(decay(e.r.type)) || !e.ct;
      const ct = ptr ? T.uint : e.ct;
      const cc = (ptr || !this.signed(ct) ? CMP_U : CMP_S)[e.op];
      const c = this.fold(e.r);
      if (c != null) {
        const u = unq(e.l.type), v = wrap(c, ct);
        const m = (isInt(u) || u.kind === 'ptr') && this.sz(u) === this.W ? this.directMode(e.l) : null;
        if (m) { this.i(`cmp ${this.ref(m, this.W)}, ${v}`, m.cm); return cc; }
        this.gen(e.l); this.conv(e.l.type, ct);
        if (v === 0 && (e.op === '==' || e.op === '!=')) this.i(`test ${this.A}, ${this.A}`); else this.i(`cmp ${this.A}, ${v}`);
        return cc;
      }
      const o = this.pair(e.l, e.r, ct);
      this.i(`cmp ${this.A}, ${o}`, /\[/.test(o) ? this.opCm : null);
      return cc;
    }
    /** Переход: при истине на t, при лжи на f. next — метка, которая стоит сразу после (переход на неё не нужен). */
    cond(e, t, f, next) {
      const c = this.fold(e);
      if (c != null) { const to = c ? t : f; if (to !== next) this.i(`jmp ${to}`); return; }
      if (e.k === 'un' && e.op === '!') return this.cond(e.e, f, t, next);
      if (e.k === 'bin' && (e.op === '&&' || e.op === '||')) {
        const mid = this.newLabel();
        if (e.op === '&&') this.cond(e.l, mid, f, mid); else this.cond(e.l, t, mid, mid);
        this.lab(mid);
        return this.cond(e.r, t, f, next);
      }
      const jump = (cc) => {
        if (next === t) this.i(`j${INV[cc]} ${f}`);
        else { this.i(`j${cc} ${t}`); if (next !== f) this.i(`jmp ${f}`); }
      };
      if (e.k === 'bin' && e.op in CMP_S) {
        if (e.ct && this.isLong(e.ct) && !isPtr(decay(e.l.type))) return this.condLong(e, t, f, next);
        return jump(this.compare(e));
      }
      const m = this.sz(e.type) === this.W && isScalar(decay(e.type)) && unq(e.type).kind !== 'array' ? this.directMode(e) : null;
      if (m) { this.i(`cmp ${this.ref(m, this.W)}, 0`, m.cm); return jump('ne'); }
      this.gen(e);
      if (this.isLong(e.type)) this.i('or ax, dx'); else this.i(`test ${this.A}, ${this.A}`);
      jump('ne');
    }
    condLong(e, t, f, next) {
      const s = this.signed(e.ct);
      this.pairLong(e.l, e.r, e.ct);
      this.i('cmp dx, bx', 'high words');
      if (e.op === '==' || e.op === '!=') {
        const diff = e.op === '==' ? f : t, same = e.op === '==' ? t : f;
        this.i(`jne ${diff}`); this.i('cmp ax, cx', 'low words'); this.i(`jne ${diff}`);
        if (same !== next) this.i(`jmp ${same}`);
        return;
      }
      const less = e.op[0] === '<';
      this.i(`j${less ? (s ? 'l' : 'b') : (s ? 'g' : 'a')} ${t}`);
      this.i(`jne ${f}`);
      this.i('cmp ax, cx', 'low words');
      this.i(`j${CMP_U[e.op]} ${t}`);
      if (f !== next) this.i(`jmp ${f}`);
    }

    /* -------- присваивание */
    /** Запись значения A в lvalue, адрес которого сложно вычислять: значение на это время уходит в стек. */
    storeVia(l, t, want) {
      const direct = this.directMode(l);
      if (direct) { this.store(direct, t); return; }
      const cheap = this.cheapMode(l);
      if (cheap) { this.store(cheap(), t); return; }
      const long = this.isLong(t);
      if (long) this.i('push dx');
      this.i(`push ${this.A}`);
      const m = this.lval(l);
      if (this.W === 4) { this.i('pop ecx'); this.store(m, t, 'c'); if (want) this.i('mov eax, ecx'); return; }
      this.i('pop ax');
      if (long) this.i('pop dx');
      this.store(m, t);
    }
    assign(e, want) {
      const lt = unq(e.l.type);
      if (e.l.k === 'mem' && e.l.field.isBitfield) unsup(e, 'bit-field', 'Битовые поля');
      if (isStruct(lt)) return this.copyStruct(e.l, e.r, lt);
      this.checkType(lt, e);
      if (e.op !== '=') return this.opAssign(e, lt, want);
      const c = this.fold(e.r);
      if (c != null) {
        const v = isPtr(lt) ? c : wrap(c, lt);
        this.storeImm(this.lval(e.l), lt, v);
        if (want) this.genNum(v, lt);
        return;
      }
      this.gen(e.r);
      if (want || lt === T.bool || this.isLong(lt)) this.conv(e.r.type, lt);
      this.storeVia(e.l, lt, want);
    }
    /** l op= r и ++/-- с заранее построенным e. */
    opAssign(e, lt, want) {
      const bop = e.bop, s = this.sz(lt);
      const ptr = isPtr(lt);
      const direct = this.directMode(e.l), cheap = direct ? null : this.cheapMode(e.l);
      if (bop in SIMPLE_OPS && lt !== T.bool && (!ptr || bop === '+' || bop === '-') && (direct || (cheap && !want))) {
        const mn = SIMPLE_OPS[bop], k = ptr ? this.scale(e) : 1, c = this.fold(e.r);
        const mode = () => direct || cheap();
        const hi = { '+': 'adc', '-': 'sbb' }[bop] || mn;
        if (this.W === 2 && s === 4) {
          if (c != null) { const v = wrap(c, lt), m = mode(); this.i(`${mn} ${this.ref(m, 2)}, ${v & 0xFFFF}`, m.cm); this.i(`${hi} ${this.ref(m, 2, 2)}, ${(v >> 16) & 0xFFFF}`); }
          else { this.gen(e.r); this.conv(e.r.type, lt); const m = mode(); this.i(`${mn} ${this.ref(m, 2)}, ax`, m.cm); this.i(`${hi} ${this.ref(m, 2, 2)}, dx`); }
          if (want) this.load(direct, lt);
          return;
        }
        if (c != null) { const m = mode(); this.i(`${mn} ${this.ref(m, s)}, ${ptr ? c * k : wrap(c, lt)}`, m.cm); }
        else {
          this.gen(e.r);
          if (ptr) { this.conv(e.r.type, T.int); this.scaleA(k); } else if (this.sz(decay(e.r.type)) < s) this.conv(e.r.type, lt);
          const m = mode();
          this.i(`${mn} ${this.ref(m, s)}, ${s === 1 ? 'al' : s === 2 ? 'ax' : 'eax'}`, m.cm);
        }
        if (want) this.load(direct, lt);
        return;
      }
      const l = this.once(e.l, lt);
      const node = ptr ? { k: 'bin', op: bop, l, r: e.r, type: lt, scale: e.scale, line: e.line } : { k: 'bin', op: bop, l, r: e.r, ct: e.ct, type: e.ct, line: e.line };
      this.gen(node);
      if (!ptr) this.conv(e.ct, lt);
      this.storeVia(l, lt, want);
    }
    /** Делает lvalue, который можно читать и писать несколько раз: сложный адрес прячет во временную ячейку кадра. */
    once(e, t) {
      if (this.directMode(e) || this.cheapMode(e)) return e;
      this.leaMode(this.lval(e));
      const off = this.slot(this.W, this.W);
      this.i(`mov ${this.ref({ regs: this.BP, disp: off }, this.W)}, ${this.A}`, 'address');
      return { k: 'un', op: '*', e: { k: 'tmp', off, type: C.ptr(t) }, type: t, line: e.line };
    }
    incdec(e, want) {
      const t = unq(e.type), s = this.sz(t), up = e.op === '++';
      this.checkType(t, e);
      const n = isPtr(t) ? this.scale(e) : 1;
      if (t === T.bool) unsup(e, "'++' on _Bool", 'Операции ++ и -- над bool');
      if (e.e.k === 'mem' && e.e.field.isBitfield) unsup(e, 'bit-field', 'Битовые поля');
      const l = want ? this.once(e.e, t) : e.e;
      const bump = (m) => {
        if (this.W === 2 && s === 4) { this.i(`${up ? 'add' : 'sub'} ${this.ref(m, 2)}, ${n}`, m.cm); this.i(`${up ? 'adc' : 'sbb'} ${this.ref(m, 2, 2)}, 0`); }
        else if (n === 1) this.i(`${up ? 'inc' : 'dec'} ${this.ref(m, s)}`, m.cm);
        else this.i(`${up ? 'add' : 'sub'} ${this.ref(m, s)}, ${n}`, m.cm);
      };
      if (!want) return bump(this.lval(l));
      const mode = () => this.directMode(l) || this.cheapMode(l)();
      if (e.k === 'pre') { const m = mode(); bump(m); this.load(m, t); } else { const m = mode(); this.load(m, t); bump(m); }
    }
    /** Копирует структуру: l = r. Оставляет в A адрес l. */
    copyStruct(l, r, t) {
      this.gen(r);
      this.i(`push ${this.A}`);
      this.leaMode(this.lval(l));
      this.copyBlock(t.size);
    }
    /** Копирует n байтов: адрес источника на вершине стека (снимается), адрес приёмника в A (остаётся). */
    copyBlock(n) {
      if (this.W === 4) {
        this.i('pop edx', 'source');
        if (n <= 16) {
          let k = 0;
          for (; k + 4 <= n; k += 4) { this.i(`mov ecx, ${this.ref({ regs: 'edx', disp: k }, 4)}`); this.i(`mov ${this.ref({ regs: 'eax', disp: k }, 4)}, ecx`); }
          for (; k < n; k++) { this.i(`mov cl, ${this.ref({ regs: 'edx', disp: k }, 1)}`); this.i(`mov ${this.ref({ regs: 'eax', disp: k }, 1)}, cl`); }
          return;
        }
        this.i('push esi'); this.i('push edi');
        this.i('mov esi, edx'); this.i('mov edi, eax');
        this.i(`mov ecx, ${n >> 2}`); this.i('cld'); this.i('rep movsd');
        for (let k = 0; k < (n & 3); k++) this.i('movsb');
        this.i('pop edi'); this.i('pop esi');
        return;
      }
      this.i('pop si', 'source'); this.i('mov di, ax');
      this.i(`mov cx, ${n >> 1}`); this.i('cld'); this.i('rep movsw');
      if (n & 1) this.i('movsb');
    }

    /* -------- вызовы */
    funcLabel(s) { this.labelOf.set(s, '_' + s.name); return '_' + s.name; }
    call(e) {
      const ft = e.ft, ret = unq(ft.ret);
      if (!isStruct(ret)) this.checkType(ret, e);
      let bytes = 0;
      const W = this.W, up = (n) => Math.ceil(n / W) * W;
      for (let k = e.args.length - 1; k >= 0; k--) {
        const a = e.args[k], pt = ft.proto && k < ft.params.length ? unq(ft.params[k].type) : null;
        const at = decay(a.type);
        if (isStruct(at)) {
          const n = up(at.size);
          this.gen(a);
          this.i(`sub ${this.SP}, ${n}`);
          this.i(`push ${this.A}`);
          this.i(W === 4 ? 'lea eax, [esp+4]' : 'mov ax, sp');
          if (W === 2) this.i('add ax, 2');
          this.copyBlock(at.size);
          bytes += n;
          continue;
        }
        const t = pt || C.promote(at);
        const tt = isPtr(t) ? t : C.promote(t);
        const c = this.fold(a);
        if (W === 4) {
          if (c != null) this.i(`push ${wrap(c, isPtr(t) ? T.int : t)}`);
          else if (a.k === 'str') this.i(`push ${this.off(this.strLabel(a.lit))}`);
          else {
            const o = this.operand(a, t);
            if (o != null && this.sz(t) === 4 && t !== T.bool) this.i(`push ${o}`, this.opCm);
            else { this.gen(a); this.conv(a.type, t); this.i('push eax'); }
          }
          bytes += 4;
        } else {
          this.gen(a); this.conv(a.type, t);
          if (this.isLong(tt)) { this.i('push dx'); bytes += 2; }
          this.i('push ax');
          bytes += 2;
        }
      }
      if (isStruct(ret)) {
        const off = this.slot(ret.size, ret.align);
        this.leaMode({ regs: this.BP, sym: null, disp: off });
        this.i(`push ${this.A}`, 'where to put the result');
        bytes += W;
      }
      if (e.f.k === 'id' && e.f.sym.kind === 'func') this.i(`call ${this.funcLabel(e.f.sym)}`);
      else {
        let f = e.f;
        while (f.k === 'un' && f.op === '*') f = f.e;            // (*fp)(…) — то же, что fp(…)
        this.gen(f);
        this.i(`call ${this.A}`);
      }
      if (bytes) this.i(`add ${this.SP}, ${bytes}`);
    }

    /* -------- инициализация */
    /** Разворачивает инициализатор в список { off, type, e } (или { off, bytes } для строк). */
    flat(type, init, off, out) {
      const U = unq(type);
      if (init.k === 'initlist') {
        if (isScalar(U)) { if (init.items.length) this.flat(U, init.items[0].init, off, out); return; }
        const only = init.items.length === 1 && !init.items[0].desig.length ? init.items[0].init : null;
        if (only && only.k === 'str' && U.kind === 'array' && isInt(U.of) && unq(U.of).size === 1) return this.flat(U, only, off, out);
        this.flatAgg(U, init.items, { i: 0 }, true, off, out);
        return;
      }
      if (U.kind === 'array') {
        const b = Array.from(init.lit.bytes).concat(0).slice(0, U.len);
        out.push({ off, bytes: b });
        return;
      }
      out.push({ off, type: U, e: init });
    }
    /* braced: true, false или 'sub' — как в initAggregate машины (interp.js). */
    flatAgg(U, items, cur, braced, off, out) {
      const start = cur.i;
      const stop = () => !braced || braced === 'sub' && cur.i > start;
      const inner = (it) => { const copy = items.slice(); copy[cur.i] = { desig: it.desig.slice(1), init: it.init }; return copy; };
      const one = (t, o) => {
        const it = items[cur.i], V = unq(t);
        if (it.init.k === 'initlist') { cur.i++; this.flat(t, it.init, o, out); return; }
        if (isAgg(V)) {
          if (V.kind === 'array' && it.init.k === 'str' && isInt(V.of) && unq(V.of).size === 1) { cur.i++; this.flat(t, it.init, o, out); return; }
          if (V.kind !== 'array' && C.sameType(V, it.init.type)) { cur.i++; this.flat(t, it.init, o, out); return; }
          this.flatAgg(V, items, cur, false, o, out);
          return;
        }
        cur.i++;
        this.flat(t, it.init, o, out);
      };
      if (U.kind === 'array') {
        const es = unq(U.of).size;
        let idx = 0;
        while (cur.i < items.length) {
          const it = items[cur.i];
          if (it.desig.length) {
            if (stop()) return;
            idx = it.desig[0].v;
            if (it.desig.length > 1) this.flatAgg(unq(U.of), inner(it), cur, 'sub', off + idx * es, out);
            else {
              // [a ... b] = значение: одно и то же для нескольких элементов
              cur.i++;
              for (const last = it.desig[0].to == null ? idx : it.desig[0].to; idx < last; idx++) this.flat(U.of, it.init, off + idx * es, out);
              this.flat(U.of, it.init, off + idx * es, out);
            }
            idx++;
            continue;
          }
          if (idx >= U.len) return;
          one(U.of, off + idx * es);
          idx++;
        }
        return;
      }
      let fi = 0;
      while (cur.i < items.length) {
        const it = items[cur.i];
        if (it.desig.length) {
          if (stop()) return;
          const mem = C.findMember(U, it.desig[0].name);
          if (!mem) throw new CError(`no member named '${it.desig[0].name}'\nВ структуре нет такого поля`, it.init.line || 1, 1);
          if (it.desig.length > 1) this.flatAgg(unq(mem.field.type), inner(it), cur, 'sub', off + mem.offset, out);
          else { cur.i++; this.flat(mem.field.type, it.init, off + mem.offset, out); }
          fi = mem.index + 1;
          continue;
        }
        if (fi >= U.fields.length || (U.kind === 'union' && fi > 0)) return;
        if (U.fields[fi].isBitfield) unsup(it.init, 'bit-field', 'Битовые поля');
        one(U.fields[fi].type, off + U.fields[fi].offset);
        fi++;
      }
    }
    /** Инициализация объекта в кадре по смещению base. */
    initLocal(base, type, init, name) {
      const U = unq(type), list = [];
      if (isStruct(U) && init.k !== 'initlist') { this.copyStruct({ k: 'frame', off: base, type: U }, init, U); return; }
      this.flat(U, init, 0, list);
      const m = (o) => ({ regs: this.BP, sym: null, disp: base + o, cm: name });
      if (isAgg(U)) {
        const covered = list.reduce((n, x) => n + (x.bytes ? x.bytes.length : unq(x.type).size), 0);
        if (covered < U.size) this.zero(base, U.size);
      }
      for (const x of list) {
        if (x.bytes) {
          const unit = this.W;
          let k = 0;
          const b = x.bytes;
          for (; k + unit <= b.length; k += unit) { let v = 0; for (let j = unit - 1; j >= 0; j--) v = v * 256 + b[k + j]; this.i(`mov ${this.ref(m(x.off + k), unit)}, ${v}`, name); }
          for (; k < b.length; k++) this.i(`mov ${this.ref(m(x.off + k), 1)}, ${b[k]}`, name);
          continue;
        }
        if (isStruct(x.type)) { this.copyStruct({ k: 'frame', off: base + x.off, type: x.type }, x.e, x.type); continue; }
        const c = this.fold(x.e);
        if (c != null) { this.storeImm(m(x.off), x.type, isPtr(x.type) ? c : wrap(c, x.type)); continue; }
        this.gen(x.e);
        if (x.type === T.bool || this.isLong(x.type)) this.conv(x.e.type, x.type);
        this.store(m(x.off), x.type);
      }
    }
    /** Обнуляет n байтов кадра. */
    zero(off, n) {
      const W = this.W, words = Math.floor(n / W);
      if (words <= 8) {
        for (let k = 0; k < words; k++) this.i(`mov ${this.ref({ regs: this.BP, disp: off + k * W }, W)}, 0`);
        for (let k = words * W; k < n; k++) this.i(`mov ${this.ref({ regs: this.BP, disp: off + k }, 1)}, 0`);
        return;
      }
      if (W === 4) this.i('push edi');
      this.i(`lea ${W === 4 ? 'edi' : 'di'}, ${this.ref({ regs: this.BP, disp: off })}`);
      this.i(`xor ${this.A}, ${this.A}`); this.i(`mov ${this.C}, ${words}`); this.i('cld'); this.i(W === 4 ? 'rep stosd' : 'rep stosw');
      for (let k = words * W; k < n; k++) this.i('stosb');
      if (W === 4) this.i('pop edi');
    }
    /** Составной литерал: место в кадре, инициализация при каждом выполнении. */
    complit(e) {
      if (!this.offs) unsup(e, 'compound literal at file scope', 'Составной литерал вне функций');
      const t = unq(e.type);
      let off = this.lits.get(e);
      if (off == null) { off = this.slot(t.size, t.align); this.lits.set(e, off); }
      this.initLocal(off, t, e.init, null);
      return { regs: this.BP, sym: null, disp: off };
    }
    /** Адресная константа для глобальных данных: { sym, add } или число. */
    constant(e) {
      const c = this.fold(e);
      if (c != null) return { add: c };
      switch (e.k) {
        case 'str': return { sym: this.strLabel(e.lit), add: 0 };
        case 'id':
          if (e.sym.kind === 'func') return { sym: this.funcLabel(e.sym), add: 0 };
          if (unq(e.type).kind === 'array') return { sym: this.symLabel(e.sym), add: 0 };
          break;
        case 'cast': return this.constant(e.e);
        case 'addr': return this.constLv(e.e);
        case 'idx': case 'mem': if (unq(e.type).kind === 'array') return this.constLv(e); break;
        case 'bin':
          if (e.scale) {
            const p = isPtr(decay(e.l.type)), b = this.constant(p ? e.l : e.r), k = this.fold(p ? e.r : e.l);
            if (k != null) return { sym: b.sym, add: b.add + (e.op === '+' ? k : -k) * this.scale(e) };
          }
      }
      throw new CError('initializer element is not constant\nГлобальную переменную можно инициализировать только константой', e.line || 1, e.col || 1);
    }
    constLv(e) {
      switch (e.k) {
        case 'id': return e.sym.kind === 'func' ? { sym: this.funcLabel(e.sym), add: 0 } : { sym: this.symLabel(e.sym), add: 0 };
        case 'str': return { sym: this.strLabel(e.lit), add: 0 };
        case 'mem': { const b = e.arrow ? this.constant(e.e) : this.constLv(e.e); return { sym: b.sym, add: b.add + e.offset }; }
        case 'idx': { const b = unq(e.a.type).kind === 'array' ? this.constLv(e.a) : this.constant(e.a), k = this.fold(e.i); if (k != null) return { sym: b.sym, add: b.add + k * this.scale(e) }; break; }
        case 'un': if (e.op === '*') return this.constant(e.e);
      }
      throw new CError('initializer element is not constant\nГлобальную переменную можно инициализировать только константой', e.line || 1, e.col || 1);
    }

    /* -------- операторы */
    /** Место в кадре: n байтов с выравниванием. Возвращает смещение от BP (отрицательное). */
    slot(n, align) {
      const a = Math.min(Math.max(align || 1, n >= this.W ? this.W : 1), this.W);
      this.frame = Math.ceil((this.frame + n) / a) * a;
      return -this.frame;
    }
    stmt(s) {
      switch (s.k) {
        case 'block': for (const x of s.items) this.stmt(x); return;
        case 'empty': return;
        case 'decl':
          for (const d of s.decls) {
            const sym = d.sym;
            if (sym.storage !== 'local') continue;
            const t = unq(sym.type);
            if (C.variablyModified(t)) unsup(d.tok, 'variable length array', 'Массив переменной длины');
            if (!isAgg(t)) this.checkType(t, d.tok);
            const off = this.slot(t.size, t.align);
            this.offs.set(sym, off);
            this.vars.push({ name: sym.name, off, type: t, line: d.tok.line });
            if (d.init) { this.loc(d.tok.line); this.initLocal(off, t, d.init, sym.name); }
          }
          return;
        case 'expr': this.loc(s.line); this.genVoid(s.e); return;
        case 'if': {
          this.loc(s.line);
          const t = this.newLabel(), f = this.newLabel(), end = s.f ? this.newLabel() : f;
          this.cond(s.c, t, f, t);
          this.lab(t);
          this.stmt(s.t);
          if (s.f) { this.i(`jmp ${end}`); this.lab(f); this.stmt(s.f); }
          this.lab(end);
          return;
        }
        case 'while': {
          const body = this.newLabel(), test = this.newLabel(), end = this.newLabel();
          this.loc(s.line);
          this.i(`jmp ${test}`);
          this.lab(body);
          this.loop(s.body, end, test);
          this.lab(test);
          this.line = 0; this.loc(s.line);
          this.cond(s.c, body, end, end);
          this.lab(end);
          return;
        }
        case 'do': {
          const body = this.newLabel(), test = this.newLabel(), end = this.newLabel();
          this.lab(body);
          this.loop(s.body, end, test);
          this.lab(test);
          this.line = 0; this.loc(s.cline);
          this.cond(s.c, body, end, end);
          this.lab(end);
          return;
        }
        case 'for': {
          const body = this.newLabel(), step = this.newLabel(), test = this.newLabel(), end = this.newLabel();
          this.loc(s.line);
          if (s.init) this.stmt(s.init.k === 'decl' ? s.init : { k: 'expr', e: s.init.e, line: s.line });
          this.loc(s.line);
          this.i(`jmp ${test}`);
          this.lab(body);
          this.loop(s.body, end, step);
          this.lab(step);
          this.line = 0; this.loc(s.line);
          if (s.step) this.genVoid(s.step);
          this.lab(test);
          if (s.c) this.cond(s.c, body, end, end); else this.i(`jmp ${body}`);
          this.lab(end);
          return;
        }
        case 'switch': return this.switchStmt(s);
        case 'case': case 'default': this.lab(this.caseLabel.get(s)); this.stmt(s.stmt); return;
        case 'label': this.lab(this.userLabel(s.name)); this.stmt(s.stmt); return;
        case 'goto': this.loc(s.line); this.i(`jmp ${this.userLabel(s.label)}`); return;
        case 'break': this.loc(s.line); this.i(`jmp ${this.brk[this.brk.length - 1]}`); return;
        case 'continue': this.loc(s.line); this.i(`jmp ${this.cnt[this.cnt.length - 1]}`); return;
        case 'return': {
          this.loc(s.line);
          const rt = unq(this.fn.type.ret || unq(this.fn.type).ret);
          if (s.e) {
            if (isStruct(rt)) {
              this.gen(s.e);
              this.i(`push ${this.A}`);
              this.i(`mov ${this.A}, ${this.ref({ regs: this.BP, disp: this.W * 2 }, this.W)}`, 'where to put the result');
              this.copyBlock(rt.size);
            } else if (rt.kind === 'void') this.genVoid(s.e);
            else { this.gen(s.e); this.conv(s.e.type, rt); }
          }
          this.i(`jmp ${this.retLabel}`);
          return;
        }
      }
      unsup(s, `statement '${s.k}'`, 'Оператор этого вида');
    }
    loop(body, brk, cnt) { this.brk.push(brk); this.cnt.push(cnt); this.stmt(body); this.brk.pop(); this.cnt.pop(); }
    userLabel(name) {
      let l = this.users.get(name);
      if (!l) { l = this.newLabel(); this.users.set(name, l); }
      return l;
    }
    switchStmt(s) {
      this.loc(s.line);
      const end = this.newLabel(), cases = [];
      let def = null;
      const scan = (n) => {
        if (!n) return;
        if (n.k === 'case' || n.k === 'default') {
          const l = this.newLabel();
          this.caseLabel.set(n, l);
          if (n.k === 'default') def = l; else cases.push([Number(n.v), l]);
          scan(n.stmt);
        } else if (n.k === 'block') n.items.forEach(scan);
        else if (n.k === 'if') { scan(n.t); scan(n.f); } else if (n.k === 'while' || n.k === 'do' || n.k === 'for') scan(n.body);
        else if (n.k === 'label') scan(n.stmt);
      };
      scan(s.body);
      this.gen(s.e);
      this.conv(s.e.type, s.ct);
      if (this.isLong(s.ct)) unsup(s, 'switch on long', 'Оператор switch по long на 8086');
      for (const [v, l] of cases) { this.i(`cmp ${this.A}, ${wrap(v, s.ct)}`); this.i(`je ${l}`); }
      this.i(`jmp ${def || end}`);
      this.brk.push(end);
      this.stmt(s.body);
      this.brk.pop();
      this.lab(end);
    }
    func(sym) {
      const ft = unq(sym.type), W = this.W, rt = unq(ft.ret);
      this.out = [];
      this.fn = sym; this.offs = new Map(); this.vars = []; this.frame = 0;
      this.lits = new Map(); this.users = new Map(); this.caseLabel = new Map();
      this.brk = []; this.cnt = [];
      this.retLabel = this.newLabel();
      this.line = 0;
      let p = W * 2 + (isStruct(rt) ? W : 0);
      if (!isStruct(rt) && rt.kind !== 'void') this.checkType(rt, sym.tok);
      for (const ps of sym.params) {
        const t = unq(ps.type);
        if (!isStruct(t)) this.checkType(t, ps.tok);
        this.offs.set(ps, p);
        this.vars.push({ name: ps.name, off: p, type: t, line: sym.tok.line, param: true });
        p += Math.ceil(this.isLong(t) ? 4 : (isStruct(t) ? t.size : W) / W) * (this.isLong(t) ? 1 : W);
      }
      this.stmt(sym.body);
      if (sym.name === 'main' && rt.kind !== 'void') {
        const last = sym.body.items[sym.body.items.length - 1];
        if (!last || last.k !== 'return') this.i(`xor ${this.A}, ${this.A}`);   // main без return возвращает 0
      }
      // Переход на соседнюю строку не нужен.
      if (this.out[this.out.length - 1] === `\tjmp\t${this.retLabel}`) this.out.pop();
      const body = this.out;
      const usesRet = body.some(x => x.endsWith('\t' + this.retLabel));
      this.out = [];
      const label = this.funcLabel(sym);
      this.out.push('', `\t.globl ${label}`);
      this.lab(label);
      this.line = 0; this.loc(sym.tok.line);
      this.i(`push ${this.BP}`);
      this.i(`mov ${this.BP}, ${this.SP}`);
      const size = Math.ceil(this.frame / W) * W;
      if (size) this.i(`sub ${this.SP}, ${size}`, 'local variables');
      this.out.push(...body);
      if (usesRet) this.lab(this.retLabel);
      this.line = 0; this.loc(sym.endLine);
      if (W === 4) this.i('leave'); else { if (size) this.i('mov sp, bp'); this.i('pop bp'); }
      this.i('ret');
      this.funcs.push({ name: sym.name, label, vars: this.vars.map(v => ({ name: v.name, off: v.off, line: v.line, param: !!v.param, type: snap(v.type) })), line: sym.tok.line, endLine: sym.endLine });
      this.offs = null;
      return this.out;
    }

    /* -------- данные */
    globalData(sym, init, label) {
      const t = unq(sym.type), out = [];
      const list = [];
      if (init) this.flat(t, init, 0, list);
      out.push(`\t.align ${Math.min(t.align || 1, this.W)}`, label + ':');
      let at = 0;
      const pad = (to) => { if (to > at) { out.push(`\t.space ${to - at}`); at = to; } };
      list.sort((a, b) => a.off - b.off);
      for (const x of list) {
        pad(x.off);
        if (x.bytes) { out.push('\t.byte ' + x.bytes.join(', ')); at += x.bytes.length; continue; }
        const s = this.sz(x.type);
        this.checkType(x.type, x.e);
        const c = this.constant(x.e);
        const v = c.sym ? c.sym + (c.add ? (c.add > 0 ? '+' : '') + c.add : '') : String(isPtr(x.type) ? c.add : wrap(c.add, x.type));
        out.push(`\t${s === 1 ? '.byte' : s === 2 ? '.word' : '.long'} ${v}`);
        at += s;
      }
      pad(t.size);
      this.globals.push({ name: sym.name, label, type: snap(t) });
      return out;
    }
    program() {
      const prog = this.prog, code = [], data = [];
      if (prog.strings.some(x => x.unit === 2)) unsup(null, 'wide string literal', 'Строки L"…" здесь не разбираются');
      for (const st of prog.statics) this.labelOf.set(st.sym, `_${st.sym.name}.${++this.statics}`);
      const main = prog.main;
      if (!main || main.kind !== 'func' || !main.body) throw new CError("undefined reference to 'main'\nВ программе нет функции main — с неё начинается выполнение", 1, 1);
      for (const g of prog.globals) if (g.k === 'func') code.push(...this.func(g.sym));
      const done = new Map();          // предварительные объявления: int x; int x = 5;
      for (const g of prog.globals) if (g.k === 'var' && g.sym.storage !== 'extern') { const p = done.get(g.sym); if (!p || g.init) done.set(g.sym, g); }
      for (const g of done.values()) data.push(...this.globalData(g.sym, g.init, this.symLabel(g.sym)));
      for (const st of prog.statics) data.push(...this.globalData(st.sym, st.init, this.labelOf.get(st.sym)));
      const strs = [];
      for (const lit of prog.strings) strs.push(`${this.strLabel(lit)}:`, '\t.ascii ' + quote(lit.bytes));
      // main(int argc, char *argv[]): у программы в эмуляторе один аргумент — её имя.
      const args = unq(main.type).params.length >= 2;
      if (args) data.push('__argv:', `\t${this.W === 2 ? '.word' : '.long'} LCprog, 0`);
      if (args) strs.push('LCprog:', '\t.ascii "prog\\0"');
      const argv = !args ? [] : this.W === 2
        ? ['\tmov\tax, OFFSET FLAT:__argv', '\tpush\tax', '\tmov\tax, 1', '\tpush\tax']
        : ['\tpush\tOFFSET FLAT:__argv', '\tpush\t1'];
      const start = this.W === 2
        ? ['_start:', ...argv, '\tcall\t_main', '\tmov\tah, 4Ch\t; DOS: exit, the code is in AL', '\tint\t21h']
        : ['_start:', ...argv, '\tcall\t_main', '\tpush\teax\t; the value returned by main', '\tcall\t_exit'];
      return ['\t.intel_syntax noprefix', '\t.text', '\t.entry _start', ...start, ...code,
        ...(data.length ? ['', '\t.data', ...data] : []), ...(strs.length ? ['', '\t.section .rdata,"dr"', ...strs] : []), ''].join('\n');
    }
  }

  /** Строка для .ascii с нулём в конце. */
  function quote(bytes) {
    let s = '"';
    for (const b of bytes) s += b === 34 ? '\\"' : b === 92 ? '\\\\' : b >= 32 && b < 127 ? String.fromCharCode(b) : '\\' + b.toString(8).padStart(3, '0');
    return s + '\\0"';
  }
  /** Неизменяемая копия типа для показа переменных: размеры типов Си у двух процессоров разные. */
  function snap(t, depth) {
    const u = unq(t), d = depth || 0, name = C.typeName(u);
    switch (u.kind) {
      case 'ptr': { const to = unq(u.to); return { kind: 'ptr', size: u.size, name, text: to.kind === 'int' && to.size === 1, to: d < 3 && to.kind !== 'func' && to.kind !== 'void' ? snap(to, d + 1) : null }; }
      case 'array': return { kind: 'array', size: u.size, len: u.len, of: snap(u.of, d), name };
      case 'struct': case 'union': return { kind: 'struct', size: u.size, name, fields: d < 4 && u.fields ? u.fields.filter(f => f.name).map(f => ({ name: f.name, off: f.offset, type: snap(f.type, d + 1) })) : [] };
      case 'enum': return { kind: 'int', size: T.int.size, signed: true, name };
      case 'int': return { kind: 'int', size: u.size, signed: u.signed, name, char: u.size === 1 && u !== T.bool };
      default: return { kind: u.kind, size: u.size, name };
    }
  }
  E.snapType = snap;

  /**
   * Компилирует программу на Си для model ('8086' | '486'). Возвращает { asm, warnings, funcs, globals }:
   * funcs и globals описывают переменные для окна Variables. Ошибки — CVM.CError.
   * opt.userFiles и opt.file — программа из нескольких файлов: часть функций определена в другом месте (файлы .s).
   */
  E.compileC = function (src, model, opt) {
    const work = () => {
      const pp = C.preprocess(src, { headers: E.headers(model === '8086' ? 16 : 32), file: opt && opt.file, userFiles: opt && opt.userFiles });
      const prog = C.parse(pp.tokens, { isBuiltin: (n) => n in E.LIB, userFiles: opt && opt.userFiles });
      const g = new Gen(prog, model);
      const asm = g.program();
      return { asm, warnings: pp.warnings.concat(prog.warnings).sort((a, b) => a.line - b.line), funcs: g.funcs, globals: g.globals };
    };
    return model === '8086' ? C.withTarget16(work) : work();
  };

  /* Узел 'frame' — объект в кадре функции: им пользуются инициализация и копирование структур. */
  const directMode = Gen.prototype.directMode;
  Gen.prototype.directMode = function (e) {
    return e.k === 'frame' ? { regs: this.BP, sym: null, disp: e.off, direct: true } : directMode.call(this, e);
  };
})(typeof window !== 'undefined' ? window : globalThis);
