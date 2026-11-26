"""Быстрая проверка одной части основного курса через gcc.

Запуск из папки c-tutorial, после python build.py:
    python tools/check_part.py 6        # часть 6 основного курса
    python tools/check_part.py 3 kr     # глава 3 другого трека (main, kr, ptr, bits, emb, asm)
    python tools/check_part.py ref      # все примеры справочника библиотеки
    python tools/check_part.py ref math # примеры одного заголовка справочника (id файла content/ref)

Что проверяется: примеры собираются, решения проходят тесты и правила ---rules, ни одна заготовка
не засчитывается без правок. Примеры error="compile", которые gcc всё же собирает, отмечаются.
Программа ничего не записывает. Полную проверку курса она не заменяет: lesson-cases.json для
тестовой страницы создаёт только build.py --check.

gcc запускается в нескольких потоках, поэтому часть проверяется примерно за минуту.
Код завершения: 0 — ошибок нет, 1 — есть, 2 — неверные параметры.
"""

import concurrent.futures as cf
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build   # noqa: E402  (модули проекта лежат в корне c-tutorial)
import server  # noqa: E402

THREADS = 4    # больше не ускоряет: время уходит на запуск процессов gcc в Windows


def load_course():
    """Читает web/content.js и возвращает данные курса (тот же объект, что видит браузер)."""
    text = (ROOT / "web" / "content.js").read_text(encoding="utf-8")
    return json.loads(text[text.index("{"):text.rindex(";")])


def collect_jobs(data, lessons):
    """Собирает программы для запуска: (имя, код, stdin, args, файлы, argv0, ожидаемый вывод, вид ошибки, тест).

    Ожидаемый вывод None означает, что пример должен просто собраться и выполниться.
    """
    jobs = []
    for lid in lessons:
        lesson = data["lessons"][lid]
        for i, b in enumerate(lesson["blocks"]):
            if b["type"] in ("code", "task") and build.emulator_only(b):
                continue                             # 8086: только эмулятор
            if b["type"] == "code" and b["run"] and not b.get("std"):    # C23 проверяет только машина
                jobs.append((f"{lid}#{i}", b["code"], b["stdin"], b["args"], lesson.get("files") or {}, None, None,
                             b["expectError"], None, b.get("lang", "")))
            elif b["type"] == "task":
                for k, t in enumerate(b["tests"], 1):
                    jobs.append((f"{b['id']} test {k}", b["solution"], t["stdin"], t["args"], b["files"],
                                 t["argv0"], t["stdout"], "", t, b.get("lang", "")))
    return jobs


def run_job(job):
    """Компилирует и выполняет одну программу; возвращает её описание и ответ server.compile_and_run."""
    name, code, stdin, args, files, argv0 = job[:6]
    return job, server.compile_and_run(code, stdin, args=args, files=files, argv0=argv0, lang=job[9])


def report(job, result):
    """Печатает замечание по одной программе. Возвращает 1, если это ошибка, иначе 0."""
    name, expected, kind = job[0], job[6], job[7]
    if kind:
        # Ошибку выполнения настоящий gcc не обязан обнаружить, её ловит браузерная машина.
        # Ошибку компиляции gcc 6 иногда заменяет предупреждением (нет прототипа), поэтому
        # это только замечание: такие примеры нужно посмотреть в браузере.
        if kind == "compile" and result.get("stage") != "compile":
            print(f"NOTE {name}: gcc собирает пример, помеченный error=\"compile\"")
        return 0
    if not result["ok"]:
        print(f"FAIL {name}: {result.get('compiler') or result.get('error')}")
        return 1
    if expected is not None and build.normalize(result["stdout"]) != build.normalize(expected):
        print(f"DIFF {name}\nожидалось:\n{expected}получено:\n{result['stdout']}")
        return 1
    for bad in build.file_errors(result, job[8] or {}):
        print(f"FILE {name}: {bad}: получено:\n{build.out_file(result, bad)}")
        return 1
    if result.get("compiler"):
        print(f"WARN {name}: {result['compiler'].strip().splitlines()[1:2]}")
    return 0


def check_ref(data, only):
    """Собирает и выполняет gcc примеры справочника (все или заголовка only) и печатает итог.

    Пример считается ошибкой, если gcc его не собрал или программа завершилась неудачно;
    предупреждения печатаются как WARN. Вывод не сравнивается: эталона у примеров нет,
    совпадение с машиной проверяет страница /tests/index.html?only=ref-. Возвращает 0 или 1.
    """
    jobs = [(name, b["code"], b["stdin"], b["args"], {}, None, None, b["expectError"], None, "")
            for name, b in build.ref_blocks(data.get("ref", []))
            if b["type"] == "code" and b["run"] and not b.get("std") and (not only or name.startswith(f"ref-{only}/")
                                                                           or name.startswith(f"ref-{only}#"))]
    problems = 0
    with cf.ThreadPoolExecutor(THREADS) as pool:
        for job, result in pool.map(run_job, jobs):
            problems += report(job, result)
    print(f"Справочник{' ' + only if only else ''}: {len(jobs)} программ, ошибок: {problems}")
    return 1 if problems else 0


def main():
    """Разбирает параметры, проверяет часть (или справочник) и печатает итог."""
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    data = load_course()
    if len(sys.argv) > 1 and sys.argv[1] == "ref":
        return check_ref(data, sys.argv[2] if len(sys.argv) > 2 else "")
    track = next((t for t in data["course"]["tracks"] if t["id"] == (sys.argv[2] if len(sys.argv) > 2 else "main")), None)
    number = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 0
    if track is None or not 1 <= number <= len(track["parts"]):
        print(__doc__)
        return 2
    part = track["parts"][number - 1]
    tasks = [b for lid in part["lessons"] for b in data["lessons"][lid]["blocks"] if b["type"] == "task"]
    jobs = collect_jobs(data, part["lessons"])
    problems = 0
    with cf.ThreadPoolExecutor(THREADS) as pool:
        for job, result in pool.map(run_job, jobs):
            problems += report(job, result)
        for task in tasks:
            for text in build.broken_rules(task["rules"], task["solution"], task.get("lang", "")):
                print(f"RULE {task['id']}: решение нарушает правило: {text}")
                problems += 1
        # Заготовка, которая сразу проходит всё, означает слишком слабые тесты.
        passes = pool.map(lambda t: not build.broken_rules(t["rules"], t["starter"], t.get("lang", ""))
                          and build.starter_passes(server, t), tasks)
        for task, ok in zip(tasks, passes):
            if ok:
                print(f"STARTER {task['id']}: заготовка проходит проверку без правок")
                problems += 1
    print(f"{part['title']}: {len(part['lessons'])} уроков, {len(tasks)} задач, {len(jobs)} программ, ошибок: {problems}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
