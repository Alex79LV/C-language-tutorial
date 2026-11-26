---
id: bit-shifts
title: Сдвиги
summary: Сдвиг влево и вправо, связь с умножением и делением на степени двойки, 1u << n, перебор битов в цикле, печать в двоичном виде, запреты (ширина типа, отрицательные числа), сдвиг коротких типов.
sources: Прата, гл. 15 («Bitwise Shift Operators»); Кочан, гл. 12 («The Left Shift Operator», «The Right Shift Operator», «A Shift Function»); King, гл. 20.1; K&R, разд. 2.9; MISRA C:2012, правило 12.2
---

## Влево и вправо

`x << n` сдвигает все биты влево на `n` мест. Справа появляются нули, а биты, ушедшие за край, пропадают. `x >> n` сдвигает вправо; у беззнакового числа слева появляются нули.

```bits width="8" a="0x2D" b="1" op="<< >>"
```

Сдвиг влево на 1 — умножение на 2, вправо — деление на 2 с отбрасыванием остатка:

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 45;

    printf("%u %u %u\n", x << 1, x << 2, x << 3);
    printf("%u %u %u\n", x >> 1, x >> 2, x >> 6);
    x <<= 4;
    printf("%u\n", x);
    return 0;
}
```

Писать `x << 1` вместо `x * 2` ради скорости не нужно: компилятор сам выберет быструю команду. Сдвиг пишут там, где речь идёт о **битах**.

## 1u << n

`1u << n` — число, в котором единица стоит только в бите `n`. Это самая частая запись в работе с битами:

```c
#include <stdio.h>

int main(void)
{
    for (int n = 0; n <= 10; n += 2) {
        printf("bit %2d: %5u 0x%03X\n", n, 1u << n, 1u << n);
    }
    printf("%u\n", (1u << 5) - 1);          /* five ones: 11111 */
    return 0;
}
```

`(1u << k) - 1` — ровно `k` единиц в младших разрядах.

## Перебор битов

Бит номер `n` равен `(x >> n) & 1`: сдвинуть его на место младшего и убрать остальные.

```c debug
#include <stdio.h>

static void print_binary(unsigned x, int bits)
{
    for (int n = bits - 1; n >= 0; n--) {
        putchar(((x >> n) & 1u) ? '1' : '0');
    }
    putchar('\n');
}

int main(void)
{
    print_binary(37, 8);
    print_binary(0xF0, 8);
    print_binary(1000, 16);
    return 0;
}
```

Если порядок от младшего к старшему, удобнее сдвигать само число, пока в нём что-то осталось:

```c
#include <stdio.h>

static int count_ones(unsigned x)
{
    int n = 0;

    while (x != 0) {
        n += (int)(x & 1u);
        x >>= 1;
    }
    return n;
}

int main(void)
{
    printf("%d %d %d %d\n", count_ones(0), count_ones(37), count_ones(0xFF), count_ones(~0u));
    return 0;
}
```

## Собрать число

Обратная задача — добавлять биты по одному. Сдвинуть уже собранное и приписать новый бит справа:

```c
#include <stdio.h>

static unsigned from_binary(const char *s)
{
    unsigned x = 0;

    while (*s == '0' || *s == '1') {
        x = (x << 1) | (unsigned)(*s - '0');
        s++;
    }
    return x;
}

int main(void)
{
    printf("%u %u\n", from_binary("100101"), from_binary("11111111"));
    return 0;
}
```

Так же читают биты, которые приходят по проводу один за другим.

## Чего нельзя

**Сдвигать на ширину типа и больше.** Для 32-битного `unsigned` допустимы сдвиги от 0 до 31. `x << 32` — неопределённое поведение, а не ноль:

```c ub
#include <stdio.h>

int main(void)
{
    unsigned x = 1;
    int n = 32;

    printf("%u\n", x << n);
    return 0;
}
```

Учебная машина предупреждает о таком сдвиге, настоящая программа молчит. Процессоры x86 берут число сдвигов по модулю 32, и `x << 32` оказывается равен `x`.

**Сдвигать отрицательные числа.** Влево — неопределённое поведение, вправо — результат выбирает компилятор. Поэтому биты держат в беззнаковых типах.

**Сдвигать `1` в знаковый бит.** `1 << 31` не помещается в `int`. Пишите `1u << 31`.

```c
#include <stdio.h>

