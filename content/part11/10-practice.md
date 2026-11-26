---
id: modern-practice
title: Практикум: современный Си
summary: Разбор модуля с настройками по именам и проверками, контрольный список современного кода. Четыре задачи — UTF-8, безопасная арифметика с деньгами, таблица обработчиков и обобщённый кольцевой буфер.
sources: Gustedt «Modern C», гл. 14.4, 17–18; Сикорд «Эффективный C», гл. 3, 7; Preschern «Fluent C»; Прата, гл. 14 и 16
---

## Разбор: модуль таймеров

Модуль собирает приёмы этой части: настройки по именам, значения по умолчанию, перечисление с таблицей, `_Static_assert`, `const` и `bool`.

```c
//// main.c
#include <stdio.h>
#include "timer.h"

static void blink(void)
{
    printf("blink ");
}

static void report(void)
{
    printf("report ");
}

int main(void)
{
    timer_id_t a, b;

    if (!timer_start(&a, &(timer_options_t){ .period = 2, .callback = blink }) ||
        !timer_start(&b, &(timer_options_t){ .period = 3, .callback = report, .mode = TIMER_ONCE })) {
        return 1;
    }
    printf("bad options: %d\n", timer_start(&b, &(timer_options_t){ .period = 5 }));
    for (int tick = 1; tick <= 6; tick++) {
        printf("%d: ", tick);
        timer_tick();
        printf("\n");
    }
    return 0;
}
//// timer.h
#ifndef TIMER_H
#define TIMER_H

#include <stdbool.h>

typedef enum { TIMER_REPEAT, TIMER_ONCE } timer_mode_t;     /* 0 is the default */

typedef struct {
    unsigned period;                /* ticks, at least 1 */
    void (*callback)(void);         /* required */
    timer_mode_t mode;
} timer_options_t;

typedef int timer_id_t;

bool timer_start(timer_id_t *id, const timer_options_t *options);
void timer_tick(void);

#endif
//// timer.c
#include "timer.h"
#include <stddef.h>

#define MAX_TIMERS 4

typedef struct {
    timer_options_t options;
    unsigned left;                  /* 0 = the slot is free */
} slot_t;

_Static_assert(MAX_TIMERS > 0, "there must be at least one timer");

static slot_t slots[MAX_TIMERS];

bool timer_start(timer_id_t *id, const timer_options_t *options)
{
    if (options->period == 0 || options->callback == NULL) {
        return false;
    }
    for (timer_id_t i = 0; i < MAX_TIMERS; i++) {
        if (slots[i].left == 0) {
            slots[i] = (slot_t){ .options = *options, .left = options->period };
            *id = i;
            return true;
        }
    }
    return false;
}

void timer_tick(void)
{
    for (size_t i = 0; i < MAX_TIMERS; i++) {
        slot_t *s = &slots[i];

        if (s->left == 0) {
            continue;
        }
        s->left--;
        if (s->left == 0) {
            if (s->options.mode == TIMER_REPEAT) {
                s->left = s->options.period;
            }
            s->options.callback();
        }
    }
}
```

## Контрольный список

- Переменные объявлены там, где нужны, и сразу инициализированы?
- Для «да/нет» — `bool`, для размеров — `size_t`, для протоколов — `uint32_t` и другие точные типы?
- Параметры-указатели, через которые не пишут, — `const`?
- Структуры и таблицы инициализированы по именам и номерам?
- Предположения о размерах проверены `_Static_assert`?
- Переполнение проверяется **до** вычисления?
- Вместо макросов с параметрами — `static inline`, где можно?
- Программа собирается с `-Wall -Wextra` без предупреждений?

```quiz
? Почему `TIMER_REPEAT` стоит в перечислении первым?
+ его значение 0, и это режим по умолчанию
- первый элемент быстрее
- так требует стандарт

? Что делает `slots[i] = (slot_t){ … }`?
+ присваивает все поля сразу, остальные обнуляет
- создаёт новый слот в куче
- приводит тип

? Каким типом хранить размер массива?
= size_t

? Где проверять, что структура протокола занимает 8 байтов?
+ `_Static_assert` при компиляции
- `assert` при запуске
- в комментарии
```

## Задачи

