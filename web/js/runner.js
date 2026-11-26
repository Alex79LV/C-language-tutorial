/* Running programs: the in-browser VM (CVM) or real gcc through server.py. */
'use strict';
(function () {
  const Runner = window.Runner = {};
  Runner.gcc = null;                 // {gcc, std} when the local server is available
  const ENGINE_KEY = 'ctut.engine';

  Runner.detect = async function () {
    if (location.protocol === 'file:') return null;
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch('api/ping', { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) {
        const info = await r.json();
        if (info.gcc) Runner.gcc = info;
      }
    } catch (e) { /* no server — browser VM only */ }
    return Runner.gcc;
  };

  Runner.preferred = function () {
    let v = 'vm';
    try { v = localStorage.getItem(ENGINE_KEY) || 'vm'; } catch (e) {}
    return v === 'gcc' && Runner.gcc ? 'gcc' : 'vm';
  };
  Runner.setPreferred = function (v) { try { localStorage.setItem(ENGINE_KEY, v); } catch (e) {} };

  /** Splits "English\nРусская подсказка". */
  function splitMsg(m) {
    const i = m.indexOf('\n');
    return i < 0 ? { msg: m, hint: '' } : { msg: m.slice(0, i), hint: m.slice(i + 1) };
  }
  Runner.splitMsg = splitMsg;

  /* Russian hints for common gcc diagnostics. */
  const GCC_HINTS = [
    [/expected ';'/, 'Пропущена точка с запятой. Ошибка обычно в конце предыдущей строки'],
    [/implicit declaration of function '(printf|scanf|puts|putchar|getchar|fgets|fopen)'/, 'Подключите заголовок: #include <stdio.h>'],
    [/implicit declaration of function '(malloc|free|exit|rand|srand|atoi|abs|calloc|realloc|qsort)'/, 'Подключите заголовок: #include <stdlib.h>'],
    [/implicit declaration of function '(strlen|strcpy|strcmp|strcat|memset|memcpy)'/, 'Подключите заголовок: #include <string.h>'],
    [/implicit declaration of function '(sqrt|pow|sin|cos|fabs|floor|ceil)'/, 'Подключите заголовок: #include <math.h>'],
    [/implicit declaration of function/, 'Функция не объявлена: подключите нужный заголовок или напишите прототип до вызова'],
    [/incompatible implicit declaration of built-in function/, 'Не подключён заголовок стандартной библиотеки'],
    [/undeclared \(first use/, 'Переменная не объявлена (или опечатка в имени). Объявите её до использования'],
    [/format '%l?[dfs]' expects argument of type '(int|float|double) \*'/, 'В scanf нужно передавать адрес переменной: &x'],
    [/format '%d' expects argument of type 'int', but argument \d+ has type 'double'/, '%d печатает целое число; для double используйте %f'],
    [/format '%f' expects argument of type 'double', but argument \d+ has type 'int'/, '%f печатает вещественное число; для int используйте %d'],
    [/format .* expects/, 'Тип аргумента не совпадает со спецификатором формата'],
    [/too few arguments for format/, 'Спецификаторов в формате больше, чем аргументов'],
    [/too many arguments for format/, 'Аргументов больше, чем спецификаторов в формате'],
    [/is used uninitialized|may be used uninitialized/, 'Переменная используется до присваивания: в ней «мусор»'],
    [/unused variable/, 'Переменная объявлена, но не используется'],
    [/suggest parentheses around assignment used as truth value/, 'В условии «=» (присваивание). Для сравнения нужно «=="'],
    [/control reaches end of non-void function/, 'Функция должна вернуть значение, но дошла до конца без return'],
    [/expected declaration or statement at end of input/, 'Не хватает закрывающей фигурной скобки «}»'],
    [/stray '\\\d+' in program|stray '.' in program/, 'Недопустимый символ: русские буквы можно писать только в строках и комментариях'],
    [/missing terminating/, 'Не закрыта кавычка у строки или символа'],
    [/comparison of integer expressions of different signedness|comparison between signed and unsigned/, 'Сравнение знакового и беззнакового: отрицательное число станет огромным положительным'],
    [/lvalue required/, 'Слева от присваивания должна стоять переменная'],
    [/assignment to expression with array type/, 'Массиву нельзя присвоить значение целиком — используйте strcpy или цикл'],
    [/assignment of read-only/, 'Нельзя изменять константу (const)'],
    [/too few arguments to function/, 'Передано меньше аргументов, чем принимает функция'],
    [/too many arguments to function/, 'Передано больше аргументов, чем принимает функция'],
    [/conflicting types for/, 'Объявления функции не совпадают: проверьте прототип и определение'],
    [/undefined reference to `?WinMain/, 'В программе нет функции main'],
    [/multiple definition of/, 'Имя определено в двух файлах. Определение должно быть одно, остальные файлы получают объявление из заголовка'],
    [/undefined reference to/, 'Функция объявлена, но нигде не определена (или опечатка в имени)'],
    [/overflow|truncated/, 'Значение не помещается в тип переменной'],
    [/division by zero/, 'Деление на ноль'],
    [/array subscript .* (above|outside) array bounds/, 'Индекс выходит за границы массива'],
    [/statement with no effect/, 'Выражение ничего не делает: возможно, вместо «==» нужно «=»'],
  ];
  function gccHint(msg) {
    for (const [re, h] of GCC_HINTS) if (re.test(msg)) return h;
    return '';
  }

  /** Разбирает сообщения gcc. code — текст программы: по нему строки файлов переводятся в сквозные номера. */
  Runner.parseGcc = function (text, code) {
    const out = [];
    let cur = null;
    for (const line of (text || '').split(/\r?\n/)) {
      const m = /^(?:[A-Za-z]:)?([^:]*?):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.*)$/.exec(line);
      if (m) {
        const own = code ? CVM.globalLine(code, m[1].replace(/^.*[\\/]/, ''), +m[2]) : 0;
        cur = { line: own || +m[2], col: +m[3], severity: m[4] === 'fatal error' ? 'error' : m[4], msg: m[5].replace(/\s*\[-W[^\]]+\]$/, ''), hint: '', detail: '' };
        cur.hint = cur.severity === 'note' ? '' : gccHint(cur.msg);
        out.push(cur);
        continue;
      }
      const l = /:\s*((?:undefined reference to|multiple definition of) .*)$/.exec(line);
      if (l) { cur = { line: 0, col: 0, severity: 'error', msg: l[1], hint: gccHint(l[1]), detail: '' }; out.push(cur); continue; }
      if (/In function|In file included|^\s*from |^\s*$|collect2|ld returned|first defined here/.test(line)) continue;
      if (cur) cur.detail += line + '\n';
    }
    return out;
  };

  /**
   * Runs a program. Returns a handle {promise, stop()}.
   * opts: {code, stdin, engine: 'vm'|'gcc', onOut(text, stream), lang, cpu}; lang 'asm' и 'mix' — ассемблер (emu/run.js)
   * Result: {engine, stage: 'compile'|'runtime'|'done'|'stopped'|'timeout', diagnostics[], stdout, stderr,
   *          exitCode, error {msg, hint, line}, runtimeWarnings[], timeMs,
   *          files: [{name, bytes}] — файлы, которые программа создала или изменила}
   */
  Runner.run = function (opts) {
    if (opts.lang && opts.engine !== 'gcc') return runEmu(opts);
    return opts.engine === 'gcc' ? runGcc(opts) : runVM(opts);
  };

  const MAX_OUTPUT = 200000;
  const MAX_STEPS = 3e7;
  const MAX_MS = 20000;

  function runVM(opts) {
    let stopped = false;
    const t0 = performance.now();
    let size = 0, truncated = false;
    const promise = new Promise((resolve) => {
      let s;
      const res = { engine: 'vm', diagnostics: [], stdout: '', stderr: '', exitCode: null, error: null, runtimeWarnings: [] };
      try {
        s = new CVM.Session(opts.code, {
          std: opts.std,
          stdin: opts.stdin || '',
          args: opts.args || [],
          files: opts.files || {},
          argv0: opts.argv0 || '',
          onOut: (text, stream) => {
            if (truncated) return;
            size += text.length;
            if (size > MAX_OUTPUT) { truncated = true; text = text.slice(0, Math.max(0, MAX_OUTPUT - (size - text.length))) + '\n…[output truncated]\n'; }
            if (stream === 'stderr') res.stderr += text; else res.stdout += text;
            opts.onOut && opts.onOut(text, stream);
          },
          onWarn: (w) => { res.runtimeWarnings.push(Object.assign({ severity: 'warning', line: w.line }, splitMsg(w.msg))); },
        });
      } catch (e) {
        if (e instanceof CVM.CError) {
          res.stage = 'compile';
          res.diagnostics.push({ line: e.line, col: e.col, severity: 'error', msg: e.message, hint: e.hint });
          res.timeMs = performance.now() - t0;
          return resolve(res);
        }
        throw e;
      }
      res.diagnostics = s.compileWarnings.map(w => Object.assign({ severity: 'warning', line: w.line, col: w.col }, splitMsg(w.msg)));
      const tick = () => {
        if (stopped) { res.stage = 'stopped'; res.timeMs = performance.now() - t0; return resolve(res); }
        const done = s.run(25000);
        if (done) {
          res.exitCode = s.exitCode;
          if (s.error) {
            res.stage = s.error.kind === 'compile' ? 'compile' : 'runtime';
            res.error = { msg: s.error.message, hint: s.error.hint, line: s.error.line };
          } else res.stage = 'done';
          res.timeMs = performance.now() - t0;
          res.steps = s.machine.steps;
          res.files = s.files();
          return resolve(res);
        }
        if (s.machine.steps > MAX_STEPS || performance.now() - t0 > MAX_MS) {
          res.stage = 'timeout';
          res.error = { msg: 'time limit exceeded', hint: 'Программа выполняется слишком долго — возможно, бесконечный цикл', line: s.machine.line };
          res.timeMs = performance.now() - t0;
          return resolve(res);
        }
        setTimeout(tick, 0);
      };
      tick();
    });
    return { promise, stop() { stopped = true; } };
  }

  /** Программа на ассемблере в эмуляторе: выполняется порциями, чтобы страница не застывала. */
  function runEmu(opts) {
    let stopped = false;
    const t0 = performance.now();
    const promise = new Promise((resolve) => {
      const res = { engine: 'emulator', diagnostics: [], stdout: '', stderr: '', exitCode: null, error: null, runtimeWarnings: [] };
      let prog = null, m;
      try {
        prog = Emu.buildProgram(opts);
        m = new Emu.Machine(prog.asm, { model: prog.cpu, stdin: opts.stdin || '' });
      } catch (e) {
        const err = Emu.buildError(e, prog);
        res.stage = 'compile';
        res.diagnostics.push({ line: err.line, col: 0, severity: 'error', msg: err.message, hint: err.hint });
        return resolve(res);
      }
      m.feedEof();
      let n = 0, sent = 0;
      const out = () => { const t = m.text(); if (t.length > sent) { const d = t.slice(sent); sent = t.length; if (opts.onOut) opts.onOut(d, 'stdout'); } };
      const tick = () => {
        const until = performance.now() + 25;
        let go = true;
        while (go && performance.now() < until) for (let i = 0; i < 1000 && go; i++) { go = m.step(false); n++; }
        out();
        const late = go && (n > MAX_STEPS || performance.now() - t0 > MAX_MS);
        if (go && !late && !stopped) { setTimeout(tick, 0); return; }
        const r = Emu.result(m, prog, n, late);
        res.stdout = r.stdout; res.exitCode = r.exitCode; res.steps = n;
        res.timeMs = performance.now() - t0;
        res.stage = stopped ? 'stopped' : late ? 'timeout' : r.error ? 'runtime' : 'done';
        if (r.error) res.error = { msg: r.error.message, hint: r.error.hint, line: r.error.line };
        resolve(res);
      };
      tick();
    });
    return { promise, stop() { stopped = true; } };
  }

  function runGcc(opts) {
    const ctl = new AbortController();
    const t0 = performance.now();
    const promise = (async () => {
      const res = { engine: 'gcc', diagnostics: [], stdout: '', stderr: '', exitCode: null, error: null, runtimeWarnings: [] };
      let r;
      try {
        r = await fetch('api/run', { method: 'POST', body: JSON.stringify({ code: opts.code, stdin: opts.stdin || '', args: opts.args || [], files: opts.files || {}, argv0: opts.argv0 || '', lang: opts.lang || '' }), signal: ctl.signal }).then(x => x.json());
      } catch (e) {
        res.stage = ctl.signal.aborted ? 'stopped' : 'runtime';
        if (!ctl.signal.aborted) res.error = { msg: 'cannot reach the local gcc server', hint: 'Запустите python server.py или выберите Browser VM' };
        return res;
      }
      res.diagnostics = Runner.parseGcc(r.compiler || '', opts.code);
      res.timeMs = performance.now() - t0;
      if (r.stage === 'setup') { res.stage = 'runtime'; res.error = { msg: r.error, hint: '' }; return res; }
      if (!r.ok && r.stage === 'compile') {
        res.stage = 'compile';
        if (r.error) res.error = { msg: r.error, hint: '' };
        return res;
      }
      if (!r.ok) { res.stage = 'timeout'; res.error = { msg: 'time limit exceeded', hint: r.error || '' }; return res; }
      res.stdout = r.stdout.replace(/\r\n/g, '\n');
      res.stderr = r.stderr.replace(/\r\n/g, '\n');
      res.exitCode = r.exitCode;
      res.files = Object.entries(r.files || {}).map(([name, b64]) => ({ name, bytes: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }));
      res.stage = 'done';
      // Программа на ассемблере вправе вернуть любое число: аварией считаются только коды исключений Windows.
      const u = r.exitCode >>> 0;
      if (opts.lang ? u >= 0xC0000000 && u < 0xC1000000 : r.exitCode > 255 || r.exitCode < 0) {
        res.stage = 'runtime';
        const code = (r.exitCode >>> 0).toString(16).toUpperCase();
        const known = { C0000005: 'access violation (segmentation fault)', C0000094: 'integer division by zero', C00000FD: 'stack overflow' };
        res.error = { msg: `program crashed: ${known[code] || 'exception 0x' + code}`, hint: 'Программа аварийно завершилась. Запустите её в Browser VM — там будет видно, где и почему' };
      }
      if (opts.onOut) { if (res.stdout) opts.onOut(res.stdout, 'stdout'); if (res.stderr) opts.onOut(res.stderr, 'stderr'); }
      return res;
    })();
    return { promise, stop() { ctl.abort(); } };
  }

  /** Сверяет файлы после запуска с ожидаемыми в тесте задачи ({имя: текст}).
      Возвращает расхождения: [{ name, expected, got }], got === null — файла нет (или он не изменился). */
  Runner.fileErrors = function (res, expected) {
    const out = [];
    for (const [name, text] of Object.entries(expected || {})) {
      const f = (res.files || []).find(x => x.name === name);
      const got = f ? new TextDecoder().decode(f.bytes) : null;
      if (got === null || Runner.normalize(got) !== Runner.normalize(text)) out.push({ name, expected: text, got });
    }
    return out;
  };

  /** Output comparison used by tasks: ignores trailing spaces and trailing newlines. */
  Runner.normalize = (s) => (s || '').replace(/\r\n/g, '\n').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');
})();
