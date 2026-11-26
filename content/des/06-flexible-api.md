---
id: des-2-1
title: Гибкий интерфейс
summary: Заголовок как договор и что в него не класть, ручка — непрозрачный указатель на объект, интерфейс из указателей на функции с контекстом, один вызов с параметром-режимом против нескольких функций, как интерфейс переживает изменения.
sources: Preschern C. «Fluent C» (2022), гл. 6 («Flexible APIs»: Header Files, Handle, Dynamic Interface, Function Control); «Design Patterns for Embedded Systems in C», гл. 3.3 («Hardware Adapter Pattern»)
---

## Интерфейс дороже реализации

Реализацию модуля можно переписать за вечер. Интерфейс — заголовок — переписать трудно: его вызывают десятки мест, а если модуль — библиотека, то чужой код, который вы даже не видите. Поэтому интерфейс проектируют так, чтобы он **не менялся**, когда меняется всё остальное.

## Что класть в заголовок

Заголовок — это то, что модуль **обещает** (урок [Модули](#/l/modules)). В нём только то, без чего вызывающий не обойдётся (*header files*):

- объявления функций с комментарием-договором: что делает, что значит каждый параметр, кто владеет памятью, какие ошибки;
- типы, которые вызывающий создаёт или получает;
- константы, нужные для вызова.

Не место в заголовке: поля структур, которые вызывающему не нужны, внутренние функции, глобальные переменные, `#include` того, что нужно только реализации. Всё, что попало в заголовок, вызывающий **начнёт использовать** — и это уже нельзя будет изменить.

## Ручка

Объекту нужно состояние, но показывать его поля нельзя. Модуль отдаёт **ручку** (*handle*) — указатель на неполный тип: вызывающий хранит его и передаёт обратно, но заглянуть внутрь не может. Поля можно менять как угодно, вызывающий код даже не перекомпилируется.

```c
//// main.c
#include <stdio.h>
#include "meter.h"

int main(void)
{
    meter_t *water = meter_create("water", 3);
    meter_t *power = meter_create("power", 1);

    if (water == NULL || power == NULL) {
        return 1;
    }
    meter_pulse(water);
    meter_pulse(water);
    meter_pulse(power);
    meter_print(water);
    meter_print(power);
    meter_destroy(water);
    meter_destroy(power);
    return 0;
}
//// meter.h
#ifndef METER_H
#define METER_H

typedef struct meter meter_t;          /* the fields are hidden in meter.c */

/* Returns a new meter; NULL if there is no memory. Free it with meter_destroy. */
meter_t *meter_create(const char *name, int units_per_pulse);
void meter_destroy(meter_t *m);         /* NULL is fine */
void meter_pulse(meter_t *m);
void meter_print(const meter_t *m);

#endif
//// meter.c
#include "meter.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct meter {
    char name[16];
    int per_pulse;
    long total;
};

meter_t *meter_create(const char *name, int units_per_pulse)
{
    meter_t *m = malloc(sizeof *m);

    if (m != NULL) {
        strncpy(m->name, name, sizeof m->name - 1);
        m->name[sizeof m->name - 1] = '\0';
        m->per_pulse = units_per_pulse;
        m->total = 0;
    }
    return m;
}

void meter_destroy(meter_t *m)
{
    free(m);
}

void meter_pulse(meter_t *m)
{
    m->total += m->per_pulse;
}

void meter_print(const meter_t *m)
{
    printf("%s: %ld\n", m->name, m->total);
}
```

Цена ручки: объект живёт в куче (или в пуле модуля — тогда `create` берёт свободный элемент статического массива), а каждое обращение к полю идёт через функцию.

## Интерфейс из указателей на функции

Иногда модуль должен вызывать **чужой** код: куда писать отчёт, как сравнивать элементы, как отправлять байт. Вместо `#ifdef` на каждый случай модуль принимает структуру указателей на функции (*dynamic interface*, урок [Указатели на функции](#/l/ptr-3-3)). Обязательный спутник — указатель **контекста** `void *`: через него функция получает свои данные, не трогая глобальных переменных.

```c
#include <stdio.h>
#include <ctype.h>

typedef struct {
    void (*put)(void *ctx, char c);     /* where the characters go */
    void *ctx;                          /* passed back to put untouched */
} sink_t;

/* The module knows nothing about the destination. */
static void report(const sink_t *out, const char *text)
{
    for (const char *p = text; *p != '\0'; p++) {
        out->put(out->ctx, *p);
    }
}

static void put_console(void *ctx, char c)
{
    (void)ctx;
    putchar(c);
}

typedef struct {
    int letters, lines;
} counts_t;

static void put_counter(void *ctx, char c)
{
    counts_t *n = ctx;

    n->letters += isalpha((unsigned char)c) != 0;
    n->lines += (c == '\n');
}

int main(void)
{
    counts_t n = { 0, 0 };
    sink_t console = { put_console, NULL };
    sink_t counter = { put_counter, &n };
    const char *text = "Pump 1: on\nPump 2: off\n";

    report(&console, text);
    report(&counter, text);
    printf("%d letters, %d lines\n", n.letters, n.lines);
    return 0;
}
```

Так устроены `qsort` (функция сравнения), драйверы над подменяемой шиной (урок [Шины I2C и SPI](#/l/emb-4-2)) и двойники в тестах (часть 3 этого трека).

## Один вызов с режимом

Похожие действия можно сделать **несколькими функциями** или **одной с параметром-режимом** (*function control*): `led_on`, `led_off`, `led_blink` или `led_set(LED_BLINK)`. Одна функция с режимом удобна, когда режимы равноправны и их число будет расти: новый режим — новое значение перечисления, интерфейс не меняется. Несколько функций лучше, когда у режимов разные параметры: `led_blink(period)` и `led_on()` в одну функцию влезут только с бессмысленными аргументами.

Флаги-биты позволяют комбинировать режимы: `open_file(name, OPEN_READ | OPEN_CREATE)`.

## Как интерфейс переживает изменения

- Новая возможность — **новая** функция, старая остаётся (может вызывать новую с параметрами по умолчанию).
- Параметр, который может понадобиться, лучше добавить сразу в виде структуры настроек: в неё потом добавляют поля, а вызов не меняется.
- Функции нельзя переименовывать и менять им смысл: всё старое должно работать как раньше.

```quiz
? Чем хороша ручка (указатель на неполный тип)?
+ поля можно менять, не трогая вызывающий код
- объект занимает меньше памяти
- не нужен malloc

? Зачем рядом с указателем на функцию передают void *ctx?
+ чтобы функция получила свои данные без глобальных переменных
- для проверки типа
- так требует стандарт

? У `led_on()` и `led_blink(period)` разные параметры. Что лучше?
+ две функции
- одна функция с режимом и неиспользуемым параметром
- глобальная переменная с режимом
```

## Упражнения

````task
id: des-ex-2-1
title: Упражнение D2-1. Секундомер за ручкой
---
Заголовок `stopwatch.h` и программа готовы. Напишите `stopwatch.c`: секундомер копит время между `start` и `stop`, повторный `start` без `stop` ничего не меняет, `stop` без `start` — тоже. Время задаёт вызывающий (миллисекунды). Объектов может быть сколько угодно.

Ввод: команды `new имя`, `start имя время`, `stop имя время`, `show имя время` (показывает накопленное, включая идущий сейчас отрезок).
---starter
//// main.c
#include <stdio.h>
#include <string.h>
#include "stopwatch.h"

int main(void)
{
    stopwatch_t *sw[8];
    char names[8][16], cmd[8], name[16];
    unsigned long t;
    int n = 0;

    while (scanf("%7s %15s", cmd, name) == 2) {
        int k = -1;

        for (int i = 0; i < n; i++) {
            if (strcmp(names[i], name) == 0) {
                k = i;
            }
        }
        if (strcmp(cmd, "new") == 0 && k < 0 && n < 8) {
            sw[n] = stopwatch_create();
            if (sw[n] != NULL) {
                strcpy(names[n++], name);
            }
        } else if (k >= 0 && scanf("%lu", &t) == 1) {
            if (strcmp(cmd, "start") == 0) {
                stopwatch_start(sw[k], t);
            } else if (strcmp(cmd, "stop") == 0) {
                stopwatch_stop(sw[k], t);
            } else {
                printf("%s: %lu ms%s\n", name, stopwatch_elapsed(sw[k], t),
                       stopwatch_running(sw[k]) ? " (running)" : "");
            }
        }
    }
    for (int i = 0; i < n; i++) {
        stopwatch_destroy(sw[i]);
    }
    return 0;
}
//// stopwatch.h
#ifndef STOPWATCH_H
#define STOPWATCH_H

#include <stdbool.h>

typedef struct stopwatch stopwatch_t;

stopwatch_t *stopwatch_create(void);                    /* stopped, 0 ms; NULL: no memory */
void stopwatch_destroy(stopwatch_t *sw);                /* NULL is fine */
void stopwatch_start(stopwatch_t *sw, unsigned long now);
void stopwatch_stop(stopwatch_t *sw, unsigned long now);
unsigned long stopwatch_elapsed(const stopwatch_t *sw, unsigned long now);
bool stopwatch_running(const stopwatch_t *sw);

#endif
//// stopwatch.c
#include "stopwatch.h"
#include <stdlib.h>

---solution
//// main.c
#include <stdio.h>
#include <string.h>
#include "stopwatch.h"

int main(void)
{
    stopwatch_t *sw[8];
    char names[8][16], cmd[8], name[16];
    unsigned long t;
    int n = 0;

    while (scanf("%7s %15s", cmd, name) == 2) {
        int k = -1;

        for (int i = 0; i < n; i++) {
            if (strcmp(names[i], name) == 0) {
                k = i;
            }
        }
        if (strcmp(cmd, "new") == 0 && k < 0 && n < 8) {
            sw[n] = stopwatch_create();
            if (sw[n] != NULL) {
                strcpy(names[n++], name);
            }
        } else if (k >= 0 && scanf("%lu", &t) == 1) {
            if (strcmp(cmd, "start") == 0) {
                stopwatch_start(sw[k], t);
            } else if (strcmp(cmd, "stop") == 0) {
                stopwatch_stop(sw[k], t);
            } else {
                printf("%s: %lu ms%s\n", name, stopwatch_elapsed(sw[k], t),
                       stopwatch_running(sw[k]) ? " (running)" : "");
            }
        }
    }
    for (int i = 0; i < n; i++) {
        stopwatch_destroy(sw[i]);
    }
    return 0;
}
//// stopwatch.h
#ifndef STOPWATCH_H
#define STOPWATCH_H

#include <stdbool.h>

typedef struct stopwatch stopwatch_t;

stopwatch_t *stopwatch_create(void);                    /* stopped, 0 ms; NULL: no memory */
void stopwatch_destroy(stopwatch_t *sw);                /* NULL is fine */
void stopwatch_start(stopwatch_t *sw, unsigned long now);
void stopwatch_stop(stopwatch_t *sw, unsigned long now);
unsigned long stopwatch_elapsed(const stopwatch_t *sw, unsigned long now);
bool stopwatch_running(const stopwatch_t *sw);

#endif
//// stopwatch.c
#include "stopwatch.h"
#include <stdlib.h>

struct stopwatch {
    unsigned long total;                /* finished intervals */
    unsigned long started;              /* when the current interval began */
    bool running;
};

stopwatch_t *stopwatch_create(void)
{
    stopwatch_t *sw = malloc(sizeof *sw);

    if (sw != NULL) {
        sw->total = 0;
        sw->started = 0;
        sw->running = false;
    }
    return sw;
}

void stopwatch_destroy(stopwatch_t *sw)
{
    free(sw);
}

void stopwatch_start(stopwatch_t *sw, unsigned long now)
{
    if (!sw->running) {
        sw->started = now;
        sw->running = true;
    }
}

void stopwatch_stop(stopwatch_t *sw, unsigned long now)
{
    if (sw->running) {
        sw->total += now - sw->started;
        sw->running = false;
    }
}

unsigned long stopwatch_elapsed(const stopwatch_t *sw, unsigned long now)
{
    return sw->total + (sw->running ? now - sw->started : 0);
}

bool stopwatch_running(const stopwatch_t *sw)
{
    return sw->running;
}
---tests
stdin: new a new b start a 100 show a 150 start a 160 stop a 300 start b 200 show b 260 start a 1000 show a 1100 stop b 400 stop b 500 show b 900
stdout:
a: 50 ms (running)
b: 60 ms (running)
a: 300 ms (running)
b: 200 ms
---hint
В структуре — накопленное время, момент начала текущего отрезка и признак «идёт». `elapsed` добавляет к накопленному идущий отрезок, не меняя объект.
````

````task
id: des-ex-2-2
title: Упражнение D2-2. Куда писать отчёт
---
Функция `report` пишет текст через интерфейс `sink_t` и ничего не знает о получателе. Напишите два получателя:

- `sink_t upper_sink(void)` — печатает символы, переводя буквы в заглавные;
- `sink_t buffer_sink(text_buffer_t *b)` — складывает символы в буфер `b` (до `sizeof b->text − 1` символов, остальное отбрасывает, считая отброшенные в `b->lost`), перевод строки кладёт как `|`, строка всегда закончена `'\0'`.

Глобальных переменных не заводите: данные получателя — через `ctx`.
---starter
#include <stdio.h>
#include <ctype.h>

typedef struct {
    void (*put)(void *ctx, char c);
    void *ctx;
} sink_t;

typedef struct {
    char text[16];
    int used, lost;
} text_buffer_t;

static void report(const sink_t *out, const char *name, int value)
{
    char line[48];

    snprintf(line, sizeof line, "%s = %d\n", name, value);
    for (const char *p = line; *p != '\0'; p++) {
        out->put(out->ctx, *p);
    }
}

sink_t upper_sink(void)
{
    sink_t s = { NULL, NULL };

    return s;
}

sink_t buffer_sink(text_buffer_t *b)
{
    sink_t s = { NULL, NULL };

    (void)b;
    return s;
}

int main(void)
{
    char name[32];
    int value;
    text_buffer_t buffer = { "", 0, 0 };
    sink_t upper = upper_sink(), keep = buffer_sink(&buffer);

    while (scanf("%31s %d", name, &value) == 2) {
        report(&upper, name, value);
        report(&keep, name, value);
    }
    printf("buffer: [%s], lost %d\n", buffer.text, buffer.lost);
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

typedef struct {
    void (*put)(void *ctx, char c);
    void *ctx;
} sink_t;

typedef struct {
    char text[16];
    int used, lost;
} text_buffer_t;

static void report(const sink_t *out, const char *name, int value)
{
    char line[48];

    snprintf(line, sizeof line, "%s = %d\n", name, value);
    for (const char *p = line; *p != '\0'; p++) {
        out->put(out->ctx, *p);
    }
}

static void put_upper(void *ctx, char c)
{
    (void)ctx;
    putchar(toupper((unsigned char)c));
}

static void put_buffer(void *ctx, char c)
{
    text_buffer_t *b = ctx;

    if (b->used < (int)sizeof b->text - 1) {
        b->text[b->used++] = (c == '\n') ? '|' : c;
        b->text[b->used] = '\0';
    } else {
        b->lost++;
    }
}

sink_t upper_sink(void)
{
    sink_t s = { put_upper, NULL };

    return s;
}

sink_t buffer_sink(text_buffer_t *b)
{
    sink_t s = { put_buffer, b };

    return s;
}

int main(void)
{
    char name[32];
    int value;
    text_buffer_t buffer = { "", 0, 0 };
    sink_t upper = upper_sink(), keep = buffer_sink(&buffer);

    while (scanf("%31s %d", name, &value) == 2) {
        report(&upper, name, value);
        report(&keep, name, value);
    }
    printf("buffer: [%s], lost %d\n", buffer.text, buffer.lost);
    return 0;
}
---rules
forbid /(^|\n)static\s+(text_buffer_t|int|char)\b/ Данные получателя передаются через ctx, без глобальных переменных.
---tests
stdin: speed 40
stdout:
SPEED = 40
buffer: [speed = 40|], lost 0
===
stdin: pump 1 valve -7 level 300
stdout:
PUMP = 1
VALVE = -7
LEVEL = 300
buffer: [pump = 1|valve ], lost 17
---hint
Получатель — пара: функция и контекст. Для буфера контекстом служит сам `text_buffer_t *`, функция приводит `void *` обратно к нему. Перевод строки в буфере замените на `|`, чтобы буфер печатался в одну строку.
````
