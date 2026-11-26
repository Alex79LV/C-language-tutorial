---
id: emb-3-2
title: Защита данных
summary: Как портятся данные в памяти, инверсная копия, контрольный код структуры, CRC по таблице и без неё, что замечает сумма и что CRC, тройное хранение с голосованием, данные, которые проверяют себя сами, кодирование состояний с расстоянием.
sources: «Design Patterns for Embedded Systems in C», гл. 6.2 («One's Complement Pattern»), 6.3 («CRC Pattern»), 6.4 («Smart Data Pattern»); IAR «Linker and Library Tools» (xlink), «Checksum calculation»; MISRA C:2012 Dir 4.14
---

## Отчего портятся данные

- помеха или частица переворачивает бит — **случайно**;
- чужой указатель или переполнение массива пишет поверх — **систематически**;
- прерывание застало обновление на половине;
- линия связи исказила байт;
- питание пропало во время записи.

Заметить это можно, только если рядом с данными хранится что-то **избыточное**. В уроке [Надёжность](#/l/firmware-reliability) основного курса уже были инверсная копия и две копии настроек; здесь — остальные приёмы и их цена.

## Инверсная копия

Вместе со значением хранят его инверсию (*one's complement*). Любое изменение одного из двух слов заметно; даже если память обнулилась или заполнилась единицами, пара не сойдётся.

Цена — двойная память и время на каждое обращение. Подходит для нескольких **самых важных** переменных: уставка, режим, разрешение движения. Правило использования: все обращения — только через функции.

## Контрольный код структуры

Для блока данных хватает одного кода на весь блок. Вопрос — какого:

| Код | Замечает | Не замечает |
|---|---|---|
| XOR байтов | одиночный бит | перестановку байтов, два одинаковых искажения |
| сумма байтов | одиночный бит | перестановку, взаимно погашенные изменения |
| CRC-8 | все одиночные, двойные биты и пачки до 8 битов в коротком блоке | 1 из 256 остальных |
| CRC-16, CRC-32 | то же для длинных блоков | 1 из 65 536, 1 из 4 млрд |

```c
#include <stdio.h>
#include <stdint.h>

static uint8_t sum8(const uint8_t *p, uint32_t n)
{
    uint8_t s = 0u;

    for (uint32_t i = 0u; i < n; i++) {
        s = (uint8_t)(s + p[i]);
    }
    return s;
}

static uint8_t crc8(const uint8_t *p, uint32_t n)
{
    uint8_t crc = 0xFFu;

    for (uint32_t i = 0u; i < n; i++) {
        crc ^= p[i];
        for (uint32_t k = 0u; k < 8u; k++) {
            crc = ((crc & 0x80u) != 0u) ? (uint8_t)((uint8_t)(crc << 1) ^ 0x31u) : (uint8_t)(crc << 1);
        }
    }
    return crc;
}

int main(void)
{
    static const uint8_t good[4]    = { 0x10u, 0x20u, 0x30u, 0x40u };
    static const uint8_t swapped[4] = { 0x20u, 0x10u, 0x30u, 0x40u };
    static const uint8_t paired[4]  = { 0x11u, 0x1Fu, 0x30u, 0x40u };

    printf("sum: %02X %02X %02X\n", sum8(good, 4u), sum8(swapped, 4u), sum8(paired, 4u));
    printf("crc: %02X %02X %02X\n", crc8(good, 4u), crc8(swapped, 4u), crc8(paired, 4u));
    return 0;
}
```

Сумма не отличила ни перестановку, ни «плюс один — минус один». CRC отличила обе.

## CRC по таблице

Восемь сдвигов на байт — медленно. Если флеш не жалко, результат для каждого из 256 байтов считают заранее:

```c
#include <stdio.h>
#include <stdint.h>

#define POLY 0x1021u                        /* CRC-16/CCITT */

static uint16_t table[256];                 /* const in the flash on a device */

static void table_build(void)
{
    for (uint32_t i = 0u; i < 256u; i++) {
        uint16_t crc = (uint16_t)(i << 8);

        for (uint32_t k = 0u; k < 8u; k++) {
            crc = ((crc & 0x8000u) != 0u) ? (uint16_t)((uint16_t)(crc << 1) ^ POLY) : (uint16_t)(crc << 1);
        }
        table[i] = crc;
    }
}

static uint16_t crc16(const uint8_t *p, uint32_t n)
{
    uint16_t crc = 0xFFFFu;

    for (uint32_t i = 0u; i < n; i++) {
        crc = (uint16_t)((uint16_t)(crc << 8) ^ table[(uint8_t)(crc >> 8) ^ p[i]]);
    }
    return crc;
}

int main(void)
{
    table_build();
    printf("%04X\n", crc16((const uint8_t *)"123456789", 9u));
    return 0;
}
```

`29B1` — известный ответ этого варианта CRC-16 для строки `123456789`. У каждого варианта свои полином, начальное значение и порядок битов, поэтому свою реализацию **всегда** сверяют с таким эталоном. Таблица из 16 элементов (по половине байта) — компромисс: вдвое медленнее, в 16 раз меньше. Во многих микроконтроллерах есть аппаратный блок CRC.

## Тройное хранение

Инверсия и CRC только **замечают** порчу. Чтобы исправить, хранят три копии и берут большинство — побитно, одной строкой:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t a, b, c;
} tmr_u32_t;

static void tmr_set(tmr_u32_t *t, uint32_t x)
{
    t->a = x;
    t->b = x;
    t->c = x;
}

/* Returns the majority and repairs the copies; *damaged tells whether it was needed. */
static uint32_t tmr_get(tmr_u32_t *t, bool *damaged)
{
    uint32_t x = (t->a & t->b) | (t->a & t->c) | (t->b & t->c);

    *damaged = (t->a != x) || (t->b != x) || (t->c != x);
    if (*damaged) {
        tmr_set(t, x);
    }
    return x;
}

int main(void)
{
    tmr_u32_t limit;
    bool damaged;

    tmr_set(&limit, 1000u);
    limit.b ^= 0x00FF0000u;                 /* one copy is spoiled */
    printf("%u", (unsigned)tmr_get(&limit, &damaged));
    printf(" %d", damaged);
    (void)tmr_get(&limit, &damaged);
    printf(" %d\n", damaged);
    return 0;
}
```

Копии стоит разнести по памяти: одна ошибка указателя не должна задеть все три.

## Умные данные

Многие отказы — нарушенные **предположения**: индекс вне массива, скорость больше допустимой. Приём *Smart Data*: данные открывают только функциями, и каждая проверяет условия и **сообщает** об отказе, а не молча портит.

```c
#include <stdio.h>
#include <stdint.h>

typedef enum { DATA_OK, DATA_RANGE, DATA_CORRUPTED } data_status_t;

typedef struct {
    int16_t value;
    int16_t min, max;
    uint16_t check;
} speed_t;

static uint16_t speed_check(const speed_t *s)
{
    return (uint16_t)~((uint16_t)s->value ^ (uint16_t)((uint16_t)s->min << 5) ^ (uint16_t)((uint16_t)s->max << 9));
}

static data_status_t speed_set(speed_t *s, int16_t x)
{
    data_status_t status = DATA_OK;

    if (s->check != speed_check(s)) {
        status = DATA_CORRUPTED;
    } else if ((x < s->min) || (x > s->max)) {
        status = DATA_RANGE;                /* the old value stays */
    } else {
        s->value = x;
        s->check = speed_check(s);
    }
    return status;
}

static void speed_init(speed_t *s, int16_t min, int16_t max)
{
    s->value = min;
    s->min = min;
    s->max = max;
    s->check = speed_check(s);
}

int main(void)
{
    speed_t s;

    speed_init(&s, 0, 3000);
    printf("%d ", (int)speed_set(&s, 1500));
    printf("%d ", (int)speed_set(&s, 5000));
    s.max = 32000;                          /* a wild pointer */
    printf("%d\n", (int)speed_set(&s, 5000));
    return 0;
}
```

Контрольный код охватывает и **границы**: испорченный предел опаснее испорченного значения.

## Состояния на расстоянии

`enum { STOP, RUN }` — это 0 и 1: один перевёрнутый бит превращает «стоп» в «пуск». Для важных состояний берут значения, которые отличаются **многими** битами, и проверяют на точное равенство:

```c norun
#define STATE_STOP 0x55AAu
#define STATE_RUN  0xA55Au          /* differs from STOP in 8 bits */

if (state == STATE_RUN) {
    motor_on();
} else if (state == STATE_STOP) {
    motor_off();
} else {
    fault_stop();                   /* neither: the memory is damaged */
}
```

Число различающихся битов называют **расстоянием Хэмминга**. Обратите внимание: нет «иначе — пуск». Опасное действие выполняется только при точном совпадении.

```quiz
? Что не заметит сумма байтов?
+ перестановку двух байтов
- изменение одного бита
- ничего не пропустит

? Чем тройное хранение лучше инверсной копии?
+ может исправить ошибку, а не только заметить
- занимает меньше памяти
- быстрее

? Как проверить свою реализацию CRC?
+ сверить с известным ответом для эталонной строки
- посчитать дважды
- сравнить с суммой

? Сколько разных битов у 0x55 и 0xAA?
= 8

? Что должна охватывать контрольная сумма в «умных данных»?
+ и значение, и его границы
- только значение
- только границы
```

## Упражнения

````task
id: emb-ex-3-3
title: Упражнение E3-3. Защищённая структура
---
Структура `config_t` (`uint16_t speed, limit; uint8_t mode`) хранится в буфере байтов: 5 байтов данных (числа младшим байтом вперёд) и CRC-16/CCITT (полином `0x1021`, начальное `0xFFFF`), старшим байтом вперёд — всего 7 байтов. Напишите:

- `void config_pack(const config_t *c, uint8_t *out)`;
- `config_status_t config_unpack(const uint8_t *in, config_t *c)` — проверяет CRC (`CONFIG_CRC`), потом диапазоны: `speed` не больше `limit`, `mode` от 0 до 3 (`CONFIG_RANGE`). При ошибке `*c` не меняется.

Структуру целиком (`memcpy`) копировать нельзя.
---starter
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t speed;
    uint16_t limit;
    uint8_t mode;
} config_t;

typedef enum { CONFIG_OK, CONFIG_CRC, CONFIG_RANGE } config_status_t;

#define CONFIG_SIZE 7u

static void config_pack(const config_t *c, uint8_t *out)
{
}

static config_status_t config_unpack(const uint8_t *in, config_t *c)
{
    return CONFIG_CRC;
}

int main(void)
{
    unsigned speed, limit, mode, index, mask;

    while (scanf("%u %u %u %u %x", &speed, &limit, &mode, &index, &mask) == 5) {
        config_t c = { (uint16_t)speed, (uint16_t)limit, (uint8_t)mode }, r = { 0u, 0u, 9u };
        uint8_t data[CONFIG_SIZE] = { 0u };
        config_status_t s;

        config_pack(&c, data);
        for (unsigned i = 0u; i < CONFIG_SIZE; i++) {
            printf("%02X ", data[i]);
        }
        data[index] ^= (uint8_t)mask;
        s = config_unpack(data, &r);
        printf("-> %d: %u %u %u\n", (int)s, (unsigned)r.speed, (unsigned)r.limit, (unsigned)r.mode);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t speed;
    uint16_t limit;
    uint8_t mode;
} config_t;

typedef enum { CONFIG_OK, CONFIG_CRC, CONFIG_RANGE } config_status_t;

#define CONFIG_SIZE 7u
#define DATA_SIZE   5u
#define MODE_MAX    3u

static uint16_t crc16(const uint8_t *p, uint32_t n)
{
    uint16_t crc = 0xFFFFu;

    for (uint32_t i = 0u; i < n; i++) {
        crc ^= (uint16_t)((uint16_t)p[i] << 8);
        for (uint32_t k = 0u; k < 8u; k++) {
            crc = ((crc & 0x8000u) != 0u) ? (uint16_t)((uint16_t)(crc << 1) ^ 0x1021u) : (uint16_t)(crc << 1);
        }
    }
    return crc;
}

static void config_pack(const config_t *c, uint8_t *out)
{
    uint16_t crc;

    out[0] = (uint8_t)(c->speed & 0xFFu);
    out[1] = (uint8_t)(c->speed >> 8);
    out[2] = (uint8_t)(c->limit & 0xFFu);
    out[3] = (uint8_t)(c->limit >> 8);
    out[4] = c->mode;
    crc = crc16(out, DATA_SIZE);
    out[5] = (uint8_t)(crc >> 8);
    out[6] = (uint8_t)(crc & 0xFFu);
}

static config_status_t config_unpack(const uint8_t *in, config_t *c)
{
    config_status_t status = CONFIG_OK;
    config_t r;

    r.speed = (uint16_t)(in[0] | ((uint16_t)in[1] << 8));
    r.limit = (uint16_t)(in[2] | ((uint16_t)in[3] << 8));
    r.mode = in[4];
    if (crc16(in, DATA_SIZE) != (uint16_t)(((uint16_t)in[5] << 8) | in[6])) {
        status = CONFIG_CRC;
    } else if ((r.speed > r.limit) || (r.mode > MODE_MAX)) {
        status = CONFIG_RANGE;
    } else {
        *c = r;
    }
    return status;
}

int main(void)
{
    unsigned speed, limit, mode, index, mask;

    while (scanf("%u %u %u %u %x", &speed, &limit, &mode, &index, &mask) == 5) {
        config_t c = { (uint16_t)speed, (uint16_t)limit, (uint8_t)mode }, r = { 0u, 0u, 9u };
        uint8_t data[CONFIG_SIZE] = { 0u };
        config_status_t s;

        config_pack(&c, data);
        for (unsigned i = 0u; i < CONFIG_SIZE; i++) {
            printf("%02X ", data[i]);
        }
        data[index] ^= (uint8_t)mask;
        s = config_unpack(data, &r);
        printf("-> %d: %u %u %u\n", (int)s, (unsigned)r.speed, (unsigned)r.limit, (unsigned)r.mode);
    }
    return 0;
}
---rules
forbid /\bmemcpy\b/ Структура не копируется целиком.
---tests
stdin: 1500 3000 2 0 0\n1500 3000 2 3 80\n4000 3000 1 0 0
stdout:
DC 05 B8 0B 02 BA 66 -> 0: 1500 3000 2
DC 05 B8 0B 02 BA 66 -> 1: 0 0 9
A0 0F B8 0B 01 74 03 -> 2: 0 0 9
===
stdin: 0 0 0 6 1\n10 20 7 0 0\n65535 65535 3 0 0
stdout:
00 00 00 00 00 11 0C -> 1: 0 0 9
0A 00 14 00 07 B8 E6 -> 2: 0 0 9
FF FF FF FF 03 FC FF -> 0: 65535 65535 3
---hint
Сначала соберите поля в локальную структуру, проверьте CRC и диапазоны и только потом присвойте `*c`.
````

````task
id: emb-ex-3-4
title: Упражнение E3-4. Голосование с ремонтом
---
Массив из 8 значений `uint16_t` хранится в трёх копиях. Напишите `repair_t voter_read(uint32_t i, uint16_t *value)`:

- все три копии равны — `REPAIR_NONE`;
- равны две — вернуть их значение, исправить третью, `REPAIR_ONE`;
- все разные — `REPAIR_FAILED`, `*value` не менять, копии не трогать.

Сравнивайте значения **целиком**, а не побитно. И `uint32_t voter_scrub(void)` — пройти все элементы и вернуть число исправленных. Команды: `w i v`, `c k i v` (испортить копию `k`), `r i`, `s`.
---starter
#include <stdio.h>
#include <stdint.h>

#define SIZE 8u

typedef enum { REPAIR_NONE, REPAIR_ONE, REPAIR_FAILED } repair_t;

static uint16_t copy[3][SIZE];

static repair_t voter_read(uint32_t i, uint16_t *value)
{
    return REPAIR_NONE;
}

static uint32_t voter_scrub(void)
{
    return 0u;
}

int main(void)
{
    char cmd;
    unsigned k, i, v;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 'w') && (scanf("%u %u", &i, &v) == 2)) {
            copy[0][i] = copy[1][i] = copy[2][i] = (uint16_t)v;
        } else if ((cmd == 'c') && (scanf("%u %u %u", &k, &i, &v) == 3)) {
            copy[k][i] = (uint16_t)v;
        } else if ((cmd == 'r') && (scanf("%u", &i) == 1)) {
            uint16_t x = 0xFFFFu;
            repair_t r = voter_read(i, &x);

            printf("%d %u\n", (int)r, (unsigned)x);
        } else if (cmd == 's') {
            printf("scrub %u\n", (unsigned)voter_scrub());
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define SIZE 8u

typedef enum { REPAIR_NONE, REPAIR_ONE, REPAIR_FAILED } repair_t;

static uint16_t copy[3][SIZE];

static repair_t voter_read(uint32_t i, uint16_t *value)
{
    uint16_t a = copy[0][i], b = copy[1][i], c = copy[2][i];
    repair_t result = REPAIR_ONE;

    if ((a == b) && (b == c)) {
        *value = a;
        result = REPAIR_NONE;
    } else if ((a == b) || (a == c)) {
        *value = a;
        copy[1][i] = a;
        copy[2][i] = a;
    } else if (b == c) {
        *value = b;
        copy[0][i] = b;
    } else {
        result = REPAIR_FAILED;
    }
    return result;
}

static uint32_t voter_scrub(void)
{
    uint32_t repaired = 0u;

    for (uint32_t i = 0u; i < SIZE; i++) {
        uint16_t x;

        if (voter_read(i, &x) == REPAIR_ONE) {
            repaired++;
        }
    }
    return repaired;
}

int main(void)
{
    char cmd;
    unsigned k, i, v;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 'w') && (scanf("%u %u", &i, &v) == 2)) {
            copy[0][i] = copy[1][i] = copy[2][i] = (uint16_t)v;
        } else if ((cmd == 'c') && (scanf("%u %u %u", &k, &i, &v) == 3)) {
            copy[k][i] = (uint16_t)v;
        } else if ((cmd == 'r') && (scanf("%u", &i) == 1)) {
            uint16_t x = 0xFFFFu;
            repair_t r = voter_read(i, &x);

            printf("%d %u\n", (int)r, (unsigned)x);
        } else if (cmd == 's') {
            printf("scrub %u\n", (unsigned)voter_scrub());
        }
    }
    return 0;
}
---tests
stdin: w 1 500 r 1 c 2 1 7 r 1 r 1
stdout:
0 500
1 500
0 500
===
stdin: w 0 10 w 3 30 c 0 0 1 c 1 3 2 c 2 5 9 s s c 0 2 1 c 1 2 2 c 2 2 3 r 2 s
stdout:
scrub 3
scrub 0
2 65535
scrub 0
---hint
Сначала случай «все равны», потом три случая «равны две». Незаписанные элементы — нули, и порча в них тоже исправляется.
````
