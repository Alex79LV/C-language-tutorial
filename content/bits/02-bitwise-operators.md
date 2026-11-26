---
id: bits-1-2
title: Битовые операции и сдвиги
summary: Операции & | ^ ~ и их таблицы истинности, сдвиги << и >> как умножение и деление на степени двойки, ловушки — сдвиг знаковых чисел, сдвиг на ширину типа и больше, целочисленное расширение uint8_t, приоритет & ниже ==.
sources: James «Deep C Dives» (2024), Dive 5 «Bits and More Bits» («The Bitwise Operators», «Signed v Unsigned», «Shifting Values»); «C Microcontroller Bit Manipulations Explained»; K&R 2nd ed., гл. 2.9; Seacord «Effective C», 2nd ed., гл. 4; Barr Group «Embedded C Coding Standard», правило 5.3
---

## Четыре логические операции над битами

Битовые операции применяют логическую операцию **к каждой паре битов** отдельно, во всех позициях сразу:

| a | b | `a & b` (И) | `a \| b` (ИЛИ) | `a ^ b` (исключающее ИЛИ) |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

`~a` (НЕ) инвертирует каждый бит. Полезно запомнить, что делает операция с битом `X` и константой. Это основа всех масок из следующего урока:

```
X & 0 = 0     X | 0 = X     X ^ 0 = X
X & 1 = X     X | 1 = 1     X ^ 1 = ~X
```

То есть `&` с нулём **сбрасывает** бит, `|` с единицей **устанавливает**, `^` с единицей **инвертирует**, а остальные биты не меняются.

```c debug
#include <stdio.h>
#include <stdint.h>

void bin8(const char *label, uint8_t x)
{
    printf("%-8s", label);
    for (int i = 7; i >= 0; i--)
        putchar((x >> i) & 1u ? '1' : '0');
    printf("  0x%02X\n", (unsigned)x);
}

int main(void)
{
    uint8_t a = 0xCA;       /* 1100 1010 */
    uint8_t b = 0x0F;       /* 0000 1111 */

    bin8("a", a);
    bin8("b", b);
    bin8("a & b", a & b);
    bin8("a | b", a | b);
    bin8("a ^ b", a ^ b);
    bin8("~a", (uint8_t)~a);
    return 0;
}
```

> [!WARNING]
> Не путайте битовые операции с логическими. `&&`, `||` и `!` работают со значениями «истина» и «ложь» целиком: `2 && 1` равно 1, а `2 & 1` равно 0. Кроме того, `&&` и `||` вычисляют правый операнд не всегда, а `&` и `|` — всегда.

### Свойства XOR

`^` особенно интересна: `x ^ x == 0`, `x ^ 0 == x`, и она обратима: `(x ^ k) ^ k == x`. На этом основаны контрольные суммы, простейшее шифрование, RAID-5 и обмен значений без временной переменной (последний приём — скорее фокус, чем полезный код).

## Сдвиги

`x << n` сдвигает биты влево на `n` позиций, справа вдвигаются нули. Это умножение на `2^n`, пока старшие единицы не уходят за край. `x >> n` сдвигает вправо. Для **беззнаковых** чисел слева вдвигаются нули, и это деление на `2^n` с отбрасыванием остатка.

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 13;            /* 1101 */

    printf("13 << 1 = %u, 13 << 3 = %u\n", x << 1, x << 3);
    printf("13 >> 1 = %u, 13 >> 2 = %u\n", x >> 1, x >> 2);
    printf("1u << 31 = %u = 0x%X\n", 1u << 31, 1u << 31);
    printf("0x80000001u << 1 = 0x%X  (the top bit is lost)\n", 0x80000001u << 1);
    return 0;
}
```

Запись `1u << n` — стандартный способ получить число, у которого установлен только бит `n`. Её мы будем использовать постоянно.

## Ловушки сдвигов

**1. Сдвиг на ширину типа или больше** — неопределённое поведение. Для 32-разрядного `unsigned` нельзя писать `x << 32` и `x >> 32`. Многие процессоры x86 берут количество сдвигов по модулю 32 и возвращают `x` без изменений, так что ошибка выглядит как «ничего не произошло».

**2. Знаковые числа.** Сдвиг влево отрицательного числа или сдвиг, при котором единица попадает в знаковый бит, — неопределённое поведение. Сдвиг вправо отрицательного числа определяется реализацией: gcc копирует знаковый бит (*арифметический сдвиг*), поэтому `-8 >> 1 == -4`, но `-7 >> 1 == -4`, а `-7 / 2 == -3`. Отсюда правило Barr Group 5.3: **битовые операции — только над беззнаковыми типами**.

```c
#include <stdio.h>

