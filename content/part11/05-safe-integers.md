---
id: safe-integers
title: Безопасные вычисления с целыми
summary: Типы точной ширины и их печать, расширение до int, смешение знаковых и беззнаковых, переполнение знаковых и беззнаковых, проверка до вычисления, __builtin_add_overflow, безопасный размер для malloc, перевод строки в число с проверкой.
sources: Сикорд «Эффективный C», гл. 3 («Целые числа», «Арифметическое преобразование»); Прата, гл. 3 («Portable Types: stdint.h and inttypes.h»); Gustedt «Modern C», гл. 5 и 8.2; Barr Group, правила 5.2–5.3; MISRA C:2012, правила 10.x
---

## Типы с гарантией

| Тип | Смысл |
|---|---|
| `uint8_t`, `int16_t`, `uint32_t`, `int64_t` | ровно столько битов |
| `uint_least16_t` | не меньше, самый маленький |
| `uint_fast16_t` | не меньше, самый быстрый |
| `intmax_t`, `uintmax_t` | самый большой целый |
| `uintptr_t` | вмещает адрес |

Спецификатор для `uint32_t` на разных платформах разный, поэтому в `<inttypes.h>` есть макросы:

```c
#include <stdio.h>
#include <inttypes.h>

int main(void)
{
    uint32_t count = 4000000000u;
    int64_t big = INT64_C(1) << 40;

    printf("%" PRIu32 " %" PRIx32 "\n", count, count);
    printf("%" PRId64 "\n", big);
    printf("%d..%d\n", INT8_MIN, INT8_MAX);
    return 0;
}
```

`PRIu32` — это строка вроде `"u"`, она склеивается с соседними.

## Расширение до int

Всё, что уже `int`, в выражениях становится `int`:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint8_t a = 200, b = 100;
    uint8_t sum = (uint8_t)(a + b);

    printf("%d %d\n", a + b, sum);          /* the sum is an int, then it is cut */
    printf("%d\n", (uint8_t)(a + b) < a);   /* overflow of 8 bits */
    return 0;
}
```

## Смешение знаков

Если встретились `int` и `unsigned`, знаковое число **превращается в беззнаковое**:

```c
#include <stdio.h>

int main(void)
{
    int a = -1;
    unsigned b = 1;

    printf("%d\n", a < (int)b);             /* compare as signed */
    printf("%u\n", (unsigned)a);            /* what -1 becomes */
    return 0;
}
```

Запись `a < b` без приведения дала бы 0: сравнивались бы 4294967295 и 1. gcc с `-Wextra` предупреждает о таком сравнении. Самое частое место — `i < strlen(s)` и `i < sizeof a / sizeof a[0]` со знаковым `i`.

Правило: в одном выражении — **один** знак. Barr Group (5.3) и MISRA (10.4) смешивать запрещают.

## Переполнение

- **Беззнаковое** идёт по кругу — это определено стандартом.
- **Знаковое** — неопределённое поведение. Компилятор считает, что его **не бывает**, и строит код на этом предположении.

```c ub
#include <stdio.h>
#include <limits.h>

int main(void)
{
    int x = INT_MAX;

    x = x + 1;                      /* undefined behavior */
    printf("%d\n", x);
    return 0;
}
```

Проверка «после» не работает: `if (a + b < a)` для знаковых чисел компилятор вправе выбросить целиком. Проверять нужно **до** вычисления:

```c
#include <stdio.h>
#include <limits.h>
#include <stdbool.h>

static bool add_ok(int a, int b)
{
    return (b >= 0) ? a <= INT_MAX - b : a >= INT_MIN - b;
}

static bool mul_ok(int a, int b)            /* for non-negative numbers */
{
    return a == 0 || b <= INT_MAX / a;
}

