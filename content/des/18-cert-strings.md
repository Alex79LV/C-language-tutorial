---
id: des-4-3
title: Строки и массивы — место для терминатора
summary: Правила STR31-C, STR32-C, ARR30-C и ARR38-C. Переполнение буфера через strcpy, strcat, sprintf и scanf("%s"), почему исчез gets, strncpy без нуля в конце, snprintf и проверка обрезки по возвращаемому значению, ошибка на единицу, индекс и длина из входа.
sources: SEI CERT C Coding Standard, Rule 06. Arrays (ARR30-C, ARR38-C), Rule 07. Characters and Strings (STR31-C, STR32-C); Seacord «Effective C», 2nd ed. (2025), гл. 7 «Characters and Strings» (Strings, String-Handling Functions)
---

Строка в Си — массив `char`, который кончается нулевым байтом. Ни массив, ни строка не знают своего размера: размер буфера помнит только программист. Отсюда два правила, на которых держится вся работа со строками:

- **STR31-C**: в буфере должно хватать места для всех символов **и** для завершающего нуля;
- **STR32-C**: функции, ожидающие строку, получают только последовательности с нулём на конце.

Нарушение первого — **переполнение буфера**, самая известная уязвимость в истории Си. Нарушение второго — чтение за концом массива в поисках нуля, которого нет.

## Функции без размера

`strcpy`, `strcat`, `sprintf`, `scanf("%s")` пишут столько, сколько пришло, — размер буфера им не передаётся:

```c error="runtime"
#include <stdio.h>
#include <string.h>

int main(void)
{
    struct {
        char name[8];
        int is_admin;
    } user = { "", 0 };

    strcpy(user.name, "Administrator");   /* 14 байтов в 8 */
    printf("name %s, admin %d\n", user.name, user.is_admin);
    return 0;
}
```

Машина останавливает программу на `strcpy`: `buffer overflow: access 1 byte(s) past the end of 'user'` — 14 байтов не поместились даже во всю структуру, а её поле `is_admin` к этому моменту уже перезаписано. Скомпилированная gcc программа молча запишет `ator` и ноль поверх `is_admin` — и поле, которое никто не присваивал, станет ненулевым. В настоящих атаках так перезаписывают адрес возврата функции.

Функцию `gets` (чтение строки без размера) за это **убрали из языка** в C11: её нельзя использовать безопасно ни при каком вводе. `scanf("%s", buf)` — то же самое; безопасно только с шириной: `scanf("%15s", buf)` при `char buf[16]`.

## strncpy — не безопасный strcpy

Название обманчиво. `strncpy(dst, src, n)` копирует не больше `n` символов, но **если `src` не короче `n`, ноль в конец не ставит** — получается массив без терминатора, и следующий `printf("%s")` или `strlen` уйдёт читать дальше (STR32-C). А если `src` короче, она забивает нулями весь остаток буфера — лишняя работа.

```c error="runtime"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char a[4], b[8] = "secret";
    strncpy(a, "abcd", sizeof a);         /* 4 символа, нуля нет */
    printf("a = %s\n", a);                /* читает за концом a */
    (void)b;
    return 0;
}
```

## snprintf: размер и проверка обрезки

Правильный инструмент — `snprintf(dst, size, format, ...)`. Он пишет не больше `size - 1` символов, **всегда** ставит ноль и возвращает, сколько символов **было бы** записано при неограниченном буфере. По этому числу видно, обрезана ли строка:

```c
#include <stdio.h>

/* Собирает "<dir>/<name>" в dst. 0 — готово, -1 — не помещается (dst — пустая строка). */
static int join(char *dst, size_t size, const char *dir, const char *name)
{
    int n = snprintf(dst, size, "%s/%s", dir, name);
    if (n < 0 || (size_t)n >= size) {    /* ошибка кодирования или обрезка */
        if (size > 0)
            dst[0] = '\0';
        return -1;
    }
    return 0;
}

int main(void)
{
    char path[16];
    const char *names[] = { "a.log", "motor.log", "very_long_name.log" };
    for (int i = 0; i < 3; i++) {
        if (join(path, sizeof path, "logs", names[i]) == 0)
            printf("ok   %s (buffer %u)\n", path, (unsigned)sizeof path);
        else
            printf("fail %s does not fit\n", names[i]);
    }
    return 0;
}
```

