---
id: bits-2-1
title: Классические битовые приёмы
summary: Подсчёт единиц методом Кернигана, проверка степени двойки, младший установленный бит, чётность, циклический сдвиг, среднее без переполнения, разворот битов, расширение знака. Почему они работают.
sources: James «Deep C Dives» (2024), Dive 5 («Rotate», «Count the Bits», «Largest Power of 2 that Divides», «Parity», «Swapping Values», «Overflow-Free Average»); K&R 2nd ed., упр. 2-9 и 2-8; Seacord «Effective C», 2nd ed., гл. 4
---

Здесь собраны приёмы, которые встречаются в драйверах, компрессорах, графике и на собеседованиях. Все примеры работают с **беззнаковыми** числами.

## x & (x - 1): убрать младшую единицу

Вычитание единицы меняет младший установленный бит на 0, а все нули правее него — на 1:

```
x       = 0101 1000
x - 1   = 0101 0111
x & (x-1) = 0101 0000     the lowest 1 is gone
```

Отсюда сразу два приёма:

- **подсчёт единиц** (*popcount*): убирать младшую единицу, пока число не станет нулём. Цикл выполнится столько раз, сколько единиц в числе, а не 32. K&R предлагают это в упражнении 2-9, а James цитирует Кернигана;
- **степень двойки**: у неё ровно одна единица, значит, `x & (x - 1) == 0` (и `x != 0`).

```c debug
#include <stdio.h>
#include <stdint.h>

unsigned popcount(uint32_t x)
{
    unsigned n = 0;
    while (x) {
        x &= x - 1;         /* clear the lowest set bit */
        n++;
    }
    return n;
}

int is_pow2(uint32_t x)
{
    return x != 0 && (x & (x - 1)) == 0;
}

int main(void)
{
    uint32_t v[] = {0, 1, 7, 8, 96, 1024, 0xFFFFFFFFu};

    for (int i = 0; i < 7; i++)
        printf("%10u: %2u ones, power of two: %s\n", (unsigned)v[i], popcount(v[i]), is_pow2(v[i]) ? "yes" : "no");
    return 0;
}
```

## x & -x: оставить только младшую единицу

Для беззнакового `x` выражение `-x` равно `~x + 1`. Инверсия меняет все биты, а `+1` возвращает младшую единицу на место. Поэтому `x & -x` оставляет ровно один бит — младший установленный. James называет это «наибольшей степенью двойки, на которую делится `x`»:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t v[] = {12, 40, 7, 1024, 0x80000000u};

    for (int i = 0; i < 5; i++) {
        uint32_t low = v[i] & (0u - v[i]);      /* same as v & -v for unsigned */
        printf("%10u: lowest set bit = %u\n", (unsigned)v[i], (unsigned)low);
    }
    return 0;
}
```

Это используют, например, при обходе установленных битов: взять `low = x & -x`, обработать, убрать `x ^= low`.

## Чётность

**Бит чётности** (*parity*) — 1, если единиц нечётное число. Его добавляют к байту при передаче по UART, чтобы обнаружить одиночную ошибку. XOR всех битов даёт чётность, а сворачивать слово можно пополам:

```c
#include <stdio.h>
#include <stdint.h>

unsigned parity(uint32_t x)
{
    x ^= x >> 16;           /* fold: the parity of x is preserved */
    x ^= x >> 8;
    x ^= x >> 4;
    x ^= x >> 2;
    x ^= x >> 1;
    return x & 1u;
}

int main(void)
{
    uint32_t v[] = {0, 1, 3, 7, 0x80000001u, 0xFFu, 0x1234u};

    for (int i = 0; i < 7; i++)
        printf("0x%08X parity %u\n", (unsigned)v[i], parity(v[i]));
    return 0;
}
```

После каждого шага в младших битах остаётся XOR соответствующих битов обеих половин, а от него чётность не меняется. За 5 шагов все 32 бита сворачиваются в бит 0.

## Циклический сдвиг

При обычном сдвиге вытолкнутые биты теряются. При **циклическом** (*rotate*) они входят с другой стороны. В Си нет такой операции, но её легко собрать из двух сдвигов. Компиляторы узнают этот шаблон и превращают его в одну инструкцию `rol`/`ror`:

```c
#include <stdio.h>
#include <stdint.h>

uint32_t rotl32(uint32_t x, unsigned n)
{
    n &= 31;                                /* avoid shifting by 32 */
    return (x << n) | (x >> ((32 - n) & 31));
}

uint8_t rotl8(uint8_t x, unsigned n)
{
    n &= 7;
    return (uint8_t)((x << n) | (x >> ((8 - n) & 7)));
}

