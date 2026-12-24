---
id: des-4-5
title: Ввод, форматы и ошибки библиотеки
summary: Правила FIO30-C, FIO47-C, FIO34-C, FIO37-C, ERR30-C, ERR33-C и ERR34-C. Ввод в строке формата printf, соответствие формата и аргументов, char и EOF, пустая строка от fgets и длинные строки, errno — когда ставить в ноль и когда читать, разбор числа strtol с тремя проверками, проверка каждого вызова библиотеки.
sources: SEI CERT C Coding Standard, Rule 09. Input Output (FIO30-C, FIO34-C, FIO37-C, FIO47-C), Rule 12. Error Handling (ERR30-C, ERR33-C, ERR34-C); Seacord «Effective C», 2nd ed. (2025), гл. 8 «Input/Output» (Reading and Writing Characters and Lines, Reading Formatted Text Streams), гл. 7 (Characters)
---

Ввод — главная граница доверия программы, и функции ввода-вывода — главный источник ошибок на ней. В этом уроке правила, которые чаще всего нарушают в обычном коде: строка формата, `char` вместо `int`, обработка `fgets`, `errno` и разбор чисел.

## FIO30-C. Ввод — не строка формата

```c ub
#include <stdio.h>

int main(void)
{
    char msg[64] = "progress 100% done %x %x %x";   /* пришло от пользователя */
    printf(msg);                                    /* ОШИБКА: ввод как формат */
    printf("\n");
    printf("%s\n", msg);                            /* верно */
    return 0;
}
```

`printf` разбирает первый аргумент как формат: `% d` и `%x` он воспринимает как команды и берёт «аргументы» там, где их нет, — со стека. Так атакующий читает память процесса, а формат `%n` (записывает число напечатанных символов по адресу из «аргумента») позволяет и писать. Даже без злого умысла строка `100% done` печатается неправильно.

Правило простое: **формат — всегда строковый литерал** в коде, данные — аргументы: `printf("%s", msg)`, `fputs(msg, stdout)`. gcc с `-Wformat-security` (входит в `-Wformat=2`) предупреждает о формате не из литерала.

## FIO47-C. Формат соответствует аргументам

`printf("%d", 3000000000u)`, `printf("%ld", 5)`, `printf("%s", 65)` — неопределённое поведение: функция с переменным числом аргументов верит формату. `-Wall` ловит такие ошибки, когда формат — литерал (ещё одна причина для FIO30-C). Типы, ширина которых зависит от платформы, печатают макросами из `<inttypes.h>` (`PRIu32`, `PRId64`) или приводят: `printf("%lu", (unsigned long)size)`.

## FIO34-C. char и EOF

`getchar()` возвращает `int`: код символа 0…255 или `EOF` (-1). Если сохранить результат в `char`, байт `0xFF` (буква `я` в cp1251, `ÿ` в latin-1) станет равен `EOF`, и чтение оборвётся на середине файла:

```c
#include <stdio.h>

int main(void)
{
    int byte = 0xFF;                 /* такой байт пришёл из файла */
    char c = (char)byte;             /* на x86 char знаковый: -1 */
    printf("char == EOF: %d\n", c == EOF);
    printf("int  == EOF: %d\n", byte == EOF);
    return 0;
}
```

Переменная для `getchar`, `fgetc`, `getc` — всегда `int`, сравнение с `EOF` — до приведения к `char`.

## FIO37-C. fgets может вернуть пустую строку

Частая идиома удаления перевода строки:

```c norun
if (fgets(line, sizeof line, stdin) != NULL)
    line[strlen(line) - 1] = '\0';         /* ОШИБКА */
```

ломается дважды. Если строка длиннее буфера, `fgets` вернёт её начало **без** `\n`, и последний настоящий символ будет стёрт. А если первый байт строки — нулевой (бинарный мусор во входе), `strlen` вернёт 0, и запись пойдёт в `line[-1]`. Надёжно: `line[strcspn(line, "\n")] = '\0';` — `strcspn` находит позицию `\n` или конец строки.

Как узнать, что строка не поместилась: в прочитанном нет `\n`, а `feof(stdin)` ещё не наступил. Такую строку надо либо отвергнуть (дочитав остаток до `\n`), либо обработать по частям — но не принимать молча обрезанной.

## ERR34-C. Ошибки разбора чисел

