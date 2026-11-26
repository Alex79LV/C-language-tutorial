/* Ассемблер для вкладки Emulator: текст в синтаксисе Intel -> машинный код 8086 или 486.

   Понимает вывод gcc -S -masm=intel, вывод нашего компилятора (cc.js) и основные директивы MASM / emu8086
   (org, db, dw, dd, dup, equ, proc, endp). Результат assemble():
     { bytes, origin, entry, rows, symbols, dataStart, end }
   rows — строки листинга: { addr, bytes, ins, text, line (строка текста), cline (строка Си или 0), label }.
   Ошибки — Emu.AsmError с номером строки; сообщение в виде «English\nпо-русски», как во всём учебнике. */
'use strict';
(function (root) {
  const E = root.Emu;
  const { R8, R16, R32, SEG, CC, ALU } = E;

  class AsmError extends Error {
    constructor(message, hint, line) { super(message); this.hint = hint || ''; this.line = line || 0; }
  }
  E.AsmError = AsmError;

  const REGS = new Map();
  R8.forEach((n, r) => REGS.set(n, { t: 'r', r, s: 1 }));
  R16.forEach((n, r) => REGS.set(n, { t: 'r', r, s: 2 }));
  R32.forEach((n, r) => REGS.set(n, { t: 'r', r, s: 4 }));
  SEG.forEach((n, r) => REGS.set(n, { t: 's', r }));

  /* Синонимы мнемоник и условий. */
  const ALIAS = {
    sal: 'shl', repz: 'repe', repnz: 'repne', loopz: 'loope', loopnz: 'loopne', retn: 'ret', xlatb: 'xlat',
    pushad: 'pusha', popad: 'popa', pushfd: 'pushf', popfd: 'popf', iretd: 'iret',
  };
  const CCALIAS = { c: 'b', nae: 'b', nc: 'ae', nb: 'ae', z: 'e', nz: 'ne', na: 'be', nbe: 'a', pe: 'p', po: 'np', nge: 'l', nl: 'ge', ng: 'le', nle: 'g' };
  /* Команды без операндов и их коды; у команд с «размером» перед кодом может понадобиться префикс 66. */
  const SIMPLE = {
    daa: 0x27, das: 0x2F, aaa: 0x37, aas: 0x3F, nop: 0x90, wait: 0x9B, pushf: 0x9C, popf: 0x9D, sahf: 0x9E, lahf: 0x9F,
    int3: 0xCC, into: 0xCE, iret: 0xCF, xlat: 0xD7, hlt: 0xF4, cmc: 0xF5, clc: 0xF8, stc: 0xF9, cli: 0xFA, sti: 0xFB, cld: 0xFC, std: 0xFD,
    ret: 0xC3, retf: 0xCB,
  };
  const STRINGS = { movs: 0xA4, cmps: 0xA6, stos: 0xAA, lods: 0xAC, scas: 0xAE };
  const SHIFTS = { rol: 0, ror: 1, rcl: 2, rcr: 3, shl: 4, shr: 5, sar: 7 };

  const KNOWN = new Set([...ALU, ...Object.keys(SIMPLE), ...Object.keys(SHIFTS),
    'mov', 'push', 'pop', 'inc', 'dec', 'neg', 'not', 'mul', 'imul', 'div', 'idiv', 'lea', 'lds', 'les', 'xchg', 'test', 'movzx', 'movsx',
    'cbw', 'cwde', 'cwd', 'cdq', 'jmp', 'call', 'loop', 'loope', 'loopne', 'jcxz', 'jecxz', 'leave', 'enter', 'int', 'pusha', 'popa',
    'pushaw', 'popaw', 'ud2', 'in', 'out', 'aam', 'aad', 'bswap', 'xadd', 'cmpxchg', 'shld', 'shrd', 'bt', 'bts', 'btr', 'btc', 'bsf', 'bsr',
    ...CC.map(c => 'j' + c), ...CC.map(c => 'set' + c)]);
  for (const k in STRINGS) for (const z of ['b', 'w', 'd']) KNOWN.add(k + z);

  /* ---------------------------------------------------------------- лексика строки */
  /** Делит строку на лексемы: числа, имена, строки в кавычках, знаки. Комментарий отброшен. */
  function lex(text, line) {
    const out = [];
    const re = /\s+|(;|#).*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|0[xX][0-9a-fA-F]+|[0-9][0-9a-fA-F]*[hH]\b|[01]+[bB]\b|[0-9]+|[A-Za-z_.$?@][\w.$?@]*|<<|>>|./gy;
    let m;
    while (re.lastIndex < text.length && (m = re.exec(text))) {
      const s = m[0];
      if (/^\s/.test(s) || m[1]) continue;
      if (/^["']/.test(s)) {
        if (s.length < 2 || s[s.length - 1] !== s[0]) throw new AsmError('missing closing quote', 'Нет закрывающей кавычки', line);
        out.push({ k: 'str', v: s.slice(1, -1), q: s[0] });
      } else if (/^[0-9]/.test(s)) {
        const v = /^0[xX]/.test(s) ? parseInt(s, 16) : /[hH]$/.test(s) ? parseInt(s.slice(0, -1), 16) : /^[01]+[bB]$/.test(s) ? parseInt(s.slice(0, -1), 2)
          : s.length > 1 && s[0] === '0' && /^[0-7]+$/.test(s) && text.includes('.ascii') ? parseInt(s, 8) : parseInt(s, 10);
        if (Number.isNaN(v)) throw new AsmError(`bad number '${s}'`, 'Неправильное число', line);
        out.push({ k: 'num', v, s });
      } else if (/^[A-Za-z_.$?@]/.test(s)) out.push({ k: 'id', v: s });
      else out.push({ k: 'p', v: s });
    }
    return out;
  }

  /** Байты строки с управляющими последовательностями в стиле gcc. */
  function strBytes(s) {
    const out = [];
    const enc = new TextEncoder();
    for (let i = 0; i < s.length;) {
      if (s[i] === '\\') {
        const m = /^\\([0-7]{1,3})/.exec(s.slice(i));
        if (m) { out.push(parseInt(m[1], 8) & 255); i += m[0].length; continue; }
        const x = /^\\x([0-9a-fA-F]{1,2})/.exec(s.slice(i));
        if (x) { out.push(parseInt(x[1], 16)); i += x[0].length; continue; }
        const c = s[i + 1];
        out.push({ n: 10, t: 9, r: 13, b: 8, f: 12, '"': 34, "'": 39, '\\': 92 }[c] || c.charCodeAt(0));
        i += 2;
        continue;
      }
      const cp = String.fromCodePoint(s.codePointAt(i));
      out.push(...enc.encode(cp));
      i += cp.length;
    }
    return out;
  }

  /* ---------------------------------------------------------------- кодирование одной команды */
  /**
   * Кодирует команду. ins: { mn, ops, rep, seg }, числа уже вычислены; у операндов-чисел и смещений
   * с sym:true поле всегда полной ширины (значение зависит от адресов и может измениться).
   * opt: { bits, ip, near } — near:true велит взять длинную форму перехода. Возвращает массив байтов.
   */
  function encode(ins, opt) {
    const bits = opt.bits, old = bits === 16, word = bits / 8;
    const { mn, ops } = ins;
    const fail = (msg, hint) => { throw new AsmError(msg, hint); };
    const bad = () => fail(`invalid operands for '${mn}'`, `Команда ${mn} не работает с такими операндами`);
    const need = (what) => { if (old) fail(`'${what || mn}' needs a newer CPU than 8086`, 'У процессора 8086 такой команды нет: она появилась позже'); };
    const [a, b, c] = ops;
    const isR = (o) => o && o.t === 'r', isM = (o) => o && o.t === 'm', isI = (o) => o && o.t === 'i', isS = (o) => o && o.t === 's';
    const rm = (o) => isR(o) || isM(o);
    /* Размер операции: из регистра или указания PTR. */
    const sizeOf = (...os) => {
      let s = 0;
      for (const o of os) if (isR(o)) { if (s && s !== o.s) fail('operand sizes do not match', 'Размеры операндов разные'); s = o.s; }
      for (const o of os) if (isM(o) && o.s) { if (s && s !== o.s) fail('operand sizes do not match', 'Размеры операндов разные'); s = s || o.s; }
      if (!s) fail('operand size is not specified', 'Не указан размер операнда: добавьте BYTE PTR, WORD PTR или DWORD PTR');
      if (s === 4 && old) fail('32-bit operands need a 386 or newer', 'У 8086 нет 32-битных регистров и операций');
      return s;
    };
    const out = [];
    const num = (v, n) => { for (let i = 0; i < n; i++) out.push((v >>> (8 * i)) & 255); };
    let as = word;
    for (const o of ops) if (isM(o) && o.as) as = o.as;
    const prefix = (s) => {
      let seg = ins.seg != null ? ins.seg : (ops.find(o => isM(o) && o.seg != null) || {}).seg;
      // Сегмент, который процессор возьмёт и сам, префикса не требует (GNU as делает так же).
      const m = ops.find(isM), def = m && (m.base === 5 || (m.base === 4 && as === 4)) ? 2 : 3;
      if (seg === def) seg = null;
      if (as !== word) out.push(0x67);
      if (s === (old ? 4 : 2) && s !== word) out.push(0x66);
      if (ins.rep) out.push(ins.rep === 'repne' ? 0xF2 : 0xF3);
      if (seg != null) out.push([0x26, 0x2E, 0x36, 0x3E, 0x64, 0x65][seg]);
    };
    const fits8 = (o, s) => {
      if (o.sym) return false;
      const full = s === 4 ? o.v | 0 : s === 2 ? (o.v << 16) >> 16 : o.v;
      return full >= -128 && full <= 127;
    };
    const checkImm = (o, s) => {
      if (o.sym) return;
      const lo = -(2 ** (8 * s - 1)), hi = 2 ** (8 * s) - 1;
      if (o.v < lo || o.v > hi) fail(`value ${o.v} does not fit in ${s} byte(s)`, `Число ${o.v} не помещается в ${s * 8} бит`);
    };
    /** Байт ModRM, SIB и смещение. field — поле reg. */
    function modrm(field, o) {
      if (isR(o)) { out.push(0xC0 | (field << 3) | o.r); return; }
      const { base, index, scale } = o, d = o.disp | 0;
      if (as === 2) {
        const table = [['bx', 'si'], ['bx', 'di'], ['bp', 'si'], ['bp', 'di'], ['si'], ['di'], ['bp'], ['bx']];
        if (base == null && index == null) { out.push((field << 3) | 6); num(o.disp, 2); return; }
        const names = [base, index].filter(x => x != null).map(r => R16[r]).sort();
        const low = table.findIndex(t => t.slice().sort().join() === names.join());
        if (low < 0 || scale > 1) fail('invalid 16-bit address', 'В 16-битной адресации можно сочетать только BX или BP с SI или DI');
        if (!o.sym && d === 0 && low !== 6) out.push((field << 3) | low);
        else if (!o.sym && d >= -128 && d <= 127) { out.push(0x40 | (field << 3) | low); num(d, 1); }
        else { out.push(0x80 | (field << 3) | low); num(d, 2); }
        return;
      }
      if (base == null && index == null) { out.push((field << 3) | 5); num(o.disp, 4); return; }
      const sib = index != null || base === 4;
      if (base == null) { out.push((field << 3) | 4, (Math.log2(scale) << 6) | (index << 3) | 5); num(o.disp, 4); return; }
      const mod = !o.sym && d === 0 && base !== 5 ? 0 : !o.sym && d >= -128 && d <= 127 ? 1 : 2;
      out.push((mod << 6) | (field << 3) | (sib ? 4 : base));
      if (sib) out.push((Math.log2(scale || 1) << 6) | ((index == null ? 4 : index) << 3) | base);
      if (mod === 1) num(d, 1); else if (mod === 2) num(d, 4);
    }
    const op = (s, code, field, o) => { prefix(s); out.push(code | (s === 1 ? 0 : 1)); modrm(field, o); };
    const none = (n) => { if (ops.length !== n) fail(`'${mn}' expects ${n} operand(s)`, `У команды ${mn} должно быть операндов: ${n}`); };

    if (mn in SIMPLE && !ops.length) { prefix(); out.push(SIMPLE[mn]); return out; }
    const sm = /^(movs|cmps|stos|lods|scas)([bwd])$/.exec(mn);
    if (sm && !ops.length) {
      const s = { b: 1, w: 2, d: 4 }[sm[2]];
      if (s === 4) need();
      prefix(s);
      out.push(STRINGS[sm[1]] | (s === 1 ? 0 : 1));
      return out;
    }
    const ai = ALU.indexOf(mn);
    if (ai >= 0) {
      none(2);
      if (isI(b)) {
        if (!rm(a)) bad();
        const s = sizeOf(a);
        checkImm(b, s);
        if (s !== 1 && fits8(b, s)) { prefix(s); out.push(0x83); modrm(ai, a); num(b.v, 1); }
        else if (isR(a) && a.r === 0) { prefix(s); out.push((ai << 3) | (s === 1 ? 4 : 5)); num(b.v, s); }
        else { op(s, 0x80, ai, a); num(b.v, s); }
        return out;
      }
      const s = sizeOf(a, b);
      if (rm(a) && isR(b)) op(s, ai << 3, b.r, a);
      else if (isR(a) && isM(b)) op(s, (ai << 3) | 2, a.r, b);
      else bad();
      return out;
    }
    if (mn in SHIFTS) {
      none(2);
      if (!rm(a)) bad();
      const s = sizeOf(a), f = SHIFTS[mn];
      if (isI(b)) {
        if (b.v === 1) op(s, 0xD0, f, a);
        else { need(`${mn} by a constant`); op(s, 0xC0, f, a); num(b.v, 1); }
      } else if (isR(b) && b.r === 1 && b.s === 1) op(s, 0xD2, f, a);
      else fail('shift count must be a number or CL', 'Счётчик сдвига — число или регистр CL');
      return out;
    }
    switch (mn) {
      case 'mov': {
        none(2);
        if (isS(a)) {
          if (!rm(b)) fail('a segment register is loaded from a register or memory', 'В сегментный регистр число записать нельзя: загрузите его сначала в AX');
          if (a.r === 1) fail('CS cannot be loaded with mov', 'CS меняют только переходы и вызовы');
          prefix(); out.push(0x8E); modrm(a.r, b); return out;
        }
        if (isS(b)) { if (!rm(a)) bad(); prefix(isR(a) ? a.s : 0); out.push(0x8C); modrm(b.r, a); return out; }
        if (isI(b)) {
          if (!rm(a)) bad();
          const s = sizeOf(a);
          checkImm(b, s);
          if (isR(a)) { prefix(s); out.push((s === 1 ? 0xB0 : 0xB8) + a.r); } else op(s, 0xC6, 0, a);
          num(b.v, s);
          return out;
        }
        const s = sizeOf(a, b);
        const direct = (m) => isM(m) && m.base == null && m.index == null;
        if (isR(a) && a.r === 0 && direct(b)) { prefix(s); out.push(s === 1 ? 0xA0 : 0xA1); num(b.disp, as); }
        else if (isR(b) && b.r === 0 && direct(a)) { prefix(s); out.push(s === 1 ? 0xA2 : 0xA3); num(a.disp, as); }
        else if (rm(a) && isR(b)) op(s, 0x88, b.r, a);
        else if (isR(a) && isM(b)) op(s, 0x8A, a.r, b);
        else fail('memory-to-memory move is not possible', 'Переслать из памяти в память одной командой mov нельзя: нужен регистр');
        return out;
      }
      case 'push':
        none(1);
        if (isS(a)) { if (a.r > 3) need(); if (a.r > 3) out.push(0x0F, a.r === 4 ? 0xA0 : 0xA8); else out.push((a.r << 3) | 6); return out; }
        if (isI(a)) { need('push constant'); if (fits8(a, word)) { out.push(0x6A); num(a.v, 1); } else { out.push(0x68); num(a.v, word); } return out; }
        if (isR(a)) { if (a.s === 1) bad(); prefix(sizeOf(a)); out.push(0x50 + a.r); return out; }
        { const s = a.s || word; if (s === 1) bad(); prefix(s); out.push(0xFF); modrm(6, a); return out; }
      case 'pop':
        none(1);
        if (isS(a)) { if (a.r === 1) bad(); out.push((a.r << 3) | 7); return out; }
        if (isR(a)) { if (a.s === 1) bad(); prefix(sizeOf(a)); out.push(0x58 + a.r); return out; }
        if (!isM(a)) bad();
        prefix(a.s || word); out.push(0x8F); modrm(0, a);
        return out;
      case 'inc': case 'dec': {
        none(1);
        if (!rm(a)) bad();
        const s = sizeOf(a), d = mn === 'dec' ? 1 : 0;
        if (isR(a) && s !== 1) { prefix(s); out.push(0x40 + d * 8 + a.r); } else op(s, 0xFE, d, a);
        return out;
      }
      case 'not': case 'neg': case 'mul': case 'div': case 'idiv':
        none(1);
        if (!rm(a)) bad();
        op(sizeOf(a), 0xF6, { not: 2, neg: 3, mul: 4, div: 6, idiv: 7 }[mn], a);
        return out;
      case 'imul': {
        if (ops.length === 1) { if (!rm(a)) bad(); op(sizeOf(a), 0xF6, 5, a); return out; }
        need('imul with two operands');
        if (!isR(a)) bad();
        if (isI(b) || isI(c)) {
          const src = isI(b) ? a : b, k = isI(b) ? b : c;
          const s = sizeOf(a, src);
          prefix(s);
          if (fits8(k, s)) { out.push(0x6B); modrm(a.r, src); num(k.v, 1); } else { out.push(0x69); modrm(a.r, src); num(k.v, s); }
          return out;
        }
        if (!rm(b)) bad();
        prefix(sizeOf(a, b)); out.push(0x0F, 0xAF); modrm(a.r, b);
        return out;
      }
      case 'test':
        none(2);
        if (isI(b)) {
          if (!rm(a)) bad();
          const s = sizeOf(a);
          if (isR(a) && a.r === 0) { prefix(s); out.push(s === 1 ? 0xA8 : 0xA9); } else op(s, 0xF6, 0, a);
          num(b.v, s);
          return out;
        }
        { const [m, r] = isR(b) ? [a, b] : [b, a]; if (!rm(m) || !isR(r)) bad(); op(sizeOf(a, b), 0x84, r.r, m); return out; }
      case 'xchg': {
        none(2);
        const [m, r] = isR(b) ? [a, b] : [b, a];
        if (!rm(m) || !isR(r)) bad();
        const s = sizeOf(a, b);
        if (s !== 1 && isR(m) && (m.r === 0 || r.r === 0)) { prefix(s); out.push(0x90 + (m.r === 0 ? r.r : m.r)); } else op(s, 0x86, r.r, m);
        return out;
      }
      case 'lea': case 'lds': case 'les':
        none(2);
        if (!isR(a) || !isM(b)) bad();
        if (a.s === 1) bad();
        { const s = sizeOf(a); prefix(s); out.push({ lea: 0x8D, lds: 0xC5, les: 0xC4 }[mn]); modrm(a.r, b); return out; }
      case 'movzx': case 'movsx':
        none(2); need();
        if (!isR(a) || !rm(b)) bad();
        if (!b.s) fail('operand size is not specified', 'Не указан размер: BYTE PTR или WORD PTR');
        prefix(a.s); out.push(0x0F, (mn === 'movzx' ? 0xB6 : 0xBE) | (b.s === 1 ? 0 : 1)); modrm(a.r, b);
        return out;
      case 'cbw': case 'cwd': none(0); if (!old) out.push(0x66); out.push(mn === 'cbw' ? 0x98 : 0x99); return out;
      case 'cwde': case 'cdq': none(0); need(); out.push(mn === 'cwde' ? 0x98 : 0x99); return out;
      case 'ud2': none(0); need(); out.push(0x0F, 0x0B); return out;
      case 'leave': none(0); need(); out.push(0xC9); return out;
      case 'pusha': case 'pushaw': case 'popa': case 'popaw':
        none(0); need();
        if (mn.endsWith('w') && !old) out.push(0x66);
        out.push(mn.startsWith('push') ? 0x60 : 0x61);
        return out;
      case 'enter': none(2); need(); out.push(0xC8); num(a.v, 2); num(b.v, 1); return out;
      case 'ret': case 'retf': none(1); if (!isI(a)) bad(); out.push(mn === 'ret' ? 0xC2 : 0xCA); num(a.v, 2); return out;
      case 'int': none(1); if (!isI(a)) bad(); if (a.v === 3) out.push(0xCC); else out.push(0xCD, a.v & 255); return out;
      case 'aam': case 'aad': out.push(mn === 'aam' ? 0xD4 : 0xD5, ops.length ? a.v & 255 : 10); return out;
      case 'in': case 'out': {
        none(2);
        const [acc, port] = mn === 'in' ? [a, b] : [b, a];
        if (!isR(acc) || acc.r !== 0) fail('only AL, AX or EAX can be used with ports', 'С портами работают только AL, AX и EAX');
        prefix(acc.s);
        const base = (mn === 'in' ? 0xE4 : 0xE6) | (acc.s === 1 ? 0 : 1);
        if (isI(port)) { if (port.v > 255) fail('port number must be 0..255 or in DX', 'Номер порта больше 255 указывают в DX'); out.push(base, port.v); }
        else if (isR(port) && port.r === 2 && port.s === 2) out.push(base | 8);
        else bad();
        return out;
      }
      case 'bswap': none(1); need(); if (!isR(a) || a.s !== 4) bad(); out.push(0x0F, 0xC8 + a.r); return out;
      case 'xadd': case 'cmpxchg': none(2); need(); if (!rm(a) || !isR(b)) bad();
        { const s = sizeOf(a, b); prefix(s); out.push(0x0F, (mn === 'xadd' ? 0xC0 : 0xB0) | (s === 1 ? 0 : 1)); modrm(b.r, a); return out; }
      case 'shld': case 'shrd': {
        none(3); need();
        const s = sizeOf(a, b), k = mn === 'shld' ? 0xA4 : 0xAC;
        prefix(s); out.push(0x0F, isI(c) ? k : k + 1); modrm(b.r, a);
        if (isI(c)) num(c.v, 1);
        return out;
      }
      case 'bt': case 'bts': case 'btr': case 'btc': {
        none(2); need();
        const k = ['bt', 'bts', 'btr', 'btc'].indexOf(mn), s = isI(b) ? sizeOf(a) : sizeOf(a, b);
        prefix(s);
        if (isI(b)) { out.push(0x0F, 0xBA); modrm(4 + k, a); num(b.v, 1); } else { out.push(0x0F, [0xA3, 0xAB, 0xB3, 0xBB][k]); modrm(b.r, a); }
        return out;
      }
      case 'bsf': case 'bsr': none(2); need(); prefix(sizeOf(a, b)); out.push(0x0F, mn === 'bsf' ? 0xBC : 0xBD); modrm(a.r, b); return out;
      case 'jmp': case 'call':
        none(1);
        if (a.t === 'far') { out.push(mn === 'jmp' ? 0xEA : 0x9A); num(a.v, 2); num(a.sel, 2); return out; }
        if (isI(a)) {
          if (mn === 'jmp' && !opt.near) {
            const d = rel(2);
            if (d >= -128 && d <= 127) { out.push(0xEB, d & 255); return out; }
            return 'near';
          }
          out.push(mn === 'jmp' ? 0xE9 : 0xE8);
          num(rel(1 + word), word);
          return out;
        }
        if (!rm(a)) bad();
        prefix(isR(a) ? a.s : a.s || word); out.push(0xFF); modrm(mn === 'jmp' ? (a.far ? 5 : 4) : a.far ? 3 : 2, a);
        return out;
      case 'loop': case 'loope': case 'loopne': case 'jcxz': case 'jecxz': {
        none(1);
        if (mn === 'jcxz' && !old) out.push(0x67);
        const d = rel(out.length + 2);
        if (d < -128 || d > 127) fail(`'${mn}' target is too far`, `Команда ${mn} прыгает не дальше 127 байтов`);
        out.push({ loopne: 0xE0, loope: 0xE1, loop: 0xE2, jcxz: 0xE3, jecxz: 0xE3 }[mn], d & 255);
        return out;
      }
    }
    const cc = mn[0] === 'j' ? CC.indexOf(mn.slice(1)) : -1;
    if (cc >= 0) {
      none(1);
      if (!isI(a)) bad();
      if (!opt.near) {
        const d = rel(2);
        if (d >= -128 && d <= 127) { out.push(0x70 | cc, d & 255); return out; }
        return 'near';
      }
      if (old) {                       // у 8086 нет длинных условных переходов: обходим jmp обратным условием
        out.push(0x70 | (cc ^ 1), 3, 0xE9);
        num(rel(5), 2);
      } else { out.push(0x0F, 0x80 | cc); num(rel(6), 4); }
      return out;
    }
    if (mn.startsWith('set')) {
      const k = CC.indexOf(mn.slice(3));
      if (k >= 0) { none(1); need(); if (!rm(a) || (isR(a) && a.s !== 1)) bad(); prefix(1); out.push(0x0F, 0x90 | k); modrm(0, a); return out; }
    }
    bad();

    /** Расстояние до цели от конца команды длиной n. */
    function rel(n) { return old ? (((a.v - opt.ip - n) << 16) >> 16) : (a.v - opt.ip - n) | 0; }
  }
  E.encode = encode;

  /* ---------------------------------------------------------------- весь текст */
  /**
   * Собирает программу. opt:
   *   model    '8086' | '486';
   *   origin   адрес начала кода (по умолчанию 0x100 и 0x1000);
   *   external (имя) -> адрес функции библиотеки или null.
   */
  function assemble(text, opt) {
    const bits = opt.model === '8086' ? 16 : 32, word = bits / 8;
    let origin = opt.origin != null ? opt.origin : bits === 16 ? 0x100 : 0x1000;
    const items = { text: [], data: [], bss: [] };
    const syms = new Map();           // имя -> { sec, item } | { abs } | { equ: лексемы }
    const dataSize = new Map();       // имя переменной MASM -> размер элемента
    let sec = 'text', cline = 0, hasMain = false, entryName = null;
    const lines = text.split(/\r?\n/);
    let L = 0;
    const err = (m, h) => { throw new AsmError(m, h, L); };

    const key = (n) => n;             // имена чувствительны к регистру, как в gcc
    function define(name, value) {
      if (REGS.has(name.toLowerCase())) err(`'${name}' is a register name`, 'Имя регистра нельзя использовать как метку');
      if (syms.has(key(name))) err(`symbol '${name}' is already defined`, `Метка «${name}» уже есть`);
      syms.set(key(name), value);
    }
    const here = () => ({ sec, at: items[sec].length });
    const add = (it) => { items[sec].push(Object.assign(it, { line: L, cline: sec === 'text' ? cline : 0 })); };

    let skip = false;                 // внутри отладочных секций gcc (.debug_*): они эмулятору не нужны
    for (const raw of lines) {
      L++;
      if (/^\s*\.section\s+\.(debug|eh_frame|drectve)/.test(raw)) { skip = true; continue; }
      if (skip && /^\s*\.(text|data|bss|section)\b/.test(raw)) skip = false;
      if (skip) continue;
      const trimmed = raw.trim();
      if (!trimmed || trimmed[0] === ';' || trimmed[0] === '#' || trimmed.startsWith('/')) continue;
      let toks = lex(raw, L);
      // Метки в начале строки.
      while (toks.length >= 2 && toks[0].k === 'id' && toks[1].k === 'p' && toks[1].v === ':' && !SEG.includes(toks[0].v.toLowerCase())) {
        define(toks[0].v, here());
        add({ k: 'label', name: toks[0].v });
        toks = toks.slice(2);
      }
      if (!toks.length) continue;
      const first = toks[0].k === 'id' ? toks[0].v : '';
      const low = first.toLowerCase();
      const second = toks[1] && toks[1].k === 'id' ? toks[1].v.toLowerCase() : toks[1] ? toks[1].v : '';

      // Директивы MASM вида «имя директива …».
      if (['db', 'dw', 'dd'].includes(second) && !KNOWN.has(low)) {
        define(first, here());
        const n = { db: 1, dw: 2, dd: 4 }[second];
        dataSize.set(first, n);
        add({ k: 'label', name: first });
        data(toks.slice(2), n);
        continue;
      }
      if (second === 'equ' || second === '=') { define(first, { equ: toks.slice(2), line: L }); continue; }
      if (second === 'proc') { define(first, here()); add({ k: 'label', name: first }); continue; }
      if (second === 'endp' || second === 'ends' || second === 'segment') continue;
      switch (low) {
        case 'db': case 'dw': case 'dd': data(toks.slice(1), { db: 1, dw: 2, dd: 4 }[low]); continue;
        case 'org': {
          const v = evalConst(toks.slice(1));
          if (items.text.length && items.text.some(i => i.k !== 'label')) err('org must come before the code', 'org ставят в начале программы');
          origin = v;
          continue;
        }
        case 'end': case 'endp': case 'ends': case 'name': case 'title': case 'page': case 'include': case 'assume': case '.model': case '.stack':
          continue;
        case '.code': case '.text': sec = 'text'; continue;
        case '.data': case '.rodata': case '.rdata': sec = 'data'; continue;
        case '.bss': sec = 'bss'; continue;
        case '.section': {
          const n = (toks[1] && toks[1].v || '').toLowerCase();
          sec = /text/.test(n) ? 'text' : /bss/.test(n) ? 'bss' : 'data';
          continue;
        }
        case '.globl': case '.global': case 'public': if (toks[1] && /^_?main$/.test(toks[1].v)) hasMain = true; continue;
        case '.long': case '.int': case '.4byte': data(toks.slice(1), 4); continue;
        case '.word': case '.short': case '.value': case '.2byte': case '.hword': data(toks.slice(1), 2); continue;
        case '.byte': data(toks.slice(1), 1); continue;
        case '.ascii': case '.asciz': case '.string':
          for (const t of toks.slice(1)) if (t.k === 'str') add({ k: 'data', bytes: strBytes(t.v).concat(low === '.ascii' ? [] : [0]) });
          continue;
        case '.space': case '.zero': case '.skip': add({ k: 'data', bytes: new Array(evalConst(split(toks.slice(1))[0])).fill(0) }); continue;
        case '.align': case '.balign': add({ k: 'align', n: Math.max(1, evalConst(split(toks.slice(1))[0])) }); continue;
        case '.p2align': add({ k: 'align', n: 1 << evalConst(split(toks.slice(1))[0]) }); continue;
        case '.comm': case '.lcomm': {
          const a = split(toks.slice(1)), nm = a[0][0].v, size = evalConst(a[1]), save = sec;
          sec = 'bss';
          add({ k: 'align', n: 4 });
          define(nm, here());
          add({ k: 'label', name: nm });
          add({ k: 'data', bytes: new Array(size).fill(0) });
          sec = save;
          continue;
        }
        case '.loc': { const n = toks.filter(t => t.k === 'num'); cline = n[1] && n[0].v === 1 ? n[1].v : 0; continue; }   // файл 1 — сама программа, остальные — заголовки
        case '.entry': entryName = toks[1].v; continue;
        case '.equ': case '.set': define(toks[1].v, { equ: toks.slice(3), line: L }); continue;      // .equ имя, выражение
      }
      if (first[0] === '.') {
        if (/^\.(intel_syntax|file|ident|def|scl|type|endef|size|cfi|stab|weak|arch|code\d\d|386|486|8086)/.test(low)) continue;
        err(`unknown directive '${first}'`, 'Неизвестная директива');
      }
      add(instruction(toks));
    }
    L = 0;

    /* ---- разбор частей строки */
    function split(toks) {
      const out = [[]];
      let depth = 0;
      for (const t of toks) {
        if (t.k === 'p' && (t.v === '(' || t.v === '[')) depth++;
        if (t.k === 'p' && (t.v === ')' || t.v === ']')) depth--;
        if (t.k === 'p' && t.v === ',' && depth === 0) out.push([]); else out[out.length - 1].push(t);
      }
      return out;
    }
    function data(toks, n) {
      for (const part of split(toks)) {
        const d = part.findIndex(t => t.k === 'id' && t.v.toLowerCase() === 'dup');
        if (d > 0) {
          const count = evalConst(part.slice(0, d));
          const inner = part.slice(d + 1).filter(t => !(t.k === 'p' && (t.v === '(' || t.v === ')')));
          const q = inner.length === 1 && inner[0].v === '?';
          const v = q ? 0 : inner[0] && inner[0].k === 'str' ? inner[0].v.charCodeAt(0) : evalConst(inner);
          for (let i = 0; i < count; i++) add({ k: 'expr', toks: [{ k: 'num', v }], n });
        } else if (part.length === 1 && part[0].k === 'str' && (n === 1 || part[0].v.length !== 1)) {
          if (n !== 1) err('a string needs db', 'Строки объявляют через db');
          add({ k: 'data', bytes: Array.from(new TextEncoder().encode(part[0].v)) });
        } else if (part.length === 1 && part[0].v === '?') add({ k: 'data', bytes: new Array(n).fill(0) });
        else if (part.length) add({ k: 'expr', toks: part, n });
      }
    }
    /** Команда: мнемоника, префиксы и операнды, ещё без вычисления имён. */
    function instruction(toks) {
      let i = 0, rep = null, segp = null;
      for (;;) {
        let w = toks[i] && toks[i].k === 'id' ? toks[i].v.toLowerCase() : '';
        if (w === 'rep' || w === 'repe' || w === 'repz') { rep = 'rep'; i++; }
        else if (w === 'repne' || w === 'repnz') { rep = 'repne'; i++; }
        else if (w === 'lock') i++;
        else if (SEG.includes(w) && toks[i + 1]) { segp = SEG.indexOf(w); i++; if (toks[i].v === ':') i++; }
        else break;
      }
      if (!toks[i]) err('instruction expected', 'После префикса нужна команда');
      let mn = toks[i].v.toLowerCase();
      mn = ALIAS[mn] || mn;
      const j = /^(j|set)([a-z]+)$/.exec(mn);
      if (j && CCALIAS[j[2]]) mn = j[1] + CCALIAS[j[2]];
      if (!KNOWN.has(mn)) {
        if (/^f[a-z]/.test(mn)) err(`floating-point instruction '${mn}' is not supported`, 'Команды с плавающей точкой (x87) эмулятор не поддерживает');
        if (toks[i + 1] && toks[i + 1].k === 'id') err(`unknown instruction '${toks[i].v}'`, 'Неизвестная команда или директива');
        err(`unknown instruction '${toks[i].v}'`, 'Неизвестная команда');
      }
      let ops = toks.length > i + 1 ? split(toks.slice(i + 1)) : [];
      // gcc пишет movsd/stosd с операндами не в Intel-синтаксисе; строковым командам операнды не нужны.
      if (/^(movs|cmps|stos|lods|scas)[bwd]$/.test(mn)) ops = [];
      return { k: 'ins', mn, rep, seg: segp, ops: ops.map(parseOperand) };
    }
    /** Операнд: регистр, число/имя или память. Имена остаются выражениями до второго прохода. */
    function parseOperand(toks) {
      let size = 0, seg = null, far = false, bracket = false, offset = false;
      const t0 = toks[0];
      if (!t0) err('operand expected', 'Не хватает операнда');
      if (toks.length === 1 && t0.k === 'id' && REGS.has(t0.v.toLowerCase())) return Object.assign({}, REGS.get(t0.v.toLowerCase()));
      // Дальний адрес: 0F000h:0FFF0h
      if (toks.length === 3 && toks[0].k === 'num' && toks[1].v === ':' && toks[2].k === 'num') return { t: 'far', sel: toks[0].v, v: toks[2].v };
      const expr = [];                 // лексемы адресного выражения или константы
      const regs = [];                 // { r, s, scale }
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i], w = t.k === 'id' ? t.v.toLowerCase() : '';
        const next = toks[i + 1];
        if (w === 'byte' || w === 'word' || w === 'dword' || w === 'b' && next && next.v === '.' || w === 'w.' || w === 'b.') {
          size = w[0] === 'b' ? 1 : w[0] === 'w' ? 2 : 4;
          if (next && next.k === 'id' && next.v.toLowerCase() === 'ptr') i++;
          continue;
        }
        if (w === 'qword' || w === 'tbyte' || w === 'fword') err(`'${t.v}' operands are not supported`, 'Такой размер операнда не поддерживается');
        if (w === 'ptr' || w === 'short' || w === 'near') continue;
        if (w === 'far') { far = true; continue; }
        if (w === 'offset') { offset = true; if (next && next.k === 'id' && next.v.toUpperCase() === 'FLAT') i += 2; continue; }
        if (w === 'flat' && next && next.v === ':') { i++; continue; }
        if (SEG.includes(w) && next && next.v === ':') { seg = SEG.indexOf(w); i++; bracket = true; continue; }
        if (t.k === 'p' && (t.v === '[' || t.v === ']')) {
          bracket = true;
          if (t.v === '[' && expr.length && !/^[-+*(]$/.test(String(expr[expr.length - 1].v))) expr.push({ k: 'p', v: '+' });   // имя[индекс]
          continue;
        }
        if (w && REGS.has(w) && REGS.get(w).t === 'r') {
          let scale = 1;
          if (next && next.v === '*' && toks[i + 2] && toks[i + 2].k === 'num') { scale = toks[i + 2].v; i += 2; }
          else if (expr.length >= 2 && expr[expr.length - 1].v === '*' && expr[expr.length - 2].k === 'num') { scale = expr[expr.length - 2].v; expr.splice(-2); }
          const sign = expr.length && expr[expr.length - 1].v === '-' ? -1 : 1;
          if (sign < 0) err('a register cannot be subtracted in an address', 'В адресе регистр можно только прибавлять');
          regs.push(Object.assign({ scale }, REGS.get(w)));
          // Число 0 вместо регистра держит выражение правильным: знаки вокруг остаются на месте.
          expr.push({ k: 'num', v: 0 });
          continue;
        }
        expr.push(t);
      }
      if (!bracket && !regs.length && expr.length === 1 && expr[0].k === 'str') return { t: 'i', expr: [{ k: 'num', v: charValue(expr[0].v) }] };
      if (!bracket && regs.length) err('registers in an expression need brackets', 'Адрес с регистрами пишут в квадратных скобках');
      const masm = expr.find(t => t.k === 'id' && dataSizeKnown(t.v));
      if (!bracket && !size && !offset && masm) return { t: 'mv', expr, name: masm.v, seg };            // переменная MASM: размер из db/dw
      if (!bracket && !size) return { t: 'i', expr, offset, jumpFar: far };
      if (!bracket && offset) return { t: 'i', expr, offset };
      const m = { t: 'm', base: null, index: null, scale: 1, seg, s: size, expr: expr.length ? expr : [{ k: 'num', v: 0 }], far };
      let as = 0;
      for (const r of regs) {
        if (r.s === 1) err('an 8-bit register cannot hold an address', 'Адрес не может быть в 8-битном регистре');
        if (as && as !== r.s) err('address registers of different sizes', 'Регистры в адресе разного размера');
        as = r.s;
      }
      m.as = as || word;
      const sc = regs.filter(r => r.scale > 1), un = regs.filter(r => r.scale === 1);
      if (regs.length > 2 || sc.length > 1) err('too many registers in the address', 'В адресе не больше двух регистров');
      if (sc.length) { m.index = sc[0].r; m.scale = sc[0].scale; if (un.length) m.base = un[0].r; } else {
        if (un.length) m.base = un[0].r;
        if (un.length > 1) m.index = un[1].r;
        if (m.as === 4 && m.index === 4) [m.base, m.index] = [m.index, m.base];
        // 16-битная адресация: база — BX или BP.
        if (m.as === 2 && m.base != null && m.base !== 3 && m.base !== 5 && m.index != null && (m.index === 3 || m.index === 5)) [m.base, m.index] = [m.index, m.base];
      }
      if (![1, 2, 4, 8].includes(m.scale)) err('scale must be 1, 2, 4 or 8', 'Множитель индекса — 1, 2, 4 или 8');
      if (m.as === 2 && bits === 32 && regs.length) err('16-bit addresses are not supported on the 486 model', 'В 32-битном режиме адресуйте через 32-битные регистры');
      return m;
    }
    function dataSizeKnown(n) { return dataSize.has(n) || masmLater.has(n); }
    function charValue(s) { let v = 0; for (const b of strBytes(s)) v = (v << 8) | b; return v >>> 0; }
    /** Константа, известная сразу (без меток). */
    function evalConst(toks) {
      const r = evaluate(toks, null);
      if (r.sym) err('a constant is expected', 'Здесь нужно число');
      return r.v;
    }
    /** Вычисляет выражение. addrOf(имя) -> адрес; null — метки ещё не известны. */
    function evaluate(toks, addrOf) {
      let i = 0, sym = false;
      const prec = { '|': 1, '^': 2, '&': 3, '<<': 4, '>>': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
      function prim() {
        const t = toks[i++];
        if (!t) err('expression expected', 'Не хватает выражения');
        if (t.k === 'num') return t.v;
        if (t.k === 'str') return charValue(t.v);
        if (t.k === 'p' && t.v === '-') return -prim();
        if (t.k === 'p' && t.v === '+') return prim();
        if (t.k === 'p' && t.v === '~') return ~prim();
        if (t.k === 'p' && t.v === '(') { const v = bin(0); if (!toks[i] || toks[i].v !== ')') err("missing ')'", 'Нет закрывающей скобки'); i++; return v; }
        if (t.k === 'p' && t.v === '$') { sym = true; return addrOf ? addrOf('$') : 0; }
        if (t.k === 'id') {
          const s = syms.get(key(t.v));
          if (s && s.equ) { const r = evaluate(s.equ, addrOf); if (r.sym) sym = true; return r.v; }
          sym = true;
          return addrOf ? addrOf(t.v) : 0;
        }
        err(`unexpected '${t.v}'`, 'Лишний символ в выражении');
      }
      function bin(min) {
        let l = prim();
        for (;;) {
          const t = toks[i];
          if (!t || t.k !== 'p' || !(t.v in prec) || prec[t.v] <= min) return l;
          i++;
          const r = bin(prec[t.v]);
          switch (t.v) {
            case '+': l += r; break; case '-': l -= r; break; case '*': l *= r; break; case '/': l = Math.trunc(l / r); break; case '%': l %= r; break;
            case '&': l &= r; break; case '|': l |= r; break; case '^': l ^= r; break; case '<<': l <<= r; break; case '>>': l >>= r; break;
          }
        }
      }
      const v = bin(0);
      if (i < toks.length) err(`unexpected '${toks[i].v}'`, 'Лишний символ в выражении');
      return { v, sym };
    }

    /* ---- раскладка: размеры зависят от длины переходов, поэтому повторяем, пока они не перестанут расти */
    const all = [...items.text, ...items.data, ...items.bss];
    let dataStart = 0, bssStart = 0, end = 0;
    const secStart = {};
    function layout() {
      let a = origin;
      for (const name of ['text', 'data', 'bss']) {
        if (name !== 'text') a = Math.ceil(a / 16) * 16;
        secStart[name] = a;
        if (name === 'data') dataStart = a;
        if (name === 'bss') bssStart = a;
        for (const it of items[name]) {
          it.addr = a;
          if (it.k === 'align') it.size = (it.n - (a % it.n)) % it.n;
          else if (it.k === 'label') it.size = 0;
          else if (it.k === 'data') it.size = it.bytes.length;
          else if (it.k === 'expr') it.size = it.n;
          else if (it.size == null) it.size = 2;
          a += it.size;
        }
        items[name].endAddr = a;
      }
      end = a;
    }
    const externals = new Map();
    function addrOf(it) {
      return (name) => {
        if (name === '$') return it.addr;
        const s = syms.get(key(name));
        if (s) {
          const list = items[s.sec];
          return s.at < list.length ? list[s.at].addr : list.endAddr;
        }
        const ext = opt.external && opt.external(name);
        if (ext != null) { externals.set(name, ext); return ext; }
        throw new AsmError(`undefined symbol '${name}'`, `Имя «${name}» нигде не определено`, it.line);
      };
    }
    function resolve(it) {
      const ops = it.ops.map(o => {
        if (o.t === 'r' || o.t === 's' || o.t === 'far') return o;
        const r = evaluate(o.expr, addrOf(it));
        if (o.t === 'i') return { t: 'i', v: r.v, sym: r.sym };
        if (o.t === 'mv') return { t: 'm', base: null, index: null, scale: 1, disp: r.v, sym: true, seg: o.seg, s: dataSize.get(o.name), as: word };
        return Object.assign({}, o, { disp: r.v, sym: r.sym });
      });
      // В MASM размер берётся у регистра, даже если переменная объявлена иначе.
      const reg = ops.find(o => o.t === 'r');
      it.ops.forEach((o, i) => { if (o.t === 'mv' && reg && !/^(movzx|movsx|shl|shr|sar|rol|ror|rcl|rcr)$/.test(it.mn)) ops[i].s = reg.s; });
      return { mn: it.mn, rep: it.rep, seg: it.seg, ops };
    }
    for (let round = 0; round < 60; round++) {
      layout();
      let grown = false;
      for (const it of all) {
        if (it.k !== 'ins') continue;
        L = it.line;
        try {
          let b = encode(resolve(it), { bits, ip: it.addr, near: it.near });
          if (b === 'near') { it.near = true; b = encode(resolve(it), { bits, ip: it.addr, near: true }); }
          if (b.length !== it.size) { it.size = b.length; grown = true; }
          it.bytes = b;
        } catch (e) {
          if (e instanceof AsmError && !e.line) e.line = it.line;
          throw e;
        }
      }
      if (!grown) break;
    }
    layout();

    /* ---- готовый образ памяти и листинг */
    const image = new Uint8Array(end - origin);
    const rows = [];
    let pending = [];
    for (const it of all) {
      const at = it.addr - origin;
      if (it.k === 'label') { pending.push(it.name); continue; }
      let bytes = it.bytes;
      if (it.k === 'ins') bytes = encode(resolve(it), { bits, ip: it.addr, near: it.near });
      else if (it.k === 'expr') {
        L = it.line;
        const v = evaluate(it.toks, addrOf(it)).v;
        bytes = [];
        for (let i = 0; i < it.n; i++) bytes.push((v >>> (8 * i)) & 255);
      } else if (it.k === 'align') bytes = new Array(it.size).fill(items.text.includes(it) ? 0x90 : 0);
      image.set(bytes, at);
      if (it.k === 'ins') {
        // Длинный условный переход 8086 разворачивается в две команды — показываем обе.
        let off = 0;
        while (off < bytes.length) {
          const ins = E.decode((i) => image[at + off + i], it.addr + off, bits);
          rows.push({ addr: it.addr + off, bytes: bytes.slice(off, off + ins.len), ins, line: it.line, cline: it.cline, labels: pending });
          pending = [];
          off += ins.len;
        }
      } else if (it.k !== 'align' && bytes.length && items.text.includes(it)) {
        rows.push({ addr: it.addr, bytes, ins: null, line: it.line, cline: 0, labels: pending });
        pending = [];
      } else if (!items.text.includes(it)) pending = [];
    }
    const symbols = new Map();
    for (const [n, s] of syms) if (!s.equ) { const l = items[s.sec]; symbols.set(n, s.at < l.length ? l[s.at].addr : l.endAddr); }
    for (const [n, a] of externals) symbols.set(n, a);
    const textEnd = items.text.endAddr;
    const sections = { text: [origin, textEnd], data: [dataStart, items.data.endAddr], bss: [bssStart, end] };
    // Без .entry выполнение 32-битной программы начинается с _main, если он есть, иначе с первой команды.
    const entry = entryName && symbols.has(entryName) ? symbols.get(entryName) : !entryName && bits === 32 && symbols.has('_main') ? symbols.get('_main') : null;
    return { bytes: image, origin, rows, symbols, externals, sections, end, entry, dataSize };
  }
  /* Имена переменных MASM, объявленных ниже места использования: при разборе операнда их ещё нет в dataSize.
     Заполняется перед сборкой быстрым просмотром текста. */
  const masmLater = new Set();
  E.assemble = function (text, opt) {
    masmLater.clear();
    for (const m of text.matchAll(/^[ \t]*([A-Za-z_]\w*)[ \t]+(db|dw|dd)\b/gim)) if (!KNOWN.has(m[1].toLowerCase())) masmLater.add(m[1]);
    return assemble(text, opt);
  };
})(typeof window !== 'undefined' ? window : globalThis);
