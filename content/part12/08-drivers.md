---
id: drivers-hal
title: Драйверы, слои и проверка на компьютере
summary: Слои прошивки, драйвер как модуль, один драйвер для нескольких устройств, HAL и перенос на другую плату, логика без регистров, подмена железа функциями, проверка модуля на компьютере.
sources: «Design Patterns for Embedded Systems in C», гл. 3.2 («Hardware Proxy Pattern»), 3.3 («Hardware Adapter Pattern»); King, гл. 19; Preschern «Fluent C»; Barr Group, правила 4.1–4.3
---

## Слои

Прошивку делят на слои. Каждый знает только о том, что **под ним**:

```text
application      what the device does: rules, states
drivers          button, LED, thermometer
HAL              pins, timer, serial port of THIS chip
registers        GPIO->OUT, UART->TXDATA
```

**HAL** (*hardware abstraction layer*) — единственное место, где упоминаются регистры. Сменили микросхему — переписали HAL, остальное осталось.

## Драйвер

Драйвер — модуль из урока [Модули](#/l/modules). Он переводит язык регистров на язык прибора: не «бит 5 регистра OUT», а «включить светодиод».

```c stdin="50 end\n"
//// main.c
#include "board.h"
#include "led.h"

int main(void)
{
    static const led_t power = { .pin = 2 };
    static const led_t alarm = { .pin = 7, .active_low = true };

    board_init();
    led_init(&power);
    led_init(&alarm);
    led_set(&power, true);
    for (;;) {
        for (int i = 0; i < 20; i++) {
            board_sleep();
        }
        led_set(&alarm, true);
        for (int i = 0; i < 5; i++) {
            board_sleep();
        }
        led_set(&alarm, false);
    }
}
//// led.h
#ifndef LED_H
#define LED_H

#include <stdbool.h>

typedef struct {
    unsigned pin;
    bool active_low;            /* the LED shines when the pin is 0 */
} led_t;

void led_init(const led_t *led);            /* the LED is off after this */
void led_set(const led_t *led, bool on);

#endif
//// led.c
#include "led.h"
#include "board.h"

void led_init(const led_t *led)
{
    led_set(led, false);
    GPIO->DIR |= 1u << led->pin;
}

void led_set(const led_t *led, bool on)
{
    uint32_t mask = 1u << led->pin;

    if (on != led->active_low) {
        GPIO->OUT |= mask;
    } else {
        GPIO->OUT &= ~mask;
    }
}
```

Описание светодиода — **данные** (`const`, лежат во флеше), код один на все. Что второй светодиод включается нулём, знает только его описание.

Порядок в `led_init` не случаен: сначала уровень, потом направление. Иначе светодиод мигнул бы при запуске.

## Логика отдельно от железа

Самая частая ошибка — смешать правила прибора с регистрами. Такой код нельзя проверить без платы. Разделите: **логика получает значения и возвращает решения**.

```c
#include <stdio.h>
#include <stdbool.h>

typedef struct {
    int low, high;              /* tenths of a degree */
    bool heating;
} thermostat_t;

/* Pure logic: no registers, no time. */
static bool thermostat_update(thermostat_t *t, int temperature)
{
    if (temperature <= t->low) {
        t->heating = true;
    } else if (temperature >= t->high) {
        t->heating = false;
    }
    return t->heating;
}

static int failures = 0;

#define CHECK(condition)                                        \
    do {                                                        \
        if (!(condition)) {                                     \
            printf("line %d: %s\n", __LINE__, #condition);      \
            failures++;                                         \
        }                                                       \
    } while (0)

int main(void)                          /* a test, runs on a computer */
{
    thermostat_t t = { .low = 200, .high = 220 };

    CHECK(!thermostat_update(&t, 210));
    CHECK(thermostat_update(&t, 200));
    CHECK(thermostat_update(&t, 219));      /* still heating */
    CHECK(!thermostat_update(&t, 220));
    CHECK(!thermostat_update(&t, 201));
    printf("%d failures\n", failures);
    return failures != 0;
}
```

Проверки занимают секунды, и их можно запускать после каждой правки. На плате остаётся проверить только тонкий слой, который читает и пишет регистры.

## Подмена железа

Если модулю нужно обращаться к железу самому, дайте ему **указатели на функции**. В приборе это настоящие драйверы, в проверке — подделки (*fakes*):

```c
#include <stdio.h>
#include <stdbool.h>
#include <stdint.h>

/* What the module needs from the world. */
typedef struct {
    bool (*read_button)(void);
    void (*set_led)(bool on);
    uint32_t (*now)(void);
} hal_t;

typedef struct {
    const hal_t *hal;
    uint32_t started;
    bool active;
} timed_light_t;

#define LIGHT_MS 100u

static void timed_light_poll(timed_light_t *t)
{
    if (t->hal->read_button()) {
        t->active = true;
        t->started = t->hal->now();
        t->hal->set_led(true);
    } else if (t->active && t->hal->now() - t->started >= LIGHT_MS) {
        t->active = false;
        t->hal->set_led(false);
    }
}

/* ---- the fake hardware */
static bool fake_button, fake_led;
static uint32_t fake_time;

static bool read_fake_button(void) { return fake_button; }
static void set_fake_led(bool on) { fake_led = on; }
static uint32_t get_fake_time(void) { return fake_time; }

int main(void)
{
    static const hal_t fake = { read_fake_button, set_fake_led, get_fake_time };
    timed_light_t light = { .hal = &fake };

    fake_button = true;
    timed_light_poll(&light);
    printf("%d ", fake_led);
    fake_button = false;
    fake_time = 99;
    timed_light_poll(&light);
    printf("%d ", fake_led);
    fake_time = 100;
    timed_light_poll(&light);
    printf("%d\n", fake_led);
    return 0;
}
```

Время тоже подменено: проверка «100 миллисекунд» выполняется мгновенно. Учебная плата этой части — тоже подделка, только на уровне регистров.

## Что дают слои

- логику проверяют на компьютере, без платы;
- новую плату поддерживают, меняя HAL;
- два человека работают, не мешая друг другу;
- ошибка быстро находится: ясно, в каком слое искать.

Цена — немного лишних вызовов. Короткие функции компилятор встроит сам.

> [!EMBEDDED]
> Проверки на компьютере (*unit tests*, *host tests*) запускают при каждой сборке. Популярные библиотеки для Си — Unity и CppUTest. Но часть ошибок видна только на плате: времена, прерывания, выравнивание, нехватка памяти.

```quiz
? В каком слое упоминаются регистры?
+ только в нижнем (HAL)
- в любом
- в логике прибора

? Почему описание светодиода — `const`?
+ оно не меняется и может лежать во флеш-памяти
- так быстрее
- `const` обязателен у структур

? Зачем `led_init` сначала задаёт уровень, а потом направление?
+ чтобы светодиод не мигнул при запуске
- иначе не скомпилируется
- порядок не важен

? Что такое подделка (fake)?
+ замена железа функциями для проверки
- неисправная плата
- пустой драйвер

? Что нужно изменить при переносе на другую микросхему?
+ HAL
- всё
- только `main`
```

## Практика

````task
id: button-driver
title: Драйвер кнопки
---
Напишите `button.h` и `button.c`:

- `button_t` — описание и состояние: `pin`, `active_low` и то, что нужно внутри;
- `void button_init(button_t *b)` — вывод становится входом, запоминается текущее состояние (нажатия не возникает);
- `bool button_pressed(button_t *b)` — «истина» **один раз** на нажатие;
- `bool button_released(button_t *b)` — то же для отпускания;
- `void button_poll(button_t *b)` — вызывается раз в миллисекунду; новое состояние принимается, если держится 3 вызова подряд.

`main.c` не меняйте.
---starter
//// main.c
#include "board.h"
#include "button.h"
#include <stdio.h>

int main(void)
{
    button_t a = { .pin = 0 };
    button_t b = { .pin = 1, .active_low = true };

    board_init();
    button_init(&a);
    button_init(&b);
    for (;;) {
        button_poll(&a);
        button_poll(&b);
        if (button_pressed(&a)) {
            printf("a pressed\n");
        }
        if (button_released(&a)) {
            printf("a released\n");
        }
        if (button_pressed(&b)) {
            GPIO->DIR |= 1u << 9;
            GPIO->OUT ^= 1u << 9;
        }
        board_sleep();
    }
}
//// button.h

//// button.c

---solution
//// main.c
#include "board.h"
#include "button.h"
#include <stdio.h>

int main(void)
{
    button_t a = { .pin = 0 };
    button_t b = { .pin = 1, .active_low = true };

    board_init();
    button_init(&a);
    button_init(&b);
    for (;;) {
        button_poll(&a);
        button_poll(&b);
        if (button_pressed(&a)) {
            printf("a pressed\n");
        }
        if (button_released(&a)) {
            printf("a released\n");
        }
        if (button_pressed(&b)) {
            GPIO->DIR |= 1u << 9;
            GPIO->OUT ^= 1u << 9;
        }
        board_sleep();
    }
}
//// button.h
#ifndef BUTTON_H
#define BUTTON_H

#include <stdbool.h>

typedef struct {
    unsigned pin;
    bool active_low;
    bool down;                  /* the accepted state */
    unsigned count;             /* polls with another state in a row */
    bool pressed_event;
    bool released_event;
} button_t;

void button_init(button_t *b);
void button_poll(button_t *b);          /* call it every millisecond */
bool button_pressed(button_t *b);       /* true once for every press */
bool button_released(button_t *b);

#endif
//// button.c
#include "button.h"
#include "board.h"

#define STABLE_POLLS 3u

static bool read_level(const button_t *b)
{
    return (((GPIO->IN >> b->pin) & 1u) != 0) != b->active_low;
}

static bool take(bool *event)
{
    bool value = *event;

    *event = false;
    return value;
}

void button_init(button_t *b)
{
    GPIO->DIR &= ~(1u << b->pin);
    b->down = read_level(b);
    b->count = 0;
    b->pressed_event = false;
    b->released_event = false;
}

void button_poll(button_t *b)
{
    if (read_level(b) == b->down) {
        b->count = 0;
        return;
    }
    b->count++;
    if (b->count == STABLE_POLLS) {
        b->count = 0;
        b->down = !b->down;
        if (b->down) {
            b->pressed_event = true;
        } else {
            b->released_event = true;
        }
    }
}

bool button_pressed(button_t *b)
{
    return take(&b->pressed_event);
}

bool button_released(button_t *b)
{
    return take(&b->released_event);
}
---rules
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У заголовка есть защита.
require /\bstatic\b/ Вспомогательные функции скрыты (`static`).
---tests
stdin: 0 pin 1 1\n5 pin 0 1\n6 pin 0 0\n8 pin 0 1\n20 pin 0 0\n30 pin 1 0\n40 pin 1 1\n50 pin 1 0\n70 end
stdout:
a pressed
a released
   32 ms  P9 = 1
   52 ms  P9 = 0
   70 ms  end
===
stdin: 0 pin 0 1\n0 pin 1 0\n10 pin 0 0\n20 pin 1 1\n40 end
stdout:
a released
   40 ms  end
---hint
Считайте опросы подряд, в которых уровень отличается от принятого. Дошли до трёх — состояние меняется и поднимается признак события.
````

````task
id: fake-hardware
title: Проверка с подделкой
---
Модуль `blinker` управляет светодиодом через функции, переданные в структуре `hal_t` (`set_led`, `now`). Напишите `void blinker_poll(blinker_t *b)`: мигает с периодом `on_ms` включено, `off_ms` выключено, начиная с включения при первом вызове; `count` раз (0 — бесконечно), после последнего выключения больше ничего не делает. Регистров и задержек в модуле нет.

`main` проверяет его с поддельными часами и печатает моменты переключений. Менять `main` нельзя. `set_led` вызывается только при изменении.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <stdint.h>

typedef struct {
    void (*set_led)(bool on);
    uint32_t (*now)(void);
} hal_t;

typedef struct {
    const hal_t *hal;
    uint32_t on_ms, off_ms;
    unsigned count;             /* 0 = forever */
    /* add what you need */
} blinker_t;

void blinker_poll(blinker_t *b)
{
}

static uint32_t fake_time;

static void set_fake_led(bool on)
{
    printf("%lu:%d ", (unsigned long)fake_time, on);
}

static uint32_t get_fake_time(void)
{
    return fake_time;
}

int main(void)
{
    static const hal_t hal = { set_fake_led, get_fake_time };
    unsigned on, off, count, step, end;

    while (scanf("%u %u %u %u %u", &on, &off, &count, &step, &end) == 5) {
        blinker_t b = { .hal = &hal, .on_ms = on, .off_ms = off, .count = count };

        for (fake_time = 0; fake_time <= end; fake_time += step) {
            blinker_poll(&b);
        }
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <stdint.h>

typedef struct {
    void (*set_led)(bool on);
    uint32_t (*now)(void);
} hal_t;

typedef struct {
    const hal_t *hal;
    uint32_t on_ms, off_ms;
    unsigned count;             /* 0 = forever */
    bool started;
    bool finished;
    bool on;
    uint32_t since;
    unsigned done;
} blinker_t;

static void switch_to(blinker_t *b, bool on)
{
    b->on = on;
    b->hal->set_led(on);
}

void blinker_poll(blinker_t *b)
{
    uint32_t now = b->hal->now();

    if (b->finished) {
        return;
    }
    if (!b->started) {
        b->started = true;
        b->since = now;
        switch_to(b, true);
        return;
    }
    if (b->on && now - b->since >= b->on_ms) {
        b->since += b->on_ms;
        switch_to(b, false);
        b->done++;
        b->finished = (b->count != 0 && b->done == b->count);
    } else if (!b->on && now - b->since >= b->off_ms) {
        b->since += b->off_ms;
        switch_to(b, true);
    }
}

static uint32_t fake_time;

static void set_fake_led(bool on)
{
    printf("%lu:%d ", (unsigned long)fake_time, on);
}

static uint32_t get_fake_time(void)
{
    return fake_time;
}

int main(void)
{
    static const hal_t hal = { set_fake_led, get_fake_time };
    unsigned on, off, count, step, end;

    while (scanf("%u %u %u %u %u", &on, &off, &count, &step, &end) == 5) {
        blinker_t b = { .hal = &hal, .on_ms = on, .off_ms = off, .count = count };

        for (fake_time = 0; fake_time <= end; fake_time += step) {
            blinker_poll(&b);
        }
        printf("\n");
    }
    return 0;
}
---rules
forbid /GPIO|board_sleep/ Модуль не обращается к регистрам.
require /->\s*now\s*\(\s*\)/ Время берётся через `hal`.
---tests
stdin: 10 20 2 5 200
stdout:
0:1 10:0 30:1 40:0
===
stdin: 5 5 0 5 30\n100 50 1 25 400
stdout:
0:1 5:0 10:1 15:0 20:1 25:0 30:1
0:1 100:0
===
stdin: 10 10 3 7 100
stdout:
0:1 14:0 21:1 35:0 42:1 56:0
---hint
Храните начало текущего состояния и прибавляйте к нему длительность: тогда опоздание вызова не сдвигает следующие моменты.
````
