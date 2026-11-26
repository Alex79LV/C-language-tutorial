---
id: emb-3-1
title: Отказы и безопасное состояние
summary: Надёжность и безопасность — не одно и то же, дефект, ошибка и отказ, опасность и риск, систематические и случайные отказы, безопасное состояние, обработка ошибок по уровням, утверждения в прошивке, причина сброса и ограничение перезапусков, журнал отказов.
sources: «Design Patterns for Embedded Systems in C», гл. 6.1; MISRA C:2012 Dir 4.1, 4.7, 4.14, Rule 17.7; IAR «C-STAT Static Analysis Guide»; Preschern «Fluent C» (обработка ошибок)
---

## Надёжность и безопасность

**Надёжность** — вероятность, что прибор выполнит работу. **Безопасность** — что он не причинит вреда. Это разные вещи:

- утюг, который отключается при каждом сомнении, безопасен, но ненадёжен;
- станок, который никогда не останавливается, надёжен, но может быть опасен.

Часто они спорят: ради безопасности приходится прекращать работу. Решает **анализ риска**: насколько тяжелы последствия и как часто они возможны. Для каждой опасности заранее записывают, что прибор обязан сделать и за какое время.

## Три слова

| Слово | Что значит | Пример |
|---|---|---|
| дефект (*fault*) | причина | перевёрнутый бит, забытая проверка |
| ошибка (*error*) | неверное состояние внутри | переменная вне диапазона |
| отказ (*failure*) | неверное поведение снаружи | нагреватель не выключился |

Дефект не обязан привести к отказу: ошибку можно **заметить** раньше. Вся эта часть — о том, как заметить.

Дефекты бывают двух родов, и лекарства разные:

- **систематические** — заложены в программе или схеме, повторяются при тех же условиях. Помогают правила кодирования, проверки, анализ;
- **случайные** — помеха, износ, частица. Помогают контроль данных, резервирование, самопроверка.

Копия той же программы на втором процессоре спасает от случайных отказов, но **не** от систематических: ошибка в ней та же.

## Безопасное состояние

Для каждого выхода решают, какое положение безопасно, и добиваются, чтобы прибор попадал в него **сам**:

- до настройки остального — при запуске;
- при любой неустранимой ошибке;
- при сбросе и пропадании питания (это уже дело схемы: подтяжки, реле).

