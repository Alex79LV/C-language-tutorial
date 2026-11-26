"""Builds the tutorial content.

Lessons are Markdown files in content/ with a few special fenced blocks:

    ```c                      runnable example (Run / Debug buttons)
    ```c norun                static code listing
    ```c debug                example that opens the memory view
    ```c stdin="3 4"          example with predefined input
    ```c args="-n 5"          example run with command-line arguments
    ```file data.txt          a virtual file for the examples of the lesson
    ```c (first line "//// main.c")  several files in one block, each begins with "//// name.c" or "//// name.h"
    ```bits width="8" a="0x2C" b="0x0F" op="& | ^"   clickable bits; fields="name:len ..." splits them from the top bit
    ```c c23                  C23 example: runs in the browser VM only, gcc 6 does not know C23
    ```asm                    32-bit assembly (Intel syntax, entry _main): emulator and gcc; asm norun, asm debug, stdin=
    ```asm cpu="8086"         16-bit .COM program: emulator only
    ```asm mix                //// main.c and //// func.s together
    ```c2asm compiler="2"     C source next to the code a compiler makes of it (builtin, 0, 1, 2, s)
    ```c ub                   output is undefined behavior (not compared with gcc in tests)
    ```c addr                 output shows addresses (%p), differs between runs: not compared

    ```quiz                   questions:
    ? Question text           (lines starting with "| " are code shown with the question)
    - wrong option
    + right option
    = text answer             (instead of options; several "=" lines allowed)
    > explanation

    ```task                   exercise with automatic checking:
    id: unique-id
    title: Title
    ---
    statement (Markdown)
    ---starter
    code
    ---solution
    code
    ---tests
    stdin: 3 4                (optional, may span lines until "stdout:")
    stdout:
    expected output
    ===                       (next test)
    ---rules                  (optional) requirements checked on the source text itself
    forbid /regex/ message    the code must not match
    require /regex/ message   the code must match
    ---hint
    hint text

Usage:
    python build.py           # writes web/content.js
    python build.py --check   # also compiles every example and solution with gcc
                              # and checks task tests; writes web/tests/lesson-cases.json
"""

import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
OUT = ROOT / "web" / "content.js"
BOARD = CONTENT / "board"                 # учебная плата: board.h и board.c
BOARD_OUT = ROOT / "web" / "board.js"
CASES = ROOT / "web" / "tests" / "lesson-cases.json"


class BuildError(Exception):
    pass


def parse_front_matter(text, path):
    meta = {}
    if text.startswith("---\n"):
        end = text.index("\n---\n", 4)
        for line in text[4:end].splitlines():
            if not line.strip():
                continue
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
        text = text[end + 5:]
    if "id" not in meta or "title" not in meta:
        raise BuildError(f"{path}: front matter needs id and title")
    return meta, text


def parse_info(info):
    """'c norun stdin="1 2"' -> ('c', {'norun': True, 'stdin': '1 2'})"""
    parts = re.findall(r'(\w+)="((?:[^"\\]|\\.)*)"|(\S+)', info)
    lang, opts = None, {}
    for k, v, word in parts:
        if word:
            if lang is None:
                lang = word
            else:
                opts[word] = True
        else:
            opts[k] = bytes(v, "utf-8").decode("unicode_escape").encode("latin-1").decode("utf-8")
    return lang or "", opts


def split_args(text):
    """Command-line arguments split as a shell would (quotes group words)."""
    import shlex
    return shlex.split(text) if text.strip() else []


