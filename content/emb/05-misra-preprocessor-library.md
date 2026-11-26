---
id: emb-1-5
title: MISRA. Препроцессор и библиотека
summary: Макрос или функция, скобки у параметров макроса, двойное вычисление аргумента, защита заголовка от повторного включения. Что запрещено из стандартной библиотеки — malloc, stdio, atoi, exit, qsort, setjmp — и чем это заменяют. Пул блоков вместо кучи.
sources: IAR «C-STAT Static Analysis Guide» — MISRA C:2012 Dir 4.9–4.11, Rules 20.1, 20.5, 20.7, 20.10, 21.1–21.10, 22.1, 22.2; IAR «MISRA C:2004 Reference Guide» — Rules 19.1–19.17, 20.1–20.12; IAR «C/C++ Compiler Guide», «Dynamic memory on the heap»; Barr Group, правила 4.2, 6.3
---

## Функция вместо макроса

Директива 4.9 советует: если можно написать функцию, не пишите макрос с параметрами. Barr Group (6.3) требует того же. Макрос подставляется как текст, и аргумент может вычислиться несколько раз:

```c
#include <stdio.h>

#define MAX_OF(a, b) ((a) > (b) ? (a) : (b))

static int reads = 0;

static int read_sensor(void)
{
    reads++;
    return 40 + reads;
}

static int max_of(int a, int b)
{
    return (a > b) ? a : b;
}

int main(void)
{
    int m = MAX_OF(read_sensor(), 30);
    printf("macro:    %d, sensor was read %d times\n", m, reads);

    reads = 0;
    m = max_of(read_sensor(), 30);
    printf("function: %d, sensor was read %d times\n", m, reads);
    return 0;
}
```

Макрос прочитал датчик дважды и вернул **второе** значение, которое с 30 никто не сравнивал. Про скорость беспокоиться не стоит: короткую `static` функцию компилятор встроит сам.

Если макрос всё же нужен:

- **20.7**: параметр в раскрытии заключён в скобки: `#define DOUBLE(x) ((x) * 2)`;
- **20.5** (рекомендация): `#undef` не используется;
- **20.10** (рекомендация): операции `#` и `##` не используются;
- **21.1**: не определять зарезервированные имена, то есть имена из стандартной библиотеки и начинающиеся с `__` или `_Заглавной`.

## Заголовочные файлы

Директива 4.10: содержимое заголовка не должно включаться дважды. Защита одна и та же в каждом файле:

```c norun
#ifndef UART_H
#define UART_H

#include <stdint.h>

void uart_send(uint8_t byte);

#endif /* UART_H */
```

Имя макроса не начинается с подчёркивания: `_UART_H` и `__UART_H__` зарезервированы для компилятора (21.1, 21.2), хотя встречаются часто. **20.1** (рекомендация) просит держать все `#include` в начале файла.

## Чего нет из стандартной библиотеки

| Правило | Что запрещено | Почему | Чем заменяют |
|---|---|---|---|
| 21.3 | `malloc`, `calloc`, `realloc`, `free` | фрагментация, непредсказуемое время, отказ посреди работы | статические массивы, пул блоков |
| 21.4 | `<setjmp.h>` | прыжки мимо обычного порядка | коды ошибок |
| 21.5 | `<signal.h>` | поведение зависит от системы | обработчики прерываний |
| 21.6 | ввод-вывод `<stdio.h>` | много кода, много неопределённого поведения | свои функции вывода |
| 21.7 | `atof`, `atoi`, `atol`, `atoll` | нельзя узнать об ошибке | `strtol` с проверкой |
| 21.8 | `abort`, `exit`, `getenv`, `system` | прибору некуда «выйти» | безопасное состояние и сброс |
| 21.9 | `bsearch`, `qsort` | может использовать рекурсию, глубина стека неизвестна | своя сортировка |
| 21.10 | время и дата `<time.h>` | зависит от системы | часы реального времени прибора |

Кроме того, **директива 4.11** требует проверять значения, которые передаются библиотечным функциям: `memcpy` не знает размера буфера, `sqrt` не ждёт отрицательного числа, `isalpha` требует значения `unsigned char`.

