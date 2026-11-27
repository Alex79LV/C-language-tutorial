---
id: emb-6-2
title: Семисегментный индикатор
summary: Сегменты как биты байта, таблица символов, вывод числа со знаком и точкой, динамическая индикация нескольких разрядов, тени при переключении и гашение, частота обновления и яркость.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 8 «Putting Together a System» (Segmented Displays); Jiménez M., Palomera R., Couvertier I. «Introduction to Embedded Systems Using Microcontrollers and the MSP430» (2014), 8.5 «Interfacing Display Devices»
---

Семисегментный индикатор — семь светодиодов-полосок и точка. Сегменты по традиции называют `a`…`g` по часовой стрелке от верхнего, `g` — средний:

```
 _a_
f|   |b
 |_g_|
e|   |c
 |_d_| .dp
```

## Сегменты — это биты

Восемь сегментов — восемь битов байта. Какой бит какому сегменту, решает разводка платы; здесь `a` — бит 0, `g` — бит 6, точка — бит 7. Цифра превращается в байт по **таблице**: вычислять, какие сегменты горят у «3», незачем.

```c
#include <stdio.h>
#include <stdint.h>

/* bit 0 = a, 1 = b, 2 = c, 3 = d, 4 = e, 5 = f, 6 = g, 7 = dp */
static const uint8_t digits[16] = {
    0x3Fu, 0x06u, 0x5Bu, 0x4Fu, 0x66u, 0x6Du, 0x7Du, 0x07u,     /* 0..7 */
    0x7Fu, 0x6Fu, 0x77u, 0x7Cu, 0x39u, 0x5Eu, 0x79u, 0x71u,     /* 8, 9, A, b, C, d, E, F */
};

/* Draws `n` digits as text art: three lines, four columns per digit. */
static void draw(const uint8_t *seg, unsigned n)
{
    for (unsigned d = 0u; d < n; d++) {
        printf(" %c  ", (seg[d] & 0x01u) ? '_' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c ", (seg[d] & 0x20u) ? '|' : ' ', (seg[d] & 0x40u) ? '_' : ' ',
               (seg[d] & 0x02u) ? '|' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c%c", (seg[d] & 0x10u) ? '|' : ' ', (seg[d] & 0x08u) ? '_' : ' ',
               (seg[d] & 0x04u) ? '|' : ' ', (seg[d] & 0x80u) ? '.' : ' ');
    }
    putchar('\n');
}

int main(void)
{
    uint8_t row[8];

    for (unsigned i = 0u; i < 8u; i++) {
        row[i] = digits[i];
    }
    draw(row, 8u);
    for (unsigned i = 0u; i < 8u; i++) {
        row[i] = digits[i + 8u];
    }
    row[1] |= 0x80u;                    /* a decimal point after "9" */
    draw(row, 8u);
    printf("3 = 0x%02X\n", (unsigned)digits[3]);
    return 0;
}
```

Если на другой плате сегменты разведены в обратном порядке (`a` — старший бит), та же «3» будет `0x79`. Поэтому таблица — единственное место в программе, которое знает о разводке, а остальной код работает с символами. Ещё бывают индикаторы **с общим анодом**: сегмент горит, когда на его выводе 0. Тогда в порт пишут `~digits[x]`, а таблица остаётся прежней.

## Число на четырёх разрядах

