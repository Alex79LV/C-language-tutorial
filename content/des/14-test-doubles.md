---
id: des-3-4
title: Двойники в тестах
summary: Модуль и его соседи, подмена при компоновке и через указатели на функции, заглушка, подделка, шпион и мок и чем они отличаются, поддельные часы, мок с ожиданиями и проверкой в конце, когда двойников слишком много.
sources: Grenning J. «Test Driven Development for Embedded C» (2011), гл. 7–10 («Introducing Test Doubles», «Spying on the Production Code», «Runtime-Bound Test Doubles», «The Mock Object»); «Design Patterns for Embedded Systems in C», гл. 3.2 («Hardware Proxy Pattern»)
---

## Соседи мешают

Модуль редко работает один: регулятор читает датчик, драйвер пишет в шину, планировщик смотрит на часы. В тесте настоящих соседей нет — нет платы, нет шины, а настоящие часы идут сами и делают тест непредсказуемым. Поэтому соседа заменяют **двойником** (*test double*): кодом с тем же интерфейсом, которым управляет тест.

## Как подменить

**При компоновке.** Модуль вызывает функции из `hal.h`. В прошивку собирают настоящий `hal.c`, в тест — `fake_hal.c` с теми же функциями. Код модуля не меняется вовсе:

```c
//// test_light.c
#include <stdio.h>
#include "light.h"
#include "fake_hal.h"

int main(void)
{
    fake_hal_set_sensor(500);           /* bright */
    light_update();
    printf("bright: led %d\n", fake_hal_led());
    fake_hal_set_sensor(40);            /* dark */
    light_update();
    printf("dark: led %d\n", fake_hal_led());
    printf("led writes: %d\n", fake_hal_led_writes());
    return 0;
}
//// light.h
#ifndef LIGHT_H
#define LIGHT_H

void light_update(void);                /* turns the lamp on when it is dark */

#endif
//// light.c
#include "light.h"
#include "hal.h"

#define DARK 100

void light_update(void)
{
    hal_led(hal_light_sensor() < DARK);
}
//// hal.h
#ifndef HAL_H
#define HAL_H

int hal_light_sensor(void);             /* 0..1023 */
void hal_led(int on);

#endif
//// fake_hal.h
#ifndef FAKE_HAL_H
#define FAKE_HAL_H

void fake_hal_set_sensor(int value);
int fake_hal_led(void);
int fake_hal_led_writes(void);

#endif
//// fake_hal.c
#include "hal.h"
#include "fake_hal.h"

/* The test double: the same functions as the real hal.c, controlled by the test. */
static int sensor, led, writes;

int hal_light_sensor(void) { return sensor; }
void hal_led(int on)       { led = on; writes++; }

void fake_hal_set_sensor(int value) { sensor = value; }
int fake_hal_led(void)              { return led; }
int fake_hal_led_writes(void)       { return writes; }
```

Плюс: в рабочем коде нет ни строчки для тестов. Минус: одна программа — один вариант соседа.

