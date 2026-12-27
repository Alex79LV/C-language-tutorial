---
id: small
title: Small headers
group: Other headers
summary: Заголовки из одного-двух макросов: `<iso646.h>`, `<stdalign.h>`, `<stdnoreturn.h>`, а также `<stdckdint.h>` и `<stdbit.h>` из C23.
---

## and, or, not, bitand, xor — слова вместо операторов (iso646.h) {#iso646}

```c norun
#include <iso646.h>
#define and    &&     #define and_eq  &=
#define or     ||     #define or_eq   |=
#define not    !      #define not_eq  !=
#define bitand &      #define bitor   |
#define xor    ^      #define xor_eq  ^=
#define compl  ~
```

Заголовок появился для клавиатур, на которых нет символов `&`, `|`, `^`, `~`. Сейчас встречается редко; в C++ эти слова встроены в язык.

```c
#include <iso646.h>
#include <stdio.h>

int main(void) {
    int a = 5, b = 0;
    if (a > 0 and not b)
        printf("a positive, b zero\n");
    printf("6 bitand 3 = %d, 6 xor 3 = %d\n", 6 bitand 3, 6 xor 3);
    return 0;
}
```

## alignof, alignas — выравнивание (stdalign.h) {#stdalign}

```c norun
#include <stdalign.h>          /* C11; keywords in C23 */
#define alignof _Alignof       /* alignment of a type, in bytes */
#define alignas _Alignas       /* request stricter alignment for an object */
```

`alignof(T)` **возвращает** выравнивание типа: адрес объекта всегда кратен этому числу. `alignas(N)` требует от компилятора разместить переменную по адресу, кратному `N`, — так готовят буферы для DMA или для команд SIMD.

```c
#include <stdalign.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    alignas(16) unsigned char buffer[64];
    printf("alignof(char) = %u, alignof(int) = %u\n", (unsigned)alignof(char), (unsigned)alignof(int));
    printf("buffer aligned to 16: %s\n", (uintptr_t)buffer % 16 == 0 ? "yes" : "no");
    return 0;
}
```

## noreturn — функция не возвращается (stdnoreturn.h) {#noreturn}

```c norun
#include <stdnoreturn.h>       /* C11 */
#define noreturn _Noreturn
```

Отмечает функцию, которая никогда не возвращает управление: она всегда вызывает `exit`, `abort`, `longjmp` или зацикливается. Компилятор перестаёт предупреждать о «функции без `return`» после её вызова и может лучше оптимизировать. Так объявлены `exit` и `abort`. В C23 вместо этого пишут атрибут `[[noreturn]]`.

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdnoreturn.h>

static noreturn void fail(const char *msg) {
    printf("fatal: %s\n", msg);
    exit(EXIT_SUCCESS);           /* success only so that this example passes */
}

static int checked_div(int a, int b) {
    if (b == 0) fail("division by zero");
    return a / b;                 /* no warning: fail never returns */
}

int main(void) {
    printf("%d\n", checked_div(10, 3));
    printf("%d\n", checked_div(1, 0));
    return 0;
}
```

## ckd_add, ckd_sub, ckd_mul — арифметика с проверкой переполнения (stdckdint.h, C23) {#stdckdint}

```c norun
#include <stdckdint.h>         /* C23 */
bool ckd_add(type *result, a, b);
bool ckd_sub(type *result, a, b);
bool ckd_mul(type *result, a, b);
```

Вычисляют `a + b`, `a - b` или `a * b` точно, записывают в `*result` результат, приведённый к его типу, и **возвращают** `true`, если точный результат в этот тип **не поместился**. Заменяют ручные проверки вроде `a > INT_MAX - b`. В gcc 6, на котором проверяется учебник, заголовка ещё нет, поэтому пример выполняется только в браузерной машине.

```c c23
#include <limits.h>
#include <stdckdint.h>
#include <stdio.h>

int main(void) {
    int r;
    if (ckd_add(&r, INT_MAX, 1)) printf("INT_MAX + 1 overflows\n");
    if (!ckd_mul(&r, 1000, 1000)) printf("1000 * 1000 = %d\n", r);
    unsigned char small;
    if (ckd_add(&small, 200, 100)) printf("200 + 100 does not fit in unsigned char, got %d\n", small);
    return 0;
}
```

## stdc_count_ones, stdc_leading_zeros, stdc_bit_ceil — работа с битами (stdbit.h, C23) {#stdbit}

```c norun
#include <stdbit.h>            /* C23, unsigned types only */
stdc_count_ones(x)             /* number of 1 bits */
stdc_leading_zeros(x)          /* zeros above the highest 1 */
stdc_trailing_zeros(x)         /* zeros below the lowest 1 */
stdc_has_single_bit(x)         /* true if x is a power of two */
stdc_bit_width(x)              /* bits needed to store x */
stdc_bit_floor(x)  stdc_bit_ceil(x)   /* nearest power of two, down and up */
```

Стандартные имена для операций, которые раньше писали циклом или через встроенные функции компилятора (`__builtin_popcount`, `__builtin_clz` в gcc). В отличие от `__builtin_clz` они определены и для нуля. Для каждого беззнакового типа есть и обычная функция с окончанием: `stdc_count_ones_ui` для `unsigned int`. Заголовок есть в новых библиотеках (glibc с версии 2.39); в gcc 6 и в браузерной машине его нет. Как написать то же самое самому — в треке [Bits](#/l/bits-2-1).

```c norun
unsigned mask = 0xF0u;
printf("%u\n", (unsigned)stdc_count_ones(mask));       /* 4 */
printf("%u\n", (unsigned)stdc_trailing_zeros(mask));   /* 4 */
```
