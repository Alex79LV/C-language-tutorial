/* Учебная виртуальная машина Си (CVM) — часть 3: память и выполнение.
 *
 * Память — настоящий массив байт. Карта адресов:
 *   0x00000000–0x00000FFF  запрещённая зона (NULL)
 *   0x00001000–…           статические данные: глобальные переменные, строки
 *   0x00100000–0x002FFFFF  куча (malloc)
 *   0x00300000–0x003FFFFF  стек (растёт вниз)
 * «Теневая» память хранит состояние каждого байта: 0 — недоступен,
 * 1 — выделен, но не инициализирован, 2 — инициализирован, 3 — только чтение.
 */
'use strict';
(function (root) {
  const C = root.CVM;
  const { CError, T, unq, ptr, isInt, isFloat, isPtr, isScalar, intOf, promote } = C;
  const tn = C.typeName;

  const MEM_SIZE = 0x400000;
  const DATA_BASE = 0x1000;
  const HEAP_BASE = 0x100000, HEAP_END = 0x300000;
  const STACK_TOP = 0x400000, STACK_END = 0x300000;
  const FUNC_BASE = 0x00400000;      // «адреса» функций (вне памяти данных)
  const REDZONE = 8;
  C.layout = { MEM_SIZE, DATA_BASE, HEAP_BASE, HEAP_END, STACK_TOP, STACK_END, FUNC_BASE };

  /* -------------------------------------------- целочисленная арифметика */
  C.wrapInt = function (v, t) {
    t = intOf(t);
    if (t === T.bool) return v !== 0n ? 1n : 0n;
    const bits = t.size * 8;
    return t.signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
  };

  function wrapNum(v, t) {
    // v — конечное целое Number, t — целый тип размером ≤ 4
    switch (t.size) {
      case 4: return t.signed ? v | 0 : v >>> 0;
      case 2: return t.signed ? (v << 16) >> 16 : v & 0xffff;
      case 1: return t === T.bool ? (v !== 0 ? 1 : 0) : t.signed ? (v << 24) >> 24 : v & 0xff;
    }
    return v;
  }

  function rangeOf(t) {
    t = intOf(t);
    const bits = t.size * 8;
    if (t.signed) return [-(2 ** (bits - 1)), 2 ** (bits - 1) - 1];
    return [0, 2 ** bits - 1];
  }

  /* Завершение программы изнутри: exit, abort, assert. abnormal — аварийное (abort, assert, _Exit):
     функции, зарегистрированные через atexit, тогда не вызываются. */
  class ExitSignal { constructor(code, abnormal) { this.code = code; this.abnormal = !!abnormal; } }
  C.ExitSignal = ExitSignal;

  /* Переход longjmp: летит как исключение до кадра функции, вызвавшей setjmp (её ловит callUser).
     rec — запись, сделанная setjmp, value — что вернёт setjmp во второй раз. */
  class LongJump { constructor(rec, value) { this.rec = rec; this.value = value; } }
  C.LongJump = LongJump;

  /* ------------------------------------------------ переходы внутрь инструкций
     Выполнение идёт по дереву инструкций сверху вниз, а goto, case и longjmp ведут в его середину. Переход — пара
     { node, path }: узел назначения и множество всех инструкций, внутри которых он лежит (вместе с ним самим).
     exec получает переход, спускается по инструкциям из path, не вычисляя условий, и начинает работу с node. */
  function kids(s) {
    switch (s.k) {
      case 'block': return s.items;
      case 'if': return s.f ? [s.t, s.f] : [s.t];
      case 'while': case 'do': case 'for': case 'switch': return [s.body];
      case 'case': case 'default': case 'label': return [s.stmt];
    }
    return [];
  }
  /** Обходит инструкции под s: visit(узел, путь от s). stop(узел) — внутрь узла не заходить. */
  function walk(s, visit, stop, path) {
    path = (path || []).concat(s);
    visit(s, path);
    if (stop && stop(s)) return;
    for (const c of kids(s)) walk(c, visit, stop, path);
  }
  /** Переходы по меткам goto функции sym: имя метки → переход. Строится один раз. */
  function labelJumps(sym) {
    if (!sym.labelJumps) {
      sym.labelJumps = new Map();
      walk(sym.body, (n, path) => { if (n.k === 'label') sym.labelJumps.set(n.name, { node: n, path: new Set(path) }); });
    }
    return sym.labelJumps;
  }
  /** Таблица switch: переходы по его меткам case и default; метки вложенных switch ей не принадлежат. */
  function switchTable(s) {
    if (!s.table) {
      s.table = { cases: new Map(), def: null };
      walk(s.body, (n, path) => {
        if (n.k === 'case') s.table.cases.set(String(n.v), { node: n, path: new Set(path) });
        else if (n.k === 'default') s.table.def = { node: n, path: new Set(path) };
      }, n => n.k === 'switch');
    }
    return s.table;
  }
  /** Есть ли вызов call среди выражений самой инструкции s (без вложенных инструкций). */
  function ownsCall(s, call) {
    const seen = new Set();
    const has = (x) => {
      if (!x || typeof x !== 'object' || seen.has(x)) return false;
      if (x === call) return true;
      seen.add(x);
      if (Array.isArray(x)) return x.some(has);
      if (x instanceof Map || x instanceof Set) return false;
      // Типы, символы и токены — не выражения: в них можно уйти далеко и по кругу.
      return Object.keys(x).some(k => !['type', 'sym', 'tok', 'ct', 'ft', 'lit', 'field', 'table'].includes(k) && has(x[k]));
    };
    switch (s.k) {
      case 'expr': case 'return': return has(s.e);
      case 'if': case 'while': case 'do': return has(s.c);
      case 'for': return has(s.c) || has(s.step) || (s.init && has(s.init.k === 'decl' ? s.init.decls.map(d => d.init) : s.init.e));
      case 'switch': return has(s.e);
      case 'decl': return s.decls.some(d => has(d.init));
    }
    return false;
  }

  /* ============================================================ машина */
  class Machine {
    constructor(program, opts) {
      opts = opts || {};
      this.prog = program;
      this.opts = opts;
      this.mem = new ArrayBuffer(MEM_SIZE);
      this.dv = new DataView(this.mem);
      this.u8 = new Uint8Array(this.mem);
      this.sh = new Uint8Array(MEM_SIZE);
      this.dataTop = DATA_BASE;
      this.heapTop = HEAP_BASE;
      this.heap = new Map();           // адрес → {size, freed, id, line}
      this.heapId = 0;
      this.sp = STACK_TOP;
      this.frames = [];
      this.objects = [];               // живые именованные объекты (для описаний и визуализации)
      this.dead = [];                  // недавно исчезнувшие переменные стека: для понятных сообщений
      this.atexit = [];                // адреса функций, зарегистрированных через atexit
      this.staticLits = new Map();     // составные литералы вне функций: узел → адрес
      this.globalAddr = new Map();     // sym → addr
      this.strAddr = [];
      this.funcs = [];                 // индекс → sym
      this.funcIndex = new Map();      // sym → индекс
      this.warned = new Set();
      this.steps = 0;
      this.line = 0;
      this.rng = 0x2545F491;
      this.stdin = opts.stdin instanceof Uint8Array ? opts.stdin : new TextEncoder().encode(opts.stdin || '');
      this.stdinPos = 0;
      this.files = new Map();          // адрес FILE → поток
      this.decoders = { 1: new TextDecoder('utf-8'), 2: new TextDecoder('utf-8') };
      this.onOut = opts.onOut || (() => {});
      this.onWarn = opts.onWarn || (() => {});
      this.lib = C.libc;
      this.exitCode = null;
      this.frameSeq = 0;
    }

    /* -------------------------------------------------------- ошибки */
    rtErr(msg, node) {
      const line = node && node.line || this.line;
      return new CError(msg, line, node && node.tok && node.tok.col, 'runtime');
    }
    warnOnce(key, msg, node) {
      const line = node && node.line || this.line;
      const k = key + '@' + line;
      if (this.warned.has(k)) return;
      this.warned.add(k);
      this.onWarn({ line, msg });
    }

    /* ------------------------------------------------------- выделение */
    garbage(addr, size) {
      for (let i = 0; i < size; i++) {
        this.rng = (Math.imul(this.rng, 1103515245) + 12345) >>> 0;
        this.u8[addr + i] = (this.rng >>> 16) & 0xff;
        this.sh[addr + i] = 1;
      }
    }
    allocData(size, align, state) {
      align = Math.max(align || 1, 4);
      let a = Math.ceil((this.dataTop + REDZONE) / align) * align;
      if (a + size >= HEAP_BASE) throw this.rtErr('out of static memory\nНе хватает памяти для статических данных');
      this.dataTop = a + size;
      this.sh.fill(state == null ? 2 : state, a, a + Math.max(size, 0));
      return a;
    }
    allocStack(size, align, node) {
      align = Math.max(align || 1, 4);
      let a = Math.floor((this.sp - REDZONE - size) / align) * align;
      if (a < STACK_END) {
        throw this.rtErr('stack overflow\nСлишком глубокая рекурсия или слишком большой локальный массив', node);
      }
      this.sp = a;
      this.garbage(a, size);
      return a;
    }
    releaseStack(to) {
      if (to > this.sp) this.sh.fill(0, this.sp, to);
      this.sp = to;
    }

    malloc(size, node, zero) {
      size = Number(size);
      if (size < 0 || size > HEAP_END - HEAP_BASE) return 0;
      const need = Math.max(size, 1);
      let a = Math.ceil((this.heapTop + REDZONE) / 8) * 8;
      if (a + need > HEAP_END) {
        // Повторно используем освобождённые блоки (первый подходящий).
        a = 0;
        for (const [addr, b] of this.heap) {
          if (b.freed && b.cap >= need) { a = addr; this.heap.delete(addr); break; }
        }
        if (!a) return 0;
      } else this.heapTop = a + need;
      const blk = { size, cap: need, freed: false, id: ++this.heapId, line: node && node.line || this.line };
      this.heap.set(a, blk);
      if (zero) { this.u8.fill(0, a, a + size); this.sh.fill(2, a, a + size); }
      else this.garbage(a, size);
      return a;
    }
    free(addr, node) {
      if (addr === 0) return;
      const b = this.heap.get(addr);
      if (!b) {
        const o = this.describeAddr(addr);
        throw this.rtErr(`free(): invalid pointer${o ? ` (${o})` : ''}\nfree() получил адрес, который не был выделен через malloc`, node);
      }
      if (b.freed) throw this.rtErr('free(): double free detected\nПовторный free() одного и того же блока памяти', node);
      b.freed = true;
      b.freeLine = node && node.line || this.line;
      this.sh.fill(0, addr, addr + b.size);
    }

    /* -------------------------------------------- доступ к памяти */
    check(addr, size, write, node) {
      if (addr < DATA_BASE) {
        throw this.rtErr(addr === 0 ? 'segmentation fault: NULL pointer dereference\nУказатель равен NULL — он ни на что не указывает'
          : `segmentation fault: invalid address 0x${hex(addr)}\nУказатель не инициализирован или испорчен`, node);
      }
      // Длинная запись в переменную у самой вершины стека выходит и за конец памяти машины. Если она
      // начинается внутри живого объекта, причина — переполнение буфера, о нём и сообщаем.
      if (addr + size > MEM_SIZE && addr < FUNC_BASE) {
        const o = this.objects.find(x => x.live && addr >= x.addr && addr < x.addr + x.size);
        if (o) throw this.rtErr(this.explainBad(o.addr + o.size, addr, size), node);
      }
      if (addr + size > MEM_SIZE || addr >= FUNC_BASE) throw this.rtErr(`segmentation fault: invalid address 0x${hex(addr)}\nОбращение по недопустимому адресу`, node);
      const sh = this.sh;
      for (let i = 0; i < size; i++) {
        const s = sh[addr + i];
        if (s === 0) throw this.rtErr(this.explainBad(addr + i, addr, size), node);
        if (write && s === 3) throw this.rtErr('segmentation fault: write to a string literal\nСтроки в кавычках хранятся в памяти только для чтения. Чтобы изменять строку, скопируйте её в массив char', node);
      }
    }

    explainBad(badAddr, addr, size) {
      // Освобождённая куча?
      for (const [a, b] of this.heap) {
        if (badAddr >= a && badAddr < a + b.cap) {
          if (b.freed) return `heap-use-after-free\nОбращение к памяти, которая уже освобождена через free() (в строке ${b.freeLine})`;
        }
      }
      // Переменная, которой уже нет: вернули адрес локальной или вышли из её блока. Проверяем раньше
      // поиска соседей, иначе это выглядело бы как выход за границы случайной живой переменной.
      if (addr >= STACK_END && addr < this.sp) {
        for (let i = this.dead.length - 1; i >= 0; i--) {
          const o = this.dead[i];
          if (addr >= o.addr && addr < o.addr + o.size) {
            return `stack-use-after-scope: '${o.name}' no longer exists\nПеременная «${o.name}» уже исчезла: её функция или блок закончились, и указатель стал висячим`;
          }
        }
      }
      // Ближайший объект — выход за границы?
      let best = null, bestDist = Infinity;
      for (const o of this.objects) {
        if (!o.live) continue;
        const d = badAddr < o.addr ? o.addr - badAddr : badAddr - (o.addr + o.size) + 1;
        if (d >= 0 && d < bestDist && d <= 64) { best = o; bestDist = d; }
      }
      for (const [a, b] of this.heap) {
        if (b.freed) continue;
        const d = badAddr < a ? a - badAddr : badAddr - (a + b.size) + 1;
        if (d > 0 && d < bestDist && d <= 64) { best = { name: `heap block #${b.id} (malloc at line ${b.line})`, addr: a, size: b.size, heap: true }; bestDist = d; }
      }
      if (best) {
        const after = badAddr >= best.addr + best.size;
        const t = best.type && unq(best.type);
        if (t && t.kind === 'array') {
          const es = unq(t.of).size || 1;
          // Библиотечная функция (strcpy, scanf %s, memcpy…) пишет или читает сразу много байтов,
          // начиная внутри массива. Индекс начала тут ни о чём не говорит — сообщаем размеры.
          if (size > es && addr >= best.addr && addr < best.addr + best.size) {
            return `buffer overflow: ${size} bytes do not fit in '${best.name}' (${best.addr + best.size - addr} bytes left)\nНе хватает места в массиве: требуется ${size} байт, а до его конца ${best.addr + best.size - addr}`;
          }
          const idx = Math.floor((addr - best.addr) / es);
          return `array index ${idx} is out of bounds for '${best.name}' (${t.len} elements)\nВыход за границы массива: допустимы индексы 0…${t.len - 1}`;
        }
        return `buffer overflow: access ${Math.abs(after ? badAddr - best.addr - best.size + 1 : best.addr - badAddr)} byte(s) ${after ? 'past the end of' : 'before'} '${best.name}'\nВыход за границы объекта в памяти`;
      }
      if (badAddr >= STACK_END && badAddr < STACK_TOP) {
        return 'stack-use-after-scope\nЭта память стека уже не принадлежит ни одной переменной. Возможно, функция вернула адрес своей локальной переменной';
      }
      return `segmentation fault: invalid address 0x${hex(badAddr)}\nПо этому адресу нет ни одного объекта: указатель испорчен или не инициализирован`;
    }

    load(addr, t, node) {
      const u = unq(t);
      const size = u.kind === 'enum' && !u.under ? 4 : u.size;
      this.check(addr, size, false, node);
      const sh = this.sh;
      for (let i = 0; i < size; i++) {
        if (sh[addr + i] === 1) { this.uninitWarn(addr, node); break; }
      }
      return this.rawLoad(addr, u);
    }
    rawLoad(addr, u) {
      const dv = this.dv;
      if (u.kind === 'int' || u.kind === 'enum') {
        switch (u.kind === 'enum' && !u.under ? 4 : u.size) {
          case 1: return u === T.bool ? (dv.getUint8(addr) ? 1 : 0) : u.signed ? dv.getInt8(addr) : dv.getUint8(addr);
          case 2: return u.signed ? dv.getInt16(addr, true) : dv.getUint16(addr, true);
          case 4: return u.signed !== false ? dv.getInt32(addr, true) : dv.getUint32(addr, true);
          case 8: return u.signed ? dv.getBigInt64(addr, true) : dv.getBigUint64(addr, true);
        }
      }
      if (u.kind === 'float') return u.size === 4 ? dv.getFloat32(addr, true) : dv.getFloat64(addr, true);
      if (u.kind === 'ptr') return dv.getUint32(addr, true);
      throw this.rtErr('internal error: load of type ' + tn(u));
    }
    store(addr, t, v, node) {
      const u = unq(t);
      const size = u.kind === 'enum' && !u.under ? 4 : u.size;
      this.check(addr, size, true, node);
      this.rawStore(addr, u, v);
      this.sh.fill(2, addr, addr + size);
    }
    rawStore(addr, u, v) {
      const dv = this.dv;
      if (u.kind === 'int' || u.kind === 'enum') {
        switch (u.kind === 'enum' && !u.under ? 4 : u.size) {
          case 1: dv.setUint8(addr, Number(v) & 0xff); return;
          case 2: dv.setUint16(addr, Number(v) & 0xffff, true); return;
          case 4: dv.setUint32(addr, Number(v) >>> 0, true); return;
          case 8: dv.setBigUint64(addr, BigInt.asUintN(64, BigInt(v)), true); return;
        }
      }
      if (u.kind === 'float') { if (u.size === 4) dv.setFloat32(addr, v, true); else dv.setFloat64(addr, v, true); return; }
      if (u.kind === 'ptr') { dv.setUint32(addr, v >>> 0, true); return; }
      throw this.rtErr('internal error: store of type ' + tn(u));
    }
    copy(dst, src, n, node) {
      if (n <= 0) return;
      this.check(src, n, false, node);
      this.check(dst, n, true, node);
      this.u8.copyWithin(dst, src, src + n);
      this.sh.copyWithin(dst, src, src + n);
      for (let i = 0; i < n; i++) if (this.sh[dst + i] === 3) this.sh[dst + i] = 2;
    }
    zero(addr, n) { this.u8.fill(0, addr, addr + n); this.sh.fill(2, addr, addr + n); }

    uninitWarn(addr, node) {
      const o = this.objectAt(addr);
      let what = 'uninitialized memory';
      if (o) what = o.heap ? `uninitialized memory from malloc (block #${o.id})` : `uninitialized variable '${o.name}${this.subPath(o, addr)}'`;
      this.warnOnce('uninit:' + (o ? o.name : addr), `use of ${what}\nТам «мусор» — случайное значение. Присвойте значение перед использованием`, node);
    }

    readCString(addr, node, max) {
      max = max || 1 << 20;
      const out = [];
      for (let i = 0; i < max; i++) {
        this.check(addr + i, 1, false, node);
        if (this.sh[addr + i] === 1) this.uninitWarn(addr + i, node);
        const b = this.u8[addr + i];
        if (b === 0) return out;
        out.push(b);
      }
      return out;
    }
    writeBytes(addr, bytes, node) {
      this.check(addr, bytes.length, true, node);
      for (let i = 0; i < bytes.length; i++) { this.u8[addr + i] = bytes[i]; this.sh[addr + i] = 2; }
    }

    /* ----------------------------------------- поиск объектов по адресу */
    addObject(o) { o.live = true; this.objects.push(o); return o; }
    /** Убирает объекты с номера from и дальше. Последние исчезнувшие переменные стека запоминаются. */
    dropObjects(from) {
      for (let i = from; i < this.objects.length; i++) {
        const o = this.objects[i];
        o.live = false;
        if (o.size > 0) this.dead.push(o);
      }
      if (this.dead.length > 256) this.dead.splice(0, this.dead.length - 128);
      this.objects.length = from;
    }
    objectAt(addr) {
      for (let i = this.objects.length - 1; i >= 0; i--) {
        const o = this.objects[i];
        if (o.live && addr >= o.addr && addr < o.addr + Math.max(o.size, 1)) return o;
      }
      for (const [a, b] of this.heap) {
        if (!b.freed && addr >= a && addr < a + Math.max(b.size, 1)) return { heap: true, id: b.id, addr: a, size: b.size, name: `heap#${b.id}` };
      }
      return null;
    }
    subPath(o, addr) {
      if (!o.type) return '';
      return pathIn(o.type, addr - o.addr);
    }
    describeAddr(addr) {
      if (addr === 0) return 'NULL';
      if (addr >= FUNC_BASE) {
        const f = this.funcs[addr - FUNC_BASE];
        return f ? `function ${f.name}` : null;
      }
      const lit = this.strAddr.findIndex((a, i) => addr >= a && addr <= a + this.prog.strings[i].bytes.length);
      if (lit >= 0) return 'string literal' + (addr > this.strAddr[lit] ? ` + ${addr - this.strAddr[lit]}` : '');
      const o = this.objectAt(addr);
      if (o) return o.name + (o.heap ? (addr > o.addr ? `[+${addr - o.addr} bytes]` : '') : this.subPath(o, addr));
      // Указатель «на один за концом» массива
      for (const ob of this.objects) {
        if (ob.live && addr === ob.addr + ob.size && ob.type && unq(ob.type).kind === 'array') return `${ob.name}[${unq(ob.type).len}] (one past the end)`;
      }
      for (const [a, b] of this.heap) if (b.freed && addr >= a && addr < a + b.cap) return 'freed memory!';
      if (addr >= STACK_END && addr < STACK_TOP) return 'dead stack variable!';
      return null;
    }

    /* ------------------------------------------------- преобразования */
    conv(v, from, to, node) {
      const F = unq(from), U = unq(to);
      if (U.kind === 'void') return undefined;
      if (U.kind === 'struct' || U.kind === 'union' || U.kind === 'array') return v;
      if (U.kind === 'ptr' || U.kind === 'func') {
        if (typeof v === 'bigint') return Number(BigInt.asUintN(32, v));
        if (typeof v === 'number' && !Number.isInteger(v)) return Math.trunc(v) >>> 0;
        return v >>> 0;
      }
      if (U === T.bool) return (typeof v === 'bigint' ? v !== 0n : v !== 0) ? 1 : 0;
      if (U.kind === 'float') {
        const n = Number(v);
        return U.size === 4 ? Math.fround(n) : n;
      }
      // целые
      const I = intOf(U);
      if (F.kind === 'float') {
        if (!Number.isFinite(v)) {
          this.warnOnce('fconv', `value ${v} cannot be represented in type '${tn(I)}'\nНеопределённое поведение`, node);
          return I.size === 8 ? (I.signed ? -(1n << 63n) : 0n) : wrapNum(I.signed ? -2147483648 : 0, I);
        }
        const tv = Math.trunc(v);
        const [lo, hi] = rangeOf(I);
        if (tv < lo || tv > hi) this.warnOnce('fconv', `value ${v} is out of range for type '${tn(I)}'\nНеопределённое поведение: результат непредсказуем`, node);
        if (I.size === 8) return C.wrapInt(BigInt(tv), I);
        if (Math.abs(tv) < 2 ** 53) return wrapNum(tv, I);
        return Number(C.wrapInt(BigInt(tv), I));
      }
      if (I.size === 8) return C.wrapInt(typeof v === 'bigint' ? v : BigInt(v), I);
      if (typeof v === 'bigint') return Number(C.wrapInt(v, I));
      return wrapNum(v, I);
    }

    truthy(v) { return typeof v === 'bigint' ? v !== 0n : v !== 0; }

    /** Арифметика в общем типе ct. */
    arith(op, a, b, ct, node) {
      ct = unq(ct);
      if (ct.kind === 'float') {
        let r;
        switch (op) {
          case '+': r = a + b; break; case '-': r = a - b; break;
          case '*': r = a * b; break; case '/': r = a / b; break;
        }
        return ct.size === 4 ? Math.fround(r) : r;
      }
      const I = intOf(ct);
      if (I.size === 8) {
        a = BigInt(a); b = BigInt(b);
        let r;
        switch (op) {
          case '+': r = a + b; break; case '-': r = a - b; break; case '*': r = a * b; break;
          case '/': if (b === 0n) throw this.rtErr('integer division by zero\nЦелочисленное деление на ноль', node); r = a / b; break;
          case '%': if (b === 0n) throw this.rtErr('integer modulo by zero\nОстаток от деления на ноль', node); r = a % b; break;
          case '&': r = a & b; break; case '|': r = a | b; break; case '^': r = a ^ b; break;
          case '<<': this.shiftCheck(b, 64, node); r = a << b; break;
          case '>>': this.shiftCheck(b, 64, node); r = a >> b; break;
        }
        const w = C.wrapInt(r, I);
        if (I.signed && w !== r && op !== '<<') this.overflowWarn(I, node);
        return w;
      }
      let r;
      switch (op) {
        case '+': r = a + b; break;
        case '-': r = a - b; break;
        case '*': r = a * b; if (!Number.isSafeInteger(r)) r = I.signed ? Math.imul(a, b) : Math.imul(a, b) >>> 0; break;
        case '/': if (b === 0) throw this.rtErr('integer division by zero\nЦелочисленное деление на ноль', node); r = Math.trunc(a / b); break;
        case '%': if (b === 0) throw this.rtErr('integer modulo by zero\nОстаток от деления на ноль', node); r = a % b; break;
        case '&': return wrapNum(a & b, I);
        case '|': return wrapNum(a | b, I);
        case '^': return wrapNum(a ^ b, I);
        case '<<': this.shiftCheck(b, 32, node); return wrapNum(a << Number(b), I);
        case '>>': this.shiftCheck(b, 32, node); return I.signed ? a >> Number(b) : a >>> Number(b);
      }
      const w = wrapNum(r, I);
      if (I.signed && w !== r) this.overflowWarn(I, node);
      return w;
    }
    shiftCheck(b, bits, node) {
      const n = Number(b);
      if (n < 0 || n >= bits) this.warnOnce('shift', `shift count ${n} is out of range for a ${bits}-bit type\nНеопределённое поведение`, node);
    }
    overflowWarn(I, node) {
      const [lo, hi] = rangeOf(I);
      this.warnOnce('ovf', `signed integer overflow in type '${tn(I)}' (range ${lo}…${hi})\nДля знаковых типов переполнение — неопределённое поведение: результат непредсказуем`, node);
    }

    /* ------------------------------------------------- запуск */
    funcAddr(sym) {
      sym = sym.link || sym;        // объявление из другого файла -> определение
      let i = this.funcIndex.get(sym);
      if (i == null) {
        i = this.funcs.length;
        this.funcs.push(sym);
        this.funcIndex.set(sym, i);
      }
      return FUNC_BASE + i;
    }

    symAddr(sym, node) {
      if (sym.storage === 'local' || sym.storage === 'param') {
        const f = this.frames[this.frames.length - 1];
        const a = f && f.env.get(sym);
        if (a == null) throw this.rtErr(`'${sym.name}' is not available here\nОбъявление переменной было пропущено (например, переходом в switch)`, node);
        return a;
      }
      sym = sym.link || sym;        // extern из другого файла -> определение
      let a = this.globalAddr.get(sym);
      if (a == null) {
        // extern-объявление: ищем определение по имени
        for (const [s, ad] of this.globalAddr) if (s.name === sym.name && s !== sym) { a = ad; this.globalAddr.set(sym, ad); break; }
      }
      if (a == null) throw this.rtErr(`undefined reference to '${sym.name}'\nПеременная объявлена extern, но нигде не определена`, node);
      return a;
    }

    *start() {
      const prog = this.prog;
      // строковые литералы
      for (const lit of prog.strings) {
        const unit = lit.unit || 1;                  // байтов на символ: 2 у строк L"…"
        const a = this.allocData(lit.bytes.length + unit, unit, 3);
        this.u8.set(lit.bytes, a);
        this.u8.fill(0, a + lit.bytes.length, a + lit.bytes.length + unit);
        this.strAddr[lit.id] = a;
      }
      this.lib.init && this.lib.init(this);
      // глобальные переменные
      const pending = [];
      for (const g of prog.globals) {
        if (g.k !== 'var') continue;
        const s = g.sym;
        if (this.globalAddr.has(s)) { if (g.init) pending.push(g); continue; }
        if (s.storage === 'extern' && !g.init) {
          const lib = this.lib.globals && this.lib.globals[s.name];
          if (lib != null) { this.globalAddr.set(s, lib(this)); }
          continue;
        }
        const t = unq(s.type);
        const a = this.allocData(t.size, Math.max(t.align, s.align || 0), 2);     // s.align — _Alignas
        this.zero(a, t.size);
        this.globalAddr.set(s, a);
        this.addObject({ name: s.name, type: s.type, addr: a, size: t.size, kind: 'global', hidden: s.storage === 'static' && s.tok.line > C.BOARD_LINE });   // внутреннее состояние учебной платы отладчик не показывает
        if (g.init) pending.push(g);
      }
      for (const st of prog.statics) {
        const s = st.sym, t = unq(s.type);
        const a = this.allocData(t.size, Math.max(t.align, s.align || 0), 2);     // s.align — _Alignas
        this.zero(a, t.size);
        this.globalAddr.set(s, a);
        this.addObject({ name: s.name, type: s.type, addr: a, size: t.size, kind: 'static', hidden: s.tok.line > C.BOARD_LINE });
        if (st.init) pending.push(st);
      }
      for (const g of pending) {
        this.line = g.sym.tok.line;
        yield* this.initialize(this.globalAddr.get(g.sym), g.sym.type, g.init);
      }
      const main = prog.main;
      if (!main || main.kind !== 'func' || !main.body) {
        throw new CError("undefined reference to 'main'\nВ программе нет функции main — с неё начинается выполнение. Добавьте: int main(void) { … }", 1, 1);
      }
      const mt = unq(main.type);
      const args = [];
      if (mt.params.length >= 2) {
        // argv[0] is the program name, then the command-line arguments, then NULL.
        const words = [this.opts.argv0 || 'prog'].concat(this.opts.args || []);
        const enc = new TextEncoder();
        const argv = this.allocData(4 * (words.length + 1), 4, 2);
        this.addObject({ name: 'argv[]', type: C.arr(C.ptr(T.char), words.length + 1), addr: argv, size: 4 * (words.length + 1), kind: 'global', hidden: true });
        words.forEach((w, i) => {
          const bytes = Array.from(enc.encode(w)).concat([0]);
          const a = this.allocData(bytes.length, 1, 2);
          this.writeBytes(a, bytes);
          this.addObject({ name: `argv[${i}] text`, type: C.arr(T.char, bytes.length), addr: a, size: bytes.length, kind: 'global', hidden: true });
          this.dv.setUint32(argv + 4 * i, a, true);
        });
        this.dv.setUint32(argv + 4 * words.length, 0, true);
        args.push(words.length, argv);
      }
      try {
        const rv = yield* this.callUser(main, args, null);
        this.exitCode = unq(mt.ret).kind === 'int' ? Number(rv == null ? 0 : rv) : 0;
        yield* this.runAtexit();
      } catch (e) {
        if (!(e instanceof ExitSignal)) throw e;
        this.exitCode = e.code;
        if (!e.abnormal) {
          // exit изнутри обработчика atexit: список уже частично пройден, остальные вызываются здесь же.
          try { yield* this.runAtexit(); } catch (e2) {
            if (!(e2 instanceof ExitSignal)) throw e2;
            this.exitCode = e2.code;
          }
        }
      }
      if (this.lib.closeAll) this.lib.closeAll(this);    // буферы файлов: msvcrt записывает их даже при abort и _Exit
      this.flush();
      return this.exitCode;
    }

    /** Вызывает функции atexit в порядке, обратном регистрации. Каждая вызывается один раз. */
    *runAtexit() {
      while (this.atexit.length) yield* this.callFunction(this.atexit.pop(), [], [], null);
    }

    write(stream, bytes) {
      if (!bytes.length) return;
      const s = this.decoders[stream].decode(Uint8Array.from(bytes), { stream: true });
      if (s) this.onOut(s, stream === 2 ? 'stderr' : 'stdout');
    }
    flush() {
      for (const k of [1, 2]) {
        const s = this.decoders[k].decode();
        if (s) this.onOut(s, k === 2 ? 'stderr' : 'stdout');
      }
    }

    *callFunction(addr, args, argTypes, node) {
      if (addr === 0) throw this.rtErr('call through NULL function pointer\nВызов функции по нулевому указателю', node);
      const sym = this.funcs[addr - FUNC_BASE];
      if (!sym || addr < FUNC_BASE) throw this.rtErr(`call to invalid address 0x${hex(addr)}\nПо этому адресу нет функции`, node);
      if (sym.body) return yield* this.callUser(sym, args, node, argTypes);
      const impl = this.lib.funcs[sym.name];
      if (!impl) throw this.rtErr(`'${sym.name}' is not implemented in the browser\nЗапустите программу через gcc`, node);
      const r = impl(this, args, argTypes, node);
      if (r && typeof r.next === 'function' && typeof r[Symbol.iterator] === 'function') return yield* r;
      return r;
    }

    *callUser(sym, args, node, argTypes) {
      if (this.frames.length > 5000) throw this.rtErr('stack overflow: recursion is too deep (over 5000 calls)\nПроверьте условие выхода из рекурсии', node);
      const ft = unq(sym.type);
      const retT = unq(ft.ret);
      let retAddr = 0;
      if (retT.kind === 'struct' || retT.kind === 'union') retAddr = this.allocStack(retT.size, retT.align, node);
      // vla — длины массивов переменной длины (выражение длины → значение), lits — составные литералы.
      const frame = { sym, env: new Map(), vla: new Map(), lits: new Map(), scopes: [], sp0: this.sp, objStart: this.objects.length, id: ++this.frameSeq, line: sym.tok.line, retAddr, callLine: this.line };
      this.frames.push(frame);
      sym.params.forEach((p, i) => {
        const t = unq(p.type);
        const a = this.allocStack(t.size, t.align, node);
        frame.env.set(p, a);
        this.addObject({ name: p.name, type: p.type, addr: a, size: t.size, kind: 'param', frame: frame.id });
        const v = args[i];
        if (t.kind === 'struct' || t.kind === 'union') this.copy(a, v, t.size, node);
        else if (v !== undefined) this.store(a, t, v, node);
      });
      if (ft.variadic) {
        // The extra arguments are laid out like the i386 cdecl stack: each slot is a
        // multiple of 4 bytes, so <stdarg.h> can walk them with a char pointer.
        const extra = [];
        let size = 0;
        for (let i = sym.params.length; i < args.length; i++) {
          const t = unq(argTypes && argTypes[i] || T.int);
          const slot = Math.ceil(Math.max(t.size, 4) / 4) * 4;
          extra.push({ v: args[i], t, off: size });
          size += slot;
        }
        const base = this.allocStack(Math.max(size, 4), 4, node);
        for (const x of extra) {
          const a = base + x.off;
          if (x.t.kind === 'struct' || x.t.kind === 'union') this.copy(a, x.v, x.t.size, node);
          else if (x.t.kind === 'int' && x.t.size < 4) this.store(a, T.int, x.v, node);
          else this.store(a, x.t, x.v, node);
        }
        frame.vaStart = base;
        frame.vaEnd = base + size;
      }
      // Параметры вида int m[rows][cols]: длины строк вычисляются при входе, по значениям параметров.
      for (const p of sym.params) if (C.variablyModified(p.type)) yield* this.evalLengths(p.type, p);
      this.line = sym.tok.line;
      yield { line: sym.tok.line, event: 'enter', fn: sym.name };
      let r, jump;
      for (;;) {
        try { r = yield* this.exec(sym.body, jump); break; } catch (e) {
          if (!(e instanceof LongJump) || e.rec.frame !== frame) throw e;
          // longjmp вернулся в эту функцию: вызванные из неё кадры исчезают, стек и переменные — как при setjmp.
          this.frames.length = this.frames.indexOf(frame) + 1;
          this.dropObjects(e.rec.objects);
          this.releaseStack(e.rec.sp);
          frame.resume = { node: e.rec.node, value: e.value };
          jump = { node: e.rec.stmt, path: e.rec.path, scopes: new Map(e.rec.scopes.map(x => [x.s, x])) };
          frame.scopes = [];
        }
      }
      if (r && r.t === 'goto') throw this.rtErr(`internal error: label '${r.label}' is not found`);
      let rv;
      if (r && r.t === 'return') rv = r.v;
      else if (retT.kind !== 'void') {
        if (sym.name !== 'main') this.warnOnce('noret', `control reaches end of non-void function '${sym.name}'\nФункция должна вернуть ${tn(retT)}, но дошла до конца без return: значение не определено`, { line: sym.endLine });
        rv = retT.kind === 'int' ? 0 : retT.kind === 'float' ? 0 : 0;
        if (retT.size === 8 && retT.kind === 'int') rv = 0n;
      }
      this.line = sym.endLine || this.line;
      yield { line: sym.endLine, event: 'leave', fn: sym.name };
      this.popFrame(frame);
      this.line = frame.callLine;
      return rv;
    }

    popFrame(frame) {
      this.dropObjects(frame.objStart);
      this.frames.pop();
      this.releaseStack(frame.sp0 + (frame.retAddr ? 0 : 0));
    }

    /* ---------------------------------------------------- операторы */
    /* Выполняет инструкцию s. jump — переход внутрь неё (см. начало файла) или не задан. Возвращает undefined либо
       причину ухода: { t: 'break' | 'continue' | 'return' | 'goto' }. */
    *exec(s, jump) {
      // Дошли до узла назначения: дальше обычное выполнение. Метки переход передают своей инструкции ниже.
      if (jump && s === jump.node) jump = undefined;
      switch (s.k) {
        case 'block': {
          const scope = this.openScope(s, jump);
          const f = this.frames[this.frames.length - 1];
          let r, i = 0;
          if (jump) i = this.enterAt(s.items, jump, 0);
          for (; i < s.items.length; i++) {
            r = yield* this.exec(s.items[i], jump);
            jump = undefined;
            if (r) {
              if (r.t === 'goto') {
                const to = labelJumps(f.sym).get(r.label);
                if (to && s.items.some(it => to.path.has(it))) {
                  const j = this.enterAt(s.items, to, i + 1);
                  jump = to; r = undefined; i = j - 1;
                  continue;
                }
              }
              break;
            }
          }
          this.closeScope(scope);
          return r;
        }
        case 'decl': {
          const inFrame = this.frames[this.frames.length - 1];
          for (const d of s.decls) {
            const sym = d.sym;
            if (sym.storage !== 'local') continue;
            this.line = d.tok.line;
            this.steps++;
            yield { line: d.tok.line };
            const t = unq(sym.type);
            if (C.variablyModified(t)) yield* this.evalLengths(t, d.tok);
            // Объявление, выполненное ещё раз после goto назад или longjmp, описывает ту же переменную, а не новую.
            let a = inFrame.sym.jumps || inFrame.resume ? this.liveLocal(inFrame, sym) : null;
            if (a == null || C.variablyModified(t)) a = this.placeLocal(inFrame, sym, d.tok);
            if (d.init) yield* this.initialize(a, sym.type, d.init);
          }
          return;
        }
        case 'expr':
          this.line = s.line; this.steps++;
          yield { line: s.line };
          yield* this.ev(s.e);
          return;
        case 'if': {
          if (jump) return yield* this.exec(jump.path.has(s.t) ? s.t : s.f, jump);
          this.line = s.line; this.steps++;
          yield { line: s.line };
          const c = this.truthy(yield* this.ev(s.c));
          if (c) return yield* this.exec(s.t);
          if (s.f) return yield* this.exec(s.f);
          return;
        }
        case 'while':
          for (;;) {
            if (!jump) {
              this.line = s.line; this.steps++;
              yield { line: s.line };
              if (!this.truthy(yield* this.ev(s.c))) return;
            }
            const r = yield* this.exec(s.body, jump);
            jump = undefined;
            if (r) { if (r.t === 'break') return; if (r.t === 'return' || r.t === 'goto') return r; }
          }
        case 'do':
          for (;;) {
            const r = yield* this.exec(s.body, jump);
            jump = undefined;
            if (r) { if (r.t === 'break') return; if (r.t === 'return' || r.t === 'goto') return r; }
            this.line = s.cline; this.steps++;
            yield { line: s.cline };
            if (!this.truthy(yield* this.ev(s.c))) return;
          }
        case 'for': {
          const scope = this.openScope(s, jump);
          let res;
          if (jump) this.skipDecl(s.init);          // вход в середину цикла: переменные заголовка есть, но без значений
          else if (s.init) {
            if (s.init.k === 'decl') yield* this.exec(s.init);
            else { this.line = s.line; this.steps++; yield { line: s.line }; yield* this.ev(s.init.e); }
          }
          for (;;) {
            if (s.c && !jump) {
              this.line = s.line; this.steps++;
              yield { line: s.line, event: 'cond' };
              if (!this.truthy(yield* this.ev(s.c))) break;
            }
            const r = yield* this.exec(s.body, jump);
            jump = undefined;
            if (r) { if (r.t === 'break') break; if (r.t === 'return' || r.t === 'goto') { res = r; break; } }
            if (s.step) { this.line = s.line; this.steps++; yield { line: s.line, event: 'step' }; yield* this.ev(s.step); }
          }
          this.closeScope(scope);
          return res;
        }
        case 'switch': {
          if (jump) {                                // goto или longjmp внутрь тела: выражение не вычисляется
            const r = yield* this.exec(s.body, jump);
            return r && r.t === 'break' ? undefined : r;
          }
          this.line = s.line; this.steps++;
          yield { line: s.line };
          const v = this.conv(yield* this.ev(s.e), s.e.type, s.ct, s);
          const table = switchTable(s);
          const to = table.cases.get(String(v)) || table.def;
          if (!to) return;
          const r = yield* this.exec(s.body, to);
          return r && r.t === 'break' ? undefined : r;
        }
        case 'case': case 'default': case 'label':
          return yield* this.exec(s.stmt, jump);
        case 'goto': this.line = s.line; this.steps++; yield { line: s.line }; return { t: 'goto', label: s.label };
        case 'break': this.line = s.line; this.steps++; yield { line: s.line }; return { t: 'break' };
        case 'continue': this.line = s.line; this.steps++; yield { line: s.line }; return { t: 'continue' };
        case 'return': {
          this.line = s.line; this.steps++;
          yield { line: s.line };
          if (!s.e) return { t: 'return' };
          const f = this.frames[this.frames.length - 1];
          const rt = unq(unq(f.sym.type).ret);
          let v = yield* this.ev(s.e);
          if (rt.kind === 'struct' || rt.kind === 'union') {
            this.copy(f.retAddr, v, rt.size, s);
            v = f.retAddr;
          } else v = this.conv(v, decayT(s.e.type), rt, s);
          // Предупреждение: возврат адреса локальной переменной.
          if (rt.kind === 'ptr' && typeof v === 'number' && v >= this.sp && v < f.sp0) {
            this.warnOnce('retlocal', 'function returns address of local variable\nПосле выхода из функции эта память освобождается, и указатель станет «висячим»', s);
          }
          return { t: 'return', v };
        }
        case 'empty': return;
      }
      throw this.rtErr('internal error: unknown statement ' + s.k);
    }

    endScope(sp0, ob0) {
      this.dropObjects(ob0);
      this.releaseStack(sp0);
    }
    /* Область видимости инструкции s (блок или for). После longjmp блок, который не заканчивался, открывается
       с прежними отметками стека: его переменные целы и исчезнут в его конце. */
    openScope(s, jump) {
      const scope = jump && jump.scopes && jump.scopes.get(s) || { s, sp0: this.sp, ob0: this.objects.length };
      this.frames[this.frames.length - 1].scopes.push(scope);
      return scope;
    }
    closeScope(scope) {
      this.frames[this.frames.length - 1].scopes.pop();
      this.endScope(scope.sp0, scope.ob0);
    }
    /* Номер элемента блока, в который ведёт переход jump. Объявления, через которые он перескочил (с номера from),
       по стандарту создают переменные, но не выполняют инициализацию. */
    enterAt(items, jump, from) {
      const j = items.findIndex(it => jump.path.has(it));
      for (let i = from; i < j; i++) this.skipDecl(items[i]);
      return j;
    }
    /** Создаёт переменные объявления s без инициализации. Массивы переменной длины пропускать нельзя: размера нет. */
    skipDecl(s) {
      while (s && (s.k === 'label' || s.k === 'case' || s.k === 'default')) s = s.stmt;
      if (!s || s.k !== 'decl') return;
      const f = this.frames[this.frames.length - 1];
      for (const d of s.decls) {
        if (d.sym.storage !== 'local' || C.variablyModified(unq(d.sym.type))) continue;
        if (this.liveLocal(f, d.sym) == null) this.placeLocal(f, d.sym, d.tok);
      }
    }
    /** Отводит место локальной переменной sym в кадре f и возвращает адрес. */
    placeLocal(f, sym, node) {
      const t = unq(sym.type);
      const size = this.sizeOf(t);
      const a = this.allocStack(size, Math.max(t.align, sym.align || 0), node);
      f.env.set(sym, a);
      // Отладчику и сообщениям нужен тип с настоящей длиной, а не «массив из n элементов».
      this.addObject({ name: sym.name, type: this.fixedType(sym.type), addr: a, size, kind: 'local', frame: f.id, sym });
      return a;
    }
    /** Адрес переменной sym, если она уже создана в кадре f и ещё существует; иначе null. */
    liveLocal(f, sym) {
      if (!f.env.has(sym)) return null;
      for (let i = this.objects.length - 1; i >= f.objStart; i--) if (this.objects[i].sym === sym) return this.objects[i].addr;
      return null;
    }
    /** Запись для setjmp, вызванного выражением call в текущей функции. */
    markJump(call) {
      const frame = this.frames[this.frames.length - 1];
      let stmt = null, path = null;
      walk(frame.sym.body, (n, p) => { if (!stmt && ownsCall(n, call)) { stmt = n; path = new Set(p); } });
      if (!stmt) throw this.rtErr("setjmp must be called by name in an ordinary statement\nsetjmp вызывают прямо: if (setjmp(env) == 0) …", call);
      return { frame, node: call, stmt, path, sp: this.sp, objects: this.objects.length, scopes: frame.scopes.slice() };
    }

    /* ---------------------------------- массивы переменной длины */
    /** Вычисляет длины всех измерений типа t и запоминает их в текущем кадре. */
    *evalLengths(t, node) {
      const u = unq(t);
      if (u.kind === 'ptr') return yield* this.evalLengths(u.to, node);
      if (u.kind !== 'array') return;
      if (u.vla) {
        const n = Number(yield* this.ev(u.vla));
        if (n <= 0) throw this.rtErr(`variable length array bound evaluates to non-positive value ${n}\nДлина массива должна быть больше нуля`, node);
        this.frames[this.frames.length - 1].vla.set(u.vla, n);
      }
      yield* this.evalLengths(u.of, node);
    }
    /** Число элементов массива u; для VLA — из кадра текущей функции. */
    lengthOf(u) {
      if (!u.vla) return u.len;
      const f = this.frames[this.frames.length - 1];
      const n = f && f.vla.get(u.vla);
      if (n == null) throw this.rtErr('the length of a variable length array is not known here\nДлина массива ещё не вычислена');
      return n;
    }
    /** Размер типа в байтах с учётом массивов переменной длины. */
    sizeOf(t) {
      const u = unq(t);
      return C.hasVla(u) ? this.lengthOf(u) * this.sizeOf(u.of) : u.size;
    }
    /** Шаг указателя: число, известное при компиляции, или {vla: тип}, размер которого узнаём сейчас. */
    scaleOf(s) { return typeof s === 'number' ? s : this.sizeOf(s.vla); }
    /** Тот же тип, где длины VLA заменены их текущими значениями. */
    fixedType(t) {
      const u = unq(t);
      return C.hasVla(u) ? C.arr(this.fixedType(u.of), this.lengthOf(u)) : t;
    }

    /* Адрес составного литерала. Повторное выполнение того же места в том же блоке использует ту же
       память (так требует стандарт), поэтому литерал в цикле не расходует стек. */
    *literal(e) {
      const t = unq(e.type);
      const f = this.frames[this.frames.length - 1];
      const name = `(${tn(e.type)}){…}`;
      if (!f) {
        let a = this.staticLits.get(e);
        if (a == null) {
          a = this.allocData(t.size, t.align, 2);
          this.zero(a, t.size);
          this.staticLits.set(e, a);
          this.addObject({ name, type: e.type, addr: a, size: t.size, kind: 'global', hidden: true });
        }
        yield* this.initialize(a, e.type, e.init);
        return a;
      }
      let o = f.lits.get(e);
      if (!o || !o.live) {
        const a = this.allocStack(t.size, t.align, e);
        o = this.addObject({ name, type: e.type, addr: a, size: t.size, kind: 'local', frame: f.id });
        f.lits.set(e, o);
      }
      yield* this.initialize(o.addr, e.type, e.init);
      return o.addr;
    }

    /* -------------------------------------------- инициализация */
    *initialize(addr, type, init) {
      const U = unq(type);
      if (init.k === 'initlist') {
        if (isScalar(U)) {
          if (!init.items.length) { this.store(addr, U, this.conv(0, T.int, U), init); return; }
          return yield* this.initialize(addr, U, init.items[0].init);
        }
        // Строка в фигурных скобках — char s[] = { "abc" } — означает то же, что и без них.
        const only = init.items.length === 1 && !init.items[0].desig.length ? init.items[0].init : null;
        if (only && only.k === 'str' && C.strFits(U, only)) {
          return yield* this.initialize(addr, U, only);
        }
        this.zero(addr, U.size);
        const cur = { i: 0 };
        yield* this.initAggregate(addr, U, init.items, cur, true);
        if (cur.i < init.items.length) this.warnOnce('excess', 'excess elements in initializer\nЛишние элементы в списке инициализации отброшены', init);
        return;
      }
      if (U.kind === 'array') {
        // char s[] = "…"
        this.zero(addr, U.size);
        const bytes = init.lit.bytes;
        const n = Math.min(bytes.length, U.size);     // остальное уже обнулено
        for (let i = 0; i < n; i++) this.u8[addr + i] = bytes[i];
        return;
      }
      const v = yield* this.ev(init);
      if (U.kind === 'struct' || U.kind === 'union') { this.copy(addr, v, U.size, init); return; }
      this.store(addr, U, this.conv(v, decayT(init.type), U, init), init);
    }

    /* braced: true — список в своих скобках, false — продолжение внешнего списка,
       'sub' — внутренний объект вложенного указателя (.a[1].x = 5): первый элемент ещё несёт остаток указателя. */
    *initAggregate(addr, U, items, cur, braced) {
      const start = cur.i;
      const stop = () => !braced || braced === 'sub' && cur.i > start;
      // Остаток вложенного указателя обрабатывает внутренний объект; исходный список не меняется.
      const inner = (it) => { const copy = items.slice(); copy[cur.i] = { desig: it.desig.slice(1), init: it.init }; return copy; };
      if (U.kind === 'array') {
        const es = unq(U.of).size;
        let idx = 0;
        while (cur.i < items.length) {
          const it = items[cur.i];
          if (it.desig.length) {
            if (stop()) return;
            const d = it.desig[0];
            if (d.k !== 'idx') throw this.rtErr('field name not in record or union initializer\nОбозначение .поле в инициализаторе массива', d.tok);
            idx = d.v;
            const last = d.to == null ? idx : d.to;   // [a ... b] — расширение gcc: одно значение нескольким элементам
            if (idx < 0 || last >= U.len) throw this.rtErr(`array index ${idx < 0 ? idx : last} in initializer exceeds array bounds\nВ массиве ${U.len} элементов`, d.tok);
            if (it.desig.length > 1) {
              yield* this.initAggregate(addr + idx * es, unq(U.of), inner(it), cur, 'sub');
              idx++;
              continue;
            }
            cur.i++;
            for (; idx <= last; idx++) yield* this.initialize(addr + idx * es, U.of, it.init);
            continue;
          }
          if (idx >= U.len) return;
          yield* this.initElem(addr + idx * es, U.of, items, cur);
          idx++;
        }
        return;
      }
      if (U.kind === 'struct' || U.kind === 'union') {
        const fields = U.fields;
        let fi = 0;
        while (cur.i < items.length) {
          const it = items[cur.i];
          if (it.desig.length) {
            if (stop()) return;
            const d = it.desig[0];
            if (d.k !== 'field') throw this.rtErr('array index in non-array initializer\nИндекс [i] в инициализаторе структуры', d.tok);
            const mem = C.findMember(U, d.name);
            if (!mem) throw new CError(`'${tn(U)}' has no member named '${d.name}'\nВ структуре нет такого поля`, d.tok.line, d.tok.col);
            if (it.desig.length > 1) {
              yield* this.initAggregate(addr + mem.offset, unq(mem.field.type), inner(it), cur, 'sub');
              fi = mem.index + 1;
              if (U.kind === 'union') return;
              continue;
            }
            cur.i++;
            // Смещение поля внутри анонимной структуры отсчитывается от неё самой, поэтому берём полное.
            yield* this.initField(addr + mem.offset - mem.field.offset, mem.field, it.init);
            fi = mem.index + 1;
            if (U.kind === 'union') return;
            continue;
          }
          while (fi < fields.length && fields[fi].isBitfield && !fields[fi].name) fi++;   /* unnamed: no initializer */
          if (fi >= fields.length || (U.kind === 'union' && fi > 0)) return;
          if (fields[fi].isBitfield) { cur.i++; yield* this.initField(addr, fields[fi], it.init); }
          else yield* this.initElem(addr + fields[fi].offset, fields[fi].type, items, cur);
          fi++;
        }
      }
    }

    *initField(addr, f, init) {
      if (!f.isBitfield) return yield* this.initialize(addr + f.offset, f.type, init);
      while (init.k === 'initlist') init = init.items.length ? init.items[0].init : { k: 'num', v: 0, type: T.int };
      const v = yield* this.ev(init);
      this.storeBits(addr + f.offset, f, this.conv(v, decayT(init.type), T.int, init), init);
    }

    *initElem(addr, t, items, cur) {
      const it = items[cur.i];
      const U = unq(t);
      if (it.init.k === 'initlist') { cur.i++; yield* this.initialize(addr, t, it.init); return; }
      if (U.kind === 'array' || U.kind === 'struct' || U.kind === 'union') {
        if (it.init.k === 'str' && C.strFits(U, it.init)) { cur.i++; yield* this.initialize(addr, t, it.init); return; }
        if (U.kind !== 'array' && C.sameType(U, it.init.type)) { cur.i++; yield* this.initialize(addr, t, it.init); return; }
        yield* this.initAggregate(addr, U, items, cur, false);
        return;
      }
      cur.i++;
      yield* this.initialize(addr, t, it.init);
    }

    /* ---------------------------------------------------- выражения */
    /** Адрес объекта (lvalue). */
    *lv(e) {
      switch (e.k) {
        case 'id': return this.symAddr(e.sym, e);
        case 'un': {
          const a = yield* this.ev(e.e);
          if (a === 0) throw this.rtErr('segmentation fault: NULL pointer dereference\nРазыменование нулевого указателя (NULL)', e);
          return a;
        }
        case 'idx': {
          const base = yield* this.ev(e.a);
          const i = Number(yield* this.ev(e.i));
          const A = unq(e.a.type);
          if (A.kind === 'array' && A.len != null && (i < 0 || i >= A.len) && e.a.k === 'id') {
            throw this.rtErr(`array index ${i} is out of bounds for '${e.a.sym.name}' (${A.len} elements)\nВыход за границы массива: допустимы индексы 0…${A.len - 1}`, e);
          }
          if (A.kind === 'array' && A.len != null && (i < 0 || i >= A.len) && e.a.k !== 'id') {
            throw this.rtErr(`array index ${i} is out of bounds (${A.len} elements)\nВыход за границы массива: допустимы индексы 0…${A.len - 1}`, e);
          }
          if (base === 0) throw this.rtErr('segmentation fault: NULL pointer dereference\nИндексирование нулевого указателя (NULL)', e);
          return (base + i * this.scaleOf(e.scale)) >>> 0;
        }
        case 'mem': {
          const base = e.arrow ? yield* this.ev(e.e) : yield* this.lvOrTemp(e.e);
          if (base === 0) throw this.rtErr(`segmentation fault: member '${e.field.name}' accessed through NULL pointer\nОбращение к полю через нулевой указатель`, e);
          return base + e.offset;
        }
        case 'str': return this.strAddr[e.lit.id];
        case 'complit': return yield* this.literal(e);
        case 'call': case 'assign': case 'cond': case 'comma': return yield* this.ev(e);   // структуры-значения
      }
      throw this.rtErr('lvalue required\nВыражение не является lvalue', e);
    }
    *lvOrTemp(e) {
      if (e.k === 'id' || e.k === 'un' || e.k === 'idx' || e.k === 'mem' || e.k === 'str') return yield* this.lv(e);
      return yield* this.ev(e);
    }

    /** Значение выражения (с преобразованием массивов в указатели). */
    *ev(e) {
      switch (e.k) {
        case 'num': return e.v;
        case 'str': return this.strAddr[e.lit.id];
        case 'id': {
          const s = e.sym;
          if (s.kind === 'func') return this.funcAddr(s);
          const a = this.symAddr(s, e);
          const u = unq(s.type);
          if (u.kind === 'array' || u.kind === 'struct' || u.kind === 'union') return a;
          return this.load(a, u, e);
        }
        case 'idx': case 'mem': case 'un': {
          if (e.k === 'un' && e.op !== '*') return yield* this.unary(e);
          const a = yield* this.lv(e);
          if (e.k === 'mem' && e.field.isBitfield) return this.loadBits(a, e.field, e);
          const u = unq(e.type);
          if (u.kind === 'array' || u.kind === 'struct' || u.kind === 'union') return a;
          if (u.kind === 'func') return a;
          return this.load(a, u, e);
        }
        case 'addr': {
          if (e.e.k === 'id' && e.e.sym.kind === 'func') return this.funcAddr(e.e.sym);
          if (e.e.k === 'un' && e.e.op === '*') return yield* this.ev(e.e.e);
          return yield* this.lv(e.e);
        }
        case 'complit': {
          const a = yield* this.literal(e);
          return isScalar(e.type) ? this.load(a, unq(e.type), e) : a;
        }
        case 'ovf': {
          // Точный результат считается без ограничения разрядности, затем обрезается до типа переменной.
          const a = BigInt(yield* this.ev(e.a)), b = BigInt(yield* this.ev(e.b));
          const r = yield* this.ev(e.r);
          const exact = e.op === 'add' ? a + b : e.op === 'sub' ? a - b : a * b;
          const to = unq(unq(decayT(e.r.type)).to);
          const w = C.wrapInt(exact, to);
          this.store(r, to, to.size === 8 ? BigInt(w) : Number(w), e);
          return BigInt(w) === exact ? 0 : 1;
        }
        case 'vsize':
          if (e.evalLen) yield* this.evalLengths(e.of, e);
          return this.sizeOf(e.of);
        case 'cast': {
          if (C.variablyModified(e.type)) yield* this.evalLengths(e.type, e);
          const v = yield* this.ev(e.e);
          return this.conv(v, decayT(e.e.type), e.type, e);
        }
        case 'bin': return yield* this.binary(e);
        case 'assign': return yield* this.assign(e);
        case 'pre': case 'post': return yield* this.incdec(e);
        case 'cond': {
          const c = this.truthy(yield* this.ev(e.c));
          const br = c ? e.a : e.b;
          const v = yield* this.ev(br);
          return this.conv(v, decayT(br.type), e.type, e);
        }
        case 'comma': yield* this.ev(e.l); return yield* this.ev(e.r);
        case 'call': return yield* this.call(e);
      }
      throw this.rtErr('internal error: unknown expression ' + e.k);
    }

    *unary(e) {
      const v = yield* this.ev(e.e);
      const from = decayT(e.e.type);
      switch (e.op) {
        case '-': {
          const x = this.conv(v, from, e.type, e);
          if (isFloat(e.type)) return -x;
          return this.arith('-', typeof x === 'bigint' ? 0n : 0, x, e.type, e);
        }
        case '+': return this.conv(v, from, e.type, e);
        case '~': {
          const x = this.conv(v, from, e.type, e);
          return typeof x === 'bigint' ? C.wrapInt(~x, unq(e.type)) : wrapNum(~x, unq(e.type));
        }
        case '!': return this.truthy(v) ? 0 : 1;
      }
    }

    *binary(e) {
      const op = e.op;
      if (op === '&&') {
        if (!this.truthy(yield* this.ev(e.l))) return 0;
        return this.truthy(yield* this.ev(e.r)) ? 1 : 0;
      }
      if (op === '||') {
        if (this.truthy(yield* this.ev(e.l))) return 1;
        return this.truthy(yield* this.ev(e.r)) ? 1 : 0;
      }
      const a = yield* this.ev(e.l);
      const b = yield* this.ev(e.r);
      const L = decayT(e.l.type), R = decayT(e.r.type);
      if (e.pdiff) return Math.trunc(((a >>> 0) - (b >>> 0)) / this.scaleOf(e.scale)) | 0;
      if (e.scale) {
        // указатель ± целое
        const k = this.scaleOf(e.scale);
        if (isPtr(L)) {
          const n = Number(b);
          return (op === '+' ? a + n * k : a - n * k) >>> 0;
        }
        return (b + Number(a) * k) >>> 0;
      }
      const ct = e.ct;
      if (!ct || isPtr(L) || isPtr(R)) {
        // сравнение указателей
        const x = Number(a) >>> 0, y = Number(b) >>> 0;
        return cmp(op, x, y) ? 1 : 0;
      }
      const x = this.conv(a, L, ct, e), y = this.conv(b, R, ct, e);
      switch (op) {
        case '<': case '>': case '<=': case '>=': case '==': case '!=': return cmp(op, x, y) ? 1 : 0;
      }
      if (op === '<<' || op === '>>') {
        const cnt = this.conv(b, R, T.int, e);
        return this.arith(op, x, cnt, ct, e);
      }
      const r = this.arith(op, x, y, ct, e);
      return this.conv(r, ct, e.type, e);
    }

    *assign(e) {
      const lt = unq(e.l.type);
      if (e.op === '=') {
        const addr = yield* this.lv(e.l);
        const v = yield* this.ev(e.r);
        if (lt.kind === 'struct' || lt.kind === 'union') { this.copy(addr, v, lt.size, e); return addr; }
        const cv = this.conv(v, decayT(e.r.type), lt, e);
        return this.writeL(e.l, addr, lt, cv, e);
      }
      const addr = yield* this.lv(e.l);
      const old = this.readL(e.l, addr, lt, e);
      const rv = yield* this.ev(e.r);
      let nv;
      if (isPtr(lt)) {
        const n = Number(rv);
        nv = (e.bop === '+' ? old + n * this.scaleOf(e.scale) : old - n * this.scaleOf(e.scale)) >>> 0;
      } else {
        const ct = e.ct;
        const x = this.conv(old, lt, ct, e);
        const y = (e.bop === '<<' || e.bop === '>>') ? this.conv(rv, decayT(e.r.type), T.int, e) : this.conv(rv, decayT(e.r.type), ct, e);
        nv = this.conv(this.arith(e.bop, x, y, ct, e), ct, lt, e);
      }
      return this.writeL(e.l, addr, lt, nv, e);
    }

    *incdec(e) {
      const t = unq(e.type);
      const addr = yield* this.lv(e.e);
      const old = this.readL(e.e, addr, t, e);
      let nv;
      const d = e.op === '++' ? 1 : -1;
      if (isPtr(t)) nv = (old + d * this.scaleOf(e.scale)) >>> 0;
      else if (isFloat(t)) nv = this.conv(old + d, T.double, t, e);
      else {
        const pt = promote(t);
        const x = this.conv(old, t, pt, e);
        const r = this.arith(d > 0 ? '+' : '-', x, typeof x === 'bigint' ? 1n : 1, pt, e);
        nv = this.conv(r, pt, t, e);
      }
      nv = this.writeL(e.e, addr, t, nv, e);
      return e.k === 'pre' ? nv : old;
    }

    /* ---- lvalues that may be bit-fields ---- */
    readL(lexpr, addr, t, node) {
      if (lexpr.k === 'mem' && lexpr.field.isBitfield) return this.loadBits(addr, lexpr.field, node);
      return this.load(addr, t, node);
    }
    /** Stores v and returns the value actually stored (a bit-field keeps only its low bits). */
    writeL(lexpr, addr, t, v, node) {
      if (lexpr.k === 'mem' && lexpr.field.isBitfield) {
        this.storeBits(addr, lexpr.field, v, node);
        return this.loadBits(addr, lexpr.field, node, true);
      }
      this.store(addr, t, v, node);
      return v;
    }
    unitType(f) { return { 1: T.uchar, 2: T.ushort, 4: T.uint }[unq(f.type).size]; }
    loadBits(addr, f, node, quiet) {
      const U = this.unitType(f);
      this.check(addr, U.size, false, node);
      if (!quiet) for (let i = 0; i < U.size; i++) if (this.sh[addr + i] === 1) { this.uninitWarn(addr, node); break; }
      return this.bitsOf(this.rawLoad(addr, U), f);
    }
    bitsOf(raw, f) {
      const w = f.bitWidth;
      let v = Math.floor(Number(raw) / 2 ** f.bitOffset) % 2 ** w;
      const t = unq(f.type);
      if (t.signed && t !== T.bool && v >= 2 ** (w - 1)) v -= 2 ** w;
      return v;
    }
    storeBits(addr, f, v, node) {
      const U = this.unitType(f);
      this.check(addr, U.size, true, node);
      const raw = Number(this.rawLoad(addr, U));
      const w = f.bitWidth, scale = 2 ** f.bitOffset, mod = 2 ** w;
      const old = Math.floor(raw / scale) % mod;
      let nb = Number(typeof v === 'bigint' ? BigInt.asUintN(32, v) : v);
      if (unq(f.type) === T.bool) nb = nb ? 1 : 0;
      nb = ((nb % mod) + mod) % mod;
      this.rawStore(addr, U, raw + (nb - old) * scale);
      this.sh.fill(2, addr, addr + U.size);
    }

    *call(e) {
      const faddr = yield* this.ev(e.f);
      const ft = e.ft;
      const args = [], types = [];
      for (let i = 0; i < e.args.length; i++) {
        const a = e.args[i];
        let v = yield* this.ev(a);
        let at = decayT(a.type);
        if (ft.proto && i < ft.params.length) {
          const pt = ft.params[i].type;
          v = this.conv(v, at, pt, a);
          at = unq(pt);
        } else {
          // стандартные преобразования аргументов (для «...»)
          const u = unq(at);
          if (u.kind === 'float' && u.size === 4) { at = T.double; v = Number(v); }
          else if (isInt(u)) { const p = promote(u); v = this.conv(v, u, p, a); at = p; }
        }
        args.push(v); types.push(at);
      }
      return yield* this.callFunction(faddr, args, types, e);
    }

    /* ------------------------------------------- снимок для визуализации */
    snapshot() {
      const frames = this.frames.map(f => ({
        id: f.id, fn: f.sym.name, line: f === this.frames[this.frames.length - 1] ? this.line : null,
        vars: this.objects.filter(o => o.frame === f.id && o.live).map(o => this.describeVar(o))
      }));
      const globals = this.objects.filter(o => (o.kind === 'global' || o.kind === 'static') && o.live && !o.hidden)
        .map(o => this.describeVar(o));
      const heap = [];
      for (const [a, b] of this.heap) {
        heap.push({ addr: a, size: b.size, id: b.id, freed: b.freed, line: b.line, bytes: this.bytesOf(a, Math.min(b.size, 64)) });
      }
      return { frames, globals, heap, line: this.line, sp: this.sp };
    }
    bytesOf(addr, n) {
      const out = [];
      for (let i = 0; i < n; i++) out.push({ v: this.u8[addr + i], s: this.sh[addr + i] });
      return out;
    }
    describeVar(o) {
      return {
        name: o.name, type: tn(o.type), addr: o.addr, size: o.size, kind: o.kind,
        value: this.formatValue(o.addr, o.type, 0), bytes: this.bytesOf(o.addr, Math.min(o.size, 32)),
        children: this.children(o.addr, o.type, o.name, 0),
        ptr: isPtr(o.type) && this.isInit(o.addr, 4) ? this.dv.getUint32(o.addr, true) : null,
      };
    }
    isInit(addr, n) { for (let i = 0; i < n; i++) if (this.sh[addr + i] !== 2 && this.sh[addr + i] !== 3) return false; return true; }
    children(addr, t, name, depth) {
      const u = unq(t);
      if (depth > 2) return null;
      if (u.kind === 'array') {
        const n = Math.min(u.len || 0, 64);
        const res = [];
        for (let i = 0; i < n; i++) {
          const a = addr + i * unq(u.of).size;
          res.push({ name: `${name}[${i}]`, label: `[${i}]`, addr: a, value: this.formatValue(a, u.of, 1), type: tn(u.of),
            ptr: isPtr(u.of) && this.isInit(a, 4) ? this.dv.getUint32(a, true) : null, children: this.children(a, u.of, `${name}[${i}]`, depth + 1) });
        }
        return res;
      }
      if (u.kind === 'struct' || u.kind === 'union') {
        return u.fields.filter(f => f.name).map(f => {
          const a = addr + f.offset;
          if (f.isBitfield) {
            return { name: `${name}.${f.name}`, label: '.' + f.name, addr: a, value: this.formatField(addr, f),
              type: `${tn(f.type)} : ${f.bitWidth}`, ptr: null, children: null };
          }
          return { name: `${name}.${f.name}`, label: '.' + f.name, addr: a, value: this.formatValue(a, f.type, 1), type: tn(f.type),
            ptr: isPtr(f.type) && this.isInit(a, 4) ? this.dv.getUint32(a, true) : null, children: this.children(a, f.type, `${name}.${f.name}`, depth + 1) };
        });
      }
      return null;
    }
    formatField(structAddr, f) {
      const a = structAddr + f.offset, U = this.unitType(f);
      if (!this.isInit(a, U.size)) return '?';
      return String(this.bitsOf(this.rawLoad(a, U), f));
    }
    formatValue(addr, t, depth) {
      const u = unq(t);
      if (u.kind === 'array') {
        if (isInt(u.of) && unq(u.of).size === 1) {
          const bytes = [];
          let terminated = false;
          for (let i = 0; i < u.len; i++) {
            if (this.sh[addr + i] !== 2 && this.sh[addr + i] !== 3) break;
            const b = this.u8[addr + i];
            if (b === 0) { terminated = true; break; }
            bytes.push(b);
          }
          const s = new TextDecoder().decode(Uint8Array.from(bytes));
          if (bytes.length || terminated) return JSON.stringify(s) + (terminated ? '' : ' (no \\0!)');
        }
        if (depth > 1) return '{…}';
        const n = Math.min(u.len || 0, 16);
        const parts = [];
        for (let i = 0; i < n; i++) parts.push(this.formatValue(addr + i * unq(u.of).size, u.of, depth + 1));
        return '{' + parts.join(', ') + ((u.len || 0) > n ? ', …' : '') + '}';
      }
      if (u.kind === 'struct' || u.kind === 'union') {
        if (depth > 1) return '{…}';
        return '{' + u.fields.filter(f => f.name).map(f => `.${f.name}=${f.isBitfield ? this.formatField(addr, f) : this.formatValue(addr + f.offset, f.type, depth + 1)}`).join(', ') + '}';
      }
      const size = u.kind === 'enum' && !u.under ? 4 : u.size;
      if (!this.isInit(addr, size)) return '?';
      const v = this.rawLoad(addr, u);
      if (u.kind === 'ptr') {
        if (v === 0) return 'NULL';
        return '0x' + hex(v);
      }
      if (u.kind === 'float') return fmtFloat(v);
      if (u === T.char || u === T.schar || u === T.uchar) {
        const c = v & 0xff;
        let ch = '';
        if (c >= 32 && c < 127) ch = c === 39 ? "'\\''" : `'${String.fromCharCode(c)}'`;
        else if (c === 10) ch = "'\\n'"; else if (c === 0) ch = "'\\0'"; else if (c === 9) ch = "'\\t'";
        return ch ? `${v} ${ch}` : String(v);
      }
      if (u === T.bool) return v ? '1 (true)' : '0 (false)';
      if (u.kind === 'enum') {
        const c = u.consts.find(x => x.value === v);
        return c ? `${c.name} (${v})` : String(v);
      }
      return String(v);
    }
  }

  function pathIn(t, off) {
    const u = unq(t);
    if (off === 0 && !(u.kind === 'array' || u.kind === 'struct')) return '';
    if (u.kind === 'array') {
      const es = unq(u.of).size || 1;
      const i = Math.floor(off / es);
      return `[${i}]` + pathIn(u.of, off - i * es);
    }
    if (u.kind === 'struct' || u.kind === 'union') {
      for (const f of u.fields) {
        if (off >= f.offset && off < f.offset + f.type.size) return '.' + f.name + pathIn(f.type, off - f.offset);
      }
      return `+${off}`;
    }
    return off ? `+${off}` : '';
  }

  function fmtFloat(v) {
    if (Number.isNaN(v)) return 'nan';
    if (!Number.isFinite(v)) return v > 0 ? 'inf' : '-inf';
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return v.toFixed(1);
    const s = String(Number(v.toPrecision(10)));
    return s;
  }

  function cmp(op, x, y) {
    switch (op) {
      case '<': return x < y; case '>': return x > y; case '<=': return x <= y; case '>=': return x >= y;
      case '==': return x == y; case '!=': return x != y;
    }
  }
  function hex(v) { return (v >>> 0).toString(16).toUpperCase().padStart(8, '0'); }
  C.hex = hex;
  function decayT(t) {
    const u = unq(t);
    if (u.kind === 'array') return ptr(u.of);
    if (u.kind === 'func') return ptr(t);
    return t;
  }
  C.decayT = decayT;
  C.Machine = Machine;
})(typeof window !== 'undefined' ? window : globalThis);