**При выполнении.** Модуль получает соседа указателем на функцию или таблицей (урок [Гибкий интерфейс](#/l/des-2-1)), тест передаёт двойника. Гибче — в одном тесте можно сменить двойника, — но интерфейс модуля усложняется.

**Препроцессором** (`#define hal_led fake_led`) подменять тоже можно, но это последний вариант: такой код трудно читать.

## Виды двойников

| Двойник | Что делает | Пример |
|---|---|---|
| заглушка (*stub*) | возвращает заданное тестом | датчик всегда отвечает 500 |
| подделка (*fake*) | упрощённая, но работающая реализация | флеш-память в массиве ОЗУ, часы, которые идут по команде теста |
| шпион (*spy*) | запоминает, как его вызывали | записывает каждое включение светодиода со временем |
| мок (*mock*) | заранее знает, каких вызовов ждать, и сам сообщает о несовпадении | драйвер дисплея должен записать три регистра именно в таком порядке |

Шпион и мок проверяют **вызовы**: что модуль сделал с соседом. Разница в том, кто сравнивает: со шпионом — тест после действия, мок — сам, во время вызова.

## Поддельные часы

Время — самый частый сосед, и самый неудобный: тест с `sleep` медленный и ненадёжный. Модуль берёт время только через функцию (`hal_now()`), а подделка возвращает переменную, которую двигает тест. Пять секунд работы проверяются за микросекунду, и всегда одинаково.

## Мок с ожиданиями

Мок нужен, когда важен **порядок** и **точные аргументы** вызовов: последовательность команд инициализации, протокол обмена. Тест сначала записывает ожидания, потом вызывает модуль, потом спрашивает мок, все ли ожидания исполнены:

```c norun
mock_expect_write(0x3C, 0x00, 0xAE);    /* display off */
mock_expect_write(0x3C, 0x81, 0x7F);    /* contrast */
mock_expect_write(0x3C, 0x00, 0xAF);    /* display on */

display_init();

CHECK(mock_verify());                   /* every expected call happened, nothing else */
```

## Когда двойников слишком много

Если для теста одного модуля нужно пять двойников, это сигнал о дизайне: модуль знает слишком много соседей. Его делят, а связи заменяют обратными вызовами. Ещё одна ловушка — тест, который проверяет каждый вызов моком: он ломается при любой переделке, даже правильной. Моки берут для протоколов, а для остального проверяют **результат** через подделки.

```quiz
? Чем шпион отличается от мока?
+ шпион записывает вызовы, а сравнивает тест; мок сравнивает сам во время вызова
- шпион возвращает данные, мок нет
- ничем

? Флеш-память в тесте реализована массивом в ОЗУ. Какой это двойник?
+ подделка (fake)
- шпион
- заглушка

? Как подменить соседа, не меняя рабочий код и не добавляя в него указателей?
+ собрать тест с другим файлом, где те же функции
- изменить заголовок модуля
- никак

? Для теста модуля нужны пять двойников. Что это значит?
+ модуль, вероятно, знает слишком много соседей
- тест написан правильно
- нужно больше моков
```

## Упражнения

````task
id: des-ex-3-7
title: Упражнение D3-7. Шпион и поддельные часы
---
Рабочий модуль `blink` готов: он мигает светодиодом через `hal_led(int on)` и берёт время у `hal_now()`. Напишите двойников:

- **поддельные часы**: `hal_now()` возвращает время, которое ставит тест функцией `fake_time_set(ms)`;
- **шпион**: `hal_led(on)` запоминает до 16 вызовов — время и состояние; `spy_count()`, `spy_time(i)`, `spy_state(i)`, `spy_reset()`.

Тест в `main` готов: он двигает часы и печатает, что записал шпион.
---starter
#include <stdio.h>
#include <stdbool.h>

/* ---- the neighbours the production code needs */
unsigned hal_now(void);
void hal_led(int on);

/* ---- production code: do not change */
static unsigned period, last;
static int state;

static void blink_start(unsigned ms)
{
    period = ms;
    last = hal_now();
    state = 1;
    hal_led(state);
}

static void blink_stop(void)
{
    period = 0;
    if (state) {
        state = 0;
        hal_led(state);
    }
}

static void blink_tick(void)
{
    if (period != 0 && hal_now() - last >= period) {
        last += period;
        state = !state;
        hal_led(state);
    }
}

/* ---- your doubles */
void fake_time_set(unsigned ms) { (void)ms; }
unsigned hal_now(void) { return 0; }
void hal_led(int on) { (void)on; }
int spy_count(void) { return 0; }
unsigned spy_time(int i) { (void)i; return 0; }
int spy_state(int i) { (void)i; return 0; }
void spy_reset(void) { }

/* ---- the test: do not change */
int main(void)
{
    unsigned ms, stop_at;

    if (scanf("%u %u", &ms, &stop_at) != 2) {
        return 1;
    }
    spy_reset();
    fake_time_set(1000);
    blink_start(ms);
    for (unsigned t = 1000; t <= 1000 + stop_at; t += 10) {
        fake_time_set(t);
        blink_tick();
    }
    blink_stop();
    printf("%d calls:", spy_count());
    for (int i = 0; i < spy_count(); i++) {
        printf(" %u:%s", spy_time(i), spy_state(i) ? "on" : "off");
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

/* ---- the neighbours the production code needs */
unsigned hal_now(void);
void hal_led(int on);

/* ---- production code: do not change */
static unsigned period, last;
static int state;

static void blink_start(unsigned ms)
{
    period = ms;
    last = hal_now();
    state = 1;
    hal_led(state);
}

static void blink_stop(void)
{
    period = 0;
    if (state) {
        state = 0;
        hal_led(state);
    }
}

static void blink_tick(void)
{
    if (period != 0 && hal_now() - last >= period) {
        last += period;
        state = !state;
        hal_led(state);
    }
}

/* ---- your doubles */
#define SPY_SIZE 16

static unsigned fake_now;               /* the fake clock: moves only when the test says so */
static unsigned spy_times[SPY_SIZE];
static int spy_states[SPY_SIZE];
static int spy_calls;

void fake_time_set(unsigned ms) { fake_now = ms; }
unsigned hal_now(void) { return fake_now; }

/* The spy: remembers how it was called. */
void hal_led(int on)
{
    if (spy_calls < SPY_SIZE) {
        spy_times[spy_calls] = fake_now;
        spy_states[spy_calls] = on;
        spy_calls++;
    }
}

int spy_count(void) { return spy_calls; }
unsigned spy_time(int i) { return (i >= 0 && i < spy_calls) ? spy_times[i] : 0; }
int spy_state(int i) { return (i >= 0 && i < spy_calls) ? spy_states[i] : 0; }
void spy_reset(void) { spy_calls = 0; }

/* ---- the test: do not change */
int main(void)
{
    unsigned ms, stop_at;

    if (scanf("%u %u", &ms, &stop_at) != 2) {
        return 1;
    }
    spy_reset();
    fake_time_set(1000);
    blink_start(ms);
    for (unsigned t = 1000; t <= 1000 + stop_at; t += 10) {
        fake_time_set(t);
        blink_tick();
    }
    blink_stop();
    printf("%d calls:", spy_count());
    for (int i = 0; i < spy_count(); i++) {
        printf(" %u:%s", spy_time(i), spy_state(i) ? "on" : "off");
    }
    printf("\n");
    return 0;
}
---tests
stdin: 50 200
stdout:
6 calls: 1000:on 1050:off 1100:on 1150:off 1200:on 1200:off
===
stdin: 300 250
stdout:
2 calls: 1000:on 1250:off
===
stdin: 15 60
stdout:
6 calls: 1000:on 1020:off 1030:on 1050:off 1060:on 1060:off
---hint
Часы — одна переменная, которую ставит `fake_time_set` и читает `hal_now`. Шпион записывает в массивы время (из тех же поддельных часов) и состояние, пока есть место.
````

````task
id: des-ex-3-8
title: Упражнение D3-8. Мок шины
---
Драйвер дисплея готов: `display_init()` пишет три регистра, `display_contrast(v)` пишет регистр контраста, только если значение изменилось. Напишите мок функции `i2c_write(addr, reg, value)`:

- `mock_reset()` — забыть ожидания и вызовы;
- `mock_expect(addr, reg, value)` — добавить ожидание (до 8);
- `i2c_write(...)` — сравнить со следующим ожиданием. Совпало — дальше. Не совпало — `  mock: call N: got AA/RR/VV, expected AA/RR/VV` (N с 1). Ожиданий больше нет — `  mock: unexpected AA/RR/VV`. Всегда вернуть 0;
- `bool mock_verify()` — для каждого неисполненного ожидания `  mock: missing AA/RR/VV`; вернуть `true`, если ошибок не было вовсе.

Числа — две шестнадцатеричные цифры. Тесты в `main` готовы.
---starter
#include <stdio.h>
#include <stdbool.h>

int i2c_write(int addr, int reg, int value);

/* ---- production: do not change */
#define DISPLAY 0x3C

static int contrast = -1;

static void display_init(void)
{
    i2c_write(DISPLAY, 0x00, 0xAE);     /* off */
    i2c_write(DISPLAY, 0x00, 0xA8);     /* multiplex */
    i2c_write(DISPLAY, 0x00, 0xAF);     /* on */
    contrast = -1;
}

static void display_contrast(int v)
{
    if (v != contrast) {
        i2c_write(DISPLAY, 0x81, v);
        contrast = v;
    }
}

/* ---- your mock */
void mock_reset(void) { }
void mock_expect(int addr, int reg, int value) { (void)addr; (void)reg; (void)value; }
int i2c_write(int addr, int reg, int value) { (void)addr; (void)reg; (void)value; return 0; }
bool mock_verify(void) { return false; }

/* ---- the tests: do not change */
int main(void)
{
    printf("init:\n");
    mock_reset();
    mock_expect(0x3C, 0x00, 0xAE);
    mock_expect(0x3C, 0x00, 0xA8);
    mock_expect(0x3C, 0x00, 0xAF);
    display_init();
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("contrast twice:\n");
    mock_reset();
    mock_expect(0x3C, 0x81, 0x40);
    display_contrast(0x40);
    display_contrast(0x40);
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("wrong expectations:\n");
    mock_reset();
    mock_expect(0x3C, 0x81, 0x7F);
    mock_expect(0x3C, 0x81, 0x10);
    display_contrast(0x20);
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("nothing expected:\n");
    mock_reset();
    display_contrast(0x30);
    printf("  %s\n", mock_verify() ? "pass" : "fail");
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int i2c_write(int addr, int reg, int value);

/* ---- production: do not change */
#define DISPLAY 0x3C

static int contrast = -1;

static void display_init(void)
{
    i2c_write(DISPLAY, 0x00, 0xAE);     /* off */
    i2c_write(DISPLAY, 0x00, 0xA8);     /* multiplex */
    i2c_write(DISPLAY, 0x00, 0xAF);     /* on */
    contrast = -1;
}

static void display_contrast(int v)
{
    if (v != contrast) {
        i2c_write(DISPLAY, 0x81, v);
        contrast = v;
    }
}

/* ---- your mock */
#define MOCK_MAX 8

typedef struct {
    int addr, reg, value;
} call_t;

static call_t expected[MOCK_MAX];
static int expected_count, next_call, errors;

void mock_reset(void)
{
    expected_count = 0;
    next_call = 0;
    errors = 0;
}

void mock_expect(int addr, int reg, int value)
{
    if (expected_count < MOCK_MAX) {
        call_t c = { addr, reg, value };

        expected[expected_count++] = c;
    }
}

int i2c_write(int addr, int reg, int value)
{
    if (next_call >= expected_count) {
        printf("  mock: unexpected %02X/%02X/%02X\n", addr, reg, value);
        errors++;
        return 0;
    }
    const call_t *e = &expected[next_call];

    if (e->addr != addr || e->reg != reg || e->value != value) {
        printf("  mock: call %d: got %02X/%02X/%02X, expected %02X/%02X/%02X\n",
               next_call + 1, addr, reg, value, e->addr, e->reg, e->value);
        errors++;
    }
    next_call++;                        /* the expectation is used up either way */
    return 0;
}

bool mock_verify(void)
{
    for (int i = next_call; i < expected_count; i++) {
        printf("  mock: missing %02X/%02X/%02X\n", expected[i].addr, expected[i].reg, expected[i].value);
        errors++;
    }
    return errors == 0;
}

/* ---- the tests: do not change */
int main(void)
{
    printf("init:\n");
    mock_reset();
    mock_expect(0x3C, 0x00, 0xAE);
    mock_expect(0x3C, 0x00, 0xA8);
    mock_expect(0x3C, 0x00, 0xAF);
    display_init();
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("contrast twice:\n");
    mock_reset();
    mock_expect(0x3C, 0x81, 0x40);
    display_contrast(0x40);
    display_contrast(0x40);
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("wrong expectations:\n");
    mock_reset();
    mock_expect(0x3C, 0x81, 0x7F);
    mock_expect(0x3C, 0x81, 0x10);
    display_contrast(0x20);
    printf("  %s\n", mock_verify() ? "pass" : "fail");

    printf("nothing expected:\n");
    mock_reset();
    display_contrast(0x30);
    printf("  %s\n", mock_verify() ? "pass" : "fail");
    return 0;
}
---tests
stdin: 
stdout:
init:
  pass
contrast twice:
  pass
wrong expectations:
  mock: call 1: got 3C/81/20, expected 3C/81/7F
  mock: missing 3C/81/10
  fail
nothing expected:
  mock: unexpected 3C/81/30
  fail
---hint
Мок хранит массив ожиданий и номер следующего вызова. Несовпавший вызов тоже «съедает» ожидание. Считайте ошибки: и несовпадения, и лишние вызовы, и пропущенные ожидания.
````