def parse_quiz(body, path):
    questions, q = [], None
    code = []
    for raw in body.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        tag, rest = line[:1], line[2:] if len(line) > 1 else ""
        if tag == "?":
            if q:
                questions.append(q)
            q = {"q": rest, "code": "", "options": [], "answers": [], "explain": ""}
        elif q is None:
            raise BuildError(f"{path}: quiz must start with '? question'")
        elif tag == "|":
            q["code"] += (line[2:] if len(line) > 1 else "") + "\n"
        elif tag in "+-":
            q["options"].append({"text": rest, "ok": tag == "+"})
        elif tag == "=":
            q["answers"].append(rest)
        elif tag == ">":
            q["explain"] += (" " if q["explain"] else "") + rest
        else:
            raise BuildError(f"{path}: bad quiz line: {line}")
    if q:
        questions.append(q)
    for x in questions:
        if x["options"] and not any(o["ok"] for o in x["options"]):
            raise BuildError(f"{path}: question without a correct option: {x['q']}")
        if not x["options"] and not x["answers"]:
            raise BuildError(f"{path}: question needs options or '=' answers: {x['q']}")
    return questions


def parse_test(chunk, path, task_id):
    """A test: optional 'argv0:', 'args:', 'stdin:' lines, then 'stdout:' and the expected output.

    После вывода могут идти разделы 'outfile: имя' — ожидаемое содержимое файлов, которые программа записала.
    """
    test = {"stdin": "", "args": [], "argv0": "", "stdout": ""}
    lines = chunk.strip("\n").split("\n")
    for i, line in enumerate(lines):
        key, _, value = line.partition(":")
        key = key.strip()
        if key == "stdout":
            parts = re.split(r"^outfile:[ \t]*(\S+)[ \t]*$", "\n".join(lines[i + 1:]), flags=re.M)
            test["stdout"] = parts[0].strip("\n") + "\n"
            if len(parts) > 1:
                test["outfiles"] = {parts[k]: parts[k + 1].strip("\n") + "\n" for k in range(1, len(parts), 2)}
            return test
        if key == "args":
            test["args"] = split_args(value.strip())
        elif key == "argv0":
            test["argv0"] = value.strip()
        elif key == "stdin":
            stdin = value[1:] if value.startswith(" ") else value
            stdin = stdin.replace("\\n", "\n").replace("\\t", "\t")
            if stdin and not stdin.endswith("\n"):
                stdin += "\n"
            test["stdin"] = stdin
        elif line.strip():
            break
    raise BuildError(f"{path}: task {task_id}: bad test block:\n{chunk}")


# Комментарии, строки и символьные константы программы на Си (см. code_only).
C_NOISE = re.compile(r"""/\*.*?\*/|//[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'""", re.S)


ASM_NOISE = re.compile(r"""[;#][^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'""", re.S)


def asm_only(source):
    """То же, что code_only, для ассемблера: без комментариев «;» и «#» и содержимого строк (W.asmOnly в widgets.js)."""
    return ASM_NOISE.sub(lambda m: " " if m.group(0)[0] in ";#" else m.group(0)[0] * 2, source)


def code_only(source):
    """Возвращает программу без комментариев и без содержимого строк и символьных констант.

    Правила ---rules проверяют только код: слово ungetch в комментарии нарушением не считается.
    Та же замена делается в браузере (W.codeOnly в widgets.js) — менять их нужно вместе.
    """
    return C_NOISE.sub(lambda m: " " if m.group(0)[0] == "/" else m.group(0)[0] * 2, source)


def parse_rules(content, path, task_id):
    """Разбирает раздел ---rules: строки «forbid /регулярное выражение/ пояснение» и «require /…/ …».

    Выражение выполняется и в Python, и в JavaScript, поэтому допустим только общий для них синтаксис.
    Возвращает список {kind, re, text}; при ошибке в строке или выражении бросает BuildError.
    """
    rules = []
    for line in content.strip().splitlines():
        m = re.match(r"(forbid|require)\s+/(.+)/\s+(.+)$", line.strip())
        if not m:
            raise BuildError(f"{path}: task {task_id}: bad rule: {line}")
        try:
            re.compile(m.group(2))
        except re.error as e:
            raise BuildError(f"{path}: task {task_id}: bad rule regex {m.group(2)}: {e}")
        rules.append({"kind": m.group(1), "re": m.group(2), "text": m.group(3)})
    return rules