Обрезка — тоже ошибка, только тихая: путь `logs/very_long_n` откроет **другой** файл. Поэтому проверка `n >= size` обязательна, а результат при обрезке — отказ, а не «сколько влезло».

> [!WARNING]
> В старой msvcrt Windows функция `_snprintf` при обрезке не ставит ноль и возвращает -1. MinGW этого учебника с `-D__USE_MINGW_ANSI_STDIO=1` даёт стандартный `snprintf`; в своём проекте под Windows проверьте, какой `snprintf` вызывается.

## Ошибка на единицу

Самая частая форма нарушения STR31-C — забыть место под ноль:

```c norun
char buf[8];
if (strlen(src) > sizeof buf) reject;     /* ОШИБКА: строка из 8 символов пройдёт, а ей нужно 9 байтов */
if (strlen(src) >= sizeof buf) reject;    /* верно */
strcpy(buf, src);
```

И в цикле: `for (i = 0; i <= n; i++) a[i] = …` пишет `n + 1` элемент.

## Индекс и длина из входа

ARR30-C запрещает формировать указатель или индекс за границей массива. Если индекс пришёл извне, проверяются **обе** границы, и удобнее всего — беззнаковым сравнением одного числа:

```c
#include <stdio.h>

static int table[8] = { 10, 11, 12, 13, 14, 15, 16, 17 };

/* Значение по индексу из входа: 0 — готово, -1 — индекс вне таблицы. */
static int get(long i, int *out)
{
    if (i < 0 || (unsigned long)i >= sizeof table / sizeof table[0])
        return -1;
    *out = table[i];
    return 0;
}

int main(void)
{
    long idx[] = { 0, 7, 8, -1, 1000000 };
    for (int k = 0; k < 5; k++) {
        int v;
        if (get(idx[k], &v) == 0)
            printf("table[%ld] = %d\n", idx[k], v);
        else
            printf("table[%ld]: out of range\n", idx[k]);
    }
    return 0;
}
```

ARR38-C — то же для библиотечных функций: `memcpy(dst, src, n)`, `fread(buf, 1, n, f)`, `memset` получают размер, и он не должен превышать ни буфер назначения, ни источник. Размер, пришедший в пакете, сначала сравнивается с размером буфера.

```quiz
? Сколько байтов нужно буферу для строки "hello"?
= 6

? Почему `gets` убрали из C11?
+ ей нельзя передать размер буфера, и любой длинный ввод переполняет буфер
- она медленная
- она не умеет читать пробелы

? Что вернёт `snprintf(buf, 8, "%s", "abcdefghij")`?
= 10
> Возвращается длина, которая получилась бы без ограничения. В буфер попадёт "abcdefg" и ноль.

? Когда `strncpy(dst, src, n)` оставляет `dst` без завершающего нуля?
+ когда в `src` не меньше `n` символов
- никогда
- когда `src` пустая

? Какая проверка верна перед `strcpy(buf, src)` при `char buf[8]`?
+ `if (strlen(src) >= sizeof buf) reject;`
- `if (strlen(src) > sizeof buf) reject;`
- `if (sizeof src > sizeof buf) reject;`
```

## Упражнения

````task
id: des-ex-4-5
title: Упражнение D4-5. Путь к файлу без обрезки
---
Напишите функцию

```c
int make_path(char *dst, size_t size, const char *dir, const char *name, const char *ext);
```

Она собирает `<dir>/<name>.<ext>` в `dst` и возвращает 0. Если результат не помещается в `size` байтов вместе с нулём — возвращает -1, а `dst` оставляет пустой строкой. Если любая часть пустая — тоже -1.

Программа читает тройки слов `dir name ext` и печатает для буфера в 20 байтов: `ok <путь>` или `too long` / `empty part`. Заготовка собирает путь через `snprintf`, но не проверяет, что он обрезан.

Функции `strcpy`, `strcat`, `sprintf` не используйте.
---starter
#include <stdio.h>
#include <string.h>

static int make_path(char *dst, size_t size, const char *dir, const char *name, const char *ext)
{
    snprintf(dst, size, "%s/%s.%s", dir, name, ext);
    return 0;
}