int main(void)
{
    int n = -7;

    printf("-7 / 2  = %d\n", n / 2);        /* rounds toward zero */
    printf("-7 >> 1 = %d\n", n >> 1);       /* implementation-defined: here rounds down */
    printf("(unsigned)-7 >> 1 = %u\n", (unsigned)n >> 1);
    return 0;
}
```

**3. `1 << 31`.** Литерал `1` имеет тип `int`, и сдвиг единицы в знаковый бит — неопределённое поведение. Пишите `1u << 31` или `UINT32_C(1) << 31`.

## Ловушка расширения: `~` для uint8_t

Перед любой арифметической или битовой операцией значения типов уже `int` (`char`, `short`, `uint8_t`, `uint16_t`) **расширяются до `int`**. Поэтому `~` от `uint8_t` даёт не 8-битный, а 32-битный результат:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint8_t a = 0x0F;

    printf("~a as int:     0x%X (%d)\n", ~a, ~a);              /* 0xFFFFFFF0 = -16 */
    printf("(uint8_t)~a:   0x%X\n", (unsigned)(uint8_t)~a);    /* 0xF0 */
    printf("~a == 0xF0:    %d\n", ~a == 0xF0);                 /* false! */
    uint8_t b = ~a;                                            /* extra bits are cut off */
    printf("b == 0xF0:     %d\n", b == 0xF0);                  /* true */
    return 0;
}
```

Сравнение `~a == 0xF0` ложно, хотя «по смыслу» должно быть истинным. gcc с `-Wall -Wextra` замечает ловушку: `comparison of promoted ~unsigned with constant`. При присваивании `uint8_t b = ~a;` лишние биты отрежутся, и всё будет в порядке. А в сравнениях и в вычислениях посередине выражения результат нужно явно привести к узкому типу.

## Ловушка приоритета

Битовые операции `&`, `^`, `|` имеют **более низкий** приоритет, чем сравнения `==` и `!=`. Это историческая особенность Си (K&R, 2.9):

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 6;             /* 110: bit 0 is clear */

    if (x & 1 == 0)             /* parsed as x & (1 == 0), that is x & 0 */
        printf("wrong: even\n");
    else
        printf("wrong: odd\n");
    if ((x & 1) == 0)
        printf("right: even\n");
    return 0;
}
```

gcc с `-Wall` предупреждает: `suggest parentheses around comparison in operand of '&'`. Правило: **всегда берите битовые выражения в скобки**.

```quiz
? Чему равно `0xC & 0xA`?
= 8
> `1100 & 1010 = 1000`.

? Чему равно `0xC ^ 0xA`?
= 6
> `1100 ^ 1010 = 0110`.

? Чему равно `5u << 3`?
= 40

? Почему `1 << 31` ошибочно для 32-битного `int`?
+ единица попадает в знаковый бит знакового типа — неопределённое поведение
- сдвигать можно только на 8 позиций
- результат равен нулю

? `uint8_t a = 0; a = ~a;` Чему равно `a`?
= 255
> Результат `~a` — `int` `0xFFFFFFFF`, при присваивании в `uint8_t` остаются младшие 8 бит.