def broken_rules(rules, source, lang=""):
    """Возвращает пояснения правил, которые программа source нарушает. lang — язык задачи ("asm" или пусто)."""
    code = asm_only(source) if lang == "asm" else code_only(source)
    return [r["text"] for r in rules if bool(re.search(r["re"], code)) != (r["kind"] == "require")]


def parse_task(body, path):
    """Разбирает блок задачи: заголовок (id, title) и разделы ---name. Возвращает словарь задачи."""
    sections = re.split(r"^---(\w*)(?:[ \t]+(\S+))?[ \t]*$", body, flags=re.M)
    head = sections[0]
    task = {"id": "", "title": "", "text": "", "starter": "", "solution": "", "tests": [], "hints": [],
            "files": {}, "rules": []}
    for line in head.strip().splitlines():
        k, _, v = line.partition(":")
        task[k.strip()] = v.strip()
    for i in range(1, len(sections), 3):
        name, arg, content = sections[i], sections[i + 1], sections[i + 2]
        if name == "":
            task["text"] = content.strip()
        elif name in ("starter", "solution"):
            task[name] = content.strip("\n") + "\n"
        elif name == "hint":
            task["hints"].append(content.strip())
        elif name == "file":
            if not arg:
                raise BuildError(f"{path}: ---file needs a file name")
            body = content.strip("\n")
            task["files"][arg] = body + "\n" if body else ""      # an empty section is an empty file
        elif name == "rules":
            task["rules"] = parse_rules(content, path, task["id"])
        elif name == "tests":
            for chunk in re.split(r"^===[ \t]*$", content, flags=re.M):
                if chunk.strip():
                    task["tests"].append(parse_test(chunk, path, task["id"]))
        else:
            raise BuildError(f"{path}: unknown task section ---{name}")
    if not task["id"] or not task["title"]:
        raise BuildError(f"{path}: task needs id and title")
    if not task["tests"]:
        raise BuildError(f"{path}: task {task['id']} has no tests")
    return task


# A fence of 3+ backticks; the closing fence must have the same length,
# so a ````task block may contain ``` blocks inside.
FENCE = re.compile(r"^(`{3,})([^\n`]*)\n(.*?)^\1[ \t]*$", re.M | re.S)


BIT_OPS = ("&", "|", "^", "~", "<<", ">>")


def parse_bits(opts, path):
    """Блок ```bits: число или два числа, биты которых можно переключать. Возвращает блок для widgets.js.

    width — число бит (4…32, по умолчанию 8); a, b — начальные значения (можно 0x…);
    op — операции через пробел, первая выбрана сразу; для << и >> значение b — на сколько сдвинуть;
    fields — поля «имя:длина» через пробел, от старшего бита к младшему. Ошибка в параметрах — BuildError.
    """
    try:
        width, a, b = int(opts.get("width", "8")), int(opts.get("a", "0"), 0), int(opts.get("b", "0"), 0)
        fields = [(n, int(k)) for n, k in (f.split(":") for f in opts.get("fields", "").split())]
    except ValueError as e:
        raise BuildError(f"{path}: ```bits: {e}")
    ops = opts.get("op", "").split()
    if not 4 <= width <= 32 or not 0 <= a < 2 ** width or not 0 <= b < 2 ** width or any(o not in BIT_OPS for o in ops):
        raise BuildError(f"{path}: ```bits: bad parameters {opts}")
    if fields and sum(k for _, k in fields) != width:
        raise BuildError(f"{path}: ```bits: the fields must cover {width} bits")
    return {"type": "bits", "width": width, "a": a, "b": b, "ops": ops, "fields": fields}


