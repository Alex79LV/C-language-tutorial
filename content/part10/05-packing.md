---
id: bit-packing
title: Несколько значений в одном числе
summary: Поле из нескольких битов, чтение и запись поля, упаковка цвета и даты, сборка числа из байтов и разбор на байты, порядок байтов, запись в двоичный файл без зависимости от процессора.
sources: Прата, гл. 15 («Programming Example», «Another Example»); Кочан, гл. 12; King, гл. 20.1 («Using the Bitwise Operators to Access Bit-Fields»); K&R, разд. 2.9
---

## Поле

Число месяца занимает 5 битов (до 31), месяц — 4 (до 15), год от 1980 — 7 (до 2107). Всего 16: дата помещается в два байта. Так её хранит файловая система FAT.

```bits width="16" a="0x58CF" fields="year:7 month:4 day:5"
```

Участок битов, в котором лежит отдельное значение, называют **полем**. У поля есть **позиция** младшего бита и **длина**.

## Прочитать поле

Сдвинуть вправо так, чтобы поле оказалось внизу, и оставить столько битов, какова его длина:

```c
#include <stdio.h>

static unsigned get_field(unsigned x, int pos, int len)
{
    return (x >> pos) & ((1u << len) - 1u);
}

int main(void)
{
    unsigned date = 0x58CF;

    printf("%02u.%02u.%u\n", get_field(date, 0, 5), get_field(date, 5, 4), 1980 + get_field(date, 9, 7));
    return 0;
}
```

Эта функция годится для длины до 31: сдвиг на 32 не определён.

## Собрать из полей

Каждое значение сдвинуть на своё место и объединить через `|`:

```c
#include <stdio.h>

static unsigned make_date(unsigned year, unsigned month, unsigned day)
{
    return ((year - 1980u) << 9) | (month << 5) | day;
}

int main(void)
{
    printf("%04X\n", make_date(2024, 6, 15));
    printf("%d\n", make_date(2024, 6, 15) < make_date(2024, 7, 1));
    return 0;
}
```

Полезное следствие: если старшее поле — самое важное, упакованные даты можно **сравнивать как числа**.

Слишком большое значение испортит соседние поля: день 40 изменил бы месяц. Поэтому значения проверяют или обрезают маской.

## Изменить поле

Сбросить старое значение маской, поставить новое:

```c
#include <stdio.h>

static unsigned set_field(unsigned x, int pos, int len, unsigned value)
{
    unsigned mask = ((1u << len) - 1u) << pos;

    return (x & ~mask) | ((value << pos) & mask);
}

int main(void)
{
    unsigned date = 0x58CF;

    date = set_field(date, 5, 4, 12);           /* December */
    date = set_field(date, 0, 5, 1);
    printf("%04X\n", date);
    printf("%04X\n", set_field(date, 0, 5, 40));    /* 40 is cut to 5 bits: 8 */
    return 0;
}
```

Просто `x |= value << pos` здесь не годится: старые единицы останутся.

## Байты числа

Байты — это поля по 8 битов:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t x = 0x12345678;
    uint8_t b[4];
    uint32_t y = 0;

    for (int i = 0; i < 4; i++) {
        b[i] = (uint8_t)(x >> (8 * i));         /* the low byte first */
    }
    printf("%02X %02X %02X %02X\n", b[0], b[1], b[2], b[3]);
    for (int i = 0; i < 4; i++) {
        y |= (uint32_t)b[i] << (8 * i);
    }
    printf("%08X\n", (unsigned)y);
    return 0;
}
```

Приведение `(uint32_t)b[i]` обязательно: без него байт станет `int`, и `b[3] << 24` может попасть в знаковый бит.

## Порядок байтов

В памяти байты числа тоже лежат по очереди, но порядок зависит от процессора:

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 0x12345678;
    const unsigned char *p = (const unsigned char *)&x;

    printf("%02X %02X %02X %02X\n", p[0], p[1], p[2], p[3]);
    return 0;
}
```

Младший байт первым — **little-endian** (x86, большинство ARM), старший первым — **big-endian** (сетевые протоколы, часть микроконтроллеров). Код со **сдвигами** из предыдущего примера от этого не зависит: он работает со значением, а не с памятью. Поэтому файлы и пакеты разбирают сдвигами:

```c
#include <stdio.h>
#include <stdint.h>

static int write_u16_be(uint16_t x, FILE *f)
{
    fputc(x >> 8, f);               /* the high byte first */
    return fputc(x & 0xFF, f);
}

int main(void)
{
    FILE *f = fopen("be.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    write_u16_be(0x1234, f);
    write_u16_be(500, f);
    fclose(f);
    return 0;
}
```

> [!EMBEDDED]
> Датчик отдаёт 12-битное измерение двумя байтами: `value = ((uint16_t)high << 4) | (low >> 4);`. Такие строки есть почти в каждом драйвере. Контрольные суммы и разбор пакетов — в уроке [Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3).