### atoi

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
#include <errno.h>
#include <limits.h>

static bool parse_int(const char *text, int *out)
{
    bool ok = false;
    char *end = NULL;

    errno = 0;
    long value = strtol(text, &end, 10);
    if ((end != text) && (*end == '\0') && (errno == 0)
        && (value >= INT_MIN) && (value <= INT_MAX)) {
        *out = (int)value;
        ok = true;
    }
    return ok;
}

int main(void)
{
    const char *const samples[4] = { "42", "0", "abc", "12x" };

    for (int i = 0; i < 4; i++) {
        int value = 0;
        bool ok = parse_int(samples[i], &value);

        printf("%-4s atoi: %2d   parse_int: ", samples[i], atoi(samples[i]));
        if (ok) {
            printf("%d\n", value);
        } else {
            printf("error\n");
        }
    }
    return 0;
}
```

`atoi` отвечает нулём и на `"0"`, и на `"abc"`, а для слишком большого числа поведение вовсе не определено.

## Пул вместо кучи

Директива 4.12 и правило 21.3 запрещают динамическую память. Если объекты всё же нужно выдавать и возвращать, делают **пул**: массив блоков одинакового размера. Все выделения занимают одно и то же время, фрагментации нет, а предел известен заранее.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

#define POOL_BLOCKS 3u

typedef struct {
    uint8_t payload[8];
    uint8_t length;
} message_t;

static message_t pool[POOL_BLOCKS];
static bool used[POOL_BLOCKS];

static message_t *pool_take(void)
{
    message_t *found = NULL;

    for (uint32_t i = 0u; (i < POOL_BLOCKS) && (found == NULL); i++) {
        if (!used[i]) {
            used[i] = true;
            found = &pool[i];
        }
    }
    return found;
}

static bool pool_give(const message_t *msg)
{
    bool done = false;

    for (uint32_t i = 0u; i < POOL_BLOCKS; i++) {
        if ((msg == &pool[i]) && used[i]) {     /* ours and really taken */
            used[i] = false;
            done = true;
        }
    }
    return done;
}

int main(void)
{
    message_t *m[4];

    for (int i = 0; i < 4; i++) {
        m[i] = pool_take();
        printf("take %d: %s\n", i, (m[i] != NULL) ? "ok" : "no memory");
    }
    printf("give: %s\n", pool_give(m[1]) ? "ok" : "refused");
    printf("give again: %s\n", pool_give(m[1]) ? "ok" : "refused");
    m[3] = pool_take();
    printf("take again: %s\n", (m[3] == m[1]) ? "the same block" : "another block");
    return 0;
}
```

