---
id: bits-2-2
title: Флаги и битовые множества
summary: Набор флагов в одном числе — enum с масками, комбинации, печать флагов по таблице. Битовое множество — массив слов, макросы для бита с номером n, операции над множествами через & | ^ ~. Решето Эратосфена на битах.
sources: James «Deep C Dives» (2024), Dive 5; Mailund «Pointers in C Programming» (2021), гл. 6 «Sieve of Eratosthenes»; K&R 2nd ed., гл. 6.9 (флаги и битовые поля); Prata «C Primer Plus», гл. 15
---

## Флаги

Когда у объекта много свойств вида «да/нет», их удобно хранить в одном целом: **каждый бит — отдельный флаг**. Так устроены режимы `open` (`O_CREAT | O_TRUNC`), стили окон в Windows, биты состояния регистров и права файлов.

Флаги объявляют константами-масками, удобнее всего через `enum`:

```c debug
#include <stdio.h>

enum text_style {
    STYLE_BOLD      = 1u << 0,
    STYLE_ITALIC    = 1u << 1,
    STYLE_UNDERLINE = 1u << 2,
    STYLE_STRIKE    = 1u << 3,
};

static const struct { unsigned flag; const char *name; } style_names[] = {
    {STYLE_BOLD, "bold"}, {STYLE_ITALIC, "italic"},
    {STYLE_UNDERLINE, "underline"}, {STYLE_STRIKE, "strike"},
};

void print_style(unsigned s)
{
    printf("0x%X:", s);
    if (s == 0)
        printf(" plain");
    for (size_t i = 0; i < sizeof style_names / sizeof style_names[0]; i++)
        if (s & style_names[i].flag)
            printf(" %s", style_names[i].name);
    printf("\n");
}

int main(void)
{
    unsigned s = STYLE_BOLD | STYLE_UNDERLINE;      /* combine */

    print_style(s);
    s |= STYLE_ITALIC;                              /* add */
    s &= ~(unsigned)STYLE_BOLD;                     /* remove */
    print_style(s);
    s ^= STYLE_STRIKE | STYLE_ITALIC;               /* toggle two at once */
    print_style(s);
    print_style(0);
    return 0;
}
```

Таблица `{флаг, имя}` позволяет печатать и разбирать флаги без длинной цепочки `if`. Обратите внимание на `~(unsigned)STYLE_BOLD`: константа `enum` имеет тип `int`, и инверсия знакового числа противоречит правилу «битовые операции — только над беззнаковыми».

> [!TIP]
> Флаги в одном числе можно передать в функцию одним аргументом, сравнить за одну операцию (`(s & (A | B)) == (A | B)`) и сохранить в файл одним числом. Это компактнее и быстрее, чем структура из `bool`.

## Битовое множество

Если элементов больше, чем бит в слове, берут **массив слов**. Элемент номер `n` хранится в слове `n / 32`, в бите `n % 32`. Так как 32 — степень двойки, деление и остаток заменяются сдвигом и маской:

```c debug
#include <stdio.h>
#include <stdint.h>

#define WORD_BITS 32u
#define WORDS_FOR(n)        (((n) + WORD_BITS - 1) / WORD_BITS)
#define BS_SET(bs, n)       ((bs)[(n) >> 5] |= UINT32_C(1) << ((n) & 31u))
#define BS_CLEAR(bs, n)     ((bs)[(n) >> 5] &= ~(UINT32_C(1) << ((n) & 31u)))
#define BS_TEST(bs, n)      (((bs)[(n) >> 5] >> ((n) & 31u)) & 1u)

#define N 100u

int main(void)
{
    uint32_t set[WORDS_FOR(N)] = {0};       /* 4 words = 128 bits for 100 elements */

    for (unsigned i = 0; i < N; i += 7)
        BS_SET(set, i);
    BS_CLEAR(set, 14u);
    printf("words: %zu, bytes: %zu (a bool array would take %u)\n", sizeof set / sizeof set[0], sizeof set, N);
    for (unsigned i = 0; i < N; i++)
        if (BS_TEST(set, i))
            printf("%u ", i);
    printf("\n");
    return 0;
}
```

Множество из 100 элементов заняло 16 байт вместо 100 для массива `bool`. Для миллиона элементов это 125 КБ вместо мегабайта.

### Операции над множествами

Над множествами одинакового размера операции выполняются **по словам**, по 32 элемента за раз:

| Операция | Битовая операция |
|---|---|
| объединение `A ∪ B` | `a[i] \| b[i]` |
| пересечение `A ∩ B` | `a[i] & b[i]` |
| разность `A \ B` | `a[i] & ~b[i]` |
| симметрическая разность | `a[i] ^ b[i]` |
| дополнение | `~a[i]` (лишние биты в последнем слове нужно сбросить) |
| `A ⊆ B` | для всех `i`: `(a[i] & ~b[i]) == 0` |

