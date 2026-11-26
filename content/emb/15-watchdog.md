---
id: emb-3-3
title: Сторожевой таймер и контроль хода
summary: Что ловит и чего не ловит сторожевой таймер, внутренний и внешний, окно, монитор задач со сроками, контроль последовательности по сигнатуре, срок между двумя точками, подготовка к сбросу, проверка самого сторожа.
sources: IAR «C/C++ Compiler User Guide for 8051» («System startup»: __low_level_init); «Design Patterns for Embedded Systems in C», гл. 6.1 и 6.7.7 («Sanity-Check Pattern», «Monitor-Actuator Pattern»)
---

## Что он ловит

Сторожевой таймер перезапускает процессор, если программа долго не подаёт сигнал. Основы — в уроке [Надёжность](#/l/firmware-reliability); здесь — как сделать его **действительно** полезным.

| Беда | Простой сторож |
|---|---|
| бесконечный цикл в задаче | заметит |
| зависли прерывания | заметит, если сигнал подаёт главный цикл |
| одна из задач перестала вызываться | **нет** |
| цикл стал слишком быстрым (пропускает работу) | **нет** |
| шаги выполняются не в том порядке | **нет** |
| неверные вычисления | **нет** |

Три последних строки закрывают приёмы этого урока.

## Какой бывает

- **Внутренний**, от того же генератора, что и процессор: остановился генератор — остановился и сторож.
- **Независимый** внутренний, со своим генератором.
- **Внешний** — отдельная микросхема: работает, даже если процессор сгорел.
- **С окном** (*window watchdog*): сигнал нельзя подавать ни слишком поздно, ни **слишком рано**.

```c debug
#include <stdio.h>
#include <stdint.h>

#define WINDOW_OPEN  20u                /* ms: too early before this */
#define WINDOW_CLOSE 50u                /* ms: too late after this */

typedef enum { WDT_OK, WDT_EARLY, WDT_LATE } wdt_result_t;

static uint32_t last_feed = 0u;

static wdt_result_t wdt_feed(uint32_t now)
{
    uint32_t passed = now - last_feed;
    wdt_result_t result = WDT_OK;

    if (passed < WINDOW_OPEN) {
        result = WDT_EARLY;
    } else if (passed > WINDOW_CLOSE) {
        result = WDT_LATE;
    } else {
        last_feed = now;
    }
    return result;
}

int main(void)
{
    static const uint32_t moments[] = { 30u, 60u, 75u };

    for (uint32_t i = 0u; i < (sizeof moments / sizeof moments[0]); i++) {
        printf("%u ms: %d\n", (unsigned)moments[i], (int)wdt_feed(moments[i]));
    }
    return 0;
}
```

Зациклившийся код, который случайно содержит команду «накормить», кормит слишком часто — окно это поймает.

## Монитор задач

Каждая задача отмечается, монитор проверяет, что **все** отметились и не опоздали. У задач разные периоды, поэтому у каждой — свой срок:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t deadline;          /* ms between two reports */
    uint32_t last;
    bool enabled;
} monitor_t;

enum { TASK_CONTROL, TASK_COMM, TASK_DISPLAY, TASK_COUNT };

static monitor_t monitors[TASK_COUNT] = {
    [TASK_CONTROL] = { .deadline = 20u,  .enabled = true },
    [TASK_COMM]    = { .deadline = 100u, .enabled = true },
    [TASK_DISPLAY] = { .deadline = 500u, .enabled = false }
};

static void monitor_report(uint32_t task, uint32_t now)
{
    monitors[task].last = now;
}

/* True only if every enabled task is in time. */
static bool monitor_all_alive(uint32_t now)
{
    bool alive = true;

    for (uint32_t i = 0u; i < (uint32_t)TASK_COUNT; i++) {
        if (monitors[i].enabled && ((now - monitors[i].last) > monitors[i].deadline)) {
            alive = false;
        }
    }
    return alive;
}

int main(void)
{
    for (uint32_t now = 0u; now <= 200u; now += 10u) {
        monitor_report(TASK_CONTROL, now);
        if (now < 50u) {
            monitor_report(TASK_COMM, now);     /* then the task hangs */
        }
        if (!monitor_all_alive(now)) {
            printf("%u ms: do not feed the watchdog\n", (unsigned)now);
            break;
        }
    }
    return 0;
}
```

Срок задают с запасом относительно периода, но короче времени, за которое отказ станет опасным.

## Последовательность

Задача может вызываться вовремя, но **пропускать шаг** — например, проверку предела. Контроль хода (*program flow monitoring*) собирает сигнатуру: каждый шаг примешивает своё число, в конце оно должно совпасть с ожидаемым:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static uint32_t signature;

static void flow_begin(void)
{
    signature = 0x1234u;
}

static void flow_step(uint32_t id)
{
    signature = (signature * 31u) + id;         /* the order matters */
}

static bool flow_ok(void)
{
    uint32_t expected = 0x1234u;

    for (uint32_t id = 1u; id <= 3u; id++) {
        expected = (expected * 31u) + id;
    }
    return signature == expected;
}

static void cycle(bool skip_check)
{
    flow_begin();
    flow_step(1u);                              /* read the sensor */
    if (!skip_check) {
        flow_step(2u);                          /* check the limit */
    }
    flow_step(3u);                              /* drive the output */
    printf("%s\n", flow_ok() ? "feed" : "the flow is broken");
}

int main(void)
{
    cycle(false);
    cycle(true);
    return 0;
}
```

