---
id: des-2-5
title: Обратные вызовы и наблюдатель
summary: Обратный вызов с контекстом, наблюдатель — источник событий и список подписчиков, подписка и отписка, отписка во время рассылки, долгие и рекурсивные обработчики, служба таймеров, когда наблюдатель вреден.
sources: «Design Patterns for Embedded Systems in C», гл. 3.5 («Observer Pattern») и 3.4 («Mediator Pattern»); Preschern C. «Fluent C» (2022), гл. 6 (Dynamic Interface)
---

## Кто кого знает

Датчик температуры обновил значение. Об этом должны узнать дисплей, регулятор и журнал. Если датчик вызывает их сам — `display_update(t); regulator_update(t); log_value(t);` — модуль датчика зависит от всех трёх, и каждый новый потребитель требует правки датчика.

**Наблюдатель** (*observer*) переворачивает зависимость: источник хранит список **подписчиков** — пар «функция и контекст» — и при событии вызывает всех по списку. Источник не знает, кто они; подписчики знают только интерфейс источника.

## Источник и подписчики

```c
#include <stdio.h>
#include <stddef.h>

#define MAX_OBSERVERS 4

typedef void (*observer_fn)(void *ctx, int value);

typedef struct {
    observer_fn fn[MAX_OBSERVERS];
    void *ctx[MAX_OBSERVERS];
} subject_t;

/* Returns the slot number or -1 if the list is full. */
static int subject_attach(subject_t *s, observer_fn fn, void *ctx)
{
    for (int i = 0; i < MAX_OBSERVERS; i++) {
        if (s->fn[i] == NULL) {
            s->fn[i] = fn;
            s->ctx[i] = ctx;
            return i;
        }
    }
    return -1;
}

static void subject_notify(const subject_t *s, int value)
{
    for (int i = 0; i < MAX_OBSERVERS; i++) {
        if (s->fn[i] != NULL) {
            s->fn[i](s->ctx[i], value);
        }
    }
}

/* --- three observers that know nothing about each other */
static void display(void *ctx, int t)
{
    printf("  display: %s %d C\n", (const char *)ctx, t);
}

typedef struct {
    int setpoint;
    int heating;
} regulator_t;

static void regulate(void *ctx, int t)
{
    regulator_t *r = ctx;

    r->heating = t < r->setpoint;
    printf("  regulator: heater %s\n", r->heating ? "on" : "off");
}

static void track_max(void *ctx, int t)
{
    int *max = ctx;

    if (t > *max) {
        *max = t;
    }
}

int main(void)
{
    subject_t sensor = { { NULL }, { NULL } };
    regulator_t reg = { 21, 0 };
    int max = -100;

    subject_attach(&sensor, display, "kitchen");
    subject_attach(&sensor, regulate, &reg);
    subject_attach(&sensor, track_max, &max);
    for (int t = 19; t <= 23; t += 2) {
        printf("t = %d\n", t);
        subject_notify(&sensor, t);
    }
    printf("max %d\n", max);
    return 0;
}
```

В прошивке список подписчиков обычно **статический** (массив фиксированного размера) — без кучи и с известным худшим временем рассылки.

## Ловушки