Для небольших множеств хватит и одного слова. Например, набор букв слова — это 26 бит в `uint32_t`:

```c
#include <stdio.h>
#include <stdint.h>
#include <ctype.h>

uint32_t letters(const char *s)
{
    uint32_t m = 0;
    for (; *s; s++)
        if (isalpha((unsigned char)*s))
            m |= UINT32_C(1) << (tolower((unsigned char)*s) - 'a');
    return m;
}

void print_set(uint32_t m)
{
    for (int i = 0; i < 26; i++)
        if (m & (UINT32_C(1) << i))
            putchar('a' + i);
    putchar('\n');
}

int main(void)
{
    uint32_t a = letters("pointer"), b = letters("printer");

    printf("pointer:    "); print_set(a);
    printf("printer:    "); print_set(b);
    printf("both:       "); print_set(a & b);
    printf("either:     "); print_set(a | b);
    printf("only first: "); print_set(a & ~b);
    printf("anagram letters equal: %d\n", a == b);
    return 0;
}
```

## Решето Эратосфена на битах

Решето отмечает составные числа: для каждого простого `p` вычёркиваются `p*p`, `p*p + p` и так далее. Mailund разбирает его в главе о работе с массивами. Хранить отметки в битах — классическая оптимизация: решето до миллиона помещается в 125 КБ. А если не хранить чётные числа, то в 62,5 КБ.

```c
#include <stdio.h>
#include <stdint.h>

#define LIMIT 100u
#define BS_SET(bs, n)   ((bs)[(n) >> 5] |= UINT32_C(1) << ((n) & 31u))
#define BS_TEST(bs, n)  (((bs)[(n) >> 5] >> ((n) & 31u)) & 1u)

int main(void)
{
    uint32_t composite[(LIMIT + 31) / 32] = {0};
    unsigned count = 0;

    BS_SET(composite, 0u);
    BS_SET(composite, 1u);
    for (unsigned p = 2; p * p < LIMIT; p++)
        if (!BS_TEST(composite, p))
            for (unsigned k = p * p; k < LIMIT; k += p)
                BS_SET(composite, k);
    for (unsigned n = 0; n < LIMIT; n++)
        if (!BS_TEST(composite, n)) {
            printf("%u ", n);
            count++;
        }
    printf("\n%u primes below %u\n", count, LIMIT);
    return 0;
}
```

> [!EMBEDDED]
> Битовые множества — обычное дело в RTOS. Например, «группы событий» (*event groups*) во FreeRTOS: задача ждёт, пока в слове событий не установятся нужные биты (`xEventGroupWaitBits` с маской и режимом «все» или «любой»). А планировщики многих ОС реального времени хранят в битовой маске готовые к работе приоритеты и находят старший из них одной инструкцией `clz`.

```quiz
? В каком слове и каком бите массива `uint32_t` хранится элемент 70?
+ слово 2, бит 6
- слово 7, бит 0
- слово 2, бит 70
> 70 / 32 = 2, 70 % 32 = 6.

? Какой операцией получить элементы, которые есть в `A`, но нет в `B`?
+ `a & ~b`
- `a ^ b`
- `a | ~b`

? Сколько слов `uint32_t` нужно для множества из 33 элементов?
= 2

? Флаги: `s = A | C`. Что даёт `(s & (A | B)) == (A | B)`?
+ ложь: флаг `B` не установлен
- истину: флаг `A` установлен
```

## Упражнения

````task
id: bits-ex-2-3
title: Упражнение B2-3. Панграммы и общие буквы
---
**Панграмма** — фраза, в которой есть все 26 букв латинского алфавита. Программа читает строки до конца ввода. Для каждой строки она печатает число **различных** букв, `pangram` или список недостающих букв (`missing: ...`). В конце печатает буквы, которые встретились **во всех** строках (`common: ...`; если таких нет — `common: none`).

Используйте маски из 26 бит. Регистр букв не важен.
---starter
#include <stdio.h>
#include <stdint.h>
#include <ctype.h>

