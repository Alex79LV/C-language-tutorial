---
id: emb-3-4
title: Самопроверка
summary: Проверки при запуске и во время работы, контрольная сумма прошивки, проверка ОЗУ маршем, канарейка стека, сверка регистров, правдоподобие датчиков и обратная связь выходов, распределение проверок по времени, что делать при неудаче.
sources: IAR «Linker and Library Tools» (xlink), «Checksum calculation by the linker», «Stack usage analysis»; IAR «C/C++ Compiler User Guide for 8051», «Checksum calculation for verifying image integrity»; IAR «Debugging Guide», «Monitoring stack usage»; «Design Patterns for Embedded Systems in C», гл. 6.1
---

## Два вида

| | При запуске | Во время работы |
|---|---|---|
| время | можно потратить | только крохи |
| портить содержимое памяти | можно | нельзя |
| что проверяют | флеш, ОЗУ, сторож, датчики | то же по частям, стек, регистры |

Порядок при запуске: процессор → ОЗУ → флеш → периферия. Пока память не проверена, полагаться на неё нельзя, поэтому самый первый тест ОЗУ пишут на ассемблере и без стека.

## Контрольная сумма прошивки

Содержимое флеша может измениться от старения или прерванного обновления. Компоновщик умеет посчитать CRC образа и положить её в конец; прошивка считает то же и сравнивает. У IAR это параметры компоновщика и готовое имя `__checksum`, у gcc — утилита `srec_cat` после сборки.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define IMAGE_SIZE 32u
#define BLOCK      8u                   /* bytes per one call */

static uint8_t image[IMAGE_SIZE];       /* a model of the flash */
static uint16_t stored;                 /* placed by the linker */

static uint16_t crc_step(uint16_t crc, uint8_t byte)
{
    crc ^= (uint16_t)((uint16_t)byte << 8);
    for (uint32_t k = 0u; k < 8u; k++) {
        crc = ((crc & 0x8000u) != 0u) ? (uint16_t)((uint16_t)(crc << 1) ^ 0x1021u) : (uint16_t)(crc << 1);
    }
    return crc;
}

typedef enum { ROM_BUSY, ROM_OK, ROM_BAD } rom_result_t;

/* Checks a small block and returns; a full pass takes several calls. */
static rom_result_t rom_test_poll(void)
{
    static uint32_t position = 0u;
    static uint16_t crc = 0xFFFFu;
    rom_result_t result = ROM_BUSY;

    for (uint32_t i = 0u; (i < BLOCK) && (position < IMAGE_SIZE); i++) {
        crc = crc_step(crc, image[position]);
        position++;
    }
    if (position == IMAGE_SIZE) {
        result = (crc == stored) ? ROM_OK : ROM_BAD;
        position = 0u;
        crc = 0xFFFFu;
    }
    return result;
}

int main(void)
{
    uint16_t crc = 0xFFFFu;

    for (uint32_t i = 0u; i < IMAGE_SIZE; i++) {
        image[i] = (uint8_t)(i * 7u);
        crc = crc_step(crc, image[i]);
    }
    stored = crc;
    for (uint32_t call = 1u; call <= 8u; call++) {
        if (call == 6u) {
            image[20] ^= 0x04u;         /* one bit of the flash flips */
        }
        printf("%d ", (int)rom_test_poll());
    }
    printf("\n");
    return 0;
}
```

Полный проход разбит на кусочки: за один вызов — 8 байтов. Так проверка не мешает главному циклу.

## ОЗУ: марш

Простая запись и чтение `0x55`/`0xAA` находит застрявшие биты, но не **замыкания между ячейками**: запись в одну меняет другую. Для них есть маршевые тесты. March C− проходит память вверх и вниз:

```text
1. write 0 everywhere                    (any order)
2. up:   read 0, write 1
3. up:   read 1, write 0
4. down: read 0, write 1
5. down: read 1, write 0
6. read 0 everywhere                     (any order)
```

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define SIZE 16u

static uint8_t ram[SIZE];
static int32_t broken = -1;             /* a write to this cell also spoils the next one */

static void ram_write(uint32_t i, uint8_t x)
{
    ram[i] = x;
    if (((int32_t)i == broken) && (x != 0u)) {
        ram[(i + 1u) % SIZE] |= 0x01u;
    }
}

static bool march_pass(bool up, uint8_t expect, uint8_t next)
{
    bool ok = true;

    for (uint32_t k = 0u; k < SIZE; k++) {
        uint32_t i = up ? k : (SIZE - 1u - k);

        if (ram[i] != expect) {
            ok = false;
        }
        ram_write(i, next);
    }
    return ok;
}

static bool march_c(void)
{
    bool ok = true;

    for (uint32_t i = 0u; i < SIZE; i++) {
        ram_write(i, 0x00u);
    }
    ok = march_pass(true, 0x00u, 0xFFu) && ok;
    ok = march_pass(true, 0xFFu, 0x00u) && ok;
    ok = march_pass(false, 0x00u, 0xFFu) && ok;
    ok = march_pass(false, 0xFFu, 0x00u) && ok;
    for (uint32_t i = 0u; i < SIZE; i++) {
        ok = (ram[i] == 0x00u) && ok;
    }
    return ok;
}

int main(void)
{
    printf("%d ", march_c());
    broken = 5;
    printf("%d\n", march_c());
    return 0;
}
```