````task
id: utf8-info
title: Символы UTF-8
---
В UTF-8 символ занимает 1–4 байта: `0xxxxxxx`; `110xxxxx 10xxxxxx`; `1110xxxx` и два байта `10xxxxxx`; `11110xxx` и три байта `10xxxxxx`. Биты `x` составляют номер символа.

Для каждой строки ввода напечатайте число байтов, число символов и номера символов в виде `U+0041` (не меньше четырёх цифр). Неверный байт — ошибка: напечатайте `bad byte N` (номер с нуля того байта, где нарушено правило; если строка кончилась раньше — её длину). Проверять «лишние» длинные записи не нужно.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define MAX_CHARS 200

/* The length of the sequence by its first byte or 0. */
static size_t sequence_length(unsigned char c)
{
    if (c < 0x80) {
        return 1;
    }
    if ((c & 0xE0u) == 0xC0u) {
        return 2;
    }
    if ((c & 0xF0u) == 0xE0u) {
        return 3;
    }
    return ((c & 0xF8u) == 0xF0u) ? 4 : 0;
}

/* Decodes the string. On an error returns false and stores the position of the bad byte. */
static bool decode(const unsigned char *s, size_t n, uint32_t *out, size_t *count, size_t *bad)
{
    static const unsigned char first_mask[] = { [1] = 0x7F, [2] = 0x1F, [3] = 0x0F, [4] = 0x07 };

    *count = 0;
    for (size_t i = 0; i < n; ) {
        size_t len = sequence_length(s[i]);
        uint32_t x;

        if (len == 0) {
            *bad = i;
            return false;
        }
        x = s[i] & first_mask[len];
        for (size_t k = 1; k < len; k++) {
            if (i + k >= n || (s[i + k] & 0xC0u) != 0x80u) {
                *bad = i + k;
                return false;
            }
            x = (x << 6) | (s[i + k] & 0x3Fu);
        }
        out[*count] = x;
        (*count)++;
        i += len;
    }
    return true;
}

int main(void)
{
    char line[200];
    uint32_t chars[MAX_CHARS];

    while (fgets(line, sizeof line, stdin) != NULL) {
        size_t n, count, bad = 0;

        line[strcspn(line, "\n")] = '\0';
        n = strlen(line);
        if (!decode((const unsigned char *)line, n, chars, &count, &bad)) {
            printf("bad byte %d\n", (int)bad);
            continue;
        }
        printf("%d %d", (int)n, (int)count);
        for (size_t i = 0; i < count; i++) {
            printf(" U+%04lX", (unsigned long)chars[i]);
        }
        printf("\n");
    }
    return 0;
}
---rules
require /<</ Номер символа собирается сдвигами.
---tests
stdin: Aя\nС€\nok
stdout:
3 2 U+0041 U+044F
5 2 U+0421 U+20AC
2 2 U+006F U+006B
===
stdin: 😀!\nпривет
stdout:
5 2 U+1F600 U+0021
12 6 U+043F U+0440 U+0438 U+0432 U+0435 U+0442
---hint
Длину последовательности определяют старшие биты первого байта. Каждый следующий байт добавляет 6 битов: `x = (x << 6) | (byte & 0x3F)`.
````

````task
id: safe-money
title: Счёт без переполнения
---
Программа ведёт счёт в центах (тип `int32_t`). Команды: `in сумма`, `out сумма`, `percent p` (прибавить `p` процентов с отбрасыванием дробной части, `p` от 0 до 100), `show`. Суммы — целые положительные центы. Операция, после которой остаток не помещается в `int32_t` или становится отрицательным, не выполняется: `rejected`. Неверная сумма или процент — `bad value`.

Промежуточное умножение в `percent` тоже не должно переполняться: используйте `int64_t` или разделите вычисление.
---starter
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <string.h>