? Как разбирается `x & 0x10 != 0`?
+ `x & (0x10 != 0)`, то есть `x & 1`
- `(x & 0x10) != 0`
```

## Упражнения

````task
id: bits-ex-1-3
title: Упражнение B1-3. Калькулятор битовых операций
---
Программа читает строки вида `A op B`, где `A` и `B` — шестнадцатеричные числа (`%x`), а `op` — одна из операций `&`, `|`, `^`, `<<`, `>>`. Для унарной операции строка выглядит как `~ A`. Все вычисления ведутся в `uint16_t`: результат обрезается до 16 бит. Сдвиги на 16 позиций и больше дают 0 (без неопределённого поведения!).

Для каждой строки выводится результат: `0x00FF & 0x0F0F = 0x000F`, а для `~` — `~0x00FF = 0xFF00`. Для неизвестной операции — `bad op`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    char line[100], op[3];
    unsigned a, b;

    while (fgets(line, sizeof line, stdin)) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t apply(uint16_t a, const char *op, unsigned b, int *ok)
{
    *ok = 1;
    if (strcmp(op, "&") == 0) return a & b;
    if (strcmp(op, "|") == 0) return a | b;
    if (strcmp(op, "^") == 0) return a ^ b;
    if (strcmp(op, "<<") == 0) return b >= 16 ? 0 : (uint16_t)(a << b);
    if (strcmp(op, ">>") == 0) return b >= 16 ? 0 : (uint16_t)(a >> b);
    *ok = 0;
    return 0;
}

int main(void)
{
    char line[100], op[3];
    unsigned a, b;

    while (fgets(line, sizeof line, stdin)) {
        int ok;
        if (sscanf(line, " ~ %x", &a) == 1) {
            printf("~0x%04X = 0x%04X\n", a & 0xFFFFu, (unsigned)(uint16_t)~a);
        } else if (sscanf(line, "%x %2[&|^<>] %x", &a, op, &b) == 3) {
            uint16_t r = apply((uint16_t)a, op, b, &ok);
            if (ok)
                printf("0x%04X %s 0x%04X = 0x%04X\n", a & 0xFFFFu, op, b, (unsigned)r);
            else
                printf("bad op\n");
        } else if (line[strspn(line, " \n")] != '\0')
            printf("bad op\n");
    }
    return 0;
}
---tests
stdin: FF & F0F\nFF | F0F\nFF ^ F0F\n~ FF\n1 << F\n1 << 10\n8000 >> 3\nABCD <> 2
stdout:
0x00FF & 0x0F0F = 0x000F
0x00FF | 0x0F0F = 0x0FFF
0x00FF ^ 0x0F0F = 0x0FF0
~0x00FF = 0xFF00
0x0001 << 0x000F = 0x8000
0x0001 << 0x0010 = 0x0000
0x8000 >> 0x0003 = 0x1000
bad op
---hint
Разбирайте прочитанную строку через `sscanf`: сначала попробуйте формат `" ~ %x"`, потом `"%x %2[&|^<>] %x"`. Формат `%2[...]` читает до двух символов из перечисленного набора.
---hint
Результат `~a` — 32-битный `int`. Приведите его к `uint16_t`, прежде чем печатать.
````

````task
id: bits-ex-1-4
title: Упражнение B1-4. Умножение сдвигами
---
Без операций `*` и `/` напишите:

- `uint32_t mul10(uint32_t x)` — умножение на 10 через сдвиги и сложение;
- `uint32_t mul(uint32_t a, uint32_t b)` — умножение «в столбик»: для каждого установленного бита `b` прибавить `a`, сдвинутое на номер этого бита (так умножают процессоры без аппаратного умножителя);
- `uint32_t div_pow2(uint32_t x, unsigned k, uint32_t *rem)` — деление на `2^k` с остатком (`k < 32`): частное сдвигом, остаток маской.

Программа читает пары `a b` и печатает `mul10(a)`, `mul(a, b)` и результат деления `a` на `2^(b % 32)` в формате `a=13 b=11: 130 143 0 r13`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

uint32_t mul10(uint32_t x)
{

}

uint32_t mul(uint32_t a, uint32_t b)
{

}

uint32_t div_pow2(uint32_t x, unsigned k, uint32_t *rem)
{

}

int main(void)
{
    uint32_t a, b, r;

    while (scanf("%" SCNu32 " %" SCNu32, &a, &b) == 2) {
        uint32_t q = div_pow2(a, b % 32, &r);
        printf("a=%" PRIu32 " b=%" PRIu32 ": %" PRIu32 " %" PRIu32 " %" PRIu32 " r%" PRIu32 "\n",
               a, b, mul10(a), mul(a, b), q, r);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

uint32_t mul10(uint32_t x)
{
    return (x << 3) + (x << 1);         /* 8x + 2x */
}

uint32_t mul(uint32_t a, uint32_t b)
{
    uint32_t result = 0;

    while (b != 0) {
        if (b & 1u)
            result += a;
        a <<= 1;
        b >>= 1;
    }
    return result;
}

uint32_t div_pow2(uint32_t x, unsigned k, uint32_t *rem)
{
    *rem = x & ((UINT32_C(1) << k) - 1);    /* the low k bits */
    return x >> k;
}

int main(void)
{
    uint32_t a, b, r;

    while (scanf("%" SCNu32 " %" SCNu32, &a, &b) == 2) {
        uint32_t q = div_pow2(a, b % 32, &r);
        printf("a=%" PRIu32 " b=%" PRIu32 ": %" PRIu32 " %" PRIu32 " %" PRIu32 " r%" PRIu32 "\n",
               a, b, mul10(a), mul(a, b), q, r);
    }
    return 0;
}
---tests
stdin: 13 11\n100 3\n7 0\n65535 65537\n4294967295 31
stdout:
a=13 b=11: 130 143 0 r13
a=100 b=3: 1000 300 12 r4
a=7 b=0: 70 0 7 r0
a=65535 b=65537: 655350 4294967295 32767 r1
a=4294967295 b=31: 4294967286 4294967265 1 r2147483647
---hint
`10x = 8x + 2x = (x << 3) + (x << 1)`.
---hint
Остаток от деления на `2^k` — это младшие `k` бит: маска `(1u << k) - 1` состоит из `k` единиц.
````
