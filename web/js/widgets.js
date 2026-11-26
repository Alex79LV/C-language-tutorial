/* Lesson widgets: code playground, quiz, task. */
'use strict';
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = {
    run: '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>',
    debug: '<svg viewBox="0 0 16 16"><path d="M2 4h6M2 8h9M2 12h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M11 9.5l3 2.5-3 2.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5" fill="currentColor"/></svg>',
    check: '<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const W = window.Widgets = {};
  W.esc = esc;

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /** A card that shows a virtual file; onChange(text) makes it editable. */
  W.fileCard = function (name, content, onChange) {
    const card = el(`<div class="file-card"><div class="file-head"><span class="file-tag">FILE</span><code>${esc(name)}</code><small>${onChange ? 'the programs in this lesson can open it with fopen("' + esc(name) + '", "r") · editable' : 'available to the program'}</small></div><textarea spellcheck="false"></textarea></div>`);
    const ta = card.querySelector('textarea');
    ta.value = content;
    ta.rows = Math.min(14, Math.max(2, content.split(String.fromCharCode(10)).length));
    if (onChange) ta.addEventListener('input', () => onChange(ta.value));
    else ta.readOnly = true;
    return card;
  };

  const HEX_LIMIT = 1024;      // сколько байт показывает таблица
  /** Таблица байтов: смещение, 16 байтов в строке, справа символы (точка — непечатаемый). */
  W.hexDump = function (bytes) {
    const rows = [];
    for (let i = 0; i < Math.min(bytes.length, HEX_LIMIT); i += 16) {
      const part = [...bytes.slice(i, Math.min(i + 16, HEX_LIMIT))];
      rows.push(i.toString(16).padStart(4, '0') + '  ' + part.map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ').padEnd(48) +
        ' ' + part.map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join(''));
    }
    if (bytes.length > HEX_LIMIT) rows.push('…');
    return rows.join(String.fromCharCode(10));
  };
  /** Карточка файла, который записала программа. Кнопка Text / Hex переключает вид; двоичный файл сразу показан байтами. */
  W.outFileCard = function (file) {
    let text = null;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(file.bytes); } catch (e) { /* не текст */ }
    if (text != null && /[\x00-\x08\x0e-\x1f]/.test(text)) text = null;
    const card = el(`<div class="file-card out-file"><div class="file-head"><span class="file-tag">FILE</span><code>${esc(file.name)}</code><small>written by the program · ${file.bytes.length} bytes</small>${text != null && file.bytes.length ? '<button type="button" class="file-view">Hex</button>' : ''}</div><pre></pre></div>`);
    const pre = card.querySelector('pre'), btn = card.querySelector('.file-view');
    let hex = text == null;
    const show = () => {
      pre.textContent = file.bytes.length === 0 ? '(empty file)' : hex ? W.hexDump(file.bytes) : text.slice(0, 20000);
      if (btn) btn.textContent = hex ? 'Text' : 'Hex';
    };
    if (btn) btn.addEventListener('click', () => { hex = !hex; show(); });
    show();
    return card;
  };

  W.makeEditor = function (host, code, readOnly, mode) {
    const cm = CodeMirror(host, {
      value: code.replace(/\n$/, ''),
      mode: mode || 'text/x-csrc',
      theme: 'ctut',
      lineNumbers: true,
      matchBrackets: true,
      autoCloseBrackets: !readOnly,
      indentUnit: 4,
      tabSize: 4,
      indentWithTabs: false,
      readOnly: readOnly ? 'nocursor' : false,
      viewportMargin: Infinity,
      extraKeys: {
        Tab: (c) => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'),
        'Shift-Tab': (c) => c.indentSelection('subtract'),
      },
    });
    if (readOnly) host.classList.add('static-code');
    // Программа из нескольких файлов: строки-разделители показываются заголовками, а номера строк — свои у каждого файла.
    if (CVM.splitFiles(code)) {
      cm.setOption('lineNumberFormatter', (n) => {
        for (let i = n - 1; i >= 0; i--) if (isMark(cm.getLine(i))) return i === n - 1 ? '' : String(n - 1 - i);
        return String(n);
      });
      decorateFiles(cm);
      // setValue (сброс к исходному тексту) снимает пометки — ставим их заново.
      cm.on('change', (c, ch) => { if (ch.origin === 'setValue') decorateFiles(c); });
    }
    return cm;
  };
  const isMark = (line) => /^\/\/\/\/[ \t]+[\w.-]+\.[chs]\s*$/.test(line || '');
  /** Превращает строки «//// имя» в неизменяемые заголовки файлов. */
  function decorateFiles(cm) {
    cm.getAllMarks().forEach(m => m.clear());
    cm.eachLine((h) => {
      if (!isMark(h.text)) return;
      const i = cm.getLineNumber(h), name = h.text.replace(/^\/+\s*/, '').trim();
      const tag = document.createElement('span');
      tag.className = 'cm-file-name';
      tag.textContent = name;
      cm.markText({ line: i, ch: 0 }, { line: i, ch: h.text.length }, { replacedWith: tag, readOnly: true, inclusiveLeft: true, inclusiveRight: false });
      // Конец предыдущей строки тоже защищён, иначе клавиша Delete приклеила бы заголовок к коду.
      if (i > 0) cm.markText({ line: i - 1, ch: cm.getLine(i - 1).length }, { line: i, ch: 0 }, { readOnly: true, inclusiveLeft: false, inclusiveRight: false });
      cm.addLineClass(i, 'wrap', 'cm-file-line');
    });
  }

  /* ------------------------------------------------------------ playground */
  class Playground {
    /**
     * opts: {code, stdin, debug, storageKey, extraButtons: [{label, cls, html, onClick}], onRun(result)}
     */
    constructor(host, opts) {
      this.opts = opts;
      this.original = opts.code;
      let saved = null;
      if (opts.storageKey) { try { saved = localStorage.getItem(opts.storageKey); } catch (e) {} }
      this.root = el(`<div class="playground">
        <div class="pg-toolbar">
          <button class="btn primary" data-a="run">${ICON.run} Run</button>
          <button class="btn" data-a="debug" title="Run step by step and watch memory">${ICON.debug} Debug</button>
          <span class="extra"></span>
          <span class="spacer"></span>
          <button class="btn ghost" data-a="stdin" title="Command-line arguments and program input (stdin)">Input</button>
          <button class="btn ghost" data-a="reset" title="Restore the original code">Reset</button>
          <select data-a="engine" title="Where to run the program">
            <option value="vm">Browser VM</option>
            ${Runner.gcc ? '<option value="gcc">gcc (local)</option>' : ''}
          </select>
        </div>
        <div class="pg-editor"></div>
        <div class="pg-stdin">
          <label>Command-line arguments — argv[1], argv[2], …</label><input class="pg-args" type="text" spellcheck="false" placeholder="e.g. -n 5 file.txt">
          <label>Input (stdin) — what the program reads with scanf / getchar</label><textarea spellcheck="false"></textarea>
        </div>
        <div class="pg-output"></div>
        <div class="pg-debug"></div>
      </div>`);
      host.appendChild(this.root);
      this.q = (s) => this.root.querySelector(s);
      this.cm = W.makeEditor(this.q('.pg-editor'), saved != null ? saved : opts.code, false, opts.lang === 'asm' ? 'ctut-asm' : undefined);
      // Кнопки файлов: переход к началу файла в общем редакторе.
      const parts = CVM.splitFiles(this.cm.getValue());
      if (parts) {
        const bar = el(`<div class="pg-files">${parts.map(p => `<button type="button" data-file="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div>`);
        bar.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          const p = b && (CVM.splitFiles(this.cm.getValue()) || []).find(x => x.name === b.dataset.file);
          if (p) this.jump(p.line);
        });
        this.q('.pg-editor').before(bar);
      }
      this.stdinBox = this.q('.pg-stdin textarea');
      this.stdinBox.value = opts.stdin || '';
      this.argsBox = this.q('.pg-args');
      this.argsBox.value = (opts.args || []).map(a => /[\s"]/.test(a) || a === '' ? JSON.stringify(a) : a).join(' ');
      if (opts.stdin || (opts.args && opts.args.length)) this.q('.pg-stdin').classList.add('open');
      this.engine = this.q('[data-a=engine]');
      this.engine.value = Runner.preferred();
      if (opts.lang) {                       // ассемблер: эмулятор или, для 486, настоящий gcc
        this.engine.options[0].textContent = 'Emulator';
        if (opts.cpu === '8086') { this.engine.value = 'vm'; this.engine.disabled = true; this.engine.title = '8086: runs in the emulator only'; }
      }
      if (opts.std === 'c23') {              // gcc учебника (6.3) C23 не знает: только машина
        this.engine.value = 'vm';
        this.engine.disabled = true;
        this.engine.title = 'C23: runs in the browser VM only';
      }
      this.marks = [];
      this.handle = null;

      this.q('[data-a=run]').addEventListener('click', () => this.handle ? this.stop() : this.run());
      this.q('[data-a=debug]').addEventListener('click', () => this.debug());
      this.q('[data-a=stdin]').addEventListener('click', () => {
        const box = this.q('.pg-stdin');
        box.classList.toggle('open');
        if (box.classList.contains('open')) this.stdinBox.focus();
      });
      this.q('[data-a=reset]').addEventListener('click', () => {
        this.cm.setValue(this.original.replace(/\n$/, ''));
        this.stdinBox.value = opts.stdin || '';
        this.argsBox.value = (opts.args || []).join(' ');
        this.clearMarks();
        this.q('.pg-output').classList.remove('open');
      });
      this.engine.addEventListener('change', () => Runner.setPreferred(this.engine.value));
      this.cm.on('change', () => {
        this.clearMarks();
        if (opts.storageKey) { try { localStorage.setItem(opts.storageKey, this.cm.getValue()); } catch (e) {} }
      });
      this.cm.setOption('extraKeys', Object.assign({}, this.cm.getOption('extraKeys'), {
        'Ctrl-Enter': () => this.run(), 'Cmd-Enter': () => this.run(),
      }));
      for (const b of opts.extraButtons || []) {
        const btn = el(`<button class="btn ${b.cls || ''}">${b.html || ''} ${esc(b.label)}</button>`);
        btn.addEventListener('click', () => b.onClick(this, btn));
        this.q('.extra').appendChild(btn);
      }
      if (opts.debug) this.q('[data-a=debug]').classList.add('primary');
    }

    getCode() { return this.cm.getValue() + '\n'; }
    /** Splits the arguments field like a shell: spaces separate words, "..." groups them. */
    getArgs() {
      const out = [];
      const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
      let m;
      while ((m = re.exec(this.argsBox.value)) !== null) {
        out.push(m[1] != null ? m[1].replace(/\\(.)/g, '$1') : m[2] != null ? m[2] : m[3]);
      }
      return out;
    }
    getFiles() {
      if (this.opts.getFiles) return this.opts.getFiles();
      return this.opts.files || {};
    }
    getStdin() {
      let s = this.stdinBox.value;
      if (s && !s.endsWith('\n')) s += '\n';
      return s;
    }
    clearMarks() {
      for (const h of this.marks) { this.cm.removeLineClass(h.line, 'background', h.cls); }
      this.marks = [];
    }
    markLine(line, cls) {
      if (!line || line > this.cm.lineCount()) return;
      this.cm.addLineClass(line - 1, 'background', cls);
      this.marks.push({ line: line - 1, cls });
    }
    jump(line) {
      if (!line) return;
      this.cm.focus();
      this.cm.setCursor({ line: line - 1, ch: 0 });
      this.cm.scrollIntoView({ line: line - 1, ch: 0 }, 80);
    }

    setRunning(on) {
      const b = this.q('[data-a=run]');
      b.innerHTML = on ? `${ICON.stop} Stop` : `${ICON.run} Run`;
    }

    stop() { if (this.handle) this.handle.stop(); }

    /** Runs the program with the selected engine and shows the result. */
    async run(override) {
      if (this.dbg) { this.dbg.stop(); }
      this.clearMarks();
      const out = this.q('.pg-output');
      out.classList.add('open');
      out.innerHTML = `<div class="out-head"><span class="status">Running…</span><span class="meta">${this.engine.value === 'gcc' ? 'gcc' : 'browser VM'}</span></div><pre class="out-text"></pre>`;
      const pre = out.querySelector('.out-text');
      this.setRunning(true);
      this.handle = Runner.run({
        code: override && override.code || this.getCode(),
        stdin: override && override.stdin != null ? override.stdin : this.getStdin(),
        args: override && override.args ? override.args : this.getArgs(),
        files: this.getFiles(),
        argv0: this.opts.argv0 || '',
        std: this.opts.std,
        lang: this.opts.lang, cpu: this.opts.cpu,
        engine: this.engine.value,
        onOut: (t, stream) => {
          if (stream === 'stderr') { const sp = document.createElement('span'); sp.className = 'stderr'; sp.textContent = t; pre.appendChild(sp); }
          else pre.appendChild(document.createTextNode(t));
        },
      });
      const res = await this.handle.promise;
      this.handle = null;
      this.setRunning(false);
      this.showResult(res, pre);
      if (this.opts.onRun) this.opts.onRun(res);
      return res;
    }

    showResult(res, pre) {
      const out = this.q('.pg-output');
      const errors = res.diagnostics.filter(d => d.severity === 'error');
      let status, cls;
      if (res.stage === 'compile') { status = 'Compilation failed'; cls = 'err'; }
      else if (res.stage === 'runtime') { status = 'Runtime error'; cls = 'err'; }
      else if (res.stage === 'timeout') { status = 'Time limit exceeded'; cls = 'err'; }
      else if (res.stage === 'stopped') { status = 'Stopped'; cls = 'warn'; }
      else { status = `Finished · exit code ${res.exitCode}`; cls = res.exitCode === 0 ? 'ok' : 'warn'; }
      const warnCount = res.diagnostics.length - errors.length + res.runtimeWarnings.length;
      const meta = `${res.engine === 'gcc' ? 'gcc' : res.engine === 'emulator' ? 'emulator' : 'browser VM'}${res.timeMs != null ? ' · ' + Math.round(res.timeMs) + ' ms' : ''}`;
      const head = el(`<div class="out-head"><span class="status ${cls}">${esc(status)}</span>${warnCount ? `<span>${warnCount} warning${warnCount > 1 ? 's' : ''}</span>` : ''}<span class="meta">${esc(meta)}</span></div>`);
      const list = el('<ul class="diags"></ul>');
      const all = res.diagnostics.concat(res.runtimeWarnings);
      if (res.error) all.push({ severity: 'error', line: res.error.line, msg: res.error.msg, hint: res.error.hint, runtime: true });
      for (const d of all) {
        const li = el(`<li class="diag ${d.severity}">
          <span class="sev">${esc(d.runtime ? 'runtime error' : d.severity)}</span>${d.line ? `<span class="loc">${esc(CVM.where(this.getCode(), d.line))}</span>` : ''}<span class="msg">${esc(CVM.localize(this.getCode(), d.msg))}</span>
          ${d.hint ? `<div class="hint">${esc(CVM.localize(this.getCode(), d.hint))}</div>` : ''}${d.detail ? `<pre>${esc(d.detail.replace(/\s+$/, ''))}</pre>` : ''}</li>`);
        li.addEventListener('click', () => this.jump(d.line));
        list.appendChild(li);
        if (d.line) this.markLine(d.line, d.severity === 'error' ? 'cm-line-error' : 'cm-line-warning');
      }
      out.innerHTML = '';
      out.appendChild(head);
      if (all.length) out.appendChild(list);
      if (res.stage !== 'compile') out.appendChild(pre);
      for (const f of res.files || []) out.appendChild(W.outFileCard(f));
      if (CVM.usesBoard(this.getCode())) {
        const chart = W.boardChart(res.stdout, this.getStdin());
        if (chart) out.insertBefore(chart, pre.nextSibling);
      }
    }

    debug() {
      if (this.dbg) { this.dbg.stop(); return; }
      if (this.handle) this.stop();
      this.q('.pg-output').classList.remove('open');
      this.clearMarks();
      this.dbg = new (this.opts.lang ? AsmDebugger : Debugger)({
        lang: this.opts.lang, cpu: this.opts.cpu,
        editor: this.cm, getCode: () => this.getCode(), getStdin: () => this.getStdin(), getArgs: () => this.getArgs(), getFiles: () => this.getFiles(), argv0: this.opts.argv0 || '', std: this.opts.std,
        mount: this.q('.pg-debug'), onDebugExit: () => { this.dbg = null; this.q('[data-a=debug]').classList.toggle('primary', !!this.opts.debug); },
      });
      this.q('[data-a=debug]').classList.add('primary');
      this.dbg.start();
    }
  }
  W.Playground = Playground;

  /* ------------------------------------------------------------ учебная плата */
  /** Временная диаграмма по выводу программы («   5 ms  P3 = 1») и сценарию входов из stdin («5 pin 3 1»).
      Возвращает элемент или null, если показывать нечего. Время — миллисекунды. */
  W.boardChart = function (stdout, script) {
    const pins = new Map();                     // имя строки -> [[время, уровень], …]
    const uart = [];
    let end = 0;
    const add = (name, t, v) => { if (!pins.has(name)) pins.set(name, []); pins.get(name).push([t, v]); };
    for (const m of (stdout || '').matchAll(/^ *(\d+) ms  (?:P(\d+) = ([01])|UART: (.*)|.*)$/gm)) {
      const t = +m[1];
      end = Math.max(end, t);
      if (m[2] != null) add('P' + m[2], t, +m[3]);
      else if (m[4] != null) uart.push([t, m[4]]);
    }
    const inputs = [];
    for (const m of (script || '').matchAll(/^\s*(\d+)\s+pin\s+(\d+)\s+(\d+)/gm)) {
      if (+m[1] <= end) inputs.push(['P' + m[2] + ' in', +m[1], +m[3] ? 1 : 0]);
    }
    inputs.sort((a, b) => a[1] - b[1]).forEach(([n, t, v]) => { if (!pins.has(n)) add(n, 0, 0); add(n, t, v); });
    if (!pins.size || !end) return null;
    const num = (s) => +/\d+/.exec(s)[0];
    const names = [...pins.keys()].sort((a, b) => / in$/.test(b) - / in$/.test(a) || num(a) - num(b));
    const L = 62, R = 12, WIDTH = 760, ROW = 34, H = names.length * ROW + (uart.length ? 26 : 0) + 26;
    const x = (t) => L + (WIDTH - L - R) * t / end;
    let svg = '';
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(s => end / s <= 10) || Math.ceil(end / 10);
    for (let t = 0; t <= end; t += step) {
      svg += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="4" y2="${H - 20}"/><text class="tick" x="${x(t)}" y="${H - 6}" text-anchor="middle">${t}</text>`;
    }
    names.forEach((n, i) => {
      const y = i * ROW + 8, lo = y + 20, hi = y + 2, ev = pins.get(n);
      const Y = (v) => v ? hi : lo;
      let d = `M${x(ev[0][0])} ${Y(ev[0][1])}`;
      for (const [t, v] of ev.slice(1)) d += `H${x(t)}V${Y(v)}`;
      d += `H${x(end)}`;
      svg += `<text class="pin" x="6" y="${y + 16}">${esc(n)}</text><path class="${/ in$/.test(n) ? 'wave in' : 'wave'}" d="${d}"/>`;
    });
    if (uart.length) {
      const y = names.length * ROW + 16;
      svg += `<text class="pin" x="6" y="${y + 4}">UART</text>`;
      for (const [t, text] of uart) svg += `<circle class="msg" cx="${x(t)}" cy="${y}" r="4"><title>${t} ms: ${esc(text)}</title></circle>`;
    }
    return el(`<div class="board-chart"><svg viewBox="0 0 ${WIDTH} ${H}" role="img" aria-label="Timing diagram of the pins, ms">${svg}</svg></div>`);
  };

  /* ------------------------------------------------------------ bits */
  /** Операция над значениями шириной width бит; результат обрезан до width бит (как у беззнакового типа этой ширины). */
  W.bitOp = function (op, a, b, width) {
    const mask = width === 32 ? 0xFFFFFFFF : 2 ** width - 1;
    const r = op === '&' ? a & b : op === '|' ? a | b : op === '^' ? a ^ b : op === '~' ? ~a
      : op === '<<' ? (b >= width ? 0 : a << b) : b >= width ? 0 : a >>> b;
    return (r & mask) >>> 0;
  };
  /** Интерактивные биты (блок ```bits): биты операндов переключаются щелчком, результат и поля считаются сразу. */
  W.renderBits = function (host, block) {
    const { width, ops, fields } = block;
    const state = { a: block.a >>> 0, b: block.b >>> 0, op: ops[0] || '' };
    const box = el('<div class="bits"><div class="bits-rows"></div></div>');
    const rows = box.querySelector('.bits-rows');
    if (ops.length > 1) {
      const bar = el('<div class="bits-ops"></div>');
      for (const o of ops) {
        const btn = el(`<button type="button">${esc(o)}</button>`);
        btn.addEventListener('click', () => { state.op = o; if (isShift()) state.b = Math.min(state.b, width - 1); show(); });
        bar.appendChild(btn);
      }
      box.insertBefore(bar, rows);
    }
    host.appendChild(box);
    const isShift = () => state.op === '<<' || state.op === '>>';
    const hex = (v) => '0x' + v.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0');
    // Номер поля, в которое попадает бит: для раскраски. Поля идут от старшего бита.
    const fieldOf = (bit) => {
      let top = width;
      for (let i = 0; i < fields.length; i++) { top -= fields[i][1]; if (bit >= top) return i; }
      return -1;
    };
    /** Строка битов. key — имя операнда для переключения или null (только показ). */
    function row(label, value, key) {
      const r = el(`<div class="bits-row"><span class="bits-name">${esc(label)}</span><span class="bits-cells"></span><span class="bits-val"></span></div>`);
      const cells = r.querySelector('.bits-cells');
      let group = null;              // четвёрка битов: на узком экране строка переносится только между ними
      for (let i = width - 1; i >= 0; i--) {
        const on = value / 2 ** i % 2 >= 1, f = fieldOf(i);
        const cell = el(`<button type="button" class="bit${on ? ' on' : ''}${f >= 0 ? ' f' + f % 4 : ''}" ${key ? '' : 'disabled'} aria-label="bit ${i}: ${on ? 1 : 0}"><small>${i}</small>${on ? 1 : 0}</button>`);
        if (key) {
          cell.addEventListener('click', () => {
            state[key] = (on ? state[key] - 2 ** i : state[key] + 2 ** i) >>> 0;
            show();
            const next = rows.querySelectorAll('.bits-row')[key === 'a' ? 0 : 1].querySelectorAll('.bit')[width - 1 - i];
            next.focus();              // строка перерисована: вернуть фокус для работы с клавиатуры
          });
        }
        if (!group || i % 4 === 3) { group = el('<span class="nibble"></span>'); cells.appendChild(group); }
        group.appendChild(cell);
      }
      const signed = value >= 2 ** (width - 1) ? value - 2 ** width : value;
      r.querySelector('.bits-val').textContent = `${hex(value)} = ${value}` + (signed !== value ? ` (signed: ${signed})` : '');
      rows.appendChild(r);
    }
    function show() {
      rows.innerHTML = '';
      row('a', state.a, 'a');
      if (state.op && isShift()) {
        const s = el(`<div class="bits-row"><span class="bits-name">n</span><span class="bits-shift"><button type="button" aria-label="less">−</button><b>${state.b}</b><button type="button" aria-label="more">+</button></span></div>`);
        const [less, more] = s.querySelectorAll('button');
        less.addEventListener('click', () => { state.b = Math.max(0, state.b - 1); show(); });
        more.addEventListener('click', () => { state.b = Math.min(width - 1, state.b + 1); show(); });
        rows.appendChild(s);
      } else if (state.op && state.op !== '~') row('b', state.b, 'b');
      if (state.op) row(state.op === '~' ? '~a' : `a ${state.op} ${isShift() ? 'n' : 'b'}`, W.bitOp(state.op, state.a, state.b, width), null);
      if (fields.length) {
        let top = width;
        const parts = fields.map(([name, len], i) => {
          top -= len;
          return `<span class="bits-field f${i % 4}">${esc(name)} = ${Math.floor(state.a / 2 ** top) % 2 ** len}</span>`;
        });
        rows.appendChild(el(`<div class="bits-fields">${parts.join('')}</div>`));
      }
      box.querySelectorAll('.bits-ops button').forEach(b => b.classList.toggle('active', b.textContent === state.op));
    }
    show();
  };

  /* ------------------------------------------------------------ quiz */
  W.renderQuiz = function (host, block, key, md, progress) {
    const box = el(`<div class="quiz"><div class="quiz-head"><span>Check yourself</span><span class="score"></span></div></div>`);
    host.appendChild(box);
    const score = box.querySelector('.score');
    const results = [];
    const updateScore = () => {
      const done = results.filter(r => r != null).length;
      score.textContent = done ? `${results.filter(Boolean).length} / ${block.questions.length}` : '';
    };
    block.questions.forEach((q, qi) => {
      const qkey = `${key}.${qi}`;
      const multi = q.options.filter(o => o.ok).length > 1;
      const node = el(`<div class="question"><div class="qtext">${md.inline(q.q)}${multi ? ' <small>(select all that apply)</small>' : ''}</div></div>`);
      if (q.code) {
        const host2 = document.createElement('div');
        host2.className = 'q-code';
        node.appendChild(host2);
        W.makeEditor(host2, q.code, true);
      }
      const explain = el('<div class="explain" hidden></div>');
      const actions = el('<div class="q-actions"><button class="btn primary">Check</button></div>');
      const checkBtn = actions.querySelector('button');
      let check;
      if (q.options.length) {
        const opts = el('<div class="options"></div>');
        const order = q.options.map((o, i) => i);
        order.forEach(i => {
          const o = q.options[i];
          const lab = el(`<label class="option"><input type="${multi ? 'checkbox' : 'radio'}" name="${esc(qkey)}"><span>${md.inline(o.text)}</span></label>`);
          lab.dataset.ok = o.ok ? '1' : '';
          opts.appendChild(lab);
        });
        node.appendChild(opts);
        check = () => {
          const labs = [...opts.querySelectorAll('.option')];
          if (!labs.some(l => l.querySelector('input').checked)) return null;
          let ok = true;
          labs.forEach(l => {
            const chosen = l.querySelector('input').checked, right = !!l.dataset.ok;
            l.classList.remove('correct', 'wrong');
            if (right && (chosen || true)) { if (chosen) l.classList.add('correct'); }
            if (chosen && !right) l.classList.add('wrong');
            if (chosen !== right) ok = false;
          });
          if (!ok) labs.forEach(l => { if (l.dataset.ok && !l.querySelector('input').checked) l.classList.add('correct'); });
          return ok;
        };
      } else {
        const row = el('<div class="answer-row"><input type="text" spellcheck="false" placeholder="Your answer"></div>');
        node.appendChild(row);
        const input = row.querySelector('input');
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') checkBtn.click(); });
        const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
        check = () => {
          if (!input.value.trim()) return null;
          const ok = q.answers.some(a => norm(a) === norm(input.value));
          input.classList.toggle('correct', ok);
          input.classList.toggle('wrong', !ok);
          return ok;
        };
      }
      node.appendChild(actions);
      node.appendChild(explain);
      checkBtn.addEventListener('click', () => {
        const ok = check();
        if (ok == null) return;
        results[qi] = ok;
        progress.setQuiz(qkey, ok);
        explain.hidden = false;
        explain.className = 'explain ' + (ok ? 'ok' : 'bad');
        const right = !q.options.length && !ok ? `<p>Correct answer: <code>${esc(q.answers[0])}</code></p>` : '';
        explain.innerHTML = `<b>${ok ? 'Correct!' : 'Not quite.'}</b> ${q.explain ? md.inline(q.explain) : ''}${right}`;
        updateScore();
      });
      box.appendChild(node);
    });
  };

  /* ------------------------------------------------------------ task */
  /* Возвращает программу на Си без комментариев и без содержимого строк и символьных констант.
     Правила задач проверяют только код. Та же замена есть в build.py (code_only) — менять вместе. */
  W.codeOnly = function (source) {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g,
      (m) => m[0] === '/' ? ' ' : m[0] + m[0]);
  };

  /* То же для ассемблера: убирает комментарии («;» и «#» до конца строки) и содержимое строк (code_only в build.py). */
  W.asmOnly = function (source) {
    return source.replace(/[;#][^\n]*|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g, (m) => m[0] === ';' || m[0] === '#' ? ' ' : m[0] + m[0]);
  };

  /* Проверяет правила задачи (раздел ---rules) на тексте программы. Возвращает массив
     {text, ok}: пояснение правила и выполнено ли оно. Программа при этом не запускается. */
  W.checkRules = function (rules, source, lang) {
    const code = lang === 'asm' ? W.asmOnly(source) : W.codeOnly(source);
    return (rules || []).map(r => ({ text: r.text, ok: new RegExp(r.re).test(code) === (r.kind === 'require') }));
  };

  /* Рисует задачу в host: условие, редактор, подсказки, решение и проверку.
     lessonId — урок задачи, md — разметка Markdown, progress — хранилище прогресса.
     Побочный эффект: при успешной проверке отмечает задачу решённой. */
  W.renderTask = function (host, task, lessonId, md, progress) {
    const solved = progress.isSolved(task.id);
    const box = el(`<div class="task ${solved ? 'solved' : ''}" id="task-${esc(task.id)}">
      <div class="task-head"><span class="label">Exercise</span><h3>${esc(task.title)}</h3><span class="badge">${solved ? '✓ Solved' : ''}</span></div>
      <div class="task-text md">${md.block(task.text)}</div>
    </div>`);
    host.appendChild(box);
    const results = el('<div class="task-results"></div>');
    const hintBox = el('<div class="hint-box" hidden></div>');
    let hintIdx = 0, attempts = 0;
    const firstStdin = task.tests[0] && task.tests[0].stdin || '';
    const firstArgs = task.tests[0] && task.tests[0].args || [];
    const pg = new Playground(box, {
      code: task.starter,
      stdin: firstStdin,
      args: firstArgs,
      files: task.files || {},
      lang: task.lang, cpu: task.cpu,
      argv0: task.tests[0] && task.tests[0].argv0 || '',
      storageKey: `ctut.task.${task.id}`,
      extraButtons: [
        { label: 'Check', cls: 'primary', html: ICON.check, onClick: () => runChecks() },
        ...(task.hints.length ? [{ label: 'Hint', cls: 'ghost', onClick: () => showHint() }] : []),
        { label: 'Solution', cls: 'ghost', onClick: () => showSolution() },
      ],
    });
    // In a task the Check button is the main action.
    pg.q('[data-a=run]').classList.remove('primary');
    box.appendChild(hintBox);
    box.appendChild(results);
    // files the program can open: shown read-only above the editor
    const names = Object.keys(task.files || {});
    if (names.length) {
      const fl = el('<div class="task-files"></div>');
      for (const name of names) fl.appendChild(W.fileCard(name, task.files[name], null));
      box.insertBefore(fl, box.querySelector('.playground'));
    }

    function showHint() {
      hintBox.hidden = false;
      const shown = task.hints.slice(0, Math.min(hintIdx + 1, task.hints.length));
      hintIdx = Math.min(hintIdx + 1, task.hints.length);
      hintBox.innerHTML = shown.map((h, i) => `<p><b>Hint ${i + 1}.</b> ${md.inline(h)}</p>`).join('');
    }

    function showSolution() {
      if (!attempts && !progress.isSolved(task.id) &&
        !confirm('Show the solution? Try to solve it yourself first — checking is free.')) return;
      results.innerHTML = '<div class="out-head"><span class="status">Reference solution</span></div>';
      const h = document.createElement('div');
      results.appendChild(h);
      W.makeEditor(h, task.solution, true, task.lang === 'asm' ? 'ctut-asm' : undefined);
    }

    async function runChecks() {
      attempts++;
      results.innerHTML = '<div class="out-head"><span class="status">Checking…</span></div>';
      const list = el('<ul class="tests"></ul>');
      let passed = 0, compileFailed = false;
      for (let i = 0; i < task.tests.length; i++) {
        const t = task.tests[i];
        const r = await Runner.run({ code: pg.getCode(), stdin: t.stdin, args: t.args || [], files: task.files || {}, argv0: t.argv0 || '', lang: task.lang, cpu: task.cpu, engine: pg.engine.value }).promise;
        if (r.stage === 'compile') {
          compileFailed = true;
          pg.showResult(r, document.createElement('pre'));
          pg.q('.pg-output').classList.add('open');
          break;
        }
        const badFiles = Runner.fileErrors(r, t.outfiles);
        const ok = r.stage === 'done' && Runner.normalize(r.stdout) === Runner.normalize(t.stdout) && !badFiles.length;
        if (ok) passed++;
        const why = r.error ? `<div class="diag error"><span class="msg">${esc(CVM.localize(pg.getCode(), r.error.msg))}</span>${r.error.hint ? `<div class="hint">${esc(CVM.localize(pg.getCode(), r.error.hint))}</div>` : ''}</div>` : '';
        list.appendChild(el(`<li class="test ${ok ? 'pass' : 'fail'}"><span class="tname">${ok ? '✓' : '✗'} Test ${i + 1}</span> ${ok ? 'passed' : 'failed'}
          ${ok ? '' : `<div class="test-io">${t.args && t.args.length ? `<div><span>Arguments</span><pre>${esc(t.args.join(' '))}</pre></div>` : ''}${t.stdin ? `<div><span>Input</span><pre>${esc(t.stdin)}</pre></div>` : ''}<div><span>Expected</span><pre>${esc(t.stdout)}</pre></div><div><span>Your output</span><pre>${esc(r.stdout || '')}</pre></div>${badFiles.map(f => `<div><span>Expected ${esc(f.name)}</span><pre>${esc(f.expected)}</pre></div><div><span>Your ${esc(f.name)}</span><pre>${f.got === null ? '(not written)' : esc(f.got)}</pre></div>`).join('')}</div>${why}`}</li>`));
        if (!ok && i === 0 && task.tests.length > 3) { /* keep going: show every result */ }
      }
      // Правила проверяются после тестов: сначала программа должна правильно работать.
      const rules = W.checkRules(task.rules, pg.getCode(), task.lang);
      const rulesOk = rules.every(r => r.ok);
      for (const r of rules) {
        list.appendChild(el(`<li class="test ${r.ok ? 'pass' : 'fail'}"><span class="tname">${r.ok ? '✓' : '✗'} Requirement</span> ${md.inline(r.text)}</li>`));
      }
      const all = passed === task.tests.length && rulesOk && !compileFailed;
      results.innerHTML = '';
      results.appendChild(el(`<div class="out-head"><span class="status ${all ? 'ok' : 'err'}">${compileFailed ? 'Fix the compilation errors above' : all ? `All ${passed} tests passed!` : `${passed} of ${task.tests.length} tests passed` + (rulesOk ? '' : ', requirements not met')}</span></div>`));
      if (!compileFailed) results.appendChild(list);
      if (all) {
        progress.setSolved(task.id, lessonId);
        box.classList.add('solved');
        box.querySelector('.badge').textContent = '✓ Solved';
      }
    }
  };
})();
