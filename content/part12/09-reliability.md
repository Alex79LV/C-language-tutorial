---
id: firmware-reliability
title: Надёжность
summary: Сторожевой таймер и где его сбрасывать, отметки задач, проверка входных данных, безопасное состояние, контрольная сумма настроек и две копии, защита важных переменных, журнал ошибок, ограничение ожидания.
sources: «Design Patterns for Embedded Systems in C», гл. 6 («One's Complement Pattern», «CRC Pattern», «Smart Data Pattern»); MISRA C:2012, Dir 4.1, 4.7 и 4.14
---

## Прибор без присмотра

У прошивки нет пользователя, который нажмёт «закрыть программу». Она должна **сама** замечать беду и выходить из неё. Вопрос не «что, если всё хорошо», а «что, если»:

- датчик оборвался;
- по проводу пришла ерунда;
- программа зависла;
- питание пропало посреди записи настроек;
- помеха изменила бит в памяти.

## Сторожевой таймер

**Сторожевой таймер** (*watchdog*) перезапускает процессор, если программа долго не подаёт знак «я жива».

```c stdin="100 end\n"
#include "board.h"

int main(void)
{
    uint32_t now = 0;

    board_init();
    GPIO->DIR |= 1u << 2;
    WDT->LOAD = 20;                     /* ms */
    for (;;) {
        WDT->KEY = WDT_FEED;            /* I am alive */
        GPIO->OUT ^= 1u << 2;
        board_sleep();
        now++;
        if (now == 12) {                /* a bug: the program hangs */
            for (;;) {
                board_sleep();
            }
        }
    }
}
```

Плата сообщила `WATCHDOG RESET`: модель на этом останавливается, а настоящий микроконтроллер перезапустится.

Где сбрасывать:

- **в одном месте** главного цикла;
- **не** в обработчике таймера: он работает, даже когда главный цикл завис;
- **не** внутри циклов ожидания;
- только если **все** задачи отработали.

Последнее делают отметками: каждая задача ставит свой бит, цикл кормит сторожа, когда собраны все.

```c norun
alive |= TASK_SENSOR;                   /* every task sets its bit */
...
if (alive == ALL_TASKS) {
    alive = 0;
    WDT->KEY = WDT_FEED;
}
```

## Ожидание с пределом

Цикл «ждать, пока флаг» без предела — зависание, отложенное до первой неисправности:

```c
#include <stdio.h>
#include <stdbool.h>

typedef enum { READ_OK, READ_TIMEOUT } read_result_t;

static int polls_until_ready;

static bool sensor_ready(void)
{
    if (polls_until_ready > 0) {
        polls_until_ready--;
    }
    return polls_until_ready == 0;
}

static read_result_t sensor_read(int limit)
{
    while (!sensor_ready()) {
        if (limit == 0) {
            return READ_TIMEOUT;
        }
        limit--;                        /* board_sleep() on the board */
    }
    return READ_OK;
}

int main(void)
{
    polls_until_ready = 5;
    printf("%d\n", sensor_read(10) == READ_OK);
    polls_until_ready = 1000;
    printf("%d\n", sensor_read(10) == READ_TIMEOUT);
    return 0;
}
```

## Не верить входным данным

Всё, что пришло снаружи, проверяют **до** использования: длину, диапазон, контрольную сумму, порядок. MISRA C:2012 (Dir 4.14) так и требует: данные из внешних источников должны быть проверены.

И результат каждой функции, которая может не получиться, — тоже (Dir 4.7).

## Безопасное состояние

Для каждой ошибки решают заранее, что безопасно: нагреватель — выключить, клапан — закрыть, двигатель — остановить. В это состояние прибор попадает

- при запуске, **до** настройки всего остального;
- при ошибке, с которой нельзя справиться;
- после сброса сторожевым таймером.

`assert` в прошивке часто делает именно это: выключает выходы, запоминает место и ждёт сброса.

## Настройки

Запись во флеш может оборваться. Поэтому настройки хранят с **контрольной суммой**, в **двух копиях** с номером:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct {
    uint32_t number;            /* grows with every write */
    int32_t setpoint;
    uint32_t check;             /* always the last */
} settings_t;

static uint32_t checksum(const settings_t *s)
{
    const unsigned char *p = (const unsigned char *)s;
    uint32_t sum = 0xA5A5u;                         /* all zeros are not valid */

    for (size_t i = 0; i < offsetof(settings_t, check); i++) {
        sum = (sum << 1 | sum >> 31) ^ p[i];
    }
    return sum;
}

static bool is_valid(const settings_t *s)
{
    return s->check == checksum(s);
}

/* The newest valid copy or NULL. */
static const settings_t *choose(const settings_t *a, const settings_t *b)
{
    if (is_valid(a) && is_valid(b)) {
        return (a->number >= b->number) ? a : b;
    }
    if (is_valid(a)) {
        return a;
    }
    return is_valid(b) ? b : NULL;
}

int main(void)
{
    settings_t copy[2] = { { .number = 1, .setpoint = 200 }, { .number = 2, .setpoint = 215 } };
    const settings_t *s;

    copy[0].check = checksum(&copy[0]);
    copy[1].check = checksum(&copy[1]);
    s = choose(&copy[0], &copy[1]);
    printf("%ld\n", (long)s->setpoint);
    copy[1].setpoint = 999;                         /* the write was broken off */
    s = choose(&copy[0], &copy[1]);
    printf("%ld\n", (long)s->setpoint);
    return 0;
}
```

Пишут всегда в **старую** копию: если запись оборвётся, новая из прошлого раза цела. Нет ни одной верной — значения по умолчанию. CRC замечает больше ошибок, чем простая сумма, — см. [контрольные суммы](#/l/bits-2-3).

## Важные переменные

Переменную, от которой зависит безопасность, хранят **дважды**: саму и её инверсию. Не совпали — память испорчена.

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t value;
    uint32_t inverse;
} safe_u32_t;

static void safe_set(safe_u32_t *s, uint32_t x)
{
    s->value = x;
    s->inverse = ~x;
}

static bool safe_get(const safe_u32_t *s, uint32_t *x)
{
    *x = s->value;
    return s->value == (uint32_t)~s->inverse;
}

int main(void)
{
    safe_u32_t limit;
    uint32_t x;

    safe_set(&limit, 500);
    printf("%d ", safe_get(&limit, &x));
    limit.value ^= 1u << 9;                 /* a bit flips */
    printf("%d\n", safe_get(&limit, &x));
    return 0;
}
```

## Журнал

Последние ошибки с временем складывают в небольшой кольцевой буфер в области памяти, которую не обнуляют при запуске. После сброса по нему видно, что случилось. Про такую память — в уроке [До main](#/l/emb-2-1).

> [!EMBEDDED]
> Для приборов, где ошибка опасна для людей, действуют стандарты: IEC 61508 (общий), ISO 26262 (автомобили), IEC 62304 (медицина). Они требуют не только такого кода, но и доказательств: анализа, проверок, измерения покрытия. Язык при этом ограничивают — обычно MISRA C, вкладка Embedded.

```quiz
? Где сбрасывать сторожевой таймер?
+ в главном цикле, когда все задачи отработали
- в обработчике таймера
- в каждом цикле ожидания

? Зачем ожиданию предел?
+ чтобы неисправность не превратилась в зависание
- чтобы программа была короче
- чтобы сработало прерывание

? Почему контрольная сумма начинается не с нуля?
+ чтобы память из одних нулей не считалась верной
- так быстрее
- нуль запрещён

? В какую копию писать новые настройки?
+ в старую
- в новую
- в обе сразу

? Что такое безопасное состояние нагревателя?
+ выключен
- включён на малую мощность
- как было
```

## Практика

````task
id: watchdog-tasks
title: Отметки задач
---
Три задачи: `fast` (каждые 2 мс), `middle` (каждые 5 мс), `slow` (каждые 10 мс). Каждая после работы ставит свою отметку. Сторожевой таймер (`LOAD` = 25) сбрасывается, только когда собраны все три отметки; после этого отметки обнуляются. Задача `middle` «зависает» — перестаёт выполняться, — пока на входе 0 единица (остальные работают).

При каждом кормлении сторожа переключайте вывод 1.
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << 1;
    WDT->LOAD = 25;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define FAST   (1u << 0)
#define MIDDLE (1u << 1)
#define SLOW   (1u << 2)
#define ALL    (FAST | MIDDLE | SLOW)

static uint32_t alive = 0;

static void fast(void)
{
    alive |= FAST;
}

static void middle(void)
{
    if ((GPIO->IN & 1u) == 0) {
        alive |= MIDDLE;
    }
}

static void slow(void)
{
    alive |= SLOW;
}

int main(void)
{
    static const struct {
        void (*run)(void);
        uint32_t period;
    } tasks[] = { { fast, 2 }, { middle, 5 }, { slow, 10 } };
    uint32_t now = 0;

    board_init();
    GPIO->DIR |= 1u << 1;
    WDT->LOAD = 25;
    for (;;) {
        board_sleep();
        now++;
        for (size_t i = 0; i < sizeof tasks / sizeof tasks[0]; i++) {
            if (now % tasks[i].period == 0) {
                tasks[i].run();
            }
        }
        if (alive == ALL) {
            alive = 0;
            WDT->KEY = WDT_FEED;
            GPIO->OUT ^= 1u << 1;
        }
    }
}
---rules
forbid /WDT_FEED[\s\S]*WDT_FEED/ Сторож сбрасывается в одном месте.
---tests
stdin: 55 end
stdout:
    0 ms  P1 = 0
   10 ms  P1 = 1
   20 ms  P1 = 0
   30 ms  P1 = 1
   40 ms  P1 = 0
   50 ms  P1 = 1
   55 ms  end
===
stdin: 22 pin 0 1\n100 end
stdout:
    0 ms  P1 = 0
   10 ms  P1 = 1
   20 ms  P1 = 0
   46 ms  WATCHDOG RESET
===
stdin: 22 pin 0 1\n33 pin 0 0\n60 end
stdout:
    0 ms  P1 = 0
   10 ms  P1 = 1
   20 ms  P1 = 0
   35 ms  P1 = 1
   40 ms  P1 = 0
   50 ms  P1 = 1
   60 ms  P1 = 0
   60 ms  end
---hint
Отметки — биты одного числа. Сравните с маской «все» и сбросьте сторожа в единственном месте цикла.
````

````task
id: settings-storage
title: Хранилище настроек
---
Память — массив из двух копий по 8 байтов: номер (2 байта, младший первым), значение (4 байта, младший первым), контрольная сумма (2 байта, младший первым). Сумма: начальное значение `0x1234`, для каждого из первых шести байтов `sum = (sum << 1 | sum >> 15) ^ байт` в 16 битах.

Напишите:

- `bool storage_load(int32_t *value)` — самая новая верная копия; `false`, если верных нет;
- `void storage_save(int32_t value)` — записать в копию, которая **не** является самой новой верной (если верных нет — в копию 0), с номером на 1 больше (1, если верных нет).

Команды: `save v`, `load`, `break i b` (инвертировать байт `b` копии `i`), `dump`. `main` готов. Переполнение номера не рассматривается.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define COPY_SIZE 8

static uint8_t memory[2][COPY_SIZE];

bool storage_load(int32_t *value)
{
    return false;
}

void storage_save(int32_t value)
{
}

int main(void)
{
    char cmd[10];
    long v;
    int i, b;

    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "save") == 0 && scanf("%ld", &v) == 1) {
            storage_save((int32_t)v);
        } else if (strcmp(cmd, "load") == 0) {
            int32_t value;

            if (storage_load(&value)) {
                printf("%ld\n", (long)value);
            } else {
                printf("no settings\n");
            }
        } else if (strcmp(cmd, "break") == 0 && scanf("%d %d", &i, &b) == 2) {
            memory[i][b] ^= 0xFFu;
        } else if (strcmp(cmd, "dump") == 0) {
            for (i = 0; i < 2; i++) {
                for (b = 0; b < COPY_SIZE; b++) {
                    printf("%02X%c", memory[i][b], (b == COPY_SIZE - 1) ? '\n' : ' ');
                }
            }
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define COPY_SIZE 8
#define DATA_SIZE 6

static uint8_t memory[2][COPY_SIZE];

static uint16_t checksum(const uint8_t *p)
{
    uint16_t sum = 0x1234u;

    for (int i = 0; i < DATA_SIZE; i++) {
        sum = (uint16_t)((uint16_t)((sum << 1) | (sum >> 15)) ^ p[i]);
    }
    return sum;
}

static uint16_t get_u16(const uint8_t *p)
{
    return (uint16_t)(p[0] | (p[1] << 8));
}

static void put_u16(uint8_t *p, uint16_t x)
{
    p[0] = (uint8_t)(x & 0xFFu);
    p[1] = (uint8_t)(x >> 8);
}

static bool is_valid(int i)
{
    return get_u16(&memory[i][DATA_SIZE]) == checksum(memory[i]);
}

/* The number of the newest valid copy or -1. */
static int newest(void)
{
    bool a = is_valid(0), b = is_valid(1);

    if (a && b) {
        return (get_u16(memory[0]) >= get_u16(memory[1])) ? 0 : 1;
    }
    if (a) {
        return 0;
    }
    return b ? 1 : -1;
}

bool storage_load(int32_t *value)
{
    int i = newest();
    uint32_t x;

    if (i < 0) {
        return false;
    }
    x = get_u16(&memory[i][2]) | ((uint32_t)get_u16(&memory[i][4]) << 16);
    memcpy(value, &x, sizeof x);
    return true;
}

void storage_save(int32_t value)
{
    int old = newest();
    int i = (old == 0) ? 1 : 0;
    uint16_t number = (uint16_t)((old < 0) ? 1 : get_u16(memory[old]) + 1);
    uint32_t x = (uint32_t)value;

    put_u16(&memory[i][0], number);
    put_u16(&memory[i][2], (uint16_t)(x & 0xFFFFu));
    put_u16(&memory[i][4], (uint16_t)(x >> 16));
    put_u16(&memory[i][DATA_SIZE], checksum(memory[i]));
}

int main(void)
{
    char cmd[10];
    long v;
    int i, b;

    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "save") == 0 && scanf("%ld", &v) == 1) {
            storage_save((int32_t)v);
        } else if (strcmp(cmd, "load") == 0) {
            int32_t value;

            if (storage_load(&value)) {
                printf("%ld\n", (long)value);
            } else {
                printf("no settings\n");
            }
        } else if (strcmp(cmd, "break") == 0 && scanf("%d %d", &i, &b) == 2) {
            memory[i][b] ^= 0xFFu;
        } else if (strcmp(cmd, "dump") == 0) {
            for (i = 0; i < 2; i++) {
                for (b = 0; b < COPY_SIZE; b++) {
                    printf("%02X%c", memory[i][b], (b == COPY_SIZE - 1) ? '\n' : ' ');
                }
            }
        }
    }
    return 0;
}
---tests
stdin: load save 100 load save -5 load dump
stdout:
no settings
100
-5
01 00 64 00 00 00 04 8E
02 00 FB FF FF FF 61 88
===
stdin: save 10 save 20 save 30 break 0 3 load break 1 7 load save 7 load
stdout:
20
no settings
7
===
stdin: save 1 save 2 break 1 0 load save 3 load break 0 2 load
stdout:
1
3
3
---hint
Сначала напишите «номер самой новой верной копии или −1»: и загрузка, и сохранение строятся на ней. Сдвиг 16-битной суммы приводите к `uint16_t`.
````