`atoi`, `atol`, `atof` не сообщают об ошибках: `atoi("abc")` равно 0, `atoi("12abc")` — 12, а переполнение — неопределённое поведение. Правило ERR34-C требует функций семейства `strtol`, и у них **три** проверки:

```c
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <limits.h>

/* Разбор целого со всеми проверками; печатает результат или причину отказа. */
static void parse(const char *s)
{
    char *end;
    errno = 0;                               /* ERR30-C: обнулить ДО вызова */
    long v = strtol(s, &end, 10);
    if (end == s)
        printf("%-14s no digits\n", s);
    else if (errno == ERANGE)
        printf("%-14s out of range (got %ld)\n", s, v);
    else if (*end != '\0')
        printf("%-14s trailing junk \"%s\"\n", s, end);
    else
        printf("%-14s ok %ld\n", s, v);
}

int main(void)
{
    const char *inputs[] = { "42", "-17", "", "abc", "12abc", "99999999999", " 7", "7 " };
    for (int i = 0; i < 8; i++)
        parse(inputs[i]);
    return 0;
}
```

`strtol` пропускает пробелы в начале, но не в конце — `"7 "` считается мусором после числа; решите, допустим ли он, и скажите об этом явно.

## ERR30-C и ERR33-C. errno и проверка каждого вызова

`errno` — глобальная переменная, которую библиотека **устанавливает** при ошибке, но **никогда не сбрасывает** при успехе. Поэтому:

- перед вызовом, об ошибке которого вы узнаёте только через `errno` (`strtol`, `strtod`, многие функции `<math.h>`), — `errno = 0`;
- читать `errno` — только сразу после вызова и только если функция сообщила об ошибке (или для тех самых функций выше): любой следующий вызов, даже `printf`, может его изменить.

ERR33-C требует проверять результат **каждой** функции, которая может не выполниться: `fopen` и `malloc` (`NULL`), `fclose` (`EOF` — например, при записи на переполненный диск буфер сбрасывается именно здесь), `fprintf` (отрицательное число), `scanf` (количество прочитанного), `fgets` (`NULL`). Пропущенная проверка превращает отказ диска или конец ввода в «молча продолжили с мусором».

> [!EMBEDDED]
> На устройстве с журналом во флэш `fclose` или `f_close` файловой системы (FatFs) — то место, где запись действительно уходит на носитель; результат, который никто не проверил, — это журнал, которого нет как раз тогда, когда он нужен для разбора аварии.

```quiz
? Как правильно напечатать строку `msg`, пришедшую от пользователя?
+ `printf("%s", msg)` или `fputs(msg, stdout)`
- `printf(msg)`
- `printf(msg, "")`

? Какого типа должна быть переменная для результата `getchar()`?
= int

? Почему `line[strlen(line) - 1] = '\0'` после `fgets` опасно?
+ при пустой строке индекс -1, а при длинной строке стирается настоящий символ
- strlen не работает после fgets
- fgets не ставит завершающий ноль

? Когда нужно писать `errno = 0`?
+ перед вызовом, об ошибке которого узнают только по errno, например strtol
- после каждой ошибки
- в начале main один раз

? Что вернёт `atoi("12abc")`?
= 12
```

## Упражнения

````task
id: des-ex-4-9
title: Упражнение D4-9. Журнал событий
---
Программа получает события строками `<уровень> <сообщение>`: уровень — одно слово, сообщение — остаток строки (может содержать пробелы и знак `%`). Печатайте каждое событие как `[<УРОВЕНЬ>] <сообщение>` — уровень заглавными буквами.

