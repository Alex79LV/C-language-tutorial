---
id: limits
title: <limits.h>
group: Types and limits
summary: Пределы целых типов: `INT_MAX`, `INT_MIN`, `UINT_MAX`, `CHAR_BIT`, `LONG_MAX`.
---

## CHAR_BIT — бит в байте

```c norun
#define CHAR_BIT 8      /* at least 8 */
```

Число бит в `char`, то есть в байте Си. На всех распространённых машинах 8, но в некоторых сигнальных процессорах — 16 или 32. Размер типа в битах: `sizeof(T) * CHAR_BIT`.

```c
#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("CHAR_BIT = %d\n", CHAR_BIT);
    printf("int has %d bits\n", (int)(sizeof(int) * CHAR_BIT));
    return 0;
}
```

## INT_MIN, INT_MAX, UINT_MAX, SHRT_MAX, LONG_MAX, LLONG_MAX — пределы целых {#int}

```c norun
#define SCHAR_MIN  (-128)          #define SCHAR_MAX 127     #define UCHAR_MAX 255
#define CHAR_MIN   SCHAR_MIN or 0  #define CHAR_MAX  ...
#define SHRT_MIN   (-32768)        #define SHRT_MAX  32767   #define USHRT_MAX 65535
#define INT_MIN    (-2147483647-1) #define INT_MAX   2147483647  #define UINT_MAX 4294967295U
#define LONG_MIN ...   #define LONG_MAX ...   #define ULONG_MAX ...
#define LLONG_MIN ...  #define LLONG_MAX ...  #define ULLONG_MAX ...  /* C99 */
#define MB_LEN_MAX ...    /* the longest multibyte character */
```

Значения выше — для обычного 32-разрядного `int`; стандарт гарантирует только `INT_MAX >= 32767`. По `CHAR_MIN` видно, знаковый ли `char`: `0` — беззнаковый.

Переполнение знакового целого — неопределённое поведение, поэтому проверять его нужно **до** операции: не `a + b > INT_MAX` (это уже переполнилось), а `a > INT_MAX - b`.

```c
#include <limits.h>
#include <stdio.h>

/* Adds a and b if the result fits in int; returns 0 on overflow. */
static int safe_add(int a, int b, int *out) {
    if ((b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b))
        return 0;
    *out = a + b;
    return 1;
}

int main(void) {
    printf("int:   %d .. %d\n", INT_MIN, INT_MAX);
    printf("uint:  0 .. %u\n", UINT_MAX);
    printf("short: %d .. %d\n", SHRT_MIN, SHRT_MAX);
    printf("char is %s\n", CHAR_MIN < 0 ? "signed" : "unsigned");
    int r;
    printf("INT_MAX - 5 + 3: %s\n", safe_add(INT_MAX - 5, 3, &r) ? "ok" : "overflow");
    printf("INT_MAX - 5 + 9: %s\n", safe_add(INT_MAX - 5, 9, &r) ? "ok" : "overflow");
    printf("UINT_MAX + 1 = %u\n", UINT_MAX + 1u);       /* unsigned wraps: defined */
    return 0;
}
```