def parse_lesson(path):
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    meta, body = parse_front_matter(text, path)
    blocks, pos, files = [], 0, {}
    for m in FENCE.finditer(body):
        md = body[pos:m.start()]
        if md.strip():
            blocks.append({"type": "md", "text": md})
        lang, opts = parse_info(m.group(2).strip())
        content = m.group(3)
        if lang == "c":
            blocks.append({"type": "code", "code": content, "run": not opts.get("norun"),
                           "debug": bool(opts.get("debug")), "stdin": opts.get("stdin", ""),
                           "expectError": opts.get("error", ""), "ub": bool(opts.get("ub") or opts.get("addr")),
                           "args": split_args(opts.get("args", ""))})
            if opts.get("c23"):
                blocks[-1]["std"] = "c23"
        elif lang == "asm":
            blocks.append({"type": "code", "lang": "mix" if opts.get("mix") else "asm", "cpu": opts.get("cpu", "486"), "code": content,
                           "run": not opts.get("norun"), "debug": bool(opts.get("debug")), "stdin": opts.get("stdin", ""),
                           "expectError": opts.get("error", ""), "ub": False, "args": []})
        elif lang == "c2asm":
            blocks.append({"type": "c2asm", "code": content, "compiler": opts.get("compiler", "builtin")})
        elif lang == "quiz":
            blocks.append({"type": "quiz", "questions": parse_quiz(content, path)})
        elif lang == "task":
            blocks.append({"type": "task", **parse_task(content, path)})
        elif lang == "bits":
            blocks.append(parse_bits(opts, path))
        elif lang == "file":
            # ```file name.txt — a virtual file shared by all examples of the lesson
            name = m.group(2).strip().split(None, 1)[1] if len(m.group(2).strip().split(None, 1)) > 1 else ""
            if not name:
                raise BuildError(f"{path}: ```file needs a file name")
            files[name] = content
            blocks.append({"type": "file", "name": name, "content": content})
        else:
            blocks.append({"type": "md", "text": m.group(0)})
        pos = m.end()
    if body[pos:].strip():
        blocks.append({"type": "md", "text": body[pos:]})
    return {"id": meta["id"], "title": meta["title"], "summary": meta.get("summary", ""),
            "sources": meta.get("sources", ""), "blocks": blocks, "files": files}


def check_names(lessons):
    """Проверяет, что id задач не повторяются, а ссылки #/l/… ведут на существующие уроки. Нарушение — BuildError."""
    seen = {}
    for lid, lesson in lessons.items():
        for b in lesson["blocks"]:
            if b["type"] == "task":
                if b["id"] in seen:
                    raise BuildError(f"task id {b['id']} is used in {seen[b['id']]} and {lid}")
                seen[b["id"]] = lid
            for link in re.findall(r"#/l/([\w-]+)", b.get("text", "")):
                if link not in lessons:
                    raise BuildError(f"{lid}: link to an unknown lesson #/l/{link}")


