"""Локальный сервер учебника по Си.

Раздаёт папку web/ и компилирует программы настоящим gcc:
    POST /api/run — собрать и запустить; POST /api/asm — перевести в ассемблер 486 (вкладка Emulator);
    POST /api/as  — собрать ассемблер через GNU as (только для проверочной страницы).

Запуск:
    python server.py            # http://127.0.0.1:8000
    python server.py --port 8080

Сервер слушает только 127.0.0.1 — программы учеников запускаются
на вашем компьютере, поэтому наружу он не открывается.
"""

import base64
import argparse
import re
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"

COMPILE_TIMEOUT = 20      # секунд на компиляцию
RUN_TIMEOUT = 5           # секунд на выполнение программы
MAX_OUTPUT = 64 * 1024    # не больше 64 КБ вывода
MAX_SOURCE = 200 * 1024


def find_gcc():
    """Ищет gcc и возвращает путь к gcc.exe (или None, если gcc нет нигде).

    Порядок: переменная CC (явный выбор пользователя всегда главный), затем эталонный
    gcc 6.3 учебника, затем gcc из PATH и типичные места MSYS2.
    """
    # ../C/MinGW — копия диска C: старого компьютера рядом с репозиторием
    # (C:\projects\_projects_claude\CLANG\C\MinGW): там 32-битный gcc 6.3 (MinGW.org), которым
    # проверены ответы задач и под который написаны уроки (sizeof указателя 4, стандарт C11).
    # Он стоит раньше PATH, потому что в PATH может оказаться другой gcc: на этой машине
    # (03.12.2026) первым находился 64-битный gcc 16.2 из MSYS2, и с ним часть выводов
    # не совпадала с уроками, а каждая программа получала лишнее предупреждение
    # '__p__fmode' redeclared. Другой компьютер без этой папки по-прежнему берёт gcc из PATH.
    here_mingw = Path(__file__).resolve().parent.parent / "C" / "MinGW" / "bin" / "gcc.exe"
    candidates = [os.environ.get("CC"), str(here_mingw), r"C:\MinGW\bin\gcc.exe",
                  shutil.which("gcc"), r"C:\msys64\ucrt64\bin\gcc.exe",
                  r"C:\msys64\mingw64\bin\gcc.exe"]
    for c in candidates:
        if c and Path(c).exists():
            return c
    return None


GCC = find_gcc()

# gcc запускает cc1.exe и as.exe, а им нужны DLL из папки самого gcc (libgmp, libmpc и др.).
# Если gcc найден не через PATH (например, в ..\C\MinGW\bin), без этой папки в PATH cc1
# молча завершается с кодом 1. Поэтому добавляем папку gcc в начало PATH этого процесса —
# её наследуют все дочерние процессы: компилятор и запускаемые программы (им нужны те же DLL).
if GCC:
    _gcc_dir = str(Path(GCC).resolve().parent)
    if _gcc_dir.lower() not in [p.lower() for p in os.environ.get("PATH", "").split(os.pathsep)]:
        os.environ["PATH"] = _gcc_dir + os.pathsep + os.environ.get("PATH", "")


def arch_flags():
    """32-bit x86 gcc uses the x87 FPU with 80-bit intermediates by default, which gives
    non-standard double results (0.1 + 0.2 printed as 0.29999...). Use SSE2 like 64-bit compilers."""
    if not GCC:
        return []
    try:
        machine = subprocess.run([GCC, "-dumpmachine"], capture_output=True, text=True, timeout=10).stdout
    except Exception:
        return []
    if machine.startswith(("i386", "i486", "i586", "i686", "mingw32")):
        return ["-msse2", "-mfpmath=sse"]
    return []


ARCH_FLAGS = arch_flags()


def gcc_version():
    if not GCC:
        return None
    try:
        out = subprocess.run([GCC, "--version"], capture_output=True,
                             text=True, timeout=10).stdout
        return out.splitlines()[0] if out else GCC
    except Exception:
        return GCC


def detect_std():
    """Выбирает самый новый стандарт, который понимает этот gcc."""
    if not GCC:
        return "c11"
    for std in ("c23", "c2x", "c17", "c11", "c99"):
        try:
            r = subprocess.run([GCC, f"-std={std}", "-x", "c", "-fsyntax-only", "-"],
                               input="int main(void){return 0;}", capture_output=True,
                               text=True, timeout=10)
            if r.returncode == 0:
                return std
        except Exception:
            pass
    return "c99"


def clip(s):
    if len(s) > MAX_OUTPUT:
        return s[:MAX_OUTPUT] + "\n…[вывод обрезан]"
    return s


