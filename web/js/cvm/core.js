/* Учебная виртуальная машина Си (CVM) — часть 1: типы, лексер, препроцессор.
 *
 * Модель данных повторяет 32-битный gcc под Windows (MinGW):
 *   char 1, short 2, int 4, long 4, long long 8, указатель 4, float 4, double 8.
 * Тип char — знаковый, как у gcc на x86.
 */
'use strict';
(function (root) {
  const C = root.CVM = root.CVM || {};

  class CError extends Error {
    constructor(msg, line, col, kind) {
      const nl = String(msg).indexOf('\n');
      super(nl < 0 ? msg : String(msg).slice(0, nl));
      this.hint = nl < 0 ? '' : String(msg).slice(nl + 1);
      this.line = line || 0;
      this.col = col || 0;
      this.kind = kind || 'compile';   // 'compile' | 'runtime'
    }
  }
  C.CError = CError;

  /* ------------------------------------------------------------------ типы */
  const T = {};
  function mkInt(name, size, signed, rank) {
    return { kind: 'int', name, size, align: size, signed, rank };
  }
  T.bool = mkInt('_Bool', 1, false, 0);
  T.char = mkInt('char', 1, true, 1);
  T.schar = mkInt('signed char', 1, true, 1);
  T.uchar = mkInt('unsigned char', 1, false, 1);
  T.short = mkInt('short', 2, true, 2);
  T.ushort = mkInt('unsigned short', 2, false, 2);
  T.int = mkInt('int', 4, true, 3);
  T.uint = mkInt('unsigned int', 4, false, 3);
  T.long = mkInt('long', 4, true, 4);
  T.ulong = mkInt('unsigned long', 4, false, 4);
  T.llong = mkInt('long long', 8, true, 5);
  T.ullong = mkInt('unsigned long long', 8, false, 5);
  T.float = { kind: 'float', name: 'float', size: 4, align: 4 };
  T.double = { kind: 'float', name: 'double', size: 8, align: 8 };
  T.ldouble = { kind: 'float', name: 'long double', size: 12, align: 4 };
  T.void = { kind: 'void', name: 'void', size: 1, align: 1 };
  T.size_t = T.uint;
  T.ptrdiff_t = T.int;
  C.T = T;

  const UNSIGNED_OF = new Map([[T.char, T.uchar], [T.schar, T.uchar], [T.short, T.ushort],
    [T.int, T.uint], [T.long, T.ulong], [T.llong, T.ullong]]);

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /** Убирает квалификаторы const/volatile. */
  function unq(t) {
    while (t && hasOwn(t, '_base')) t = t._base;
    return t;
  }
  /** Добавляет квалификаторы, не меняя исходный тип. */
  function qual(t, q) {
    if (!q || (!q.const && !q.volatile)) return t;
    const b = unq(t);
    const w = Object.create(b);
    w._base = b;
    w.const = !!(q.const || t.const);
    w.volatile = !!(q.volatile || t.volatile);
    return w;
  }
  let ptrSize = 4;      // размер указателя; меняется только внутри withTarget
  function ptr(t) { return { kind: 'ptr', to: t, size: ptrSize, align: ptrSize }; }
  function arr(t, n) {
    const a = { kind: 'array', of: t, len: n, align: t.align };
    Object.defineProperty(a, 'size', {
      get() { return a.len == null ? 0 : a.len * a.of.size; }, enumerable: true
    });
    return a;
  }
  function func(ret, params, variadic, proto) {
    return { kind: 'func', ret, params, variadic: !!variadic, proto: proto !== false, size: 1, align: 1 };
  }
  /**
   * Ищет поле по имени для инициализатора { .name = … }, заходя и в анонимные структуры и объединения.
   * Возвращает { index, field, offset }: номер поля верхнего уровня, само поле и его смещение от начала; null — нет такого.
   */
  function findMember(st, name) {
    const fields = unq(st).fields || [];
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (f.name === name) return { index: i, field: f, offset: f.offset };
      if (!f.name && !f.isBitfield && unq(f.type).fields) {
        const r = findMember(f.type, name);
        if (r) return { index: i, field: r.field, offset: f.offset + r.offset };
      }
    }
    return null;
  }
  C.findMember = findMember;
  C.unq = unq; C.qual = qual; C.ptr = ptr; C.arr = arr; C.func = func;

  /* Массив переменной длины (VLA) — тип-массив с полем vla: выражением, которое вычисляет длину.
     Само значение длины своё у каждого вызова функции и хранится в кадре (frame.vla). */
  /** Есть ли у массива измерение переменной длины: размер такого типа известен только при выполнении. */
  function hasVla(t) {
    const u = unq(t);
    return u.kind === 'array' && (!!u.vla || hasVla(u.of));
  }
  /** То же, но с учётом указателей: int (*p)[n] тоже зависит от n. */
  function variablyModified(t) {
    const u = unq(t);
    return u.kind === 'ptr' ? variablyModified(u.to) : hasVla(u);
  }
  C.hasVla = hasVla; C.variablyModified = variablyModified;

  const isInt = t => unq(t).kind === 'int' || unq(t).kind === 'enum';
  const isFloat = t => unq(t).kind === 'float';
  const isArith = t => isInt(t) || isFloat(t);
  const isPtr = t => unq(t).kind === 'ptr';
  const isScalar = t => isArith(t) || isPtr(t);
  const isAggregate = t => ['array', 'struct', 'union'].includes(unq(t).kind);
  C.isInt = isInt; C.isFloat = isFloat; C.isArith = isArith; C.isPtr = isPtr;
  C.isScalar = isScalar; C.isAggregate = isAggregate;

  /** enum ведёт себя как int. */
  function intOf(t) { t = unq(t); return t.kind === 'enum' ? t.under || T.int : t; }   // under — тип, заданный в C23: enum e : unsigned char
  C.intOf = intOf;

  function promote(t) {
    t = intOf(t);
    // Если int не вмещает все значения (16-битная платформа и unsigned short), расширение идёт до unsigned int.
    if (t.kind === 'int' && t.rank < 3) return !t.signed && t.size === T.int.size ? T.uint : T.int;
    return t;
  }
  C.promote = promote;

  /* Выполняет fn с размерами типов 16-битной платформы (int и указатель по 2 байта, long — 4) и возвращает
     её результат. Нужна компилятору для 8086. Объекты типов общие с машиной Си, поэтому внутри fn её
     запускать нельзя, а прежние размеры возвращаются и при исключении. */
  C.withTarget16 = function (fn) {
    const small = [T.int, T.uint], all = small.concat([T.long, T.ulong]);
    const saved = all.map(t => [t.size, t.align]);
    try {
      for (const t of small) { t.size = 2; t.align = 2; }
      T.long.align = T.ulong.align = 2;
      ptrSize = 2;
      return fn();
    } finally {
      all.forEach((t, i) => { [t.size, t.align] = saved[i]; });
      ptrSize = 4;
    }
  };

  /** Обычные арифметические преобразования (C11 6.3.1.8). */
  function usual(a, b) {
    a = intOf(a); b = intOf(b);
    if (a.kind === 'float' || b.kind === 'float') {
      if (a === T.ldouble || b === T.ldouble) return T.ldouble;
      if (a === T.double || b === T.double) return T.double;
      if (a.kind === 'float' && b.kind === 'float') return T.float;
      return a.kind === 'float' ? a : b;
    }
    a = promote(a); b = promote(b);
    if (a === b) return a;
    if (a.signed === b.signed) return a.rank >= b.rank ? a : b;
    const u = a.signed ? b : a, s = a.signed ? a : b;
    if (u.rank >= s.rank) return u;
    if (s.size > u.size) return s;
    return UNSIGNED_OF.get(s) || s;
  }
  C.usual = usual;

  function typeName(t, inner) {
    inner = inner || '';
    if (!t) return '?';
    const cq = hasOwn(t, '_base') && t.const ? 'const ' : '';
    const u = unq(t);
    switch (u.kind) {
      case 'ptr': {
        const s = '*' + (cq ? ' const' : '') + inner;
        const to = unq(u.to);
        if (to.kind === 'array' || to.kind === 'func') return typeName(u.to, '(' + s + ')');
        return typeName(u.to, s);
      }
      case 'array': return typeName(u.of, inner + '[' + (u.vla ? '*' : u.len == null ? '' : u.len) + ']');
      case 'func': {
        const ps = u.params.map(p => typeName(p.type)).concat(u.variadic ? ['...'] : []);
        return typeName(u.ret, inner + '(' + (ps.length ? ps.join(', ') : (u.proto ? 'void' : '')) + ')');
      }
      case 'struct': case 'union': case 'enum':
        return cq + u.kind + ' ' + (u.tag || '<anonymous>') + (inner ? ' ' + inner : '');
      default:
        return cq + u.name + (inner ? (inner[0] === '*' || inner[0] === '(' ? ' ' : ' ') + inner : '');
    }
  }
  C.typeName = t => typeName(t).replace(/\s+/g, ' ').replace(/\* \*/g, '**').trim();

  function sameType(a, b) {
    a = unq(a); b = unq(b);
    if (a === b) return true;
    if (a.kind !== b.kind) return false;
    switch (a.kind) {
      case 'ptr': return sameType(a.to, b.to);
      case 'array': return sameType(a.of, b.of) && (a.len == null || b.len == null || a.len === b.len);
      case 'func':
        if (!sameType(a.ret, b.ret)) return false;
        if (!a.proto || !b.proto) return true;
        return a.params.length === b.params.length && a.variadic === b.variadic &&
          a.params.every((p, i) => sameType(p.type, b.params[i].type));
      case 'int': return a.size === b.size && a.signed === b.signed && a.rank === b.rank;
      default: return false;
    }
  }
  C.sameType = sameType;

  /* --------------------------------------------------------------- лексер */
  const PUNCTS = ['...', '<<=', '>>=', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||',
    '*=', '/=', '%=', '+=', '-=', '&=', '^=', '|=', '##',
    '[', ']', '(', ')', '{', '}', '.', '&', '*', '+', '-', '~', '!', '/', '%', '<', '>', '^', '|',
    '?', ':', ';', '=', ',', '#'];

  /**
   * Разбивает текст на токены препроцессора.
   * Токен: {k:'id'|'num'|'char'|'str'|'punct'|'other', v, line, col, bol, sp, file}
   */
  function tokenize(src, file, lineBase, c23) {
    // c23 — допустим разделитель цифр: 1'000'000.
    // lineBase — сколько строк стоит перед этим файлом в общем тексте программы из нескольких файлов.
    // Склейка строк «\ + перевод строки» с сохранением номеров строк.
    let text = '';
    const lines = [], cols = [];
    let line = 1 + (lineBase || 0), col = 1;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '\\' && (src[i + 1] === '\n' || (src[i + 1] === '\r' && src[i + 2] === '\n'))) {
        i += src[i + 1] === '\r' ? 2 : 1;
        line++; col = 1;
        continue;
      }
      if (ch === '\r') continue;
      text += ch; lines.push(line); cols.push(col);
      if (ch === '\n') { line++; col = 1; } else col++;
    }
    lines.push(line); cols.push(col);

    const toks = [];
    let i = 0, sp = false, atBol = true;   // logical line start: a spliced line continues the previous one
    const n = text.length;
    const err = (msg, at) => { throw new CError(msg, lines[at], cols[at]); };

    while (i < n) {
      const ch = text[i];
      if (ch === '\n') { i++; sp = true; atBol = true; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\v') { i++; sp = true; continue; }
      if (ch === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; sp = true; continue; }
      if (ch === '/' && text[i + 1] === '*') {
        const start = i;
        i += 2;
        while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++;
        if (i >= n) err('unterminated comment\nНезакрытый комментарий: нет */', start);
        i += 2; sp = true; continue;
      }
      const start = i;
      const tline = lines[i];
      const tok = { k: '', v: '', line: tline, col: cols[i], bol: atBol, sp, file };
      sp = false;
      atBol = false;

      if (/[A-Za-z_]/.test(ch) || ch.charCodeAt(0) > 127 && /\p{L}/u.test(ch)) {
        // Префиксы строк и символов: L, u, U, u8
        const m = /^(u8|u|U|L)(["'])/.exec(text.slice(i, i + 3));
        if (m) {
          tok.prefix = m[1];
          i += m[1].length;
        } else {
          while (i < n && /[A-Za-z0-9_]/.test(text[i])) i++;
          if (i === start) {
            err(`stray '${ch}' in program\nРусские буквы можно писать только внутри строк "…" и комментариев`, start);
          }
          tok.k = 'id'; tok.v = text.slice(start, i);
          toks.push(tok);
          continue;
        }
      }
      const c0 = text[i];
      if (/[0-9]/.test(c0) || (c0 === '.' && /[0-9]/.test(text[i + 1]))) {
        i++;
        while (i < n) {
          const c = text[i];
          if ((c === '+' || c === '-') && /[eEpP]/.test(text[i - 1]) && !/^0[xX]/.test(text.slice(start, i)) ||
            (c === '+' || c === '-') && /[pP]/.test(text[i - 1])) { i++; continue; }
          if (/[0-9A-Za-z_.]/.test(c)) { i++; continue; }
          if (c23 && c === "'" && /[0-9A-Za-z]/.test(text[i + 1] || '')) { i++; continue; }
          break;
        }
        tok.k = 'num'; tok.v = text.slice(start, i);
        if (c23) tok.v = tok.v.replace(/'/g, '');
        toks.push(tok);
        continue;
      }
      if (c0 === '"' || c0 === "'") {
        const q = c0;
        i++;
        while (i < n && text[i] !== q) {
          if (text[i] === '\n') err(q === '"' ? 'missing terminating " character\nУ строки нет закрывающей кавычки "' :
            "missing terminating ' character\nУ символьной константы нет закрывающей кавычки '", start);
          if (text[i] === '\\') i++;
          i++;
        }
        if (i >= n) err('missing terminating quote\nНезакрытая кавычка', start);
        i++;
        tok.k = q === '"' ? 'str' : 'char';
        tok.v = text.slice(start, i);
        toks.push(tok);
        continue;
      }
      let p = null;
      for (const cand of PUNCTS) {
        if (text.startsWith(cand, i)) { p = cand; break; }
      }
      if (p) {
        i += p.length;
        tok.k = 'punct'; tok.v = p;
        toks.push(tok);
        continue;
      }
      if (/\p{L}/u.test(c0)) {
        err(`stray '${c0}' in program\nРусские буквы можно писать только внутри строк "…" и комментариев`, start);
      }
      err(`stray '${c0}' in program\nНедопустимый символ в тексте программы`, start);
    }
    return toks;
  }
  C.tokenize = tokenize;

  /* ------------------------------------------------- разбор литералов */
  const SIMPLE_ESC = { n: 10, t: 9, r: 13, '0': 0, a: 7, b: 8, f: 12, v: 11, '\\': 92, "'": 39, '"': 34, '?': 63 };

  /** Превращает тело литерала (без кавычек) в массив байт UTF-8. */
  function unescapeBytes(body, tok) {
    const out = [];
    const enc = new TextEncoder();
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch !== '\\') {
        const cp = body.codePointAt(i);
        if (cp < 128) out.push(cp);
        else {
          const s = String.fromCodePoint(cp);
          for (const b of enc.encode(s)) out.push(b);
          if (cp > 0xffff) i++;
        }
        continue;
      }
      const e = body[++i];
      if (e in SIMPLE_ESC && !(e === '0' && /[0-7]/.test(body[i + 1] || ''))) { out.push(SIMPLE_ESC[e]); continue; }
      if (/[0-7]/.test(e)) {
        let s = e;
        while (s.length < 3 && /[0-7]/.test(body[i + 1] || '')) s += body[++i];
        out.push(parseInt(s, 8) & 255);
        continue;
      }
      if (e === 'x') {
        let s = '';
        while (/[0-9a-fA-F]/.test(body[i + 1] || '')) s += body[++i];
        if (!s) throw new CError('\\x used with no following hex digits\nПосле \\x нужны шестнадцатеричные цифры', tok.line, tok.col);
        out.push(parseInt(s, 16) & 255);
        continue;
      }
      if (e === 'u' || e === 'U') {
        const len = e === 'u' ? 4 : 8;
        const s = body.substr(i + 1, len);
        i += len;
        for (const b of enc.encode(String.fromCodePoint(parseInt(s, 16)))) out.push(b);
        continue;
      }
      // Like gcc: a warning, and the backslash is dropped.
      tok.escWarn = `unknown escape sequence '\\${e}'\nНеизвестная управляющая последовательность: обратная черта отброшена. Чтобы напечатать саму черту, пишите \\\\`;
      for (const x of enc.encode(e)) out.push(x);
    }
    return out;
  }
  C.unescapeBytes = unescapeBytes;

  /** Содержимое строки L"…" или символа L'…' в единицах wchar_t (16 бит, UTF-16 — как у MinGW). */
  C.wideUnits = function (body, tok) {
    const out = [];
    for (const m of body.matchAll(/\\(?:x[0-9a-fA-F]+|[0-7]{1,3}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[^])|[^\\]+/g)) {
      const s = m[0];
      if (s[0] !== '\\') { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); continue; }
      if (/^\\x[0-9a-fA-F]/.test(s)) out.push(parseInt(s.slice(2), 16) & 0xffff);
      else if (/^\\[0-7]/.test(s)) out.push(parseInt(s.slice(1), 8) & 0xffff);
      else if (/^\\[uU]/.test(s)) { const ch = String.fromCodePoint(parseInt(s.slice(2), 16)); for (let i = 0; i < ch.length; i++) out.push(ch.charCodeAt(i)); }
      else out.push(...unescapeBytes(s, tok));
    }
    return out;
  };
  /** Можно ли строкой init (узел 'str') инициализировать массив типа t: размер элемента равен размеру символа. */
  C.strFits = function (t, init) {
    const u = unq(t);
    if (u.kind !== 'array') return false;
    const el = unq(u.of);
    return el.kind === 'int' && el.size === (init.lit.unit || 1);
  };

  /** Значение символьной константы: {value, warn?} */
  function charValue(tok) {
    const bytes = unescapeBytes(tok.v.slice(1, -1), tok);
    if (bytes.length === 0) throw new CError("empty character constant\nПустая символьная константа ''", tok.line, tok.col);
    if (bytes.length === 1) {
      const b = bytes[0];
      return { value: b > 127 ? b - 256 : b };      // char знаковый
    }
    let v = 0;
    for (const b of bytes) v = ((v << 8) | b) | 0;
    return {
      value: v,
      warn: 'multi-character character constant ' + tok.v + '\nОдин char хранит один байт. Нелатинская буква в UTF-8 занимает несколько байт — для неё нужна строка "…", а не символ \'…\''
    };
  }
  C.charValue = charValue;

  /** Целая или вещественная константа: {type, value} */
  function numberValue(text, tok) {
    const bad = () => new CError(`invalid number '${text}'\nНеправильная числовая константа`, tok && tok.line, tok && tok.col);
    let m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)([uUlL]*)$/.exec(text);
    if (m) {
      const body = m[1], suf = m[2].toLowerCase();
      let big;
      if (/^0[xX]/.test(body)) big = BigInt(body);
      else if (/^0[bB]/.test(body)) big = BigInt(body);
      else if (body.length > 1 && body[0] === '0') {
        if (/[89]/.test(body)) throw new CError(`invalid digit in octal constant '${text}'\nЧисло с ведущим нулём — восьмеричное, а цифр 8 и 9 в нём не бывает`, tok && tok.line, tok && tok.col);
        big = BigInt('0o' + body.slice(1));
      } else big = BigInt(body);
      const dec = !/^0/.test(body) || body === '0';
      const u = suf.includes('u');
      const ll = suf.includes('ll');
      const l = !ll && suf.includes('l');
      if (!/^(u?(l|ll)?|(l|ll)u?)$/.test(suf)) throw bad();
      let cands;
      if (u) cands = ll ? [T.ullong] : l ? [T.ulong, T.ullong] : [T.uint, T.ulong, T.ullong];
      else if (dec) cands = ll ? [T.llong] : l ? [T.long, T.llong] : [T.int, T.long, T.llong];
      else cands = ll ? [T.llong, T.ullong] : l ? [T.long, T.ulong, T.llong, T.ullong] :
        [T.int, T.uint, T.long, T.ulong, T.llong, T.ullong];
      for (const t of cands) {
        const bits = BigInt(t.size * 8 - (t.signed ? 1 : 0));
        if (big < (1n << bits)) return { type: t, value: t.size === 8 ? big : Number(big) };
      }
      return { type: T.ullong, value: BigInt.asUintN(64, big), warn: 'integer constant is too large for its type\nЦелая константа слишком велика' };
    }
    m = /^((?:[0-9]*\.[0-9]+|[0-9]+\.?)(?:[eE][+-]?[0-9]+)?)([fFlL]?)$/.exec(text);
    if (m && (/[.eE]/.test(m[1]))) {
      const v = parseFloat(m[1]);
      const s = m[2].toLowerCase();
      if (s === 'f') return { type: T.float, value: Math.fround(v) };
      if (s === 'l') return { type: T.ldouble, value: v };
      return { type: T.double, value: v };
    }
    throw bad();
  }
  C.numberValue = numberValue;

  /* ---------------------------------------------------------- препроцессор */

  function cloneTok(t, extra) { return Object.assign({}, t, extra); }

  function stringifyTokens(toks) {
    let s = '';
    toks.forEach((t, i) => {
      if (i > 0 && t.sp) s += ' ';
      if (t.k === 'str' || t.k === 'char') s += t.v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      else s += t.v;
    });
    return '"' + s + '"';
  }

  /**
   * Препроцессор. opts.headers: имя → {text}; opts.onInclude(name) вызывается для стандартных заголовков.
   * Возвращает {tokens, macros, included, warnings}.
   */
  function preprocess(src, opts) {
    opts = opts || {};
    const macros = new Map();
    const included = new Set();
    const onceFiles = new Set();   // свои файлы с #pragma once
    const warnings = [];
    const out = [];
    const def = (name, bodyText, params) => {
      macros.set(name, { name, params: params || null, body: bodyText ? tokenize(bodyText, '<builtin>') : [], builtin: true });
    };
    def('__STDC__', '1');
    const c23 = opts.std === 'c23';
    def('__STDC_VERSION__', c23 ? '202311L' : '201112L');
    def('__STDC_HOSTED__', '1');
    def('__CVM__', '1');
    def('_WIN32', '1');
    def('__MINGW32__', '1');
    def('__GNUC__', '6');
    def('__i386__', '1');
    macros.set('__LINE__', { name: '__LINE__', special: 'line' });
    macros.set('__FILE__', { name: '__FILE__', special: 'file' });
    macros.set('__DATE__', { name: '__DATE__', special: 'date' });
    macros.set('__TIME__', { name: '__TIME__', special: 'time' });
    const startedAt = new Date();      // одна дата на всю компиляцию, как у настоящего компилятора
    /** Текст для __DATE__ ("Nov  5 2026", день в поле из двух знаков) и __TIME__ ("09:05:00"). */
    const stamp = (kind) => {
      const two = (n) => String(n).padStart(2, '0');
      if (kind === 'time') return `${two(startedAt.getHours())}:${two(startedAt.getMinutes())}:${two(startedAt.getSeconds())}`;
      const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][startedAt.getMonth()];
      return `${month} ${String(startedAt.getDate()).padStart(2, ' ')} ${startedAt.getFullYear()}`;
    };
    macros.set('__func__', null); macros.delete('__func__');

    function err(msg, t) { throw new CError(msg, t && t.line, t && t.col); }

    function expandAll(input) {
      input = input.slice();
      const res = [];
      let i = 0;
      while (i < input.length) {
        const t = input[i];
        if (t.k !== 'id' || !macros.has(t.v) || (t.hs && t.hs.has(t.v))) { res.push(t); i++; continue; }
        const m = macros.get(t.v);
        if (m.special === 'line') { res.push(cloneTok(t, { k: 'num', v: String(t.line - lineBaseOf(t.file) + lineShift(t).add) })); i++; continue; }
        if (m.special === 'date' || m.special === 'time') { res.push(cloneTok(t, { k: 'str', v: '"' + stamp(m.special) + '"' })); i++; continue; }
        if (m.special === 'file') { res.push(cloneTok(t, { k: 'str', v: '"' + (lineShift(t).name || t.file || 'main.c') + '"' })); i++; continue; }
        const hs = new Set(t.hs || []);
        hs.add(m.name);
        if (!m.params) {
          const repl = m.body.map((b, j) => cloneTok(b, {
            line: t.line, col: t.col, file: t.file, hs, sp: j === 0 ? t.sp : b.sp, bol: false, fromMacro: m.name
          }));
          input.splice(i, 1, ...pasteTokens(repl, t));
          continue;
        }
        // Функциональный макрос: нужна открывающая скобка.
        if (!(input[i + 1] && input[i + 1].k === 'punct' && input[i + 1].v === '(')) { res.push(t); i++; continue; }
        let j = i + 2, depth = 0;
        const args = [[]];
        for (; j < input.length; j++) {
          const a = input[j];
          if (a.k === 'punct' && a.v === '(') depth++;
          else if (a.k === 'punct' && a.v === ')') { if (depth === 0) break; depth--; }
          else if (a.k === 'punct' && a.v === ',' && depth === 0 &&
            !(m.variadic && args.length > m.params.length)) { args.push([]); continue; }
          args[args.length - 1].push(a);
        }
        if (j >= input.length) err(`unterminated argument list invoking macro '${m.name}'\nНезакрытый вызов макроса`, t);
        if (args.length === 1 && args[0].length === 0 && m.params.length === 0) args.length = 0;
        const need = m.params.length;
        if (m.variadic) {
          while (args.length < need + 1) args.push([]);
        } else if (args.length !== need) {
          err(`macro '${m.name}' requires ${need} arguments, but ${args.length} given\nНеверное число аргументов макроса`, t);
        }
        const names = m.params.concat(m.variadic ? ['__VA_ARGS__'] : []);
        const expanded = new Map();
        const repl = [];
        const body = m.body;
        for (let b = 0; b < body.length; b++) {
          const bt = body[b];
          if (bt.k === 'punct' && bt.v === '#' && body[b + 1] && body[b + 1].k === 'id' && names.includes(body[b + 1].v)) {
            const arg = args[names.indexOf(body[b + 1].v)];
            repl.push(cloneTok(bt, { k: 'str', v: stringifyTokens(arg), sp: bt.sp }));
            b++;
            continue;
          }
          if (bt.k === 'id' && names.includes(bt.v)) {
            const idx = names.indexOf(bt.v);
            const nearPaste = (body[b - 1] && body[b - 1].v === '##') || (body[b + 1] && body[b + 1].v === '##');
            let at;
            if (nearPaste) at = args[idx];
            else {
              if (!expanded.has(idx)) expanded.set(idx, expandAll(args[idx]));
              at = expanded.get(idx);
            }
            at.forEach((x, q) => repl.push(cloneTok(x, { sp: q === 0 ? bt.sp : x.sp })));
            if (nearPaste && at.length === 0) repl.push({ k: 'placemarker', v: '' });
            continue;
          }
          repl.push(cloneTok(bt));
        }
        const final = pasteTokens(repl, t).filter(x => x.k !== 'placemarker').map((x, q) => cloneTok(x, {
          line: t.line, col: t.col, file: t.file, hs: new Set([...(x.hs || []), ...hs]),
          sp: q === 0 ? t.sp : x.sp, bol: false, fromMacro: m.name
        }));
        input.splice(i, j - i + 1, ...final);
      }
      return res;
    }

    function pasteTokens(list, at) {
      const res = [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.k === 'punct' && t.v === '##' && res.length && list[i + 1]) {
          const left = res.pop(), right = list[++i];
          const text = left.v + right.v;
          if (!text) { res.push({ k: 'placemarker', v: '' }); continue; }
          let nt;
          try { nt = tokenize(text, at.file); } catch (e) { nt = []; }
          if (nt.length !== 1) err(`pasting forms '${text}', an invalid preprocessing token\nОперация ## дала некорректный токен`, at);
          res.push(cloneTok(left, { k: nt[0].k, v: nt[0].v }));
          continue;
        }
        res.push(t);
      }
      return res;
    }

    function evalIf(toks, at) {
      // defined X / defined(X)
      const pre = [];
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.k === 'id' && t.v === 'defined') {
          let name;
          if (toks[i + 1] && toks[i + 1].v === '(') { name = toks[i + 2]; i += 3; }
          else { name = toks[i + 1]; i += 1; }
          if (!name || name.k !== 'id') err("operator 'defined' requires an identifier\nПосле defined нужно имя макроса", t);
          pre.push(cloneTok(t, { k: 'num', v: macros.has(name.v) ? '1' : '0' }));
          continue;
        }
        pre.push(t);
      }
      const ex = expandAll(pre).map(t => t.k === 'id' ? cloneTok(t, { k: 'num', v: c23 && t.v === 'true' ? '1' : '0' }) : t);
      let p = 0;
      const peek = () => ex[p] ? ex[p].v : undefined;
      const next = () => ex[p++];
      function prim() {
        const t = next();
        if (!t) err('#if with no expression\nНезаконченное выражение в #if', at);
        if (t.v === '(') { const v = cond(); if (next()?.v !== ')') err("missing ')' in expression\nНет закрывающей скобки в #if", at); return v; }
        if (t.v === '!') return prim() ? 0n : 1n;
        if (t.v === '-') return -prim();
        if (t.v === '+') return prim();
        if (t.v === '~') return ~prim();
        if (t.k === 'num') { const nv = numberValue(t.v, t); return BigInt(Math.trunc(Number(nv.value))) === BigInt(nv.value) ? BigInt(nv.value) : BigInt(Math.trunc(Number(nv.value))); }
        if (t.k === 'char') return BigInt(charValue(t).value);
        err(`token '${t.v}' is not valid in preprocessor expressions\nНедопустимый токен в #if`, t);
      }
      const BIN = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
      function bin(level) {
        if (level >= BIN.length) return prim();
        let l = bin(level + 1);
        while (BIN[level].includes(peek())) {
          const op = next().v;
          const r = bin(level + 1);
          switch (op) {
            case '||': l = (l || r) ? 1n : 0n; break;
            case '&&': l = (l && r) ? 1n : 0n; break;
            case '|': l = l | r; break; case '^': l = l ^ r; break; case '&': l = l & r; break;
            case '==': l = l === r ? 1n : 0n; break; case '!=': l = l !== r ? 1n : 0n; break;
            case '<': l = l < r ? 1n : 0n; break; case '>': l = l > r ? 1n : 0n; break;
            case '<=': l = l <= r ? 1n : 0n; break; case '>=': l = l >= r ? 1n : 0n; break;
            case '<<': l = l << r; break; case '>>': l = l >> r; break;
            case '+': l = l + r; break; case '-': l = l - r; break; case '*': l = l * r; break;
            case '/': if (!r) err('division by zero in #if\nДеление на ноль в #if', at); l = l / r; break;
            case '%': if (!r) err('division by zero in #if\nДеление на ноль в #if', at); l = l % r; break;
          }
        }
        return l;
      }
      function cond() {
        const c = bin(0);
        if (peek() === '?') {
          next();
          const a = cond();
          if (next()?.v !== ':') err("expected ':' in #if\nНет : в условной операции", at);
          const b = cond();
          return c ? a : b;
        }
        return c;
      }
      const v = cond();
      if (p < ex.length) err('missing binary operator in #if\nЛишние токены в #if', at);
      return v !== 0n;
    }

    /* Строки файла программы из нескольких файлов нумеруются сквозь весь текст; __LINE__ — внутри файла. */
    const lineBaseOf = (file) => { const f = opts.userFiles && opts.userFiles.get(file); return f ? f.line - 1 : 0; };
    /* Директивы #line: файл → [{ from, add, name }]. Меняют только __LINE__ и __FILE__; сообщения машины
       по-прежнему называют настоящие строки — иначе редактор не показал бы место ошибки. */
    const lineMarks = new Map();
    const lineShift = (t) => {
      let r = { add: 0, name: null };
      for (const x of lineMarks.get(t.file) || []) if (t.line >= x.from) r = x;
      return r;
    };
    let depth = 0;                 // вложенность #include: защита от файла, который включает сам себя
    function run(src, file) {
      const toks = tokenize(src, file, lineBaseOf(file), c23);
      const cond = [];       // {active, taken, parentActive}
      let text = [];
      const active = () => cond.every(c => c.active);
      const flush = () => { if (text.length) { for (const t of expandAll(text)) out.push(packNow ? cloneTok(t, { pack: packNow }) : t); text = []; } };
      // #pragma pack(n): предел выравнивания полей (0 — обычное). Токены после директивы несут его в поле
      // pack, и разборщик структуры узнаёт предел по своему слову struct. Другие формы игнорируются.
      let packNow = 0;
      const packStack = [];
      const pragmaPack = (args) => {
        const w = args.map(x => x.v);
        if (w[0] !== '(' || w[w.length - 1] !== ')') return;
        const n = w.find(x => /^[0-9]+$/.test(x));
        if (w.includes('pop')) packNow = packStack.length ? packStack.pop() : 0;
        else if (w.includes('push')) packStack.push(packNow);
        else if (n == null) packNow = 0;
        if (n != null && [1, 2, 4, 8, 16].includes(Number(n))) packNow = Number(n);
      };
      let i = 0;
      while (i < toks.length) {
        const t = toks[i];
        if (t.k === 'punct' && t.v === '#' && t.bol) {
          let j = i + 1;
          const line = [];
          while (j < toks.length && !toks[j].bol) line.push(toks[j++]);
          i = j;
          const d = line[0];
          if (!d) continue;               // пустая директива
          const name = d.v;
          const rest = line.slice(1);
          if (name === 'ifdef' || name === 'ifndef' || name === 'if') {
            const parent = active();
            let v = false;
            if (parent) {
              if (name === 'if') v = evalIf(rest, d);
              else {
                if (!rest[0] || rest[0].k !== 'id') err(`no macro name given in #${name} directive\nПосле #${name} нужно имя макроса`, d);
                v = macros.has(rest[0].v) === (name === 'ifdef');
              }
            }
            cond.push({ active: parent && v, taken: v, parent });
            continue;
          }
          if (c23 && (name === 'elifdef' || name === 'elifndef')) {
            const c = cond[cond.length - 1];
            if (!c) err(`#${name} without #if\n#${name} без парного #if`, d);
            if (!rest[0] || rest[0].k !== 'id') err(`no macro name given in #${name} directive\nПосле #${name} нужно имя макроса`, d);
            if (c.taken || !c.parent) c.active = false;
            else { c.active = macros.has(rest[0].v) === (name === 'elifdef'); c.taken = c.active; }
            continue;
          }
          if (name === 'elif') {
            const c = cond[cond.length - 1];
            if (!c) err('#elif without #if\n#elif без парного #if', d);
            if (c.taken || !c.parent) c.active = false;
            else { c.active = evalIf(rest, d); c.taken = c.active; }
            continue;
          }
          if (name === 'else') {
            const c = cond[cond.length - 1];
            if (!c) err('#else without #if\n#else без парного #if', d);
            c.active = c.parent && !c.taken; c.taken = true;
            continue;
          }
          if (name === 'endif') {
            if (!cond.length) err('#endif without #if\n#endif без парного #if', d);
            cond.pop();
            continue;
          }
          if (!active()) continue;
          flush();
          if (name === 'define') {
            const nm = rest[0];
            if (!nm || nm.k !== 'id') err('macro names must be identifiers\nПосле #define нужно имя макроса', d);
            let body = rest.slice(1), params = null, variadic = false;
            if (body[0] && body[0].v === '(' && !body[0].sp) {
              params = [];
              let k = 1;
              for (; k < body.length && body[k].v !== ')'; k++) {
                if (body[k].v === ',') continue;
                if (body[k].v === '...') { variadic = true; continue; }
                if (body[k].k !== 'id') err('invalid macro parameter list\nНеправильный список параметров макроса', body[k]);
                params.push(body[k].v);
              }
              if (k >= body.length) err("missing ')' in macro parameter list\nНет ) в определении макроса", nm);
              body = body.slice(k + 1);
            }
            if (body[0]) body[0] = cloneTok(body[0], { sp: false });
            macros.set(nm.v, { name: nm.v, params, variadic, body, line: nm.line });
            continue;
          }
          if (name === 'undef') { if (rest[0]) macros.delete(rest[0].v); continue; }
          if (name === 'include') {
            let hname, sys;
            if (rest[0] && rest[0].k === 'str') { hname = rest[0].v.slice(1, -1); sys = false; }
            else if (rest[0] && rest[0].v === '<') {
              hname = '';
              for (let k = 1; k < rest.length && rest[k].v !== '>'; k++) hname += rest[k].v;
              sys = true;
            } else err('#include expects "FILENAME" or <FILENAME>\nПосле #include нужно <имя.h> или "имя.h"', d);
            const own = !sys && opts.userFiles && opts.userFiles.get(hname);
            if (own) {
              // Свой файл включается каждый раз: от повтора защищает он сам (#ifndef или #pragma once).
              if (onceFiles.has(hname)) continue;
              if (++depth > 50) err('#include nested too deeply\nФайл включает сам себя: не хватает защиты #ifndef … #endif', d);
              flush();
              run(own.text, hname);
              depth--;
              continue;
            }
            const h = opts.headers && opts.headers[hname];
            if (!h) {
              if (!sys) err(`${hname}: No such file or directory\nСреди файлов программы нет файла с таким именем`, d);
              err(`${hname}: header is not supported in the browser\nЭтот заголовок учебная машина не знает. Запустите программу через gcc`, d);
            }
            if (!included.has(hname)) {
              included.add(hname);
              run(h.text, hname);
            }
            continue;
          }
          if (name === 'error') err('#error ' + rest.map(x => x.v).join(' '), d);
          if (name === 'warning') { warnings.push({ line: d.line, msg: '#warning ' + rest.map(x => x.v).join(' ') }); continue; }
          if (name === 'pragma' && rest[0] && rest[0].v === 'once') { onceFiles.add(file); continue; }
          if (name === 'pragma' && rest[0] && rest[0].v === 'pack') { flush(); pragmaPack(rest.slice(1)); continue; }
          if (name === 'line') {
            const a = expandAll(rest);
            if (!a[0] || a[0].k !== 'num' || !/^[0-9]+$/.test(a[0].v)) err('#line directive requires a simple digit sequence\nПосле #line нужен номер строки', d);
            const prev = lineShift(d);
            const list = lineMarks.get(file) || [];
            // Следующая строка получает указанный номер; имя файла без второго аргумента остаётся прежним.
            list.push({ from: d.line + 1, add: Number(a[0].v) - (d.line + 1 - lineBaseOf(file)), name: a[1] && a[1].k === 'str' ? a[1].v.slice(1, -1) : prev.name });
            lineMarks.set(file, list);
            continue;
          }
          if (name === 'pragma' || name === 'ident') continue;
          err(`invalid preprocessing directive #${name}\nНеизвестная директива препроцессора`, d);
        }
        if (active()) text.push(t);
        i++;
      }
      flush();
      if (cond.length) err('unterminated #if\nНет #endif для #if/#ifdef', toks[toks.length - 1]);
    }

    run(src, opts.file || 'main.c');
    return { tokens: out, macros, included, warnings };
  }
  /* ------------------------------------------------ программа из нескольких файлов
     Весь текст хранится одной строкой, файлы разделены строками вида «//// stack.c». Для компилятора Си это
     комментарий. Номера строк во всех сообщениях сквозные — по общему тексту; where() переводит их в «файл:строка». */
  const FILE_MARK = /^\/\/\/\/[ \t]+([\w.-]+\.[chs])[ \t]*\r?$/;      // .s — ассемблер (урокам трека Assembly)
  /** Делит текст на файлы: [{ name, text, line }], line — номер первой строки файла в общем тексте. null — файл один. */
  C.splitFiles = function (src) {
    if (!/^\/\/\/\/[ \t]/.test(src)) return null;
    const parts = [];
    src.split('\n').forEach((l, i) => {
      const m = FILE_MARK.exec(l);
      if (m) parts.push({ name: m[1], lines: [], line: i + 2 });
      else if (parts.length) parts[parts.length - 1].lines.push(l);
    });
    return parts.length ? parts.map(p => ({ name: p.name, text: p.lines.join('\n') + '\n', line: p.line })) : null;
  };
  /** Место в программе для сообщения: «line 5» или «stack.c:5». */
  /* Файлы учебной платы (board.h, board.c из content/board) добавляются к программе, которая включает "board.h".
     Их строки нумеруются с BOARD_LINE: так они не пересекаются с текстом программы. */
  C.BOARD_LINE = 100000;
  const USES_BOARD = /^[ \t]*#[ \t]*include[ \t]*"board\.h"/m;
  /** Нужна ли программе учебная плата: включает "board.h" и не содержит своего файла с таким именем. */
  C.usesBoard = function (src) {
    return !!C.boardFiles && USES_BOARD.test(src) && !(C.splitFiles(src) || []).some(p => p.name === 'board.h');
  };
  /** Части платы в том же виде, что у splitFiles. */
  C.boardParts = function () {
    return Object.entries(C.boardFiles).map(([name, text], i) => ({ name, text, line: C.BOARD_LINE * (i + 1) + 1 }));
  };
  C.where = function (src, line) {
    if (line > C.BOARD_LINE) return `board:${line % C.BOARD_LINE}`;
    const parts = C.splitFiles(src);
    if (!parts) return 'line ' + line;
    let f = null;
    for (const p of parts) if (p.line <= line) f = p;
    return f ? `${f.name}:${line - f.line + 1}` : 'line ' + line;
  };
  /** Сквозные номера внутри готового сообщения машины («в строке 15», «malloc at line 15») переводит в «файл:строка».
      Программы из одного файла не меняются. Применять только к сообщениям машины, не к выводу программы. */
  C.localize = function (src, text) {
    if (!text || !C.splitFiles(src)) return text;
    return text.replace(/(?:в строке|\bline) (\d+)/g, (s, n) => (s.startsWith('в') ? 'в ' : '') + C.where(src, +n));
  };
  /** Номер строки общего текста по имени файла и строке в нём; 0 — такого файла нет. */
  C.globalLine = function (src, name, line) {
    const p = (C.splitFiles(src) || []).find(x => x.name === name);
    return p ? p.line + line - 1 : 0;
  };
  C.preprocess = preprocess;
})(typeof window !== 'undefined' ? window : globalThis);
