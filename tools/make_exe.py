"""Собирает учебник одним файлом C-Reference.exe: справочник библиотеки, а вместе с ним уроки, карты и эмулятор.

Справочник — часть сайта (статьи ссылаются на уроки, примеры выполняет машина на JavaScript), поэтому в exe
зашивается вся папка web, кроме tests. При запуске exe выкладывает файлы во %TEMP%\\C-Reference и открывает
справочник в браузере по умолчанию. Сеть, сервер и gcc не нужны: программы выполняет машина в браузере.

Запуск:  python tools/make_exe.py [ВЫХОД.exe]      (по умолчанию dist/C-Reference.exe; *.exe в git не хранятся)
Перед этим: python build.py — в exe попадает готовый web/content.js.
ЧИТАЕТ web/; ПИШЕТ exe и временную копию папки (удаляется). Ошибки сборки — выход с причиной от html_exe.py.
"""
import pathlib
import shutil
import sys
import tempfile

import html_exe

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Отдельная стартовая страница: exe открывает файл, а часть адреса после # передать через Process.Start нельзя.
START = ('<!doctype html><meta charset="utf-8"><title>C Library Reference</title>'
         '<script>location.replace("index.html#/ref")</script>'
         '<a href="index.html#/ref">C Library Reference</a>\n')


def main():
    """Готовит временную копию web без тестов, добавляет стартовую страницу и вызывает общий сборщик."""
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "dist" / "C-Reference.exe").resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        site = pathlib.Path(tmp) / "site"
        # copytree сохраняет даты файлов: по самой новой html_exe пишет в свойства exe, от какого числа учебник.
        # Стартовую страницу поэтому датируем по content.js, а не моментом сборки.
        shutil.copytree(ROOT / "web", site, ignore=shutil.ignore_patterns("tests"))
        start = site / "reference.html"
        start.write_text(START, encoding="utf-8")
        shutil.copystat(ROOT / "web" / "content.js", start)
        html_exe.build(str(site), str(out), "reference.html", "C-Reference", "C Library Reference and Tutorial",
                       set(), None)


if __name__ == "__main__":
    main()