SAFE_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")
USES_BOARD = re.compile(r'^[ \t]*#[ \t]*include[ \t]*"board\.h"', re.M)
BOARD_DIR = Path(__file__).resolve().parent / "content" / "board"
FILE_MARK = re.compile(r"^////[ \t]+([\w.-]+\.[chs])[ \t]*\r?$", re.M)


def split_files(code):
    """Делит программу из нескольких файлов на части: [(имя, текст)].

    Файлы в тексте разделены строками «//// stack.c» (так же их понимает C.splitFiles в браузере).
    Программа без таких строк — один файл main.c.
    """
    if not code.startswith("//// "):
        files = [("main.c", code)]
    else:
        parts = FILE_MARK.split(code)
        files = [(parts[i], parts[i + 1].lstrip("\r").removeprefix("\n")) for i in range(1, len(parts), 2)]
    # Учебная плата: её файлы добавляются сами, как и в браузере (C.usesBoard).
    if USES_BOARD.search(code) and all(name != "board.h" for name, _ in files):
        files += [(name, (BOARD_DIR / name).read_text(encoding="utf-8")) for name in ("board.h", "board.c")]
    return files


MAX_OUT_FILES = 20            # сколько файлов программы показывает страница
MAX_OUT_BYTES = 64 * 1024     # больше этого размера файл обрезается


def changed_files(work, before):
    """Читает файлы, которые программа создала или изменила в папке work.

    before — {имя: текст} файлов, положенных туда перед запуском. Возвращает {имя: содержимое в base64},
    не больше MAX_OUT_FILES файлов; вложенные папки не просматриваются.
    """
    out = {}
    for p in sorted(work.iterdir()):
        if not p.is_file() or len(out) >= MAX_OUT_FILES:
            continue
        data = p.read_bytes()
        if p.name in before and data == str(before[p.name]).encode("utf-8"):
            continue
        out[p.name] = base64.b64encode(data[:MAX_OUT_BYTES]).decode("ascii")
    return out


def gnu_asm(text):
    """Переводит текст ассемблера из уроков (синтаксис Intel) в вид, понятный GNU as.

    Комментарии «;» убираются (для GNU as это разделитель команд), числа 1Fh становятся 0x1F.
    Строки в кавычках не меняются. Число строк сохраняется: номера в сообщениях остаются верными.
    """
    def fix(line):
        out = []
        for part in re.split(r'("(?:\\.|[^"\\])*")', line):
            if part.startswith('"'):
                out.append(part)
                continue
            cut = re.search(r"[;#]", part)
            out.append(re.sub(r"\b([0-9][0-9A-Fa-f]*)[hH]\b", r"0x\1", part[:cut.start()] if cut else part))
            if cut:
                break
        return "".join(out)
    return ".intel_syntax noprefix; .text; " + "\n".join(fix(x) for x in text.split("\n")) + "\n"


