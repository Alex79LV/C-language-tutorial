---
id: emb-2-6
title: Время и главный цикл
summary: Системный тик, сравнение времени с учётом переполнения счётчика, работа без задержек, простой планировщик по таблице, автомат с таймером, дребезг и долгое нажатие. Итоговые задачи части.
sources: «Design Patterns for Embedded Systems in C», гл. 3 «Debouncing Pattern», гл. 4 «Cyclic Executive Pattern», гл. 5; IAR «C/C++ Compiler User Guide for 8051», «The execution phase», «Integer types and bit negation»; Barr Group, правила 5.3, 6.5 и 8.4
---

## Системный тик

Таймер вызывает прерывание каждую миллисекунду, обработчик увеличивает счётчик. Это и есть «часы» программы:

```c norun
static volatile uint32_t ticks = 0u;

static void systick_isr(void)
{
    ticks++;
}
```

Читают счётчик через критическую секцию (см. [Общие данные и критические секции](#/l/emb-2-4)), если процессор не читает его за одну инструкцию.

## Переполнение счётчика

32-битный счётчик миллисекунд переполняется через 49,7 суток, 16-битный — через 65 секунд. Сравнение «текущее время больше срока» в этот момент ломается. Правильно сравнивать **прошедшее время**:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static bool expired_wrong(uint16_t now, uint16_t start, uint16_t interval)
{
    return now >= (uint16_t)(start + interval);     /* the deadline wraps around */
}

static bool expired(uint16_t now, uint16_t start, uint16_t interval)
{
    return (uint16_t)(now - start) >= interval;     /* elapsed time */
}

int main(void)
{
    const uint16_t start = 65500u, interval = 100u;         /* the deadline is 64 */
    const uint16_t moments[3] = { 65510u, 20u, 70u };       /* 10, 56 and 106 ms later */

    for (int i = 0; i < 3; i++) {
        printf("now %5u: wrong %d, right %d\n", (unsigned)moments[i],
               expired_wrong(moments[i], start, interval), expired(moments[i], start, interval));
    }
    return 0;
}
```

Беззнаковое вычитание даёт верную разность даже через переполнение: `20 - 65500` по модулю 65536 равно 56. Условие одно: интервал меньше периода счётчика.

> [!WARNING]
> Приведение `(uint16_t)` обязательно. `now - start` вычисляется в `int`, и без приведения получится −65480. Это та же ловушка, что и с `~` в уроке [MISRA. Типы и преобразования](#/l/emb-1-2). С `uint32_t` на 32-битной платформе приведение не нужно: расширять некуда.

## Без задержек

`delay(500)` останавливает всё: кнопки не читаются, данные не принимаются. Вместо этого каждая задача **помнит, когда она работала**, и выходит сразу, если её время не пришло:

```c debug
#include <stdio.h>
#include <stdint.h>

static uint32_t now = 0u;           /* simulated time, ms */

static void blink_task(void)
{
    static uint32_t last = 0u;
    static uint8_t led = 0u;

    if ((now - last) >= 300u) {
        last += 300u;               /* not "last = now": no drift */
        led ^= 1u;
        printf("%4u ms: led %u\n", (unsigned)now, (unsigned)led);
    }
}

static void report_task(void)
{
    static uint32_t last = 0u;

    if ((now - last) >= 500u) {
        last += 500u;
        printf("%4u ms: report\n", (unsigned)now);
    }
}

int main(void)
{
    for (now = 0u; now <= 1200u; now += 10u) {      /* the superloop */
        blink_task();
        report_task();
    }
    return 0;
}
```

`last += 300` вместо `last = now` убирает накопление ошибки: если однажды задача опоздала на 4 мс, следующий срок всё равно считается от правильного момента.

## Планировщик по таблице

Когда задач много, их собирают в таблицу — это **циклический исполнитель** (*cyclic executive*):

```c debug
#include <stdio.h>
#include <stdint.h>

typedef struct {
    void (*run)(void);
    uint16_t period;        /* ticks */
    uint16_t countdown;     /* ticks until the next run */
} task_t;

static void read_inputs(void)  { printf(" inputs"); }
static void control(void)      { printf(" control"); }
static void send_status(void)  { printf(" status"); }

static task_t tasks[3] = {
    { read_inputs, 1u, 1u },
    { control,     2u, 2u },
    { send_status, 4u, 3u },    /* shifted: does not coincide with control */
};

static void scheduler_tick(void)
{
    for (uint32_t i = 0u; i < 3u; i++) {
        tasks[i].countdown--;
        if (tasks[i].countdown == 0u) {
            tasks[i].countdown = tasks[i].period;
            tasks[i].run();
        }
    }
}

int main(void)
{
    for (int t = 1; t <= 8; t++) {
        printf("tick %d:", t);
        scheduler_tick();
        printf("\n");
    }
    return 0;
}
```

Сдвиг начального отсчёта разводит тяжёлые задачи по разным тикам. Обратный счётчик обходится без деления.

Каждая задача должна укладываться в свой тик: вытеснить её некому. Если так не получается — длинную работу режут на шаги **автоматом** или переходят на операционную систему реального времени.

## Автомат с таймером

Состояние хранит, что сейчас происходит, а таймер — сколько ещё ждать. Так пишут кнопки, протоколы, последовательности запуска:

```c
#include <stdio.h>
#include <stdint.h>

typedef enum { ST_OFF, ST_PREHEAT, ST_RUN } state_t;

typedef struct {
    state_t state;
    uint16_t timer;
} heater_t;

static void heater_step(heater_t *h, char event)
{
    if (h->timer > 0u) {
        h->timer--;
    }
    switch (h->state) {
    case ST_OFF:
        if (event == 's') {
            h->state = ST_PREHEAT;
            h->timer = 3u;
        }
        break;
    case ST_PREHEAT:
        if (event == 'x') {
            h->state = ST_OFF;
        } else if (h->timer == 0u) {
            h->state = ST_RUN;
        } else {
            /* keep waiting */
        }
        break;
    case ST_RUN:
        if (event == 'x') {
            h->state = ST_OFF;
        }
        break;
    default:
        h->state = ST_OFF;
        break;
    }
}

int main(void)
{
    static const char *const names[3] = { "off", "preheat", "run" };
    static const char events[8] = { '.', 's', '.', '.', '.', '.', 'x', '.' };
    heater_t h = { ST_OFF, 0u };

    for (int i = 0; i < 8; i++) {
        heater_step(&h, events[i]);
        printf("%c -> %s\n", events[i], names[h.state]);
    }
    return 0;
}
```

> [!EMBEDDED]
> Сторожевой таймер (*watchdog*) сбрасывают в **одном** месте главного цикла и только если все задачи отметились. Если сбрасывать его в обработчике тика, зависший главный цикл останется незамеченным: тик-то продолжает идти. Подробнее — в уроке [Сторожевой таймер и контроль хода](#/l/emb-3-3).

```quiz
? `now = 10`, `start = 65530`, типы `uint16_t`. Чему равно `(uint16_t)(now - start)`?
= 16

? Почему `last += period` лучше, чем `last = now`?
+ опоздания не накапливаются
- работает быстрее
- не переполняется

? Чем плох `delay(500)` в главном цикле?
+ остальные задачи стоят
- он неточный
- его нет в стандарте

? Где сбрасывать сторожевой таймер?
+ в главном цикле, когда все задачи отработали
- в обработчике системного тика
- в начале `main`

? Задача в циклическом исполнителе не укладывается в тик. Что сделать?
+ разбить работу на шаги автоматом
- увеличить приоритет задачи
- вызвать её дважды
```

## Упражнения

````task
id: emb-ex-2-11
title: Упражнение E2-11. Тайм-аут через переполнение
---
Исправьте `timed_out`: она должна верно работать, когда 16-битный счётчик переполнился. На входе тройки `now start interval`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static bool timed_out(uint16_t now, uint16_t start, uint16_t interval)
{
    return now - start >= interval;
}

int main(void)
{
    unsigned now, start, interval;

    while (scanf("%u %u %u", &now, &start, &interval) == 3) {
        printf("%s\n", timed_out((uint16_t)now, (uint16_t)start, (uint16_t)interval) ? "timeout" : "wait");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static bool timed_out(uint16_t now, uint16_t start, uint16_t interval)
{
    return (uint16_t)(now - start) >= interval;
}

int main(void)
{
    unsigned now, start, interval;

    while (scanf("%u %u %u", &now, &start, &interval) == 3) {
        printf("%s\n", timed_out((uint16_t)now, (uint16_t)start, (uint16_t)interval) ? "timeout" : "wait");
    }
    return 0;
}
---tests
stdin: 100 0 100\n99 0 100\n150 100 100
stdout:
timeout
wait
wait
===
stdin: 64 65500 100\n63 65500 100\n0 65535 1\n65535 0 65535
stdout:
timeout
wait
timeout
timeout
---hint
Разность вычисляется в `int`, поэтому через переполнение становится отрицательной. Верните её в 16 бит.
````

````task
id: emb-ex-2-12
title: Упражнение E2-12. Планировщик
---
В первой строке — число тиков и число задач (не больше 8). Дальше по строке на задачу: имя (до 15 символов), период и начальный отсчёт `first` — номер тика первого запуска (с 1). Период и отсчёт — от 1, иначе печатается `bad task: имя`, и задача не работает.

Для каждого тика, на котором запускается хотя бы одна задача, напечатайте `номер: имена` через пробел в порядке описания. Делений и остатков в программе нет — используйте обратные счётчики.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAX_TASKS 8u

typedef struct {
    char name[16];
    uint16_t period;
    uint16_t countdown;
} task_t;

int main(void)
{
    task_t tasks[MAX_TASKS];
    unsigned ticks, count;

    if (scanf("%u %u", &ticks, &count) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define MAX_TASKS 8u

typedef struct {
    char name[16];
    uint16_t period;
    uint16_t countdown;
} task_t;

static bool task_due(task_t *t)
{
    bool due = false;

    t->countdown--;
    if (t->countdown == 0u) {
        t->countdown = t->period;
        due = true;
    }
    return due;
}

int main(void)
{
    task_t tasks[MAX_TASKS];
    unsigned ticks, count;
    uint32_t used = 0u;

    if (scanf("%u %u", &ticks, &count) == 2) {
        for (unsigned i = 0u; (i < count) && (used < MAX_TASKS); i++) {
            unsigned period = 0u, first = 0u;

            if (scanf("%15s %u %u", tasks[used].name, &period, &first) == 3) {
                if ((period == 0u) || (first == 0u)) {
                    printf("bad task: %s\n", tasks[used].name);
                } else {
                    tasks[used].period = (uint16_t)period;
                    tasks[used].countdown = (uint16_t)first;
                    used++;
                }
            }
        }
        for (unsigned t = 1u; t <= ticks; t++) {
            bool any = false;

            for (uint32_t i = 0u; i < used; i++) {
                if (task_due(&tasks[i])) {
                    if (!any) {
                        printf("%u:", t);
                        any = true;
                    }
                    printf(" %s", tasks[i].name);
                }
            }
            if (any) {
                printf("\n");
            }
        }
    }
    return 0;
}
---rules
forbid /[%\/]/ Делений и остатков нет: задачи запускаются по обратным счётчикам.
---tests
stdin: 6 3\nin 2 1\nctl 3 3\nlog 10 5
stdout:
1: in
3: in ctl
5: in log
6: ctl
===
stdin: 5 3\na 0 1\nb 2 2\nc 1 0
stdout:
bad task: a
bad task: c
2: b
4: b
===
stdin: 4 2\nfast 1 1\nslow 4 4
stdout:
1: fast
2: fast
3: fast
4: fast slow
---hint
На каждом тике счётчик задачи уменьшается. Дошёл до нуля — задача запускается, а счётчику присваивается период. Номер тика печатайте только перед первой запущенной задачей.
````

````task
id: emb-ex-2-13
title: Упражнение E2-13. Кнопка
---
Кнопка опрашивается каждые 10 мс: `1` — замкнута, `0` — разомкнута. Контакты дребезжат, поэтому состояние меняется, только когда **три отсчёта подряд** отличаются от него. Начальное состояние — отпущена.

После того как нажатие засчитано, считаются следующие отсчёты. На десятом, пока нажатие не снято, печатается `long` (один раз). Когда засчитано отпускание, а `long` не было, печатается `short`.

Отсчёты вводятся цифрами, пробелы и переводы строк пропускаются. Всё состояние — в структуре, глобальных переменных нет. Допишите `button_step`: она принимает один отсчёт и возвращает событие.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { EV_NONE, EV_SHORT, EV_LONG } event_t;

typedef struct {
    bool pressed;           /* debounced state */
    uint8_t differs;        /* samples in a row that differ from it */
    uint8_t held;           /* samples since the press was accepted */
    bool long_sent;
} button_t;

static event_t button_step(button_t *b, bool sample)
{
    event_t event = EV_NONE;

    return event;
}

int main(void)
{
    button_t b = { false, 0u, 0u, false };
    int c;

    while ((c = getchar()) != EOF) {
        if (c == '0' || c == '1') {
            event_t event = button_step(&b, c == '1');

            if (event == EV_SHORT) {
                printf("short\n");
            } else if (event == EV_LONG) {
                printf("long\n");
            } else {
                /* nothing happened */
            }
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define STABLE_SAMPLES 3u
#define LONG_SAMPLES   10u

typedef enum { EV_NONE, EV_SHORT, EV_LONG } event_t;

typedef struct {
    bool pressed;           /* debounced state */
    uint8_t differs;        /* samples in a row that differ from it */
    uint8_t held;           /* samples since the press was accepted */
    bool long_sent;
} button_t;

static event_t button_step(button_t *b, bool sample)
{
    event_t event = EV_NONE;
    bool changed = false;

    if (sample != b->pressed) {
        b->differs++;
        changed = (b->differs >= STABLE_SAMPLES);
    } else {
        b->differs = 0u;
    }

    if (changed) {
        b->pressed = sample;
        b->differs = 0u;
        if (sample) {
            b->held = 0u;
            b->long_sent = false;
        } else if (!b->long_sent) {
            event = EV_SHORT;
        } else {
            /* the long press has already been reported */
        }
    } else if (b->pressed && !b->long_sent) {
        b->held++;
        if (b->held >= LONG_SAMPLES) {
            b->long_sent = true;
            event = EV_LONG;
        }
    } else {
        /* released, or already reported */
    }
    return event;
}

int main(void)
{
    button_t b = { false, 0u, 0u, false };
    int c;

    while ((c = getchar()) != EOF) {
        if (c == '0' || c == '1') {
            event_t event = button_step(&b, c == '1');

            if (event == EV_SHORT) {
                printf("short\n");
            } else if (event == EV_LONG) {
                printf("long\n");
            } else {
                /* nothing happened */
            }
        }
    }
    return 0;
}
---tests
stdin: 000 111 000
stdout:
short
===
stdin: 0101 1011 1111 0 11 000 1 000
stdout:
short
===
stdin: 111 1111111111 1111 000 111 000
stdout:
long
short
===
stdin: 111 1111111 000
stdout:
short
===
stdin: 111 1111111 00 1 00 1 000
stdout:
long
---hint
Сначала решите, засчитан ли переход: `differs` дошёл до трёх. Если нет, а кнопка нажата — увеличьте `held`. Отсчёты с дребезгом во время нажатия тоже считаются.
````
