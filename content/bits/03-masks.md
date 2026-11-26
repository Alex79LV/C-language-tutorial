---
id: bits-1-3
title: Маски — установить, сбросить, проверить
summary: Четыре базовых действия с битом (установить, сбросить, инвертировать, проверить), маски из нескольких битов, правильные макросы и их ловушки, поля из нескольких битов внутри числа — извлечение и запись. Пример — дата в формате FAT.
sources: «Bit Manipulation Cheat Sheet»; «C Microcontroller Bit Manipulations Explained»; James «Deep C Dives» (2024), Dive 5 («Masks», «A Single Function To Write Bits», «Reading Bits»); K&R 2nd ed., гл. 2.9 (getbits); Barr Group «Embedded C Coding Standard», правило 6.3 (макросы)
---

## Маска

**Маска** — число, в котором единицами отмечены биты, с которыми мы хотим работать. Маска для одного бита `n` — `1u << n`. Для нескольких битов маски объединяются через `|`: `(1u << 3) | (1u << 5)` = `0010 1000`.

Вспомним из прошлого урока: `|` с единицей устанавливает бит, `&` с нулём сбрасывает, `^` с единицей инвертирует. Отсюда четыре действия, которые встречаются в любой программе для микроконтроллера:

```c norun
reg |= (1u << 3);                   /* set bit 3 */
reg &= ~(1u << 3);                  /* clear bit 3 */
reg ^= (1u << 3);                   /* toggle bit 3 */
if (reg & (1u << 3)) { ... }        /* test bit 3 */

reg |= (1u << 3) | (1u << 5);       /* set bits 3 and 5 */
reg &= ~((1u << 3) | (1u << 5));    /* clear bits 3 and 5 */
```

Разберём сброс, он самый хитрый. `1u << 3` — это `0000 1000`. `~` превращает его в `1111 0111`: единицы везде, кроме бита 3. `&` с такой маской оставляет все биты как были (`X & 1 = X`), а бит 3 обнуляет (`X & 0 = 0`).

```c debug
#include <stdio.h>
#include <stdint.h>

void show(const char *what, uint8_t r)
{
    printf("%-14s", what);
    for (int i = 7; i >= 0; i--)
        putchar((r >> i) & 1u ? '1' : '0');
    printf("\n");
}

int main(void)
{
    uint8_t reg = 0x81;                 /* 1000 0001 */

    show("start", reg);
    reg |= (1u << 3);
    show("set 3", reg);
    reg |= (1u << 4) | (1u << 5);
    show("set 4,5", reg);
    reg &= (uint8_t)~(1u << 0);
    show("clear 0", reg);
    reg ^= (1u << 7) | (1u << 6);
    show("toggle 7,6", reg);
    printf("bit 5 is %s, bit 0 is %s\n", (reg & (1u << 5)) ? "set" : "clear",
           (reg & (1u << 0)) ? "set" : "clear");
    return 0;
}
```

> [!NOTE]
> Проверка `reg & (1u << 5)` даёт не 1, а **значение бита на его месте**, здесь 32. Для `if` это неважно (любое ненулевое значение — истина). Но если результат нужно сохранить как 0 или 1, пишите `!!(reg & (1u << 5))` или `(reg >> 5) & 1u`.

## Макросы и их ловушки

Шпаргалка по битам предлагает такие макросы:

```c norun
#define SET_BIT(byte, bit) (byte |= (1 << bit))
#define BIT_IS_SET(byte, bit) (byte & (1 << bit))
```

Они работают в простых случаях, но у них три недостатка:

1. **Параметры без скобок.** `BIT_IS_SET(x, n + 1)` раскроется в `x & (1 << n + 1)` — тут повезло, `+` сильнее `<<`. А `SET_BIT(x, k ? 2 : 3)` раскроется в `x |= (1 << k ? 2 : 3)`, и это уже совсем другое выражение.
2. **`1` вместо `1u`.** Для бита 31 получается неопределённое поведение.
3. **Имена в нижнем регистре** у похожих библиотечных макросов (`bit_is_set` в avr-libc) маскируют их под функции. Автор шпаргалки сам советует писать свои макросы в верхнем регистре.

Аккуратная версия:

```c
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

#define BIT(n)              (UINT32_C(1) << (n))
#define SET_BITS(x, m)      ((x) |= (m))
#define CLEAR_BITS(x, m)    ((x) &= ~(m))
#define TOGGLE_BITS(x, m)   ((x) ^= (m))
#define ALL_SET(x, m)       (((x) & (m)) == (m))
#define ANY_SET(x, m)       (((x) & (m)) != 0)

int main(void)
{
    uint32_t flags = 0;

    SET_BITS(flags, BIT(0) | BIT(31));
    printf("flags = 0x%08" PRIX32 "\n", flags);
    printf("all of 0,31: %d, all of 0,1: %d, any of 1,31: %d\n",
           ALL_SET(flags, BIT(0) | BIT(31)), ALL_SET(flags, BIT(0) | BIT(1)), ANY_SET(flags, BIT(1) | BIT(31)));
    CLEAR_BITS(flags, BIT(31));
    TOGGLE_BITS(flags, BIT(4));
    printf("flags = 0x%08" PRIX32 "\n", flags);
    return 0;
}
```