Чтобы вывести число, его раскладывают на цифры делением на 10 с конца. Ведущие нули гасят, а минус ставят перед первой значащей цифрой. Точка — просто бит 7 в нужном разряде, сама дробная часть хранится в целом числе: «23,5 °C» — это 235 с одним знаком после точки (урок [Эффективный код](#/l/emb-2-5), фиксированная точка). Это ваше упражнение E6-3.

## Динамическая индикация

У четырёх разрядов 32 сегмента. Чтобы не тратить 32 вывода, одноимённые сегменты всех разрядов соединяют вместе (8 линий), а у каждого разряда есть свой **общий вывод** (4 линии). Программа по очереди включает один разряд и подаёт на сегменты его байт. Если перебирать разряды быстрее 50–100 раз в секунду, глаз видит все четыре сразу — это **динамическая индикация**.

| | Статическая | Динамическая, 4 разряда |
|---|---|---|
| Выводов | 32 | 8 + 4 = 12 |
| Каждый разряд горит | всё время | ¼ времени |
| Ток сегмента для той же яркости | обычный | примерно в 4 раза больше в импульсе |
| Работа процессора | записать один раз | прерывание таймера каждые 1–4 мс |

Переключение — это две записи в два порта, и между ними есть короткий миг, когда **новый разряд уже включён, а сегменты ещё старые** (или наоборот). На индикаторе появляется слабая **тень** соседней цифры. Модель ниже считает такие мгновения: после каждой записи в порт она проверяет, не горит ли у включённого разряда лишний сегмент.

```c
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: 4 digits, 8 shared segment lines, 4 digit lines */
static uint8_t hw_seg, hw_dig;          /* 1 = on */
static uint8_t want[4];                 /* what each digit must show */
static unsigned shadows, lit[4];

/* After every port write: a digit that is on must not show extra segments. */
static void check(void)
{
    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u && (hw_seg & ~(unsigned)want[d]) != 0u) {
            shadows++;
        }
    }
}
static void seg_write(uint8_t v) { hw_seg = v; check(); }
static void dig_write(uint8_t v) { hw_dig = v; check(); }
static void hw_tick(void)              /* 1 ms passes */
{
    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u) {
            lit[d]++;
        }
    }
}

/* ---- two drivers, called once per millisecond */
static unsigned current;

static void refresh_naive(void)
{
    current = (current + 1u) % 4u;
    seg_write(want[current]);           /* the old digit shows the new segments */
    dig_write((uint8_t)(1u << current));
}

static void refresh_blank(void)
{
    current = (current + 1u) % 4u;
    dig_write(0u);                      /* blank first */
    seg_write(want[current]);
    dig_write((uint8_t)(1u << current));
}

static void run(const char *name, void (*refresh)(void))
{
    shadows = 0u;
    for (unsigned d = 0u; d < 4u; d++) {
        lit[d] = 0u;
    }
    for (unsigned t = 0u; t < 40u; t++) {
        refresh();
        hw_tick();
    }
    printf("%-6s shadows %2u, lit ms: %u %u %u %u\n", name, shadows, lit[0], lit[1], lit[2], lit[3]);
}

int main(void)
{
    want[0] = 0x06u;                    /* "1234" */
    want[1] = 0x5Bu;
    want[2] = 0x4Fu;
    want[3] = 0x66u;
    run("naive", refresh_naive);
    run("blank", refresh_blank);
    return 0;
}
```

За 40 мс простой драйвер дал тени в 29 переключениях из 40 (не было их только там, где у новой цифры нет лишних сегментов против старой), а драйвер с **гашением** — ни одной: сначала выключить все разряды, потом сменить сегменты, потом включить новый разряд. Каждый разряд горел 10 мс из 40, то есть четверть времени.

На что ещё смотреть:

- **Частота.** Четыре разряда по 2 мс — это кадр 8 мс, 125 Гц. Медленнее 50 Гц индикатор мерцает, особенно если смотреть краем глаза. Переключение делают в прерывании таймера, чтобы задержки главного цикла не меняли яркость.
- **Яркость.** Чтобы сделать индикатор тусклее, разряд держат включённым только часть своего интервала — это ШИМ (урок [ШИМ](#/l/emb-4-1)) поверх динамической индикации.
- **Ток.** Импульсный ток сегмента и общий ток разряда (до 8 сегментов сразу) ограничены документацией индикатора и вывода микроконтроллера. Общие выводы разрядов обычно подключают через транзисторы.

> [!WARNING]
> Если программа зависнет, пока горит один разряд, этот разряд будет светиться постоянно с током, рассчитанным на четверть времени. Индикатор может перегреться. Сторожевой таймер (урок [Сторожевой таймер](#/l/emb-3-3)) или аппаратный драйвер индикатора, например MAX7219, защищают от этого.

```quiz
? Что хранится в таблице digits[]?
+ какие сегменты включить для каждого символа, по одному байту на символ
- коды ASCII цифр
- номера выводов микроконтроллера

? Чем отличается индикатор с общим анодом для программы?
+ сегмент горит при нуле, в порт пишут инверсию байта из таблицы
- нужна другая таблица для каждой цифры
- ничем

? Откуда берутся тени при динамической индикации?
+ между двумя записями в порты новый разряд на миг горит со старыми сегментами или наоборот
- из-за слишком высокой частоты обновления
- из-за дребезга контактов

? Какую долю времени горит каждый разряд четырёхразрядного индикатора с динамической индикацией?
+ четверть
- всё время
- половину
```

## Упражнения

````task
id: emb-ex-6-3
title: Упражнение E6-3. Число на индикаторе
---
Напишите `format(value, decimals, seg)`: заполняет 4 байта сегментов (`seg[0]` — левый разряд) для целого `value`, у которого `decimals` (0…3) последних цифр — дробная часть.

- Число выравнивается вправо, ведущие нули гасятся (байт 0). Но разрядов не меньше `decimals + 1`: 5 с двумя знаками — это `0.05`.
- Точка (бит `0x80`) ставится в разряде **последней цифры целой части**, если `decimals > 0`.
- Минус (`0x40`, сегмент `g`) стоит сразу слева от первой цифры.
- Если число не помещается в 4 разряда, функция пишет `----` (четыре `0x40`) и возвращает 1, иначе возвращает 0.

Ввод — пары `value decimals`. Печать для каждой пары: значение, байты в шестнадцатеричном виде и рисунок (функция `draw` уже написана).
---starter
#include <stdio.h>
#include <stdint.h>

static const uint8_t digits[10] = {
    0x3Fu, 0x06u, 0x5Bu, 0x4Fu, 0x66u, 0x6Du, 0x7Du, 0x07u, 0x7Fu, 0x6Fu,
};

#define SEG_MINUS 0x40u
#define SEG_DP    0x80u

/* Fills seg[0..3] (left to right); returns 1 if the value does not fit. */
static int format(int value, unsigned decimals, uint8_t seg[4])
{
    (void)value;
    (void)decimals;
    for (unsigned i = 0u; i < 4u; i++) {
        seg[i] = 0u;                    /* your code */
    }
    return 0;
}

static void draw(const uint8_t *seg, unsigned n)
{
    for (unsigned d = 0u; d < n; d++) {
        printf(" %c  ", (seg[d] & 0x01u) ? '_' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c ", (seg[d] & 0x20u) ? '|' : ' ', (seg[d] & 0x40u) ? '_' : ' ',
               (seg[d] & 0x02u) ? '|' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c%c", (seg[d] & 0x10u) ? '|' : ' ', (seg[d] & 0x08u) ? '_' : ' ',
               (seg[d] & 0x04u) ? '|' : ' ', (seg[d] & 0x80u) ? '.' : ' ');
    }
    putchar('\n');
}

int main(void)
{
    int value;
    unsigned decimals;

    while (scanf("%d %u", &value, &decimals) == 2) {
        uint8_t seg[4];
        int over = format(value, decimals, seg);

        printf("%d/%u:%s %02X %02X %02X %02X\n", value, decimals, over ? " overflow" : "",
               (unsigned)seg[0], (unsigned)seg[1], (unsigned)seg[2], (unsigned)seg[3]);
        if (!over) {
            draw(seg, 4u);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static const uint8_t digits[10] = {
    0x3Fu, 0x06u, 0x5Bu, 0x4Fu, 0x66u, 0x6Du, 0x7Du, 0x07u, 0x7Fu, 0x6Fu,
};

#define SEG_MINUS 0x40u
#define SEG_DP    0x80u

/* Fills seg[0..3] (left to right); returns 1 if the value does not fit. */
static int format(int value, unsigned decimals, uint8_t seg[4])
{
    unsigned magnitude = value < 0 ? (unsigned)(-value) : (unsigned)value;
    unsigned used = 0u;                 /* digits written from the right */
    int pos = 3;

    for (unsigned i = 0u; i < 4u; i++) {
        seg[i] = 0u;
    }
    do {
        if (pos < 0) {
            break;
        }
        seg[pos] = digits[magnitude % 10u];
        if (decimals > 0u && used == decimals) {
            seg[pos] |= SEG_DP;         /* the last digit of the integer part */
        }
        magnitude /= 10u;
        used++;
        pos--;
    } while (magnitude != 0u || used <= decimals);
    if (magnitude != 0u || (value < 0 && pos < 0)) {
        for (unsigned i = 0u; i < 4u; i++) {
            seg[i] = SEG_MINUS;
        }
        return 1;
    }
    if (value < 0) {
        seg[pos] = SEG_MINUS;
    }
    return 0;
}

static void draw(const uint8_t *seg, unsigned n)
{
    for (unsigned d = 0u; d < n; d++) {
        printf(" %c  ", (seg[d] & 0x01u) ? '_' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c ", (seg[d] & 0x20u) ? '|' : ' ', (seg[d] & 0x40u) ? '_' : ' ',
               (seg[d] & 0x02u) ? '|' : ' ');
    }
    putchar('\n');
    for (unsigned d = 0u; d < n; d++) {
        printf("%c%c%c%c", (seg[d] & 0x10u) ? '|' : ' ', (seg[d] & 0x08u) ? '_' : ' ',
               (seg[d] & 0x04u) ? '|' : ' ', (seg[d] & 0x80u) ? '.' : ' ');
    }
    putchar('\n');
}

int main(void)
{
    int value;
    unsigned decimals;

    while (scanf("%d %u", &value, &decimals) == 2) {
        uint8_t seg[4];
        int over = format(value, decimals, seg);

        printf("%d/%u:%s %02X %02X %02X %02X\n", value, decimals, over ? " overflow" : "",
               (unsigned)seg[0], (unsigned)seg[1], (unsigned)seg[2], (unsigned)seg[3]);
        if (!over) {
            draw(seg, 4u);
        }
    }
    return 0;
}
---tests
stdin: 42 0 235 1 -125 1 5 2
stdout:
42/0: 00 00 66 5B
             _
        |_|  _|
          | |_
235/1: 00 5B CF 6D
     _   _   _
     _|  _| |_
    |_   _|. _|
-125/1: 40 06 DB 6D
         _   _
 _    |  _| |_
      | |_ . _|
5/2: 00 BF 3F 6D
     _   _   _
    | | | | |_
    |_|.|_|  _|
===
stdin: 0 0 9999 0 -999 0 -1 3 10000 0 -1000 0
stdout:
0/0: 00 00 00 3F
             _
            | |
            |_|
9999/0: 6F 6F 6F 6F
 _   _   _   _
|_| |_| |_| |_|
 _|  _|  _|  _|
-999/0: 40 6F 6F 6F
     _   _   _
 _  |_| |_| |_|
     _|  _|  _|
-1/3: overflow 40 40 40 40
10000/0: overflow 40 40 40 40
-1000/0: overflow 40 40 40 40
===
stdin: 7 3 -7 2 1234 3 -50 1
stdout:
7/3: BF 3F 3F 07
 _   _   _   _
| | | | | |   |
|_|.|_| |_|   |
-7/2: 40 BF 3F 07
     _   _   _
 _  | | | |   |
    |_|.|_|   |
1234/3: 86 5B 4F 66
     _   _
  |  _|  _| |_|
  |.|_   _|   |
-50/1: 00 40 ED 3F
         _   _
     _  |_  | |
         _|.|_|
---hint
Пишите цифры справа налево: `seg[pos] = digits[m % 10]`, `m /= 10`, `pos--`. Продолжайте, пока число не кончилось **или** записано не больше `decimals` цифр. Точка — у цифры с номером `decimals` от правого края (счёт с нуля). Если позиций не хватило для цифр или для минуса — `----`.
````

````task
id: emb-ex-6-4
title: Упражнение E6-4. Яркость и гашение
---
Модель индикатора из урока: `seg_write`, `dig_write` и `hw_tick` (1 мс). Модель считает тени, мгновения, когда включены **два разряда сразу**, и сколько миллисекунд горел каждый разряд.

Напишите `refresh_tick()`, которую вызывают раз в миллисекунду. Каждому разряду отводится интервал 4 мс, разряды идут по кругу 0, 1, 2, 3 (кадр 16 мс). В своём интервале разряд горит первые `bright` миллисекунд (`bright` от 1 до 4), в остальные — индикатор погашен. При переключении не должно быть ни теней, ни двух разрядов сразу.

Ввод: четыре символа (цифры или `-`), яркость и длительность в миллисекундах. Программа печатает отчёт модели.
---starter
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model */
static uint8_t hw_seg, hw_dig;
static uint8_t want[4];
static unsigned shadows, overlaps, lit[4];

static void check(void)
{
    unsigned on = 0u;

    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u) {
            on++;
            if ((hw_seg & ~(unsigned)want[d]) != 0u) {
                shadows++;
            }
        }
    }
    if (on > 1u) {
        overlaps++;
    }
}
static void seg_write(uint8_t v) { hw_seg = v; check(); }
static void dig_write(uint8_t v) { hw_dig = v; check(); }
static void hw_tick(void)
{
    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u && hw_seg == want[d]) {
            lit[d]++;
        }
    }
}

/* ---- the driver */
static unsigned bright;                 /* 1..4 ms of every 4 ms slot */
static unsigned tick;                   /* ms since the start */

/* Called every millisecond; uses seg_write() and dig_write(). */
static void refresh_tick(void)
{
    tick++;                             /* your code */
}

int main(void)
{
    static const uint8_t font[10] = {
        0x3Fu, 0x06u, 0x5Bu, 0x4Fu, 0x66u, 0x6Du, 0x7Du, 0x07u, 0x7Fu, 0x6Fu,
    };
    char text[8];
    unsigned ms;

    if (scanf("%7s %u %u", text, &bright, &ms) != 3) {
        return 1;
    }
    for (unsigned d = 0u; d < 4u && text[d] != '\0'; d++) {
        want[d] = text[d] == '-' ? 0x40u : font[(text[d] - '0') % 10];
    }
    for (unsigned t = 0u; t < ms; t++) {
        refresh_tick();
        hw_tick();
    }
    printf("shadows %u, overlaps %u, lit ms: %u %u %u %u\n",
           shadows, overlaps, lit[0], lit[1], lit[2], lit[3]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model */
static uint8_t hw_seg, hw_dig;
static uint8_t want[4];
static unsigned shadows, overlaps, lit[4];

static void check(void)
{
    unsigned on = 0u;

    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u) {
            on++;
            if ((hw_seg & ~(unsigned)want[d]) != 0u) {
                shadows++;
            }
        }
    }
    if (on > 1u) {
        overlaps++;
    }
}
static void seg_write(uint8_t v) { hw_seg = v; check(); }
static void dig_write(uint8_t v) { hw_dig = v; check(); }
static void hw_tick(void)
{
    for (unsigned d = 0u; d < 4u; d++) {
        if ((hw_dig & (1u << d)) != 0u && hw_seg == want[d]) {
            lit[d]++;
        }
    }
}

/* ---- the driver */
static unsigned bright;                 /* 1..4 ms of every 4 ms slot */
static unsigned tick;                   /* ms since the start */

/* Called every millisecond; uses seg_write() and dig_write(). */
static void refresh_tick(void)
{
    unsigned digit = (tick / 4u) % 4u;
    unsigned phase = tick % 4u;

    if (phase == 0u) {
        dig_write(0u);                  /* blank, then change the segments */
        seg_write(want[digit]);
        dig_write((uint8_t)(1u << digit));
    }
    if (phase == bright) {
        dig_write(0u);                  /* the dark part of the slot */
    }
    tick++;
}

int main(void)
{
    static const uint8_t font[10] = {
        0x3Fu, 0x06u, 0x5Bu, 0x4Fu, 0x66u, 0x6Du, 0x7Du, 0x07u, 0x7Fu, 0x6Fu,
    };
    char text[8];
    unsigned ms;

    if (scanf("%7s %u %u", text, &bright, &ms) != 3) {
        return 1;
    }
    for (unsigned d = 0u; d < 4u && text[d] != '\0'; d++) {
        want[d] = text[d] == '-' ? 0x40u : font[(text[d] - '0') % 10];
    }
    for (unsigned t = 0u; t < ms; t++) {
        refresh_tick();
        hw_tick();
    }
    printf("shadows %u, overlaps %u, lit ms: %u %u %u %u\n",
           shadows, overlaps, lit[0], lit[1], lit[2], lit[3]);
    return 0;
}
---tests
stdin: 1234 4 32
stdout:
shadows 0, overlaps 0, lit ms: 8 8 8 8
===
stdin: 8888 1 32
stdout:
shadows 0, overlaps 0, lit ms: 2 2 2 2
===
stdin: -205 3 40
stdout:
shadows 0, overlaps 0, lit ms: 9 9 6 6
===
stdin: 1771 2 20
stdout:
shadows 0, overlaps 0, lit ms: 4 2 2 2
---hint
Номер разряда — `(tick / 4) % 4`, миллисекунда внутри интервала — `tick % 4`. В начале интервала: погасить (`dig_write(0)`), записать сегменты, включить разряд. Когда миллисекунда интервала равна `bright` — погасить. При `bright = 4` гасить внутри интервала не нужно: это сделает начало следующего.
````