int main(void)
{
    unsigned char c = 0x90;

    printf("%X\n", c << 1);                     /* int: nothing is lost */
    printf("%X\n", (unsigned char)(c << 1));    /* 8 bits */
    return 0;
}
```

Короткие типы перед сдвигом превращаются в `int`, поэтому старший бит не пропал. Нужны ровно 8 бит — приводите результат.

> [!TIP]
> Больше о ловушках — в уроке [Битовые операции и сдвиги](#/l/bits-1-2), а о приёмах вроде циклического сдвига — в [Классических битовых приёмах](#/l/bits-2-1).

```quiz
? Чему равно `3u << 4`?
= 48

? Чему равно `100u >> 3`?
= 12

? Какое число даёт `(1u << 4) - 1`?
= 15

? Как получить бит номер 5 числа `x`?
+ `(x >> 5) & 1u`
- `x >> 5`
- `x & 5`

? Чему равно `x << 32` для 32-битного `x`?
+ поведение не определено
- 0
- x
```

## Практика

````task
id: hex-by-hand
title: Шестнадцатеричная запись своими руками
---
Напишите функцию `void to_hex(unsigned x, char *out)`: шестнадцатеричная запись без ведущих нулей, заглавными буквами, для нуля — `"0"`. Используйте сдвиги на 4, `printf` с `%x`/`%X` в программе нет.
---starter
#include <stdio.h>

void to_hex(unsigned x, char *out)
{
    out[0] = '\0';
}

int main(void)
{
    unsigned x;
    char text[9];

    while (scanf("%u", &x) == 1) {
        to_hex(x, text);
        printf("%s\n", text);
    }
    return 0;
}
---solution
#include <stdio.h>

void to_hex(unsigned x, char *out)
{
    static const char digits[] = "0123456789ABCDEF";
    int shift = 28;

    while (shift > 0 && (x >> shift) == 0) {
        shift -= 4;
    }
    for (; shift >= 0; shift -= 4) {
        *out = digits[(x >> shift) & 0xFu];
        out++;
    }
    *out = '\0';
}

int main(void)
{
    unsigned x;
    char text[9];

    while (scanf("%u", &x) == 1) {
        to_hex(x, text);
        printf("%s\n", text);
    }
    return 0;
}
---rules
require />>/ Используется сдвиг вправо.
forbid /\bsprintf\b|\bsnprintf\b|\bitoa\b/ Готовые функции перевода не используются.
---tests
stdin: 0 10 255 4096
stdout:
0
A
FF
1000
===
stdin: 3735928559 4294967295 16 171
stdout:
DEADBEEF
FFFFFFFF
10
AB
---hint
Начните с самой старшей четвёрки битов (сдвиг 28) и пропустите нулевые; цифра — `(x >> shift) & 0xF`.
````

````task
id: gray-code
title: Код Грея
---
В коде Грея соседние числа отличаются ровно одним битом; его применяют датчики поворота. Код числа `x` — это `x ^ (x >> 1)`. Обратно: бит за битом, начиная со старшего, результат — XOR всех битов слева, включая данный.

Команды: `e x` — закодировать, `d g` — раскодировать; печатается десятичное число. `t n` — напечатать таблицу кодов от 0 до 2ⁿ − 1 по одному в строке, двоичной записью из `n` цифр (`n` от 1 до 4).
---starter
#include <stdio.h>

int main(void)
{
    char cmd;
    unsigned x;

    while (scanf(" %c %u", &cmd, &x) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>

static unsigned encode(unsigned x)
{
    return x ^ (x >> 1);
}

static unsigned decode(unsigned g)
{
    unsigned x = 0;

    while (g != 0) {
        x ^= g;
        g >>= 1;
    }
    return x;
}

static void print_binary(unsigned x, int bits)
{
    for (int n = bits - 1; n >= 0; n--) {
        putchar(((x >> n) & 1u) ? '1' : '0');
    }
    putchar('\n');
}

int main(void)
{
    char cmd;
    unsigned x;

    while (scanf(" %c %u", &cmd, &x) == 2) {
        if (cmd == 'e') {
            printf("%u\n", encode(x));
        } else if (cmd == 'd') {
            printf("%u\n", decode(x));
        } else if (cmd == 't') {
            for (unsigned i = 0; i < (1u << x); i++) {
                print_binary(encode(i), (int)x);
            }
        }
    }
    return 0;
}
---tests
stdin: t 2 e 5 d 7
stdout:
00
01
11
10
7
5
===
stdin: e 0 e 1000 d 540 d 4294967295 t 3
stdout:
0
540
1000
2863311530
000
001
011
010
110
111
101
100
---hint
Раскодировать можно без перебора битов: сложите по XOR `g`, `g >> 1`, `g >> 2` и так далее, пока не останется ноль.
````
