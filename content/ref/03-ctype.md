---
id: ctype
title: <ctype.h>
group: Strings and characters
summary: Классы символов (буква, цифра, пробел…) и смена регистра: `isalpha`, `isdigit`, `toupper`.
---

Все функции принимают `int`, значение которого должно быть **либо `EOF`, либо кодом символа как `unsigned char`** (от 0 до 255). Если `char` в компиляторе знаковый (так в gcc на x86), русская буква в кодировке Windows-1251 или байт UTF-8 даёт отрицательное число, и вызов `isalpha(c)` с ним — неопределённое поведение. Поэтому символ из строки приводят: `isalpha((unsigned char)s[i])`. Значение от `getchar` приводить не нужно — оно уже в правильном диапазоне.

Ответ функций классификации — «не ноль» (да) или `0` (нет), а не обязательно `1`: сравнивайте с нулём, а не с единицей. Что считается буквой, зависит от локали (категория `LC_CTYPE`); в локали `"C"` — только латиница.

## isalpha, isdigit, isalnum, isspace, isupper, islower, ispunct, isxdigit, iscntrl, isprint, isgraph, isblank — классы символов {#classes}

```c norun
int isalpha(int c);    /* letter: A-Z a-z */
int isdigit(int c);    /* decimal digit: 0-9 */
int isalnum(int c);    /* letter or digit */
int isxdigit(int c);   /* hex digit: 0-9 A-F a-f */
int isupper(int c);    /* upper-case letter */
int islower(int c);    /* lower-case letter */
int isspace(int c);    /* ' ' \t \n \v \f \r */
int isblank(int c);    /* ' ' \t (C99) */
int ispunct(int c);    /* printable, not a letter, digit or space: ! , . ? ... */
int iscntrl(int c);    /* control characters: 0-31 and 127 */
int isprint(int c);    /* printable, including space */
int isgraph(int c);    /* printable, except space */
```

Каждая **возвращает** не ноль, если символ относится к классу.

```c
#include <ctype.h>
#include <stdio.h>

int main(void) {
    const char *s = "Hi, C99!";
    printf("char alpha digit space punct upper\n");
    for (const char *p = s; *p; p++) {
        unsigned char c = (unsigned char)*p;          /* never pass a negative char */
        printf("'%c' %5d %5d %5d %5d %5d\n", c,
               !!isalpha(c), !!isdigit(c), !!isspace(c), !!ispunct(c), !!isupper(c));
    }
    printf("tab: space %d, blank %d, cntrl %d, print %d\n",
           !!isspace('\t'), !!isblank('\t'), !!iscntrl('\t'), !!isprint('\t'));
    return 0;
}
```

## toupper, tolower — смена регистра

```c norun
int toupper(int c);
int tolower(int c);
```

`toupper` **возвращает** заглавную букву для строчной, `tolower` — наоборот. Любой другой символ возвращается без изменений, поэтому проверять заранее `islower` не нужно. Работают с одним символом; строку переводят в цикле.

```c
#include <ctype.h>
#include <stdio.h>

/* Converts a string to upper case in place. */
static void upcase(char *s) {
    for (; *s; s++)
        *s = (char)toupper((unsigned char)*s);
}

int main(void) {
    char text[] = "Hello, world 42";
    upcase(text);
    printf("%s\n", text);
    printf("%c %c %c\n", tolower('Q'), tolower('q'), toupper('7'));
    return 0;
}
```

## Без учёта регистра — сравнение строк {#nocase}

В стандарте нет функции сравнения строк без учёта регистра. В POSIX это `strcasecmp`, в Windows — `_stricmp`; переносимо её пишут сами через `tolower`.

```c
#include <ctype.h>
#include <stdio.h>

/* Like strcmp, but 'A' and 'a' are equal. */
static int compare_nocase(const char *a, const char *b) {
    for (;; a++, b++) {
        int x = tolower((unsigned char)*a), y = tolower((unsigned char)*b);
        if (x != y || x == 0) return (x > y) - (x < y);
    }
}

int main(void) {
    printf("%d %d %d\n", compare_nocase("Hello", "hELLO"), compare_nocase("abc", "ABD"), compare_nocase("b", "A"));
    return 0;
}
```