def compile_and_run(code, stdin, std=None, args=None, files=None, argv0=None, lang=""):
    """Compile with gcc and run. files: {name: text} placed in the program's working
    directory; argv0: what the program sees as argv[0] (default: the executable path).

    lang: "asm" — текст целиком на ассемблере (486, точка входа _main), "mix" — файлы .c и .s вместе."""
    if not GCC:
        return {"ok": False, "stage": "setup",
                "error": "gcc не найден. Установите MinGW/MSYS2 или задайте переменную CC."}
    std = std or DEFAULT_STD
    with tempfile.TemporaryDirectory(prefix="ctut_") as tmp:
        exe = Path(tmp) / ("main.exe" if os.name == "nt" else "main")
        sources = []
        for name, text in ([("main.s", code)] if lang == "asm" else split_files(code)):
            if not SAFE_NAME.match(name):
                return {"ok": False, "stage": "setup", "error": f"bad file name: {name}"}
            if name.endswith(".s"):
                text = gnu_asm(text)
            (Path(tmp) / name).write_text(text, encoding="utf-8")
            if name.endswith((".c", ".s")):
                sources.append(name)         # имя без папки: его видит __FILE__ и сообщения об ошибках
        # -fno-common — как в современных версиях gcc: одна глобальная переменная в двух файлах считается ошибкой.
        cmd = [GCC, f"-std={std}", "-Wall", "-Wextra", "-g", "-fno-common", *ARCH_FLAGS, "-o", str(exe), *sources, "-lm"]
        if os.name == "nt":
            # Standard-conforming printf/scanf in MinGW (2-digit exponents, %zu, %lld).
            cmd.insert(1, "-D__USE_MINGW_ANSI_STDIO=1")
            # The MinGW runtime expands wildcards like * in argv by itself; a shell would
            # not do that for quoted arguments, and our arguments are already split.
            # Also make all I/O binary, as on UNIX: in Windows text mode "\n" becomes "\r\n"
            # on disk, and lseek offsets stop matching the bytes that read() returns.
            noglob = Path(tmp) / "ctut_noglob.c"
            noglob.write_text(
                "#include <fcntl.h>\n#include <io.h>\n#include <stdlib.h>\n"
                "int _CRT_glob = 0;\n"
                "extern int _fmode;\nint _setmode(int, int);\nint *__p__fmode(void);\n"   # hidden by -std=c11
                "__attribute__((constructor)) static void cvm_binary_io(void)\n"
                "{\n    _fmode = _O_BINARY;\n    *__p__fmode() = _O_BINARY;   /* the copy msvcrt uses */\n"
                "    _setmode(0, _O_BINARY); _setmode(1, _O_BINARY); _setmode(2, _O_BINARY);\n}\n",
                encoding="utf-8")
            cmd.insert(cmd.index("-lm"), noglob.name)
        try:
            c = subprocess.run(cmd, capture_output=True, text=True, timeout=COMPILE_TIMEOUT,
                               encoding="utf-8", errors="replace", cwd=tmp)
        except subprocess.TimeoutExpired:
            return {"ok": False, "stage": "compile", "error": "Компиляция заняла слишком долго."}
        diag = c.stderr.replace(str(tmp) + os.sep, "").replace(str(tmp).replace("\\", "/") + "/", "")
        if c.returncode != 0:
            return {"ok": False, "stage": "compile", "compiler": diag}
        work = Path(tmp) / "work"           # the program's current directory
        work.mkdir()
        for name, text in (files or {}).items():
            if not SAFE_NAME.match(name) or name in (".", ".."):
                return {"ok": False, "stage": "setup", "error": f"bad file name: {name}"}
            (work / name).write_bytes(str(text).encode("utf-8"))
        t0 = time.time()
        try:
            env = dict(os.environ, PRINTF_EXPONENT_DIGITS="2")   # MinGW: 1e+20, not 1e+020
            argv = [argv0 or str(exe), *[str(a) for a in (args or [])]]
            r = subprocess.run(argv, executable=str(exe), input=stdin.encode("utf-8"), capture_output=True,
                               timeout=RUN_TIMEOUT, cwd=work, env=env)
        except subprocess.TimeoutExpired:
            return {"ok": False, "stage": "run", "compiler": diag,
                    "error": f"Программа работала дольше {RUN_TIMEOUT} с и была остановлена "
                             "(бесконечный цикл или ожидание ввода?)."}
        return {"ok": True, "stage": "run", "compiler": diag, "files": changed_files(work, files or {}),
                "stdout": clip(r.stdout.decode("utf-8", errors="replace")),
                "stderr": clip(r.stderr.decode("utf-8", errors="replace")),
                "exitCode": r.returncode, "timeMs": int((time.time() - t0) * 1000)}


ASM_LEVELS = ("0", "1", "2", "s")


def compile_to_asm(code, opt="0"):
    """Переводит программу на Си в ассемблер для 486 (синтаксис Intel) через gcc -S. Ничего не запускает.

    opt — уровень оптимизации: "0", "1", "2" или "s". Ключ -g нужен ради директив .loc: по ним страница
    связывает команды со строками Си. Возвращает словарь для ответа JSON: ok, asm, compiler, error.
    """
    if not GCC:
        return {"ok": False, "error": "gcc не найден. Установите MinGW/MSYS2 или задайте переменную CC."}
    if opt not in ASM_LEVELS:
        return {"ok": False, "error": "bad optimization level"}
    with tempfile.TemporaryDirectory(prefix="ctut_") as tmp:
        src = Path(tmp) / "main.c"
        out = Path(tmp) / "main.s"
        src.write_text(code, encoding="utf-8")
        cmd = [GCC, f"-std={DEFAULT_STD}", "-Wall", "-Wextra", "-S", f"-O{opt}", "-m32", "-march=i486", "-masm=intel", "-gdwarf-2", "-g1",
               "-fno-asynchronous-unwind-tables", "-fno-stack-protector", "-fno-pic",
               "-D__USE_MINGW_ANSI_STDIO=0", "-D_MT",    # обычные printf и getchar вместо встраиваемых обёрток MinGW
               "-o", str(out), str(src)]
        try:
            c = subprocess.run(cmd, capture_output=True, text=True, timeout=COMPILE_TIMEOUT,
                               encoding="utf-8", errors="replace")
        except subprocess.TimeoutExpired:
            return {"ok": False, "error": "Компиляция заняла слишком долго."}
        diag = c.stderr.replace(str(src), "main.c")
        if c.returncode != 0 or not out.exists():
            return {"ok": False, "compiler": diag}
        return {"ok": True, "asm": out.read_text(encoding="utf-8", errors="replace"), "compiler": diag}