Заготовка печатает сообщение через `printf(msg)` и удаляет перевод строки через `strlen(line) - 1`. Исправьте обе ошибки (FIO30-C, FIO37-C). Строки без сообщения (только уровень) — `[<УРОВЕНЬ>]` без пробела в конце; пустые строки пропускайте. Строки длиннее 79 символов (без перевода строки) не печатайте вовсе: вместо них — `skipped: line too long`, остаток такой строки дочитайте и отбросьте.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[81];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strlen(line) - 1] = '\0';
        char level[16];
        int used = 0;
        if (sscanf(line, "%15s%n", level, &used) != 1)
            continue;
        for (char *p = level; *p; p++)
            if (*p >= 'a' && *p <= 'z')
                *p = (char)(*p - 'a' + 'A');
        const char *msg = line + used;
        while (*msg == ' ')
            msg++;
        printf("[%s] ", level);
        printf(msg);
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[81];

    while (fgets(line, sizeof line, stdin) != NULL) {
        size_t nl = strcspn(line, "\n");
        if (line[nl] != '\n' && !feof(stdin)) {       /* строка не поместилась */
            int ch;
            while ((ch = getchar()) != '\n' && ch != EOF)
                ;
            printf("skipped: line too long\n");
            continue;
        }
        line[nl] = '\0';                              /* FIO37-C: без strlen - 1 */
        char level[16];
        int used = 0;
        if (sscanf(line, "%15s%n", level, &used) != 1)
            continue;
        for (char *p = level; *p; p++)
            if (*p >= 'a' && *p <= 'z')
                *p = (char)(*p - 'a' + 'A');
        const char *msg = line + used;
        while (*msg == ' ')
            msg++;
        if (*msg == '\0')
            printf("[%s]\n", level);
        else
            printf("[%s] %s\n", level, msg);          /* FIO30-C: формат — литерал */
    }
    return 0;
}
---rules
forbid /printf\s*\(\s*msg\s*\)/ Сообщение пользователя — аргумент, не формат.
---tests
stdin: info motor started\nwarn load 95%% of limit\n\nerror\nINFO done 100% ok\ninfo xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\ndebug last line
stdout:
[INFO] motor started
[WARN] load 95%% of limit
[ERROR]
[INFO] done 100% ok
skipped: line too long
[DEBUG] last line
---hint
Удаление перевода строки: `nl = strcspn(line, "\n")`. Если `line[nl]` не `\n` и ввод не кончился — строка длиннее буфера: дочитайте её `getchar()` до `\n`. Печать — `printf("[%s] %s\n", level, msg)`.
````

````task
id: des-ex-4-10
title: Упражнение D4-10. Число по правилам ERR34-C
---
Напишите

```c
int read_long(const char *s, long lo, long hi, long *out);
```

Она разбирает **всю** строку `s` как десятичное целое в диапазоне `lo…hi` и возвращает код: 0 — успех (число в `*out`), 1 — нет цифр, 2 — мусор после числа (пробелы в конце тоже мусор; пробелы в начале `strtol` пропускает сама, и это допустимо), 3 — вне диапазона, в том числе не помещается в `long`.

Программа читает строки и для диапазона -1000…1000 печатает `ok <число>`, `error: not a number`, `error: trailing junk` или `error: out of range`. Заготовка зовёт `strtol(s, NULL, 10)` и считает любой результат успехом.

`atoi` и `atol` не используйте.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int read_long(const char *s, long lo, long hi, long *out)
{
    (void)lo;
    (void)hi;
    *out = strtol(s, NULL, 10);
    return 0;
}

int main(void)
{
    static const char *msg[] = { "", "error: not a number", "error: trailing junk", "error: out of range" };
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        long v;
        int r = read_long(line, -1000, 1000, &v);
        if (r == 0)
            printf("ok %ld\n", v);
        else
            printf("%s\n", msg[r]);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

/* Разбор всей строки как long в [lo, hi]: 0 — ок, 1 — нет цифр, 2 — мусор, 3 — вне диапазона. */
static int read_long(const char *s, long lo, long hi, long *out)
{
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (end == s)
        return 1;
    if (errno == ERANGE)
        return 3;
    if (*end != '\0')
        return 2;
    if (v < lo || v > hi)
        return 3;
    *out = v;
    return 0;
}

int main(void)
{
    static const char *msg[] = { "", "error: not a number", "error: trailing junk", "error: out of range" };
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        long v;
        int r = read_long(line, -1000, 1000, &v);
        if (r == 0)
            printf("ok %ld\n", v);
        else
            printf("%s\n", msg[r]);
    }
    return 0;
}
---rules
forbid /\bato(i|l|ll)\s*\(/ atoi и atol не сообщают об ошибках.
---tests
stdin: 42\n-1000\n1000\n1001\n\nabc\n12abc\n99999999999\n-99999999999\n 7\n7 \n+5\n-\n0x10
stdout:
ok 42
ok -1000
ok 1000
error: out of range
error: not a number
error: not a number
error: trailing junk
error: out of range
error: out of range
ok 7
error: trailing junk
ok 5
error: not a number
error: trailing junk
---hint
`errno = 0` перед `strtol`, затем по порядку: `end == s` — нет цифр; `errno == ERANGE` — не помещается в `long`; `*end != '\0'` — мусор; потом диапазон `lo…hi`.
````
