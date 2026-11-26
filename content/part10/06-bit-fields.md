---
id: bit-fields
title: Битовые поля
summary: Поля структуры заданной ширины, что с ними можно и нельзя, размер структуры, что зависит от компилятора, сравнение с масками, объединение для просмотра битов, биты числа float и memcpy.
sources: Прата, гл. 15 («Bit Fields», «Bit Fields and Bitwise Operators»); Кочан, гл. 12 («Bit Fields»); King, гл. 20.2–20.3; K&R, разд. 6.9; Barr Group, правило 5.5; MISRA C:2012, правила 6.1 и 6.2
---

## Поле с шириной

Члену структуры можно указать, сколько **битов** он занимает:

```c
#include <stdio.h>

typedef struct {
    unsigned bold   : 1;        /* 0..1 */
    unsigned italic : 1;
    unsigned align  : 2;        /* 0..3 */
    unsigned size   : 7;        /* 0..127 */
} font_t;

int main(void)
{
    font_t f = { 0 };

    f.bold = 1;
    f.align = 2;
    f.size = 24;
    printf("%u %u %u %u\n", f.bold, f.italic, f.align, f.size);
    printf("%d bytes\n", (int)sizeof f);
    return 0;
}
```

Вместо сдвигов и масок — обычные имена. Сдвиги и маски напишет компилятор.

## Что нужно знать

- Тип поля — `unsigned`, `signed int` или `_Bool`. Просто `int` не пишут: знаковое ли оно, решает компилятор. Этого же требует MISRA (6.1).
- Значение, которое не помещается, обрезается: в 3 бита войдут числа 0–7.
- Взять **адрес** поля нельзя: `&f.size` — ошибка компиляции. Значит, `scanf` прямо в поле не прочитает.
- Поле без имени пропускает биты: `unsigned : 3;`. Ширина 0 (`unsigned : 0;`) начинает новую ячейку.
- Массивов битовых полей не бывает.

```c
#include <stdio.h>

typedef struct {
    unsigned level : 3;
} small_t;

int main(void)
{
    small_t s = { 0 };
    unsigned x;

    for (x = 5; x < 11; x++) {
        s.level = x & 7u;           /* 8 becomes 0 */
        printf("%u ", s.level);
    }
    printf("\n");
    if (sscanf("6", "%u", &x) == 1) {
        s.level = x;                /* read into a variable first */
    }
    printf("%u\n", s.level);
    return 0;
}
```

Знаковое поле в один бит — ловушка: в нём помещаются только 0 и **−1** (MISRA, правило 6.2).

## Что решает компилятор

Стандарт **не** определяет:

- с какого бита начинается первое поле — с младшего или со старшего;
- может ли поле пересекать границу ячейки;
- сколько места займёт структура.

Поэтому битовые поля годятся, чтобы экономить память **внутри** программы. Для того, что уходит наружу — файлы, сеть, регистры, — берут маски и сдвиги из прошлого урока: там положение каждого бита записано явно.

| | Битовые поля | Маски и сдвиги |
|---|---|---|
| читать и писать код | проще | сложнее |
| положение битов | выбирает компилятор | задаёте вы |
| изменить сразу несколько | по одному | одной операцией |
| файлы, сеть, регистры | нет | да |

## Когда экономия имеет смысл

Один флаг в `int` занимает 32 бита вместо одного. Для десятка переменных это неважно, для массива из миллиона структур — заметно:

```c
#include <stdio.h>

typedef struct {
    int suit, rank, face_up;
} big_card_t;

typedef struct {
    unsigned suit    : 2;
    unsigned rank    : 4;
    unsigned face_up : 1;
} card_t;

int main(void)
{
    printf("%d %d\n", (int)sizeof(big_card_t), (int)sizeof(card_t));
    return 0;
}
```

За экономию памяти платят скоростью: каждое обращение — сдвиг и маска.

## Посмотреть на биты

`union` позволяет прочитать те же байты как другой тип:

```c
#include <stdio.h>
#include <stdint.h>

typedef union {
    uint32_t word;
    uint8_t bytes[4];
} view_t;

int main(void)
{
    view_t v;

    v.word = 0x12345678;
    printf("%02X %02X\n", v.bytes[0], v.bytes[3]);
    return 0;
}
```

Переносимый способ для любых типов — `memcpy`:

```c
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    float f = -6.5f;
    uint32_t bits;

    memcpy(&bits, &f, sizeof bits);
    printf("%08X\n", (unsigned)bits);
    printf("sign %u, exponent %u, mantissa 0x%06X\n",
           (unsigned)(bits >> 31), (unsigned)((bits >> 23) & 0xFFu), (unsigned)(bits & 0x7FFFFFu));
    return 0;
}
```

`float` устроен так: знак (1 бит), порядок (8 битов, хранится с прибавкой 127), мантисса (23 бита, первая единица не хранится).

```bits width="32" a="0xC0D00000" fields="sign:1 exponent:8 mantissa:23"
```

−6,5 = −1,625 · 2²: знак 1, порядок 2 + 127 = 129, мантисса 0,625 · 2²³ = `0x500000`.

> [!WARNING]
> Запись `*(uint32_t *)&f` похожа по смыслу, но это **неопределённое поведение**: читать объект через указатель на другой тип нельзя (strict aliasing), и с оптимизацией такой код ломается.

