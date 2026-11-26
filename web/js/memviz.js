/* Step-by-step debugger with a memory view (browser VM only). */
'use strict';
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex8 = (v) => '0x' + (v >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const BYTES_KEY = 'ctut.showBytes';

  class Debugger {
    /**
     * pg: {editor, getCode(), getStdin(), mount (element), onExit()}
     */
    constructor(pg) {
      this.pg = pg;
      this.cm = pg.editor;
      this.breakpoints = new Set();
      this.prev = new Map();
      this.lineHandle = null;
      try { this.showBytes = localStorage.getItem(BYTES_KEY) === '1'; } catch (e) { this.showBytes = false; }
      this.el = document.createElement('div');
      this.el.className = 'debugger';
      pg.mount.appendChild(this.el);
      this.onGutter = (cm, line, gutter) => {
        if (gutter !== 'cm-bp-gutter') return;
        const n = line + 1;
        if (this.breakpoints.has(n)) this.breakpoints.delete(n); else this.breakpoints.add(n);
        cm.setGutterMarker(line, 'cm-bp-gutter', this.breakpoints.has(n) ? this.bpMarker() : null);
      };
    }

    bpMarker() {
      const m = document.createElement('div');
      m.className = 'cm-bp';
      m.textContent = '●';
      m.title = 'Breakpoint';
      return m;
    }

    start() {
      this.cm.setOption('readOnly', true);
      const g = this.cm.getOption('gutters') || [];
      if (!g.includes('cm-bp-gutter')) this.cm.setOption('gutters', ['cm-bp-gutter'].concat(g));
      this.cm.on('gutterClick', this.onGutter);
      this.output = '';
      this.prev = new Map();
      this.finished = false;
      this.message = null;
      try {
        this.session = new CVM.Session(this.pg.getCode(), {
          std: this.pg.std,
          stdin: this.pg.getStdin(),
          args: this.pg.getArgs ? this.pg.getArgs() : [],
          files: this.pg.getFiles ? this.pg.getFiles() : {},
          argv0: this.pg.argv0 || '',
          onOut: (t) => { this.output += t; },
        });
      } catch (e) {
        if (!(e instanceof CVM.CError)) throw e;
        this.session = null;
        this.finished = true;
        this.message = { cls: 'err', text: `${CVM.where(this.pg.getCode(), e.line)}: ${CVM.localize(this.pg.getCode(), e.message)}`, hint: CVM.localize(this.pg.getCode(), e.hint) };
        this.render();
        return;
      }
      // Run up to the first statement of main.
      this.advance(ev => ev.event !== 'enter' || ev.fn !== 'main' ? !!ev.line && ev.event !== 'leave' : false, 100000);
      this.render();
    }

    /** Advances until pred(event) is true or the program ends. */
    advance(pred, limit) {
      const s = this.session;
      if (!s || this.finished) return;
      for (let i = 0; i < limit; i++) {
        const done = s.step();
        if (done) { this.finish(); return; }
        // Внутрь учебной платы отладчик не заходит: там нет строк программы.
        if (s.lastEvent && s.lastEvent.line > CVM.BOARD_LINE || s.machine.line > CVM.BOARD_LINE) { i--; if (s.machine.steps > 3e7) break; continue; }
        if (pred(s.lastEvent)) return;
      }
      this.message = { cls: 'warn', text: 'paused after many steps', hint: 'Сделано много шагов подряд — возможно, бесконечный цикл. Нажмите Continue ещё раз или Stop' };
    }

    finish() {
      const s = this.session;
      this.finished = true;
      if (s.error) this.message = { cls: 'err', text: `${CVM.where(this.pg.getCode(), s.error.line)}: ${CVM.localize(this.pg.getCode(), s.error.message)}`, hint: CVM.localize(this.pg.getCode(), s.error.hint) };
      else this.message = { cls: 'ok', text: `program finished with exit code ${s.exitCode}`, hint: '' };
    }

    step() {
      this.message = null;
      this.advance(ev => ev.event !== 'leave' || true, 1);
      // Skip pure bookkeeping events so that every click moves to a statement.
      this.render();
    }
    stepOver() {
      this.message = null;
      const depth = this.session ? this.session.machine.frames.length : 0;
      this.advance(ev => this.session.machine.frames.length <= depth && ev.event !== 'enter', 2e6);
      this.render();
    }
    stepOut() {
      this.message = null;
      const depth = this.session ? this.session.machine.frames.length : 0;
      this.advance(() => this.session.machine.frames.length < depth, 2e6);
      this.render();
    }
    cont() {
      this.message = null;
      let last = this.session && this.session.lastEvent ? this.session.lastEvent.line : 0;
      this.advance(ev => {
        const hit = ev.line && ev.line !== last && this.breakpoints.has(ev.line) && ev.event !== 'leave';
        last = ev.line || last;
        return hit;
      }, 5e6);
      this.render();
    }
    restart() { this.start(); }

    stop() {
      this.cm.off('gutterClick', this.onGutter);
      this.cm.setOption('readOnly', false);
      this.cm.setOption('gutters', (this.cm.getOption('gutters') || []).filter(g => g !== 'cm-bp-gutter'));
      this.cm.clearGutter && this.cm.clearGutter('cm-bp-gutter');
      if (this.lineHandle != null) this.cm.removeLineClass(this.lineHandle, 'background', 'cm-line-current');
      this.el.remove();
      this.pg.onDebugExit && this.pg.onDebugExit();
    }

    highlight(line) {
      if (this.lineHandle != null) this.cm.removeLineClass(this.lineHandle, 'background', 'cm-line-current');
      this.lineHandle = null;
      if (line > 0 && line <= this.cm.lineCount()) {
        this.lineHandle = this.cm.addLineClass(line - 1, 'background', 'cm-line-current');
        this.cm.scrollIntoView({ line: line - 1, ch: 0 }, 60);
      }
    }

    render() {
      const s = this.session;
      const m = s && s.machine;
      const ev = s && s.lastEvent;
      const line = this.finished ? 0 : (ev && ev.line) || (m && m.line) || 0;
      this.highlight(line);
      const dis = this.finished ? 'disabled' : '';
      const fnName = m && m.frames.length ? m.frames[m.frames.length - 1].sym.name + '()' : '';
      let where = '';
      if (!this.finished && line) {
        where = `${CVM.where(this.pg.getCode(), line)}${fnName ? ' in ' + fnName : ''}`;
        if (ev && ev.event === 'enter') where = `entering ${ev.fn}()`;
        if (ev && ev.event === 'leave') where = `leaving ${ev.fn}()`;
      }
      const msg = this.message ? `<div class="dbg-msg ${this.message.cls}">${esc(this.message.text)}${this.message.hint ? `<div class="hint">${esc(this.message.hint)}</div>` : ''}</div>` : '';
      const warns = s ? s.runtimeWarnings.slice(-3).map(w => {
        const p = Runner.splitMsg(CVM.localize(this.pg.getCode(), w.msg));
        return `<div class="dbg-msg warn">${CVM.where(this.pg.getCode(), w.line)}: ${esc(p.msg)}${p.hint ? `<div class="hint">${esc(p.hint)}</div>` : ''}</div>`;
      }).join('') : '';
      this.el.innerHTML = `
        <div class="dbg-bar">
          <button class="btn primary" data-a="step" ${dis} title="Execute one statement, entering function calls (F11)">Step</button>
          <button class="btn" data-a="over" ${dis} title="Execute one statement without entering functions (F10)">Step over</button>
          <button class="btn" data-a="out" ${dis} title="Run until the current function returns">Step out</button>
          <button class="btn" data-a="cont" ${dis} title="Run to the next breakpoint (click a line number gutter to set one)">Continue</button>
          <button class="btn ghost" data-a="restart" title="Start again">Restart</button>
          <button class="btn ghost" data-a="stop" title="Close the debugger">Stop</button>
          <span class="where">${esc(where)}</span>
          <label><input type="checkbox" data-a="bytes" ${this.showBytes ? 'checked' : ''}> bytes</label>
        </div>
        <div class="dbg-body">
          <div class="dbg-mem">${msg}${warns}${m ? this.renderMemory(m) : ''}</div>
          <div class="dbg-side">
            <h4>Output</h4>
            <pre class="dbg-out">${esc(this.output)}</pre>
            ${m ? this.renderHeap(m) : ''}
            ${m ? this.renderFiles(m) : ''}
          </div>
        </div>`;
      this.el.querySelectorAll('[data-a]').forEach(b => {
        const a = b.dataset.a;
        if (a === 'bytes') {
          b.addEventListener('change', () => {
            this.showBytes = b.checked;
            try { localStorage.setItem(BYTES_KEY, b.checked ? '1' : '0'); } catch (e) {}
            this.render();
          });
          return;
        }
        b.addEventListener('click', () => {
          ({ step: () => this.step(), over: () => this.stepOver(), out: () => this.stepOut(), cont: () => this.cont(),
            restart: () => this.restart(), stop: () => this.stop() })[a]();
        });
      });
      this.bindPointerHover();
      const out = this.el.querySelector('.dbg-out');
      if (out) out.scrollTop = out.scrollHeight;
    }

    renderMemory(m) {
      const snap = m.snapshot();
      const cur = new Map();
      const frames = snap.frames.slice().reverse();
      let html = '<h4>Call stack</h4>';
      if (!frames.length) html += '<div class="mem-empty">No active functions.</div>';
      frames.forEach((f, i) => {
        html += `<div class="frame ${i === 0 ? 'current' : ''}"><div class="frame-head"><span>${esc(f.fn)}()</span><small>${i === 0 ? 'current' : 'waiting'}</small></div>`;
        html += f.vars.length ? `<table class="vars">${f.vars.map(v => this.renderVar(m, v, `${f.id}:`, cur, false)).join('')}</table>`
          : '<div class="mem-empty">no local variables yet</div>';
        html += '</div>';
      });
      if (snap.globals.length) {
        html += '<h4>Global & static</h4><div class="frame"><table class="vars">' +
          snap.globals.map(v => this.renderVar(m, v, 'g:', cur, false)).join('') + '</table></div>';
      }
      this.prev = cur;
      return html;
    }

    renderVar(m, v, prefix, cur, child) {
      const key = prefix + v.name;
      const val = this.valueHtml(m, v);
      cur.set(key, v.value);
      const changed = this.prev.size && this.prev.has(key) && this.prev.get(key) !== v.value;
      const isNew = this.prev.size && !this.prev.has(key) && !child;
      const size = v.size || 0;
      let row = `<tr class="${child ? 'child ' : ''}${changed || isNew ? 'changed ' : ''}${v.ptr != null ? 'ptr' : ''}" data-addr="${v.addr}" data-size="${size || 1}"${v.ptr != null ? ` data-ptr="${v.ptr}"` : ''}>
        <td class="vname">${esc(child ? v.label : v.name)}</td><td class="vtype">${esc(String(v.type).replace('struct _CVM_FILE', 'FILE'))}</td>
        <td class="vval">${val}${this.showBytes && v.bytes ? `<div class="vbytes">${this.bytesHtml(v.bytes)}</div>` : ''}</td>
        <td class="vaddr" title="address in memory">${hex8(v.addr)}</td></tr>`;
      if (v.children && v.children.length) {
        for (const c of v.children) {
          const sz = c.children ? 0 : 0;
          row += this.renderVar(m, Object.assign({ size: sz }, c, { size: this.sizeOfChild(v, c) }), prefix, cur, true);
        }
      }
      return row;
    }
    sizeOfChild(parent, c) {
      if (!parent.children || parent.children.length < 2) return parent.size;
      const i = parent.children.indexOf(c);
      const nextAddr = i + 1 < parent.children.length ? parent.children[i + 1].addr : parent.addr + parent.size;
      return Math.max(1, nextAddr - c.addr);
    }

    valueHtml(m, v) {
      if (v.value === '?') return '<span class="garbage" title="Not initialized: the memory contains garbage">? (garbage)</span>';
      if (v.ptr != null && v.ptr !== 0) {
        const file = m.files.get(v.ptr);          // FILE * показываем именем файла или потока
        const d = file ? file.name + (file.closed ? ' (closed)' : '') : m.describeAddr(v.ptr);
        return `${esc(v.value)} <span class="arrow">→ ${esc(d || '?')}</span>`;
      }
      return esc(v.value);
    }

    bytesHtml(bytes) {
      return bytes.map(b => b.s === 2 || b.s === 3 ? b.v.toString(16).toUpperCase().padStart(2, '0') : '<span class="u" title="uninitialized">??</span>').join(' ');
    }

    renderHeap(m) {
      const blocks = [...m.heap.entries()];
      if (!blocks.length) return '';
      return '<h4>Heap (malloc)</h4>' + blocks.map(([a, b]) => `<div class="heap-block ${b.freed ? 'freed' : ''}" data-addr="${a}" data-size="${b.size || 1}">#${b.id} · ${b.size} bytes at ${hex8(a)} · malloc at ${CVM.where(this.pg.getCode(), b.line)}${b.freed ? ' · freed' : ''}${this.showBytes && !b.freed ? `<div class="vbytes">${this.bytesHtml(m.bytesOf(a, Math.min(b.size, 32)))}${b.size > 32 ? ' …' : ''}</div>` : ''}</div>`).join('');
    }

    /** Открытые файлы: режим, позиция, размер, признаки конца файла и ошибки, байты, ещё не попавшие из буфера в файл. */
    renderFiles(m) {
      const open = [...m.files].filter(([, s]) => s.kind === 'file' && !s.closed);
      if (!open.length) return '';
      return '<h4>Open files</h4>' + open.map(([a, s]) => `<div class="heap-block">${hex8(a)} · ${esc(s.name)} "${esc(s.mode)}" · position ${Math.max(0, s.pos - s.unget.length)} of ${Math.max(s.data.length, s.pos)}${s.pend.length ? ` · ${s.pend.length} bytes in the buffer` : ''}${s.eof ? ' · EOF' : ''}${s.err ? ' · error' : ''}</div>`).join('');
    }

    bindPointerHover() {
      const rows = [...this.el.querySelectorAll('[data-addr]')];
      this.el.querySelectorAll('tr[data-ptr]').forEach(r => {
        r.addEventListener('mouseenter', () => {
          const p = +r.dataset.ptr;
          let best = null, bestSize = Infinity;
          for (const t of rows) {
            const a = +t.dataset.addr, sz = +t.dataset.size;
            if (t !== r && p >= a && p < a + sz && sz <= bestSize) { best = t; bestSize = sz; }
          }
          if (best) best.classList.add('target');
          r._target = best;
        });
        r.addEventListener('mouseleave', () => { if (r._target) r._target.classList.remove('target'); });
      });
    }
  }

  window.Debugger = Debugger;
})();