int main(void)
{
    int32_t balance = 0;
    char cmd[10];

    while (scanf("%9s", cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdbool.h>
#include <string.h>

/* Changes the balance if the result fits and is not negative. */
static bool change(int32_t *balance, int64_t delta)
{
    int64_t result = (int64_t)*balance + delta;

    if (result < 0 || result > INT32_MAX) {
        return false;
    }
    *balance = (int32_t)result;
    return true;
}

int main(void)
{
    int32_t balance = 0;
    char cmd[10];

    while (scanf("%9s", cmd) == 1) {
        int32_t x;
        bool ok = true;

        if (strcmp(cmd, "show") == 0) {
            printf("%" PRId32 "\n", balance);
            continue;
        }
        if (scanf("%" SCNd32, &x) != 1) {
            break;
        }
        if (strcmp(cmd, "percent") == 0) {
            if (x < 0 || x > 100) {
                printf("bad value\n");
                continue;
            }
            ok = change(&balance, (int64_t)balance * x / 100);
        } else if (x <= 0) {
            printf("bad value\n");
            continue;
        } else if (strcmp(cmd, "in") == 0) {
            ok = change(&balance, x);
        } else if (strcmp(cmd, "out") == 0) {
            ok = change(&balance, -(int64_t)x);
        }
        if (!ok) {
            printf("rejected\n");
        }
    }
    return 0;
}
---rules
require /\bPRId32\b/ Остаток печатается через `PRId32`.
forbid /\bdouble\b|\bfloat\b/ Вещественных чисел нет.
---tests
stdin: in 1000 percent 5 show out 2000 out 50 show
stdout:
1050
rejected
1000
===
stdin: in 2147483647 in 1 percent 1 show out 2147483647 show
stdout:
rejected
rejected
2147483647
0
===
stdin: in -5 in 0 percent 101 in 199 percent 1 show percent 100 show
stdout:
bad value
bad value
bad value
200
400
---hint
Все три операции — прибавить к остатку число типа `int64_t` и проверить, что результат от 0 до `INT32_MAX`.
````

````task
id: dispatch-table
title: Таблица команд
---
Перепишите обработку команд без цепочки `if`: таблица структур «имя, функция, число аргументов» с инициализацией **по именам полей**. Команды: `add a b`, `neg a`, `sum a b c`, `pi` (печатает 3). Неизвестная команда — `unknown`, не то число аргументов — `expected N arguments`. Каждая строка — одна команда, аргументы — целые числа, не больше 5.

Функции имеют тип `int (*)(const int *args)`.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    const char *name;
    int (*run)(const int *args);
    int argc;
} command_t;

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_ARGS 5

typedef struct {
    const char *name;
    int (*run)(const int *args);
    int argc;
} command_t;

static int run_add(const int *args)
{
    return args[0] + args[1];
}

static int run_neg(const int *args)
{
    return -args[0];
}

static int run_sum(const int *args)
{
    return args[0] + args[1] + args[2];
}

static int run_pi(const int *args)
{
    (void)args;
    return 3;
}

static const command_t commands[] = {
    { .name = "add", .run = run_add, .argc = 2 },
    { .name = "neg", .run = run_neg, .argc = 1 },
    { .name = "sum", .run = run_sum, .argc = 3 },
    { .name = "pi",  .run = run_pi }
};

static const command_t *find_command(const char *name)
{
    for (size_t i = 0; i < sizeof commands / sizeof commands[0]; i++) {
        if (strcmp(commands[i].name, name) == 0) {
            return &commands[i];
        }
    }
    return NULL;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int args[MAX_ARGS] = { 0 }, n = 0;
        char *word = strtok(line, " \n");
        const command_t *c;

        if (word == NULL) {
            continue;
        }
        c = find_command(word);
        while ((word = strtok(NULL, " \n")) != NULL) {
            if (n < MAX_ARGS) {
                args[n] = (int)strtol(word, NULL, 10);
            }
            n++;
        }
        if (c == NULL) {
            printf("unknown\n");
        } else if (n != c->argc) {
            printf("expected %d arguments\n", c->argc);
        } else {
            printf("%d\n", c->run(args));
        }
    }
    return 0;
}
---rules
require /\.\s*name\s*=[\s\S]*\.\s*run\s*=/ Таблица инициализирована по именам полей.
require /\bconst\s+command_t\b/ Таблица неизменяемая (`const`).
---tests
stdin: add 2 3\nneg 7\npi\nsum 1 2 3
stdout:
5
-7
3
6
===
stdin: add 1\nmul 2 3\npi 1\nsum 1 2 3 4
stdout:
expected 2 arguments
unknown
expected 0 arguments
expected 3 arguments
---hint
Поле `argc` у команды `pi` можно не указывать — оно равно нулю. Поиск команды — отдельная функция.
````

````task
id: generic-ring
title: Обобщённый кольцевой буфер
---
Напишите макрос `DEFINE_RING(type, name, size)`: тип `name##_t` и функции `static inline`:

- `bool name##_put(name##_t *r, type x)` — `false`, если полон;
- `bool name##_get(name##_t *r, type *x)` — `false`, если пуст;
- `size_t name##_count(const name##_t *r)`.

Размер — степень двойки: проверьте это через `_Static_assert` **внутри** макроса, а номер по кругу получайте маской. `main` не меняйте.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <stddef.h>

#define DEFINE_RING(type, name, size)

DEFINE_RING(int, iring, 4)
DEFINE_RING(char, cring, 8)

int main(void)
{
    iring_t a = { 0 };
    cring_t b = { 0 };
    char cmd, c;
    int x;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+' && scanf("%d", &x) == 1) {
            printf("%d%d ", iring_put(&a, x), cring_put(&b, (char)('a' + x % 26)));
        } else if (cmd == '-') {
            if (iring_get(&a, &x)) {
                printf("%d ", x);
            }
        } else if (cmd == 'c') {
            while (cring_get(&b, &c)) {
                putchar(c);
            }
            printf(" ");
        }
    }
    printf("| %d %d\n", (int)iring_count(&a), (int)cring_count(&b));
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <stddef.h>