> [!EMBEDDED]
> Производители часто описывают регистры битовыми полями, потому что пишут под **один** компилятор. Для своего кода Barr Group (5.5) советует следить за расположением битов и проверять размер через `_Static_assert`. Сравнение — в уроке [Регистры периферии](#/l/bits-3-1).

```quiz
? Какое наибольшее значение у поля `unsigned x : 5`?
= 31

? Можно ли написать `scanf("%u", &f.size)` для битового поля?
+ нет: у поля нет адреса
- да

? Что определяет порядок битовых полей в памяти?
+ компилятор
- порядок объявления, одинаково везде
- операционная система

? Чем разбирать заголовок сетевого пакета?
+ масками и сдвигами
- битовыми полями
- `strtok`

? Как правильно получить биты числа `float`?
+ `memcpy(&bits, &f, sizeof bits)`
- `bits = (uint32_t)f`
- `bits = *(uint32_t *)&f`
```

## Практика

````task
id: packed-cards
title: Колода в битовых полях
---
Опишите `card_t` с битовыми полями `suit` (0–3), `rank` (1–13) и `face_up`. Команды для колоды из 52 карт (карта номер `i`: масть `i / 13`, достоинство `i % 13 + 1`, сначала все закрыты):

- `open i`, `close i` — открыть или закрыть карту;
- `show i` — напечатать карту: достоинство (`A`, `2`–`10`, `J`, `Q`, `K`) и масть (`S`, `H`, `D`, `C`), закрытую — `##`;
- `count` — сколько карт открыто.

Номер вне 0–51 — `no card`. `sizeof(card_t)` не больше 4 — это проверяет `_Static_assert` в заготовке.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    int suit;
    int rank;
    int face_up;
} card_t;

_Static_assert(sizeof(card_t) <= 4, "card_t is too big");

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define CARDS 52

typedef struct {
    unsigned suit    : 2;
    unsigned rank    : 4;
    unsigned face_up : 1;
} card_t;

_Static_assert(sizeof(card_t) <= 4, "card_t is too big");

static void print_card(card_t c)
{
    static const char *const ranks[] = { "?", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K" };

    if (c.face_up) {
        printf("%s%c\n", ranks[c.rank], "SHDC"[c.suit]);
    } else {
        printf("##\n");
    }
}

int main(void)
{
    card_t deck[CARDS];
    char cmd[10];

    for (unsigned i = 0; i < CARDS; i++) {
        deck[i].suit = i / 13 & 3u;
        deck[i].rank = (i % 13 + 1) & 15u;
        deck[i].face_up = 0;
    }
    while (scanf("%9s", cmd) == 1) {
        int i;

        if (strcmp(cmd, "count") == 0) {
            int n = 0;

            for (i = 0; i < CARDS; i++) {
                n += deck[i].face_up;
            }
            printf("%d\n", n);
        } else if (scanf("%d", &i) == 1) {
            if (i < 0 || i >= CARDS) {
                printf("no card\n");
            } else if (strcmp(cmd, "show") == 0) {
                print_card(deck[i]);
            } else {
                deck[i].face_up = (strcmp(cmd, "open") == 0);
            }
        }
    }
    return 0;
}
---rules
require /\w+\s+suit\s*:\s*2\s*;/ Поле `suit` занимает 2 бита.
require /\w+\s+rank\s*:\s*4\s*;/ Поле `rank` занимает 4 бита.
---tests
stdin: show 0 open 0 show 0 open 51 show 51 open 22 show 22 count
stdout:
##
AS
KC
10H
3
===
stdin: open 12 open 13 show 12 show 13 close 12 show 12 count show 52 show -1
stdout:
KS
AH
##
1
no card
no card
---hint
Тип полей — `unsigned`. Читайте номер в обычную переменную: адреса у поля нет.
````

````task
id: float-parts
title: Из чего состоит float
---
Для каждого числа `float` напечатайте `знак порядок мантисса`: знак `+` или `-`, порядок без прибавки 127 и мантиссу шестью шестнадцатеричными цифрами. Особые случаи: ноль — `+ zero` или `- zero`; порядок из одних единиц — `+ inf`, `- inf` или `nan`; нулевой порядок при ненулевой мантиссе — `+ tiny`.

Ввод — шестнадцатеричная запись битов (`%x`), как её хранит память. После разбора на той же строке через ` = ` печатается само число через `%g` (только для обычных чисел и нуля). Число получите из битов через `memcpy`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    unsigned x;

    while (scanf("%x", &x) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    unsigned x;

    while (scanf("%x", &x) == 1) {
        uint32_t bits = x;
        unsigned exponent = (bits >> 23) & 0xFFu;
        unsigned mantissa = bits & 0x7FFFFFu;
        char sign = (bits >> 31) ? '-' : '+';
        float f;

        memcpy(&f, &bits, sizeof f);
        if (exponent == 0xFF) {
            if (mantissa != 0) {
                printf("nan\n");
            } else {
                printf("%c inf\n", sign);
            }
        } else if (exponent == 0 && mantissa != 0) {
            printf("%c tiny\n", sign);
        } else if (exponent == 0) {
            printf("%c zero = %g\n", sign, f);
        } else {
            printf("%c %d %06X = %g\n", sign, (int)exponent - 127, mantissa, f);
        }
    }
    return 0;
}
---rules
require /\bmemcpy\s*\(/ Число получено из битов через `memcpy`.
---tests
stdin: c0d00000 3f800000 41200000 0
stdout:
- 2 500000 = -6.5
+ 0 000000 = 1
+ 3 200000 = 10
+ zero = 0
===
stdin: 80000000 7f800000 ff800000 7fc00000 1 3dcccccd
stdout:
- zero = -0
+ inf
- inf
nan
+ tiny
+ -4 4CCCCD = 0.1
---hint
Знак — бит 31, порядок — биты 30…23, мантисса — биты 22…0. Сначала разберите особые случаи порядка 255 и 0.
````
