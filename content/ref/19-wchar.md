---
id: wchar
title: <wchar.h>
group: Strings and characters
summary: Широкие символы `wchar_t` и строки `L"…"`: аналоги функций `<string.h>` и `<stdio.h>` с буквой `w`.
---

Широкий символ `wchar_t` в Linux занимает 32 бита и хранит любой символ Юникода целиком. В Windows в нём 16 бит (UTF-16): русские буквы помещаются в один `wchar_t`, а эмодзи и редкие знаки занимают два. Литералы пишутся с буквой `L`: `L'я'`, `L"текст"`. Функции заголовка повторяют функции `<string.h>` с заменой `str` на `wcs` и `mem` на `wmem`, а функции ввода-вывода — с буквой `w`: `wprintf`, `fgetws`.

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
wchar_t *wcstok(wchar_t *s, const wchar_t *delim, wchar_t **save);
```

Так же получены остальные имена: `wcsncat`, `wcsncmp`, `wcscoll`, `wcsxfrm`, `wcsspn`, `wcscspn`, `wcspbrk`, `wcstoul`, `wcstoll`, `wcstof`. Отличается `wcstok`: у неё есть третий аргумент, где хранится позиция, поэтому разбирать можно несколько строк сразу. Библиотека Windows долго объявляла её с двумя аргументами. В браузерной машине учебника нет `wcstoll`, `wcstof`, `wcstok`, `wcsxfrm`, `wcsspn`, `wcscspn` и `wcspbrk`.

Работают так же, как их обычные двойники, но считают единицы `wchar_t`, а не байты: `wcslen(L"привет")` — 6, тогда как `strlen("привет")` в UTF-8 — 12.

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
wchar_t *wmemchr(const wchar_t *s, wchar_t c, size_t n);    /* not in the browser VM */
```

Аналоги `memcpy`, `memmove`, `memset`, `memcmp` и `memchr`, но `n` — число **символов**, а не байтов.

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
wint_t getwchar(void);   wint_t fgetwc(FILE *stream);   wint_t getwc(FILE *stream);
wint_t fputwc(wchar_t c, FILE *stream);   wint_t putwc(wchar_t c, FILE *stream);
wint_t ungetwc(wint_t c, FILE *stream);
int fwprintf(FILE *stream, const wchar_t *format, ...);
int wscanf(const wchar_t *format, ...);   int fwscanf(FILE *stream, const wchar_t *format, ...);
int fwide(FILE *stream, int mode);        /* >0 wide, <0 byte, 0: ask only */
```

Широкий вывод требует согласованной настройки консоли и локали; в Windows для этого вызывают `_setmode(_fileno(stdout), _O_U16TEXT)`. У потока есть **ориентация**: после первого широкого вывода в него нельзя писать обычным `printf`, и наоборот, поэтому в одной программе их не смешивают. `fwide(f, 0)` сообщает ориентацию, `fwide(f, 1)` пробует сделать поток широким. Функции этой статьи, кроме `wprintf` и `putwchar`, в браузерной машине не поддерживаются. Обычную строку в широкую и обратно переводят `mbstowcs` и `wcstombs` из [`<stdlib.h>`](#/ref/stdlib/mblen).

```c norun
#include <locale.h>
#include <wchar.h>

int main(void) {
    setlocale(LC_ALL, "");
    wprintf(L"%ls: %d\n", L"total", 42);
    return 0;
}
```

## swprintf, swscanf, wcsftime — форматирование в широкую строку {#swprintf}

```c norun
int swprintf(wchar_t *s, size_t n, const wchar_t *format, ...);
int swscanf(const wchar_t *s, const wchar_t *format, ...);
int vswprintf(wchar_t *s, size_t n, const wchar_t *format, va_list ap);
size_t wcsftime(wchar_t *s, size_t max, const wchar_t *format, const struct tm *tm);
```

Аналоги `snprintf`, `sscanf` и `strftime`. Важное отличие от `snprintf`: если результат не поместился в `n` символов, `swprintf` **возвращает отрицательное число**, а не нужную длину. Широкую строку печатает `%ls`, обычную — `%s`. Старые библиотеки Windows объявляли `swprintf` без размера буфера и понимали `%s` в широком формате как `wchar_t *`; пишите `%ls`. В браузерной машине этих функций нет.

```c norun
wchar_t title[32];
int n = swprintf(title, 32, L"axis %d: %ls", 2, L"ready");
if (n < 0) { /* did not fit */ }
```

## mbrtowc, wcrtomb, mbsrtowcs, wcsrtombs, btowc, wctob — перевод с сохранением состояния {#mbrtowc}

```c norun
size_t mbrtowc(wchar_t *pwc, const char *s, size_t n, mbstate_t *ps);
size_t wcrtomb(char *s, wchar_t wc, mbstate_t *ps);
size_t mbrlen(const char *s, size_t n, mbstate_t *ps);
size_t mbsrtowcs(wchar_t *dest, const char **src, size_t n, mbstate_t *ps);
size_t wcsrtombs(char *dest, const wchar_t **src, size_t n, mbstate_t *ps);
int mbsinit(const mbstate_t *ps);
wint_t btowc(int c);   int wctob(wint_t c);     /* one-byte characters only */
```

То же, что [`mbtowc` и `mbstowcs`](#/ref/stdlib/mblen), но состояние разбора хранится в вашей переменной `mbstate_t`, а не внутри библиотеки. Поэтому можно разбирать несколько текстов сразу и продолжать символ, разрезанный границей буфера. Начальное состояние — все нули: `mbstate_t st = {0};`.

`mbrtowc` **возвращает** длину символа в байтах, `0` для `'\0'`, `(size_t)-2`, если символ ещё не закончен (нужны следующие байты), и `(size_t)-1` при неверной последовательности (`errno == EILSEQ`). Кодировку задаёт `LC_CTYPE`: чтобы читать UTF-8, сначала вызывают `setlocale(LC_CTYPE, "")`. В браузерной машине этих функций нет.

```c norun
#include <locale.h>
#include <stdio.h>
#include <string.h>
#include <wchar.h>

int main(void) {
    setlocale(LC_CTYPE, "");
    const char *p = "abc";
    size_t left = strlen(p), len;
    mbstate_t st = {0};
    wchar_t wc;
    int chars = 0;
    while (left > 0 && (len = mbrtowc(&wc, p, left, &st)) != 0) {
        if (len == (size_t)-1 || len == (size_t)-2) return 1;    /* bad or cut character */
        p += len;
        left -= len;
        chars++;
    }
    printf("%d characters\n", chars);
    return 0;
}
```
