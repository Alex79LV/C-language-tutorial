---
id: emb-1-6
title: MISRA. Практика
summary: Разбор небольшого модуля по правилам, контрольный список для ревью, порядок работы с предупреждениями, чего правила не гарантируют. Три задачи — пул сообщений, разбор кадра протокола и целочисленный фильтр.
sources: IAR «C-STAT Static Analysis Guide» — правила MISRA C:2012 из уроков 1–5; IAR «MISRA C:2004 Reference Guide», «Documenting deviations»; Barr Group, правила 1.3, 5.2–5.4, 8.2–8.4
---

## Разбор модуля

Вот функция, какие встречаются в старых проектах. Она считает среднее по измерениям и пишет результат в строку:

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define AVG(a, n) sum(a, n) / n

int sum(int *a, int n) {
    if (n == 0) return 0;
    return a[0] + sum(a + 1, n - 1);
}

char *report(int *a, int n) {
    char *s = malloc(20);
    if (n) sprintf(s, "avg=%d", AVG(a, n));
    else strcpy(s, "empty");
    return s;
}

int main(void)
{
    int data[4] = { 10, 20, 30, 41 };
    char *s = report(data, 4);

    printf("%s\n", s);
    free(s);
    return 0;
}
```

Программа работает. Попробуйте, не подглядывая, найти нарушения. Получится примерно такой список:

| Место | Правило | Что не так |
|---|---|---|
| `AVG(a, n)` | 20.7, Dir 4.9 | нет скобок; нужна функция |
| `sum` | 17.2 | рекурсия |
| `sum`, `report` | 8.7 | нужны только этому файлу, но не `static` |
| `int *a` | 8.13 | данные не меняются, нужен `const` |
| `a + 1` | 18.4 | арифметика указателей |
| `return` в середине | 15.5 | два выхода |
| `malloc` | 21.3, Dir 4.12 | динамическая память |
| `malloc` | Dir 4.7 | результат не проверен |
| `sprintf`, `printf` | 21.6, 17.7 | ввод-вывод; результат не использован |
| `if (n)` | 14.4 | условие не логическое |
| тела без скобок | 15.6 | нужны `{ }` |
| `int` | Dir 4.6 | размер не виден |

После переделки:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

static bool average(const int16_t data[], uint16_t count, int16_t *out)
{
    bool ok = false;

    if ((data != NULL) && (out != NULL) && (count > 0u)) {
        int32_t total = 0;

        for (uint16_t i = 0u; i < count; i++) {
            total += data[i];
        }
        *out = (int16_t)(total / (int32_t)count);   /* average fits: each item does */
        ok = true;
    }
    return ok;
}

int main(void)
{
    const int16_t data[4] = { 10, 20, 30, 41 };
    int16_t result = 0;

    if (average(data, 4u, &result)) {
        (void)printf("avg=%d\n", (int)result);
    } else {
        (void)printf("empty\n");
    }
    return 0;
}
```

Функция больше не печатает и не выделяет память. Она стала меньше, проверяемой без стенда и безопасной при `count == 0`. Это обычный результат: правила подталкивают отделить **вычисление** от **вывода**.

## Как работать с предупреждениями

1. Включите всё: `gcc -std=c11 -Wall -Wextra -Wconversion -Wshadow`.
2. Исправляйте причину, а не сообщение. Приведение `(uint8_t)x`, поставленное, «чтобы замолчал», прячет ошибку.
3. Если исправить нельзя — оформите отступление с причиной.
4. Держите число предупреждений на нуле. Среди двухсот старых новое никто не заметит.

## Контрольный список для ревью

- Видны ли размеры типов? Не смешаны ли знаковые и беззнаковые?
- Расширяются ли операнды **до** умножения и сложения?
- Одна строка — один побочный эффект?
- У каждого `switch` есть `default`, у цепочки `else if` — `else`?
- Проверен ли результат каждой функции, которая может отказать?
- Может ли индекс выйти за границу? Кто это проверил?
- Может ли указатель пережить объект?
- Известна ли наибольшая глубина вызовов?

## Чего правила не гарантируют

Код может соответствовать всем правилам и делать **не то**. MISRA убирает ошибки языка, но не проверяет замысел: формулу, единицы измерения, порядок действий. Правила дополняют тесты и ревью, а не заменяют их.

> [!EMBEDDED]
> Применять правила проще к новому коду. Переписывать проверенный годами модуль только ради соответствия опасно: каждая правка может внести ошибку. Для старого кода обычно договариваются о базовой линии: список нарушений фиксируют, новых не добавляют, а старые исправляют, когда модуль всё равно меняется.