int main(void)
{
    char line[300];

    while (fgets(line, sizeof line, stdin)) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <ctype.h>

#define ALL_LETTERS ((UINT32_C(1) << 26) - 1)

uint32_t letters(const char *s)
{
    uint32_t m = 0;
    for (; *s; s++)
        if (isalpha((unsigned char)*s))
            m |= UINT32_C(1) << (tolower((unsigned char)*s) - 'a');
    return m;
}

unsigned popcount(uint32_t x)
{
    unsigned n = 0;
    for (; x; x &= x - 1)
        n++;
    return n;
}

void print_set(uint32_t m)
{
    for (int i = 0; i < 26; i++)
        if (m & (UINT32_C(1) << i))
            putchar('a' + i);
}

int main(void)
{
    char line[300];
    uint32_t common = ALL_LETTERS;

    while (fgets(line, sizeof line, stdin)) {
        uint32_t m = letters(line);
        common &= m;
        printf("%u letters, ", popcount(m));
        if (m == ALL_LETTERS)
            printf("pangram\n");
        else {
            printf("missing: ");
            print_set(ALL_LETTERS & ~m);
            printf("\n");
        }
    }
    printf("common: ");
    if (common)
        print_set(common);
    else
        printf("none");
    printf("\n");
    return 0;
}
---tests
stdin: The quick brown fox jumps over the lazy dog\nPack my box with five dozen liquor jugs\nHello, World!
stdout:
26 letters, pangram
26 letters, pangram
7 letters, missing: abcfgijkmnpqstuvxyz
common: dehlorw
===
stdin: abc\nxyz
stdout:
3 letters, missing: defghijklmnopqrstuvwxyz
3 letters, missing: abcdefghijklmnopqrstuvw
common: none
---hint
«Все буквы» — маска `(1u << 26) - 1`. Недостающие — `ALL & ~m`. Общие для всех строк — пересечение: начните с `ALL` и делайте `common &= m`.
````

````task
id: bits-ex-2-4
title: Упражнение B2-4. Битовое множество с операциями
---
Реализуйте множество чисел от 0 до 199 на массиве `uint32_t` и функции:

```c
void bs_add(uint32_t *s, unsigned n);
int  bs_has(const uint32_t *s, unsigned n);
void bs_union(uint32_t *dst, const uint32_t *a, const uint32_t *b);
void bs_inter(uint32_t *dst, const uint32_t *a, const uint32_t *b);
void bs_diff(uint32_t *dst, const uint32_t *a, const uint32_t *b);
unsigned bs_count(const uint32_t *s);
```

Программа читает две строки чисел: множество `A` и множество `B` (числа вне диапазона пропускаются, повторы не важны). Затем печатает `A|B`, `A&B`, `A-B` в порядке возрастания и размер каждого множества в формате `A|B (5): 1 2 3 4 150`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>

#define MAXN 200u
#define WORDS ((MAXN + 31) / 32)

int main(void)
{
    uint32_t a[WORDS] = {0}, b[WORDS] = {0}, r[WORDS];
    char line[1000];

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>

#define MAXN 200u
#define WORDS ((MAXN + 31) / 32)

void bs_add(uint32_t *s, unsigned n)
{
    if (n < MAXN)
        s[n >> 5] |= UINT32_C(1) << (n & 31u);
}

int bs_has(const uint32_t *s, unsigned n)
{
    return n < MAXN && ((s[n >> 5] >> (n & 31u)) & 1u);
}

void bs_union(uint32_t *dst, const uint32_t *a, const uint32_t *b)
{
    for (unsigned i = 0; i < WORDS; i++)
        dst[i] = a[i] | b[i];
}

void bs_inter(uint32_t *dst, const uint32_t *a, const uint32_t *b)
{
    for (unsigned i = 0; i < WORDS; i++)
        dst[i] = a[i] & b[i];
}

void bs_diff(uint32_t *dst, const uint32_t *a, const uint32_t *b)
{
    for (unsigned i = 0; i < WORDS; i++)
        dst[i] = a[i] & ~b[i];
}

unsigned bs_count(const uint32_t *s)
{
    unsigned n = 0;
    for (unsigned i = 0; i < WORDS; i++)
        for (uint32_t w = s[i]; w; w &= w - 1)
            n++;
    return n;
}

void read_set(uint32_t *s, char *line)
{
    for (char *tok = strtok(line, " \t\n"); tok; tok = strtok(NULL, " \t\n")) {
        long v = strtol(tok, NULL, 10);
        if (v >= 0 && v < (long)MAXN)
            bs_add(s, (unsigned)v);
    }
}

void print_set(const char *name, const uint32_t *s)
{
    printf("%s (%u):", name, bs_count(s));
    for (unsigned n = 0; n < MAXN; n++)
        if (bs_has(s, n))
            printf(" %u", n);
    printf("\n");
}

int main(void)
{
    uint32_t a[WORDS] = {0}, b[WORDS] = {0}, r[WORDS];
    char line[1000];

    if (fgets(line, sizeof line, stdin))
        read_set(a, line);
    if (fgets(line, sizeof line, stdin))
        read_set(b, line);
    bs_union(r, a, b);
    print_set("A|B", r);
    bs_inter(r, a, b);
    print_set("A&B", r);
    bs_diff(r, a, b);
    print_set("A-B", r);
    return 0;
}
---tests
stdin: 1 2 3 150 2 500\n3 4 150 199 -1
stdout:
A|B (6): 1 2 3 4 150 199
A&B (2): 3 150
A-B (2): 1 2
===
stdin: 31 32 63 64\n
stdout:
A|B (4): 31 32 63 64
A&B (0):
A-B (4): 31 32 63 64
---hint
Номер слова — `n >> 5` (то же, что `n / 32`), номер бита — `n & 31` (то же, что `n % 32`). Операции над множествами — цикл по словам.
````