Во время работы содержимое портить нельзя, поэтому блок сначала копируют в сторону, проверяют **с запрещёнными прерываниями** и возвращают.

Настоящий тест обращается к памяти через `volatile`, иначе оптимизатор выбросит «бесполезные» записи.

## Канарейка стека

Переполнение стека портит чужие данные. На границе стека кладут известное слово и время от времени сверяют. Компоновщик IAR умеет оценить глубину заранее (*stack usage analysis*), отладчик — показать заполнение, а закраска стека описана в уроке [Стек и память](#/l/emb-2-2). Канарейка — последний рубеж: она замечает переполнение **после** того, как оно случилось, и ответ один — безопасное состояние.

## Регистры

Настройка периферии может сбиться: помеха, ошибка в чужом драйвере. Важные регистры периодически сравнивают с тем, что должно быть:

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    volatile uint32_t *reg;
    uint32_t mask;              /* the bits that matter */
    uint32_t expected;
} reg_check_t;

static volatile uint32_t timer_ctrl = 0x0000000Bu, gpio_dir = 0x000000F0u;     /* a model */

static const reg_check_t checks[] = {
    { &timer_ctrl, 0x0000000Fu, 0x0000000Bu },
    { &gpio_dir,   0x000000F0u, 0x000000F0u }
};

/* The number of the first wrong register or -1. */
static int32_t registers_verify(void)
{
    int32_t bad = -1;

    for (uint32_t i = 0u; (i < (sizeof checks / sizeof checks[0])) && (bad < 0); i++) {
        if ((*checks[i].reg & checks[i].mask) != checks[i].expected) {
            bad = (int32_t)i;
        }
    }
    return bad;
}

int main(void)
{
    printf("%d ", (int)registers_verify());
    gpio_dir |= 0x00000100u;                /* this bit is not in the mask */
    printf("%d ", (int)registers_verify());
    gpio_dir &= ~0x00000040u;
    printf("%d\n", (int)registers_verify());
    return 0;
}
```

Маска нужна: флаги состояния в том же регистре меняются сами.

## Датчики и выходы

**Правдоподобие** датчика:

- значение в пределах (обрыв и замыкание дают края шкалы);
- скорость изменения физически возможна;
- значение вообще меняется;
- согласуется с другими: температура растёт, когда нагреватель включён.

**Обратная связь** выхода: после команды «включить» читают вывод (или ток нагрузки) и сверяют. Иначе сгоревшее реле заметит только пользователь.

## Расписание

Проверки раскладывают по циклам, чтобы каждая прошла полностью за **время диагностики** — оно должно быть меньше времени, за которое отказ станет опасным. И сам факт прохождения проверок проверяют: монитор из прошлого урока следит и за ними.

> [!EMBEDDED]
> Для бытовых приборов (IEC 60730, класс B) изготовители микросхем выпускают готовые сертифицированные библиотеки самопроверки: регистры процессора, ОЗУ, флеш, частота генератора. Свои тесты пишут там, где библиотеки нет, и для внешних устройств.

```quiz
? Что находит маршевый тест, чего не найдёт простая запись `0x55`?
+ влияние одной ячейки на другую
- застрявший бит
- медленную память

? Почему тест ОЗУ во время работы запрещает прерывания?
+ обработчик мог бы прочитать временно изменённую память
- чтобы тест шёл быстрее
- иначе не скомпилируется

? Зачем маска при сверке регистра?
+ часть битов меняется сама
- чтобы сверять быстрее
- чтобы сбросить флаги

? Когда канарейка замечает переполнение стека?
+ после того, как оно случилось
- заранее
- при компиляции