def build():
    course = json.loads((CONTENT / "course.json").read_text(encoding="utf-8"))
    lessons, ids = {}, set()
    for track in course["tracks"]:
        for part in track["parts"]:
            refs = []
            for rel in part["lessons"]:
                lesson = parse_lesson(CONTENT / rel)
                if lesson["id"] in ids:
                    raise BuildError(f"duplicate lesson id {lesson['id']}")
                ids.add(lesson["id"])
                lessons[lesson["id"]] = lesson
                refs.append(lesson["id"])
            part["lessons"] = refs
    check_names(lessons)
    data = {"course": course, "lessons": lessons}
    js = "// Generated by build.py — do not edit.\nwindow.COURSE_DATA = " + \
         json.dumps(data, ensure_ascii=False, indent=1) + ";\n"
    OUT.write_text(js, encoding="utf-8", newline="\n")
    board = {n: (BOARD / n).read_text(encoding="utf-8").replace("\r\n", "\n") for n in ("board.h", "board.c")}
    BOARD_OUT.write_text("// Generated by build.py from content/board - do not edit.\nCVM.boardFiles = "
                         + json.dumps(board, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8", newline="\n")
    ntask = sum(1 for l in lessons.values() for b in l["blocks"] if b["type"] == "task")
    print(f"content.js: {len(lessons)} lessons, {ntask} tasks")
    return data


def normalize(s):
    return "\n".join(line.rstrip() for line in s.replace("\r\n", "\n").rstrip("\n").split("\n"))


def out_file(result, name):
    """Текст файла, записанного программой (ответ server.compile_and_run), или None, если файла нет."""
    data = result.get("files", {}).get(name)
    return None if data is None else base64.b64decode(data).decode("utf-8", errors="replace")


def file_errors(result, test):
    """Имена файлов, содержимое которых после запуска не совпало с ожидаемым в тесте."""
    return [name for name, text in test.get("outfiles", {}).items()
            if normalize(out_file(result, name) or "") != normalize(text) or out_file(result, name) is None]


def emulator_only(block):
    """Программы 8086 gcc собрать не может: их проверяет только эмулятор на странице /tests/."""
    return block.get("cpu") == "8086"


def starter_passes(server, task):
    """Возвращает True, если заготовка задачи без правок проходит все тесты. Запускает gcc."""
    if emulator_only(task):
        return False
    for t in task["tests"]:
        r = server.compile_and_run(task["starter"], t["stdin"], args=t["args"], files=task["files"], argv0=t["argv0"],
                                   lang=task.get("lang", ""))
        if not r["ok"] or normalize(r["stdout"]) != normalize(t["stdout"]) or file_errors(r, t):
            return False
    return True


def check(data):
    """Компилирует gcc все примеры и решения, сверяет тесты задач и записывает lesson-cases.json.

    Возвращает число ошибок. Предупреждения gcc печатаются, но ошибками не считаются.
    """
    sys.path.insert(0, str(ROOT))
    import server  # noqa: E402  (uses the same gcc settings as the app)
    failures, cases = 0, []
    for lid, lesson in data["lessons"].items():
        for i, b in enumerate(lesson["blocks"]):
            if b["type"] == "code" and b.get("std"):
                # gcc учебника C23 не понимает: такие примеры проверяет только машина на странице /tests/
                if b["run"] and not b["expectError"]:
                    cases.append({"name": f"lesson {lid}#{i}", "code": b["code"], "stdin": b["stdin"], "std": b["std"]})
            elif b["type"] == "code" and b["run"] and not b["expectError"] and emulator_only(b):
                cases.append({"name": f"lesson {lid}#{i}", "code": b["code"], "stdin": b["stdin"], "lang": b["lang"], "cpu": b["cpu"]})
            elif b["type"] == "code" and b["run"] and not b["expectError"]:
                r = server.compile_and_run(b["code"], b["stdin"], args=b["args"], files=lesson.get("files"), lang=b.get("lang", ""))
                name = f"{lid}#{i}"
                if not r["ok"]:
                    failures += 1
                    print(f"FAIL {name}: {r.get('compiler') or r.get('error')}")
                elif r.get("compiler"):
                    print(f"WARN {name}: gcc warnings:\n{r['compiler']}")
                cases.append({"name": "lesson " + name, "code": b["code"], "stdin": b["stdin"], "ub": b["ub"],
                              "args": b["args"], "files": lesson.get("files") or {}})
                if b.get("lang"):
                    cases[-1]["lang"] = b["lang"]
            if b["type"] == "task":
                name = f"{lid}/{b['id']}"
                # Эталонное решение обязано выполнять правила, а заготовка не должна засчитываться сразу:
                # она либо нарушает правило, либо не проходит хотя бы один тест.
                for text in broken_rules(b["rules"], b["solution"], b.get("lang", "")):
                    failures += 1
                    print(f"FAIL {name}: solution breaks the rule: {text}")
                if b["rules"] and not broken_rules(b["rules"], b["starter"], b.get("lang", "")) and starter_passes(server, b):
                    failures += 1
                    print(f"FAIL {name}: the starter already passes all tests and rules")
                if emulator_only(b):
                    for t_i, t in enumerate(b["tests"]):
                        cases.append({"name": f"task {name} #{t_i + 1}", "code": b["solution"], "stdin": t["stdin"],
                                      "lang": b["lang"], "cpu": b["cpu"], "expect": t["stdout"]})
                    continue
                for t_i, t in enumerate(b["tests"]):
                    r = server.compile_and_run(b["solution"], t["stdin"], args=t["args"], files=b["files"],
                                              argv0=t["argv0"], lang=b.get("lang", ""))
                    if not r["ok"]:
                        failures += 1
                        print(f"FAIL {name} test {t_i + 1}: {r.get('compiler') or r.get('error')}")
                        continue
                    if normalize(r["stdout"]) != normalize(t["stdout"]):
                        failures += 1
                        print(f"FAIL {name} test {t_i + 1}: expected\n{t['stdout']}got\n{r['stdout']}")
                    for bad in file_errors(r, t):
                        failures += 1
                        print(f"FAIL {name} test {t_i + 1}: {bad}: got\n{out_file(r, bad)}")
                    cases.append({"name": f"task {name} #{t_i + 1}", "code": b["solution"], "stdin": t["stdin"],
                                  "args": t["args"], "files": b["files"], "argv0": t["argv0"]})
                    if b.get("lang"):
                        cases[-1]["lang"] = b["lang"]
                if r.get("compiler"):
                    print(f"WARN {name}: gcc warnings in solution:\n{r['compiler']}")
    CASES.write_text(json.dumps(cases, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"check: {len(cases)} programs, {failures} failures; wrote {CASES.relative_to(ROOT)}")
    return failures


def fill():
    """Authoring helper: replaces a test's expected output written as a single '?' line
    with the output of the task's reference solution compiled by gcc. Review the result!"""
    sys.path.insert(0, str(ROOT))
    import server  # noqa: E402
    for path in sorted(CONTENT.rglob("*.md")):
        text = path.read_text(encoding="utf-8")
        if "stdout:\n?\n" not in text and not re.search(r"^outfile:.*\n\?$", text, re.M):
            continue
        lesson = parse_lesson(path)
        for b in lesson["blocks"]:
            if b["type"] != "task" or not any("?\n" in (t["stdout"], *t.get("outfiles", {}).values()) for t in b["tests"]):
                continue
            start = text.index(f"id: {b['id']}\n")
            end = text.index("\n````", start)
            region = text[start:end]
            for t in b["tests"]:
                if "?\n" not in (t["stdout"], *t.get("outfiles", {}).values()):
                    continue
                r = server.compile_and_run(b["solution"], t["stdin"], args=t["args"], files=b["files"],
                                          argv0=t["argv0"], lang=b.get("lang", ""))
                if not r["ok"]:
                    raise BuildError(f"{b['id']}: solution failed: {r.get('compiler') or r.get('error')}")
                if t["stdout"] == "?\n":
                    out = "\n".join(l.rstrip() for l in r["stdout"].replace("\r\n", "\n").rstrip("\n").split("\n"))
                    region = region.replace("stdout:\n?\n", "stdout:\n" + out + "\n", 1)
                    print(f"filled {path.name} {b['id']}:\n{out}\n")
                for name, want in t.get("outfiles", {}).items():
                    if want == "?\n":
                        out = normalize(out_file(r, name) or "")
                        region = region.replace(f"outfile: {name}\n?\n", f"outfile: {name}\n{out}\n", 1)
                        print(f"filled {path.name} {b['id']} {name}:\n{out}\n")
            text = text[:start] + region + text[end:]
        path.write_text(text, encoding="utf-8", newline="\n")


def main():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    try:
        if "--fill" in sys.argv:
            fill()
        data = build()
    except BuildError as e:
        print("build error:", e)
        sys.exit(1)
    if "--check" in sys.argv:
        sys.exit(1 if check(data) else 0)


if __name__ == "__main__":
    main()