int main(void)
{
    printf("rotl32(0x80000001, 1) = 0x%08X\n", (unsigned)rotl32(0x80000001u, 1));
    printf("rotl32(0x12345678, 8) = 0x%08X\n", (unsigned)rotl32(0x12345678u, 8));
    printf("rotl32(0xDEADBEEF, 0) = 0x%08X\n", (unsigned)rotl32(0xDEADBEEFu, 0));
    printf("rotl8(0x81, 4)        = 0x%02X\n", (unsigned)rotl8(0x81, 4));
    return 0;
}
```

`& 31` во втором сдвиге важен: при `n == 0` иначе получился бы сдвиг на 32 — неопределённое поведение.

## Среднее без переполнения

`(a + b) / 2` переполняется, если `a + b` не помещается в тип. Знаменитая ошибка в двоичном поиске Java просуществовала 9 лет. Битовая формула не переполняется никогда:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t a = 4000000000u, b = 3000000000u;

    printf("(a + b) / 2              = %u  (wrong: a + b overflowed)\n", (unsigned)((a + b) / 2));
    printf("(a & b) + ((a ^ b) >> 1) = %u\n", (unsigned)((a & b) + ((a ^ b) >> 1)));
    printf("b + (a - b) / 2          = %u  (works only because a >= b)\n", (unsigned)(b + (a - b) / 2));
    return 0;
}
```

`a + b` = `2 * (a & b) + (a ^ b)`: общие биты складываются дважды (это перенос), а различающиеся — один раз. Поделив обе части на 2, получим формулу.

## Обмен через XOR

```c norun
a ^= b;
b ^= a;     /* b = b ^ a ^ b = a */
a ^= b;     /* a = a ^ b ^ a = b */
```

Красиво, но на практике хуже обычного обмена через временную переменную: медленнее на современных процессорах и **обнуляет** значение, если `a` и `b` — один и тот же объект (`swap(&x, &x)`). Знать полезно, применять — нет.

## Расширение знака

Поле из `n` бит, которое хранит **знаковое** число в дополнительном коде (например 12-битное значение датчика), нужно расширить до `int32_t`, скопировав знаковый бит во все старшие. Переносимая формула без сдвигов знаковых чисел:

```c
#include <stdio.h>
#include <stdint.h>

/* sign_extend: interpret the low `bits` bits of x as a two's complement number */
int32_t sign_extend(uint32_t x, unsigned bits)
{
    uint32_t m = UINT32_C(1) << (bits - 1);     /* the sign bit of the field */
    x &= (UINT32_C(1) << bits) - 1;             /* drop anything above the field */
    return (int32_t)((x ^ m) - m);
}

int main(void)
{
    printf("%d %d %d %d\n", (int)sign_extend(0x7FF, 12), (int)sign_extend(0x800, 12),
           (int)sign_extend(0xFFF, 12), (int)sign_extend(0x0F, 4));
    return 0;
}
```

Если знаковый бит 0, то `x ^ m` его устанавливает, а `- m` снимает — значение не меняется. Если 1, то `x ^ m` его сбрасывает, а `- m` вычитает `2^(bits-1)`, давая отрицательное число.

> [!NOTE]
> В gcc и clang есть встроенные функции `__builtin_popcount`, `__builtin_ctz` (число нулей справа), `__builtin_clz` (слева), `__builtin_bswap32`. Они компилируются в одну инструкцию процессора, если она есть. В C23 появился стандартный заголовок `<stdbit.h>` с `stdc_count_ones` и похожими функциями. Учебная машина их не поддерживает, поэтому здесь мы пишем всё сами.

```quiz
? Чему равно `x & (x - 1)` для `x = 0b10110000`?
+ `0b10100000`
- `0b10110001`
- `0b00010000`

? Что проверяет `x && !(x & (x - 1))`?
+ что `x` — степень двойки
- что `x` чётно
- что `x` равно 1

? Чему равно `12 & -12` (беззнаково)?
= 4

? Чему равен результат XOR-обмена `a ^= b; b ^= a; a ^= b;`, если `a` и `b` — одна и та же переменная?
+ ноль
- значение не изменится
- неопределённое поведение
```

## Упражнения

````task
id: bits-ex-2-1
title: Упражнение B2-1. Следующая степень двойки
---
Напишите `uint32_t next_pow2(uint32_t x)` — наименьшую степень двойки, не меньшую `x`. Для `x == 0` верните 1, а если результат не помещается в 32 бита (`x > 2^31`) — 0. Не используйте циклы. Приём такой: из `x - 1` «размажьте» старшую единицу на все младшие биты сдвигами и `|`, затем прибавьте 1.

Программа читает числа и печатает `x -> next_pow2(x)`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

uint32_t next_pow2(uint32_t x)
{

}