Различайте «все биты маски установлены» (`(x & m) == m`) и «хотя бы один установлен» (`(x & m) != 0`). Для маски из одного бита это одно и то же, для нескольких — нет.

> [!EMBEDDED]
> Barr Group (правило 6.3) советует заменять функциональные макросы на `static inline`-функции, если это возможно: у функции есть проверка типов, а аргументы вычисляются ровно один раз. `SET_BITS(*p++, m)` из-за двойной подстановки сдвинул бы указатель дважды. Макросы остаются там, где нужна константа времени компиляции или работа с любым типом.

## Поля из нескольких битов

Часто в одном числе хранится несколько **полей**. Например, дата в файловой системе FAT занимает 16 бит:

```
bit:  15 14 13 12 11 10  9 | 8  7  6  5 | 4  3  2  1  0
      year - 1980 (7 bits) | month (4)  | day (5 bits)
```

Чтобы **прочитать** поле длиной `len` с позиции `pos`: сдвинуть вправо на `pos` и оставить младшие `len` бит маской `(1u << len) - 1`. Это функция `getbits` из K&R (2.9), только позиция отсчитывается от младшего бита поля.

Чтобы **записать** поле: сбросить его биты маской, сдвинутой на место, и установить новое значение, тоже ограниченное маской:

```c debug
#include <stdio.h>
#include <stdint.h>

static inline unsigned get_field(uint32_t x, unsigned pos, unsigned len)
{
    return (x >> pos) & ((1u << len) - 1u);
}

static inline uint32_t set_field(uint32_t x, unsigned pos, unsigned len, unsigned value)
{
    uint32_t mask = ((1u << len) - 1u) << pos;
    return (x & ~mask) | ((value << pos) & mask);
}

int main(void)
{
    uint32_t d = 0;

    d = set_field(d, 9, 7, 2024 - 1980);    /* year */
    d = set_field(d, 5, 4, 11);             /* month */
    d = set_field(d, 0, 5, 20);             /* day */
    printf("packed: 0x%04X\n", (unsigned)d);
    printf("date: %u-%02u-%02u\n", get_field(d, 9, 7) + 1980, get_field(d, 5, 4), get_field(d, 0, 5));

    d = set_field(d, 0, 5, 3);              /* change only the day */
    printf("packed: 0x%04X, day %u, month still %u\n", (unsigned)d, get_field(d, 0, 5), get_field(d, 5, 4));
    return 0;
}
```

`& mask` в `set_field` защищает соседние поля. Если передать значение, которое не помещается в поле (например, день 40), лишние биты отрежутся, а не испортят месяц.

> [!TIP]
> Формулы `(1u << len) - 1` работают при `len` меньше 32. Для поля во всё слово (`len == 32`) сдвиг на 32 — неопределённое поведение, этот случай нужно обрабатывать отдельно.

```quiz
? Какое выражение сбрасывает бит 2 переменной `x`?
+ `x &= ~(1u << 2);`
- `x |= ~(1u << 2);`
- `x &= (1u << 2);`
- `x ^= (1u << 2);`

? Какая маска выделяет младшие 4 бита?
+ `0x0F`
- `0xF0`
- `0x04`

? Как проверить, что в `x` установлены **оба** бита 1 и 3?
+ `(x & 0x0A) == 0x0A`
- `x & 0x0A`
- `(x | 0x0A) == 0x0A`

? Чему равно `(0xABCD >> 4) & 0xF`?
= 12
> Вторая с конца шестнадцатеричная цифра — `C`.
```

## Упражнения

````task
id: bits-ex-1-5
title: Упражнение B1-5. Время в формате FAT
---
Время в FAT тоже занимает 16 бит: часы — биты 15–11 (5 бит), минуты — биты 10–5 (6 бит), секунды **делённые на 2** — биты 4–0 (5 бит). Напишите

```c
uint16_t fat_time_pack(unsigned h, unsigned m, unsigned s);
void fat_time_unpack(uint16_t t, unsigned *h, unsigned *m, unsigned *s);
```

Программа читает строки двух видов: `pack 13 45 31` и `unpack 6DAF` (hex). Для `pack` печатает `0x6DAF`, для `unpack` — время `13:45:30`. Нечётные секунды при упаковке округляются вниз.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t fat_time_pack(unsigned h, unsigned m, unsigned s)
{

}

void fat_time_unpack(uint16_t t, unsigned *h, unsigned *m, unsigned *s)
{

}