```quiz
? Анализатор ругается на сужение. Что сделать сначала?
+ понять, может ли значение не поместиться
- добавить приведение
- отключить правило

? Что MISRA не проверяет?
+ верность формулы и единиц измерения
- рекурсию
- восьмеричные константы

? Какой флаг gcc предупреждает о неявном сужении?
+ `-Wconversion`
- `-Wall`
- `-O2`

? В старом проверенном модуле 300 нарушений. Разумный первый шаг?
+ зафиксировать список и не добавлять новых
- переписать модуль целиком
- отключить проверку навсегда
```

## Упражнения

````task
id: emb-ex-1-11
title: Упражнение E1-11. Пул сообщений
---
Напишите пул из 4 блоков без `malloc`. Блоки имеют номера 0–3. Функции:

- `int8_t pool_take(void)` — номер первого свободного блока или `-1`;
- `bool pool_give(int8_t index)` — вернуть блок; `false`, если номер неверный или блок не занят.

Команды: `t` — взять (печатается номер или `none`), `g N` — вернуть (`ok` или `error`). В конце напечатайте `used: N` и наибольшее число одновременно занятых блоков: `peak: N`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define BLOCKS 4

static bool used[BLOCKS];

static int8_t pool_take(void)
{
    int8_t index = -1;

    return index;
}