У некоторых приборов безопасного «выключено» нет: аппарат дыхания или рулевое управление обязаны **продолжать**. Тогда нужен резервный канал — урок [Каналы и резервирование](#/l/emb-3-5).

## Что делать с ошибкой

Решение принимают на том уровне, где хватает знаний:

| Уровень | Ответ |
|---|---|
| функция | вернуть код ошибки, ничего не испортив |
| модуль | повторить, взять запасное значение, отметить в журнале |
| приложение | ограничить работу (*degraded mode*) или остановиться |
| система | безопасное состояние, сброс |

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { SENSOR_OK, SENSOR_NO_ANSWER, SENSOR_RANGE } sensor_status_t;
typedef enum { MODE_NORMAL, MODE_DEGRADED, MODE_SAFE } mode_t_;

#define RETRIES      2u
#define FAULT_LIMIT  3u

static const int16_t script[] = { 250, -1, 255, -1, -1, -1, -1, -1, -1, -1, -1, -1 };   /* -1: no answer */
static uint32_t position = 0u;

static sensor_status_t sensor_read(int16_t *value)
{
    sensor_status_t status = SENSOR_NO_ANSWER;

    if ((position < (sizeof script / sizeof script[0])) && (script[position] >= 0)) {
        *value = script[position];
        status = SENSOR_OK;
    }
    position++;
    return status;
}

/* The module level: several attempts before the fault is reported. */
static sensor_status_t sensor_read_retry(int16_t *value)
{
    sensor_status_t status = SENSOR_NO_ANSWER;

    for (uint32_t i = 0u; (i <= RETRIES) && (status != SENSOR_OK); i++) {
        status = sensor_read(value);
    }
    return status;
}

int main(void)
{
    mode_t_ mode = MODE_NORMAL;
    uint32_t faults = 0u;
    int16_t value = 0;

    while (mode != MODE_SAFE) {
        if (sensor_read_retry(&value) == SENSOR_OK) {
            faults = 0u;
            mode = MODE_NORMAL;
        } else {
            faults++;
            mode = (faults >= FAULT_LIMIT) ? MODE_SAFE : MODE_DEGRADED;
        }
        printf("mode %d, value %d, faults %u\n", (int)mode, (int)value, (unsigned)faults);
    }
    return 0;
}
```

Одиночный сбой съедает повтор, серия сбоев ограничивает работу, и только устойчивый отказ ведёт в безопасное состояние. MISRA C:2012 (Dir 4.7) требует проверять каждый код ошибки, а правило 17.7 — не отбрасывать результат функции молча.

## Утверждения

`assert` проверяет то, чего не может быть, если программа верна: это детектор **систематических** дефектов. В прошивке печатать некуда, поэтому свой обработчик переводит прибор в безопасное состояние и запоминает место:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

#define REQUIRE(condition)                              \
    do {                                                \
        if (!(condition)) {                             \
            fault_stop(__FILE__, (uint32_t)__LINE__);   \
        }                                               \
    } while (0)

static void outputs_safe(void)
{
    printf("heater off, valve closed\n");
}

static void fault_stop(const char *file, uint32_t line)
{
    outputs_safe();                         /* first the safe state, then the rest */
    printf("stopped: %s, line %u\n", file, (unsigned)line);
    exit(0);                                /* on the device: wait for the watchdog */
}

static uint32_t percent(uint32_t part, uint32_t whole)
{
    REQUIRE(whole != 0u);
    REQUIRE(part <= whole);
    return (part * 100u) / whole;
}

int main(void)
{
    printf("%u\n", (unsigned)percent(30u, 120u));
    printf("%u\n", (unsigned)percent(130u, 120u));
    return 0;
}
```

Отключать такие проверки в готовой прошивке не стоит: они защищают именно там. Порядок важен — **сначала** безопасные выходы.

## Причина сброса

После сброса прошивка первым делом узнаёт **почему** он случился: питание, кнопка, сторожевой таймер, просадка напряжения. Если сторожевой таймер срабатывает снова и снова, бесконечно перезапускаться нельзя: после нескольких попыток прибор остаётся в безопасном состоянии и ждёт человека.

Счётчик хранят в памяти, которую не обнуляют при запуске (урок [До main](#/l/emb-2-1)), и защищают контрольным словом.

> [!EMBEDDED]
> Требования к отказам записаны в стандартах: IEC 61508 (уровни SIL), ISO 26262 (ASIL), IEC 60730 (бытовые приборы), IEC 62304 (медицина). Чем выше уровень, тем больше обязательных мер из этой части и тем строже доказательства. Учебник знакомит с приёмами, но соответствия стандарту не заменяет.

```quiz
? Что такое ошибка (*error*) в этом уроке?
+ неверное состояние внутри программы
- причина неисправности
- видимый снаружи отказ

? От чего не спасёт вторая копия той же программы?
+ от систематического дефекта
- от перевёрнутого бита
- от отказа микросхемы

? Что делает обработчик утверждения первым?
+ приводит выходы в безопасное состояние
- печатает сообщение
- перезапускает процессор

? Зачем повторять чтение датчика?
+ чтобы одиночный сбой не считался отказом
- чтобы получить среднее
- чтобы занять время

? Что делать, если сторожевой таймер сбрасывает прибор раз за разом?
+ после нескольких попыток остаться в безопасном состоянии
- перезапускаться бесконечно
- отключить сторожевой таймер
```

## Упражнения

````task
id: emb-ex-3-1
title: Упражнение E3-1. Ограничение перезапусков
---
Память `noinit` сохраняется при сбросе: `magic`, `count`, `check` (`check` — это `~count`). Напишите `boot_action_t boot(reset_cause_t cause)`:

- если `magic` не равен `BOOT_MAGIC` или `check` не равен `~count`, память считается новой: счётчик 0;
- `RESET_POWER` — обнулить счётчик, вернуть `BOOT_NORMAL`;
- `RESET_WATCHDOG` — увеличить счётчик; если он стал больше 3, вернуть `BOOT_SAFE`, иначе `BOOT_NORMAL`;
- `RESET_BUTTON` — счётчик не менять; `BOOT_SAFE`, если он больше 3, иначе `BOOT_NORMAL`.

После работы `magic` и `check` верны. Команды: `p`, `w`, `b` — сбросы, `x` — испортить `count`.
---starter
#include <stdio.h>
#include <stdint.h>

#define BOOT_MAGIC 0x5AFEB007u
#define LIMIT      3u

typedef enum { RESET_POWER, RESET_WATCHDOG, RESET_BUTTON } reset_cause_t;
typedef enum { BOOT_NORMAL, BOOT_SAFE } boot_action_t;

static struct {
    uint32_t magic;
    uint32_t count;
    uint32_t check;
} noinit = { 0x12345678u, 999u, 5u };       /* garbage after the first power-on */

static boot_action_t boot(reset_cause_t cause)
{
    return BOOT_NORMAL;
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'x') {
            noinit.count ^= 0x10u;
        } else {
            boot_action_t a = boot((cmd == 'p') ? RESET_POWER : (cmd == 'w') ? RESET_WATCHDOG : RESET_BUTTON);

            printf("%s %u\n", (a == BOOT_SAFE) ? "safe" : "normal", (unsigned)noinit.count);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define BOOT_MAGIC 0x5AFEB007u
#define LIMIT      3u

typedef enum { RESET_POWER, RESET_WATCHDOG, RESET_BUTTON } reset_cause_t;
typedef enum { BOOT_NORMAL, BOOT_SAFE } boot_action_t;

static struct {
    uint32_t magic;
    uint32_t count;
    uint32_t check;
} noinit = { 0x12345678u, 999u, 5u };       /* garbage after the first power-on */

static boot_action_t boot(reset_cause_t cause)
{
    uint32_t count = 0u;

    if ((noinit.magic == BOOT_MAGIC) && (noinit.check == (uint32_t)~noinit.count)) {
        count = noinit.count;
    }
    if (cause == RESET_POWER) {
        count = 0u;
    } else if (cause == RESET_WATCHDOG) {
        count++;
    } else {
        /* the button: the counter stays */
    }
    noinit.magic = BOOT_MAGIC;
    noinit.count = count;
    noinit.check = (uint32_t)~count;
    return (count > LIMIT) ? BOOT_SAFE : BOOT_NORMAL;
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'x') {
            noinit.count ^= 0x10u;
        } else {
            boot_action_t a = boot((cmd == 'p') ? RESET_POWER : (cmd == 'w') ? RESET_WATCHDOG : RESET_BUTTON);

            printf("%s %u\n", (a == BOOT_SAFE) ? "safe" : "normal", (unsigned)noinit.count);
        }
    }
    return 0;
}
---tests
stdin: w w w w b p w
stdout:
normal 1
normal 2
normal 3
safe 4
safe 4
normal 0
normal 1
===
stdin: w w x w b x b
stdout:
normal 1
normal 2
normal 1
normal 1
normal 0
---hint
Сначала получите достоверный счётчик (или 0), потом измените его по причине сброса и в конце запишите все три поля.
````

````task
id: emb-ex-3-2
title: Упражнение E3-2. Журнал отказов
---
Журнал хранит последние 4 **разных** подряд идущих отказа: код, время первого и число повторений. Если код совпадает с последним записанным, увеличивается его счётчик (до 255 — дальше не растёт). Иначе добавляется запись; если места нет, вытесняется самая старая.

Функции: `void log_fault(uint8_t code, uint32_t time)` и `void log_print(void)` (от старых к новым: `код@время xN`; пустой журнал — `empty`). Команды: `f код время`, `p`.
---starter
#include <stdio.h>
#include <stdint.h>

#define LOG_SIZE 4u

static void log_fault(uint8_t code, uint32_t time)
{
}

static void log_print(void)
{
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        unsigned code, time;

        if ((cmd == 'f') && (scanf("%u %u", &code, &time) == 2)) {
            log_fault((uint8_t)code, (uint32_t)time);
        } else if (cmd == 'p') {
            log_print();
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define LOG_SIZE  4u
#define COUNT_MAX 255u

typedef struct {
    uint32_t time;
    uint8_t code;
    uint8_t count;
} log_entry_t;

static log_entry_t entries[LOG_SIZE];
static uint32_t first = 0u;             /* the oldest entry */
static uint32_t used = 0u;

static void log_fault(uint8_t code, uint32_t time)
{
    log_entry_t *last = &entries[(first + used + LOG_SIZE - 1u) % LOG_SIZE];

    if ((used > 0u) && (last->code == code)) {
        if (last->count < COUNT_MAX) {
            last->count++;
        }
    } else {
        if (used == LOG_SIZE) {
            first = (first + 1u) % LOG_SIZE;
            used--;
        }
        last = &entries[(first + used) % LOG_SIZE];
        last->code = code;
        last->time = time;
        last->count = 1u;
        used++;
    }
}

static void log_print(void)
{
    if (used == 0u) {
        printf("empty\n");
    } else {
        for (uint32_t i = 0u; i < used; i++) {
            const log_entry_t *e = &entries[(first + i) % LOG_SIZE];

            printf("%u@%u x%u%s", (unsigned)e->code, (unsigned)e->time, (unsigned)e->count, (i + 1u == used) ? "\n" : ", ");
        }
    }
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        unsigned code, time;

        if ((cmd == 'f') && (scanf("%u %u", &code, &time) == 2)) {
            log_fault((uint8_t)code, (uint32_t)time);
        } else if (cmd == 'p') {
            log_print();
        }
    }
    return 0;
}
---tests
stdin: p f 3 100 f 3 110 f 5 200 f 3 300 p
stdout:
empty
3@100 x2, 5@200 x1, 3@300 x1
===
stdin: f 1 10 f 2 20 f 3 30 f 4 40 f 5 50 p f 6 60 f 6 61 p
stdout:
2@20 x1, 3@30 x1, 4@40 x1, 5@50 x1
3@30 x1, 4@40 x1, 5@50 x1, 6@60 x2
---hint
Кольцевой массив: номер самой старой записи и число записей. Сравнивать нужно только с последней.
````