? Что такое обратная связь выхода?
+ чтение того, что на самом деле на выводе или в нагрузке
- повторная запись в регистр
- сообщение пользователю
```

## Упражнения

````task
id: emb-ex-3-7
title: Упражнение E3-7. Проверка памяти на месте
---
Напишите `bool ram_test_block(uint32_t start, uint32_t n)`: проверяет блок модели ОЗУ (`ram_read`, `ram_write`) маршем March C−, **сохраняя содержимое**: до теста блок копируется в буфер, после — возвращается. На время теста прерывания запрещаются и потом возвращаются в прежнее состояние (`irq_save`, `irq_restore`). `n` не больше 8. Содержимое возвращается и при неудаче.

Команды: `t начало n` — тест (печатается `ok` или `bad` и всё содержимое), `f ячейка бит` — бит ячейки застрял в нуле.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define SIZE  16u
#define BLOCK 8u

static uint8_t cells[SIZE];
static uint8_t stuck[SIZE];
static bool irq_on = true;
static uint32_t unsafe = 0u;            /* accesses with the interrupts on */

static void ram_write(uint32_t i, uint8_t x)
{
    unsafe += irq_on ? 1u : 0u;
    cells[i] = (uint8_t)(x & (uint8_t)~stuck[i]);
}

static uint8_t ram_read(uint32_t i)
{
    return cells[i];
}

static bool irq_save(void)
{
    bool was = irq_on;

    irq_on = false;
    return was;
}

static void irq_restore(bool was)
{
    irq_on = was;
}

static bool ram_test_block(uint32_t start, uint32_t n)
{
    return true;
}

int main(void)
{
    char cmd;
    unsigned a, b;

    for (uint32_t i = 0u; i < SIZE; i++) {
        cells[i] = (uint8_t)(i * 16u + i);
    }
    while (scanf(" %c %u %u", &cmd, &a, &b) == 3) {
        if (cmd == 'f') {
            stuck[a] |= (uint8_t)(1u << b);
            cells[a] &= (uint8_t)~stuck[a];
        } else {
            printf("%s", ram_test_block(a, b) ? "ok " : "bad ");
            for (uint32_t i = 0u; i < SIZE; i++) {
                printf("%02X", cells[i]);
            }
            printf(" %d %u\n", irq_on, (unsigned)unsafe);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define SIZE  16u
#define BLOCK 8u

static uint8_t cells[SIZE];
static uint8_t stuck[SIZE];
static bool irq_on = true;
static uint32_t unsafe = 0u;            /* accesses with the interrupts on */

static void ram_write(uint32_t i, uint8_t x)
{
    unsafe += irq_on ? 1u : 0u;
    cells[i] = (uint8_t)(x & (uint8_t)~stuck[i]);
}

static uint8_t ram_read(uint32_t i)
{
    return cells[i];
}

static bool irq_save(void)
{
    bool was = irq_on;

    irq_on = false;
    return was;
}

static void irq_restore(bool was)
{
    irq_on = was;
}

static bool march_pass(uint32_t start, uint32_t n, bool up, uint8_t expect, uint8_t next)
{
    bool ok = true;

    for (uint32_t k = 0u; k < n; k++) {
        uint32_t i = start + (up ? k : (n - 1u - k));

        if (ram_read(i) != expect) {
            ok = false;
        }
        ram_write(i, next);
    }
    return ok;
}

static bool ram_test_block(uint32_t start, uint32_t n)
{
    uint8_t saved[BLOCK];
    bool ok = true;
    bool was = irq_save();

    for (uint32_t k = 0u; k < n; k++) {
        saved[k] = ram_read(start + k);
        ram_write(start + k, 0x00u);
    }
    ok = march_pass(start, n, true, 0x00u, 0xFFu) && ok;
    ok = march_pass(start, n, true, 0xFFu, 0x00u) && ok;
    ok = march_pass(start, n, false, 0x00u, 0xFFu) && ok;
    ok = march_pass(start, n, false, 0xFFu, 0x00u) && ok;
    for (uint32_t k = 0u; k < n; k++) {
        ok = (ram_read(start + k) == 0x00u) && ok;
        ram_write(start + k, saved[k]);
    }
    irq_restore(was);
    return ok;
}

int main(void)
{
    char cmd;
    unsigned a, b;

    for (uint32_t i = 0u; i < SIZE; i++) {
        cells[i] = (uint8_t)(i * 16u + i);
    }
    while (scanf(" %c %u %u", &cmd, &a, &b) == 3) {
        if (cmd == 'f') {
            stuck[a] |= (uint8_t)(1u << b);
            cells[a] &= (uint8_t)~stuck[a];
        } else {
            printf("%s", ram_test_block(a, b) ? "ok " : "bad ");
            for (uint32_t i = 0u; i < SIZE; i++) {
                printf("%02X", cells[i]);
            }
            printf(" %d %u\n", irq_on, (unsigned)unsafe);
        }
    }
    return 0;
}
---rules
require /irq_save\s*\(\s*\)[\s\S]*irq_restore\s*\(/ Прерывания запрещаются и возвращаются.
---tests
stdin: t 0 8 t 8 8 t 3 1
stdout:
ok 00112233445566778899AABBCCDDEEFF 1 0
ok 00112233445566778899AABBCCDDEEFF 1 0
ok 00112233445566778899AABBCCDDEEFF 1 0
===
stdin: f 5 2 t 0 4 t 4 4 f 15 7 t 8 8
stdout:
ok 00112233445166778899AABBCCDDEEFF 1 0
bad 00112233445166778899AABBCCDDEEFF 1 0
bad 00112233445166778899AABBCCDDEE7F 1 0
---hint
Результат копите через `ok = … && ok`, чтобы тест дошёл до конца и вернул содержимое при любом исходе.
````

````task
id: emb-ex-3-8
title: Упражнение E3-8. Правдоподобие датчика
---
Датчик температуры (десятые доли градуса) опрашивается раз в секунду. Напишите `sensor_state_t sensor_check(int16_t value)`:

- вне пределов −400…1250 — `SENSOR_RANGE`;
- изменение относительно последнего **принятого** значения больше 50 — `SENSOR_JUMP`;
- 5 одинаковых принятых значений подряд (включая это) и больше — `SENSOR_STUCK` (значение при этом считается принятым);
- иначе `SENSOR_OK`.

Отвергнутое значение (`RANGE`, `JUMP`) не запоминается. После 3 отвергнутых подряд следующая проверка скачка пропускается (значение принимается как новое начало). Первое значение на скачок не проверяется. Печатается состояние для каждого числа.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { SENSOR_OK, SENSOR_RANGE, SENSOR_JUMP, SENSOR_STUCK } sensor_state_t;

static sensor_state_t sensor_check(int16_t value)
{
    return SENSOR_OK;
}

int main(void)
{
    static const char *const names[] = { "ok", "range", "jump", "stuck" };
    int x;

    while (scanf("%d", &x) == 1) {
        printf("%s ", names[sensor_check((int16_t)x)]);
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { SENSOR_OK, SENSOR_RANGE, SENSOR_JUMP, SENSOR_STUCK } sensor_state_t;

#define VALUE_MIN    (-400)
#define VALUE_MAX    1250
#define STEP_MAX     50
#define SAME_LIMIT   5u
#define REJECT_LIMIT 3u

static int16_t accepted = 0;
static uint32_t same = 0u;              /* equal accepted values in a row; 0 = nothing yet */
static uint32_t rejected = 0u;

static bool jump_detected(int16_t value)
{
    int32_t step = (int32_t)value - (int32_t)accepted;

    return (same > 0u) && (rejected < REJECT_LIMIT) && ((step > STEP_MAX) || (step < -STEP_MAX));
}

static sensor_state_t sensor_check(int16_t value)
{
    sensor_state_t state = SENSOR_OK;

    if ((value < VALUE_MIN) || (value > VALUE_MAX)) {
        state = SENSOR_RANGE;
        rejected++;
    } else if (jump_detected(value)) {
        state = SENSOR_JUMP;
        rejected++;
    } else {
        same = ((same > 0u) && (value == accepted)) ? (same + 1u) : 1u;
        accepted = value;
        rejected = 0u;
        if (same >= SAME_LIMIT) {
            state = SENSOR_STUCK;
        }
    }
    return state;
}

int main(void)
{
    static const char *const names[] = { "ok", "range", "jump", "stuck" };
    int x;

    while (scanf("%d", &x) == 1) {
        printf("%s ", names[sensor_check((int16_t)x)]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 200 210 400 215 1300 220
stdout:
ok ok jump ok range ok
===
stdin: 100 100 100 100 100 100 101 100
stdout:
ok ok ok ok stuck stuck ok ok
===
stdin: 100 500 505 510 515 520 -500 525
stdout:
ok jump jump jump ok ok range ok
===
stdin: -401 1250 -400 1200 1250
stdout:
range ok jump ok ok
---hint
Запоминайте принятое значение, число одинаковых подряд и число отвергнутых подряд. Счётчик отвергнутых обнуляется при принятии.
````