int main(void)
{
    char dir[64], name[64], ext[64], path[20];

    while (scanf("%63s %63s %63s", dir, name, ext) == 3) {
        if (strcmp(dir, "-") == 0) dir[0] = '\0';
        if (strcmp(name, "-") == 0) name[0] = '\0';
        if (strcmp(ext, "-") == 0) ext[0] = '\0';
        if (make_path(path, sizeof path, dir, name, ext) == 0)
            printf("ok %s\n", path);
        else
            printf("too long\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/* 0 — путь собран, -1 — не помещается, -2 — пустая часть. dst при ошибке — пустая строка. */
static int make_path(char *dst, size_t size, const char *dir, const char *name, const char *ext)
{
    if (size > 0)
        dst[0] = '\0';
    if (dir[0] == '\0' || name[0] == '\0' || ext[0] == '\0')
        return -2;
    int n = snprintf(dst, size, "%s/%s.%s", dir, name, ext);
    if (n < 0 || (size_t)n >= size) {
        if (size > 0)
            dst[0] = '\0';
        return -1;
    }
    return 0;
}

int main(void)
{
    char dir[64], name[64], ext[64], path[20];

    while (scanf("%63s %63s %63s", dir, name, ext) == 3) {
        if (strcmp(dir, "-") == 0) dir[0] = '\0';
        if (strcmp(name, "-") == 0) name[0] = '\0';
        if (strcmp(ext, "-") == 0) ext[0] = '\0';
        int r = make_path(path, sizeof path, dir, name, ext);
        if (r == 0)
            printf("ok %s\n", path);
        else
            printf("%s\n", r == -1 ? "too long" : "empty part");
    }
    return 0;
}
---rules
forbid /\b(strcpy|strcat|sprintf)\s*\(/ Без функций, которым не передаётся размер буфера.
---tests
stdin: logs motor log\nlogs motor_axi log\nlogs motor_axis log\nlogs motor_axis1 log\n- motor log\nlogs - log\nlogs motor -\nverylongdirectoryname a b
stdout:
ok logs/motor.log
ok logs/motor_axi.log
ok logs/motor_axis.log
too long
empty part
empty part
empty part
too long
---hint
Строке в 20 байтов помещается 19 символов. `snprintf` возвращает полную длину: если она `>= size`, путь обрезан — верните -1 и очистите `dst`. Пустые части проверьте до сборки.
````

````task
id: des-ex-4-6
title: Упражнение D4-6. Поле фиксированной длины
---
Запись журнала хранит имя оператора в поле `char name[8]`. Напишите

```c
int copy_field(char *dst, size_t size, const char *src);
```

Она копирует `src` в `dst` так, чтобы в `dst` **всегда** была строка с нулём на конце; если `src` не помещается — копирует первые `size - 1` символов и возвращает 1, иначе возвращает 0.

Программа читает имена (по одному на строке, до 63 символов) и печатает `[<поле>]` и, если имя обрезано, ` truncated`. Заготовка использует `strncpy(dst, src, size)` — при длинном имени ноль в поле не попадает.

`strncpy` и `strcpy` не используйте.
---starter
#include <stdio.h>
#include <string.h>

static int copy_field(char *dst, size_t size, const char *src)
{
    strncpy(dst, src, size - 1);
    return 0;
}

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        char name[8] = "";
        int cut = copy_field(name, sizeof name, line);
        printf("[%s]%s\n", name, cut ? " truncated" : "");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/* Копирует строку с обрезкой: в dst всегда завершающий ноль. 1 — src обрезана, 0 — целиком. */
static int copy_field(char *dst, size_t size, const char *src)
{
    if (size == 0)
        return 1;
    size_t n = strlen(src), cut = 0;
    if (n >= size) {
        n = size - 1;
        cut = 1;
    }
    memcpy(dst, src, n);
    dst[n] = '\0';
    return (int)cut;
}

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        char name[8] = "";
        int cut = copy_field(name, sizeof name, line);
        printf("[%s]%s\n", name, cut ? " truncated" : "");
    }
    return 0;
}
---rules
forbid /\bstrn?cpy\s*\(/ Без strcpy и strncpy: копируйте memcpy с явной длиной.
---tests
stdin: Ivanov\nPetrova\nSidorenko\n\nAdministrator\nabcdefg
stdout:
[Ivanov]
[Petrova]
[Sidoren] truncated
[]
[Adminis] truncated
[abcdefg]
---hint
Сначала длина: `strlen(src)`. Если она не меньше `size`, копировать `size - 1` символов. `memcpy(dst, src, n)` и `dst[n] = '\0'` — ноль ставится всегда, отдельной строкой.
````
