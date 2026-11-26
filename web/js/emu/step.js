/* Ассемблер внутри уроков: подсветка текста, пошаговый отладчик (AsmDebugger) и блок «Си -> ассемблер» (W.renderC2Asm).
   Выполняет программы Emu.Machine; собирает их Emu.buildProgram. Наружу: window.AsmDebugger, Widgets.renderC2Asm. */
'use strict';
(function () {
  const E = window.Emu, W = window.Widgets;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = E.hex;
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------------------------------------------------------------- подсветка */
  CodeMirror.defineMode('ctut-asm', () => ({
    startState: () => ({ first: true }),
    token(s, st) {
      if (s.sol()) st.first = true;
      if (s.eatSpace()) return null;
      if (s.match(/^[;#].*/)) return 'comment';
      if (s.match(/^"(?:\\.|[^"\\])*"?/) || s.match(/^'(?:\\.|[^'\\])*'?/)) return 'string';
      if (s.match(/^(?:0x[0-9a-f]+|[0-9][0-9a-f]*h\b|[01]+b\b|[0-9]+)/i)) return 'number';
      if (s.match(/^[.\w$@?]+(?=\s*:(?!:))/) && st.first) return 'def';
      if (s.match(/^\.\w+/)) { st.first = false; return 'meta'; }
      const m = s.match(/^[A-Za-z_$@?][\w$@?.]*/);
      if (m) {
        const w = m[0].toLowerCase();
        if (/^(e?[abcd]x|[abcd][hl]|e?[sd]i|e?[sb]p|[cdesfg]s)$/.test(w)) { st.first = false; return 'variable-2'; }
        if (/^(byte|word|dword|ptr|offset|flat|short|db|dw|dd|dup|equ|org|proc|endp)$/.test(w)) { st.first = false; return 'type'; }
        if (st.first) { if (!/^rep/.test(w)) st.first = false; return 'keyword'; }
        return 'variable';
      }
      s.next();
      return null;
    },
  }));

  /* ---------------------------------------------------------------- отладчик */
  const FLAGS = { cf: 'carry: unsigned overflow', zf: 'zero: the result is 0', sf: 'sign: the top bit of the result', of: 'overflow: signed overflow', df: 'direction of string instructions' };
  const SERVICE = /^L(text|FB|FE|BB|BE|VL|COLD|HOT|C)|^_start$/;      // служебные имена компилятора

  class AsmDebugger {
    /** pg: { editor, getCode, getStdin, lang, cpu, mount, onDebugExit }. */
    constructor(pg) { this.pg = pg; this.cm = pg.editor; this.breaks = new Set(); }

    start() {
      this.el = el('<div class="asm-dbg"></div>');
      this.pg.mount.innerHTML = '';
      this.pg.mount.appendChild(this.el);
      this.cm.setOption('readOnly', true);
      this.onGutter = (cm, line, gutter) => {
        if (gutter !== 'CodeMirror-linenumbers') return;
        if (this.breaks.has(line + 1)) this.breaks.delete(line + 1); else this.breaks.add(line + 1);
        this.cm.toggleLineClass(line, 'gutter', 'asm-break');
      };
      this.cm.on('gutterClick', this.onGutter);
      this.load();
    }
    /** Собирает программу заново и встаёт на первую команду. */
    load() {
      this.error = null; this.prev = null;
      this.prog = null; this.m = null;
      try {
        this.prog = E.buildProgram({ lang: this.pg.lang, cpu: this.pg.cpu, code: this.pg.getCode() });
        this.m = new E.Machine(this.prog.asm, { model: this.prog.cpu, stdin: this.pg.getStdin() });
        this.m.feedEof();
      } catch (e) { this.error = E.buildError(e, this.prog); }
      this.render();
    }
    stop() {
      this.cm.off('gutterClick', this.onGutter);
      this.cm.setOption('readOnly', false);
      for (const n of this.breaks) if (n <= this.cm.lineCount()) this.cm.removeLineClass(n - 1, 'gutter', 'asm-break');
      this.highlight(0);
      this.el.remove();
      if (this.pg.onDebugExit) this.pg.onDebugExit();
    }
    mark() {
      const c = this.m.cpu;
      this.prev = { regs: Array.from(c.regs), flags: Object.assign({}, c.flags), seg: Array.from(c.seg), mem: new Map(this.watch().map(w => [w.name, w.hex])) };
      this.changed = new Set();
    }
    one() {
      const ok = this.m.step(true);
      const rec = this.m.history[this.m.history.length - 1];
      if (rec) for (let i = 0; i < rec.journal.length; i += 2) this.changed.add(rec.journal[i]);
      return ok;
    }
    row() { return this.m.prog.rows.find(r => r.addr === this.m.cpu.ip) || null; }
    step() { if (this.ready()) { this.mark(); this.one(); this.render(); } }
    back() { if (this.m && this.m.history.length) { this.mark(); this.m.back(); this.changed.clear(); this.render(); } }
    /** Вызов, прерывание, цикл loop и повтор — одним действием. */
    over() {
      if (!this.ready()) return;
      const r = this.row();
      if (!r || !r.ins || !/^(call|int|loop)/.test(r.ins.mn)) return this.step();
      const next = r.addr + r.bytes.length, sp = this.m.cpu.sp;
      this.mark();
      this.until(() => this.m.cpu.ip === next && this.m.cpu.sp >= sp);
    }
    run() {
      if (!this.ready()) return;
      this.mark();
      this.until(() => this.breaks.size && this.breaks.has(E.lineAt(this.m, this.prog)));
    }
    until(done) {
      let n = 0;
      while (n++ < 2e6 && this.one()) if (done()) break;
      this.note = n >= 2e6 ? 'paused after many instructions' : '';
      this.render();
    }
    ready() { return this.m && this.m.state === 'ready'; }

    highlight(line) {
      if (this.lineHandle != null) this.cm.removeLineClass(this.lineHandle, 'background', 'cm-line-current');
      this.lineHandle = null;
      if (line > 0 && line <= this.cm.lineCount()) {
        this.lineHandle = this.cm.addLineClass(line - 1, 'background', 'cm-line-current');
        this.cm.scrollIntoView({ line: line - 1, ch: 0 }, 60);
      }
    }
    /** Переменные секций данных: имя и байты (не больше 16). */
    watch() {
      const p = this.m.prog, c = this.m.cpu, base = c.bits === 16 ? c.seg[3] * 16 : 0;
      const inData = (a) => a >= p.sections.data[0] && a < p.sections.data[1] || a >= p.sections.bss[0] && a < p.sections.bss[1];
      // В программе .COM данные лежат вместе с кодом: берём метки, под которыми стоят данные.
      const codeData = new Set(p.rows.filter(r => !r.ins).flatMap(r => r.labels || []));
      const list = [...p.symbols].filter(([n, a]) => (inData(a) || codeData.has(n)) && !SERVICE.test(n)).sort((a, b) => a[1] - b[1]);
      const ends = [...new Set([...p.symbols.values(), p.sections.data[1], p.sections.bss[1], p.end])].sort((a, b) => a - b);
      return list.slice(0, 24).map(([name, a]) => {
        const end = ends.find(x => x > a) || a + 4, n = Math.min(16, end - a);
        const bytes = [];
        for (let i = 0; i < n; i++) bytes.push(c.mem[(base + a + i) & 0xFFFFF]);
        return { name, addr: a, lin: base + a, bytes, more: end - a > n, hex: bytes.map(b => hex(b, 2)).join(' ') };
      });
    }
    render() {
      const m = this.m;
      let status, cls = '';
      if (this.error) {
        this.highlight(this.error.line);
        status = `<b>${esc(CVM.where(this.pg.getCode(), this.error.line))}:</b> ${esc(this.error.message)}<div class="hint">${esc(this.error.hint)}</div>`;
        cls = 'err';
      } else {
        const r = this.row(), line = m.state === 'done' ? 0 : E.lineAt(m, this.prog);
        this.highlight(line);
        if (m.state === 'done') { status = `finished, exit code ${m.exitCode} · ${m.cpu.steps} instructions`; cls = 'ok'; }
        else if (m.state === 'fault') { status = `<b>${esc(m.fault.message)}</b><div class="hint">${esc(m.fault.hint || '')}</div>`; cls = 'err'; }
        else if (m.state === 'halted') { status = 'the CPU has stopped (hlt)'; cls = 'ok'; }
        else status = (this.note ? esc(this.note) + ' · ' : '') + 'next: <code>' + (r && r.ins ? esc(E.format(r.ins, (a) => this.name(a))) : hex(m.cpu.ip, m.cpu.word * 2)) + '</code>';
      }
      this.note = '';
      const off = this.ready() ? '' : 'disabled';
      this.el.innerHTML = `
        <div class="dbg-bar">
          <button class="btn primary" data-a="step" ${off} title="One instruction">Step</button>
          <button class="btn" data-a="over" ${off} title="Calls in one go">Over</button>
          <button class="btn" data-a="back" ${m && m.history.length ? '' : 'disabled'} title="Undo one instruction">Back</button>
          <button class="btn" data-a="run" ${off} title="Run to a breakpoint (click a line number) or to the end">Run</button>
          <button class="btn ghost" data-a="load">Restart</button>
          <button class="btn ghost" data-a="stop">Stop</button>
        </div>
        <div class="asm-status ${cls}">${status}</div>
        ${m ? `<div class="emu-regs">${this.regs()}</div><div class="asm-cols"><div><h4>Stack</h4>${this.stack()}</div><div><h4>Data</h4>${this.data()}</div><div><h4>Output</h4><pre class="dbg-out">${esc(m.text())}</pre></div></div>` : ''}`;
      this.el.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => this[b.dataset.a]()));
    }
    name(a) {
      for (const [n, v] of this.m.prog.symbols) if (v === a && !SERVICE.test(n)) return n;
      return null;
    }
    regs() {
      const c = this.m.cpu, w = c.word, P = this.prev;
      const names = w === 2 ? E.R16 : E.R32;
      const dec = (v) => { const s = w === 2 ? (v << 16) >> 16 : v | 0; return s < 0 ? `${s} / ${v}` : String(v); };
      const cell = (r) => {
        const v = c.getReg(r, w), was = P ? (w === 2 ? P.regs[r] & 0xFFFF : P.regs[r]) : v, t = hex(v, w * 2);
        const body = r < 4 ? `${esc(t.slice(0, -4))}<span class="h8">${t.slice(-4, -2)}</span><span class="l8">${t.slice(-2)}</span>` : t;
        return `<span class="reg${P && v !== was ? ' chg' : ''}"><i>${names[r].toUpperCase()}</i><b>${body}</b><em>${dec(v)}</em></span>`;
      };
      let h = '<div class="rg">' + [0, 3, 1, 2, 6, 7, 5, 4].map(cell).join('') + '</div><div class="fl">';
      for (const f in FLAGS) h += `<span class="flag${c.flags[f] ? ' on' : ''}${P && P.flags[f] !== c.flags[f] ? ' chg' : ''}" title="${FLAGS[f]}">${f.toUpperCase()} ${c.flags[f]}</span>`;
      if (w === 2) for (const s of [1, 3, 2, 0]) h += `<span class="flag">${E.SEG[s].toUpperCase()} ${hex(c.seg[s], 4)}</span>`;
      return h + '</div>';
    }
    stack() {
      const c = this.m.cpu, w = c.word, sp = c.sp, bp = c.getReg(5, w), top = this.m.stackTop;
      if (sp >= top + (w === 4 ? 0 : 0) && sp > top) return '<p class="mem-empty">empty</p>';
      let h = '<div class="stk">';
      for (let i = 0; i < 10; i++) {
        const o = sp + i * w;
        if (o > top) break;
        const a = c.lin(2, o), v = c.rd(a, w);
        const sym = v >= this.m.prog.sections.text[0] && v < this.m.prog.sections.text[1] ? 'code' : '';
        h += `<div class="${this.changed && this.changed.has(a) ? 'chg ' : ''}${o === bp ? 'bp' : ''}"><i>${hex(o, w === 2 ? 4 : 5)}</i><b>${hex(v, w * 2)}</b><em>${w === 2 ? (v << 16) >> 16 : v | 0}</em><span>${i === 0 ? '<u>SP</u> ' : ''}${o === bp ? '<u>BP</u> ' : ''}${o === top && w === 4 ? 'return to the system' : sym}</span></div>`;
      }
      return h + '</div>';
    }
    data() {
      const list = this.watch();
      if (!list.length) return '<p class="mem-empty">no data</p>';
      return '<table class="asm-data">' + list.map(x => {
        const text = x.bytes.every(b => b === 0 || b === 10 || b >= 32 && b < 127) && x.bytes.filter(b => b >= 32).length > 2 ? x.bytes.map(b => b >= 32 ? String.fromCharCode(b) : '·').join('') : '';
        const num = !text && x.bytes.length === 4 ? (x.bytes[0] | x.bytes[1] << 8 | x.bytes[2] << 16 | x.bytes[3] << 24) : null;
        const chg = this.prev && this.prev.mem.get(x.name) !== x.hex;
        return `<tr class="${chg ? 'chg' : ''}"><td>${esc(x.name)}</td><td>${x.hex}${x.more ? ' …' : ''}</td><td>${text ? '"' + esc(text) + '"' : num != null ? num : ''}</td></tr>`;
      }).join('') + '</table>';
    }
  }
  window.AsmDebugger = AsmDebugger;

  /* ---------------------------------------------------------------- Си -> ассемблер */
  const COMPILERS = [['builtin', 'Built-in compiler'], ['0', 'gcc -O0'], ['1', 'gcc -O1'], ['2', 'gcc -O2'], ['s', 'gcc -Os']];
  const DEBUG_LABEL = /^\s*L(text|FB|FE|BB|BE|VL|COLD|HOT|etext)\w*:/;
  /** Листинг без служебных директив, с заголовками из строк Си. Возвращает HTML. */
  function listing(asm, src) {
    const lines = src.split('\n');
    let html = '', cline = 0, shown = 0, skip = false;
    for (const raw of asm.split(/\r?\n/)) {
      if (/^\s*\.section\s+\.(debug|eh_frame|drectve)/.test(raw)) { skip = true; continue; }
      if (skip && /^\s*\.(text|data|bss|section)\b/.test(raw)) skip = false;
      if (skip) continue;
      const loc = /^\s*\.loc\s+(\d+)\s+(\d+)/.exec(raw);
      if (loc) { cline = loc[1] === '1' ? +loc[2] : 0; continue; }
      if (!raw.trim() || DEBUG_LABEL.test(raw)) continue;
      if (/^\s*\.(?!(?:long|int|word|short|byte|ascii|asciz|string|space|zero|comm|lcomm)\b)/.test(raw)) continue;
      if (/^\S+:/.test(raw)) { html += `<div class="lab${/^L\w*\d/.test(raw) ? ' loc' : ''}">${esc(raw.trim())}</div>`; continue; }
      if (cline && cline !== shown) { html += `<div class="src"><span>${cline}</span>${esc((lines[cline - 1] || '').trim())}</div>`; shown = cline; }
      const t = raw.trim().replace(/\s+/g, ' '), i = t.indexOf(' ');
      const mn = i < 0 ? t : t.slice(0, i), rest = i < 0 ? '' : t.slice(i);
      html += `<div class="ins"><span class="op"><b>${esc(mn)}</b>${esc(rest).replace(/\b(e?[abcd]x|[abcd][hl]|e?[sd]i|e?[sb]p)\b/g, '<u>$1</u>')}</span></div>`;
    }
    return html;
  }
  /** Блок урока ```c2asm: слева текст на Си (можно править), справа — что из него получил компилятор. */
  W.renderC2Asm = function (host, block) {
    const box = el(`<div class="c2asm"><div class="pg-toolbar"><button class="btn primary" data-a="go">Compile</button>
      <select data-a="comp" title="Compiler">${COMPILERS.filter(([v]) => v === 'builtin' || Runner.gcc).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
      <span class="spacer"></span><button class="btn ghost" data-a="emu" title="Run step by step in the Emulator tab">Open in Emulator</button></div>
      <div class="c2asm-cols"><div class="c2asm-c"></div><div class="emu-list c2asm-a" tabindex="0" aria-label="Assembly"></div></div></div>`);
    host.appendChild(box);
    const q = (s) => box.querySelector(s);
    const cm = W.makeEditor(q('.c2asm-c'), block.code, false);
    const comp = q('[data-a=comp]'), out = q('.c2asm-a');
    comp.value = [...comp.options].some(o => o.value === block.compiler) ? block.compiler : 'builtin';
    async function go() {
      const src = cm.getValue() + '\n';
      out.innerHTML = '<p class="emu-empty">Compiling…</p>';
      try {
        if (comp.value === 'builtin') out.innerHTML = listing(E.compileC(src, '486').asm, src);
        else {
          const r = await fetch('api/asm', { method: 'POST', body: JSON.stringify({ code: src, opt: comp.value }) }).then(x => x.json());
          out.innerHTML = r.ok ? listing(r.asm, src) : `<p class="emu-empty">${esc(r.compiler || r.error || 'gcc failed')}</p>`;
        }
      } catch (e) {
        const own = e instanceof CVM.CError || e instanceof E.AsmError;
        out.innerHTML = `<p class="emu-empty">${esc(own ? `line ${e.line}: ${e.message}` : 'the local server does not answer')}<br>${esc(own ? e.hint || '' : 'Код gcc выдаёт сервер учебника: запустите python server.py')}</p>`;
      }
    }
    q('[data-a=go]').addEventListener('click', go);
    comp.addEventListener('change', go);
    q('[data-a=emu]').addEventListener('click', () => {
      EmuUI.open({ code: cm.getValue() + '\n', cpu: '486', compiler: comp.value === 'builtin' ? 'builtin' : 'gcc' + comp.value });
    });
    go();
  };
})();
