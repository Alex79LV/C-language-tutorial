/* Вкладка Emulator: окна «C code», «Assembly», «CPU» (регистры, память, стек, переменные) и консоль.

   Ход работы: текст на Си -> компилятор (встроенный или gcc на сервере) -> текст ассемблера -> Emu.Machine.
   Текст ассемблера можно править вручную: кнопка Edit в окне Assembly.
   Состояние S живёт, пока открыта страница: при переходе к урокам и обратно программа не теряется.
   Наружу: window.EmuUI { render(main), leave() }. */
'use strict';
(function () {
  const E = window.Emu;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = E.hex;
  const STORE = 'ctut.emu';
  const DEBUG_LABEL = /^L(text|FB|FE|BB|BE|VL|COLD|HOT)/;      // служебные метки gcc для отладочной информации

  /* Всё, что нужно помнить между отрисовками. */
  const S = {
    cpu: '486', compiler: 'builtin', example: 'sum', code: E.EXAMPLES[0].code, asm: '', stdin: '',
    info: null,                 // { funcs, globals } встроенного компилятора или null
    m: null,                    // Emu.Machine
    breaks: new Set(),          // адреса точек останова
    editAsm: false, running: false, timer: 0, speed: 100,
    tab: 'memory', memAddr: null, memMode: 'data',
    prev: null,                 // регистры и память на предыдущей остановке: для подсветки изменений
    changed: new Set(),         // линейные адреса байтов, изменённых последним действием
    error: null, notes: '', dirty: false,
    sizes: { c1: 1, c2: 1.15, c3: 1.15, con: 150 },
  };
  let ui = null;                // элементы текущей отрисовки

  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE) || '{}');
      for (const k of ['cpu', 'compiler', 'example', 'code', 'asm', 'stdin', 'speed']) if (o[k] != null) S[k] = o[k];
      if (o.sizes) Object.assign(S.sizes, o.sizes);
    } catch (e) { /* хранилище недоступно: начинаем с примера */ }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ cpu: S.cpu, compiler: S.compiler, example: S.example, code: S.code, asm: S.compiler === 'asm' ? S.asm : '', stdin: S.stdin, speed: S.speed, sizes: S.sizes })); } catch (e) { /* не страшно */ }
  }
  load();

  /* ================================================================ сборка */
  /** Переводит ошибку компилятора или ассемблера в { where, line, message, hint }. */
  function toError(e, where) {
    const own = e instanceof CVM.CError || e instanceof E.AsmError;
    const [msg, ...rest] = String(e.message || e).split('\n');
    if (!own) console.error(e);
    return { where, line: e.line || 0, message: own ? msg : 'internal error: ' + msg, hint: e.hint || rest.join(' ') };
  }
  /** Собирает программу из окна Си (или из окна Assembly, если выбран режим «только ассемблер»). */
  async function build() {
    stop();
    S.error = null; S.notes = ''; S.m = null; S.info = null; S.breaks.clear();
    S.dirty = false;
    S.builtCode = S.code;          // листинг показывает строки именно этого текста, даже если его потом правят
    if (S.compiler !== 'asm') {
      S.editAsm = false;
      try {
        if (S.compiler === 'builtin') {
          const r = E.compileC(S.code, S.cpu);
          S.asm = r.asm; S.info = { funcs: r.funcs, globals: r.globals };
          S.notes = r.warnings.map(w => `line ${w.line}: ${w.msg.split('\n').join(' — ')}`).join('\n');
        } else {
          setStatus('Compiling with gcc…');
          const r = await fetch('api/asm', { method: 'POST', body: JSON.stringify({ code: S.code, opt: S.compiler.slice(3) }) }).then(x => x.json());
          if (!r.ok) { S.error = { where: 'C', line: Number((/main\.c:(\d+)/.exec(r.compiler || '') || [])[1] || 0), message: r.compiler || r.error || 'gcc failed', hint: '', pre: true }; }
          else { S.asm = E.GCC_START + r.asm; S.notes = r.compiler || ''; }
        }
      } catch (e) {
        S.error = e instanceof TypeError && /fetch/i.test(e.message)
          ? { where: 'C', line: 0, message: 'the local server does not answer', hint: 'Код gcc выдаёт сервер учебника: запустите python server.py' }
          : toError(e, 'C');
      }
    }
    if (!S.error) assembleNow();
    refresh(true);
    save();
  }
  /** Собирает текст ассемблера S.asm и загружает программу. */
  function assembleNow() {
    try {
      S.m = new E.Machine(S.asm, { model: S.cpu, stdin: S.stdin });
      S.error = null;
      S.memAddr = null;
      index();
    } catch (e) {
      S.m = null;
      S.error = toError(e, 'Assembly');
    }
    S.prev = null; S.changed.clear();
  }
  /** Таблицы для быстрого поиска по адресу и по строке Си. */
  function index() {
    const p = S.m.prog;
    S.rowAt = new Map(p.rows.map((r, i) => [r.addr, i]));
    S.lineFirst = new Map();
    for (const r of p.rows) if (r.cline && !S.lineFirst.has(r.cline)) S.lineFirst.set(r.cline, r.addr);
    const inText = [...p.symbols].filter(([n, a]) => a >= p.sections.text[0] && a < p.sections.text[1] && !/^L\d/.test(n) && !DEBUG_LABEL.test(n));
    S.textSyms = inText.sort((a, b) => a[1] - b[1]);
    S.nameOf = new Map();
    for (const [n, a] of p.symbols) if (!S.nameOf.has(a) || /^L/.test(S.nameOf.get(a))) S.nameOf.set(a, n);
    // Текст команд и комментарии из исходного ассемблера. Одной строке может соответствовать две команды
    // (длинный условный переход 8086) — тогда показывается разобранный машинный код.
    S.perLine = new Map(); S.lineText = new Map(); S.comments = new Map();
    for (const r of p.rows) S.perLine.set(r.line, (S.perLine.get(r.line) || 0) + 1);
    S.asm.split(/\r?\n/).forEach((t, i) => {
      const m = /^((?:[^;"']|"[^"]*"|'[^']*')*)(?:;\s*(.*))?$/.exec(t);
      if (!m) return;
      S.lineText.set(i + 1, m[1].replace(/^\s*[\w.$@?]+:/, '').trim().replace(/\s+/g, ' '));
      if (m[2]) S.comments.set(i + 1, m[2].trim());
    });
    S.funcAt = [];
    if (S.info) S.funcAt = S.info.funcs.map(f => Object.assign({ addr: p.symbols.get(f.label) }, f)).sort((a, b) => a.addr - b.addr);
  }

  /* ================================================================ выполнение */
  const cpu = () => S.m.cpu;
  /** Запоминает состояние перед действием, чтобы потом подсветить изменения. */
  function mark() {
    const c = cpu();
    S.prev = { regs: Array.from(c.regs), seg: Array.from(c.seg), ip: c.ip, flags: Object.assign({}, c.flags), hist: S.m.history.length };
    S.changed.clear();
  }
  /** Один шаг с учётом изменённых байтов. */
  function step1() {
    const ok = S.m.step(true);
    const rec = S.m.history[S.m.history.length - 1];
    if (rec && S.changed.size < 4096) for (let i = 0; i < rec.journal.length; i += 2) S.changed.add(rec.journal[i]);
    return ok;
  }
  const can = () => S.m && S.m.state === 'ready';
  function stepInto() { if (!can() || S.running) return; S.resume = false; mark(); step1(); refresh(); }
  function stepBack() { if (!S.m || S.running) return; mark(); if (!S.m.back()) setStatus('Nothing to undo'); S.changed.clear(); refresh(); }
  /** Команда, после которой управление вернётся на следующую: вызов, прерывание, повтор, цикл. */
  function stepOver() {
    if (!can() || S.running) return;
    const c = cpu(), i = S.rowAt.get(c.ip), r = i == null ? null : S.m.prog.rows[i];
    if (!r || !r.ins || !/^(call|int|loop)/.test(r.ins.mn)) return stepInto();
    const next = r.addr + r.bytes.length, sp = c.sp;
    run((k) => k > 0 && cpu().ip === next && cpu().sp >= sp);
  }
  /** Шаг по строке Си: до первой команды другой строки в этой же функции или в вызвавшей. */
  function stepLine() {
    if (!can() || S.running) return;
    const c0 = rowNow();
    const from = c0 ? c0.cline : 0;
    let depth = 0;
    run((k) => {
      if (k === 0) return false;
      const r = rowNow();
      return depth <= 0 && r && r.cline && (r.cline !== from || S.lineFirst.get(r.cline) === r.addr);
    }, (before) => {
      // Глубина вызовов: call внутрь своей функции увеличивает её, ret уменьшает. Библиотека возвращается сама.
      if (!before || !before.ins) return;
      if (before.ins.mn === 'call' && cpu().ip !== before.addr + before.bytes.length) depth++;
      else if (before.ins.mn === 'ret') depth--;
    });
  }
  function rowNow() { const i = S.rowAt.get(cpu().ip); return i == null ? null : S.m.prog.rows[i]; }
  /**
   * Выполняет программу порциями, чтобы страница не застывала. done(k) — остановиться перед очередным шагом
   * (k — сколько шагов уже сделано); after(row) вызывается после каждого шага с выполненной командой.
   */
  function run(done, after) {
    if (!can()) return;
    mark();
    S.running = true;
    let k = 0;
    const tick = () => {
      if (!S.running) return;
      const slow = !done && S.speed < 100;
      const until = performance.now() + (slow ? 0 : 25);
      let go = true;
      do {
        if (k > 0 && S.breaks.has(cpu().ip) && !(done && done(k))) { go = false; break; }
        if (done && done(k)) { go = false; break; }
        const row = after ? rowNow() : null;
        if (slow) mark();
        const ok = step1();
        if (after) after(row);
        k++;
        if (!ok) { go = false; S.resume = S.m.state === 'waiting' && !done; break; }   // после ввода Run продолжится сам
      } while (performance.now() < until);
      if (!go) { S.running = false; refresh(); return; }
      if (slow) { refresh(); S.timer = setTimeout(tick, Math.round(1000 / Math.pow(1.06, S.speed))); }
      else { paintConsole(); S.timer = setTimeout(tick, 0); }
    };
    refresh();
    tick();
  }
  function runAll() { if (S.running) { stop(); refresh(); } else if (can()) run(null); }
  function stop() { S.running = false; clearTimeout(S.timer); }
  function reset() { stop(); if (!S.m) return; S.m.reset(S.stdin); S.prev = null; S.changed.clear(); refresh(true); }

  /* ================================================================ отрисовка */
  const COMPILERS = [['builtin', 'Built-in compiler'], ['gcc0', 'gcc -O0'], ['gcc1', 'gcc -O1'], ['gcc2', 'gcc -O2'], ['gccs', 'gcc -Os'], ['asm', 'No compiler: assembly']];
  const ICON = {
    back: '<path d="M17 5l-9 7 9 7zM6 5v14" />', step: '<path d="M7 5l9 7-9 7zM18 5v14"/>', run: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

  function render(main) {
    document.body.classList.add('emu-view');
    main.innerHTML = `
    <div class="emu">
      <div class="emu-bar" role="toolbar" aria-label="Emulator controls">
        <label>CPU <select id="emuCpu"><option value="8086">Intel 8086 (16-bit)</option><option value="486">Intel 486 (32-bit)</option></select></label>
        <label>Compiler <select id="emuComp">${COMPILERS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
        <label>Example <select id="emuEx"></select></label>
        <button class="btn primary" id="emuBuild" title="Compile and load the program (Ctrl+Enter)">Compile</button>
        <span class="emu-sep"></span>
        <button class="btn" id="emuReset" title="Start again from the beginning">${icon('reset')}Reset</button>
        <button class="btn" id="emuBack" title="Undo one instruction (Shift+F7)">${icon('back')}Back</button>
        <button class="btn" id="emuStep" title="One instruction (F7)">${icon('step')}Step</button>
        <button class="btn" id="emuOver" title="One instruction, calls in one go (F8)">Over</button>
        <button class="btn" id="emuLine" title="One line of C (F6)">C line</button>
        <button class="btn" id="emuRun" title="Run until a breakpoint or the end (F9)"></button>
        <label class="emu-speed" title="Speed of Run">Speed <input type="range" id="emuSpeed" min="0" max="100" step="5"></label>
        <button class="btn ghost" id="emuWin" title="Open the emulator in a separate window">New window</button>
      </div>
      <div class="emu-status" id="emuStatus" role="status"></div>
      <div class="emu-grid" id="emuGrid">
        <section class="emu-pane" data-pane="c">
          <header><b>C code</b><span class="emu-note" id="emuCNote"></span></header>
          <div class="emu-code" id="emuC"></div>
          <div class="emu-hsplit" id="emuHS" title="Drag to resize"></div>
          <div class="emu-console" id="emuConBox">
            <header><b>Console</b><span class="emu-note">program output and input</span></header>
            <pre id="emuOut" tabindex="0"></pre>
            <form id="emuForm"><input id="emuIn" autocomplete="off" spellcheck="false" aria-label="Input for the program" placeholder="input for the program, then Enter"><button class="btn" type="submit">Send</button><button class="btn ghost" type="button" id="emuEof" title="No more input">EOF</button></form>
          </div>
        </section>
        <div class="emu-vsplit" data-split="1" title="Drag to resize"></div>
        <section class="emu-pane" data-pane="a">
          <header><b>Assembly</b><span class="emu-note" id="emuANote"></span><button class="btn ghost" id="emuEdit"></button></header>
          <div class="emu-list" id="emuList" tabindex="0" aria-label="Machine instructions"></div>
          <div class="emu-code" id="emuA" hidden></div>
        </section>
        <div class="emu-vsplit" data-split="2" title="Drag to resize"></div>
        <section class="emu-pane" data-pane="r">
          <header><b id="emuRTitle">CPU</b><span class="emu-note" id="emuRNote"></span></header>
          <div class="emu-regs" id="emuRegs"></div>
          <div class="emu-tabs" role="tablist">${[['memory', 'Memory'], ['stack', 'Stack'], ['vars', 'Variables']].map(([k, t]) => `<button role="tab" data-tab="${k}">${t}</button>`).join('')}</div>
          <div class="emu-view" id="emuView"></div>
        </section>
      </div>
    </div>`;
    const $ = (id) => main.querySelector('#' + id);
    ui = { main, $, grid: $('emuGrid'), list: $('emuList'), regs: $('emuRegs'), view: $('emuView'), out: $('emuOut'), status: $('emuStatus') };
    ui.c = editor($('emuC'), S.code, 'text/x-csrc', (v) => { S.code = v; S.dirty = true; save(); paintStatus(); });
    ui.c.setOption('gutters', ['emu-bp', 'CodeMirror-linenumbers']);
    ui.c.on('gutterClick', (cm, line) => { const a = S.m && S.lineFirst.get(line + 1); if (a != null) toggleBreak(a); });
    ui.a = editor($('emuA'), S.asm, 'text/x-csrc', (v) => { S.asm = v; S.dirty = true; if (S.compiler === 'asm') save(); paintStatus(); });
    ui.a.setOption('mode', null);
    ui.a.setOption('tabSize', 8);
    bind();
    applySizes();
    if (!S.m && !S.error) build(); else refresh(true);
  }
  /** Редактор CodeMirror на всю высоту host. */
  function editor(host, text, mode, onChange) {
    const cm = CodeMirror(host, {
      value: text, mode, theme: 'ctut', lineNumbers: true, matchBrackets: true, autoCloseBrackets: mode !== null, indentUnit: 4, tabSize: 4,
      extraKeys: { Tab: (c) => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'), 'Ctrl-Enter': () => build() },
    });
    cm.on('change', (c, ch) => { if (ch.origin !== 'setValue') onChange(c.getValue()); });
    return cm;
  }
  function bind() {
    const { $, main } = ui;
    const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
    on('emuCpu', 'change', (e) => { S.cpu = e.target.value; if (S.cpu === '8086' && /^gcc/.test(S.compiler)) S.compiler = 'builtin'; build(); });
    on('emuComp', 'change', (e) => {
      S.compiler = e.target.value;
      if (/^gcc/.test(S.compiler)) S.cpu = '486';
      if (S.compiler === 'asm') S.editAsm = true;
      build();
    });
    on('emuEx', 'change', (e) => {
      const x = E.EXAMPLES.find(v => v.id === e.target.value);
      if (!x) return;
      S.example = x.id; S.stdin = x.stdin || '';
      if (x.cpu) S.cpu = x.cpu;
      if (x.lang === 'asm') { S.compiler = 'asm'; S.asm = x.code; S.editAsm = false; } else { S.code = x.code; if (S.compiler === 'asm') S.compiler = 'builtin'; ui.c.setValue(S.code); }
      build();
    });
    on('emuBuild', 'click', () => build());
    on('emuReset', 'click', reset); on('emuBack', 'click', stepBack); on('emuStep', 'click', stepInto);
    on('emuOver', 'click', stepOver); on('emuLine', 'click', stepLine); on('emuRun', 'click', runAll);
    on('emuSpeed', 'input', (e) => { S.speed = Number(e.target.value); save(); });
    on('emuWin', 'click', () => { const w = window.open(location.href.split('#')[0] + '#/emu', 'cmap-emu', 'width=1500,height=900'); if (w) w.focus(); });
    on('emuEdit', 'click', () => {
      if (S.editAsm) { S.editAsm = false; stop(); S.info = null; S.breaks.clear(); S.dirty = false; assembleNow(); refresh(true); } else { stop(); S.editAsm = true; refresh(true); ui.a.focus(); }
    });
    on('emuForm', 'submit', (e) => {
      e.preventDefault();
      if (!S.m) return;
      const v = $('emuIn').value + '\n';
      $('emuIn').value = '';
      const was = S.m.state;
      S.m.feed(v);
      if (was === 'waiting') {
        // Терминал показывает введённое. Программы на ассемблере печатают нажатые клавиши сами, если хотят.
        if (S.compiler !== 'asm') S.m.write(new TextEncoder().encode(v));
        if (S.resume) { S.resume = false; run(null); return; }
      }
      refresh();
    });
    on('emuEof', 'click', () => { if (S.m) { S.m.feedEof(); refresh(); } });
    main.querySelectorAll('.emu-tabs button').forEach(b => b.addEventListener('click', () => { S.tab = b.dataset.tab; paintView(); }));
    ui.list.addEventListener('click', (e) => {
      const g = e.target.closest('.bp');
      if (g) return toggleBreak(Number(g.parentNode.dataset.addr));
      const row = e.target.closest('[data-cline]');
      if (row && Number(row.dataset.cline)) { ui.c.setCursor(Number(row.dataset.cline) - 1, 0); ui.c.scrollIntoView(null, 60); }
    });
    ui.list.addEventListener('mouseover', (e) => { const r = e.target.closest('[data-cline]'); hoverLine(r ? Number(r.dataset.cline) : 0); });
    ui.list.addEventListener('mouseleave', () => hoverLine(0));
    ui.regs.addEventListener('click', (e) => { const r = e.target.closest('[data-mem]'); if (r) { S.tab = 'memory'; S.memAddr = Number(r.dataset.mem); paintView(); } });
    bindSplitters();
  }
  function hoverLine(n) {
    if (ui.hover === n) return;
    if (ui.hover) ui.c.removeLineClass(ui.hover - 1, 'background', 'emu-hover');
    ui.hover = n;
    if (n) ui.c.addLineClass(n - 1, 'background', 'emu-hover');
  }
  function toggleBreak(addr) {
    if (S.breaks.has(addr)) S.breaks.delete(addr); else S.breaks.add(addr);
    ui.list.querySelectorAll(`[data-addr="${addr}"]`).forEach(r => r.classList.toggle('brk', S.breaks.has(addr)));
    paintGutter();
  }
  function paintGutter() {
    ui.c.clearGutter('emu-bp');
    if (!S.m) return;
    for (const [line, addr] of S.lineFirst) {
      if (!S.breaks.has(addr)) continue;
      const d = document.createElement('span');
      d.className = 'emu-dot'; d.textContent = '●';
      ui.c.setGutterMarker(line - 1, 'emu-bp', d);
    }
  }
  /** Перетаскивание границ между окнами. Размеры колонок хранятся в долях, высота консоли — в пикселях. */
  function bindSplitters() {
    const drag = (el, move) => el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const mv = (ev) => { move(ev); applySizes(); };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); save(); ui.c.refresh(); ui.a.refresh(); };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
    });
    ui.main.querySelectorAll('.emu-vsplit').forEach(sp => drag(sp, (e) => {
      const k = sp.dataset.split === '1' ? ['c1', 'c2'] : ['c2', 'c3'];
      const a = sp.previousElementSibling.getBoundingClientRect(), b = sp.nextElementSibling.getBoundingClientRect();
      const total = S.sizes[k[0]] + S.sizes[k[1]], full = b.right - a.left;
      const part = Math.min(0.85, Math.max(0.15, (e.clientX - a.left) / full));
      S.sizes[k[0]] = total * part; S.sizes[k[1]] = total * (1 - part);
    }));
    drag(ui.$('emuHS'), (e) => { const r = ui.$('emuHS').parentNode.getBoundingClientRect(); S.sizes.con = Math.min(r.height - 120, Math.max(70, r.bottom - e.clientY)); });
  }
  function applySizes() {
    for (const k of ['c1', 'c2', 'c3']) ui.grid.style.setProperty('--' + k, S.sizes[k] + 'fr');
    ui.grid.style.setProperty('--con', S.sizes.con + 'px');
  }

  /* -------- статус */
  function setStatus(text, cls) { if (ui) { ui.status.textContent = text; ui.status.className = 'emu-status ' + (cls || ''); } }
  function paintStatus() {
    const m = S.m;
    if (S.error) {
      const e = S.error;
      ui.status.className = 'emu-status err';
      ui.status.innerHTML = `<b>${esc(e.where)}${e.line ? `, line ${e.line}` : ''}:</b> <span class="${e.pre ? 'pre' : ''}">${esc(e.message)}</span>${e.hint ? ` <i>${esc(e.hint)}</i>` : ''}`;
      return;
    }
    if (!m) return setStatus('Press Compile');
    const at = hex(cpu().ip, cpu().word * 2) + 'h';
    const stale = S.dirty ? ' · the text has changed, press Compile' : '';
    if (S.running) return setStatus('Running…' + stale, 'run');
    switch (m.state) {
      case 'ready': return setStatus(`Stopped at ${at} · ${cpu().steps} instruction(s) done` + stale);
      case 'waiting': return setStatus('The program is waiting for input: type it in the console and press Enter' + stale, 'wait');
      case 'done': return setStatus(`Finished, exit code ${m.exitCode} · ${cpu().steps} instruction(s)` + stale, 'ok');
      case 'halted': return setStatus(`The CPU has stopped (hlt) at ${at}` + stale, 'ok');
      case 'fault':
        ui.status.className = 'emu-status err';
        ui.status.innerHTML = `<b>${esc(m.fault.message)}</b> at ${at} <i>${esc(m.fault.hint)}</i>`;
    }
  }

  /** Перерисовывает всё. full — программа собрана заново: обновить и листинг. */
  function refresh(full) {
    if (!ui) return;
    const { $ } = ui;
    $('emuCpu').value = S.cpu; $('emuComp').value = S.compiler; $('emuSpeed').value = S.speed;
    for (const o of $('emuComp').options) if (/^gcc/.test(o.value)) o.disabled = S.cpu === '8086' || !(window.Runner && Runner.gcc);
    if (full) {
      $('emuEx').innerHTML = '<option value="">choose…</option>' + E.EXAMPLES.filter(x => !x.cpu || x.cpu === S.cpu || true).map(x => `<option value="${x.id}">${esc(x.title)}</option>`).join('');
      $('emuEx').value = S.example || '';
      if (ui.c.getValue() !== S.code) ui.c.setValue(S.code);
      const asmOnly = S.compiler === 'asm';
      ui.main.querySelector('.emu').classList.toggle('asm-only', asmOnly);
      $('emuCNote').textContent = asmOnly ? 'not used in this mode' : '';
      $('emuBuild').textContent = asmOnly ? 'Assemble' : 'Compile';
      const showEdit = S.editAsm || (!S.m && S.error && S.error.where === 'Assembly');
      $('emuA').hidden = !showEdit; ui.list.hidden = showEdit;
      $('emuEdit').textContent = showEdit ? 'Assemble' : 'Edit';
      $('emuEdit').title = showEdit ? 'Assemble the text and load the program' : 'Edit the assembly text';
      if (showEdit) { S.editAsm = true; if (ui.a.getValue() !== S.asm) ui.a.setValue(S.asm); }
      paintList();
      paintErrors();
      setTimeout(() => { if (ui) { ui.c.refresh(); ui.a.refresh(); } }, 0);
    }
    const ready = can();
    $('emuRun').innerHTML = S.running ? icon('pause') + 'Pause' : icon('run') + 'Run';
    for (const id of ['emuStep', 'emuOver', 'emuLine']) $(id).disabled = !ready || S.running;
    $('emuLine').disabled = !ready || S.running || !S.lineFirst || !S.lineFirst.size;
    $('emuRun').disabled = !ready && !S.running;
    $('emuBack').disabled = !S.m || S.running || !S.m.history.length;
    $('emuReset').disabled = !S.m;
    paintStatus();
    paintConsole();
    paintRegs();
    paintView();
    paintCurrent();
  }
  function paintErrors() {
    for (const cm of [ui.c, ui.a]) { if (cm.errLine != null) cm.removeLineClass(cm.errLine, 'background', 'emu-err'); cm.errLine = null; }
    const e = S.error;
    if (!e || !e.line) return;
    const cm = e.where === 'C' ? ui.c : ui.a;
    cm.errLine = e.line - 1;
    cm.addLineClass(cm.errLine, 'background', 'emu-err');
    cm.scrollIntoView({ line: e.line - 1, ch: 0 }, 60);
  }

  /* -------- листинг */
  function paintList() {
    const { list } = ui;
    if (!S.m) { list.innerHTML = `<p class="emu-empty">${S.error ? 'The program was not built.' : ''}</p>`; return; }
    const p = S.m.prog, w = S.m.cpu.word * 2, src = (S.builtCode || S.code).split('\n');
    const maxBytes = S.cpu === '8086' ? 6 : 7;
    let html = '', last = 0;
    const name = (a) => S.nameOf.get(a) || null;
    for (const r of p.rows) {
      for (const l of (r.labels || []).filter(x => !DEBUG_LABEL.test(x))) html += `<div class="lab${/^L\w*\d/.test(l) ? ' loc' : ''}">${esc(l)}:</div>`;
      if (S.compiler !== 'asm' && r.cline && r.cline !== last) html += `<div class="src" data-cline="${r.cline}"><span>${r.cline}</span>${esc((src[r.cline - 1] || '').trim())}</div>`;
      if (r.cline) last = r.cline;
      const bytes = r.bytes.slice(0, maxBytes).map(b => hex(b, 2)).join(' ') + (r.bytes.length > maxBytes ? '…' : '');
      const own = S.perLine.get(r.line) === 1 ? S.lineText.get(r.line) : '';     // как написано в тексте: с именами вместо адресов
      const text = r.ins ? paintIns(own || E.format(r.ins, name)) : `<span class="dat">db ${r.bytes.slice(0, 8).map(b => hex(b, 2) + 'h').join(', ')}${r.bytes.length > 8 ? ', …' : ''}</span>`;
      const cm = S.comments && S.comments.get(r.line);
      html += `<div class="ins${S.breaks.has(r.addr) ? ' brk' : ''}" data-addr="${r.addr}" data-cline="${r.cline}"><i class="bp" title="Breakpoint"></i><span class="ad">${hex(r.addr, w === 8 ? 5 : 4)}</span><span class="by">${bytes}</span><span class="op">${text}${cm ? ` <em>; ${esc(cm)}</em>` : ''}</span></div>`;
    }
    const data = p.sections.data[1] - p.sections.data[0] + p.sections.bss[1] - p.sections.bss[0];
    list.innerHTML = html;
    ui.$('emuANote').textContent = `${p.sections.text[1] - p.sections.text[0]} bytes of code${data ? `, ${data} of data` : ''}`;
    paintGutter();
  }
  function paintIns(t) {
    const i = t.indexOf(' ');
    const mn = i < 0 ? t : t.slice(0, i), rest = i < 0 ? '' : t.slice(i);
    return `<b>${esc(mn)}</b>` + esc(rest).replace(/\b(e?[abcd]x|[abcd][hl]|e?[sd]i|e?[sb]p|[cdesfg]s)\b/g, '<u>$1</u>');
  }
  /** Текущая команда и строка Си. */
  function paintCurrent() {
    if (ui.curLine != null) { ui.c.removeLineClass(ui.curLine, 'background', 'emu-cur'); ui.curLine = null; }
    ui.list.querySelectorAll('.cur').forEach(x => x.classList.remove('cur'));
    if (!S.m || S.m.state === 'done') return;
    const el = ui.list.querySelector(`.ins[data-addr="${cpu().ip}"]`);
    if (el) {
      el.classList.add('cur');
      // Прокручиваем только сам список: страница должна стоять на месте.
      const top = el.offsetTop - ui.list.offsetTop, h = ui.list.clientHeight;
      if (top < ui.list.scrollTop + 30 || top > ui.list.scrollTop + h - 50) ui.list.scrollTop = Math.max(0, top - h / 3);
    }
    const r = rowNow();
    if (r && r.cline && S.compiler !== 'asm') {
      ui.curLine = r.cline - 1;
      ui.c.addLineClass(ui.curLine, 'background', 'emu-cur');
      if (!S.running) ui.c.scrollIntoView({ line: ui.curLine, ch: 0 }, 40);
    }
  }

  /* -------- регистры */
  function paintRegs() {
    ui.$('emuRTitle').textContent = S.cpu === '8086' ? 'Intel 8086' : 'Intel 486';
    if (!S.m) { ui.regs.innerHTML = ''; return; }
    const c = cpu(), w = c.word, P = S.prev;
    const diff = (a, b) => P && a !== b ? ' chg' : '';
    const val = (r) => c.getReg(r, w);
    const was = (r) => P ? (w === 2 ? P.regs[r] & 0xFFFF : P.regs[r]) : 0;
    const dec = (v) => { const s = w === 2 ? (v << 16) >> 16 : v | 0; return s < 0 ? `${s} / ${v}` : String(v); };
    const names = w === 2 ? E.R16 : E.R32;
    const cell = (r, half) => {
      const v = val(r), t = hex(v, w * 2);
      const body = half ? `<span class="hi">${t.slice(0, -4)}</span><span class="h8">${t.slice(-4, -2)}</span><span class="l8">${t.slice(-2)}</span>` : t;
      return `<button class="reg${diff(v, was(r))}" data-mem="${c.lin(r === 4 || r === 5 ? 2 : 3, v)}" title="${names[r].toUpperCase()} = ${dec(v)} — show this address in memory"><i>${names[r].toUpperCase()}</i><b>${body}</b><em>${dec(v)}</em></button>`;
    };
    let h = '<div class="rg">' + [0, 3, 1, 2].map(r => cell(r, true)).join('') + [6, 7, 5, 4].map(r => cell(r)).join('') + '</div><div class="rg small">';
    const ipv = hex(c.ip, w * 2);
    h += `<span class="reg${diff(c.ip, P && P.ip)}"><i>${w === 2 ? 'IP' : 'EIP'}</i><b>${ipv}</b></span>`;
    if (w === 2) for (const s of [1, 3, 2, 0]) h += `<span class="reg${diff(c.seg[s], P && P.seg[s])}"><i>${E.SEG[s].toUpperCase()}</i><b>${hex(c.seg[s], 4)}</b></span>`;
    h += '</div><div class="fl">';
    const FL = { cf: 'carry: unsigned overflow', zf: 'zero: the result is 0', sf: 'sign: the top bit of the result', of: 'overflow: signed overflow', pf: 'parity of the low byte', af: 'carry from bit 3', df: 'direction of string instructions', if: 'interrupts are allowed' };
    for (const f in FL) h += `<span class="flag${c.flags[f] ? ' on' : ''}${P && P.flags[f] !== c.flags[f] ? ' chg' : ''}" title="${FL[f]}">${f.toUpperCase()} ${c.flags[f]}</span>`;
    ui.regs.innerHTML = h + '</div>';
    const r = rowNow();
    ui.$('emuRNote').textContent = r && r.ins && S.m.state === 'ready' ? 'next: ' + E.format(r.ins, (a) => S.nameOf.get(a) || null) : '';
  }

  /* -------- память, стек, переменные */
  function paintView() {
    ui.main.querySelectorAll('.emu-tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
    if (!S.m) { ui.view.innerHTML = ''; return; }
    if (S.tab === 'memory') paintMemory(); else if (S.tab === 'stack') paintStack(); else paintVars();
  }
  /** Линейный адрес для показа: у 8086 рядом печатается и смещение в сегменте. */
  function addrText(a) {
    if (S.cpu === '8086') { const base = cpu().seg[3] * 16; return a >= base && a < base + 0x10000 ? hex(cpu().seg[3], 4) + ':' + hex(a - base, 4) : hex(a, 5); }
    return hex(a, 5);
  }
  function paintMemory() {
    const c = cpu(), p = S.m.prog;
    const dsBase = c.bits === 16 ? c.seg[3] * 16 : 0;
    if (S.memAddr == null) S.memAddr = dsBase + (p.sections.data[1] > p.sections.data[0] ? p.sections.data[0] : p.origin);
    const cols = ui.view.clientWidth < 640 ? 8 : 16, rows = 16;
    let start = Math.max(0, Math.min(c.memSize - cols * rows, Math.floor(S.memAddr / cols) * cols));
    const sp = c.lin(2, c.sp), ip = c.lin(1, c.ip);
    const r = rowNow(), ilen = r ? r.bytes.length : 0;
    let h = `<form class="mem-nav" id="memForm"><input id="memIn" value="${addrText(start)}" aria-label="Address" spellcheck="false" title="Address: 1234, 0700:0100, a register or a name"><button class="btn" type="submit">Go</button>
      <button class="btn ghost" type="button" data-go="data">Data</button><button class="btn ghost" type="button" data-go="code">Code</button><button class="btn ghost" type="button" data-go="sp">Stack</button>
      <button class="btn ghost" type="button" data-go="up" aria-label="Previous page">▲</button><button class="btn ghost" type="button" data-go="down" aria-label="Next page">▼</button></form><div class="mem">`;
    for (let y = 0; y < rows; y++) {
      const a = start + y * cols;
      let by = '', tx = '';
      for (let x = 0; x < cols; x++) {
        const q = a + x, v = c.mem[q];
        const cls = [S.changed.has(q) ? 'chg' : '', q >= ip && q < ip + ilen ? 'ip' : '', q >= sp && q < sp + c.word ? 'sp' : ''].filter(Boolean).join(' ');
        by += `<span${cls ? ` class="${cls}"` : ''} title="${addrText(q)} = ${v}">${hex(v, 2)}</span>`;
        tx += esc(v >= 32 && v < 127 ? String.fromCharCode(v) : '·');
      }
      h += `<div><i>${addrText(a)}</i><code>${by}</code><u>${tx}</u></div>`;
    }
    ui.view.innerHTML = h + '</div><p class="mem-key"><span class="chg">changed</span> <span class="ip">next instruction</span> <span class="sp">top of the stack</span></p>';
    const go = (a) => { S.memAddr = Math.max(0, a); paintMemory(); };
    ui.view.querySelector('#memForm').addEventListener('submit', (e) => { e.preventDefault(); const a = parseAddr(ui.view.querySelector('#memIn').value); if (a != null) go(a); else setStatus('Unknown address', 'err'); });
    ui.view.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.go;
      go(k === 'data' ? dsBase + (p.sections.data[1] > p.sections.data[0] ? p.sections.data[0] : p.sections.bss[0]) : k === 'code' ? ip : k === 'sp' ? sp : start + (k === 'up' ? -1 : 1) * cols * rows);
    }));
  }
  /** Адрес из текста: число, сегмент:смещение, регистр или имя переменной. null — не понять. */
  function parseAddr(t) {
    const c = cpu(), s = t.trim();
    const seg = /^([0-9a-f]+)h?:([0-9a-f]+)h?$/i.exec(s);
    if (seg) return (parseInt(seg[1], 16) * 16 + parseInt(seg[2], 16)) & 0xFFFFF;
    const low = s.toLowerCase();
    let i = E.R32.indexOf(low);
    if (i < 0) i = E.R16.indexOf(low);
    if (i >= 0) return c.lin(i === 4 || i === 5 ? 2 : 3, c.getReg(i, c.word));
    for (const n of [s, '_' + s]) if (S.m.prog.symbols.has(n)) return c.lin(3, S.m.prog.symbols.get(n));
    return /^(0x)?[0-9a-f]+h?$/i.test(s) ? parseInt(s.replace(/^0x/i, '').replace(/h$/i, ''), 16) & 0xFFFFF : null;
  }
  /** Функция, которой принадлежит адрес кода. */
  function funcOf(ip) {
    let f = null;
    for (const x of S.funcAt) if (x.addr <= ip) f = x;
    return f && ip < S.m.prog.sections.text[1] ? f : null;
  }
  function symOf(ip) {
    let s = null;
    for (const x of S.textSyms || []) if (x[1] <= ip) s = x;
    return s ? s[0] + (ip > s[1] ? '+' + (ip - s[1]) : '') : null;
  }
  /**
   * Кадры стека по цепочке BP: [{ f, bp }]. Пока пролог не выполнен (или эпилог уже снял кадр), у функции
   * своего кадра нет: она попадает в список с bp = null.
   */
  function frames() {
    const c = cpu(), w = c.word, out = [];
    if (!S.funcAt.length) return out;
    let ip = c.ip, bp = c.getReg(5, w), f = funcOf(ip);
    if (!f) return out;
    const i = S.rowAt.get(ip), row = i == null ? null : S.m.prog.rows[i];
    const noFrame = ip < f.addr + 3 || (row && row.ins && row.ins.mn === 'ret');
    if (noFrame) {
      out.push({ f, bp: null });
      ip = c.rd(c.lin(2, c.sp + (ip === f.addr + 1 ? w : 0)), w);
      f = funcOf(ip);
    }
    for (let n = 0; f && n < 40; n++) {
      out.push({ f, bp });
      const a = c.lin(2, bp);
      if (a + 2 * w > c.memSize || bp < 0x100) break;
      ip = c.rd(c.lin(2, bp + w), w);
      bp = c.rd(a, w);
      f = funcOf(ip);
    }
    return out;
  }
  function paintStack() {
    const c = cpu(), w = c.word, top = S.m.stackTop, sp = c.sp, bp = c.getReg(5, w);
    const fr = frames();
    const note = new Map();       // смещение в стеке -> подпись
    for (const { f, bp: b } of fr) {
      if (b == null) {               // кадра ещё нет (или уже нет): адрес возврата — на вершине или под сохранённым BP
        const pushed = c.ip === f.addr + 1;
        if (pushed) note.set(sp, 'saved ' + (w === 2 ? 'BP' : 'EBP'));
        note.set(sp + (pushed ? w : 0), 'return address');
        continue;
      }
      note.set(b, 'saved ' + (w === 2 ? 'BP' : 'EBP'));
      note.set(b + w, 'return address');
      for (const v of f.vars) if (!note.has(b + v.off) || v.param) note.set(b + v.off, (v.param ? 'argument ' : '') + v.name + (v.type.kind === 'array' ? '[0]' : '') + ` (${f.name})`);
    }
    let h = '<div class="stk">';
    const n = Math.min(64, Math.ceil((top + w - sp) / w));
    if (sp > top) h += '<p class="emu-empty">The stack is empty.</p>';
    for (let i = 0; i < n; i++) {
      const o = sp + i * w, a = c.lin(2, o);
      if (a + w > c.memSize) break;
      const v = c.rd(a, w);
      const code = v >= S.m.prog.sections.text[0] && v < S.m.prog.sections.text[1] ? symOf(v) : null;
      let t = note.get(o) || '';
      if (code && (!t || t === 'return address')) t = (t || 'code?') + ' → ' + code;
      // Мелкие переменные, которые начинаются внутри этого слова.
      for (let k = 1; k < w; k++) if (note.has(o + k)) t += (t ? ', ' : '') + note.get(o + k);
      h += `<div class="${S.changed.has(a) ? 'chg ' : ''}${o === bp ? 'bp' : ''}"><i>${hex(o, w === 2 ? 4 : 5)}</i><b>${hex(v, w * 2)}</b><em>${w === 2 ? (v << 16) >> 16 : v | 0}</em><span>${i === 0 ? '<u>SP</u> ' : ''}${o === bp ? '<u>BP</u> ' : ''}${esc(t)}</span></div>`;
    }
    ui.view.innerHTML = h + '</div>' + (n === 64 ? '<p class="emu-empty">… deeper values are not shown</p>' : '');
  }
  /** Значение переменной типа t (снимок типа из cc.js) по смещению off. */
  function fmt(t, off, depth) {
    const c = cpu();
    try {
      switch (t.kind) {
        case 'int': {
          let v = c.rd(c.lin(3, off), t.size);
          if (t.signed) v = t.size === 1 ? (v << 24) >> 24 : t.size === 2 ? (v << 16) >> 16 : v | 0;
          return t.char && v >= 32 && v < 127 ? `${v} '${String.fromCharCode(v)}'` : String(v);
        }
        case 'ptr': {
          const v = c.rd(c.lin(3, off), t.size);
          if (!v) return 'NULL';
          let s = '0x' + hex(v, t.size * 2);
          const sym = S.nameOf.get(v);
          if (sym && !/^L/.test(sym)) s += ` → ${sym.replace(/^_/, '')}`;
          if (t.text) { let q = ''; for (let i = 0; i < 24; i++) { const b = c.rd(c.lin(3, v + i), 1); if (!b) break; q += b >= 32 && b < 127 ? String.fromCharCode(b) : '·'; } s += ` "${q}"`; }
          return s;
        }
        case 'array': {
          if (t.of.kind === 'int' && t.of.char) { let q = ''; for (let i = 0; i < Math.min(t.len, 40); i++) { const b = c.rd(c.lin(3, off + i), 1); if (!b) break; q += b >= 32 && b < 127 ? String.fromCharCode(b) : '·'; } return `"${q}"`; }
          const n = Math.min(t.len, depth ? 4 : 12), parts = [];
          for (let i = 0; i < n; i++) parts.push(fmt(t.of, off + i * t.of.size, (depth || 0) + 1));
          return '{' + parts.join(', ') + (t.len > n ? ', …' : '') + '}';
        }
        case 'struct': return '{' + t.fields.slice(0, 8).map(f => `${f.name}=${fmt(f.type, off + f.off, (depth || 0) + 1)}`).join(', ') + '}';
      }
    } catch (e) { return '?'; }
    return '?';
  }
  function paintVars() {
    if (!S.info) { ui.view.innerHTML = '<p class="emu-empty">Variables are shown for C programs built by the built-in compiler.</p>'; return; }
    const c = cpu(), p = S.m.prog;
    const bytesChanged = (off, n) => { for (let i = 0; i < n; i++) if (S.changed.has(c.lin(3, off + i))) return true; return false; };
    const row = (name, t, off) => `<tr class="${bytesChanged(off, t.size) ? 'chg' : ''}"><td>${esc(name)}</td><td>${esc(t.name)}</td><td>${esc(fmt(t, off))}</td><td><button class="lnk" data-a="${c.lin(3, off)}" title="Show in memory">${hex(off, 4)}</button></td></tr>`;
    let h = '<table class="emu-vars">';
    const fr = frames();
    fr.forEach(({ f, bp }, i) => {
      h += `<tr class="fn"><th colspan="4">${i ? 'called from ' : ''}${esc(f.name)}()</th></tr>`;
      if (bp == null) h += '<tr><td colspan="4" class="emu-empty">the frame is not ready yet</td></tr>';
      else for (const v of f.vars) h += row(v.name, v.type, bp + v.off);
    });
    if (S.info.globals.length) {
      h += '<tr class="fn"><th colspan="4">global and static</th></tr>';
      for (const g of S.info.globals) h += row(g.name, g.type, p.symbols.get(g.label));
    }
    ui.view.innerHTML = h + '</table>';
    ui.view.querySelectorAll('.lnk').forEach(b => b.addEventListener('click', () => { S.tab = 'memory'; S.memAddr = Number(b.dataset.a); paintView(); }));
  }

  /* -------- консоль */
  function paintConsole() {
    if (!S.m) { ui.out.textContent = S.notes || ''; return; }
    const t = S.m.text();
    if (ui.lastOut !== t || S.notes !== ui.lastNotes) {
      ui.out.innerHTML = (S.notes ? `<span class="warn">${esc(S.notes)}</span>\n` : '') + esc(t.length > 60000 ? t.slice(-60000) : t);
      ui.out.scrollTop = ui.out.scrollHeight;
      ui.lastOut = t; ui.lastNotes = S.notes;
    }
    ui.$('emuForm').classList.toggle('wait', S.m.state === 'waiting');
  }

  /* -------- клавиши */
  document.addEventListener('keydown', (e) => {
    if (!ui || !document.body.classList.contains('emu-view')) return;
    const act = { F6: stepLine, F7: e.shiftKey ? stepBack : stepInto, F8: stepOver, F9: runAll }[e.key];
    if (!act || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    act();
  });

  /** Уход со вкладки: выполнение останавливается, состояние остаётся. */
  function leave() {
    if (!ui) return;
    stop();
    document.body.classList.remove('emu-view');
    ui = null;
  }
  /** Открывает вкладку с готовой программой (кнопка в уроке). p: { code, cpu, compiler }; compiler 'asm' — code на ассемблере. */
  function open(p) {
    stop();
    S.cpu = p.cpu || '486'; S.compiler = p.compiler || 'builtin'; S.example = ''; S.stdin = p.stdin || '';
    if (S.compiler === 'asm') S.asm = p.code; else S.code = p.code;
    S.editAsm = false;
    location.hash = '#/emu';
    build();
  }
  window.EmuUI = { render, leave, open, state: S };
})();
