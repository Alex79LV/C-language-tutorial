---
id: des-4-2
title: Целые — заворот, переполнение и преобразования
summary: Правила INT30-C…INT34-C на примерах атак через поле длины. Заворот беззнаковых при вычитании и умножении размеров, потеря данных при преобразованиях между int, size_t и char, переполнение знаковых, деление на ноль и INT_MIN / -1, сдвиг на ширину типа. Проверка до операции.
sources: SEI CERT C Coding Standard, Rule 04. Integers (INT30-C, INT31-C, INT32-C, INT33-C, INT34-C), Rule 07 (STR34-C); Seacord «Effective C», 2nd ed. (2025), гл. 3 «Arithmetic Types» (Integers, Arithmetic Conversion), гл. 4 (Arithmetic Operators, Bitwise Operators)
---

Почти каждая уязвимость с памятью начинается с **числа**: длины, счётчика, индекса, размера. Число пришло извне, программа что-то из него вычла или на что-то умножила — и получила не то, что думала. Дальше этот размер уходит в `malloc` или `memcpy`, и ошибка в арифметике становится записью за границу буфера.

Основы — проверка переполнения до вычисления, `__builtin_add_overflow`, безопасный размер для `malloc` — были в уроке [Безопасные вычисления с целыми](#/l/safe-integers). Здесь — те же правила глазами атакующего: какое значение надо прислать, чтобы проверка не сработала.

## INT30-C. Беззнаковые не должны заворачиваться

Беззнаковая арифметика в Си определена «по модулю 2ⁿ»: `0u - 1` равно `UINT_MAX`. Это не неопределённое поведение, поэтому ни компилятор, ни машина не предупредят. Но для **размера** заворот почти всегда ошибка.

Типичный пример — длина в заголовке пакета, которая включает сам заголовок:

```c
#include <stdio.h>
#include <stdint.h>

#define HEADER 4u

/* Длина полезных данных из поля длины пакета (длина включает заголовок). */
static uint32_t payload_naive(uint32_t total)
{
    return total - HEADER;               /* при total < 4 — заворот */
}

static int payload_checked(uint32_t total, uint32_t *out)
{
    if (total < HEADER)                  /* проверка ДО вычитания */
        return -1;
    *out = total - HEADER;
    return 0;
}

int main(void)
{
    uint32_t lengths[] = { 20, 4, 3, 0 };
    for (int i = 0; i < 4; i++) {
        uint32_t p;
        printf("total %2u: naive %10u, checked ", (unsigned)lengths[i], (unsigned)payload_naive(lengths[i]));
        if (payload_checked(lengths[i], &p) == 0)
            printf("%u\n", (unsigned)p);
        else
            printf("rejected\n");
    }
    return 0;
}
```

Пакет с длиной 3 даёт «полезных данных» на 4 294 967 295 байт. Если дальше стоит `memcpy(buf, pkt + HEADER, payload)`, программа скопирует всю память, пока не упадёт.

Умножение заворачивается так же: `count * sizeof(struct item)` при `count = 0x40000001` и размере 4 на 32-битной машине даёт 4 — `malloc` выделит 4 байта, а цикл запишет миллиард элементов. Проверка: `count > SIZE_MAX / size` до умножения, или `calloc(count, size)`, который проверяет сам.

**Правило:** для каждой беззнаковой операции с данными извне — проверка, что результат помещается, **до** операции: `a >= b` перед `a - b`, `a <= MAX - b` перед `a + b`, `b == 0 || a <= MAX / b` перед `a * b`.

## INT31-C. Преобразования не должны терять данные

Неявное преобразование между целыми типами молча обрезает старшие биты или меняет знак:

```c
#include <stdio.h>
#include <string.h>
#include <limits.h>

/* Копирует n байт, если n не больше размера буфера. ОШИБКА: n знаковый. */
static int copy_naive(char *dst, size_t size, const char *src, int n)
{
    if (n > (int)size)                   /* -1 > 16 ложно — проверка пройдена */
        return -1;
    printf("  memcpy would get %u bytes\n", (unsigned)(size_t)n);
    (void)dst; (void)src;                /* сам memcpy не вызываем: он записал бы за границу */
    return 0;
}

int main(void)
{
    char buf[16];
    printf("n = 10:\n");
    copy_naive(buf, sizeof buf, "0123456789", 10);
    printf("n = -1:\n");
    copy_naive(buf, sizeof buf, "0123456789", -1);

    unsigned long big = 70000;
    unsigned short port = (unsigned short)big;     /* 70000 не помещается в 16 бит */
    printf("port %u\n", port);

    signed char c = (signed char)0xE9;              /* 'é' в cp1252 */
    printf("as int %d, as unsigned char %d\n", c, (unsigned char)c);
    return 0;
}
```

Длина `-1` проходит проверку `n > size` (оба `int`), а в `memcpy` превращается в `size_t` — 4 294 967 295. Лечение — **беззнаковый тип для размеров** (`size_t`) с самого начала и явная проверка диапазона там, где число переходит из одного типа в другой: `if (v < 0 || v > USHRT_MAX) reject;`.

Последние строки — правило STR34-C: `char` на x86 знаковый, и байт `0xE9` превращается в `-23`. Как индекс таблицы (`table[c]`) или аргумент `isalpha(c)` это выход за границы. Перед расширением — приведение к `unsigned char`.

## INT32-C. Знаковые не должны переполняться

Переполнение знакового — **неопределённое поведение**: оптимизатор считает, что его не бывает, и может выбросить проверку вида `if (a + b < a)`. Проверять надо, не вычисляя переполняющееся выражение:

```c
#include <stdio.h>
#include <limits.h>

/* a + b без переполнения: 0 — результат в *r, -1 — не помещается. */
static int add_checked(int a, int b, int *r)
{
    if ((b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b))
        return -1;
    *r = a + b;
    return 0;
}

int main(void)
{
    int pairs[][2] = { { 2000000000, 100000000 }, { -2000000000, -200000000 }, { 5, -7 } };
    for (int i = 0; i < 3; i++) {
        int r;
        if (add_checked(pairs[i][0], pairs[i][1], &r) == 0)
            printf("%d + %d = %d\n", pairs[i][0], pairs[i][1], r);
        else
            printf("%d + %d overflows\n", pairs[i][0], pairs[i][1]);
    }
    return 0;
}
```

## INT33-C. Деление: ноль и INT_MIN / -1

У деления два опасных случая: делитель ноль и `INT_MIN / -1` — результат `2³¹` в `int` не помещается. На x86 оба приводят к аппаратному исключению, и программа падает. Если делитель пришёл извне, это готовая атака «отказ в обслуживании». Тот же запрет — на `%`: `INT_MIN % -1` тоже неопределённое поведение.

```c norun
if (d == 0 || (n == INT_MIN && d == -1))
    return -1;                /* отказ: деление невозможно */
q = n / d;
```

## INT34-C. Сдвиг на ширину типа

Сдвиг на отрицательное число битов или на **ширину типа и больше** — неопределённое поведение: `1u << 32` на x86 даёт 1 (процессор берёт число битов по модулю 32), на ARM — 0. Если номер бита приходит извне (номер канала, номер входа), его проверяют: `if (bit >= 32) reject;`. Подробно о сдвигах — в треке Bits, [Битовые операции и сдвиги](#/l/bits-1-2).

> [!EMBEDDED]
> На 8- и 16-битных МК (AVR, MSP430) `int` — 16 бит, и `uint8_t a = 200; a * a` считается в `int`: 40 000 уже переполнение знакового. А `uint16_t` в выражениях продвигается в `int` и становится знаковым. MISRA C (правила 10.x, урок [MISRA. Типы и преобразования](#/l/emb-1-2)) требует явных приведений именно поэтому; CERT говорит то же правилами INT30–INT32.

```quiz
? Чему равно `(uint32_t)3 - 4u`?
= 4294967295

? Какая проверка верна перед `total - HEADER` для беззнаковых?
+ `if (total < HEADER) reject;`
- `if (total - HEADER < 0) reject;`
- `if ((int)(total - HEADER) < 0) reject;`
> Беззнаковая разность никогда не меньше нуля: вторая проверка всегда ложна. Третья работает не для всех значений.

? Почему `int n = -1` проходит проверку `if (n > (int)size)` и опасен в `memcpy(dst, src, n)`?
+ сравнение знаковое, а в `memcpy` -1 превращается в огромный `size_t`
- memcpy не принимает отрицательные числа и вернёт ошибку
- -1 означает «скопировать всё», это задокументировано

? Какие два деления `int` дают неопределённое поведение?
+ деление на ноль и `INT_MIN / -1`
- деление на ноль и `0 / INT_MIN`
- только деление на ноль

? Чему равно `1u << 32` по стандарту?
+ неопределённое поведение
- 0
- 1
```

## Упражнения

````task
id: des-ex-4-3
title: Упражнение D4-3. Заголовок пакета
---
Пакет протокола: 2 байта длины (старший первым), 1 байт типа, затем полезные данные. Длина считает **весь пакет вместе с заголовком** из 3 байтов.

Программа получает пакеты строками шестнадцатеричных байтов. Для каждого печатайте:

- `type <тип> payload <n> sum <сумма байтов данных>` — пакет правильный;
- `bad length` — поле длины меньше 3 (заголовок не помещается);
- `truncated` — поле длины больше, чем пришло байтов;
- `too short` — в строке меньше 3 байтов (нет даже заголовка).

Лишние байты после пакета не ошибка — их не учитывайте. Заготовка вычитает 3 из длины без проверки и печатает, что получилось.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char line[512];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t pkt[200];
        unsigned n = 0, b;
        int used;
        const char *p = line;
        while (n < sizeof pkt && sscanf(p, "%2x%n", &b, &used) == 1) {
            pkt[n++] = (uint8_t)b;
            p += used;
        }
        unsigned total = ((unsigned)pkt[0] << 8) | pkt[1];
        unsigned payload = total - 3u;
        printf("type %u payload %u\n", (unsigned)pkt[2], payload);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define HEADER 3u

int main(void)
{
    char line[512];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t pkt[200];
        unsigned n = 0, b;
        int used;
        const char *p = line;
        while (n < sizeof pkt && sscanf(p, "%2x%n", &b, &used) == 1) {
            pkt[n++] = (uint8_t)b;
            p += used;
        }
        if (n < HEADER) {                          /* читать pkt[0..2] можно только после этой проверки */
            printf("too short\n");
            continue;
        }
        unsigned total = ((unsigned)pkt[0] << 8) | pkt[1];
        if (total < HEADER) {                      /* INT30-C: проверка до вычитания */
            printf("bad length\n");
            continue;
        }
        if (total > n) {                           /* длина из пакета не больше того, что пришло */
            printf("truncated\n");
            continue;
        }
        unsigned payload = total - HEADER, sum = 0;
        for (unsigned i = 0; i < payload; i++)
            sum += pkt[HEADER + i];
        printf("type %u payload %u sum %u\n", (unsigned)pkt[2], payload, sum);
    }
    return 0;
}
---tests
stdin: 00 06 01 0A 14 1E\n00 03 07\n00 02 01 FF\n00 00 05\n00 40 01 01 02\n00 05 02 10 20 30 40\n00 06\n
stdout:
type 1 payload 3 sum 60
type 7 payload 0 sum 0
bad length
bad length
truncated
type 2 payload 2 sum 48
too short
---hint
Порядок проверок: сначала хватает ли байтов на заголовок (`n < 3`), потом поле длины не меньше заголовка (`total < 3` — до вычитания!), потом не больше пришедшего (`total > n`). Только после этого `total - 3` безопасно.
````

````task
id: des-ex-4-4
title: Упражнение D4-4. Калькулятор без неопределённого поведения
---
Калькулятор получает команды `<op> <a> <b>` над 32-битными числами:

- `add`, `sub`, `mul` — для `int32_t`; если результат не помещается — `error: overflow`;
- `div`, `mod` — для `int32_t`; делитель 0 — `error: division by zero`, `-2147483648 / -1` (и `mod` с теми же числами) — `error: overflow`;
- `shl` — `uint32_t a << b`; если `b` от 32 и больше — `error: shift`, если старшие единицы уходят за край — `error: overflow`.

Иначе печатается результат. Ни одна ветка не должна выполнять операцию, которая переполняется: проверка — до операции. Числа читаются словами, разбираются `strtoll` в `long long` и проверяются на диапазон своего типа (`int32_t` или `uint32_t`), вне диапазона — `error: range`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char op[8], sa[32], sb[32];

    while (scanf("%7s %31s %31s", op, sa, sb) == 3) {
        long long a = strtoll(sa, NULL, 10), b = strtoll(sb, NULL, 10);
        if (strcmp(op, "add") == 0)
            printf("%d\n", (int)((uint32_t)a + (uint32_t)b));
        else
            printf("0\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

static int fits_i32(long long v) { return v >= INT32_MIN && v <= INT32_MAX; }

int main(void)
{
    char op[8], sa[32], sb[32];

    while (scanf("%7s %31s %31s", op, sa, sb) == 3) {
        long long a = strtoll(sa, NULL, 10), b = strtoll(sb, NULL, 10);   /* числа во вводе не длиннее 19 цифр */
        if (strcmp(op, "shl") == 0) {
            if (a < 0 || a > UINT32_MAX || b < 0 || b > UINT32_MAX) {
                printf("error: range\n");
            } else if (b >= 32) {
                printf("error: shift\n");                       /* INT34-C */
            } else if (((uint32_t)a >> (31 - b)) >> 1 != 0) {   /* единицы, которые уйдут за край */
                printf("error: overflow\n");
            } else {
                printf("%lu\n", (unsigned long)((uint32_t)a << b));
            }
            continue;
        }
        if (!fits_i32(a) || !fits_i32(b)) {
            printf("error: range\n");
            continue;
        }
        int32_t x = (int32_t)a, y = (int32_t)b;
        if (strcmp(op, "add") == 0) {
            if ((y > 0 && x > INT32_MAX - y) || (y < 0 && x < INT32_MIN - y))
                printf("error: overflow\n");
            else
                printf("%ld\n", (long)(x + y));
        } else if (strcmp(op, "sub") == 0) {
            if ((y < 0 && x > INT32_MAX + y) || (y > 0 && x < INT32_MIN + y))
                printf("error: overflow\n");
            else
                printf("%ld\n", (long)(x - y));
        } else if (strcmp(op, "mul") == 0) {
            long long r = (long long)x * y;                     /* 64 бита: произведение 32-битных помещается */
            if (r < INT32_MIN || r > INT32_MAX)
                printf("error: overflow\n");
            else
                printf("%ld\n", (long)r);
        } else if (strcmp(op, "div") == 0 || strcmp(op, "mod") == 0) {
            if (y == 0)
                printf("error: division by zero\n");            /* INT33-C */
            else if (x == INT32_MIN && y == -1)
                printf("error: overflow\n");
            else
                printf("%ld\n", (long)(op[0] == 'd' ? x / y : x % y));
        } else {
            printf("error: unknown op\n");
        }
    }
    return 0;
}
---tests
stdin: add 2000000000 147483647\nadd 2000000000 147483648\nsub -2147483648 1\nsub 0 -2147483647\nmul 65536 32768\nmul -65536 32768\nmul 46341 46341\ndiv 7 0\ndiv -2147483648 -1\nmod -2147483648 -1\ndiv -7 2\nmod -7 2\nshl 1 31\nshl 1 32\nshl 3 31\nshl 255 24\nadd 3000000000 1\nshl -1 3
stdout:
2147483647
error: overflow
error: overflow
2147483647
error: overflow
-2147483648
error: overflow
error: division by zero
error: overflow
error: overflow
-3
-1
2147483648
error: shift
error: overflow
4278190080
error: range
error: range
---hint
Перед `x + y`: при `y > 0` нужно `x <= INT32_MAX - y`, при `y < 0` — `x >= INT32_MIN - y`. Умножение 32-битных точно считается в `long long`. Сдвиг `a << b` теряет единицы, если `a >> (32 - b)` не ноль; при `b == 0` так сдвигать нельзя (сдвиг на 32), поэтому — `(a >> (31 - b)) >> 1`.
````