Повторный возврат того же блока пул замечает, а `free` — нет. Свой `malloc` в духе K&R, от которого пул выгодно отличается простотой, разобран в уроке [Пример — распределитель памяти](#/l/kr-8-4).

> [!EMBEDDED]
> У компиляторов для микроконтроллеров кучу нередко отключают совсем: размер её секции в файле компоновщика ставят равным нулю. Тогда случайный `malloc` — в том числе спрятанный внутри библиотеки — обнаружится при сборке или сразу при запуске.

```quiz
? Сколько раз вызовется `f()`?
| #define SQUARE(x) ((x) * (x))
| int y = SQUARE(f());
= 2

? Почему запрещена `atoi`?
+ она не сообщает об ошибке
- она медленная
- она не понимает отрицательных чисел

? Какое имя защитного макроса нарушает 21.1?
+ `__UART_H__`
- `UART_H`
- `DRIVERS_UART_H_INCLUDED`

? Чем пул лучше `malloc` на микроконтроллере?
+ постоянное время, нет фрагментации, предел известен
- может выделить блок любого размера
- не нужно проверять `NULL`

? Какое раскрытие соответствует 20.7?
+ `#define HALF(x) ((x) / 2)`
- `#define HALF(x) (x / 2)`
- `#define HALF(x) x / 2`
```

## Упражнения

````task
id: emb-ex-1-9
title: Упражнение E1-9. Макрос, который читает дважды
---
Программа читает числа и ограничивает их диапазоном 0…100. Макрос `CLAMP` вычисляет аргумент несколько раз, поэтому теряет числа. Замените макрос функцией `clamp`.
---starter
#include <stdio.h>

#define CLAMP(x, lo, hi) ((x) < (lo) ? (lo) : (x) > (hi) ? (hi) : (x))

static int remaining = 0;

static int next_value(void)
{
    int v = 0;

    if (scanf("%d", &v) == 1) {
        remaining--;
    } else {
        remaining = 0;
    }
    return v;
}

int main(void)
{
    if (scanf("%d", &remaining) == 1) {
        while (remaining > 0) {
            printf("%d\n", CLAMP(next_value(), 0, 100));
        }
    }
    return 0;
}
---solution
#include <stdio.h>

static int remaining = 0;

static int next_value(void)
{
    int v = 0;

    if (scanf("%d", &v) == 1) {
        remaining--;
    } else {
        remaining = 0;
    }
    return v;
}

static int clamp(int x, int lo, int hi)
{
    int result = x;

    if (x < lo) {
        result = lo;
    } else if (x > hi) {
        result = hi;
    } else {
        result = x;
    }
    return result;
}

int main(void)
{
    if (scanf("%d", &remaining) == 1) {
        while (remaining > 0) {
            printf("%d\n", clamp(next_value(), 0, 100));
        }
    }
    return 0;
}
---rules
forbid /#\s*define\s+\w+\(/ Макросов с параметрами быть не должно (директива 4.9).
require /\bclamp\s*\(/ В программе есть функция `clamp`.
---tests
stdin: 5\n50 -3 170 0 100
stdout:
50
0
100
0
100
===
stdin: 3\n1 2 3
stdout:
1
2
3
---hint
Функция вычисляет аргумент один раз — при вызове. Тело — обычная цепочка `if … else if … else`.
````

````task
id: emb-ex-1-10
title: Упражнение E1-10. Настройки без atoi
---
Каждая строка ввода — текст настройки, которая должна быть целым числом от 0 до 255. Напечатайте число или `bad: текст`. Пробелы вокруг числа не допускаются, пустые строки пропускаются.

Функции `atoi`, `atol`, `sscanf` и `scanf` не используйте: преобразуйте через `strtol` и проверьте всё, что она сообщает.
---starter
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>

static bool parse_byte(const char *text, uint8_t *out)
{
    *out = (uint8_t)atoi(text);
    return true;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t value = 0u;

        line[strcspn(line, "\n")] = '\0';
        if (line[0] != '\0') {
            if (parse_byte(line, &value)) {
                printf("%u\n", (unsigned)value);
            } else {
                printf("bad: %s\n", line);
            }
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#include <errno.h>
#include <ctype.h>

static bool parse_byte(const char *text, uint8_t *out)
{
    bool ok = false;
    char *end = NULL;

    if (isdigit((unsigned char)text[0])) {      /* no spaces, no sign */
        errno = 0;
        long value = strtol(text, &end, 10);

        if ((*end == '\0') && (errno == 0) && (value <= 255)) {
            *out = (uint8_t)value;
            ok = true;
        }
    }
    return ok;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t value = 0u;

        line[strcspn(line, "\n")] = '\0';
        if (line[0] != '\0') {
            if (parse_byte(line, &value)) {
                printf("%u\n", (unsigned)value);
            } else {
                printf("bad: %s\n", line);
            }
        }
    }
    return 0;
}
---rules
forbid /\b(atoi|atol|atof|sscanf|scanf)\s*\(/ Функций `atoi`, `atol`, `sscanf`, `scanf` в программе нет (правило 21.7).
---tests
stdin: 0\n255\n256\n-1\n12x
stdout:
0
255
bad: 256
bad: -1
bad: 12x
===
stdin: abc\n\n 7\n007\n99999999999\n42
stdout:
bad: abc
bad:  7
7
bad: 99999999999
42
---hint
`strtol` сама пропускает пробелы и принимает знак, поэтому первый символ проверьте отдельно: `isdigit((unsigned char)text[0])`. Потом — `*end == '\0'`, `errno` и верхняя граница.
````