def assemble_bytes(text, bits):
    """Собирает текст ассемблера через GNU as и возвращает машинный код секции .text (шестнадцатеричной строкой).

    Нужна только проверочной странице: она сверяет с GNU as ассемблер, работающий в браузере.
    bits — 32 или 16. Код не запускается.
    """
    tool = Path(GCC).with_name("as.exe" if os.name == "nt" else "as") if GCC else None
    copy = Path(GCC).with_name("objcopy.exe" if os.name == "nt" else "objcopy") if GCC else None
    if not tool or not tool.exists() or not copy.exists():
        return {"ok": False, "error": "GNU as не найден"}
    with tempfile.TemporaryDirectory(prefix="ctut_") as tmp:
        src, obj, raw = Path(tmp) / "a.s", Path(tmp) / "a.o", Path(tmp) / "a.bin"
        head = ".intel_syntax noprefix\n" + (".arch i8086\n.code16\n" if bits == 16 else ".arch i486\n") + ".text\n"
        src.write_text(head + text + "\n", encoding="utf-8")
        for cmd in ([str(tool), "--32", "-o", str(obj), str(src)], [str(copy), "-O", "binary", "-j", ".text", str(obj), str(raw)]):
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=COMPILE_TIMEOUT, encoding="utf-8", errors="replace")
            if r.returncode != 0:
                return {"ok": False, "error": r.stderr.replace(str(src), "a.s")}
        return {"ok": True, "hex": raw.read_bytes().hex()}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB), **kw)

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):
            sys.stderr.write("%s\n" % (fmt % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/ping":
            return self.send_json({"gcc": gcc_version(), "std": DEFAULT_STD})
        return super().do_GET()

    def from_this_site(self):
        """Пришёл ли запрос со страниц самого учебника.

        Сервер выполняет присланный код, поэтому чужой сайт, открытый в том же браузере, не должен иметь
        возможности отправить ему запрос. Браузер ставит заголовок Origin, и подделать его страница не может.
        Проверка Host защищает от подмены DNS: имя чужого сайта, указывающее на 127.0.0.1, не подойдёт.
        """
        host = self.headers.get("Host", "")
        if host.rsplit(":", 1)[0] not in ("127.0.0.1", "localhost"):
            return False
        origin = self.headers.get("Origin")
        return origin is None or origin == "http://" + host

    def do_POST(self):
        if self.path not in ("/api/run", "/api/asm", "/api/as"):
            return self.send_json({"error": "not found"}, 404)
        if not self.from_this_site():
            return self.send_json({"ok": False, "error": "forbidden"}, 403)
        n = int(self.headers.get("Content-Length", 0))
        if n > MAX_SOURCE:
            return self.send_json({"ok": False, "stage": "setup", "error": "Слишком большой код."}, 413)
        try:
            req = json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            return self.send_json({"error": "bad json"}, 400)
        if self.path == "/api/asm":
            return self.send_json(compile_to_asm(str(req.get("code", "")), str(req.get("opt", "0"))))
        if self.path == "/api/as":
            return self.send_json(assemble_bytes(str(req.get("text", "")), 16 if req.get("bits") == 16 else 32))
        files = req.get("files") or {}
        if not isinstance(files, dict):
            files = {}
        self.send_json(compile_and_run(req.get("code", ""), req.get("stdin", ""), req.get("std"),
                                       req.get("args") or [], files, req.get("argv0") or None,
                                       str(req.get("lang") or "")))


DEFAULT_STD = detect_std()


class TutorialServer(ThreadingHTTPServer):
    """HTTP-сервер учебника: каждый запрос обслуживается в своём потоке.

    Отличается от ThreadingHTTPServer только длиной очереди соединений, которые ОС уже приняла,
    а сервер ещё не забрал через accept(). В socketserver она равна 5. Страница запрашивает
    почти двадцать файлов подряд, и при переполнении очереди Windows отказывает в соединении:
    файл (например, parser.js) не загружается, и код в браузере не запускается.
    """

    request_queue_size = 128


def main():
    """Разбирает параметр --port, запускает сервер на 127.0.0.1 и работает до Ctrl+C."""
    # Консоль Windows может быть в cp1252/cp866 — не падаем на русском тексте.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    srv = TutorialServer(("127.0.0.1", args.port), Handler)
    print(f"Учебник: http://127.0.0.1:{args.port}/")
    print(f"Компилятор: {gcc_version() or 'не найден'} (стандарт {DEFAULT_STD})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
