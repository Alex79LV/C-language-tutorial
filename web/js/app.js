/* Application shell: navigation, lesson rendering, progress. */
'use strict';
(function () {
  const esc = Widgets.esc;
  const DATA = window.COURSE_DATA;
  const main = document.getElementById('main');
  const sidebar = document.getElementById('sidebar');

  /* ------------------------------------------------------------ progress */
  const PKEY = 'ctut.progress';
  const progress = {
    data: { lessons: {}, tasks: {}, quizzes: {} },
    load() {
      try { Object.assign(this.data, JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) {}
      for (const k of ['lessons', 'tasks', 'quizzes']) this.data[k] = this.data[k] || {};
    },
    save() { try { localStorage.setItem(PKEY, JSON.stringify(this.data)); } catch (e) {} },
    lesson(id) { return this.data.lessons[id] || {}; },
    visit(id) { const l = this.data.lessons[id] || (this.data.lessons[id] = {}); l.visited = Date.now(); this.data.last = id; this.save(); },
    setDone(id, v) { const l = this.data.lessons[id] || (this.data.lessons[id] = {}); l.done = v; this.save(); renderSidebar(); },
    isSolved(tid) { return !!(this.data.tasks[tid] && this.data.tasks[tid].solved); },
    setSolved(tid, lessonId) {
      this.data.tasks[tid] = { solved: Date.now() };
      // A lesson is complete when all its exercises are solved.
      const lesson = DATA.lessons[lessonId];
      const tasks = lesson.blocks.filter(b => b.type === 'task');
      if (tasks.every(t => this.isSolved(t.id))) this.setDone(lessonId, true);
      this.save();
      renderSidebar();
    },
    setQuiz(key, ok) { this.data.quizzes[key] = ok; this.save(); },
  };
  progress.load();

  /* ------------------------------------------------------------ markdown */
  marked.setOptions({ gfm: true, breaks: false });
  const CALLOUTS = { NOTE: ['note', 'Note'], TIP: ['tip', 'Tip'], WARNING: ['warning', 'Warning'], EMBEDDED: ['embedded', 'Embedded systems'] };
  /*
   * Табуляция в начале строк огороженных блоков (```makefile, ```text).
   * marked заменяет ведущие табуляции четырьмя пробелами, а в Makefile команда обязана
   * начинаться с табуляции: листинг, скопированный со страницы, давал бы «missing separator».
   * Поэтому до разбора такие табуляции внутри блоков ``` заменяются символом из области
   * частного использования Unicode (U+E000), а в готовом HTML возвращаются обратно.
   * Табуляции вне блоков кода не трогаются: там они значат отступ в разметке Markdown.
   */
  const TAB_MARK = '';
  const FENCED = /^(`{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm;
  const keepTabs = (text) => text.replace(FENCED, (block) => block.replace(/^\t+/gm, (t) => TAB_MARK.repeat(t.length)));
  const md = {
    /* Блок Markdown урока → HTML; выноски > [!NOTE] и другие превращаются в рамки. */
    block(text) {
      const html = marked.parse(keepTabs(text)).replace(//g, '\t');
      return html.replace(/<blockquote>\s*<p>\[!(\w+)\]\s*/g, (m, kind) => {
        const c = CALLOUTS[kind.toUpperCase()];
        if (!c) return m;
        return `<blockquote class="callout ${c[0]}"><div class="callout-title">${c[1]}</div><p>`;
      }).replace(/<blockquote class="callout ([a-z]+)">([\s\S]*?)<\/blockquote>/g, '<div class="callout $1">$2</div>');
    },
    inline(text) { return marked.parseInline(text || ''); },
  };

  /* ------------------------------------------------------------ course index */
  const order = [];          // all lessons in reading order: {id, track, part}
  for (const track of DATA.course.tracks) {
    for (const part of track.parts) {
      for (const id of part.lessons) order.push({ id, track, part });
    }
  }
  const lessonNumber = (id) => {
    const o = order.find(x => x.id === id);
    if (!o) return '';
    const pi = o.track.parts.indexOf(o.part) + 1;
    const li = o.part.lessons.indexOf(id) + 1;
    return `${o.track.prefix || ''}${pi}.${li}`;
  };

  /* ------------------------------------------------------------ track tabs */
  const TRACK_KEY = 'ctut.track';
  let selectedTrack = null;
  try { selectedTrack = localStorage.getItem(TRACK_KEY); } catch (e) {}
  const trackById = (id) => DATA.course.tracks.find(t => t.id === id);
  function activeTrack() {
    const cur = currentLesson();
    const o = cur && order.find(x => x.id === cur);
    if (o) return o.track;
    return trackById(selectedTrack) || DATA.course.tracks[0];
  }
  function selectTrack(id) {
    selectedTrack = id;
    try { localStorage.setItem(TRACK_KEY, id); } catch (e) {}
  }
  function tabsHtml(active) {
    return `<div class="track-tabs" role="tablist" aria-label="Course tracks">${DATA.course.tracks.map(t =>
      `<button class="track-tab" role="tab" data-track="${esc(t.id)}" aria-selected="${t === active}" title="${esc(t.title)}">${esc(t.tab || t.title)}</button>`).join('')}</div>`;
  }

  /* ------------------------------------------------------------ sidebar */
  let sidebarTrack = null;     // track shown in the sidebar (a tab click can differ from the lesson's track)
  function renderSidebar() {
    const cur = currentLesson();
    const shown = sidebarTrack || activeTrack();
    let html = tabsHtml(shown);
    for (const track of [shown]) {
      const ids = track.parts.flatMap(p => p.lessons);
      const done = ids.filter(id => progress.lesson(id).done).length;
      html += `<div class="track"><div class="track-head"><div class="track-title">${esc(track.title)}</div>
        ${ids.length ? `<div class="progress" title="${done} of ${ids.length} lessons complete"><span style="width:${ids.length ? 100 * done / ids.length : 0}%"></span></div>` : ''}</div>`;
      for (const part of track.parts) {
        html += `<div class="part-title">${esc(part.title)}</div>`;
        if (!part.lessons.length) html += `<div class="part-empty">coming soon</div>`;
        for (const id of part.lessons) {
          const l = DATA.lessons[id];
          const p = progress.lesson(id);
          html += `<a class="lesson-link ${id === cur ? 'active' : ''}" href="#/l/${encodeURIComponent(id)}">
            <span class="dot ${p.done ? 'done' : p.visited ? 'visited' : ''}"></span>
            <span class="num">${lessonNumber(id)}</span><span>${esc(l.title)}</span></a>`;
        }
      }
      html += '</div>';
    }
    sidebar.innerHTML = html;
  }
  sidebar.addEventListener('click', (e) => {
    const b = e.target.closest('.track-tab');
    if (!b) return;
    sidebarTrack = trackById(b.dataset.track);
    selectTrack(b.dataset.track);
    renderSidebar();
    sidebar.scrollTop = 0;
    if (!currentLesson()) renderHome();
  });

  function currentLesson() {
    const m = /^#\/l\/(.+)$/.exec(location.hash);
    return m ? decodeURIComponent(m[1]) : null;
  }

  /* ------------------------------------------------------------ pages */
  function renderHome() {
    document.title = 'C Interactive Tutorial';
    const c = DATA.course;
    const last = progress.data.last && DATA.lessons[progress.data.last] ? progress.data.last : null;
    const first = order.length ? order[0].id : null;
    let html = `<div class="content"><div class="hero">
      <h1>${esc(c.title)}</h1>
      <p>${esc(c.subtitle || '')}</p>
      ${first ? `<a class="btn primary" href="#/l/${encodeURIComponent(last || first)}">${last ? 'Continue: ' + esc(DATA.lessons[last].title) : 'Start learning'} →</a>` : ''}
      </div>
      <div class="features">
        <div class="feature"><b>Run code right here</b>Every example is editable. Press Run or Ctrl+Enter.</div>
        <div class="feature"><b>See memory</b>Debug shows variables, addresses, pointers and bytes step by step.</div>
        <div class="feature"><b>Exercises with checking</b>Your program is tested on several inputs automatically.</div>
        <div class="feature"><b>Real gcc</b>${Runner.gcc ? 'Local gcc found: ' + esc(Runner.gcc.gcc) : 'Start <code>python server.py</code> to also run code with gcc.'}</div>
      </div>`;
    const shown = activeTrack();
    html += tabsHtml(shown);
    for (const track of [shown]) {
      html += `<h2>${esc(track.title)}</h2>${track.description ? `<p>${esc(track.description)}</p>` : ''}<div class="cards">`;
      for (const part of track.parts) {
        const ids = part.lessons;
        const done = ids.filter(id => progress.lesson(id).done).length;
        const href = ids.length ? `#/l/${encodeURIComponent(ids[0])}` : null;
        html += `<${href ? `a href="${href}"` : 'div'} class="card"><h3>${esc(part.title)}</h3>
          <p>${esc(part.description || '')}</p>
          <p class="soon">${ids.length ? `${ids.length} lessons · ${done} done` : 'coming soon'}</p></${href ? 'a' : 'div'}>`;
      }
      html += '</div>';
    }
    html += '</div>';
    main.innerHTML = html;
    main.querySelectorAll('.track-tab').forEach(b => b.addEventListener('click', () => {
      selectTrack(b.dataset.track);
      sidebarTrack = null;
      renderHome();
      renderSidebar();
    }));
  }

  function renderLesson(id) {
    const lesson = DATA.lessons[id];
    if (!lesson) { main.innerHTML = '<div class="content"><h1>Not found</h1><p><a href="#/">Back to contents</a></p></div>'; return; }
    progress.visit(id);
    document.title = `${lesson.title} · C Tutorial`;
    const idx = order.findIndex(o => o.id === id);
    const o = order[idx];
    const sameTrack = (x) => x && x.track === o.track ? x : null;   // the pager stays within a track
    const prev = sameTrack(order[idx - 1]), next = sameTrack(order[idx + 1]);
    main.innerHTML = '';
    const wrap = document.createElement('article');
    wrap.className = 'content lesson';
    wrap.innerHTML = `<div class="lesson-kicker">${esc(o.part.title)} · Lesson ${lessonNumber(id)}</div>
      <h1>${esc(lesson.title)}</h1>${lesson.summary ? `<p class="summary">${esc(lesson.summary)}</p>` : ''}`;
    main.appendChild(wrap);
    let qn = 0;
    const lessonFiles = {};      // virtual files shared by the examples; edited live
    for (const b of lesson.blocks) {
      if (b.type === 'md') {
        const d = document.createElement('div');
        d.className = 'md';
        d.innerHTML = md.block(b.text);
        wrap.appendChild(d);
      } else if (b.type === 'code') {
        if (b.run) new Widgets.Playground(wrap, { code: b.code, stdin: b.stdin, args: b.args, debug: b.debug, std: b.std, lang: b.lang, cpu: b.cpu, getFiles: () => Object.assign({}, lessonFiles) });
        else {
          const d = document.createElement('div');
          d.className = 'playground';
          wrap.appendChild(d);
          Widgets.makeEditor(d, b.code, true, b.lang === 'asm' ? 'ctut-asm' : undefined);
        }
      } else if (b.type === 'file') {
        lessonFiles[b.name] = b.content;
        wrap.appendChild(Widgets.fileCard(b.name, b.content, (text) => { lessonFiles[b.name] = text; }));
      } else if (b.type === 'c2asm') {
        Widgets.renderC2Asm(wrap, b);
      } else if (b.type === 'bits') {
        Widgets.renderBits(wrap, b);
      } else if (b.type === 'quiz') {
        Widgets.renderQuiz(wrap, b, `${id}.q${qn++}`, md, progress);
      } else if (b.type === 'task') {
        Widgets.renderTask(wrap, b, id, md, progress);
      }
    }
    Ref.linkify(wrap);          // имена функций в тексте урока становятся ссылками на справочник
    const done = progress.lesson(id).done;
    const foot = document.createElement('div');
    foot.className = 'lesson-footer';
    foot.innerHTML = `${lesson.sources ? `<div class="sources"><b>Sources in the library:</b> ${esc(lesson.sources)}</div>` : ''}
      <p><button class="btn ${done ? '' : 'primary'}" id="doneBtn">${done ? '✓ Lesson complete' : 'Mark lesson as complete'}</button></p>
      <nav class="pager">
        ${prev ? `<a class="prev" href="#/l/${encodeURIComponent(prev.id)}"><small>← Previous</small>${esc(DATA.lessons[prev.id].title)}</a>` : '<span></span>'}
        ${next ? `<a class="next" href="#/l/${encodeURIComponent(next.id)}"><small>Next →</small>${esc(DATA.lessons[next.id].title)}</a>` : ''}
      </nav>`;
    wrap.appendChild(foot);
    foot.querySelector('#doneBtn').addEventListener('click', (e) => {
      const v = !progress.lesson(id).done;
      progress.setDone(id, v);
      e.target.textContent = v ? '✓ Lesson complete' : 'Mark lesson as complete';
      e.target.classList.toggle('primary', !v);
    });
  }

  const mapCtx = {
    lessons: DATA.lessons, lessonNumber,
    md: (t) => md.block(t), mdInline: (t) => md.inline(t),
  };
  function routeMap() {
    // #/flow/<id>, #/deps/<id>, #/emu, #/ref/<заголовок>/<статья> — страницы без боковой панели курса.
    const m = /^#\/(flow|deps|emu|ref)(?:\/([\w-]+))?(?:\/([\w-]+))?/.exec(location.hash);
    if (!m || m[1] !== 'emu') EmuUI.leave();        // остановить программу, если она выполнялась
    document.body.classList.toggle('map-view', !!m);
    document.querySelectorAll('.topnav a').forEach(a => a.classList.toggle('active', !!m && a.dataset.view === m[1]));
    if (!m) return false;
    if (m[1] === 'emu') EmuUI.render(main);
    else if (m[1] === 'ref') { Ref.render(main, m[2], m[3], mapCtx); return true; }   // прокручивает сам
    else if (m[1] === 'flow') Maps.renderFlow(main, m[2], mapCtx);
    else Maps.renderDeps(main, m[2], mapCtx);
    window.scrollTo(0, 0);
    return true;
  }

  function route() {
    document.body.classList.remove('nav-open');
    if (routeMap()) return;
    const id = currentLesson();
    sidebarTrack = null;
    if (id && DATA.lessons[id]) selectTrack(activeTrack().id);
    if (id) renderLesson(id); else renderHome();
    renderSidebar();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
    const active = sidebar.querySelector('.lesson-link.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  /* ------------------------------------------------------------ chrome */
  const THEME_KEY = 'ctut.theme';
  function applyTheme(t) {
    if (t) document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) {}
  document.getElementById('themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const t = cur === 'dark' ? 'light' : 'dark';
    applyTheme(t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  });
  document.getElementById('menuBtn').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  document.getElementById('scrim').addEventListener('click', () => document.body.classList.remove('nav-open'));
  window.addEventListener('hashchange', route);
  if (/^cmap-/.test(window.name)) document.body.classList.add('solo');   // opened with "New window"

  Runner.detect().then((g) => {
    const pill = document.getElementById('enginePill');
    if (g) {
      pill.textContent = 'Browser VM + gcc';
      pill.classList.add('gcc');
      pill.title = `Code runs in the browser VM; ${g.gcc} (-std=${g.std}) is also available`;
    } else {
      pill.title = 'Code runs in the built-in C virtual machine. Start python server.py to also use gcc.';
    }
    route();
  });
})();
