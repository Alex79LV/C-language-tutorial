---
id: des-3-2
title: Варианты без #ifdef
summary: Как появляется «ад #ifdef», избежать вариантов стандартной функцией, вынести платформенный вызов в отдельную функцию, одна функция — одно условие, слой абстракции с одним интерфейсом, отдельный файл на вариант, выбор варианта при сборке и при выполнении.
sources: Preschern C. «Fluent C» (2022), гл. 9 («Escaping #ifdef Hell»: Avoid Variants, Isolated Primitives, Atomic Primitives, Abstraction Layer, Split Variant Implementations); Тарасов А. «Си для встраиваемых систем» (2019), «Библиотеки МК» (слой аппаратной абстракции HAL)
---

## Как это начинается

Программа должна работать на Windows и Linux, на двух платах, с отладочной печатью и без. Самое быстрое — поставить `#ifdef` прямо там, где различие (урок [Условная компиляция](#/l/conditional-compilation)):

```c norun
int settings_save(const settings_t *s)
{
#ifdef _WIN32
    HANDLE f = CreateFileA(SETTINGS_PATH, ...);
#else
    int f = open(SETTINGS_PATH, O_WRONLY | O_CREAT, 0644);
#endif
#ifdef DEBUG
    printf("saving %d bytes\n", (int)sizeof *s);
#endif
#if defined(BOARD_V2) && !defined(NO_CRC)
    s->crc = crc16(s, offsetof(settings_t, crc));
#endif
    ...
}
```

Через год вариантов десять, условия вложены, и никто не знает, какие сочетания вообще компилируются: в каждой сборке видна лишь одна ветвь, остальные могут годами содержать ошибки. Код **читается** только с карандашом. Это и называют «адом `#ifdef`».

Выход — шаг за шагом собрать различия в одном месте.

## Избежать вариантов

Самый дешёвый шаг: проверить, нужен ли вариант вообще (*avoid variants*). Часто на разных платформах есть **стандартная** функция с тем же смыслом: `fopen` вместо `CreateFile` и `open`, `memcpy` вместо самописного копирования под каждый процессор, `<stdint.h>` вместо `#ifdef` с размерами типов. Стандартная библиотека и есть готовый слой абстракции.

## Вынести примитив

Если варианта не избежать, платформенный код выносят в **отдельную функцию** с платформенно-независимым именем (*isolated primitives*). Сам алгоритм больше не видит различий:

```c
#include <stdio.h>

#define PLATFORM_SIMULATOR                  /* chosen by the build */

/* ---- primitives: the only place that knows the platform */
static void led_write(int on)
{
#ifdef PLATFORM_SIMULATOR
    printf("[LED %s]", on ? "on" : "off");
#else
    GPIO->OUT = on ? (GPIO->OUT | LED_PIN) : (GPIO->OUT & ~LED_PIN);
#endif
}

static void delay_ticks(int n)
{
#ifdef PLATFORM_SIMULATOR
    printf(" ~%d~ ", n);
#else
    timer_wait(n);
#endif
}

/* ---- the logic: no #ifdef at all */
static void blink_code(int code)
{
    for (int i = 0; i < code; i++) {
        led_write(1);
        delay_ticks(2);
        led_write(0);
        delay_ticks(1);
    }
    printf("\n");
}

int main(void)
{
    blink_code(3);
    return 0;
}
```

Правило *atomic primitives*: в функции-примитиве **одно** условие и ничего больше. Если в примитиве начали появляться вложенные `#ifdef` — его делят на два примитива.

## Слой абстракции

Примитивы собирают в модуль с одним заголовком — **слой абстракции** (*abstraction layer*): `os.h` с `os_sleep`, `os_time`, `os_file_open`; `hal.h` с `hal_led`, `hal_uart_send`. Остальная программа включает только его. Так устроены HAL у производителей микроконтроллеров, SDL для игр, слой переносимости FreeRTOS (`port.c`).

## Отдельный файл на вариант

Последний шаг — убрать `#ifdef` и из слоя: на каждый вариант — **свой файл** реализации (*split variant implementations*), а выбирает система сборки:

```text
os/os.h            one interface
os/os_windows.c    built only for Windows
os/os_posix.c      built only for Linux and macOS
os/os_sim.c        built for tests on the computer
```

```text
# Makefile: the variant is chosen here, not in the code
ifeq ($(TARGET),windows)
  SRC += os/os_windows.c
else
  SRC += os/os_posix.c
endif
```

В каждом файле — обычный код без условий, который можно читать и проверять. А отдельный файл для тестов на компьютере даёт двойников (урок [Двойники](#/l/des-3-4)) почти даром.

## Выбор при выполнении

Иногда вариант известен только при запуске: какая плата подключена, какой датчик ответил на шине. Тогда слой абстракции — **таблица функций** (урок [Гибкий интерфейс](#/l/des-2-1)), и программа выбирает таблицу по найденному устройству:

```c
#include <stdio.h>
#include <string.h>

typedef struct {
    const char *name;
    int (*read_raw)(void);
    int (*to_celsius)(int raw);
} temp_sensor_t;

static int a_read(void) { return 412; }
static int a_conv(int raw) { return raw / 16; }
static int b_read(void) { return 2750; }
static int b_conv(int raw) { return (raw - 2730) / 1; }

static const temp_sensor_t sensors[] = {
    { "TMP-A", a_read, a_conv },
    { "TMP-B", b_read, b_conv },
};

/* Returns the table for the detected sensor or NULL. */
static const temp_sensor_t *detect(const char *id)
{
    for (size_t i = 0; i < sizeof sensors / sizeof sensors[0]; i++) {
        if (strcmp(sensors[i].name, id) == 0) {
            return &sensors[i];
        }
    }
    return NULL;
}

int main(void)
{
    const char *found[] = { "TMP-B", "TMP-A", "XYZ" };

    for (int i = 0; i < 3; i++) {
        const temp_sensor_t *s = detect(found[i]);

        if (s == NULL) {
            printf("%s: unknown sensor\n", found[i]);
        } else {
            printf("%s: %d C\n", s->name, s->to_celsius(s->read_raw()));
        }
    }
    return 0;
}
```

| Когда известен вариант | Чем выбирают |
|---|---|
| никогда не нужен | стандартной функцией |
| при сборке | отдельным файлом реализации |
| при выполнении | таблицей функций |
| `#ifdef` в логике | никогда |

```quiz
? Что делают первым, встретив платформенное различие?
+ ищут стандартную функцию, которая подходит везде
- ставят #ifdef
- пишут отдельную программу

? Сколько условий должно быть в функции-примитиве?
= 1

? Вариант зависит от того, какой датчик ответил на шине. Чем его выбирают?
+ таблицей функций при выполнении
- #ifdef
- отдельным файлом при сборке

? Почему код с множеством #ifdef опасен?
+ в каждой сборке компилируется только одна ветвь, остальные не проверяются
- он медленнее работает
- препроцессор не понимает вложенных условий
```

## Упражнения

````task
id: des-ex-3-3
title: Упражнение D3-3. Слой абстракции
---
Приложение сохраняет значение на одной из двух «платформ», которая выбирается при выполнении. Опишите две таблицы `platform_t`:

- `ram_platform` — пишет в массив из 4 ячеек: `write` в ячейку `0…3` сохраняет и возвращает 0, другой номер — −1; `read` возвращает сохранённое (или −1 для неверного номера); имя `"ram"`;
- `log_platform` — ничего не хранит: `write` печатает `  log: slot N = V` и возвращает 0, `read` возвращает −1; имя `"log"`.

Функция `app_save` готова и пользуется только таблицей. Условной компиляции быть не должно. Ввод: `платформа ячейка значение`.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    const char *name;
    int (*write)(int slot, int value);
    int (*read)(int slot);
} platform_t;

/* Write ram_platform and log_platform here. */
static const platform_t ram_platform = { "ram", NULL, NULL };
static const platform_t log_platform = { "log", NULL, NULL };

/* ---- the application: knows only platform_t */
static void app_save(const platform_t *p, int slot, int value)
{
    if (p->write == NULL || p->read == NULL) {
        printf("%s: not implemented\n", p->name);
        return;
    }
    int rc = p->write(slot, value);

    printf("%s: write %d -> %s, read back %d\n", p->name, slot, rc == 0 ? "ok" : "error", p->read(slot));
}

int main(void)
{
    char name[8];
    int slot, value;

    while (scanf("%7s %d %d", name, &slot, &value) == 3) {
        app_save(strcmp(name, "ram") == 0 ? &ram_platform : &log_platform, slot, value);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct {
    const char *name;
    int (*write)(int slot, int value);
    int (*read)(int slot);
} platform_t;

/* ---- variant 1: memory */
static int ram_cells[4];

static int ram_write(int slot, int value)
{
    if (slot < 0 || slot >= 4) {
        return -1;
    }
    ram_cells[slot] = value;
    return 0;
}

static int ram_read(int slot)
{
    return (slot >= 0 && slot < 4) ? ram_cells[slot] : -1;
}

/* ---- variant 2: only a log */
static int log_write(int slot, int value)
{
    printf("  log: slot %d = %d\n", slot, value);
    return 0;
}

static int log_read(int slot)
{
    (void)slot;
    return -1;
}

static const platform_t ram_platform = { "ram", ram_write, ram_read };
static const platform_t log_platform = { "log", log_write, log_read };

/* ---- the application: knows only platform_t */
static void app_save(const platform_t *p, int slot, int value)
{
    if (p->write == NULL || p->read == NULL) {
        printf("%s: not implemented\n", p->name);
        return;
    }
    int rc = p->write(slot, value);

    printf("%s: write %d -> %s, read back %d\n", p->name, slot, rc == 0 ? "ok" : "error", p->read(slot));
}

int main(void)
{
    char name[8];
    int slot, value;

    while (scanf("%7s %d %d", name, &slot, &value) == 3) {
        app_save(strcmp(name, "ram") == 0 ? &ram_platform : &log_platform, slot, value);
    }
    return 0;
}
---rules
forbid /#\s*(if|ifdef|ifndef|elif)\b/ Варианты выбираются таблицей, без условной компиляции.
---tests
stdin: ram 1 50 log 1 60 ram 1 70 ram 9 1 log 2 5
stdout:
ram: write 1 -> ok, read back 50
  log: slot 1 = 60
log: write 1 -> ok, read back -1
ram: write 1 -> ok, read back 70
ram: write 9 -> error, read back -1
  log: slot 2 = 5
log: write 2 -> ok, read back -1
---hint
Для каждой платформы — две `static` функции и таблица с их адресами. Номер ячейки проверяйте до записи в массив.
````

````task
id: des-ex-3-4
title: Упражнение D3-4. Одно условие на функцию
---
Функция `frame_finish` собрана из вложенных `#ifdef`: контрольная сумма бывает простой суммой или CRC-8, а отладочная печать включается отдельно. Перепишите так, чтобы:

- `#if` встречалось **ровно два раза**: одно выбирает функцию `frame_check` (CRC-8 при `USE_CRC == 1`, иначе сумма), другое — макрос `TRACE`;
- `frame_finish` не содержала условий: она вызывает `frame_check` и `TRACE`.

CRC-8: многочлен 0x07, начальное значение 0, старший бит первым. Настройки заданы в начале файла и не меняются.
---starter
#include <stdio.h>
#include <stdint.h>

#define USE_CRC  1
#define TRACE_ON 1

/* Rewrite this function: two #if in the whole file, none inside frame_finish. */
static uint8_t frame_finish(const uint8_t *data, int len)
{
    uint8_t check = 0;
#if TRACE_ON
    printf("  trace: %d bytes\n", len);
#endif
    for (int i = 0; i < len; i++) {
#if USE_CRC == 1
        check ^= data[i];
        for (int b = 0; b < 8; b++) {
#if TRACE_ON
            if (b == 0 && i == 0) {
                printf("  trace: crc\n");
            }
#endif
            check = (check & 0x80u) ? (uint8_t)((check << 1) ^ 0x07u) : (uint8_t)(check << 1);
        }
#else
        check = (uint8_t)(check + data[i]);
#endif
    }
#if TRACE_ON
    printf("  trace: check %02X\n", (unsigned)check);
#endif
    return check;
}

int main(void)
{
    uint8_t data[32];
    unsigned b;
    int n = 0;

    while (n < 32 && scanf("%x", &b) == 1) {
        data[n++] = (uint8_t)b;
    }
    printf("check: %02X\n", (unsigned)frame_finish(data, n));
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define USE_CRC  1
#define TRACE_ON 1

/* One condition: the debug channel. */
#if TRACE_ON
#define TRACE(...) printf("  trace: " __VA_ARGS__)
#else
#define TRACE(...) ((void)0)
#endif

/* One condition: which check the product uses. */
#if USE_CRC == 1
static uint8_t frame_check(const uint8_t *data, int len)
{
    uint8_t crc = 0;

    TRACE("crc\n");
    for (int i = 0; i < len; i++) {
        crc ^= data[i];
        for (int b = 0; b < 8; b++) {
            crc = (crc & 0x80u) ? (uint8_t)((crc << 1) ^ 0x07u) : (uint8_t)(crc << 1);
        }
    }
    return crc;
}
#else
static uint8_t frame_check(const uint8_t *data, int len)
{
    uint8_t sum = 0;

    for (int i = 0; i < len; i++) {
        sum = (uint8_t)(sum + data[i]);
    }
    return sum;
}
#endif

/* No conditions here any more. */
static uint8_t frame_finish(const uint8_t *data, int len)
{
    TRACE("%d bytes\n", len);
    uint8_t check = frame_check(data, len);

    TRACE("check %02X\n", (unsigned)check);
    return check;
}

int main(void)
{
    uint8_t data[32];
    unsigned b;
    int n = 0;

    while (n < 32 && scanf("%x", &b) == 1) {
        data[n++] = (uint8_t)b;
    }
    printf("check: %02X\n", (unsigned)frame_finish(data, n));
    return 0;
}
---rules
forbid /#\s*if[\s\S]*#\s*if[\s\S]*#\s*if/ Условий #if (и #ifdef) должно быть ровно два.
require /#\s*if[\s\S]*#\s*if/ Оставьте два условия: выбор проверки и отладочная печать.
forbid /frame_finish[^{]*\{[^}]*#/ Внутри frame_finish условий нет.
---tests
stdin: 31 32 33 34 35 36 37 38 39
stdout:
  trace: 9 bytes
  trace: crc
  trace: check F4
check: F4
===
stdin: 00 FF
stdout:
  trace: 2 bytes
  trace: crc
  trace: check F3
check: F3
---hint
Отладочная печать — макрос `TRACE(...)`: при включённой печати он раскрывается в `printf`, иначе в `((void)0)`. Проверка — две версии `frame_check` в ветвях одного `#if`.
````