Простая сумма порядок не заметила бы: 1 + 2 + 3 = 3 + 2 + 1. Ожидаемое число в настоящей прошивке считают заранее и хранят константой.

## Срок между точками

Иногда важно не только «вовремя», но и «не дольше»: от чтения датчика до выхода — не больше 5 мс. Запоминают время в первой точке и проверяют во второй. Вместе с сигнатурой это даёт три вида контроля: **живость, порядок, срок**.

## Перед сбросом

Сброс — крайняя мера. Если сторож предупреждает заранее (прерывание за несколько миллисекунд), в обработчике успевают:

1. перевести выходы в безопасное состояние;
2. записать в неинициализируемую память, какая задача не отметилась;
3. больше **ничего** и не возвращаться к обычной работе.

## Проверить сторожа

Сторож, который не работает, хуже, чем его отсутствие: на него надеются. При запуске его проверяют: намеренно не кормят и убеждаются, что сброс произошёл (по причине сброса и отметке «идёт проверка» в памяти). Делают это один раз после включения питания.

> [!EMBEDDED]
> Включайте сторожа как можно раньше — до настройки периферии, а у некоторых микросхем он включён с самого начала. Если обнуление памяти при запуске долгое, кормить приходится ещё **до** `main`: руководство IAR показывает для этого функцию `__low_level_init`.

```quiz
? Что ловит окно сторожевого таймера?
+ слишком частое кормление
- неверные вычисления
- обрыв датчика

? Что сделает монитор, если одна из трёх задач не отметилась?
+ не даст кормить сторожа
- накормит, если отметились две
- перезапустит эту задачу сам

? Почему сигнатура умножается, а не складывается?
+ чтобы порядок шагов влиял на результат
- чтобы число было больше
- чтобы не было переполнения

? Что делать в предупреждающем прерывании сторожа?
+ безопасное состояние и запись причины
- накормить сторожа
- продолжить работу

? Какой сторож переживёт отказ процессора?
+ внешний
- внутренний
- программный
```

## Упражнения

````task
id: emb-ex-3-5
title: Упражнение E3-5. Монитор задач
---
Напишите модуль: `void monitor_start(uint32_t task, uint32_t deadline, uint32_t now)` — включить контроль; `void monitor_stop(uint32_t task)`; `void monitor_report(uint32_t task, uint32_t now)`; `int32_t monitor_check(uint32_t now)` — номер **первой** опоздавшей включённой задачи или −1. Опоздание: прошло **больше** срока. Время 32-битное и может переполниться. Задач 4; неверные номера игнорируются.

Команды: `s задача срок время`, `x задача`, `r задача время`, `c время`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define TASKS 4u

static void monitor_start(uint32_t task, uint32_t deadline, uint32_t now)
{
}

static void monitor_stop(uint32_t task)
{
}

static void monitor_report(uint32_t task, uint32_t now)
{
}

static int32_t monitor_check(uint32_t now)
{
    return -1;
}