int main(void)
{
    uint32_t x;

    while (scanf("%" SCNu32, &x) == 1)
        printf("%" PRIu32 " -> %" PRIu32 "\n", x, next_pow2(x));
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

uint32_t next_pow2(uint32_t x)
{
    if (x == 0)
        return 1;
    x--;
    x |= x >> 1;            /* smear the highest 1 to the right */
    x |= x >> 2;
    x |= x >> 4;
    x |= x >> 8;
    x |= x >> 16;
    return x + 1;           /* 0xFFFFFFFF + 1 wraps to 0: too big */
}

int main(void)
{
    uint32_t x;

    while (scanf("%" SCNu32, &x) == 1)
        printf("%" PRIu32 " -> %" PRIu32 "\n", x, next_pow2(x));
    return 0;
}
---tests
stdin: 0 1 2 3 5 64 65 1000 2147483648 2147483649
stdout:
0 -> 1
1 -> 1
2 -> 2
3 -> 4
5 -> 8
64 -> 64
65 -> 128
1000 -> 1024
2147483648 -> 2147483648
2147483649 -> 0
---hint
`x - 1` нужен, чтобы точная степень двойки не удвоилась. После пяти шагов `x |= x >> k` (k = 1, 2, 4, 8, 16) все биты ниже старшей единицы становятся единицами.
---hint
Для `x > 2^31` после «размазывания» получится `0xFFFFFFFF`, и `+1` по модулю 2^32 даст 0 — ровно то, что нужно.
````

````task
id: bits-ex-2-2
title: Упражнение B2-2. Разворот битов
---
Напишите `uint8_t reverse8(uint8_t x)` (бит 0 меняется местами с битом 7, бит 1 — с битом 6 и т. д.) и `uint32_t reverse32(uint32_t x)`. Для `reverse32` используйте приём «разделяй и властвуй»: поменяйте местами соседние биты, затем соседние пары, четвёрки, байты и половины слова — 5 шагов с масками `0x55555555`, `0x33333333`, `0x0F0F0F0F`, `0x00FF00FF`.

Также выведите, является ли число **палиндромом** в 8-битной записи (`reverse8(x) == x`). Программа читает hex-числа.
---starter
#include <stdio.h>
#include <stdint.h>

uint8_t reverse8(uint8_t x)
{

}

uint32_t reverse32(uint32_t x)
{

}

int main(void)
{
    unsigned x;

    while (scanf("%x", &x) == 1)
        printf("%08X: r8 %02X%s r32 %08X\n", x, (unsigned)reverse8((uint8_t)x),
               reverse8((uint8_t)x) == (uint8_t)x ? " (palindrome)" : "", (unsigned)reverse32(x));
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

uint8_t reverse8(uint8_t x)
{
    uint8_t r = 0;

    for (int i = 0; i < 8; i++) {
        r = (uint8_t)((r << 1) | (x & 1u));     /* take bits from the right, push from the right */
        x >>= 1;
    }
    return r;
}

uint32_t reverse32(uint32_t x)
{
    x = ((x >> 1) & 0x55555555u) | ((x & 0x55555555u) << 1);   /* swap neighbours */
    x = ((x >> 2) & 0x33333333u) | ((x & 0x33333333u) << 2);   /* swap pairs */
    x = ((x >> 4) & 0x0F0F0F0Fu) | ((x & 0x0F0F0F0Fu) << 4);   /* swap nibbles */
    x = ((x >> 8) & 0x00FF00FFu) | ((x & 0x00FF00FFu) << 8);   /* swap bytes */
    return (x >> 16) | (x << 16);                              /* swap halves */
}

int main(void)
{
    unsigned x;

    while (scanf("%x", &x) == 1)
        printf("%08X: r8 %02X%s r32 %08X\n", x, (unsigned)reverse8((uint8_t)x),
               reverse8((uint8_t)x) == (uint8_t)x ? " (palindrome)" : "", (unsigned)reverse32(x));
    return 0;
}
---tests
stdin: 1 80 81 F0 12345678 0 FFFFFFFF A5
stdout:
00000001: r8 80 r32 80000000
00000080: r8 01 r32 01000000
00000081: r8 81 (palindrome) r32 81000000
000000F0: r8 0F r32 0F000000
12345678: r8 1E r32 1E6A2C48
00000000: r8 00 (palindrome) r32 00000000
FFFFFFFF: r8 FF (palindrome) r32 FFFFFFFF
000000A5: r8 A5 (palindrome) r32 A5000000
---hint
`reverse8` проще всего циклом: забирайте биты из `x` справа (`x & 1`, потом `x >>= 1`) и вдвигайте их в `r` справа (`r = (r << 1) | bit`).
---hint
Маска `0x55555555` — это `0101...0101`, она выделяет чётные биты. `(x >> 1) & 0x55555555` переносит нечётные биты на места чётных, `(x & 0x55555555) << 1` — наоборот.
````
