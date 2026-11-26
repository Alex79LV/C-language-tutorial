/* Teaching C virtual machine (CVM) — part 2: parser.
 * Builds the program tree and computes expression types on the fly.
 * Diagnostics: "English message\nРусская подсказка".
 */
'use strict';
(function (root) {
  const C = root.CVM;
  const { CError, T, unq, qual, ptr, arr, func, isInt, isFloat, isArith, isPtr, isScalar,
    promote, usual, intOf, sameType } = C;
  const tn = C.typeName;

  const TYPE_KW_11 = new Set(['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned',
    '_Bool', 'struct', 'union', 'enum', 'const', 'volatile', 'restrict', 'static', 'extern', 'auto',
    'register', 'typedef', 'inline', '_Noreturn', '_Complex', '_Alignas', '__inline', '__restrict', '_Thread_local', '__attribute__',
    '__typeof__', '__typeof']);
  const KEYWORDS_11 = new Set([...TYPE_KW_11, 'break', 'case', 'continue', 'default', 'do', 'else', 'for', 'goto',
    'if', 'return', 'sizeof', 'switch', 'while', '_Alignof', '_Static_assert', '_Generic']);
  // Слова, которые стали ключевыми в C23. В режиме C11 это обычные имена (bool, alignas и другие дают заголовки).
  const TYPE_KW_23 = ['bool', 'constexpr', 'thread_local', 'alignas', 'typeof', 'typeof_unqual'];
  const OTHER_KW_23 = ['true', 'false', 'nullptr', 'static_assert', 'alignof'];

  const NOT_SUPPORTED = 'Учебная машина этого не поддерживает — запустите программу через gcc';

  class Scope {
    constructor(parent, kind) { this.parent = parent; this.kind = kind; this.ord = new Map(); this.tags = new Map(); }
    find(name) { for (let s = this; s; s = s.parent) if (s.ord.has(name)) return s.ord.get(name); return null; }
    findTag(name) { for (let s = this; s; s = s.parent) if (s.tags.has(name)) return s.tags.get(name); return null; }
  }

  function parse(tokens, opts) {
    opts = opts || {};
    const c23 = opts.std === 'c23';
    const TYPE_KW = c23 ? new Set([...TYPE_KW_11, ...TYPE_KW_23]) : TYPE_KW_11;
    const KEYWORDS = c23 ? new Set([...KEYWORDS_11, ...TYPE_KW_23, ...OTHER_KW_23]) : KEYWORDS_11;
    let pendingAttrs = null;       // атрибуты [[…]], стоящие перед объявлением (только C23)
    let p = 0;
    const warnings = [];
    const strings = [];
    const globals = [];
    const statics = [];
    const functions = new Map();
    let symId = 0;
    // Имя системного заголовка, из которого пришла лексема; для файлов самой программы — null.
    const file = (tok) => tok && tok.file && tok.file !== 'main.c' && !(opts.userFiles && opts.userFiles.has(tok.file)) ? tok.file : null;
    const global = new Scope(null, 'global');
    let scope = global;
    let curFunc = null;
    let loopDepth = 0;
    const switchStack = [];

    const EOF = { k: 'eof', v: '<end of file>', line: tokens.length ? tokens[tokens.length - 1].line : 1, col: 1 };
    const peek = (o) => tokens[p + (o || 0)] || EOF;
    const next = () => tokens[p++] || EOF;
    const is = (v, o) => { const t = peek(o); return (t.k === 'punct' || t.k === 'id') && t.v === v; };
    const accept = (v) => (is(v) ? next() : null);
    function err(msg, t) { t = t || peek(); throw new CError(msg, t.line, t.col); }
    function warn(msg, t) {
      t = t || peek();
      if (file(t)) return;
      warnings.push({ line: t.line, col: t.col, msg });
    }
    function expect(v, what) {
      if (is(v)) return next();
      const t = peek();
      const got = t.k === 'eof' ? 'end of input' : `'${t.v}'`;
      if (v === ';') {
        const prev = tokens[p - 1] || t;
        throw new CError(`expected ';' after '${prev.v}'\nПропущена точка с запятой «;»${what ? ' ' + what : ''}`, prev.line, prev.col + String(prev.v).length);
      }
      err(`expected '${v}' before ${got}\nОжидалось «${v}»${what ? ' ' + what : ''}`, t);
    }
    function newSym(o) { o.id = ++symId; return o; }

    function isTypeName(o) {
      const t = peek(o || 0);
      if (t.k !== 'id') return false;
      if (TYPE_KW.has(t.v)) return true;
      const s = scope.find(t.v);
      return !!(s && s.kind === 'typedef');
    }

    /* Атрибуты C23 вида [[имя, имя("текст")]]. Имена копятся в pendingAttrs, их заберёт следующий parseSpecs.
       На проверку влияют nodiscard и deprecated, остальные пропускаются. */
    function stdAttrs() {
      while (c23 && is('[') && is('[', 1)) {
        next(); next();
        pendingAttrs = pendingAttrs || new Set();
        while (!is(']')) {
          const t = next();
          if (t.k === 'eof') err("expected ']'\nНезакрытый атрибут [[…]]", t);
          if (t.k === 'id') pendingAttrs.add(t.v);
          if (t.v === '(') skipBalanced();
        }
        next(); expect(']');
      }
    }

    /* ----------------------------------------------------- specifiers */
    function parseSpecs(allowStorage) {
      stdAttrs();
      const stdA = pendingAttrs;
      pendingAttrs = null;
      const start = peek();
      let storage = null, inline = false, align = 0, constexpr = false;
      const q = { const: false, volatile: false };
      const cnt = {};
      let base = null;
      let any = false;
      for (;;) {
        const t = peek();
        if (t.k !== 'id') break;
        const v = t.v;
        if (['typedef', 'extern', 'static', 'auto', 'register', '_Thread_local'].includes(v) || c23 && v === 'thread_local') {
          if (!allowStorage) err(`storage class '${v}' is not allowed here\n«${v}» здесь не допускается`, t);
          if (storage && !/thread_local$/i.test(v)) err('multiple storage classes in declaration specifiers\nДва класса памяти в одном объявлении', t);
          if (!/thread_local$/i.test(v)) storage = v;
          next(); any = true; continue;
        }
        if (v === 'const') { q.const = true; next(); any = true; continue; }
        if (v === 'volatile') { q.volatile = true; next(); any = true; continue; }
        if (v === 'restrict' || v === '__restrict' || v === '_Noreturn') { next(); any = true; continue; }
        if (v === '__attribute__') { parseAttributes(); any = true; continue; }
        if (v === 'inline' || v === '__inline') { inline = true; next(); any = true; continue; }
        if (v === '_Alignas' || c23 && v === 'alignas') {
          next(); expect('(');
          const at = peek();
          const a = isTypeName() ? unq(parseTypeName()).align : Number(constValue(parseCond(), 'alignment'));
          expect(')');
          if (a < 0 || a & (a - 1)) err(`requested alignment is not a positive power of 2\nВыравнивание должно быть степенью двойки`, at);
          align = Math.max(align, a);
          any = true; continue;
        }
        if (c23 && v === 'constexpr') { constexpr = true; q.const = true; next(); any = true; continue; }
        if (v === '__typeof__' || v === '__typeof' || c23 && (v === 'typeof' || v === 'typeof_unqual')) {
          if (base || Object.keys(cnt).length) err('two or more data types in declaration specifiers\nДва типа в одном объявлении', t);
          next(); expect('(');
          base = isTypeName() ? parseTypeName() : parseExpr().type;
          if (v === 'typeof_unqual') base = unq(base);
          expect(')');
          any = true; continue;
        }
        if (['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', '_Bool', '_Complex'].includes(v)) {
          if (base) err(`two or more data types in declaration specifiers\nЛишнее «${v}» после имени типа`, t);
          cnt[v] = (cnt[v] || 0) + 1;
          next(); any = true; continue;
        }
        if (c23 && v === 'bool') { cnt._Bool = (cnt._Bool || 0) + 1; next(); any = true; continue; }
        if (v === 'struct' || v === 'union' || v === 'enum') {
          if (base || Object.keys(cnt).length) err('two or more data types in declaration specifiers\nДва типа в одном объявлении', t);
          base = v === 'enum' ? parseEnum() : parseStruct();
          any = true; continue;
        }
        if (!base && !Object.keys(cnt).length) {
          const s = scope.find(v);
          if (s && s.kind === 'typedef') { base = s.type; next(); any = true; continue; }
        }
        break;
      }
      if (!any) return null;
      if (!base) {
        if (cnt._Complex) err('_Complex is not supported in the browser\n' + NOT_SUPPORTED, start);
        if (!Object.keys(cnt).length && c23 && storage === 'auto') {
          return { storage: null, inline, base: qual(T.int, q), tok: start, infer: true, align, constexpr, attrs: stdA };   // тип даст инициализатор
        }
        if (!Object.keys(cnt).length) {
          warn("type defaults to 'int' in declaration\nТип не указан, подразумевается int. Так писали до C99, сейчас тип обязателен", start);
          base = T.int;
        } else {
          const has = (x) => cnt[x] || 0;
          const sign = has('unsigned') ? 'u' : has('signed') ? 's' : '';
          if (has('signed') && has('unsigned')) err("both 'signed' and 'unsigned' in declaration specifiers\nНельзя одновременно signed и unsigned", start);
          if (has('void')) base = T.void;
          else if (has('_Bool')) base = T.bool;
          else if (has('char')) base = sign === 'u' ? T.uchar : sign === 's' ? T.schar : T.char;
          else if (has('float')) base = T.float;
          else if (has('double')) base = has('long') ? T.ldouble : T.double;
          else if (has('short')) base = sign === 'u' ? T.ushort : T.short;
          else if (has('long') >= 2) base = sign === 'u' ? T.ullong : T.llong;
          else if (has('long')) base = sign === 'u' ? T.ulong : T.long;
          else base = sign === 'u' ? T.uint : T.int;
          if (has('long') > 2) err("'long long long' is too long\nСлишком много long", start);
        }
      }
      return { storage, inline, base: qual(base, q), tok: start, align, constexpr, attrs: stdA };
    }

    function skipBalanced() {
      let d = 1;
      while (d > 0) {
        const t = next();
        if (t.k === 'eof') err("expected ')'\nНезакрытая скобка");
        if (t.v === '(') d++; else if (t.v === ')') d--;
      }
    }

    /* Пропускает расширения gcc вида __attribute__((имя, …)) и возвращает множество их имён без «__».
       Из всех атрибутов на выполнение влияет только packed; атрибуты, меняющие размещение данных,
       которые машина не умеет, дают предупреждение — иначе результат молча отличался бы от gcc. */
    function parseAttributes() {
      const names = new Set();
      while (is('__attribute__')) {
        next();
        expect('('); expect('(');
        while (!is(')')) {
          const t = next();
          if (t.k === 'eof') err("expected ')'\nНезакрытая скобка в __attribute__", t);
          if (t.k === 'id') {
            const name = t.v.replace(/^__(.*)__$/, '$1');
            names.add(name);
            if (['aligned', 'ms_struct', 'mode', 'vector_size', 'section'].includes(name)) {
              warn(`attribute '${name}' is ignored in the browser\nАтрибут «${name}» учебная машина не учитывает: размещение данных может отличаться от gcc`, t);
            }
          }
          if (t.v === '(') skipBalanced();
        }
        expect(')'); expect(')');
      }
      return names;
    }

    function parseStruct() {
      const kw = next();
      const kind = kw.v;
      const attrs = parseAttributes();
      let tag = null;
      if (peek().k === 'id' && !KEYWORDS.has(peek().v)) tag = next().v;
      let type = null;
      if (tag) {
        const existing = is('{') ? scope.tags.get(tag) : scope.findTag(tag);
        if (existing) {
          if (existing.kind !== kind) err(`'${tag}' defined as wrong kind of tag\n«${tag}» уже объявлен как ${existing.kind}`, kw);
          type = existing;
        }
      }
      if (!type) {
        type = { kind, tag, fields: null, size: 0, align: 1, complete: false };
        if (tag) scope.tags.set(tag, type);
      }
      if (!accept('{')) {
        if (!tag) err(`expected identifier or '{' after '${kind}'\nПосле ${kind} нужно имя или {`, kw);
        return type;
      }
      if (type.complete) err(`redefinition of '${kind} ${tag}'\n${kind} ${tag} уже определена`, kw);
      const fields = [];
      while (!accept('}')) {
        if (is(';')) { next(); continue; }
        const sp = parseSpecs(false);
        if (!sp) err('expected specifier-qualifier-list\nОжидалось объявление поля структуры');
        if (is(';')) {
          const u = unq(sp.base);
          if ((u.kind === 'struct' || u.kind === 'union') && !u.tag) fields.push({ name: null, type: sp.base, anon: true });
          next(); continue;
        }
        for (;;) {
          const d = is(':') ? { name: null, type: sp.base, tok: peek() } : parseDeclarator(sp.base, false);
          if (accept(':')) {
            // bit-field: name : width
            const wt = peek();
            const w = Number(constValue(parseCond(), 'bit-field width'));
            const bt = unq(d.type);
            if (bt.kind !== 'int') err(`bit-field '${d.name || '<unnamed>'}' has invalid type\nБитовое поле может быть только целого типа: unsigned int, int, _Bool и т. п.`, d.tok);
            if (bt.size > 4) err('bit-fields wider than int are not supported in the browser\n' + NOT_SUPPORTED, d.tok);
            if (w < 0) err(`negative width in bit-field '${d.name}'\nШирина битового поля не может быть отрицательной`, wt);
            if (w > bt.size * 8) err(`width of '${d.name}' exceeds its type\nВ ${tn(bt)} всего ${bt.size * 8} бит`, wt);
            if (w === 0 && d.name) err(`zero width for bit-field '${d.name}'\nНулевая ширина допустима только у безымянного поля`, wt);
            if (d.name && fields.some(f => f.name === d.name)) err(`duplicate member '${d.name}'\nПоле с таким именем уже есть`, d.tok);
            fields.push({ name: d.name, type: d.type, tok: d.tok, isBitfield: true, bitWidth: w });
            if (!accept(',')) break;
            continue;
          }
          if (C.variablyModified(d.type)) err(`field '${d.name}' has a variable length array type\nДлина массива в структуре должна быть константой`, d.tok);
          if (unq(d.type).kind === 'func') err(`field '${d.name}' declared as a function\nПоле структуры не может быть функцией`, d.tok);
          if (unq(d.type).kind === 'array' && unq(d.type).len == null) d.flexible = true;
          else if (!isComplete(d.type)) err(`field '${d.name}' has incomplete type\nПоле имеет неполный тип ${tn(d.type)}`, d.tok);
          if (fields.some(f => f.name === d.name)) err(`duplicate member '${d.name}'\nПоле с таким именем уже есть`, d.tok);
          fields.push({ name: d.name, type: d.type, tok: d.tok, align: sp.align });
          if (!accept(',')) break;
        }
        expect(';', 'после поля структуры');
      }
      for (const a of parseAttributes()) attrs.add(a);
      // Предел выравнивания: packed (всегда 1) или действующая #pragma pack(n).
      const limit = attrs.has('packed') ? 1 : kw.pack || 0;
      if (fields.some(f => f.isBitfield)) {
        if (attrs.has('gcc_struct') || limit && fields.some(f => f.type.align > limit)) err('bit-fields in a packed structure are not supported in the browser\n' + NOT_SUPPORTED, kw);
      }
      layout(type, fields, limit);
      return type;
    }

    /* Bit-fields follow the Microsoft layout that MinGW gcc uses by default (-mms-bitfields):
       a bit-field shares the current storage unit only if the unit has the same size and
       enough free bits; otherwise a new unit of its type's size starts at its alignment. */
    /* maxAlign — предел выравнивания полей (packed, #pragma pack); 0 — обычные правила. */
    function layout(type, fields, maxAlign) {
      let off = 0, align = 1, size = 0, unit = null;
      for (const f of fields) {
        const a = Math.max(Math.min(f.type.align || 1, maxAlign || Infinity), f.align || 0);   // f.align — _Alignas у поля
        if (f.isBitfield) {
          const S = unq(f.type).size;
          if (type.kind === 'union') {
            f.offset = 0; f.bitOffset = 0;
            size = Math.max(size, S); align = Math.max(align, a);
            continue;
          }
          if (f.bitWidth === 0) { unit = null; continue; }
          if (!unit || unit.size !== S || unit.used + f.bitWidth > S * 8) {
            off = Math.ceil(off / a) * a;
            unit = { offset: off, size: S, used: 0 };
            off += S;
          }
          f.offset = unit.offset;
          f.bitOffset = unit.used;
          unit.used += f.bitWidth;
          align = Math.max(align, a);
          continue;
        }
        unit = null;
        align = Math.max(align, a);
        if (type.kind === 'struct') {
          off = Math.ceil(off / a) * a;
          f.offset = off;
          off += f.type.size;
        } else {
          f.offset = 0;
          size = Math.max(size, f.type.size);
        }
      }
      if (type.kind === 'struct') size = off;
      type.fields = fields;
      type.align = align;
      type.size = Math.ceil(size / align) * align;
      type.complete = true;
    }

    function findField(st, name) {
      st = unq(st);
      for (const f of st.fields || []) {
        if (f.name === name) return { field: f, offset: f.offset };
        if (f.anon) {
          const r = findField(f.type, name);
          if (r) return { field: r.field, offset: f.offset + r.offset };
        }
      }
      return null;
    }

    function parseEnum() {
      next();
      let tag = null;
      if (peek().k === 'id' && !KEYWORDS.has(peek().v)) tag = next().v;
      let type = tag ? scope.findTag(tag) : null;
      if (!type) {
        type = { kind: 'enum', tag, size: T.int.size, align: T.int.align, signed: true, rank: 3, complete: false, consts: [] };
        if (tag) scope.tags.set(tag, type);
      }
      if (c23 && is(':') && isTypeName(1)) {       // enum e : unsigned char { … }
        next();
        const u = unq(parseSpecs(false).base);
        if (u.kind !== 'int') err('expected integral type after ":"\nОсновой перечисления может быть только целый тип');
        type.under = u; type.size = u.size; type.align = u.align; type.signed = u.signed; type.rank = u.rank;
      }
      if (!accept('{')) return type;
      let val = 0;
      while (!accept('}')) {
        const nt = next();
        if (nt.k !== 'id') err('expected identifier\nОжидалось имя константы перечисления', nt);
        if (accept('=')) val = constValue(parseCond(), 'enumerator value');
        const s = newSym({ name: nt.v, kind: 'enumconst', type: type.under || T.int, value: Number(val), tok: nt });
        declare(s, nt);
        type.consts.push(s);
        val = Number(val) + 1;
        if (!accept(',')) { expect('}'); break; }
      }
      type.complete = true;
      return type;
    }

    function isComplete(t) {
      const u = unq(t);
      if (u.kind === 'void') return false;
      if (u.kind === 'array') return (u.len != null || !!u.vla) && isComplete(u.of);
      if (u.kind === 'struct' || u.kind === 'union') return u.complete;
      return true;
    }

    /* -------------------------------------------------------- declarators */
    function parseDeclarator(base, abstract) {
      const d = declaratorFn(abstract);
      return { name: d.name, tok: d.tok, type: d.wrap(base), params: d.params };
    }

    function declaratorFn(abstract) {
      const stars = [];
      while (is('*')) {
        next();
        const q = { const: false, volatile: false };
        while (peek().k === 'id' && ['const', 'volatile', 'restrict', '__restrict'].includes(peek().v)) {
          const v = next().v;
          if (v === 'const') q.const = true;
          if (v === 'volatile') q.volatile = true;
        }
        stars.push(q);
      }
      let inner = null, name = null, tok = peek();
      if (is('(') && !isTypeName(1) && !is(')', 1) &&
        (is('*', 1) || is('(', 1) || is('[', 1) || (peek(1).k === 'id' && !isTypeName(1)))) {
        next();
        inner = declaratorFn(abstract);
        expect(')');
        name = inner.name; tok = inner.tok;
      } else if (peek().k === 'id' && !KEYWORDS.has(peek().v)) {
        tok = next(); name = tok.v;
      } else if (!abstract) {
        const t = peek();
        if (t.k === 'id' && KEYWORDS.has(t.v)) err(`expected identifier before '${t.v}'\n«${t.v}» — ключевое слово, его нельзя использовать как имя`, t);
        err(`expected identifier${t.k === 'eof' ? '' : ` before '${t.v}'`}\nОжидалось имя переменной или функции`, t);
      }
      const suffixes = [];
      let params = null;
      for (;;) {
        if (is('[')) {
          const bt = next();
          while (peek().k === 'id' && ['static', 'const', 'volatile', 'restrict'].includes(peek().v)) next();
          let len = null;
          if (!is(']')) {
            if (is('*') && is(']', 1)) {
              // int a[*] в прототипе: длина переменная и не уточняется.
              next(); next();
              suffixes.push({ k: 'arr', len: null, vla: mk('num', bt, { v: 1, type: T.int }), tok: bt });
              continue;
            }
            const e = parseAssign();
            if (!isInt(e.type)) err('size of array has non-integer type\nРазмер массива должен быть целым числом', bt);
            let v;
            try { v = constValue(e); } catch (ex) {
              // Не константа — массив переменной длины; где он недопустим, проверяет parseDeclaration.
              expect(']');
              suffixes.push({ k: 'arr', len: null, vla: e, tok: bt });
              continue;
            }
            len = Number(v);
            if (len < 0) err('size of array is negative\nРазмер массива не может быть отрицательным', bt);
            if (len === 0) warn('zero-size array\nМассив нулевой длины', bt);
          }
          expect(']');
          suffixes.push({ k: 'arr', len, tok: bt });
          continue;
        }
        if (is('(')) {
          const ft = next();
          const pl = parseParams();
          if (!params) params = pl.params;
          suffixes.push({ k: 'func', pl, tok: ft });
          continue;
        }
        break;
      }
      const wrap = (t) => {
        for (const q of stars) t = qual(ptr(t), q);
        for (let i = suffixes.length - 1; i >= 0; i--) {
          const s = suffixes[i];
          if (s.k === 'arr') {
            if (unq(t).kind === 'func') err('declaration of array of functions\nНельзя объявить массив функций', s.tok);
            if (s.len == null && !s.vla && i !== 0) err('array type has incomplete element type\nУ вложенного массива должен быть указан размер', s.tok);
            t = arr(t, s.len);
            if (s.vla) t.vla = s.vla;
          } else {
            const u = unq(t);
            if (u.kind === 'array') err('function returning an array\nФункция не может возвращать массив', s.tok);
            if (u.kind === 'func') err('function returning a function\nФункция не может возвращать функцию', s.tok);
            t = func(t, s.pl.params, s.pl.variadic, s.pl.proto);
          }
        }
        return inner ? inner.wrap(t) : t;
      };
      parseAttributes();           // int x __attribute__((unused)), void f(void) __attribute__((noreturn))
      return { name, tok, wrap, params: inner ? inner.params : params };
    }

    function parseParams() {
      const params = [];
      let variadic = false;
      if (accept(')')) return { params, variadic, proto: c23 };      // в C23 f() означает f(void)
      if (is('void') && is(')', 1)) { next(); next(); return { params, variadic, proto: true }; }
      const saved = scope;
      scope = new Scope(scope, 'proto');
      try {
        for (;;) {
          if (is('...')) { next(); variadic = true; break; }
          const sp = parseSpecs(true);
          if (!sp) {
            const t = peek();
            err(`expected declaration specifiers before '${t.v}'\nУ параметра должен быть тип${t.k === 'id' ? `, например: int ${t.v}` : ''}`, t);
          }
          const d = parseDeclarator(sp.base, true);
          let t = d.type;
          const u = unq(t);
          if (u.kind === 'array') t = ptr(u.of);
          else if (u.kind === 'func') t = ptr(t);
          if (unq(t).kind === 'void') err("parameter has incomplete type 'void'\nПараметр не может иметь тип void", d.tok);
          // Имя параметра видно в следующих параметрах: void f(int n, int a[n]). Тот же символ станет
          // переменной функции, поэтому длины таких массивов вычисляются по её настоящим параметрам.
          const ps = d.name ? newSym({ name: d.name, kind: 'var', type: t, storage: 'param', tok: d.tok, wasArray: u.kind === 'array' }) : null;
          if (ps && !scope.ord.has(d.name)) scope.ord.set(d.name, ps);
          params.push({ name: d.name, type: t, tok: d.tok, wasArray: u.kind === 'array', sym: ps });
          if (!accept(',')) break;
        }
      } finally { scope = saved; }
      expect(')', 'в конце списка параметров');
      return { params, variadic, proto: true };
    }

    function parseTypeName() {
      const sp = parseSpecs(false);
      if (!sp) err('expected type name\nОжидалось имя типа');
      return parseDeclarator(sp.base, true).type;
    }

    function declare(sym, tok) {
      const prev = scope.ord.get(sym.name);
      if (prev) {
        if (prev.kind === 'typedef' && sym.kind === 'typedef' && sameType(prev.type, sym.type)) return prev;
        if ((prev.kind === 'func' || (prev.kind === 'var' && (prev.storage === 'extern' || sym.storage === 'extern' || scope === global))) &&
          prev.kind === sym.kind) {
          if (!sameType(prev.type, sym.type)) {
            err(`conflicting types for '${sym.name}'\nПротиворечивые объявления: ${tn(prev.type)} и ${tn(sym.type)}`, tok);
          }
          if (unq(prev.type).kind === 'array' && unq(prev.type).len == null && unq(sym.type).len != null) prev.type = sym.type;
          if (prev.kind === 'func' && !unq(prev.type).proto && unq(sym.type).proto) prev.type = sym.type;
          if (sym.storage !== 'extern' && prev.storage === 'extern') prev.storage = sym.storage;
          return prev;
        }
        err(`redefinition of '${sym.name}'\nПовторное объявление` + (prev.tok && prev.tok.line ? ` (уже объявлено в строке ${prev.tok.line})` : ''), tok);
      }
      scope.ord.set(sym.name, sym);
      return sym;
    }

    /* ------------------------------------------------------ declarations */
    function parseDeclaration(isGlobal) {
      const sp = parseSpecs(true);
      const res = [];
      if (accept(';')) return res;
      for (;;) {
        const d = parseDeclarator(sp.base, false);
        let type = d.type, inferInit = null;
        if (sp.infer) {                        // auto x = выражение; (C23)
          if (!accept('=')) err(`declaration of '${d.name}' with 'auto' needs an initializer\nТип auto берётся из начального значения: нужен знак =`, d.tok);
          inferInit = parseAssign();
          type = qual(unq(decay(inferInit.type)), { const: !!sp.base.const, volatile: false });
        }
        const u = unq(type);
        // Массивы переменной длины живут в стеке: ни файловыми, ни статическими они быть не могут.
        if (C.variablyModified(type) && u.kind !== 'func') {
          if (isGlobal) err(`variably modified '${d.name}' at file scope\nДлина глобального массива должна быть константой: используйте #define N …`, d.tok);
          if (sp.storage === 'typedef') err('typedef of a variable length array is not supported in the browser\n' + NOT_SUPPORTED, d.tok);
          if (sp.storage === 'static' || sp.storage === 'extern') err(`storage size of '${d.name}' isn't constant\nДлина статического массива должна быть константой`, d.tok);
          if (is('=') && C.hasVla(type)) err('variable-sized object may not be initialized\nМассив переменной длины нельзя инициализировать списком: заполните его в цикле', d.tok);
        }
        if (sp.storage === 'typedef') {
          declare(newSym({ name: d.name, kind: 'typedef', type, tok: d.tok }), d.tok);
        } else if (u.kind === 'func') {
          if (!isGlobal && sp.storage === 'static') err(`invalid storage class for function '${d.name}'\nФункцию внутри другой функции нельзя объявить static`, d.tok);
          const s = declare(newSym({ name: d.name, kind: 'func', type, storage: sp.storage || 'extern', tok: d.tok, builtin: !!file(d.tok) }), d.tok);
          if (sp.attrs && sp.attrs.has('nodiscard')) s.nodiscard = true;
          if (sp.attrs && sp.attrs.has('deprecated')) s.deprecated = true;
          if (is('{')) {
            if (!isGlobal) err('function definition is not allowed here\nНельзя определять функцию внутри другой функции', d.tok);
            if (s.body) err(`redefinition of '${d.name}'\nФункция уже определена`, d.tok);
            parseFunctionBody(s, d);
            return null;
          }
        } else {
          const storage = sp.storage;
          if (u.kind === 'void') err(`variable '${d.name}' declared void\nПеременная не может иметь тип void`, d.tok);
          const sym = newSym({ name: d.name, kind: 'var', type, tok: d.tok, storage: null, isGlobal });
          if (isGlobal) sym.storage = storage === 'static' ? 'static' : storage === 'extern' ? 'extern' : 'global';
          else sym.storage = storage === 'static' ? 'static' : storage === 'extern' ? 'extern' : 'local';
          if (storage === 'register') sym.register = true;
          if (sp.align) sym.align = sp.align;
          const s = declare(sym, d.tok);
          let init = null;
          if (inferInit || accept('=')) {
            init = inferInit || parseInitializer();
            if (unq(s.type).kind === 'array' && unq(s.type).len == null) {
              s.type = arr(unq(s.type).of, initArrayLen(init, s.type));
              sym.type = s.type;
            }
            checkInit(s.type, init);
            if (sp.constexpr && init.k !== 'initlist' && isArith(s.type)) {
              const v = constValue(init, `initializer of constexpr variable '${d.name}'`);
              const I = intOf(s.type);
              if (I.kind === 'int' && typeof v === 'bigint' && C.wrapInt(v, I) !== v) err(`constexpr initializer is not representable in type '${tn(s.type)}'\nЗначение ${v} не помещается в ${tn(s.type)}`, d.tok);
              s.constVal = I.kind === 'int' ? BigInt(typeof v === 'bigint' ? v : Math.trunc(v)) : Number(v);
            }
          } else if (sp.constexpr) err(`constexpr variable '${d.name}' needs an initializer\nКонстанте constexpr нужно начальное значение`, d.tok);
          if (s.storage !== 'extern' && !isComplete(s.type)) {
            if (unq(s.type).kind === 'array') err(`array size missing in '${d.name}'\nНе указан размер массива`, d.tok);
            err(`storage size of '${d.name}' isn't known\nПеременная имеет неполный тип ${tn(s.type)}`, d.tok);
          }
          if (s.storage === 'static' && !isGlobal) statics.push({ sym: s, init });
          res.push({ sym: s, init, tok: d.tok });
        }
        if (!accept(',')) break;
      }
      expect(';', 'после объявления');
      return res;
    }

    function initArrayLen(init, type) {
      const el = unq(unq(type).of);
      const strLen = (e) => e.lit.bytes.length / (e.lit.unit || 1) + 1;
      if (init.k === 'str' && C.strFits(type, init)) return strLen(init);
      if (init.k === 'initlist' && init.items.length === 1 && init.items[0].init.k === 'str' && !init.items[0].desig.length &&
        C.strFits(type, init.items[0].init)) return strLen(init.items[0].init);
      if (init.k !== 'initlist') err('invalid initializer\nМассив инициализируется списком в фигурных скобках { … }', init.tok);
      const sub = unq(type).of;
      const per = isAggregateT(sub) ? scalarCount(sub) : 1;
      let idx = 0, max = 0, pending = 0;
      for (const it of init.items) {
        if (it.desig.length && it.desig[0].k === 'idx') { idx = it.desig[0].to == null ? it.desig[0].v : it.desig[0].to; pending = 0; }
        const wholeString = it.init.k === 'str' && unq(sub).kind === 'array' && pending === 0;
        if (it.init.k === 'initlist' || per === 1 || it.desig.length || wholeString) { idx++; pending = 0; }
        else { pending++; if (pending === per) { idx++; pending = 0; } }
        max = Math.max(max, idx + (pending ? 1 : 0));
      }
      return max;
    }
    function isAggregateT(t) { return ['array', 'struct', 'union'].includes(unq(t).kind); }
    function scalarCount(t) {
      const u = unq(t);
      if (u.kind === 'array') return (u.len || 0) * scalarCount(u.of);
      if (u.kind === 'struct') return u.fields.reduce((a, f) => a + scalarCount(f.type), 0);
      if (u.kind === 'union') return u.fields.length ? scalarCount(u.fields[0].type) : 0;
      return 1;
    }

    function parseInitializer() {
      if (is('{')) {
        const t = next();
        const items = [];
        while (!is('}')) {
          const desig = [];
          while (is('.') || is('[')) {
            if (accept('.')) {
              const nt = next();
              if (nt.k !== 'id') err("expected identifier after '.'\nПосле . нужно имя поля", nt);
              desig.push({ k: 'field', name: nt.v, tok: nt });
            } else {
              const bt = next();
              const d = { k: 'idx', v: Number(constValue(parseCond(), 'array index in initializer')), tok: bt };
              if (accept('...')) d.to = Number(constValue(parseCond(), 'array index in initializer'));   // расширение gcc
              if (d.to < d.v) err('empty index range in initializer\nВ диапазоне [a ... b] первый номер больше последнего', bt);
              desig.push(d);
              expect(']');
            }
          }
          if (desig.length) expect('=');
          items.push({ desig, init: parseInitializer() });
          if (!accept(',')) break;
        }
        expect('}', 'в конце списка инициализации');
        return { k: 'initlist', items, tok: t };
      }
      return parseAssign();
    }

    function checkInit(type, init) {
      const u = unq(type);
      if (init.k === 'initlist') {
        if (isScalar(type) && init.items.length > 1) warn('excess elements in scalar initializer\nЛишние элементы в инициализаторе переменной', init.tok);
        return;
      }
      if (u.kind === 'array') {
        if (init.k === 'str' && C.strFits(u, init)) {
          if (u.len != null && init.lit.bytes.length > u.size) {
            warn(`initializer-string for array of chars is too long\nСтрока (${init.lit.bytes.length} байт) длиннее массива (${u.len} байт): лишние символы отброшены`, init.tok);
          } else if (u.len != null && init.lit.bytes.length === u.size) {
            warn("no room for the terminating '\\0'\nСтрока заполняет массив полностью — для завершающего '\\0' места не осталось", init.tok);
          }
          return;
        }
        err('invalid initializer\nМассив нельзя инициализировать выражением — используйте список { … }', init.tok);
      }
      if (u.kind === 'struct' || u.kind === 'union') {
        if (!sameType(u, init.type)) err(`invalid initializer\nНельзя инициализировать ${tn(type)} значением типа ${tn(init.type)}`, init.tok);
        return;
      }
      checkAssignable(type, init, init.tok, 'initialization');
    }

    function parseFunctionBody(sym, d) {
      const fscope = new Scope(scope, 'func');
      const prevScope = scope;
      scope = fscope;
      const params = [];
      (d.params || []).forEach((pp, i) => {
        if (!pp.name && c23) {           // C23: параметр без имени не используется
          params.push(newSym({ name: '(unnamed)', kind: 'var', type: pp.type, storage: 'param', tok: pp.tok || d.tok }));
          return;
        }
        if (!pp.name) err(`parameter name omitted\nУ параметра ${i + 1} функции «${sym.name}» нет имени`, pp.tok || d.tok);
        const ps = pp.sym || newSym({ name: pp.name, kind: 'var', type: pp.type, storage: 'param', tok: pp.tok, wasArray: pp.wasArray });
        declare(ps, pp.tok);
        params.push(ps);
      });
      const prevFunc = curFunc;
      curFunc = { sym, type: unq(sym.type), labels: new Map(), gotos: [] };
      sym.params = params;
      sym.body = parseBlock(true);
      sym.endLine = tokens[p - 1].line;
      for (const g of curFunc.gotos) {
        if (!curFunc.labels.has(g.name)) err(`label '${g.name}' used but not defined\nМетка, на которую ведёт goto, не найдена в этой функции`, g.tok);
      }
      curFunc = prevFunc;
      scope = prevScope;
      functions.set(sym.name, sym);
      globals.push({ k: 'func', sym });
    }

    /* --------------------------------------------------------- statements */
    function parseBlock(isFuncBody) {
      const t = expect('{');
      const saved = scope;
      if (!isFuncBody) scope = new Scope(scope, 'block');
      const items = [];
      while (!is('}')) {
        if (peek().k === 'eof') err("expected '}' at end of input\nНе хватает закрывающей фигурной скобки «}»", t);
        items.push(parseStmtOrDecl());
      }
      const end = next();
      scope = saved;
      return { k: 'block', items, line: t.line, endLine: end.line };
    }

    function parseStmtOrDecl() {
      stdAttrs();
      if (isTypeName() && !(peek(1).v === ':' && peek(1).k === 'punct')) {
        const t = peek();
        const decls = parseDeclaration(false);
        return { k: 'decl', decls: decls || [], line: t.line };
      }
      if (is('_Static_assert') || c23 && is('static_assert')) { parseStaticAssert(); return { k: 'empty', line: peek(-1).line }; }
      return parseStmt();
    }

    function parseStaticAssert() {
      const t = next();
      expect('(');
      const e = parseCond();
      let msg = '';
      if (accept(',')) msg = next().v;
      expect(')'); expect(';');
      if (!constValue(e)) err('static assertion failed: ' + msg + '\nПроверка _Static_assert не выполнена', t);
    }

    /* Инструкция после метки: в C23 ею может быть и объявление. */
    const labeled = () => c23 ? parseStmtOrDecl() : parseStmt();

    function parseStmt() {
      stdAttrs();
      pendingAttrs = null;                 // [[fallthrough]] и подобные на выполнение не влияют
      const t = peek();
      const line = t.line;
      if (t.k === 'id' && !isTypeName()) {
        switch (t.v) {
          case 'if': {
            next(); expect('(', 'после if');
            const c = parseExpr(); expect(')', 'после условия if');
            checkCond(c);
            if (is(';')) warn("suggest braces around empty body in an 'if' statement\nТочка с запятой сразу после if (…): тело условия пустое. Скорее всего, это ошибка", peek());
            const th = parseStmt();
            let el = null;
            if (accept('else')) el = parseStmt();
            if (!el && th.k === 'if' && th.f) {
              warn("suggest explicit braces to avoid ambiguous 'else'\nЭтот else относится к внутреннему if, а не к внешнему, что бы ни показывали отступы. Поставьте фигурные скобки", t);
            }
            return { k: 'if', c, t: th, f: el, line };
          }
          case 'while': {
            next(); expect('(', 'после while');
            const c = parseExpr(); expect(')', 'после условия while');
            checkCond(c);
            if (is(';')) warn("suggest braces around empty body in a 'while' statement\nТочка с запятой сразу после while (…): тело цикла пустое", peek());
            loopDepth++;
            const body = parseStmt();
            loopDepth--;
            return { k: 'while', c, body, line };
          }
          case 'do': {
            next();
            loopDepth++;
            const body = parseStmt();
            loopDepth--;
            const wt = expect('while', 'после тела цикла do');
            expect('(');
            const c = parseExpr(); expect(')');
            checkCond(c);
            expect(';', 'после do … while (…)');
            return { k: 'do', body, c, line, cline: wt.line };
          }
          case 'for': {
            next(); expect('(', 'после for');
            const saved = scope;
            scope = new Scope(scope, 'block');
            let init = null;
            if (isTypeName()) init = { k: 'decl', decls: parseDeclaration(false) || [], line };
            else if (!accept(';')) { init = { k: 'expr', e: parseExpr(), line }; expect(';', 'в заголовке for'); }
            let c = null, step = null;
            if (!is(';')) { c = parseExpr(); checkCond(c); }
            expect(';', 'в заголовке for');
            if (!is(')')) step = parseExpr();
            expect(')', 'в конце заголовка for');
            if (is(';')) warn("suggest braces around empty body in a 'for' statement\nТочка с запятой сразу после for (…): тело цикла пустое", peek());
            loopDepth++;
            const body = parseStmt();
            loopDepth--;
            scope = saved;
            return { k: 'for', init, c, step, body, line };
          }
          case 'switch': {
            next(); expect('(');
            const e = parseExpr(); expect(')');
            if (!isInt(e.type)) err('switch quantity not an integer\nВыражение в switch должно быть целым (int, char, enum…)', t);
            const sw = { cases: new Map(), def: false };
            switchStack.push(sw);
            const body = parseStmt();
            switchStack.pop();
            return { k: 'switch', e, body, line, ct: promote(e.type) };
          }
          case 'case': {
            next();
            if (!switchStack.length) err("case label not within a switch statement\ncase вне switch", t);
            const v = constValue(parseCond(), 'case label');
            expect(':', 'после case');
            const sw = switchStack[switchStack.length - 1];
            const key = String(v);
            if (sw.cases.has(key)) err(`duplicate case value ${key}\nПовторяющаяся метка case`, t);
            sw.cases.set(key, true);
            return { k: 'case', v, line, stmt: is('}') ? { k: 'empty', line } : labeled() };
          }
          case 'default': {
            next(); expect(':');
            if (!switchStack.length) err("'default' label not within a switch statement\ndefault вне switch", t);
            const sw = switchStack[switchStack.length - 1];
            if (sw.def) err("multiple default labels in one switch\nДва default в одном switch", t);
            sw.def = true;
            return { k: 'default', line, stmt: is('}') ? { k: 'empty', line } : labeled() };
          }
          case 'break':
            next();
            if (!loopDepth && !switchStack.length) err('break statement not within loop or switch\nbreak вне цикла или switch', t);
            expect(';');
            return { k: 'break', line };
          case 'continue':
            next();
            if (!loopDepth) err('continue statement not within a loop\ncontinue вне цикла', t);
            expect(';');
            return { k: 'continue', line };
          case 'return': {
            next();
            let e = null;
            const rt = unq(curFunc.type.ret);
            if (!is(';')) {
              e = parseExpr();
              if (rt.kind === 'void') {
                if (unq(e.type).kind !== 'void') err("'return' with a value, in function returning void\nФункция объявлена как void и не может возвращать значение", t);
              } else checkAssignable(curFunc.type.ret, e, t, 'return');
            } else if (rt.kind !== 'void') warn(`'return' with no value, in function returning non-void\nФункция должна вернуть ${tn(rt)}`, t);
            expect(';', 'после return');
            return { k: 'return', e, line };
          }
          case 'goto': {
            next();
            const lt = next();
            if (lt.k !== 'id' || KEYWORDS.has(lt.v)) err("expected identifier after 'goto'\nПосле goto нужно имя метки", lt);
            expect(';', 'после goto');
            curFunc.gotos.push({ name: lt.v, tok: lt });
            return { k: 'goto', label: lt.v, line };
          }
          case 'else':
            err("'else' without a previous 'if'\nПроверьте фигурные скобки и нет ли лишней «;» перед else", t);
            break;
        }
        if (peek(1).k === 'punct' && peek(1).v === ':' && !KEYWORDS.has(t.v)) {
          next(); next();
          if (curFunc.labels.has(t.v)) err(`duplicate label '${t.v}'\nДве метки с одним именем в одной функции`, t);
          curFunc.labels.set(t.v, t);
          curFunc.sym.jumps = true;            // объявления в этой функции могут выполниться повторно (см. interp.js)
          return { k: 'label', name: t.v, line, stmt: is('}') ? { k: 'empty', line } : labeled() };
        }
      }
      if (is('{')) return parseBlock(false);
      if (accept(';')) return { k: 'empty', line };
      const e = parseExpr();
      if (!hasEffect(e)) {
        if (e.k === 'bin' && ['==', '!=', '<', '>', '<=', '>='].includes(e.op)) warn('statement with no effect\nРезультат сравнения не используется. Возможно, вместо «==» нужно «=»?', t);
        else warn('statement with no effect\nВыражение ничего не делает: его значение не используется', t);
      }
      if (e.k === 'call' && e.f.k === 'id' && e.f.sym.nodiscard) {
        warn(`ignoring return value of '${e.f.sym.name}', declared with attribute 'nodiscard'\nРезультат функции ${e.f.sym.name} нельзя отбрасывать: проверьте его`, t);
      }
      expect(';', 'после выражения');
      return { k: 'expr', e, line };
    }

    function hasEffect(e) {
      switch (e.k) {
        case 'assign': case 'call': case 'pre': case 'post': case 'cast': case 'ovf': return true;
        case 'comma': return hasEffect(e.l) || hasEffect(e.r);
        case 'cond': return hasEffect(e.a) || hasEffect(e.b);
        default: return false;
      }
    }

    function checkCond(c) {
      if (!isScalar(decay(c.type))) err(`used ${tn(c.type)} where scalar is required\nУсловие должно быть числом или указателем`, c.tok);
      if (c.k === 'assign' && c.op === '=' && !c.paren) {
        warn('suggest parentheses around assignment used as truth value\nВ условии стоит присваивание «=». Для сравнения нужно «==»', c.tok);
      }
    }

    /* -------------------------------------------------------- expressions */
    function mk(k, tok, props) { return Object.assign({ k, tok, line: tok.line }, props); }

    function decay(t) {
      const u = unq(t);
      if (u.kind === 'array') return ptr(u.of);
      if (u.kind === 'func') return ptr(t);
      return t;
    }

    function isNullConst(e) {
      if (e.nullptr) return true;
      if (isInt(e.type)) { try { return Number(constValue(e)) === 0; } catch (x) { return false; } }
      if (e.k === 'cast' && isPtr(e.type) && unq(unq(e.type).to).kind === 'void') return isNullConst(e.e);
      return false;
    }

    const CTX_RU = { assignment: 'при присваивании', initialization: 'при инициализации', return: 'в return' };
    function checkAssignable(lt, r, tok, ctx) {
      const ru = CTX_RU[ctx] || 'при передаче аргумента';
      const L = unq(lt), R = unq(decay(r.type));
      if (isArith(L) && isArith(R)) {
        if (isInt(L) && isFloat(R) && r.k === 'num') {
          warn(`conversion from '${tn(R)}' to '${tn(L)}' changes value\nВещественное число ${r.text || r.v} превратится в ${tn(L)}: дробная часть отбрасывается`, tok);
        }
        if (isInt(L) && isInt(R) && unq(L) !== T.bool) {
          let v = null;
          try { v = constValue(r); } catch (x) {}
          if (v != null) {
            const I = intOf(L);
            const w = C.wrapInt(BigInt(v), I);
            const neg = BigInt(v) < 0n;
            // gcc: unsigned targets accept -1 style values silently only for explicit casts
            if (w !== BigInt(v) && !(neg && !I.signed && BigInt(v) >= -(1n << BigInt(I.size * 8 - 1)))) {
              warn(`overflow in conversion from '${tn(R)}' to '${tn(L)}' changes value from ${v} to ${w}\nЧисло ${v} не помещается в ${tn(L)}: сохранится ${w}`, tok);
            }
          }
        }
        return;
      }
      if (L.kind === 'ptr') {
        if (R.kind === 'ptr') {
          const lto = unq(L.to), rto = unq(R.to);
          if (lto.kind === 'void' || rto.kind === 'void') return;
          if (!sameType(lto, rto)) warn(`incompatible pointer types in ${ctx}\nНесовместимые типы указателей ${ru}: ${tn(lt)} и ${tn(decay(r.type))}`, tok);
          else if (R.to.const && !L.to.const) warn(`${ctx} discards 'const' qualifier from pointer target type\nТеряется квалификатор const ${ru}`, tok);
          return;
        }
        if (isInt(R)) {
          if (isNullConst(r)) return;
          warn(`${ctx} makes pointer from integer without a cast\nЦелое число превращается в указатель ${ru}`, tok);
          return;
        }
      }
      if (L.kind === 'int' && R.kind === 'ptr') {
        if (L === T.bool) return;
        warn(`${ctx} makes integer from pointer without a cast\nУказатель превращается в целое число ${ru}`, tok);
        return;
      }
      if ((L.kind === 'struct' || L.kind === 'union') && sameType(L, R)) return;
      if (L.kind === 'enum' && isArith(R)) return;
      err(`incompatible types in ${ctx}\nНесовместимые типы ${ru}: нужен ${tn(lt)}, а дан ${tn(r.type)}`, tok);
    }

    function isLvalue(e) {
      return e.k === 'id' && e.sym.kind === 'var' || e.k === 'idx' || e.k === 'complit' || (e.k === 'un' && e.op === '*') ||
        (e.k === 'mem' && (e.arrow || isLvalue(e.e))) || (e.k === 'str');
    }
    function needModifiable(e, what) {
      if (!isLvalue(e) || e.k === 'str') {
        err(`lvalue required as ${what} operand\nСлева должна стоять переменная (lvalue), а не выражение`, e.tok);
      }
      const u = unq(e.type);
      if (u.kind === 'array') err('assignment to expression with array type\nМассиву нельзя присвоить значение целиком. Копируйте элементы в цикле или функцией (strcpy, memcpy)', e.tok);
      if (e.type.const) {
        const nm = e.k === 'id' ? ` '${e.sym.name}'` : '';
        err(`${what} of read-only variable${nm}\nНельзя изменять константу (объявлена с const)`, e.tok);
      }
      if ((u.kind === 'struct' || u.kind === 'union') && u.fields && u.fields.some(f => f.type.const)) {
        err(`${what} of read-only member\nУ структуры есть const-поля`, e.tok);
      }
    }

    function parseExpr() {
      let e = parseAssign();
      while (is(',')) {
        const t = next();
        const r = parseAssign();
        e = mk('comma', t, { l: e, r, type: decay(r.type) });
      }
      return e;
    }

    const ASSIGN_OPS = ['=', '+=', '-=', '*=', '/=', '%=', '<<=', '>>=', '&=', '^=', '|='];
    function parseAssign() {
      const l = parseCond();
      if (peek().k === 'punct' && ASSIGN_OPS.includes(peek().v)) {
        const t = next();
        const op = t.v;
        const r = parseAssign();
        needModifiable(l, 'assignment');
        if (op === '=') {
          checkAssignable(l.type, r, t, 'assignment');
          if (l.k === 'mem' && l.field.isBitfield && isInt(r.type)) {
            let v = null;
            try { v = Number(constValue(r)); } catch (x) {}
            const w = l.field.bitWidth, sgn = unq(l.field.type).signed && unq(l.field.type) !== T.bool;
            const lo = sgn ? -(2 ** (w - 1)) : 0, hi = sgn ? 2 ** (w - 1) - 1 : 2 ** w - 1;
            if (v != null && (v < lo || v > hi) && !(unq(l.field.type) === T.bool)) {
              warn(`overflow in conversion: ${v} does not fit into bit-field '${l.field.name}' (${w} bits)\nВ поле помещаются значения ${lo}…${hi}; сохранятся только младшие ${w} бит`, t);
            }
          }
          return mk('assign', t, { op, l, r, type: unq(l.type) });
        }
        const bop = op.slice(0, -1);
        const info = binaryType(bop, l, r, t);
        return mk('assign', t, { op, bop, l, r, type: unq(l.type), ct: info.ct, scale: info.scale });
      }
      return l;
    }

    function parseCond() {
      const c = parseBinary(0);
      if (is('?')) {
        const t = next();
        const a = parseExpr();
        expect(':', 'в условной операции ?:');
        const b = parseCond();
        let type;
        const A = decay(a.type), B = decay(b.type);
        if (isArith(A) && isArith(B)) type = usual(A, B);
        else if (unq(A).kind === 'void' || unq(B).kind === 'void') type = T.void;
        else if (isPtr(A) && isPtr(B)) type = unq(unq(A).to).kind === 'void' ? B : A;
        else if (isPtr(A)) type = A;
        else if (isPtr(B)) type = B;
        else if (sameType(A, B)) type = unq(A);
        else err(`type mismatch in conditional expression\nНесовместимые типы ветвей ?: — ${tn(A)} и ${tn(B)}`, t);
        return mk('cond', t, { c, a, b, type });
      }
      return c;
    }

    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    function parseBinary(level) {
      if (level >= LEVELS.length) return parseCast();
      let l = parseBinary(level + 1);
      while (peek().k === 'punct' && LEVELS[level].includes(peek().v)) {
        const t = next();
        const r = parseBinary(level + 1);
        const info = binaryType(t.v, l, r, t);
        if (['&', '|', '^'].includes(t.v) && r.k === 'bin' && ['==', '!=', '<', '>', '<=', '>='].includes(r.op) && !r.paren) {
          warn(`suggest parentheses around comparison in operand of '${t.v}'\nПриоритет «${t.v}» ниже, чем у сравнения: «a ${t.v} b == c» значит «a ${t.v} (b == c)». Поставьте скобки`, t);
        }
        l = mk('bin', t, { op: t.v, l, r, type: info.type, ct: info.ct, scale: info.scale, pdiff: info.pdiff });
      }
      return l;
    }

    function binaryType(op, l, r, t) {
      const L = decay(l.type), R = decay(r.type);
      const bad = () => err(`invalid operands to binary ${op} (have '${tn(L)}' and '${tn(R)}')\nОперация «${op}» не применима к таким типам`, t);
      switch (op) {
        case '*': case '/':
          if (!isArith(L) || !isArith(R)) bad();
          if (op === '/' && isInt(L) && isInt(R)) {
            let rv = null;
            try { rv = constValue(r); } catch (x) {}
            if (rv != null && rv == 0) warn('division by zero\nДеление на ноль', t);
          }
          return { type: usual(L, R), ct: usual(L, R) };
        case '%':
          if (!isInt(L) || !isInt(R)) {
            if (isArith(L) && isArith(R)) err(`invalid operands to binary % (have '${tn(L)}' and '${tn(R)}')\nОстаток % определён только для целых чисел. Для вещественных есть fmod из <math.h>`, t);
            bad();
          }
          return { type: usual(L, R), ct: usual(L, R) };
        case '+':
          if (isArith(L) && isArith(R)) return { type: usual(L, R), ct: usual(L, R) };
          if (isPtr(L) && isInt(R)) return { type: L, scale: elemSize(L, t) };
          if (isInt(L) && isPtr(R)) return { type: R, scale: elemSize(R, t) };
          bad(); break;
        case '-':
          if (isArith(L) && isArith(R)) return { type: usual(L, R), ct: usual(L, R) };
          if (isPtr(L) && isInt(R)) return { type: L, scale: elemSize(L, t) };
          if (isPtr(L) && isPtr(R)) {
            if (!sameType(unq(L).to, unq(R).to)) err('invalid operands to binary - (pointers to different types)\nВычитать можно только указатели на один и тот же тип', t);
            return { type: T.int, scale: elemSize(L, t), pdiff: true };
          }
          bad(); break;
        case '<<': case '>>':
          if (!isInt(L) || !isInt(R)) bad();
          return { type: promote(L), ct: promote(L) };
        case '&': case '|': case '^':
          if (!isInt(L) || !isInt(R)) bad();
          return { type: usual(L, R), ct: usual(L, R) };
        case '<': case '>': case '<=': case '>=': case '==': case '!=':
          if (isArith(L) && isArith(R)) {
            const ct = usual(L, R);
            if (isInt(L) && isInt(R) && intOf(L).signed !== intOf(R).signed && !ct.signed) {
              const signedSide = intOf(L).signed ? l : r;
              let neg = false;
              try { neg = Number(constValue(signedSide)) < 0; } catch (x) { neg = signedSide.k !== 'num'; }
              if (neg) warn(`comparison of integer expressions of different signedness: '${tn(L)}' and '${tn(R)}'\nЗнаковое число будет преобразовано в ${tn(ct)}: отрицательные числа станут огромными положительными`, t);
            }
            if (isFloat(L) && isFloat(R) && (op === '==' || op === '!=')) {
              warn('comparing floating-point with == or != is unsafe\nВещественные числа хранятся приближённо; сравнивайте с допуском: fabs(a - b) < 1e-9', t);
            }
            return { type: T.int, ct };
          }
          if (isPtr(L) && isPtr(R)) return { type: T.int, ct: T.uint };
          if ((op === '==' || op === '!=') && (isPtr(L) && isInt(R) || isInt(L) && isPtr(R))) {
            if (!isNullConst(isPtr(L) ? r : l)) warn('comparison between pointer and integer\nСравнение указателя с целым числом', t);
            return { type: T.int, ct: T.uint };
          }
          bad(); break;
        case '&&': case '||':
          if (!isScalar(L) || !isScalar(R)) bad();
          return { type: T.int };
      }
      bad();
    }

    function elemSize(pt, t) {
      const to = unq(unq(pt).to);
      if (to.kind === 'void') { warn("pointer of type 'void *' used in arithmetic\nАрифметика с void* — расширение gcc, шаг считается равным 1 байту", t); return 1; }
      if (to.kind === 'func') err('pointer to a function used in arithmetic\nАрифметика с указателем на функцию недопустима', t);
      if (!isComplete(to)) err(`arithmetic on pointer to an incomplete type\nНеполный тип ${tn(to)}`, t);
      // Шаг по строкам матрицы переменной ширины известен только при выполнении (Machine.scaleOf).
      if (C.hasVla(to)) return { vla: to };
      return to.size;
    }

    function parseCast() {
      if (is('(') && isTypeName(1)) {
        const t = next();
        const type = parseTypeName();
        expect(')', 'после имени типа в приведении');
        if (is('{')) return parsePostfix(compoundLiteral(type, t));
        const e = parseCast();
        const U = unq(type), E = unq(decay(e.type));
        const bad = () => err(`cannot convert '${tn(e.type)}' to '${tn(type)}'\nТакое приведение типов недопустимо`, t);
        if (U.kind !== 'void' && !(isScalar(U) && isScalar(E))) bad();
        if (isFloat(U) && isPtr(E) || isPtr(U) && isFloat(E)) bad();
        return mk('cast', t, { e, type: U });
      }
      return parseUnary();
    }

    /* Составной литерал (тип){ … }: безымянный объект. Вызывается, когда тип и скобки уже прочитаны.
       Внутри функции объект живёт до конца блока, вне функций — всё время работы программы. */
    function compoundLiteral(type, t) {
      if (C.variablyModified(type)) err('compound literal has variable size\nДлина массива в составном литерале должна быть константой', t);
      const init = parseInitializer();
      if (unq(type).kind === 'array' && unq(type).len == null) type = arr(unq(type).of, initArrayLen(init, type));
      if (!isComplete(type)) err(`invalid use of incomplete type '${tn(type)}'\nНеполный тип в составном литерале`, t);
      checkInit(type, init);
      return mk('complit', t, { init, type });
    }

    function parseUnary() {
      const t = peek();
      if (t.k === 'punct') {
        switch (t.v) {
          case '++': case '--': {
            next();
            const e = parseUnary();
            needModifiable(e, t.v === '++' ? 'increment' : 'decrement');
            if (!isScalar(e.type)) err(`wrong type argument to ${t.v === '++' ? 'increment' : 'decrement'}\nОперация ${t.v} не применима к ${tn(e.type)}`, t);
            return mk('pre', t, { op: t.v, e, type: unq(e.type), scale: isPtr(e.type) ? elemSize(e.type, t) : 1 });
          }
          case '&': {
            next();
            const e = parseCast();
            if (e.k === 'id' && e.sym.kind === 'func') return mk('addr', t, { e, type: ptr(e.type) });
            if (!isLvalue(e)) err("lvalue required as unary '&' operand\nАдрес (&) можно взять только у переменной или элемента массива", t);
            if (e.k === 'mem' && e.field.isBitfield) err(`cannot take address of bit-field '${e.field.name}'\nУ битового поля нет собственного адреса: оно занимает часть байта`, t);
            if (e.k === 'id' && e.sym.register) err(`address of register variable '${e.sym.name}' requested\nНельзя взять адрес register-переменной`, t);
            return mk('addr', t, { e, type: ptr(e.type) });
          }
          case '*': {
            next();
            const e = parseCast();
            const E = unq(decay(e.type));
            if (E.kind !== 'ptr') err(`invalid type argument of unary '*' (have '${tn(e.type)}')\nРазыменовывать (*) можно только указатель`, t);
            if (unq(E.to).kind === 'void') err("dereferencing 'void *' pointer\nСначала приведите void* к конкретному типу, например (int *)p", t);
            return mk('un', t, { op: '*', e, type: E.to });
          }
          case '+': case '-': {
            next();
            const e = parseCast();
            if (!isArith(e.type)) err(`wrong type argument to unary ${t.v === '-' ? 'minus' : 'plus'}\nУнарный ${t.v} применим только к числам`, t);
            return mk('un', t, { op: t.v, e, type: promote(e.type) });
          }
          case '~': {
            next();
            const e = parseCast();
            if (!isInt(e.type)) err('wrong type argument to bit-complement\nОперация ~ применима только к целым числам', t);
            return mk('un', t, { op: '~', e, type: promote(e.type) });
          }
          case '!': {
            next();
            const e = parseCast();
            if (!isScalar(decay(e.type))) err('wrong type argument to unary exclamation mark\nОперация ! применима только к числам и указателям', t);
            return mk('un', t, { op: '!', e, type: T.int });
          }
        }
      }
      if (t.k === 'id' && (t.v === 'sizeof' || t.v === '_Alignof' || c23 && t.v === 'alignof')) {
        next();
        let type, operand = null;
        if (is('(') && isTypeName(1)) {
          next(); type = parseTypeName(); expect(')');
          if (is('{')) type = parsePostfix(compoundLiteral(type, t)).type;   // sizeof (int[]){1, 2}
        } else {
          operand = parseUnary();
          type = operand.type;
          if (operand.k === 'mem' && operand.field.isBitfield) err("'sizeof' applied to a bit-field\nУ битового поля нет размера в байтах", t);
          if (operand.k === 'id' && operand.sym.wasArray) {
            warn(`'sizeof' on array function parameter '${operand.sym.name}' will return size of pointer\nПараметр-массив на самом деле указатель: sizeof вернёт размер указателя (4), а не массива`, t);
          }
        }
        if (unq(type).kind === 'func') err("invalid application of 'sizeof' to a function type\nsizeof не применим к функции", t);
        if (!isComplete(type) && unq(type).kind !== 'void') err(`invalid application of 'sizeof' to incomplete type\nНеполный тип ${tn(type)}`, t);
        // Размер VLA вычисляется при выполнении; у имени типа длину нужно посчитать прямо здесь.
        if (t.v === 'sizeof' && C.hasVla(type)) return mk('vsize', t, { of: type, evalLen: !operand, type: T.size_t });
        const v = t.v === 'sizeof' ? unq(type).size : unq(type).align;
        return mk('num', t, { v, type: T.size_t, sizeofType: type });
      }
      const ovf = t.k === 'id' && /^__builtin_(add|sub|mul)_overflow$/.exec(t.v);
      if (ovf) {
        // __builtin_add_overflow(a, b, &r): точный результат записывается в r, значение — не поместился ли он.
        next(); expect('(');
        const a = parseAssign(); expect(',');
        const b = parseAssign(); expect(',');
        const r = parseAssign(); expect(')');
        const R = unq(decay(r.type));
        if (!isInt(a.type) || !isInt(b.type)) err(`argument of '${t.v}' is not an integer\nОперанды должны быть целыми`, t);
        if (R.kind !== 'ptr' || unq(R.to).kind !== 'int') err(`argument 3 of '${t.v}' must be a pointer to integer\nТретий аргумент — адрес целой переменной`, t);
        return mk('ovf', t, { op: ovf[1], a, b, r, type: T.bool });
      }
      if (t.k === 'id' && t.v === '__builtin_offsetof') {
        // offsetof(type, member.member...) is a constant: no object is touched.
        next();
        expect('(');
        let st = parseTypeName();
        let off = 0;
        expect(',');
        for (;;) {
          const nt = next();
          if (nt.k !== 'id') err("expected identifier in 'offsetof'\nВторой аргумент offsetof — имя поля", nt);
          const S = unq(st);
          if ((S.kind !== 'struct' && S.kind !== 'union') || !S.complete) err("'offsetof' needs a complete structure or union type\nПервый аргумент offsetof — полный тип структуры", nt);
          const f = findField(S, nt.v);
          if (!f) err(`'${tn(S)}' has no member named '${nt.v}'\nВ структуре нет такого поля`, nt);
          if (f.field.isBitfield) err("attempt to take address of bit-field\nУ битового поля нет смещения в байтах", nt);
          off += f.offset;
          st = f.field.type;
          if (!is('.')) break;
          next();
        }
        expect(')');
        return mk('num', t, { v: off, type: T.size_t });
      }
      return parsePostfix();
    }

    /* start — уже разобранное начало (составной литерал), после которого могут идти [], . и -> . */
    function parsePostfix(start) {
      // Сюда ( тип ) попадает только после ++ и --: остальные случаи разбирает parseCast.
      if (!start && is('(') && isTypeName(1)) {
        const t = next();
        const type = parseTypeName();
        expect(')');
        if (!is('{')) err("expected expression\nПосле ++ или -- нужна переменная, а не приведение типа", t);
        start = compoundLiteral(type, t);
      }
      let e = start || parsePrimary();
      for (;;) {
        const t = peek();
        if (t.k !== 'punct') break;
        if (t.v === '[') {
          next();
          const i = parseExpr();
          expect(']');
          let a = e, ix = i;
          if (isInt(decay(a.type)) && isPtr(decay(ix.type))) { a = i; ix = e; }
          const A = unq(decay(a.type));
          if (A.kind !== 'ptr') err('subscripted value is neither array nor pointer\nИндекс [] применим только к массивам и указателям', t);
          if (!isInt(ix.type)) err('array subscript is not an integer\nИндекс массива должен быть целым числом', t);
          if (unq(A.to).kind === 'void') err("subscripting 'void *' pointer\nНельзя индексировать void*", t);
          e = mk('idx', t, { a, i: ix, type: A.to, scale: elemSize(A, t) });
          const AU = unq(a.type);
          if (AU.kind === 'array' && AU.len != null) {
            let iv = null;
            try { iv = Number(constValue(ix)); } catch (x) {}
            if (iv != null && (iv < 0 || iv >= AU.len)) {
              warn(`array subscript ${iv} is outside array bounds of '${tn(AU)}'\nИндекс выходит за границы массива: допустимы индексы 0…${AU.len - 1}`, t);
            }
          }
          continue;
        }
        if (t.v === '(') {
          next();
          const args = [];
          if (!is(')')) {
            for (;;) { args.push(parseAssign()); if (!accept(',')) break; }
          }
          expect(')', 'в конце списка аргументов');
          e = makeCall(e, args, t);
          continue;
        }
        if (t.v === '.' || t.v === '->') {
          next();
          const nt = next();
          if (nt.k !== 'id') err(`expected identifier after '${t.v}'\nПосле ${t.v} нужно имя поля`, nt);
          let st = unq(e.type);
          if (t.v === '->') {
            const P = unq(decay(e.type));
            if (P.kind !== 'ptr') {
              if (st.kind === 'struct' || st.kind === 'union') err(`invalid type argument of '->' (have '${tn(e.type)}')\n«${exprName(e)}» — структура, а не указатель: используйте «.» вместо «->»`, t);
              err(`invalid type argument of '->' (have '${tn(e.type)}')\n-> применима только к указателю на структуру`, t);
            }
            st = unq(P.to);
          } else if (st.kind === 'ptr' && ['struct', 'union'].includes(unq(st.to).kind)) {
            err(`request for member '${nt.v}' in something not a structure or union\n«${exprName(e)}» — указатель на структуру: используйте «->» вместо «.»`, t);
          }
          if (st.kind !== 'struct' && st.kind !== 'union') err(`request for member '${nt.v}' in something not a structure or union\nОперация ${t.v} применима только к структурам`, t);
          if (!st.complete) err(`dereferencing pointer to incomplete type '${tn(st)}'\nСтруктура не определена`, t);
          const f = findField(st, nt.v);
          if (!f) err(`'${tn(st)}' has no member named '${nt.v}'\nВ структуре нет такого поля`, nt);
          let ft = f.field.type;
          const baseT = t.v === '->' ? unq(decay(e.type)).to : e.type;
          if (baseT.const) ft = qual(ft, { const: true });
          if (f.field.isBitfield) {
            // A bit-field narrower than int is promoted to int in expressions (gcc does the same).
            const bt = unq(f.field.type);
            const promoted = bt === T.bool ? bt : (f.field.bitWidth < 32 || bt.signed) ? T.int : T.uint;
            ft = baseT.const ? qual(promoted, { const: true }) : promoted;
          }
          e = mk('mem', t, { e, arrow: t.v === '->', field: f.field, offset: f.offset, type: ft });
          continue;
        }
        if (t.v === '++' || t.v === '--') {
          next();
          needModifiable(e, t.v === '++' ? 'increment' : 'decrement');
          if (!isScalar(e.type)) err(`wrong type argument to ${t.v === '++' ? 'increment' : 'decrement'}\nОперация ${t.v} не применима к ${tn(e.type)}`, t);
          e = mk('post', t, { op: t.v, e, type: unq(e.type), scale: isPtr(e.type) ? elemSize(e.type, t) : 1 });
          continue;
        }
        break;
      }
      return e;
    }

    function exprName(e) {
      if (e.k === 'id') return e.sym.name;
      if (e.k === 'mem') return exprName(e.e) + (e.arrow ? '->' : '.') + e.field.name;
      if (e.k === 'idx') return exprName(e.a) + '[…]';
      return 'expression';
    }

    function makeCall(f, args, t) {
      const F = unq(decay(f.type));
      let ft;
      if (F.kind === 'ptr' && unq(F.to).kind === 'func') ft = unq(F.to);
      else err(`called object '${exprName(f)}' is not a function\n«${exprName(f)}» не является функцией`, t);
      const name = f.k === 'id' ? f.sym.name : 'function';
      if (ft.proto) {
        const n = ft.params.length;
        if (args.length < n) err(`too few arguments to function '${name}'\nФункция принимает ${ft.variadic ? 'не меньше ' : ''}${n} аргумент(ов), а передано ${args.length}`, t);
        if (!ft.variadic && args.length > n) err(`too many arguments to function '${name}'\nФункция принимает ${n} аргумент(ов), а передано ${args.length}`, t);
        args.forEach((a, i) => {
          if (i < n) checkAssignable(ft.params[i].type, a, a.tok || t, `passing argument ${i + 1} of '${name}'`);
        });
      }
      if (f.k === 'id' && f.sym.builtin && opts.checkCall) opts.checkCall(f.sym.name, args, t, warn, err);
      return mk('call', t, { f, args, type: unq(ft.ret), ft });
    }

    function stringLiteral() {
      const first = peek();
      let bytes = [], wide = false;
      // Соседние строки склеиваются; если хоть одна широкая, широкой становится вся строка.
      for (let k = 0; peek(k).k === 'str'; k++) if (peek(k).prefix && peek(k).prefix !== 'u8') wide = true;
      while (peek().k === 'str') {
        const t = next();
        if (t.prefix === 'u' || t.prefix === 'U') err('char16_t and char32_t strings are not supported in the browser\n' + NOT_SUPPORTED, t);
        const text = t.v.slice((t.prefix || '').length + 1, -1);      // текст токена начинается с префикса: L"…", u8"…"
        bytes = bytes.concat(wide ? C.wideUnits(text, t).flatMap(c => [c & 0xff, c >> 8]) : C.unescapeBytes(text, t));
        if (t.escWarn) warn(t.escWarn, t);
      }
      const lit = { bytes, id: strings.length, unit: wide ? 2 : 1 };
      strings.push(lit);
      return mk('str', first, { lit, type: wide ? arr(T.ushort, bytes.length / 2 + 1) : arr(T.char, bytes.length + 1) });
    }

    function parsePrimary() {
      const t = peek();
      if (t.k === 'num') {
        next();
        const nv = C.numberValue(t.v, t);
        if (nv.warn) warn(nv.warn, t);
        return mk('num', t, { v: nv.value, type: nv.type, text: t.v });
      }
      if (t.k === 'char') {
        next();
        if (t.prefix === 'L') {                      // L'x' — число типа wchar_t
          const units = C.wideUnits(t.v.slice(2, -1), t);
          if (!units.length) err('empty character constant\nМежду апострофами нет символа', t);
          return mk('num', t, { v: units[units.length - 1], type: T.ushort, text: t.v });
        }
        if (t.prefix) err('char16_t and char32_t constants are not supported in the browser\n' + NOT_SUPPORTED, t);
        const cv = C.charValue(t);
        if (t.escWarn) warn(t.escWarn, t);
        if (cv.warn) warn(cv.warn, t);
        return mk('num', t, { v: cv.value, type: T.int, text: t.v });
      }
      if (t.k === 'str') return stringLiteral();
      if (t.k === 'punct' && t.v === '(') {
        next();
        if (is('{')) err('statement expressions are not supported in the browser\n' + NOT_SUPPORTED, t);
        const e = parseExpr();
        expect(')');
        e.paren = true;
        return e;
      }
      if (t.k === 'id') {
        if (t.v === '__func__') {
          next();
          const bytes = Array.from(new TextEncoder().encode(curFunc ? curFunc.sym.name : ''));
          const lit = { bytes, id: strings.length };
          strings.push(lit);
          return mk('str', t, { lit, type: arr(T.char, bytes.length + 1) });
        }
        if (t.v === '_Generic') return parseGeneric();
        if (c23 && (t.v === 'true' || t.v === 'false')) { next(); return mk('num', t, { v: t.v === 'true' ? 1 : 0, type: T.bool, text: t.v }); }
        if (c23 && t.v === 'nullptr') { next(); return mk('num', t, { v: 0, type: ptr(T.void), nullptr: true, text: 'nullptr' }); }
        if (KEYWORDS.has(t.v)) err(`expected expression before '${t.v}'\nНеожиданное ключевое слово «${t.v}»`, t);
        next();
        const s = scope.find(t.v);
        if (!s) {
          if (t.v === 'gets' && is('(')) err("implicit declaration of function 'gets'\nФункция gets удалена из C11: она не проверяет размер массива. Используйте fgets(buf, sizeof buf, stdin)", t);
          if (is('(') && opts.knownFunction) {
            const h = opts.knownFunction(t.v);
            if (h) err(`implicit declaration of function '${t.v}'\nПодключите заголовок: #include <${h}>`, t);
          }
          if (opts.knownMacro) {
            const h = opts.knownMacro(t.v);
            if (h) err(`'${t.v}' undeclared\nЭто имя определено в заголовке <${h}> — добавьте #include <${h}>`, t);
          }
          if (is('(')) err(`implicit declaration of function '${t.v}'\nОбъявите функцию (напишите прототип) до первого вызова`, t);
          err(`'${t.v}' undeclared (first use in this function)\nПеременную нужно объявить до использования, например: int ${t.v};`, t);
        }
        if (s.kind === 'typedef') err(`expected expression before '${t.v}'\n«${t.v}» — это имя типа, а не переменная`, t);
        if (s.kind === 'enumconst') return mk('num', t, { v: s.value, type: T.int, enumSym: s });
        s.used = true;
        if (s.deprecated) warn(`'${s.name}' is deprecated\nФункция ${s.name} объявлена устаревшей`, t);
        return mk('id', t, { sym: s, type: s.type });
      }
      if (t.k === 'eof') err("expected expression at end of input\nНеожиданный конец программы: возможно, не хватает «}» или «;»", tokens[tokens.length - 1]);
      err(`expected expression before '${t.v}'\nНеожиданное «${t.v}»`, t);
    }

    /* Точное сравнение типов для _Generic: в отличие от sameType различает const под указателем
       (char * и const char *) и близкие целые типы (char и signed char). */
    function genericSame(a, b) {
      const A = unq(a), B = unq(b);
      if (A.kind === 'ptr' && B.kind === 'ptr') {
        return !!A.to.const === !!B.to.const && !!A.to.volatile === !!B.to.volatile && genericSame(A.to, B.to);
      }
      if (A.kind === 'int' && B.kind === 'int') return A === B;
      return C.sameType(A, B);
    }

    /* _Generic(выражение, тип: результат, …, default: результат) — выбор по типу при компиляции.
       Само выражение не вычисляется; возвращается узел выбранной ветки, остальные только разбираются. */
    function parseGeneric() {
      const t = next();
      expect('(');
      const control = parseAssign();
      let ct = unq(decay(control.type));
      if (ct.kind === 'enum') ct = T.uint;       // перечисление совместимо с unsigned int, как в gcc
      let chosen = null, def = null;
      const seen = [];
      while (accept(',')) {
        if (is('default')) {
          const dt = next();
          expect(':');
          const e = parseAssign();
          if (def) err("duplicate 'default' case in '_Generic'\nВ _Generic две ветки default", dt);
          def = e;
          continue;
        }
        const at = peek();
        const type = parseTypeName();
        if (!isComplete(type) || unq(type).kind === 'func') err("'_Generic' association has incomplete type\nВ ветке _Generic нужен полный тип", at);
        if (seen.some(s => genericSame(s, type))) err("'_Generic' specifies two compatible types\nВ _Generic два одинаковых типа", at);
        seen.push(type);
        expect(':', 'после типа в _Generic');
        const e = parseAssign();
        // Тип выражения теряет свои квалификаторы, поэтому ветка «const int» не подойдёт никогда.
        if (!type.const && !type.volatile && genericSame(ct, type)) chosen = e;
      }
      expect(')', 'в конце _Generic');
      const res = chosen || def;
      if (!res) err(`'_Generic' selector of type '${tn(ct)}' is not compatible with any association\nВ _Generic нет ветки для типа ${tn(ct)} и нет default`, t);
      return res;
    }

    /* ------------------------------------------------ constant folding */
    function constValue(e, what) {
      const fail = () => { throw new CError(`${what || 'expression'} is not an integer constant\nЗдесь нужно константное выражение`, e.line, e.tok && e.tok.col); };
      const toNum = (v) => typeof v === 'bigint' ? v : BigInt(Math.trunc(v));
      switch (e.k) {
        case 'num': return isFloat(e.type) ? e.v : toNum(e.v);
        case 'id': if (e.sym.constVal != null) return e.sym.constVal; return fail();     // constexpr
        case 'cast': {
          const v = constValue(e.e, what);
          if (isInt(e.type)) return C.wrapInt(toNum(typeof v === 'number' ? Math.trunc(v) : v), unq(e.type));
          if (isFloat(e.type)) return Number(v);
          fail(); break;
        }
        case 'un': {
          const v = constValue(e.e, what);
          if (e.op === '-') return typeof v === 'bigint' ? C.wrapInt(-v, intOf(e.type)) : -v;
          if (e.op === '+') return v;
          if (e.op === '~') return C.wrapInt(~toNum(v), intOf(e.type));
          if (e.op === '!') return v == 0 ? 1n : 0n;
          fail(); break;
        }
        case 'bin': {
          if (e.op === '&&') return constValue(e.l, what) != 0 && constValue(e.r, what) != 0 ? 1n : 0n;
          if (e.op === '||') return constValue(e.l, what) != 0 || constValue(e.r, what) != 0 ? 1n : 0n;
          let a = constValue(e.l, what), b = constValue(e.r, what);
          if (isPtr(e.type) || e.scale) fail();
          const ct = e.ct || e.type;
          if (isFloat(ct)) {
            a = Number(a); b = Number(b);
            switch (e.op) {
              case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b;
              case '<': return a < b ? 1n : 0n; case '>': return a > b ? 1n : 0n;
              case '<=': return a <= b ? 1n : 0n; case '>=': return a >= b ? 1n : 0n;
              case '==': return a === b ? 1n : 0n; case '!=': return a !== b ? 1n : 0n;
            }
            fail();
          }
          a = C.wrapInt(toNum(a), unq(intOf(ct)));
          b = e.op === '<<' || e.op === '>>' ? toNum(b) : C.wrapInt(toNum(b), unq(intOf(ct)));
          let r;
          const div0 = () => new CError('division by zero in constant expression\nДеление на ноль в константном выражении', e.line);
          switch (e.op) {
            case '+': r = a + b; break; case '-': r = a - b; break; case '*': r = a * b; break;
            case '/': if (b === 0n) throw div0(); r = a / b; break;
            case '%': if (b === 0n) throw div0(); r = a % b; break;
            case '<<': r = a << b; break; case '>>': r = a >> b; break;
            case '&': r = a & b; break; case '|': r = a | b; break; case '^': r = a ^ b; break;
            case '<': return a < b ? 1n : 0n; case '>': return a > b ? 1n : 0n;
            case '<=': return a <= b ? 1n : 0n; case '>=': return a >= b ? 1n : 0n;
            case '==': return a === b ? 1n : 0n; case '!=': return a !== b ? 1n : 0n;
            default: fail();
          }
          return C.wrapInt(r, unq(intOf(e.type)));
        }
        case 'cond': return constValue(e.c, what) != 0 ? constValue(e.a, what) : constValue(e.b, what);
        default: fail();
      }
    }

    /* ---------------------------------------------------------- top level */
    while (peek().k !== 'eof') {
      if (accept(';')) continue;
      stdAttrs();
      if (is('_Static_assert') || c23 && is('static_assert')) { parseStaticAssert(); continue; }
      const t = peek();
      if (!isTypeName()) {
        if (t.k === 'id' && is('(', 1)) {
          warn(`return type defaults to 'int'\nНе указан тип возвращаемого значения функции. Пишите явно: int ${t.v}(…)`, t);
          tokens.splice(p, 0, Object.assign({}, t, { k: 'id', v: 'int' }));
          continue;
        }
        err(`expected declaration before '${t.v}'\nОжидалось объявление переменной или функции`, t);
      }
      const decls = parseDeclaration(true);
      if (decls) for (const d of decls) globals.push({ k: 'var', sym: d.sym, init: d.init, tok: d.tok });
    }

    for (const [, s] of global.ord) {
      // В программе из нескольких файлов тело может быть в другом файле: проверит компоновка (C.link).
      if (!opts.userFiles && s.kind === 'func' && !s.body && s.used && !s.builtin && !(opts.isBuiltin && opts.isBuiltin(s.name))) {
        throw new CError(`undefined reference to '${s.name}'\nФункция объявлена, но не определена (нет её тела { … })`, s.tok.line, s.tok.col);
      }
    }
    return { globals, functions, strings, statics, warnings, main: global.ord.get('main'), global };
  }

  C.parse = parse;
})(typeof window !== 'undefined' ? window : globalThis);