int main(void)
{
    char cmd;
    unsigned a, b, c;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 's') && (scanf("%u %u %u", &a, &b, &c) == 3)) {
            monitor_start(a, b, c);
        } else if ((cmd == 'x') && (scanf("%u", &a) == 1)) {
            monitor_stop(a);
        } else if ((cmd == 'r') && (scanf("%u %u", &a, &b) == 2)) {
            monitor_report(a, b);
        } else if ((cmd == 'c') && (scanf("%u", &a) == 1)) {
            printf("%d\n", (int)monitor_check(a));
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define TASKS 4u

typedef struct {
    uint32_t deadline;
    uint32_t last;
    bool enabled;
} monitor_t;

static monitor_t monitors[TASKS];

static void monitor_start(uint32_t task, uint32_t deadline, uint32_t now)
{
    if (task < TASKS) {
        monitors[task].deadline = deadline;
        monitors[task].last = now;
        monitors[task].enabled = true;
    }
}

static void monitor_stop(uint32_t task)
{
    if (task < TASKS) {
        monitors[task].enabled = false;
    }
}

static void monitor_report(uint32_t task, uint32_t now)
{
    if (task < TASKS) {
        monitors[task].last = now;
    }
}

static int32_t monitor_check(uint32_t now)
{
    int32_t late = -1;

    for (uint32_t i = 0u; (i < TASKS) && (late < 0); i++) {
        if (monitors[i].enabled && ((now - monitors[i].last) > monitors[i].deadline)) {
            late = (int32_t)i;
        }
    }
    return late;
}

int main(void)
{
    char cmd;
    unsigned a, b, c;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 's') && (scanf("%u %u %u", &a, &b, &c) == 3)) {
            monitor_start(a, b, c);
        } else if ((cmd == 'x') && (scanf("%u", &a) == 1)) {
            monitor_stop(a);
        } else if ((cmd == 'r') && (scanf("%u %u", &a, &b) == 2)) {
            monitor_report(a, b);
        } else if ((cmd == 'c') && (scanf("%u", &a) == 1)) {
            printf("%d\n", (int)monitor_check(a));
        }
    }
    return 0;
}
---tests
stdin: s 0 20 0 s 2 100 0 c 20 c 21 r 0 30 c 45 c 60 x 0 c 60 c 101 r 9 1 c 100
stdout:
-1
0
-1
0
-1
2
-1
===
stdin: s 1 50 4294967290 c 10 c 44 c 45 s 7 1 0 c 40
stdout:
-1
-1
1
-1
---hint
Сравнивайте прошедшее время: `now - last > deadline`. Беззнаковая разность верна и после переполнения.
````

````task
id: emb-ex-3-6
title: Упражнение E3-6. Контроль последовательности
---
Цикл управления состоит из шагов 1, 2, 3, 4; шаг 3 может выполняться **один или два** раза подряд. Напишите контроль хода: `void flow_begin(void)`, `void flow_step(uint8_t id)`, `flow_result_t flow_end(uint32_t ms)`, где `ms` — длительность цикла. Результат: `FLOW_OK`; `FLOW_ORDER` — шаги не те или не в том порядке; `FLOW_LATE` — порядок верен, но цикл длился больше 5 мс. Массив шагов не хранить: нужна сигнатура (одно 32-битное число), допустимых значений — два.

Ввод: строки `шаги мс`, например `1234 4`; шаги — цифры слитно (до 10).
---starter
#include <stdio.h>
#include <stdint.h>

typedef enum { FLOW_OK, FLOW_ORDER, FLOW_LATE } flow_result_t;

static void flow_begin(void)
{
}

static void flow_step(uint8_t id)
{
}

static flow_result_t flow_end(uint32_t ms)
{
    return FLOW_OK;
}

int main(void)
{
    static const char *const names[] = { "ok", "order", "late" };
    char steps[12];
    unsigned ms;

    while (scanf("%10s %u", steps, &ms) == 2) {
        flow_begin();
        for (const char *s = steps; *s != '\0'; s++) {
            flow_step((uint8_t)(*s - '0'));
        }
        printf("%s\n", names[flow_end(ms)]);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef enum { FLOW_OK, FLOW_ORDER, FLOW_LATE } flow_result_t;

#define FLOW_START 1u
#define LIMIT_MS   5u

#define MIX(s, id)   (((s) * 31u) + (id))
#define SIG_12       MIX(MIX(FLOW_START, 1u), 2u)
#define SIG_ONCE     MIX(MIX(SIG_12, 3u), 4u)
#define SIG_TWICE    MIX(MIX(MIX(SIG_12, 3u), 3u), 4u)

static uint32_t signature;

static void flow_begin(void)
{
    signature = FLOW_START;
}

static void flow_step(uint8_t id)
{
    signature = MIX(signature, (uint32_t)id);
}

static flow_result_t flow_end(uint32_t ms)
{
    flow_result_t result = FLOW_OK;

    if ((signature != SIG_ONCE) && (signature != SIG_TWICE)) {
        result = FLOW_ORDER;
    } else if (ms > LIMIT_MS) {
        result = FLOW_LATE;
    } else {
        /* everything is fine */
    }
    return result;
}

int main(void)
{
    static const char *const names[] = { "ok", "order", "late" };
    char steps[12];
    unsigned ms;

    while (scanf("%10s %u", steps, &ms) == 2) {
        flow_begin();
        for (const char *s = steps; *s != '\0'; s++) {
            flow_step((uint8_t)(*s - '0'));
        }
        printf("%s\n", names[flow_end(ms)]);
    }
    return 0;
}
---rules
forbid /\buint8_t\s+\w+\s*\[/ Шаги в массиве не хранятся.
---tests
stdin: 1234 4\n12334 5\n1234 6\n1324 1\n124 1\n123334 1
stdout:
ok
ok
late
order
order
order
===
stdin: 4321 1\n12343 1\n1 9\n11234 2\n12334 9
stdout:
order
order
order
order
late
---hint
Ожидаемые сигнатуры вычислите той же формулой — макросами, тогда это константы времени компиляции.
````