int main(void)
{
    char cmd[10];
    unsigned h, m, s, t;

    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "pack") == 0 && scanf("%u %u %u", &h, &m, &s) == 3)
            printf("0x%04X\n", (unsigned)fat_time_pack(h, m, s));
        else if (strcmp(cmd, "unpack") == 0 && scanf("%x", &t) == 1) {
            fat_time_unpack((uint16_t)t, &h, &m, &s);
            printf("%02u:%02u:%02u\n", h, m, s);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t fat_time_pack(unsigned h, unsigned m, unsigned s)
{
    return (uint16_t)(((h & 0x1Fu) << 11) | ((m & 0x3Fu) << 5) | ((s / 2) & 0x1Fu));
}

void fat_time_unpack(uint16_t t, unsigned *h, unsigned *m, unsigned *s)
{
    *h = (t >> 11) & 0x1Fu;
    *m = (t >> 5) & 0x3Fu;
    *s = (t & 0x1Fu) * 2;
}

int main(void)
{
    char cmd[10];
    unsigned h, m, s, t;

    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "pack") == 0 && scanf("%u %u %u", &h, &m, &s) == 3)
            printf("0x%04X\n", (unsigned)fat_time_pack(h, m, s));
        else if (strcmp(cmd, "unpack") == 0 && scanf("%x", &t) == 1) {
            fat_time_unpack((uint16_t)t, &h, &m, &s);
            printf("%02u:%02u:%02u\n", h, m, s);
        }
    }
    return 0;
}
---tests
stdin: pack 13 45 31\nunpack 6DAF\npack 0 0 0\npack 23 59 59\nunpack BF7D\nunpack 0821
stdout:
0x6DAF
13:45:30
0x0000
0xBF7D
23:59:58
01:01:02
---hint
Часы: `(h & 0x1F) << 11`, минуты: `(m & 0x3F) << 5`, секунды: `(s / 2) & 0x1F`. Объедините их через `|`.
````

````task
id: bits-ex-1-6
title: Упражнение B1-6. Права доступа UNIX
---
Права файла в UNIX — 9 бит: по три (`r`, `w`, `x`) для владельца (биты 8–6), группы (5–3) и остальных (2–0). Обычно их пишут восьмеричным числом: `0754` — `rwxr-xr--`. Каждая восьмеричная цифра — ровно три бита.

Напишите `void mode_string(unsigned mode, char out[10])` и `unsigned parse_mode(const char *s)` (обратное преобразование; при ошибке формата верните `~0u`). Программа читает слова: если слово — восьмеричное число, печатает `754 -> rwxr-xr--`, иначе пытается разобрать строку прав и печатает `rw-r--r-- -> 644` или `bad: <слово>`.
---starter
#include <stdio.h>
#include <string.h>

void mode_string(unsigned mode, char out[10])
{

}

unsigned parse_mode(const char *s)
{

}

int main(void)
{
    char w[64];

    while (scanf("%63s", w) == 1) {
        unsigned mode;
        char end;
        if (sscanf(w, "%o%c", &mode, &end) == 1) {
            char buf[10];
            mode_string(mode, buf);
            printf("%o -> %s\n", mode, buf);
        } else if ((mode = parse_mode(w)) != ~0u)
            printf("%s -> %o\n", w, mode);
        else
            printf("bad: %s\n", w);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static const char LETTERS[] = "rwx";

void mode_string(unsigned mode, char out[10])
{
    for (int i = 0; i < 9; i++) {
        unsigned bit = 1u << (8 - i);
        out[i] = (mode & bit) ? LETTERS[i % 3] : '-';
    }
    out[9] = '\0';
}

unsigned parse_mode(const char *s)
{
    unsigned mode = 0;

    if (strlen(s) != 9)
        return ~0u;
    for (int i = 0; i < 9; i++) {
        if (s[i] == LETTERS[i % 3])
            mode |= 1u << (8 - i);
        else if (s[i] != '-')
            return ~0u;
    }
    return mode;
}

int main(void)
{
    char w[64];

    while (scanf("%63s", w) == 1) {
        unsigned mode;
        char end;
        if (sscanf(w, "%o%c", &mode, &end) == 1) {
            char buf[10];
            mode_string(mode, buf);
            printf("%o -> %s\n", mode, buf);
        } else if ((mode = parse_mode(w)) != ~0u)
            printf("%s -> %o\n", w, mode);
        else
            printf("bad: %s\n", w);
    }
    return 0;
}
---tests
stdin: 754 644 0 777 rw-r--r-- rwx------ --x--x--x rwq------ rw-
stdout:
754 -> rwxr-xr--
644 -> rw-r--r--
0 -> ---------
777 -> rwxrwxrwx
rw-r--r-- -> 644
rwx------ -> 700
--x--x--x -> 111
bad: rwq------
bad: rw-
---hint
Символ номер `i` (слева направо, от 0 до 8) соответствует биту `8 - i`, а буква — `"rwx"[i % 3]`.
````
