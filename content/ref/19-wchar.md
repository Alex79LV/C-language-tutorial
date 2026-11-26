---
id: wchar
title: <wchar.h>
group: Strings and characters
summary: Широкие символы `wchar_t` и строки `L"…"`: аналоги функций `<string.h>` и `<stdio.h>` с буквой `w`.
---

Широкий символ `wchar_t` хранит один символ Юникода целиком (в Windows — 16 бит, UTF-16; в Linux — 32 бита). Литералы пишутся с буквой `L`: `L'я'`, `L"текст"`. Функции заголовка повторяют функции `<string.h>` с заменой `str` на `wcs` и `mem` на `wmem`, а функции ввода-вывода — с буквой `w`: `wprintf`, `fgetws`.

На практике в Linux и в вебе текст хранят в UTF-8 в обычных `char`-строках, а `wchar_t` нужен в основном для функций Windows API с окончанием `W`.

Тип `wint_t` вмещает любой `wchar_t` и ещё значение `WEOF` — как `int` для `getchar` и `EOF`. Классы широких символов — в [`<wctype.h>`](#/ref/wctype).

## wcslen, wcscpy, wcscat, wcscmp, wcschr, wcsstr — строки широких символов {#wcs}

```c norun
size_t wcslen(const wchar_t *s);
wchar_t *wcscpy(wchar_t *dest, const wchar_t *src);
wchar_t *wcsncpy(wchar_t *dest, const wchar_t *src, size_t n);
wchar_t *wcscat(wchar_t *dest, const wchar_t *src);
int wcscmp(const wchar_t *a, const wchar_t *b);
wchar_t *wcschr(const wchar_t *s, wchar_t c);
wchar_t *wcsrchr(const wchar_t *s, wchar_t c);
wchar_t *wcsstr(const wchar_t *s, const wchar_t *sub);
long wcstol(const wchar_t *s, wchar_t **end, int base);
double wcstod(const wchar_t *s, wchar_t **end);
```

Работают так же, как их обычные двойники, но считают **символы**, а не байты: `wcslen(L"привет")` — 6, тогда как `strlen("привет")` в UTF-8 — 12.

```c
#include <stdio.h>
#include <wchar.h>

int main(void) {
    const wchar_t *w = L"wide string";
    wchar_t copy[32];
    wcscpy(copy, w);
    wcscat(copy, L"!");
    printf("length %u\n", (unsigned)wcslen(copy));
    printf("compare: %d\n", wcscmp(copy, w) > 0);
    const wchar_t *s = wcsstr(copy, L"str");
    printf("\"str\" at %d\n", s ? (int)(s - copy) : -1);
    printf("wcstol: %ld\n", wcstol(L"  -42", NULL, 10));
    return 0;
}
```

## wmemcpy, wmemmove, wmemset, wmemcmp — блоки широких символов {#wmem}

```c norun
wchar_t *wmemcpy(wchar_t *dest, const wchar_t *src, size_t n);
wchar_t *wmemmove(wchar_t *dest, const wchar_t *src, size_t n);
wchar_t *wmemset(wchar_t *s, wchar_t c, size_t n);
int wmemcmp(const wchar_t *a, const wchar_t *b, size_t n);
```

Аналоги `memcpy`, `memmove`, `memset` и `memcmp`, но `n` — число **символов**, а не байтов.

```c
#include <stdio.h>
#include <wchar.h>

int main(void) {
    wchar_t line[8];
    wmemset(line, L'=', 7);
    line[7] = L'\0';
    printf("%u chars set\n", (unsigned)wcslen(line));
    printf("first is '=': %d\n", line[0] == L'=');
    return 0;
}
```

## wprintf, putwchar, fgetws, fputws — ввод и вывод широких символов {#wio}

```c norun
int wprintf(const wchar_t *format, ...);
wint_t putwchar(wchar_t c);
wchar_t *fgetws(wchar_t *s, int n, FILE *stream);
int fputws(const wchar_t *s, FILE *stream);
```

Широкий вывод требует согласованной настройки консоли и локали; в Windows для этого вызывают `_setmode(_fileno(stdout), _O_U16TEXT)`. У потока есть **ориентация**: после первого широкого вывода в него нельзя писать обычным `printf`, и наоборот, поэтому в одной программе их не смешивают. Обычную строку в широкую и обратно переводят `mbstowcs` и `wcstombs` из [`<stdlib.h>`](#/ref/stdlib/mblen).

```c norun
#include <locale.h>
#include <wchar.h>

int main(void) {
    setlocale(LC_ALL, "");
    wprintf(L"%ls: %d\n", L"total", 42);
    return 0;
}
```
