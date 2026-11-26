/* Запуск программ на ассемблере для уроков, задач и проверочной страницы (без интерфейса).

   Виды программ (lang):
     'asm' — текст ассемблера целиком; процессор cpu: '486' (по умолчанию) или '8086';
     'mix' — программа из нескольких файлов: один .c (встроенный компилятор) и файлы .s, только 486.
   Наружу: Emu.buildProgram, Emu.runSync. */
'use strict';
(function (root) {
  const E = root.Emu, C = root.CVM;

  /**
   * Готовит текст ассемблера. opt: { lang, cpu, code }.
   * Возвращает { asm, cpu, line }: line(n) переводит номер строки собранного текста в строку редактора (0 — нет такой).
   * Ошибки: CVM.CError для части на Си, Emu.AsmError — нет файлов.
   */
  E.buildProgram = function (opt) {
    const cpu = opt.cpu || '486';
    if (opt.lang !== 'mix') return { asm: opt.code, cpu, line: (n) => n };
    const parts = C.splitFiles(opt.code) || [];
    const cFiles = parts.filter(p => p.name.endsWith('.c')), sFiles = parts.filter(p => p.name.endsWith('.s'));
    if (cFiles.length !== 1 || !sFiles.length) throw new E.AsmError('one .c file and at least one .s file are needed', 'Нужны один файл .c и хотя бы один файл .s', 1);
    const userFiles = new Map(parts.map(p => [p.name, p]));
    let text = E.compileC(cFiles[0].text, '486', { file: cFiles[0].name, userFiles }).asm;
    const pieces = [];               // { from, part }: с какой строки собранного текста начинается файл
    for (const p of sFiles) {
      text += '\n\t.text\n\t.loc 2 0\n';       // .loc 2 0: дальше строки не из файла Си
      pieces.push({ from: text.split('\n').length, part: p });
      text += p.text;
    }
    const line = (n) => {
      let best = null;
      for (const x of pieces) if (x.from <= n) best = x;
      return best ? best.part.line + n - best.from : 0;
    };
    return { asm: text, cpu, line };
  };

  /** Ошибка сборки в виде { message, hint, line } со строкой редактора. Чужие исключения пробрасываются. */
  E.buildError = function (e, prog) {
    if (!(e instanceof C.CError) && !(e instanceof E.AsmError)) throw e;
    const line = e instanceof E.AsmError && prog ? prog.line(e.line || 0) : e.line || 0;
    return { message: e.message, hint: e.hint || '', line };
  };

  /** Строка редактора, на которой стоит процессор (0 — неизвестна). */
  E.lineAt = function (m, prog) {
    const r = m.prog.rows.find(x => x.addr === m.cpu.ip);
    if (!r) return 0;
    return r.cline || prog.line(r.line);
  };

  /** Собирает и выполняет программу сразу, ввод — целиком. Для проверочной страницы и простых запусков. */
  E.runSync = function (opt) {
    let prog = null, m;
    try {
      prog = E.buildProgram(opt);
      m = new E.Machine(prog.asm, { model: prog.cpu, stdin: opt.stdin || '' });
    } catch (e) {
      return { ok: false, stage: 'compile', error: E.buildError(e, prog), stdout: '', exitCode: null, steps: 0 };
    }
    m.feedEof();
    const limit = opt.maxSteps || 4e6;
    let n = 0;
    while (n < limit && m.step(false)) n++;
    return E.result(m, prog, n, n >= limit);
  };

  /** Итог выполнения машины m: тот же вид, что у CVM.runSync. */
  E.result = function (m, prog, steps, late) {
    let error = null;
    if (late) error = { message: 'time limit exceeded', hint: 'Программа выполняется слишком долго — возможно, бесконечный цикл', line: E.lineAt(m, prog) };
    else if (m.state === 'fault') error = { message: m.fault.message, hint: m.fault.hint || '', line: E.lineAt(m, prog) };
    return { ok: !error, stage: error ? 'runtime' : 'run', error, stdout: m.text(), exitCode: m.exitCode, steps };
  };
})(typeof window !== 'undefined' ? window : globalThis);
