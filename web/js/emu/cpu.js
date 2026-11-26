/* Процессоры 8086 и 486 для вкладки Emulator.
   decode() разбирает машинный код в команду, Cpu.exec() выполняет её, format() печатает текст.

   Команда — объект { mn, ops, size, rep, seg, len }:
     mn   — мнемоника в нижнем регистре; size — размер операции в байтах (1, 2, 4);
     ops  — операнды: { t:'r', r, s } регистр общего назначения номер r размером s байт,
            { t:'s', r } сегментный регистр, { t:'m', base, index, scale, disp, seg, s, as } память,
            { t:'i', v, s } число, { t:'rel', v } абсолютный адрес перехода, { t:'far', sel, v } дальний адрес;
     rep  — 'rep', 'repe' или 'repne' у строковых команд.

   8086 работает в реальном режиме: линейный адрес = сегмент * 16 + смещение, 1 МБ памяти.
   486 — в 32-битном плоском режиме, как программа Windows или Linux: сегменты не учитываются,
   страница 0 недоступна, чтобы разыменование NULL давало ошибку. Чисел с плавающей точкой (x87) нет.
   Наружу: window.Emu (Cpu, decode, format, CpuFault, таблицы имён). */
'use strict';
(function (root) {
  const E = root.Emu = root.Emu || {};

  const R8 = ['al', 'cl', 'dl', 'bl', 'ah', 'ch', 'dh', 'bh'];
  const R16 = ['ax', 'cx', 'dx', 'bx', 'sp', 'bp', 'si', 'di'];
  const R32 = R16.map(x => 'e' + x);
  const SEG = ['es', 'cs', 'ss', 'ds', 'fs', 'gs'];
  const CC = ['o', 'no', 'b', 'ae', 'e', 'ne', 'be', 'a', 's', 'ns', 'p', 'np', 'l', 'ge', 'le', 'g'];
  const ALU = ['add', 'or', 'adc', 'sbb', 'and', 'sub', 'xor', 'cmp'];
  const SHIFT = ['rol', 'ror', 'rcl', 'rcr', 'shl', 'shr', 'shl', 'sar'];
  const EAX = 0, ECX = 1, EDX = 2, EBX = 3, ESP = 4, EBP = 5, ESI = 6, EDI = 7;
  const ES = 0, CS = 1, SS = 2, DS = 3;
  Object.assign(E, { R8, R16, R32, SEG, CC, ALU, SHIFT });

  /** Ошибка процессора: деление на ноль, неизвестная команда, обращение к чужой памяти. Текст — «English\nпо-русски». */
  class CpuFault extends Error {
    constructor(message, hint) { super(message); this.hint = hint || ''; }
  }
  E.CpuFault = CpuFault;

  const hex = (v, n) => (v >>> 0).toString(16).toUpperCase().padStart(n || 1, '0');
  E.hex = hex;

  /* ---------------------------------------------------------------- разбор машинного кода */

  /* Базовые и индексные регистры 16-битной адресации по полю r/m. */
  const RM16 = [[EBX, ESI], [EBX, EDI], [EBP, ESI], [EBP, EDI], [ESI, null], [EDI, null], [EBP, null], [EBX, null]];

  /**
   * Разбирает одну команду. read(i) возвращает байт со смещением i от её начала, ip — её адрес
   * (нужен, чтобы превратить относительные переходы в абсолютные). bits — 16 или 32.
   * Исключение CpuFault — код не команда или её нет у этого процессора.
   */
  function decode(read, ip, bits) {
    let p = 0, segOver = null, rep = null;
    let os = bits / 8, as = bits / 8;
    const old = bits === 16;                 // 8086: только команды 1978 года
    const u8 = () => read(p++);
    const s8 = () => (u8() << 24) >> 24;
    const u16 = () => { const a = u8(); return a | (u8() << 8); };
    const u32 = () => { const a = u16(); return (a | (u16() << 16)) >>> 0; };
    const imm = (s) => ({ t: 'i', v: s === 1 ? u8() : s === 2 ? u16() : u32(), s });
    const simm = (s) => ({ t: 'i', v: s === 4 ? s8() >>> 0 : s8() & 0xFFFF, s, short: true });
    const reg = (r, s) => ({ t: 'r', r, s });
    const bad = (b) => new CpuFault(`invalid instruction: byte ${hex(b, 2)}h`, old
      ? 'Процессор 8086 не знает такой команды. Возможно, программа выполняет данные вместо кода'
      : 'Нет такой команды. Возможно, программа выполняет данные вместо кода');
    const need = (b) => { if (old) throw bad(b); };
    let modrm = -1;
    const rmByte = () => { if (modrm < 0) modrm = u8(); return modrm; };
    const regField = () => (rmByte() >> 3) & 7;

    /** Операнд r/m размером s байт. */
    function rm(s) {
      const b = rmByte(), mod = b >> 6, low = b & 7;
      if (mod === 3) return reg(low, s);
      const m = { t: 'm', base: null, index: null, scale: 1, disp: 0, seg: segOver, s, as };
      if (as === 2) {
        if (mod === 0 && low === 6) m.disp = u16();
        else {
          [m.base, m.index] = RM16[low];
          m.disp = mod === 1 ? s8() : mod === 2 ? (u16() << 16) >> 16 : 0;
        }
        return m;
      }
      let base = low;
      if (low === 4) {
        const sib = u8();
        base = sib & 7;
        const idx = (sib >> 3) & 7;
        if (idx !== 4) { m.index = idx; m.scale = 1 << (sib >> 6); }
      }
      if (mod === 0 && base === 5) m.disp = u32() | 0;
      else {
        m.base = base;
        m.disp = mod === 1 ? s8() : mod === 2 ? u32() | 0 : 0;
      }
      return m;
    }
    const rel = (d) => ({ t: 'rel', v: 0, d });
    const mk = (mn, ops, size, extra) => {
      const ins = Object.assign({ mn, ops: ops || [], size: size || os, rep, seg: segOver, len: p, bits }, extra);
      for (const o of ins.ops) if (o.t === 'rel') o.v = bits === 16 ? (ip + p + o.d) & 0xFFFF : (ip + p + o.d) >>> 0;
      return ins;
    };
    const str = (mn, b) => mk(mn + (b & 1 ? (os === 2 ? 'w' : 'd') : 'b'), [], b & 1 ? os : 1);

    for (;;) {
      const b = u8();
      if (p > 15) throw bad(b);
      // Префиксы.
      if (b === 0x26 || b === 0x2E || b === 0x36 || b === 0x3E) { segOver = (b >> 3) & 3; continue; }
      if ((b === 0x64 || b === 0x65) && !old) { segOver = b - 0x60; continue; }
      if (b === 0x66 && !old) { os = os === 4 ? 2 : 4; continue; }
      if (b === 0x67 && !old) { as = as === 4 ? 2 : 4; continue; }
      if (b === 0xF0) continue;                                   // lock: процессор один, действия нет
      if (b === 0xF2 || b === 0xF3) { rep = b === 0xF2 ? 'repne' : 'rep'; continue; }

      if (b < 0x40 && (b & 7) < 6) {
        const mn = ALU[b >> 3], f = b & 7, s = f & 1 ? os : 1;
        if (f < 2) { const d = rm(s); return mk(mn, [d, reg(regField(), s)], s); }
        if (f < 4) { const d = rm(s); return mk(mn, [reg(regField(), s), d], s); }
        return mk(mn, [reg(EAX, s), imm(s)], s);
      }
      if (b < 0x20 && (b & 7) === 6) return mk('push', [{ t: 's', r: b >> 3 }], os);
      if (b < 0x20 && (b & 7) === 7 && b !== 0x0F) return mk('pop', [{ t: 's', r: b >> 3 }], os);
      switch (b) {
        case 0x27: return mk('daa'); case 0x2F: return mk('das');
        case 0x37: return mk('aaa'); case 0x3F: return mk('aas');
      }
      if (b >= 0x40 && b < 0x48) return mk('inc', [reg(b & 7, os)]);
      if (b >= 0x48 && b < 0x50) return mk('dec', [reg(b & 7, os)]);
      if (b >= 0x50 && b < 0x58) return mk('push', [reg(b & 7, os)]);
      if (b >= 0x58 && b < 0x60) return mk('pop', [reg(b & 7, os)]);
      if (b >= 0x60 && b < 0x70) need(b);
      if (b >= 0x70 && b < 0x80) return mk('j' + CC[b & 15], [rel(s8())]);
      if (b >= 0xB0 && b < 0xB8) return mk('mov', [reg(b & 7, 1), imm(1)], 1);
      if (b >= 0xB8 && b < 0xC0) return mk('mov', [reg(b & 7, os), imm(os)]);
      if (b > 0x90 && b < 0x98) return mk('xchg', [reg(b & 7, os), reg(EAX, os)]);
      if (b >= 0xD8 && b < 0xE0) throw new CpuFault('floating-point (x87) instructions are not supported', 'Сопроцессор с плавающей точкой этот эмулятор не поддерживает');
      switch (b) {
        case 0x0F: return two();
        case 0x60: return mk(os === 2 ? 'pushaw' : 'pusha'); case 0x61: return mk(os === 2 ? 'popaw' : 'popa');
        case 0x68: return mk('push', [imm(os)]);
        case 0x6A: return mk('push', [simm(os)]);
        case 0x69: { const s = rm(os); return mk('imul', [reg(regField(), os), s, imm(os)]); }
        case 0x6B: { const s = rm(os); return mk('imul', [reg(regField(), os), s, simm(os)]); }
        case 0x80: case 0x82: { const d = rm(1); return mk(ALU[regField()], [d, imm(1)], 1); }
        case 0x81: { const d = rm(os); return mk(ALU[regField()], [d, imm(os)]); }
        case 0x83: { const d = rm(os); return mk(ALU[regField()], [d, simm(os)]); }
        case 0x84: case 0x85: { const s = b & 1 ? os : 1, d = rm(s); return mk('test', [d, reg(regField(), s)], s); }
        case 0x86: case 0x87: { const s = b & 1 ? os : 1, d = rm(s); return mk('xchg', [d, reg(regField(), s)], s); }
        case 0x88: case 0x89: { const s = b & 1 ? os : 1, d = rm(s); return mk('mov', [d, reg(regField(), s)], s); }
        case 0x8A: case 0x8B: { const s = b & 1 ? os : 1, d = rm(s); return mk('mov', [reg(regField(), s), d], s); }
        case 0x8C: { const d = rm(2); if (regField() > 5) throw bad(b); return mk('mov', [d, { t: 's', r: regField() }], 2); }
        case 0x8D: { const m = rm(os); if (m.t !== 'm') throw bad(b); return mk('lea', [reg(regField(), os), m]); }
        case 0x8E: { const d = rm(2); if (regField() > 5 || regField() === CS) throw bad(b); return mk('mov', [{ t: 's', r: regField() }, d], 2); }
        case 0x8F: return mk('pop', [rm(os)]);
        case 0x90: return mk('nop');
        case 0x98: return mk(os === 2 ? 'cbw' : 'cwde'); case 0x99: return mk(os === 2 ? 'cwd' : 'cdq');
        case 0x9A: { const v = os === 2 ? u16() : u32(); return mk('call', [{ t: 'far', v, sel: u16() }]); }
        case 0x9B: return mk('wait');
        case 0x9C: return mk('pushf'); case 0x9D: return mk('popf');
        case 0x9E: return mk('sahf'); case 0x9F: return mk('lahf');
        case 0xA0: case 0xA1: case 0xA2: case 0xA3: {
          const s = b & 1 ? os : 1, m = { t: 'm', base: null, index: null, scale: 1, disp: as === 2 ? u16() : u32() | 0, seg: segOver, s, as, moffs: true };
          return mk('mov', b & 2 ? [m, reg(EAX, s)] : [reg(EAX, s), m], s);
        }
        case 0xA4: case 0xA5: return str('movs', b); case 0xA6: case 0xA7: return str('cmps', b);
        case 0xA8: case 0xA9: { const s = b & 1 ? os : 1; return mk('test', [reg(EAX, s), imm(s)], s); }
        case 0xAA: case 0xAB: return str('stos', b); case 0xAC: case 0xAD: return str('lods', b);
        case 0xAE: case 0xAF: return str('scas', b);
        case 0xC0: case 0xC1: { need(b); const s = b & 1 ? os : 1, d = rm(s); return mk(SHIFT[regField()], [d, imm(1)], s); }
        case 0xC2: return mk('ret', [imm(2)]); case 0xC3: return mk('ret');
        case 0xC4: case 0xC5: { const m = rm(os); if (m.t !== 'm') throw bad(b); return mk(b & 1 ? 'lds' : 'les', [reg(regField(), os), m]); }
        case 0xC6: { const d = rm(1); return mk('mov', [d, imm(1)], 1); }
        case 0xC7: { const d = rm(os); return mk('mov', [d, imm(os)]); }
        case 0xC8: { need(b); const n = imm(2); return mk('enter', [n, imm(1)]); }
        case 0xC9: need(b); return mk('leave');
        case 0xCA: return mk('retf', [imm(2)]); case 0xCB: return mk('retf');
        case 0xCC: return mk('int3'); case 0xCD: return mk('int', [imm(1)]);
        case 0xCE: return mk('into'); case 0xCF: return mk('iret');
        case 0xD0: case 0xD1: { const s = b & 1 ? os : 1, d = rm(s); return mk(SHIFT[regField()], [d, { t: 'i', v: 1, s: 1 }], s); }
        case 0xD2: case 0xD3: { const s = b & 1 ? os : 1, d = rm(s); return mk(SHIFT[regField()], [d, reg(ECX, 1)], s); }
        case 0xD4: { const n = imm(1); return mk('aam', n.v === 10 ? [] : [n]); }
        case 0xD5: { const n = imm(1); return mk('aad', n.v === 10 ? [] : [n]); }
        case 0xD7: return mk('xlat');
        case 0xE0: return mk('loopne', [rel(s8())]); case 0xE1: return mk('loope', [rel(s8())]);
        case 0xE2: return mk('loop', [rel(s8())]); case 0xE3: return mk(as === 2 ? 'jcxz' : 'jecxz', [rel(s8())]);
        case 0xE4: case 0xE5: { const s = b & 1 ? os : 1; return mk('in', [reg(EAX, s), imm(1)], s); }
        case 0xE6: case 0xE7: { const s = b & 1 ? os : 1; return mk('out', [imm(1), reg(EAX, s)], s); }
        case 0xE8: return mk('call', [rel(os === 2 ? (u16() << 16) >> 16 : u32() | 0)]);
        case 0xE9: return mk('jmp', [rel(os === 2 ? (u16() << 16) >> 16 : u32() | 0)]);
        case 0xEA: { const v = os === 2 ? u16() : u32(); return mk('jmp', [{ t: 'far', v, sel: u16() }]); }
        case 0xEB: return mk('jmp', [rel(s8())]);
        case 0xEC: case 0xED: { const s = b & 1 ? os : 1; return mk('in', [reg(EAX, s), reg(EDX, 2)], s); }
        case 0xEE: case 0xEF: { const s = b & 1 ? os : 1; return mk('out', [reg(EDX, 2), reg(EAX, s)], s); }
        case 0xF4: return mk('hlt'); case 0xF5: return mk('cmc');
        case 0xF6: case 0xF7: {
          const s = b & 1 ? os : 1, d = rm(s), g = regField();
          if (g < 2) return mk('test', [d, imm(s)], s);
          return mk(['', '', 'not', 'neg', 'mul', 'imul', 'div', 'idiv'][g], [d], s);
        }
        case 0xF8: return mk('clc'); case 0xF9: return mk('stc'); case 0xFA: return mk('cli');
        case 0xFB: return mk('sti'); case 0xFC: return mk('cld'); case 0xFD: return mk('std');
        case 0xFE: { const d = rm(1), g = regField(); if (g > 1) throw bad(b); return mk(g ? 'dec' : 'inc', [d], 1); }
        case 0xFF: {
          const d = rm(os), g = regField();
          if (g === 7 || ((g === 3 || g === 5) && d.t !== 'm')) throw bad(b);
          return mk(['inc', 'dec', 'call', 'call', 'jmp', 'jmp', 'push'][g], [d], os, g === 3 || g === 5 ? { farMem: true } : null);
        }
      }
      throw bad(b);

      /** Команды с префиксом 0F: появились в 80386 и 486. */
      function two() {
        const c = u8();
        need(0x0F);
        if (c >= 0x80 && c < 0x90) return mk('j' + CC[c & 15], [rel(os === 2 ? (u16() << 16) >> 16 : u32() | 0)], os, { near: true });
        if (c >= 0x90 && c < 0xA0) return mk('set' + CC[c & 15], [rm(1)], 1);
        if (c >= 0xC8 && c < 0xD0) return mk('bswap', [reg(c & 7, 4)], 4);
        switch (c) {
          case 0x0B: return mk('ud2');
          case 0xA4: case 0xAC: { const d = rm(os), r = reg(regField(), os); return mk(c === 0xA4 ? 'shld' : 'shrd', [d, r, imm(1)]); }
          case 0xA5: case 0xAD: { const d = rm(os), r = reg(regField(), os); return mk(c === 0xA5 ? 'shld' : 'shrd', [d, r, reg(ECX, 1)]); }
          case 0xA3: case 0xAB: case 0xB3: case 0xBB: {
            const d = rm(os); return mk({ 0xA3: 'bt', 0xAB: 'bts', 0xB3: 'btr', 0xBB: 'btc' }[c], [d, reg(regField(), os)]);
          }
          case 0xBA: { const d = rm(os), g = regField(); if (g < 4) throw bad(c); return mk(['bt', 'bts', 'btr', 'btc'][g - 4], [d, imm(1)]); }
          case 0xAF: { const s = rm(os); return mk('imul', [reg(regField(), os), s]); }
          case 0xB0: case 0xB1: { const s = c & 1 ? os : 1, d = rm(s); return mk('cmpxchg', [d, reg(regField(), s)], s); }
          case 0xC0: case 0xC1: { const s = c & 1 ? os : 1, d = rm(s); return mk('xadd', [d, reg(regField(), s)], s); }
          case 0xB6: case 0xB7: { const s = rm(c & 1 ? 2 : 1); return mk('movzx', [reg(regField(), os), s]); }
          case 0xBE: case 0xBF: { const s = rm(c & 1 ? 2 : 1); return mk('movsx', [reg(regField(), os), s]); }
          case 0xBC: case 0xBD: { const s = rm(os); return mk(c & 1 ? 'bsr' : 'bsf', [reg(regField(), os), s]); }
        }
        throw bad(c);
      }
    }
  }
  E.decode = decode;

  /* ---------------------------------------------------------------- печать команды */
  const PTR = { 1: 'BYTE PTR ', 2: 'WORD PTR ', 4: 'DWORD PTR ' };
  function regName(r, s) { return (s === 1 ? R8 : s === 2 ? R16 : R32)[r]; }
  E.regName = regName;

  /** Текст операнда. name(addr) — имя символа по адресу или null; numbers — как печатать числа. */
  function operand(o, ins, name) {
    switch (o.t) {
      case 'r': return regName(o.r, o.s);
      case 's': return SEG[o.r];
      case 'rel': return (name && name(o.v)) || '0x' + hex(o.v);
      case 'far': return hex(o.sel, 4) + 'h:' + hex(o.v, 4) + 'h';
      case 'i': {
        const bits = o.s * 8, sv = o.v > 2 ** (bits - 1) - 1 ? o.v - 2 ** bits : o.v;
        return sv < 0 && sv >= -1024 ? String(sv) : o.v < 1024 ? String(o.v) : '0x' + hex(o.v);
      }
      case 'm': {
        const parts = [], rn = o.as === 2 ? R16 : R32;
        if (o.base != null) parts.push(rn[o.base]);
        if (o.index != null) parts.push(rn[o.index] + (o.scale > 1 ? '*' + o.scale : ''));
        let body;
        const sym = o.disp > 255 && name ? name(o.disp, true) : null;
        if (!parts.length) body = (sym || '0x' + hex(o.as === 2 ? o.disp & 0xFFFF : o.disp));
        else {
          body = parts.join('+');
          if (sym) body = sym + '+' + body;
          else if (o.disp) body += o.disp < 0 ? String(o.disp) : '+' + o.disp;
        }
        const seg = o.seg != null ? SEG[o.seg] + ':' : '';
        const size = ins.mn === 'lea' || ins.mn === 'les' || ins.mn === 'lds' ? '' : ins.farMem ? (o.s === 2 ? 'DWORD PTR ' : 'FWORD PTR ') : PTR[o.s] || '';
        return `${size}${seg}[${body}]`;
      }
    }
    return '?';
  }
  /** Текст команды в синтаксисе Intel. */
  function format(ins, name) {
    let mn = ins.mn;
    if (ins.rep) {
      const z = /^(cmps|scas)/.test(mn);
      mn = (ins.rep === 'repne' ? 'repne ' : z ? 'repe ' : 'rep ') + mn;
    }
    if (ins.seg != null && /^(movs|cmps|lods|xlat)/.test(ins.mn)) mn = SEG[ins.seg] + ' ' + mn;
    return (mn + ' ' + ins.ops.map(o => operand(o, ins, name)).join(', ')).trim();
  }
  E.format = format;

  /* ---------------------------------------------------------------- процессор */
  const MASK = { 1: 0xFF, 2: 0xFFFF, 4: 0xFFFFFFFF };
  const SIGN = { 1: 0x80, 2: 0x8000, 4: 0x80000000 };
  const PARITY = new Uint8Array(256).map((_, i) => { let n = 0; for (let x = i; x; x >>= 1) n += x & 1; return n & 1 ? 0 : 1; });
  const sx = (v, s) => s === 1 ? (v << 24) >> 24 : s === 2 ? (v << 16) >> 16 : v | 0;

  const FLAG_BITS = { cf: 0, pf: 2, af: 4, zf: 6, sf: 7, tf: 8, if: 9, df: 10, of: 11 };
  E.FLAG_BITS = FLAG_BITS;

  class Cpu {
    /** model — '8086' или '486'. Память — 1 МБ, заполнена нулями. */
    constructor(model) {
      this.model = model;
      this.bits = model === '8086' ? 16 : 32;
      this.word = this.bits / 8;                    // размер слова процессора в байтах
      this.memSize = 0x100000;
      this.mem = new Uint8Array(this.memSize);
      this.regs = new Uint32Array(8);
      this.seg = new Uint16Array(6);
      this.ip = 0;
      this.flags = { cf: 0, pf: 0, af: 0, zf: 0, sf: 0, tf: 0, if: 1, df: 0, of: 0 };
      this.halted = false;
      this.hooks = new Map();                       // линейный адрес -> функция «библиотеки» или прерывания
      this.ports = new Map();                       // порт -> значение; устройства ставятся через portIn/portOut
      this.portIn = null; this.portOut = null;
      this.cache = new Map();                       // линейный адрес -> разобранная команда
      this.isCode = new Uint8Array(this.memSize);   // байты, по которым есть запись в кэше
      this.journal = null;                          // список [адрес, прежний байт] текущего шага
      this.noAccess = this.bits === 32 ? 0x1000 : 0;
      this.steps = 0;
    }
    /* -------- адреса и память */
    /** Линейный адрес: в реальном режиме сегмент*16+смещение, на 486 — само смещение. */
    lin(seg, off) { return this.bits === 16 ? (this.seg[seg] * 16 + (off & 0xFFFF)) & 0xFFFFF : off >>> 0; }
    /** Проверяет доступ к n байтам; на 486 защищены страница 0 и всё за пределами памяти. */
    check(a, n, write) {
      if (this.bits === 16) return;
      if (a < this.noAccess || a + n > this.memSize) {
        throw new CpuFault(`page fault: ${write ? 'write to' : 'read from'} address 0x${hex(a, 8)}`, a < this.noAccess
          ? 'Обращение по нулевому указателю (NULL) или рядом с ним'
          : 'По этому адресу нет памяти: указатель испорчен');
      }
    }
    rd8(a) { return this.mem[a & 0xFFFFF]; }
    rd(a, s) {
      this.check(a, s, false);
      if (s === 1) return this.rd8(a);
      if (s === 2) return this.rd8(a) | (this.rd8(a + 1) << 8);
      return (this.rd8(a) | (this.rd8(a + 1) << 8) | (this.rd8(a + 2) << 16) | (this.rd8(a + 3) << 24)) >>> 0;
    }
    wr8(a, v) {
      a &= 0xFFFFF;
      if (this.journal) this.journal.push(a, this.mem[a]);
      this.mem[a] = v;
      if (this.isCode[a]) { this.cache.clear(); this.isCode.fill(0); }   // самоизменяющийся код
    }
    wr(a, v, s) {
      this.check(a, s, true);
      for (let i = 0; i < s; i++) this.wr8(a + i, (v >>> (8 * i)) & 255);
    }
    /* -------- регистры */
    getReg(r, s) {
      if (s === 4) return this.regs[r];
      if (s === 2) return this.regs[r] & 0xFFFF;
      return r < 4 ? this.regs[r] & 0xFF : (this.regs[r - 4] >>> 8) & 0xFF;
    }
    setReg(r, v, s) {
      if (s === 4) this.regs[r] = v;
      else if (s === 2) this.regs[r] = (this.regs[r] & 0xFFFF0000) | (v & 0xFFFF);
      else if (r < 4) this.regs[r] = (this.regs[r] & 0xFFFFFF00) | (v & 0xFF);
      else this.regs[r - 4] = (this.regs[r - 4] & 0xFFFF00FF) | ((v & 0xFF) << 8);
    }
    get sp() { return this.getReg(ESP, this.word); }
    set sp(v) { this.setReg(ESP, v, this.word); }
    /* -------- операнды */
    /** Смещение операнда в памяти без учёта сегмента. */
    ea(m) {
      let v = m.disp;
      if (m.base != null) v += this.regs[m.base];
      if (m.index != null) v += this.regs[m.index] * m.scale;
      return m.as === 2 ? v & 0xFFFF : v >>> 0;
    }
    /** Сегмент по умолчанию: адресация через BP/SP идёт в стек, остальная — в данные. */
    segOf(m) { return m.seg != null ? m.seg : m.base === EBP || (m.base === ESP && m.as === 4) ? SS : DS; }
    addr(m) { return this.lin(this.segOf(m), this.ea(m)); }
    get(o) {
      switch (o.t) {
        case 'r': return this.getReg(o.r, o.s);
        case 'i': return o.v;
        case 's': return this.seg[o.r];
        case 'm': return this.rd(this.addr(o), o.s);
      }
      return o.v;
    }
    set(o, v) {
      if (o.t === 'r') this.setReg(o.r, v, o.s);
      else if (o.t === 's') this.seg[o.r] = v;
      else this.wr(this.addr(o), v, o.s);
    }
    push(v, s) {
      s = s || this.word;
      const sp = (this.sp - s) & (this.bits === 16 ? 0xFFFF : -1);
      this.wr(this.lin(SS, sp >>> 0), v, s);
      this.sp = sp;
    }
    pop(s) {
      s = s || this.word;
      const v = this.rd(this.lin(SS, this.sp), s);
      this.sp = this.sp + s;
      return v;
    }
    /* -------- флаги */
    szp(r, s) { const f = this.flags; f.zf = r === 0 ? 1 : 0; f.sf = r & SIGN[s] ? 1 : 0; f.pf = PARITY[r & 255]; }
    /** Флаги одним числом, как их сохраняет pushf. */
    getFlags() {
      let v = 2;
      for (const k in FLAG_BITS) if (this.flags[k]) v |= 1 << FLAG_BITS[k];
      return this.bits === 16 ? v | 0xF000 : v;
    }
    setFlags(v) { for (const k in FLAG_BITS) this.flags[k] = (v >> FLAG_BITS[k]) & 1; }
    /** Условие перехода по его номеру в таблице CC. */
    cond(cc) {
      const f = this.flags;
      let r;
      switch (cc >> 1) {
        case 0: r = f.of; break; case 1: r = f.cf; break; case 2: r = f.zf; break; case 3: r = f.cf | f.zf; break;
        case 4: r = f.sf; break; case 5: r = f.pf; break; case 6: r = f.sf ^ f.of; break;
        default: r = f.zf | (f.sf ^ f.of);
      }
      return cc & 1 ? !r : !!r;
    }
    add(a, b, c, s) {
      const m = MASK[s], full = a + b + c, r = (s === 4 ? full >>> 0 : full & m), f = this.flags;
      f.cf = full > m ? 1 : 0;
      f.of = (~(a ^ b) & (a ^ r) & SIGN[s]) ? 1 : 0;
      f.af = ((a ^ b ^ r) >> 4) & 1;
      this.szp(r, s);
      return r;
    }
    sub(a, b, c, s) {
      const full = a - b - c, r = s === 4 ? full >>> 0 : full & MASK[s], f = this.flags;
      f.cf = full < 0 ? 1 : 0;
      f.of = ((a ^ b) & (a ^ r) & SIGN[s]) ? 1 : 0;
      f.af = ((a ^ b ^ r) >> 4) & 1;
      this.szp(r, s);
      return r;
    }
    logic(r, s) { const f = this.flags; r = s === 4 ? r >>> 0 : r & MASK[s]; f.cf = f.of = f.af = 0; this.szp(r, s); return r; }
    alu(mn, a, b, s) {
      switch (mn) {
        case 'add': return this.add(a, b, 0, s);
        case 'adc': return this.add(a, b, this.flags.cf, s);
        case 'sub': case 'cmp': return this.sub(a, b, 0, s);
        case 'sbb': return this.sub(a, b, this.flags.cf, s);
        case 'and': case 'test': return this.logic(a & b, s);
        case 'or': return this.logic(a | b, s);
        case 'xor': return this.logic(a ^ b, s);
      }
    }
    /** Сдвиги и вращения. Счётчик на 486 берётся по модулю 32, на 8086 — весь CL. */
    shift(mn, a, n, s) {
      const f = this.flags, bits = s * 8, m = MASK[s];
      if (this.bits === 32) n &= 31;
      if (n === 0) return a;
      let r = a;
      const top = (x) => (x >>> (bits - 1)) & 1;
      switch (mn) {
        case 'rol': case 'ror': {
          for (let i = n % bits; i > 0; i--) r = mn === 'rol' ? ((r << 1) | top(r)) & m : (r >>> 1) | ((r & 1) << (bits - 1));
          r >>>= 0;
          if (mn === 'rol') { f.cf = r & 1; f.of = top(r) ^ f.cf; } else { f.cf = top(r); f.of = top(r) ^ ((r >>> (bits - 2)) & 1); }
          return r;
        }
        case 'rcl': case 'rcr':
          for (let i = n % (bits + 1); i > 0; i--) {
            if (mn === 'rcl') { const c = top(r); r = (((r << 1) | f.cf) & m) >>> 0; f.cf = c; } else { const c = r & 1; r = ((r >>> 1) | (f.cf << (bits - 1))) >>> 0; f.cf = c; }
          }
          f.of = mn === 'rcl' ? top(r) ^ f.cf : top(r) ^ ((r >>> (bits - 2)) & 1);
          return r;
        case 'shl':
          f.cf = n <= bits ? (n === bits ? r & 1 : (r >>> (bits - n)) & 1) : 0;
          r = n >= bits ? 0 : ((r << n) & m) >>> 0;
          f.of = top(r) ^ f.cf;
          break;
        case 'shr':
          f.of = top(r);
          f.cf = n <= bits ? (r >>> (n - 1)) & 1 : 0;
          r = n >= bits ? 0 : r >>> n;
          break;
        case 'sar': {
          const v = sx(r, s), k = Math.min(n, 31);
          f.cf = (n > 31 ? v >> 31 : v >> (n - 1)) & 1;
          r = ((v >> k) & m) >>> 0;
          f.of = 0;
        }
      }
      f.af = 0;
      this.szp(r, s);
      return r;
    }
    mul(v, s) {
      const f = this.flags;
      if (s === 1) { const r = this.getReg(EAX, 1) * v; this.setReg(EAX, r, 2); f.cf = f.of = r > 255 ? 1 : 0; return; }
      if (s === 2) { const r = this.getReg(EAX, 2) * v; this.setReg(EAX, r, 2); this.setReg(EDX, r >>> 16, 2); f.cf = f.of = r > 0xFFFF ? 1 : 0; return; }
      const r = BigInt(this.regs[EAX]) * BigInt(v);
      this.regs[EAX] = Number(r & 0xFFFFFFFFn); this.regs[EDX] = Number(r >> 32n);
      f.cf = f.of = this.regs[EDX] ? 1 : 0;
    }
    imul(v, s) {
      const f = this.flags;
      if (s === 4) {
        const r = BigInt(this.regs[EAX] | 0) * BigInt(v | 0);
        this.regs[EAX] = Number(BigInt.asUintN(32, r)); this.regs[EDX] = Number(BigInt.asUintN(32, r >> 32n));
        f.cf = f.of = r === BigInt(this.regs[EAX] | 0) ? 0 : 1;
        return;
      }
      const r = sx(this.getReg(EAX, s), s) * sx(v, s);
      if (s === 1) this.setReg(EAX, r, 2); else { this.setReg(EAX, r, 2); this.setReg(EDX, r >> 16, 2); }
      f.cf = f.of = r === sx(r, s) ? 0 : 1;
    }
    /** Деление. Исключение — деление на ноль и частное, которое не помещается в регистр. */
    div(v, s, signed) {
      const fault = () => new CpuFault(v === 0 ? 'divide error: division by zero' : 'divide error: the quotient does not fit',
        v === 0 ? 'Деление на ноль' : 'Частное не помещается в регистр. Перед делением старшую половину (DX, EDX, AH) нужно обнулить или расширить знаком');
      if (v === 0) throw fault();
      if (s === 4) {
        let n = (BigInt(this.regs[EDX]) << 32n) | BigInt(this.regs[EAX]), d = BigInt(v);
        if (signed) { n = BigInt.asIntN(64, n); d = BigInt(v | 0); }
        const q = n / d, r = n % d;
        if (signed ? q !== BigInt.asIntN(32, q) : q > 0xFFFFFFFFn) throw fault();
        this.regs[EAX] = Number(BigInt.asUintN(32, q)); this.regs[EDX] = Number(BigInt.asUintN(32, r));
        return;
      }
      let n = s === 1 ? this.getReg(EAX, 2) : ((this.getReg(EDX, 2) << 16) | this.getReg(EAX, 2)) >>> 0, d = v;
      if (signed) { n = s === 1 ? sx(n, 2) : n | 0; d = sx(v, s); }
      const q = Math.trunc(n / d), r = n - q * d;
      const lo = signed ? -SIGN[s] : 0, hi = signed ? SIGN[s] - 1 : MASK[s];
      if (q < lo || q > hi) throw fault();
      if (s === 1) { this.setReg(0, q, 1); this.setReg(4, r, 1); } else { this.setReg(EAX, q, 2); this.setReg(EDX, r, 2); }
    }

    /* -------- выполнение */
    /** Разбирает команду по адресу CS:IP (с кэшем). */
    fetch() {
      const a = this.lin(CS, this.ip);
      let ins = this.cache.get(a);
      if (ins) return ins;
      if (this.bits === 32 && (a < this.noAccess || a >= this.memSize)) {
        throw new CpuFault(`page fault: jump to address 0x${hex(a, 8)}`, 'Переход туда, где нет кода: испорчен адрес возврата или указатель на функцию');
      }
      ins = decode((i) => this.mem[(a + i) & 0xFFFFF], this.ip, this.bits);
      this.cache.set(a, ins);
      for (let i = 0; i < ins.len; i++) this.isCode[(a + i) & 0xFFFFF] = 1;
      return ins;
    }
    /** Один шаг: команда и, если она попала на функцию библиотеки или BIOS, сразу эта функция. */
    step() {
      const ins = this.fetch();
      const from = this.ip;
      this.ip = this.bits === 16 ? (from + ins.len) & 0xFFFF : (from + ins.len) >>> 0;
      try {
        this.exec(ins, from);
        const hook = this.hooks.get(this.lin(CS, this.ip));
        if (hook) hook(this);
      } catch (e) {
        // 8086: ошибка деления — это прерывание 0. Если программа поставила свой обработчик, выполняется он;
        // адрес возврата — следующая команда (у 286 и новее была бы сама команда деления).
        if (this.bits === 16 && /^divide error/.test(e.message) && this.rd(2, 2) !== 0xF000) {
          this.interrupt(0);
          this.steps++;
          return;
        }
        this.ip = from;                          // ошибка показывает на виновную команду
        throw e;
      }
      this.steps++;
    }
    jump(v) { this.ip = this.bits === 16 ? v & 0xFFFF : v >>> 0; }
    /** Вход в прерывание n реального режима: флаги, CS и IP в стек, адрес обработчика из таблицы 0000:n*4. */
    interrupt(n) {
      if (this.bits === 32) {
        const h = this.softInt && this.softInt.get(n);
        if (h) return h(this);
        throw new CpuFault(`interrupt ${hex(n, 2)}h is not available`, 'В 32-битном режиме прерываний BIOS и DOS нет: вызывайте функции библиотеки');
      }
      this.push(this.getFlags(), 2); this.push(this.seg[CS], 2); this.push(this.ip, 2);
      this.flags.if = this.flags.tf = 0;
      this.ip = this.rd(n * 4, 2);
      this.seg[CS] = this.rd(n * 4 + 2, 2);
    }
    /** Выполняет разобранную команду; ip уже указывает на следующую. from — адрес самой команды. */
    exec(ins, from) {
      const o = ins.ops, s = ins.size, f = this.flags, mn = ins.mn;
      switch (mn) {
        case 'mov': this.set(o[0], this.get(o[1])); return;
        case 'push': this.push(this.get(o[0]), s); return;
        case 'pop': { const v = this.pop(s); this.set(o[0], v); return; }
        case 'add': case 'or': case 'adc': case 'sbb': case 'and': case 'sub': case 'xor':
          this.set(o[0], this.alu(mn, this.get(o[0]), this.get(o[1]), s)); return;
        case 'cmp': case 'test': this.alu(mn, this.get(o[0]), this.get(o[1]), s); return;
        case 'inc': { const c = f.cf; this.set(o[0], this.add(this.get(o[0]), 1, 0, s)); f.cf = c; return; }
        case 'dec': { const c = f.cf; this.set(o[0], this.sub(this.get(o[0]), 1, 0, s)); f.cf = c; return; }
        case 'neg': this.set(o[0], this.sub(0, this.get(o[0]), 0, s)); return;
        case 'not': { const v = ~this.get(o[0]); this.set(o[0], s === 4 ? v >>> 0 : v & MASK[s]); return; }
        case 'lea': this.set(o[0], this.ea(o[1])); return;
        case 'xchg': { const a = this.get(o[0]), b = this.get(o[1]); this.set(o[0], b); this.set(o[1], a); return; }
        case 'movzx': this.set(o[0], this.get(o[1])); return;
        case 'movsx': this.set(o[0], sx(this.get(o[1]), o[1].s)); return;
        case 'rol': case 'ror': case 'rcl': case 'rcr': case 'shl': case 'shr': case 'sar':
          this.set(o[0], this.shift(mn, this.get(o[0]), this.get(o[1]) & 0xFF, s)); return;
        case 'mul': this.mul(this.get(o[0]), s); return;
        case 'imul': {
          if (o.length === 1) { this.imul(this.get(o[0]), s); return; }
          const a = this.get(o[o.length === 3 ? 1 : 0]), b = this.get(o[o.length - 1]);
          const r = BigInt(sx(a, s)) * BigInt(sx(b, s)), t = Number(BigInt.asIntN(s * 8, r));
          f.cf = f.of = r === BigInt(t) ? 0 : 1;
          this.set(o[0], t);
          return;
        }
        case 'div': this.div(this.get(o[0]), s, false); return;
        case 'idiv': this.div(this.get(o[0]), s, true); return;
        case 'cbw': this.setReg(EAX, sx(this.getReg(EAX, 1), 1), 2); return;
        case 'cwde': this.regs[EAX] = sx(this.getReg(EAX, 2), 2); return;
        case 'cwd': this.setReg(EDX, this.getReg(EAX, 2) & 0x8000 ? 0xFFFF : 0, 2); return;
        case 'cdq': this.regs[EDX] = this.regs[EAX] & 0x80000000 ? 0xFFFFFFFF : 0; return;
        case 'jmp':
          if (o[0].t === 'far') { this.seg[CS] = o[0].sel; this.jump(o[0].v); return; }
          if (ins.farMem) { const a = this.addr(o[0]); const v = this.rd(a, s); this.seg[CS] = this.rd(a + s, 2); this.jump(v); return; }
          this.jump(this.get(o[0])); return;
        case 'call': {
          if (o[0].t === 'far' || ins.farMem) {
            const a = ins.farMem ? this.addr(o[0]) : 0;
            const v = ins.farMem ? this.rd(a, s) : o[0].v, sel = ins.farMem ? this.rd(a + s, 2) : o[0].sel;
            this.push(this.seg[CS], s); this.push(this.ip, s);
            this.seg[CS] = sel; this.jump(v);
            return;
          }
          const to = this.get(o[0]);
          this.push(this.ip, s);
          this.jump(to);
          return;
        }
        case 'ret': { const v = this.pop(s); if (o.length) this.sp = this.sp + o[0].v; this.jump(v); return; }
        case 'retf': { const v = this.pop(s); this.seg[CS] = this.pop(s); if (o.length) this.sp = this.sp + o[0].v; this.jump(v); return; }
        case 'loop': case 'loope': case 'loopne': {
          const n = (this.getReg(ECX, this.word) - 1) & MASK[this.word];
          this.setReg(ECX, n, this.word);
          if (n !== 0 && (mn === 'loop' || (mn === 'loope' ? f.zf : !f.zf))) this.jump(o[0].v);
          return;
        }
        case 'jcxz': if (this.getReg(ECX, 2) === 0) this.jump(o[0].v); return;
        case 'jecxz': if (this.regs[ECX] === 0) this.jump(o[0].v); return;
        case 'leave': this.sp = this.getReg(EBP, this.word); this.setReg(EBP, this.pop(), this.word); return;
        case 'enter': {
          if (o[1].v) throw new CpuFault('enter with nesting level is not supported', 'Команда enter с уровнем вложенности не поддерживается');
          this.push(this.getReg(EBP, this.word)); this.setReg(EBP, this.sp, this.word); this.sp = this.sp - o[0].v;
          return;
        }
        case 'int': this.interrupt(o[0].v); return;
        case 'int3': this.interrupt(3); return;
        case 'into': if (f.of) this.interrupt(4); return;
        case 'iret': { const ip = this.pop(); this.seg[CS] = this.pop(); this.setFlags(this.pop()); this.jump(ip); return; }
        case 'hlt': this.halted = true; return;
        case 'nop': case 'wait': return;
        case 'ud2': throw new CpuFault('trap: ud2', 'Компилятор поставил здесь ловушку: до этого места доходит только ошибочная программа (например, обращение к NULL)');
        case 'clc': f.cf = 0; return; case 'stc': f.cf = 1; return; case 'cmc': f.cf ^= 1; return;
        case 'cld': f.df = 0; return; case 'std': f.df = 1; return;
        case 'cli': f.if = 0; return; case 'sti': f.if = 1; return;
        case 'pushf': this.push(this.getFlags()); return;
        case 'popf': this.setFlags(this.pop()); return;
        case 'lahf': this.setReg(4, this.getFlags() & 0xFF, 1); return;
        case 'sahf': { const v = this.getReg(4, 1); for (const k of ['cf', 'pf', 'af', 'zf', 'sf']) f[k] = (v >> FLAG_BITS[k]) & 1; return; }
        case 'pusha': case 'pushaw': { const sp = this.sp; for (let r = 0; r < 8; r++) this.push(r === ESP ? sp : this.getReg(r, s), s); return; }
        case 'popa': case 'popaw': for (let r = 7; r >= 0; r--) { const v = this.pop(s); if (r !== ESP) this.setReg(r, v, s); } return;
        case 'xlat': this.setReg(EAX, this.rd(this.lin(ins.seg != null ? ins.seg : DS, (this.getReg(EBX, this.word) + this.getReg(EAX, 1)) >>> 0), 1), 1); return;
        case 'lds': case 'les': {
          const a = this.addr(o[1]), v = this.rd(a, s);
          this.seg[mn === 'lds' ? DS : ES] = this.rd(a + s, 2);
          this.set(o[0], v);
          return;
        }
        case 'in': { const p = this.get(o[1]); this.set(o[0], this.portIn ? this.portIn(p, s) : this.ports.get(p) || 0); return; }
        case 'out': { const p = this.get(o[0]), v = this.get(o[1]); this.ports.set(p, v); if (this.portOut) this.portOut(p, v, s); return; }
        case 'bswap': { const v = this.get(o[0]); this.set(o[0], ((v >>> 24) | ((v >>> 8) & 0xFF00) | ((v << 8) & 0xFF0000) | (v << 24)) >>> 0); return; }
        case 'xadd': { const a = this.get(o[0]), b = this.get(o[1]), r = this.add(a, b, 0, s); this.set(o[1], a); this.set(o[0], r); return; }
        case 'cmpxchg': { const a = this.getReg(EAX, s), d = this.get(o[0]); this.sub(a, d, 0, s); if (a === d) this.set(o[0], this.get(o[1])); else this.setReg(EAX, d, s); return; }
        case 'shld': case 'shrd': {
          const n = this.get(o[2]) & 31, bits = s * 8;
          if (!n) return;
          const a = BigInt(this.get(o[0])), b = BigInt(this.get(o[1])), N = BigInt(n), B = BigInt(bits);
          const r = mn === 'shld' ? ((a << N) | (b >> (B - N))) : ((a >> N) | (b << (B - N)));
          const v = Number(BigInt.asUintN(bits, r));
          f.cf = Number(mn === 'shld' ? (a >> (B - N)) & 1n : (a >> (N - 1n)) & 1n);
          this.szp(v, s);
          this.set(o[0], v);
          return;
        }
        case 'bt': case 'bts': case 'btr': case 'btc': {
          const n = this.get(o[1]) & (s * 8 - 1), v = this.get(o[0]);
          f.cf = (v >>> n) & 1;
          if (mn !== 'bt') this.set(o[0], (mn === 'bts' ? v | (1 << n) : mn === 'btr' ? v & ~(1 << n) : v ^ (1 << n)) >>> 0);
          return;
        }
        case 'bsf': case 'bsr': {
          const v = this.get(o[1]);
          f.zf = v === 0 ? 1 : 0;
          if (v) this.set(o[0], mn === 'bsr' ? 31 - Math.clz32(v) : 31 - Math.clz32(v & -v));
          return;
        }
        case 'aaa': case 'aas': {
          const al = this.getReg(0, 1), sign = mn === 'aaa' ? 1 : -1;
          if ((al & 15) > 9 || f.af) {
            this.setReg(0, al + 6 * sign, 1); this.setReg(4, this.getReg(4, 1) + sign, 1);
            f.af = f.cf = 1;
          } else f.af = f.cf = 0;
          this.setReg(0, this.getReg(0, 1) & 15, 1);
          return;
        }
        case 'daa': case 'das': {
          const old = this.getReg(0, 1), oc = f.cf, sign = mn === 'daa' ? 1 : -1;
          let al = old;
          f.cf = 0;
          if ((al & 15) > 9 || f.af) { al += 6 * sign; f.cf = oc | (al > 255 || al < 0 ? 1 : 0); f.af = 1; } else f.af = 0;
          if (old > 0x99 || oc) { al += 0x60 * sign; f.cf = 1; }
          this.setReg(0, al, 1);
          this.szp(al & 255, 1);
          return;
        }
        case 'aam': {
          const b = o.length ? o[0].v : 10, al = this.getReg(0, 1);
          if (!b) throw new CpuFault('divide error: division by zero', 'Деление на ноль');
          this.setReg(4, Math.floor(al / b), 1); this.setReg(0, al % b, 1); this.szp(al % b, 1);
          return;
        }
        case 'aad': { const v = (this.getReg(4, 1) * (o.length ? o[0].v : 10) + this.getReg(0, 1)) & 255; this.setReg(EAX, v, 2); this.szp(v, 1); return; }
      }
      if (mn[0] === 'j') { if (this.cond(CC.indexOf(mn.slice(1)))) this.jump(o[0].v); return; }
      if (mn.startsWith('set')) { this.set(o[0], this.cond(CC.indexOf(mn.slice(3))) ? 1 : 0); return; }
      if (/^(movs|cmps|stos|lods|scas)[bwd]$/.test(mn)) { this.string(ins, from); return; }
      throw new CpuFault(`instruction '${mn}' is not supported`, 'Эмулятор не поддерживает эту команду');
    }
    /** Строковые команды. С префиксом rep за один шаг выполняется вся серия. */
    string(ins) {
      const s = ins.size, w = this.word, d = this.flags.df ? -s : s, kind = ins.mn.slice(0, 4), m = MASK[w];
      const srcSeg = ins.seg != null ? ins.seg : DS;
      const one = () => {
        const si = this.getReg(ESI, w), di = this.getReg(EDI, w);
        const S = () => this.lin(srcSeg, si), D = () => this.lin(ES, di);
        switch (kind) {
          case 'movs': this.wr(D(), this.rd(S(), s), s); break;
          case 'cmps': this.sub(this.rd(S(), s), this.rd(D(), s), 0, s); break;
          case 'stos': this.wr(D(), this.getReg(EAX, s), s); break;
          case 'lods': this.setReg(EAX, this.rd(S(), s), s); break;
          case 'scas': this.sub(this.getReg(EAX, s), this.rd(D(), s), 0, s); break;
        }
        if (kind !== 'stos' && kind !== 'scas') this.setReg(ESI, (si + d) & m, w);
        if (kind !== 'lods') this.setReg(EDI, (di + d) & m, w);
      };
      if (!ins.rep) return one();
      while (this.getReg(ECX, w) !== 0) {
        one();
        this.setReg(ECX, (this.getReg(ECX, w) - 1) & m, w);
        if ((kind === 'cmps' || kind === 'scas') && (ins.rep === 'repne' ? this.flags.zf : !this.flags.zf)) break;
      }
    }

    /* -------- снимки для шага назад */
    /** Состояние регистров. Память в снимок не входит: её изменения пишет journal. */
    save() {
      return { regs: Array.from(this.regs), seg: Array.from(this.seg), ip: this.ip, flags: Object.assign({}, this.flags), halted: this.halted, steps: this.steps };
    }
    /** Возвращает состояние st и отменяет записи в память journal (в обратном порядке). */
    restore(st, journal) {
      for (let i = journal.length - 2; i >= 0; i -= 2) this.mem[journal[i]] = journal[i + 1];
      if (journal.length) { this.cache.clear(); this.isCode.fill(0); }
      this.regs.set(st.regs); this.seg.set(st.seg); this.ip = st.ip;
      Object.assign(this.flags, st.flags); this.halted = st.halted; this.steps = st.steps;
    }
  }
  E.Cpu = Cpu;
})(typeof window !== 'undefined' ? window : globalThis);