#define DEFINE_RING(type, name, size)                                               \
    _Static_assert((size) > 0 && ((size) & ((size) - 1)) == 0, "size must be a power of two"); \
    typedef struct {                                                                \
        type data[size];                                                            \
        size_t head;                    /* counts all the puts */                   \
        size_t tail;                    /* counts all the gets */                   \
    } name##_t;                                                                     \
    static inline size_t name##_count(const name##_t *r)                            \
    {                                                                               \
        return r->head - r->tail;                                                   \
    }                                                                               \
    static inline bool name##_put(name##_t *r, type x)                              \
    {                                                                               \
        if (name##_count(r) == (size)) {                                            \
            return false;                                                           \
        }                                                                           \
        r->data[r->head & ((size) - 1)] = x;                                        \
        r->head++;                                                                  \
        return true;                                                                \
    }                                                                               \
    static inline bool name##_get(name##_t *r, type *x)                             \
    {                                                                               \
        if (name##_count(r) == 0) {                                                 \
            return false;                                                           \
        }                                                                           \
        *x = r->data[r->tail & ((size) - 1)];                                       \
        r->tail++;                                                                  \
        return true;                                                                \
    }

DEFINE_RING(int, iring, 4)
DEFINE_RING(char, cring, 8)

int main(void)
{
    iring_t a = { 0 };
    cring_t b = { 0 };
    char cmd, c;
    int x;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+' && scanf("%d", &x) == 1) {
            printf("%d%d ", iring_put(&a, x), cring_put(&b, (char)('a' + x % 26)));
        } else if (cmd == '-') {
            if (iring_get(&a, &x)) {
                printf("%d ", x);
            }
        } else if (cmd == 'c') {
            while (cring_get(&b, &c)) {
                putchar(c);
            }
            printf(" ");
        }
    }
    printf("| %d %d\n", (int)iring_count(&a), (int)cring_count(&b));
    return 0;
}
---rules
require /#define\s+DEFINE_RING[\s\S]*_Static_assert[\s\S]*DEFINE_RING\s*\(\s*int/ Степень двойки проверяется внутри макроса.
require /static\s+inline/ Функции объявлены `static inline`.
forbid /%\s*\(?\s*size/ Номер по кругу получен маской, а не остатком.
---tests
stdin: + 1 + 2 + 3 + 4 + 5 - - + 6 + 7 - - - - - c
stdout:
11 11 11 11 01 1 2 11 11 3 4 6 7 bcdefgh | 0 0
===
stdin: + 0 + 25 c - c
stdout:
11 11 az 0  | 1 0
===
stdin: -
stdout:
| 0 0
---hint
Пусть `head` и `tail` только растут: количество — их разность, место в массиве — `head & (size - 1)`.
````