- **Отписка во время рассылки.** Подписчик в своём обработчике отписывается — а рассылка как раз идёт по массиву. Если отписка сдвигает элементы, следующий подписчик будет пропущен. Безопасно — только помечать место пустым (`fn = NULL`), а уплотнять, если вообще нужно, вне рассылки.
- **Подписка во время рассылки.** Новый подписчик может получить текущее событие, а может и нет, — это надо решить и записать в договоре.
- **Долгий обработчик.** Рассылка идёт в контексте источника. Если источник — прерывание, обработчики тоже выполняются в прерывании (урок [Прерывания](#/l/emb-2-3)): они должны быть короткими. Длинную работу ставят в очередь.
- **Рекурсия.** Обработчик меняет значение источника — и запускает новую рассылку изнутри старой. Либо это запрещено договором, либо источник проверяет флаг «рассылка идёт».
- **Висячий подписчик.** Объект уничтожили, а он остался в списке: следующее событие вызовет функцию с освобождённым контекстом. Уничтожение подписчика начинается с отписки.

## Служба таймеров

Частое применение обратных вызовов в прошивке — **программные таймеры**: «через 500 мс вызови эту функцию», «каждые 100 мс вызывай ту». Служба держит таблицу таймеров, а системный тик (урок [Время и главный цикл](#/l/emb-2-6)) проверяет сроки:

```c norun
int timer_start(uint32_t ms, bool periodic, void (*fn)(void *ctx), void *ctx);   /* id or -1 */
void timer_stop(int id);
void timers_tick(uint32_t now);                     /* called every millisecond */
```

Обработчик таймера может запустить новый таймер — так строят цепочки действий без автомата. Поэтому в `timers_tick` таблицу обходят так, чтобы новый таймер не сработал в том же тике по ошибке.

## Когда наблюдатель вреден

Связи через подписку не видны в коде: чтобы понять, что случится при изменении температуры, нужно найти все места, где на неё подписались. Когда подписчиков два и они не меняются, прямой вызов честнее. Наблюдатель окупается, когда потребители появляются и исчезают, или когда источник — библиотечный модуль, который не должен знать о программе.

Если подписчики начинают влиять друг на друга, их связывают через **посредника** (*mediator*): один модуль получает события от всех и решает, кого и как вызвать.

```quiz
? Что хранит источник событий для каждого подписчика?
+ функцию и её контекст
- копию подписчика
- только имя подписчика

? Подписчик отписывается внутри своего обработчика. Как безопасно отписать во время рассылки?
+ пометить место пустым, не сдвигая массив
- сдвинуть остальных подписчиков к началу
- запретить рассылку

? Источник — обработчик прерывания. Какими должны быть обработчики подписчиков?
+ короткими; долгую работу ставят в очередь
- любыми
- рекурсивными

? С чего начинается уничтожение объекта-подписчика?
+ с отписки
- с free
- с рассылки события
```

## Упражнения

````task
id: des-ex-2-9
title: Упражнение D2-9. Подписка и отписка
---
Источник событий на 4 подписчика. Напишите:

- `int subject_attach(subject_t *s, observer_fn fn, void *ctx)` — занять первое свободное место, вернуть его номер или −1;
- `void subject_detach(subject_t *s, int id)` — освободить место (неверный номер или пустое место — ничего);
- `void subject_notify(subject_t *s, int value)` — вызвать подписчиков по порядку мест. Подписчик может отписаться **внутри** своего обработчика — остальные при этом не должны пропускаться. Тот, кто подписался во время рассылки, получает события со следующей рассылки.

Подписчики и сценарий — в `main`; ввод — значения событий.
---starter
#include <stdio.h>
#include <stdbool.h>

#define MAX_OBSERVERS 4

typedef void (*observer_fn)(void *ctx, int value);

typedef struct {
    observer_fn fn[MAX_OBSERVERS];
    void *ctx[MAX_OBSERVERS];
    bool fresh[MAX_OBSERVERS];          /* attached during the current notify */
} subject_t;

int subject_attach(subject_t *s, observer_fn fn, void *ctx)
{
    return -1;
}

void subject_detach(subject_t *s, int id)
{
}

void subject_notify(subject_t *s, int value)
{
}

/* ---- the scenario */
static subject_t events;

typedef struct {
    const char *name;
    int left;                           /* how many events it still wants */
    int id;
} counted_t;

static void printer(void *ctx, int v)
{
    printf("  %s got %d\n", (const char *)ctx, v);
}

static void limited(void *ctx, int v)
{
    counted_t *c = ctx;

    printf("  %s got %d\n", c->name, v);
    if (--c->left == 0) {
        subject_detach(&events, c->id);
        printf("  %s left\n", c->name);
    }
}

static void recruiter(void *ctx, int v)
{
    (void)ctx;
    if (v < 0) {
        int id = subject_attach(&events, printer, "late");

        printf("  recruiter attached late as %d\n", id);
    }
}

int main(void)
{
    counted_t two = { "two", 2, -1 };
    int v;

    two.id = subject_attach(&events, limited, &two);
    printf("first: %d\n", subject_attach(&events, printer, "first"));
    printf("recruiter: %d\n", subject_attach(&events, recruiter, NULL));
    while (scanf("%d", &v) == 1) {
        printf("event %d\n", v);
        subject_notify(&events, v);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define MAX_OBSERVERS 4

typedef void (*observer_fn)(void *ctx, int value);

typedef struct {
    observer_fn fn[MAX_OBSERVERS];
    void *ctx[MAX_OBSERVERS];
    bool fresh[MAX_OBSERVERS];          /* attached during the current notify */
} subject_t;

int subject_attach(subject_t *s, observer_fn fn, void *ctx)
{
    for (int i = 0; i < MAX_OBSERVERS; i++) {
        if (s->fn[i] == NULL) {
            s->fn[i] = fn;
            s->ctx[i] = ctx;
            s->fresh[i] = true;         /* will not see an event that is already being sent */
            return i;
        }
    }
    return -1;
}

void subject_detach(subject_t *s, int id)
{
    if (id >= 0 && id < MAX_OBSERVERS) {
        s->fn[id] = NULL;               /* only mark: notify may be walking the array */
        s->ctx[id] = NULL;
    }
}

void subject_notify(subject_t *s, int value)
{
    for (int i = 0; i < MAX_OBSERVERS; i++) {
        s->fresh[i] = false;            /* everyone attached before now gets this event */
    }
    for (int i = 0; i < MAX_OBSERVERS; i++) {
        if (s->fn[i] != NULL && !s->fresh[i]) {
            s->fn[i](s->ctx[i], value);
        }
    }
}

/* ---- the scenario */
static subject_t events;

typedef struct {
    const char *name;
    int left;                           /* how many events it still wants */
    int id;
} counted_t;

static void printer(void *ctx, int v)
{
    printf("  %s got %d\n", (const char *)ctx, v);
}

static void limited(void *ctx, int v)
{
    counted_t *c = ctx;

    printf("  %s got %d\n", c->name, v);
    if (--c->left == 0) {
        subject_detach(&events, c->id);
        printf("  %s left\n", c->name);
    }
}

static void recruiter(void *ctx, int v)
{
    (void)ctx;
    if (v < 0) {
        int id = subject_attach(&events, printer, "late");

        printf("  recruiter attached late as %d\n", id);
    }
}

int main(void)
{
    counted_t two = { "two", 2, -1 };
    int v;

    two.id = subject_attach(&events, limited, &two);
    printf("first: %d\n", subject_attach(&events, printer, "first"));
    printf("recruiter: %d\n", subject_attach(&events, recruiter, NULL));
    while (scanf("%d", &v) == 1) {
        printf("event %d\n", v);
        subject_notify(&events, v);
    }
    return 0;
}
---tests
stdin: 1 2 -3 4
stdout:
first: 1
recruiter: 2
event 1
  two got 1
  first got 1
event 2
  two got 2
  two left
  first got 2
event -3
  first got -3
  recruiter attached late as 0
event 4
  late got 4
  first got 4
===
stdin: -1 -2 5
stdout:
first: 1
recruiter: 2
event -1
  two got -1
  first got -1
  recruiter attached late as 3
event -2
  two got -2
  two left
  first got -2
  recruiter attached late as 0
  late got -2
event 5
  late got 5
  first got 5
  late got 5
---hint
Отписка только обнуляет место. Чтобы новый подписчик не получил текущее событие, отметьте его флагом `fresh`, а в начале рассылки сбросьте флаги у всех, кто уже был.
````

````task
id: des-ex-2-10
title: Упражнение D2-10. Программные таймеры
---
Служба на 4 таймера. Напишите:

- `int timer_start(unsigned now, unsigned ms, bool periodic, timer_fn fn, void *ctx)` — первое свободное место, срок `now + ms` (`ms` ≥ 1), номер или −1;
- `void timer_stop(int id)`;
- `void timers_tick(unsigned now)` — для каждого места по порядку: если таймер был запущен **до** этого тика и срок наступил (срок ≤ `now`), вызвать `fn(ctx, now)`; периодический перезапустить на `now + ms`, одиночный освободить (до вызова обработчика — он может занять место снова).

Сценарий — в `main`: ввод `время_конца` и таймеры `ms тип имя` (`p` — периодический, `o` — одиночный, `c` — одиночный, который при срабатывании запускает одиночный на 5 мс с тем же именем и `+`).
---starter
#include <stdio.h>
#include <stdbool.h>
#include <string.h>

#define TIMERS 4

typedef void (*timer_fn)(void *ctx, unsigned now);

typedef struct {
    bool used;
    bool periodic;
    unsigned ms, due, started;
    timer_fn fn;
    void *ctx;
} soft_timer_t;

static soft_timer_t timers[TIMERS];

int timer_start(unsigned now, unsigned ms, bool periodic, timer_fn fn, void *ctx)
{
    return -1;
}

void timer_stop(int id)
{
}

void timers_tick(unsigned now)
{
}

/* ---- the scenario */
static char names[8][16];

static void say(void *ctx, unsigned now)
{
    printf("%u: %s\n", now, (const char *)ctx);
}

static void chain(void *ctx, unsigned now)
{
    char *name = ctx;

    printf("%u: %s, next in 5\n", now, name);
    strcat(name, "+");
    if (timer_start(now, 5, false, say, name) < 0) {
        printf("%u: no free timer\n", now);
    }
}

int main(void)
{
    unsigned end, ms;
    char type;
    int n = 0;

    if (scanf("%u", &end) != 1) {
        return 1;
    }
    while (n < 8 && scanf("%u %c %14s", &ms, &type, names[n]) == 3) {
        int id = timer_start(0, ms, type == 'p', type == 'c' ? chain : say, names[n]);

        printf("start %s: %d\n", names[n], id);
        n++;
    }
    for (unsigned now = 1; now <= end; now++) {
        timers_tick(now);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <string.h>

#define TIMERS 4

typedef void (*timer_fn)(void *ctx, unsigned now);

typedef struct {
    bool used;
    bool periodic;
    unsigned ms, due, started;
    timer_fn fn;
    void *ctx;
} soft_timer_t;

static soft_timer_t timers[TIMERS];

int timer_start(unsigned now, unsigned ms, bool periodic, timer_fn fn, void *ctx)
{
    if (ms == 0 || fn == NULL) {
        return -1;
    }
    for (int i = 0; i < TIMERS; i++) {
        if (!timers[i].used) {
            timers[i].used = true;
            timers[i].periodic = periodic;
            timers[i].ms = ms;
            timers[i].due = now + ms;
            timers[i].started = now;
            timers[i].fn = fn;
            timers[i].ctx = ctx;
            return i;
        }
    }
    return -1;
}

void timer_stop(int id)
{
    if (id >= 0 && id < TIMERS) {
        timers[id].used = false;
    }
}

void timers_tick(unsigned now)
{
    for (int i = 0; i < TIMERS; i++) {
        soft_timer_t *t = &timers[i];

        if (t->used && t->started < now && t->due <= now) {
            timer_fn fn = t->fn;
            void *ctx = t->ctx;

            if (t->periodic) {
                t->due = now + t->ms;
            } else {
                t->used = false;        /* free before the call: the handler may start a timer here */
            }
            fn(ctx, now);
        }
    }
}

/* ---- the scenario */
static char names[8][16];

static void say(void *ctx, unsigned now)
{
    printf("%u: %s\n", now, (const char *)ctx);
}

static void chain(void *ctx, unsigned now)
{
    char *name = ctx;

    printf("%u: %s, next in 5\n", now, name);
    strcat(name, "+");
    if (timer_start(now, 5, false, say, name) < 0) {
        printf("%u: no free timer\n", now);
    }
}

int main(void)
{
    unsigned end, ms;
    char type;
    int n = 0;

    if (scanf("%u", &end) != 1) {
        return 1;
    }
    while (n < 8 && scanf("%u %c %14s", &ms, &type, names[n]) == 3) {
        int id = timer_start(0, ms, type == 'p', type == 'c' ? chain : say, names[n]);

        printf("start %s: %d\n", names[n], id);
        n++;
    }
    for (unsigned now = 1; now <= end; now++) {
        timers_tick(now);
    }
    return 0;
}
---tests
stdin: 20 7 p blink 3 c door 12 o beep
stdout:
start blink: 0
start door: 1
start beep: 2
3: door, next in 5
7: blink
8: door+
12: beep
14: blink
===
stdin: 10 1 o a 2 o b 3 o c 4 o d 5 o e
stdout:
start a: 0
start b: 1
start c: 2
start d: 3
start e: -1
1: a
2: b
3: c
4: d
---hint
Таймер, запущенный внутри обработчика в этом же тике, имеет `started == now` — проверка `started < now` не даст ему сработать сразу. Одиночный таймер освобождайте **до** вызова обработчика, сохранив функцию и контекст в локальных переменных.
````