static bool pool_give(int8_t index)
{
    return false;
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define BLOCKS 4

static bool used[BLOCKS];
static int32_t used_count = 0;
static int32_t peak = 0;

static int8_t pool_take(void)
{
    int8_t index = -1;

    for (int8_t i = 0; (i < BLOCKS) && (index < 0); i++) {
        if (!used[i]) {
            used[i] = true;
            index = i;
            used_count++;
            if (used_count > peak) {
                peak = used_count;
            }
        }
    }
    return index;
}

static bool pool_give(int8_t index)
{
    bool done = false;

    if ((index >= 0) && (index < BLOCKS)) {
        if (used[index]) {
            used[index] = false;
            used_count--;
            done = true;
        }
    }
    return done;
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 't') {
            int8_t index = pool_take();

            if (index >= 0) {
                printf("%d\n", (int)index);
            } else {
                printf("none\n");
            }
        } else if (cmd == 'g') {
            int n = -1;

            if (scanf("%d", &n) == 1) {
                bool in_range = (n >= 0) && (n < BLOCKS);   /* check before narrowing */
                printf("%s\n", (in_range && pool_give((int8_t)n)) ? "ok" : "error");
            }
        } else {
            /* unknown command: ignore */
        }
    }
    printf("used: %d\n", (int)used_count);
    printf("peak: %d\n", (int)peak);
    return 0;
}
---rules
forbid /\b(malloc|calloc|realloc|free)\s*\(/ Динамической памяти нет (правило 21.3).
---tests
stdin: t t g 0 t t
stdout:
0
1
ok
0
2
used: 3
peak: 3
===
stdin: t t t t t g 2 g 2 g 9 g -1 g 256 t
stdout:
0
1
2
3
none
ok
error
error
error
error
2
used: 4
peak: 4
---hint
Осторожно с `g 256`: `(int8_t)256` — это 0. Проверьте диапазон **до** приведения.
````

````task
id: emb-ex-1-12
title: Упражнение E1-12. Разбор кадра
---
Кадр протокола: байт `0xA5`, длина `N` (1–8), `N` байтов данных, контрольный байт — исключающее ИЛИ длины и всех данных. Байты вводятся в шестнадцатеричной записи через пробелы и переводы строк.

Напишите автомат `frame_feed`, который принимает по одному байту и возвращает событие: `EV_NONE`, `EV_FRAME`, `EV_ERROR`. До `0xA5` байты пропускаются. Неверная длина или контрольный байт — `EV_ERROR`, после чего автомат снова ждёт `0xA5`.

На каждый верный кадр программа печатает `frame: ` и данные двумя шестнадцатеричными цифрами через пробел, на ошибку — `error`.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAX_LEN 8u

typedef enum { WAIT_START, WAIT_LENGTH, WAIT_DATA, WAIT_CHECK } state_t;
typedef enum { EV_NONE, EV_FRAME, EV_ERROR } event_t;

typedef struct {
    state_t state;
    uint8_t data[MAX_LEN];
    uint8_t length;
    uint8_t received;
    uint8_t check;
} parser_t;

static event_t frame_feed(parser_t *p, uint8_t byte)
{
    event_t event = EV_NONE;

    return event;
}

int main(void)
{
    parser_t p = { WAIT_START, {0u}, 0u, 0u, 0u };
    unsigned value;

    while (scanf("%x", &value) == 1) {
        event_t event = frame_feed(&p, (uint8_t)value);

        if (event == EV_FRAME) {
            printf("frame:");
            for (uint8_t i = 0u; i < p.length; i++) {
                printf(" %02X", (unsigned)p.data[i]);
            }
            printf("\n");
        } else if (event == EV_ERROR) {
            printf("error\n");
        } else {
            /* nothing to report yet */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAX_LEN 8u

typedef enum { WAIT_START, WAIT_LENGTH, WAIT_DATA, WAIT_CHECK } state_t;
typedef enum { EV_NONE, EV_FRAME, EV_ERROR } event_t;

typedef struct {
    state_t state;
    uint8_t data[MAX_LEN];
    uint8_t length;
    uint8_t received;
    uint8_t check;
} parser_t;

static event_t frame_feed(parser_t *p, uint8_t byte)
{
    event_t event = EV_NONE;

    switch (p->state) {
    case WAIT_START:
        if (byte == 0xA5u) {
            p->state = WAIT_LENGTH;
        }
        break;
    case WAIT_LENGTH:
        if ((byte >= 1u) && (byte <= MAX_LEN)) {
            p->length = byte;
            p->received = 0u;
            p->check = byte;
            p->state = WAIT_DATA;
        } else {
            event = EV_ERROR;
            p->state = WAIT_START;
        }
        break;
    case WAIT_DATA:
        p->data[p->received] = byte;
        p->received++;
        p->check = (uint8_t)(p->check ^ byte);
        if (p->received == p->length) {
            p->state = WAIT_CHECK;
        }
        break;
    case WAIT_CHECK:
        event = (byte == p->check) ? EV_FRAME : EV_ERROR;
        p->state = WAIT_START;
        break;
    default:
        event = EV_ERROR;
        p->state = WAIT_START;
        break;
    }
    return event;
}

int main(void)
{
    parser_t p = { WAIT_START, {0u}, 0u, 0u, 0u };
    unsigned value;

    while (scanf("%x", &value) == 1) {
        event_t event = frame_feed(&p, (uint8_t)value);

        if (event == EV_FRAME) {
            printf("frame:");
            for (uint8_t i = 0u; i < p.length; i++) {
                printf(" %02X", (unsigned)p.data[i]);
            }
            printf("\n");
        } else if (event == EV_ERROR) {
            printf("error\n");
        } else {
            /* nothing to report yet */
        }
    }
    return 0;
}
---rules
require /\bswitch\s*\(/ Автомат написан через `switch`.
require /\bdefault\s*:/ В `switch` есть `default` (правило 16.4).
---tests
stdin: A5 02 10 20 32
stdout:
frame: 10 20
===
stdin: 00 11 A5 01 FF FE A5 03 01 02 03 03 A5 00 A5 09 A5 02 AA 55 FD
stdout:
frame: FF
frame: 01 02 03
error
error
frame: AA 55
===
stdin: A5 02 A5 A5 02 A5 01 07 00 A5 01 07 06
stdout:
frame: A5 A5
error
frame: 07
---hint
Начальное значение `check` — длина, потом `check ^= byte` для каждого байта данных. Внутри данных `0xA5` — обычный байт.
````

````task
id: emb-ex-1-13
title: Упражнение E1-13. Фильтр без float
---
Экспоненциальный фильтр сглаживает показания: `новое = старое + (вход − старое) / 8`. Без дробных чисел его хранят **умноженным на 8**: `state += вход − state / 8`, а результат — `state / 8`.

Напишите функцию `filter_update` на `int32_t`. Вход — числа от −10000 до 10000. Первое число сразу становится состоянием (`state = вход * 8`). Программа печатает результат после каждого числа. Деление — обычное, с отбрасыванием дробной части. Типов `float` и `double` в программе нет, переменная состояния не глобальная.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    int32_t state;          /* filtered value times 8 */
    bool started;
} filter_t;

static int32_t filter_update(filter_t *f, int32_t input)
{
    return input;
}

int main(void)
{
    filter_t f = { 0, false };
    int input;

    while (scanf("%d", &input) == 1) {
        printf("%d\n", (int)filter_update(&f, input));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define SCALE 8

typedef struct {
    int32_t state;          /* filtered value times 8 */
    bool started;
} filter_t;

static int32_t filter_update(filter_t *f, int32_t input)
{
    if (f->started) {
        f->state += input - (f->state / SCALE);
    } else {
        f->state = input * SCALE;
        f->started = true;
    }
    return f->state / SCALE;
}

int main(void)
{
    filter_t f = { 0, false };
    int input;

    while (scanf("%d", &input) == 1) {
        printf("%d\n", (int)filter_update(&f, input));
    }
    return 0;
}
---rules
forbid /\b(float|double)\b/ Вещественных типов в программе нет.
---tests
stdin: 100 100 100
stdout:
100
100
100
===
stdin: 0 800 800 800 0 0
stdout:
0
100
187
264
231
202
===
stdin: -100 100 -10000 10000
stdout:
-100
-75
-1315
98
---hint
Порядок важен: сначала вычислите `input - state / 8`, потом прибавьте к `state`. Первое измерение обработайте отдельно по флагу `started`.
````