```quiz
? Сколько битов нужно для чисел от 0 до 100?
= 7

? Как прочитать поле длиной 3 с позиции 4?
+ `(x >> 4) & 7u`
- `(x & 7u) >> 4`
- `(x >> 3) & 15u`

? Что нужно сделать перед записью нового значения в поле?
+ сбросить старое маской
- сдвинуть всё число
- ничего, достаточно `|=`

? Число 0x0A0B, порядок big-endian. Какой байт первый (без 0x)?
= 0A

? Почему файлы разбирают сдвигами, а не `fread` в `unsigned`?
+ результат не зависит от порядка байтов процессора
- сдвиги быстрее чтения
- `fread` не читает числа
```

## Практика

````task
id: rgb-565
title: Цвет RGB565
---
Маленькие экраны хранят цвет в 16 битах: красный 5 битов (старшие), зелёный 6, синий 5. Команды:

- `p r g b` — упаковать составляющие 0–255: у каждой берутся старшие 5, 6 и 5 битов. Печатается `0xF81F`;
- `u x` — распаковать (число шестнадцатеричное, `%x`) и напечатать `r g b` в диапазоне 0–255: младшие недостающие биты заполняются старшими битами той же составляющей (`(v << 3) | (v >> 2)` для 5 битов, `(v << 2) | (v >> 4)` для 6).
---starter
#include <stdio.h>

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

static unsigned pack(unsigned r, unsigned g, unsigned b)
{
    return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

static unsigned expand5(unsigned v)
{
    return (v << 3) | (v >> 2);
}

static unsigned expand6(unsigned v)
{
    return (v << 2) | (v >> 4);
}

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        unsigned r, g, b, x;

        if (cmd == 'p' && scanf("%u %u %u", &r, &g, &b) == 3) {
            printf("0x%04X\n", pack(r, g, b));
        } else if (cmd == 'u' && scanf("%x", &x) == 1) {
            printf("%u %u %u\n", expand5((x >> 11) & 0x1Fu), expand6((x >> 5) & 0x3Fu), expand5(x & 0x1Fu));
        }
    }
    return 0;
}
---tests
stdin: p 255 0 255 p 255 255 255 p 10 20 30 u f81f u ffff
stdout:
0xF81F
0xFFFF
0x08A3
255 0 255
255 255 255
===
stdin: p 0 0 0 p 7 3 7 p 8 4 8 u 0841 u 8410
stdout:
0x0000
0x0000
0x0821
8 8 8
132 130 132
---hint
Упаковка: отбросить лишние младшие биты сдвигом вправо, поставить на место сдвигом влево, объединить.
````

````task
id: ip-network
title: Адрес сети
---
Адрес IPv4 — 32 бита, записанные четырьмя байтами: `192.168.10.37/24`. Число после черты — сколько старших битов относится к сети. Для каждой строки напечатайте адрес сети (остальные биты — нули), последний адрес (остальные — единицы) и сколько всего адресов: `192.168.10.0 192.168.10.255 256`. Плохая запись (байт больше 255, длина не от 1 до 32) — `bad address`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    char line[50];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static void print_address(uint32_t a)
{
    printf("%u.%u.%u.%u ", (unsigned)(a >> 24), (unsigned)((a >> 16) & 0xFFu), (unsigned)((a >> 8) & 0xFFu), (unsigned)(a & 0xFFu));
}

static int parse(const char *s, uint32_t *address, unsigned *len)
{
    unsigned b[4];

    if (sscanf(s, "%u.%u.%u.%u/%u", &b[0], &b[1], &b[2], &b[3], len) != 5 || *len < 1 || *len > 32) {
        return 0;
    }
    *address = 0;
    for (int i = 0; i < 4; i++) {
        if (b[i] > 255) {
            return 0;
        }
        *address = (*address << 8) | b[i];
    }
    return 1;
}

int main(void)
{
    char line[50];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint32_t address, mask;
        unsigned len;

        if (!parse(line, &address, &len)) {
            printf("bad address\n");
            continue;
        }
        mask = 0xFFFFFFFFu << (32 - len);           /* len is 1..32: the shift is 0..31 */
        print_address(address & mask);
        print_address(address | ~mask);
        printf("%u\n", (unsigned)(~mask + 1u));
    }
    return 0;
}
---rules
require /<</ Используются сдвиги.
---tests
stdin: 192.168.10.37/24\n10.1.2.3/8\n172.16.5.200/20
stdout:
192.168.10.0 192.168.10.255 256
10.0.0.0 10.255.255.255 16777216
172.16.0.0 172.16.15.255 4096
===
stdin: 1.2.3.4/32\n200.0.0.1/1\n1.2.3.256/8\n1.2.3.4/0\n5.5.5.5/30
stdout:
1.2.3.4 1.2.3.4 1
128.0.0.0 255.255.255.255 2147483648
bad address
bad address
5.5.5.4 5.5.5.7 4
---hint
Маска сети — `0xFFFFFFFF`, сдвинутое влево на `32 - len`. Сеть — `&` с маской, последний адрес — `|` с её инверсией, количество — инверсия плюс 1.
````