int main(void)
{
    printf("%d %d\n", add_ok(INT_MAX, 0), add_ok(INT_MAX, 1));
    printf("%d %d\n", add_ok(INT_MIN, -1), add_ok(-5, 3));
    printf("%d %d\n", mul_ok(46340, 46340), mul_ok(46341, 46341));
    return 0;
}
```

## Готовая проверка

gcc и clang умеют складывать и проверять сразу:

```c
#include <stdio.h>
#include <limits.h>

int main(void)
{
    int r;

    if (__builtin_add_overflow(INT_MAX, 1, &r)) {
        printf("overflow, the low bits give %d\n", r);
    }
    if (!__builtin_mul_overflow(1000, 1000, &r)) {
        printf("%d\n", r);
    }
    return 0;
}
```

Функция возвращает «истину», если точный результат **не поместился**. В C23 то же самое стало стандартным: `ckd_add`, `ckd_sub`, `ckd_mul` из `<stdckdint.h>`.

## Размер для malloc

`malloc(n * sizeof *p)` опасен, если `n` пришло извне: произведение может обернуться по кругу, и память выделится **меньше** нужного. Дальше — запись за границу.

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static int *alloc_ints(size_t n)
{
    if (n == 0 || n > SIZE_MAX / sizeof(int)) {
        return NULL;
    }
    return malloc(n * sizeof(int));
}

int main(void)
{
    int *a = alloc_ints(10);
    int *b = alloc_ints(SIZE_MAX / 2);

    printf("%d %d\n", a != NULL, b != NULL);
    free(a);
    free(b);
    return 0;
}
```

`calloc(n, size)` делает эту проверку сама.

## Строка в число

`atoi` не сообщает об ошибках, а при переполнении её поведение не определено. Надёжно — `strtol` с проверкой трёх вещей: было ли число, нет ли хвоста, поместилось ли.

```c
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <limits.h>
#include <stdbool.h>

static bool parse_int(const char *s, int *out)
{
    char *end;
    long x;

    errno = 0;
    x = strtol(s, &end, 10);
    if (end == s || *end != '\0' || errno == ERANGE || x < INT_MIN || x > INT_MAX) {
        return false;
    }
    *out = (int)x;
    return true;
}

int main(void)
{
    const char *const tests[] = { "42", "-7", "12x", "", "99999999999" };
    int x;

    for (size_t i = 0; i < sizeof tests / sizeof tests[0]; i++) {
        if (parse_int(tests[i], &x)) {
            printf("%d\n", x);
        } else {
            printf("bad: '%s'\n", tests[i]);
        }
    }
    return 0;
}
```

