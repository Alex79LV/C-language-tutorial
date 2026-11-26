/* Справочник стандартной библиотеки — отдельная страница учебника:
     #/ref                  оглавление: заголовки по группам и поиск;
     #/ref/<header>         статьи одного заголовка (например, #/ref/stdio);
     #/ref/<header>/<entry> тот же заголовок, прокрученный к статье (например, #/ref/stdio/printf).
   Данные пишет build.py из content/ref/*.md в window.COURSE_DATA.ref:
     [{id, title, group, summary, intro: [блоки], entries: [{id, names, brief, blocks}]}].
   Блоки те же, что в уроках: примеры ```c выполняются машиной (Widgets.Playground).
   Наружу выдаётся объект window.Ref; маршрут и контекст ctx (md, mdInline, lessons, lessonNumber) задаёт app.js. */
'use strict';
(function () {
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const REF = (window.COURSE_DATA && window.COURSE_DATA.ref) || [];
  const LESSONS = (window.COURSE_DATA && window.COURSE_DATA.lessons) || {};

  /* ------------------------------------------------------------ поисковый индекс
     Строится один раз при загрузке. На каждую статью — имена (в нижнем регистре), назначение,
     имя заголовка и весь текст статьи без разметки. Текст нужен для поиска по-русски:
     «сортировка» находит qsort, хотя в имени этого слова нет. */
  const plain = (blocks) => blocks.map(b => b.type === 'md' ? b.text : b.type === 'code' ? b.code : '').join('\n')
    .replace(/[`*_#>|[\]()]/g, ' ').toLowerCase();
  const INDEX = [];
  for (const h of REF) {
    for (const e of h.entries) {
      INDEX.push({
        h, e,
        names: e.names.map(n => n.toLowerCase()),
        head: (h.title + ' ' + h.id).toLowerCase(),
        brief: e.brief.toLowerCase(),
        text: plain(e.blocks),
      });
    }
  }

  /* Оценивает, насколько статья x подходит к запросу. Запрос делится на слова; каждое слово обязано
     найтись хотя бы где-то, иначе 0. Вес: имя целиком 100, начало имени 60, часть имени 30,
     назначение 15, заголовок 10, текст статьи 3. Возвращает сумму весов по словам. */
  /* Грубая основа русского слова: без последних трёх букв, но не короче четырёх.
     «сортировка» -> «сортиро», и находится «отсортированном»; латиница не меняется,
     потому что имена функций нужно искать точно. */
  const stem = (w) => /[а-яё]/.test(w) && w.length > 5 ? w.slice(0, Math.max(4, w.length - 3)) : w;

  function score(x, words) {
    let total = 0;
    for (const w of words) {
      let best = 0;
      for (const n of x.names) {
        if (n === w) best = Math.max(best, 100);
        else if (n.startsWith(w)) best = Math.max(best, 60);
        else if (n.includes(w)) best = Math.max(best, 30);
      }
      const s = stem(w);
      if (!best && x.brief.includes(s)) best = 15;
      if (!best && x.head.includes(w)) best = 10;
      if (!best && x.text.includes(s)) best = 3;
      if (!best) return 0;
      total += best;
    }
    return total;
  }

  /* Ищет статьи по запросу q (любой регистр, слова через пробел; «<>» и «.h» в имени заголовка
     не мешают). Возвращает до limit записей индекса, лучшие первыми. */
  function search(q, limit = 60) {
    const words = q.toLowerCase().replace(/[<>()]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return INDEX.map(x => ({ x, s: score(x, words) })).filter(r => r.s > 0)
      .sort((a, b) => b.s - a.s || a.x.e.names[0].localeCompare(b.x.e.names[0])).slice(0, limit).map(r => r.x);
  }

  /* ------------------------------------------------------------ имя -> статья
     Для ссылок из уроков: точное имя функции или макроса (printf, EOF, size_t) -> адрес статьи.
     Строки вроде «Формат printf» сюда не попадают: в уроках так не пишут. */
  const BY_NAME = new Map();
  for (const h of REF) {
    for (const e of h.entries) {
      // Однобуквенные имена (I из complex.h) не связываются: в уроках `I` или `n` — это переменные.
      for (const n of e.names) if (/^[A-Za-z_]\w+$/.test(n) && !BY_NAME.has(n)) BY_NAME.set(n, `#/ref/${h.id}/${e.id}`);
    }
  }

  /* Где имя встречается в уроках: уроки, в тексте которых есть `имя` или `имя()` в обратных кавычках.
     Код примеров не просматривается, иначе у printf набрались бы все уроки курса.
     Возвращает до 8 id уроков в порядке курса. Результат запоминается. */
  const usedCache = new Map();
  function lessonsUsing(names) {
    const key = names.join(',');
    if (usedCache.has(key)) return usedCache.get(key);
    const pats = names.filter(n => /^[A-Za-z_]\w*$/.test(n)).map(n => '`' + n + '`|`' + n + '()`');
    const found = [];
    if (pats.length) {
      const re = new RegExp(pats.join('|').replace(/[()]/g, '\\$&'));
      for (const id in LESSONS) {
        if (LESSONS[id].blocks.some(b => b.type === 'md' && re.test(b.text))) found.push(id);
        if (found.length >= 8) break;
      }
    }
    usedCache.set(key, found);
    return found;
  }

  /* ------------------------------------------------------------ разметка */
  const groups = () => [...new Set(REF.map(h => h.group))];

  // Список заголовков слева; у текущего заголовка раскрыты его статьи.
  function navHtml(cur, curEntry) {
    return groups().map(g => `<div class="ref-group">${esc(g)}</div>` + REF.filter(h => h.group === g).map(h => {
      const open = cur && h.id === cur.id;
      return `<a href="#/ref/${h.id}" class="ref-h ${open ? 'active' : ''}"><code>${esc(h.title)}</code></a>` + (open
        ? `<div class="ref-entries">${h.entries.map(e => `<a href="#/ref/${h.id}/${e.id}" data-entry="${e.id}" class="${e.id === curEntry ? 'active' : ''}">${esc(e.names[0])}</a>`).join('')}</div>`
        : '');
    }).join('')).join('');
  }

  // Строка результата поиска: имена, заголовок и назначение.
  function hitHtml(x) {
    return `<a class="ref-hit" href="#/ref/${x.h.id}/${x.e.id}"><span class="ref-hit-names">${x.e.names.map(n => `<code>${esc(n)}</code>`).join(' ')}</span>
      <span class="ref-hit-head">${esc(x.h.title)}</span><span class="ref-hit-brief">${esc(x.e.brief)}</span></a>`;
  }

  /* Рисует блоки статьи в элемент parent: текст через ctx.md, примеры — Widgets.Playground. */
  function renderBlocks(parent, blocks, ctx) {
    for (const b of blocks) {
      if (b.type === 'md') {
        const d = document.createElement('div');
        d.className = 'md';
        d.innerHTML = ctx.md(b.text);
        parent.appendChild(d);
      } else if (b.type === 'code') {
        if (b.run) new Widgets.Playground(parent, { code: b.code, stdin: b.stdin, args: b.args, debug: b.debug, std: b.std, lang: b.lang, cpu: b.cpu });
        else {
          const d = document.createElement('div');
          d.className = 'playground';
          parent.appendChild(d);
          Widgets.makeEditor(d, b.code, true);
        }
      } else if (b.type === 'quiz') {
        Widgets.renderQuiz(parent, b, 'ref.' + Math.random().toString(36).slice(2), { block: ctx.md, inline: ctx.mdInline },
          { setQuiz() {}, data: { quizzes: {} } });
      }
    }
  }

  /* Обработчик поля поиска: при непустом запросе показывает результаты вместо содержимого страницы,
     Enter открывает первый результат, Esc очищает поле. Запрос живёт в sessionStorage,
     чтобы при переходе к статье и обратно он не терялся. */
  const QKEY = 'ctut.refq';
  function wireSearch(main) {
    const input = main.querySelector('.ref-search');
    const results = main.querySelector('.ref-results');
    const body = main.querySelector('.ref-body');
    const update = () => {
      const q = input.value.trim();
      try { sessionStorage.setItem(QKEY, q); } catch (e) {}
      if (!q) { results.hidden = true; body.hidden = false; return; }
      const hits = search(q);
      results.innerHTML = `<div class="ref-count">${hits.length ? `${hits.length} ${hits.length === 60 ? '+ ' : ''}found` : 'Nothing found'} · Esc to clear</div>` +
        hits.map(hitHtml).join('');
      results.hidden = false;
      body.hidden = true;
    };
    input.addEventListener('input', update);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = results.querySelector('.ref-hit');
        if (first) location.hash = first.getAttribute('href');
      } else if (e.key === 'Escape') { input.value = ''; update(); }
    });
    // Переход по результату: поле очищается, чтобы открылась сама статья.
    results.addEventListener('click', (e) => {
      if (e.target.closest('.ref-hit')) { input.value = ''; try { sessionStorage.removeItem(QKEY); } catch (err) {} }
    });
    return { input, update };
  }

  /* ------------------------------------------------------------ страница
     Рисует справочник в main. hid — id заголовка или пусто (оглавление), eid — id статьи или пусто.
     Неизвестный hid показывает оглавление. Побочные эффекты: document.title, прокрутка к статье. */
  function render(main, hid, eid, ctx) {
    const cur = REF.find(h => h.id === hid) || null;
    document.title = cur ? `${cur.title} · Library · C Tutorial` : 'Library reference · C Tutorial';
    const total = REF.reduce((n, h) => n + h.entries.length, 0);
    main.innerHTML = `<div class="map-page ref-page">
      <div class="map-head"><div><h1>Library reference</h1>
        <p class="map-sub">Стандартная библиотека Си по заголовкам: ${REF.length} заголовков, ${total} статей. Примеры можно менять и запускать. Поиск — по имени (<code>strtol</code>), по заголовку (<code>ctype</code>) или по-русски (<code>сортировка</code>).</p></div></div>
      <div class="ref-layout">
        <nav class="ref-nav flow-list" aria-label="Headers">${navHtml(cur, eid)}</nav>
        <section class="ref-main">
          <input class="ref-search" type="search" placeholder="Search: printf, strtol, сортировка…  ( / )" aria-label="Search the library reference" autocomplete="off">
          <div class="ref-results" hidden></div>
          <div class="ref-body"></div>
        </section>
      </div></div>`;
    const body = main.querySelector('.ref-body');
    if (!cur) {
      // Оглавление: карточки заголовков с их статьями.
      body.innerHTML = groups().map(g => `<h2 class="ref-gtitle">${esc(g)}</h2><div class="ref-cards">` +
        REF.filter(h => h.group === g).map(h => `<div class="ref-card"><a class="ref-card-title" href="#/ref/${h.id}"><code>${esc(h.title)}</code></a>
          <p>${ctx.mdInline(h.summary)}</p><div class="ref-card-names">${h.entries.map(e =>
            `<a href="#/ref/${h.id}/${e.id}" title="${esc(e.brief)}">${esc(e.names[0])}</a>`).join('')}</div></div>`).join('') + '</div>').join('');
    } else {
      const head = document.createElement('div');
      // Имя заголовка («<stdio.h>») пишется моноширинным шрифтом, обычное название — как текст.
      const title = cur.title.startsWith('<') ? `<code>${esc(cur.title)}</code>` : esc(cur.title);
      head.innerHTML = `<h1 class="ref-title">${title}</h1>${cur.summary ? `<p class="summary">${ctx.mdInline(cur.summary)}</p>` : ''}
        <div class="ref-toc">${cur.entries.map(e => `<a href="#/ref/${cur.id}/${e.id}">${esc(e.names.join(', '))}</a>`).join('')}</div>`;
      body.appendChild(head);
      renderBlocks(body, cur.intro, ctx);
      for (const e of cur.entries) {
        const art = document.createElement('article');
        art.className = 'ref-entry';
        art.id = 'ref-' + e.id;
        art.innerHTML = `<h2><span class="ref-names">${e.names.map(n => `<code>${esc(n)}</code>`).join('<span class="ref-sep">, </span>')}</span>
          ${e.brief ? `<span class="ref-brief">${esc(e.brief)}</span>` : ''}<a class="ref-anchor" href="#/ref/${cur.id}/${e.id}" title="Link to this entry">#</a></h2>`;
        // Статья вставляется в страницу до отрисовки блоков: CodeMirror измеряет себя при создании,
        // и в отсоединённом элементе редактор остался бы пустым.
        body.appendChild(art);
        renderBlocks(art, e.blocks, ctx);
        const used = lessonsUsing(e.names);
        if (used.length) {
          const foot = document.createElement('div');
          foot.className = 'ref-used';
          foot.innerHTML = '<b>In the course:</b> ' + used.map(id =>
            `<a href="#/l/${encodeURIComponent(id)}">${esc(ctx.lessonNumber(id))} ${esc(ctx.lessons[id].title)}</a>`).join('');
          art.appendChild(foot);
        }
      }
      linkify(body);          // `strcmp` в тексте статьи о qsort ведёт к статье о strcmp
    }
    const s = wireSearch(main);
    // Запрос восстанавливается только в оглавлении (возврат «назад» к результатам). Переход к заголовку
    // или статье означает, что нужная статья найдена: запрос забывается, иначе он закрыл бы её.
    try {
      if (cur) sessionStorage.removeItem(QKEY);
      else { const q = sessionStorage.getItem(QKEY); if (q) { s.input.value = q; s.update(); } }
    } catch (e) {}
    if (!cur && !s.input.value) s.input.focus({ preventScroll: true });
    // Прокрутка к статье и короткая подсветка, чтобы было видно, куда привела ссылка.
    const target = eid && main.querySelector('#ref-' + CSS.escape(eid));
    if (target) {
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
      target.classList.add('flash');
      setTimeout(() => target.classList.remove('flash'), 1600);
    } else window.scrollTo(0, 0);
  }

  /* Клавиша «/» на странице справочника переводит курсор в поле поиска (если фокус не в поле ввода
     или редакторе кода). */
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || !document.querySelector('.ref-search')) return;
    const t = e.target;
    if (t.closest && (t.closest('input, textarea, .CodeMirror, [contenteditable]'))) return;
    e.preventDefault();
    document.querySelector('.ref-search').focus();
  });

  /* Превращает в ссылки на справочник элементы <code> внутри root, текст которых — точное имя
     из справочника (printf, printf(), size_t). Код внутри <pre>, ссылок и заголовков не трогается.
     Вызывается из app.js после отрисовки урока. */
  function linkify(root) {
    root.querySelectorAll('.md code').forEach(c => {
      if (c.closest('pre, a, h1, h2, h3, h4')) return;
      const name = c.textContent.replace(/\(\)$/, '');
      const href = BY_NAME.get(name);
      if (!href) return;
      const a = document.createElement('a');
      a.href = href;
      a.className = 'ref-link';
      a.title = 'Library reference: ' + name;
      c.replaceWith(a);
      a.appendChild(c);
    });
  }

  window.Ref = { render, search, linkify, count: () => REF.length };
})();