> [!EMBEDDED]
> Переполнение счётчика миллисекунд `uint32_t` случается через 49 дней. Разность `now - start` для беззнаковых остаётся верной и после перехода через ноль, а сравнение `now > start + delay` — нет. Подробнее — [Время и главный цикл](#/l/emb-2-6).

```quiz
? Что происходит при переполнении `unsigned`?
+ счёт идёт по кругу
- неопределённое поведение
- ошибка выполнения

? Что даст сравнение `-1 < 1u`?
+ 0: −1 превратится в большое беззнаковое число
- 1
- ошибку компиляции

? Когда проверять переполнение `int`?
+ до вычисления
- после: `if (a + b < a)`
- никогда, процессор проверит сам

? Что вернёт `__builtin_add_overflow`, если результат поместился?
= 0

? Чем опасен `malloc(n * sizeof *p)` с `n` извне?
+ произведение может обернуться, и памяти будет меньше, чем нужно
- `malloc` не принимает переменные
- ничем
```

## Практика

````task
id: checked-calculator
title: Калькулятор с проверкой
---
Программа читает выражения `a оп b` (`int`, операции `+ - * /`) и печатает результат или `overflow`; деление на ноль — `division by zero`. Не забудьте особый случай `INT_MIN / -1`. Вычислять в типе шире `int` нельзя.
---starter
#include <stdio.h>
#include <limits.h>

int main(void)
{
    int a, b;
    char op;

    while (scanf("%d %c %d", &a, &op, &b) == 3) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <limits.h>
#include <stdbool.h>

static bool calculate(int a, char op, int b, int *r)
{
    switch (op) {
    case '+':
        return !__builtin_add_overflow(a, b, r);
    case '-':
        return !__builtin_sub_overflow(a, b, r);
    case '*':
        return !__builtin_mul_overflow(a, b, r);
    default:
        if (a == INT_MIN && b == -1) {
            return false;
        }
        *r = a / b;
        return true;
    }
}

int main(void)
{
    int a, b, r;
    char op;

    while (scanf("%d %c %d", &a, &op, &b) == 3) {
        if (op == '/' && b == 0) {
            printf("division by zero\n");
        } else if (calculate(a, op, b, &r)) {
            printf("%d\n", r);
        } else {
            printf("overflow\n");
        }
    }
    return 0;
}
---rules
forbid /\blong\b|\bint64_t\b|\bintmax_t\b|\bdouble\b|\bfloat\b/ Типов шире `int` и вещественных нет.
---tests
stdin: 2 + 3\n2147483647 + 1\n-2147483648 - 1\n46341 * 46341\n7 / 2
stdout:
5
overflow
overflow
overflow
3
===
stdin: -2147483648 / -1\n5 / 0\n-2147483648 * 1\n65536 * -32768\n-2147483648 - -2147483648\n-2 * 1073741824
stdout:
overflow
division by zero
-2147483648
-2147483648
0
-2147483648
---hint
Можно проверять заранее через `INT_MAX - b`, а можно взять `__builtin_add_overflow` и её родственниц.
````

````task
id: parse-ranges
title: Диапазоны чисел
---
Вводятся слова — списки вида `3,10-20,7`. Для каждого слова проверьте его и напечатайте количество чисел в списке (диапазон `a-b` включает концы) или `error`. Числа — целые неотрицательные, не больше 1000000, без знака плюс и лишних символов; в диапазоне `a` не больше `b`. Слово до 99 символов. Используйте `strtoul` с проверкой конца.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

int main(void)
{
    char word[100];

    while (scanf("%99s", word) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <stdbool.h>

#define MAX_NUMBER 1000000ul

/* Reads a number and moves *s past it. */
static bool read_number(const char **s, unsigned long *x)
{
    char *end;

    if (!isdigit((unsigned char)**s)) {
        return false;               /* no sign, no space, no empty field */
    }
    *x = strtoul(*s, &end, 10);
    *s = end;
    return *x <= MAX_NUMBER;        /* an overflow gives ULONG_MAX, which is too big too */
}

/* The number of values in the list or -1. */
static long count_list(const char *s)
{
    long total = 0;

    for (;;) {
        unsigned long a, b;

        if (!read_number(&s, &a)) {
            return -1;
        }
        b = a;
        if (*s == '-') {
            s++;
            if (!read_number(&s, &b) || b < a) {
                return -1;
            }
        }
        total += (long)(b - a + 1);
        if (*s == '\0') {
            return total;
        }
        if (*s != ',') {
            return -1;
        }
        s++;
    }
}

int main(void)
{
    char word[100];

    while (scanf("%99s", word) == 1) {
        long n = count_list(word);

        if (n < 0) {
            printf("error\n");
        } else {
            printf("%ld\n", n);
        }
    }
    return 0;
}
---rules
forbid /\batoi\b|\batol\b/ `atoi` не используется.
require /\bstrtoul\s*\(|\bstrtol\s*\(/ Числа читает `strtoul` или `strtol`.
---tests
stdin: 3,10-20,7 5 0-999999 1-1
stdout:
13
1
1000000
1
===
stdin: 5- 7-3 1,,2 ,1 1, a 10-2x 1000001 99999999999999999999 +5 1-2-3 0-1000000,4
stdout:
error
error
error
error
error
error
error
error
error
error
error
1000002
---hint
Функция чтения числа сначала проверяет, что впереди цифра: `strtoul` сама пропускает пробелы и принимает знак.
````
