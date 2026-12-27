---
id: stdint
title: <stdint.h>
group: Types and limits
summary: Целые типы заданной ширины (C99): `int8_t`, `uint32_t`, `int64_t`, `intptr_t` и их пределы.
---

Размер `int` и `long` стандарт не фиксирует: `long` — 4 байта в Windows и 8 байтов в 64-разрядном Linux. Когда важна точная ширина — регистры устройства, двоичные файлы, сетевые протоколы, хеши, — берут типы из `<stdint.h>`. Спецификации `printf` для них лежат в [`<inttypes.h>`](#/ref/inttypes).

## int8_t, int16_t, int32_t, int64_t, uint8_t, uint16_t, uint32_t, uint64_t — точная ширина {#exact}

```c norun
typedef signed char  int8_t;     typedef unsigned char  uint8_t;
typedef short        int16_t;    typedef unsigned short uint16_t;
typedef int          int32_t;    typedef unsigned int   uint32_t;
typedef long long    int64_t;    typedef unsigned long long uint64_t;
```

Ровно 8, 16, 32 и 64 бита без битов-заполнителей; знаковые — в дополнительном коде. Стандарт разрешает их отсутствие на необычных машинах, но на всех распространённых они есть. Беззнаковые при записи берутся по модулю `2^N`. Переполнение `int32_t` и `int64_t` — неопределённое поведение, как у обычного `int`. С `int8_t` и `int16_t` тоньше: действие выполняется в `int`, а слишком большой результат при записи обратно преобразуется так, как решил компилятор (обычно отбрасываются старшие биты).

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint8_t byte = 250;
    byte += 10;                          /* wraps modulo 256 */
    printf("uint8_t 250 + 10 = %u\n", (unsigned)byte);

    uint32_t h = 2166136261u;            /* FNV-1a hash of "abc" */
    for (const char *p = "abc"; *p; p++)
        h = (h ^ (uint8_t)*p) * 16777619u;
    printf("FNV-1a(\"abc\") = 0x%08lx\n", (unsigned long)h);

    printf("sizes: %u %u %u %u\n", (unsigned)sizeof(int8_t), (unsigned)sizeof(int16_t),
           (unsigned)sizeof(int32_t), (unsigned)sizeof(int64_t));
    return 0;
}
```

## INT8_MIN, INT32_MAX, UINT8_MAX, UINT64_MAX, SIZE_MAX — пределы {#limits}

```c norun
#define INT8_MIN   (-128)          #define INT8_MAX  127        #define UINT8_MAX  255
#define INT16_MIN  (-32768)        #define INT16_MAX 32767      #define UINT16_MAX 65535
#define INT32_MIN  (-2147483647-1) #define INT32_MAX 2147483647 #define UINT32_MAX 4294967295U
#define INT64_MIN ...  #define INT64_MAX ...  #define UINT64_MAX ...
#define SIZE_MAX ...   #define PTRDIFF_MIN ...  #define PTRDIFF_MAX ...
#define INTMAX_MIN ... #define INTMAX_MAX ...   #define UINTMAX_MAX ...
#define INTPTR_MIN ... #define INTPTR_MAX ...   #define UINTPTR_MAX ...
#define WCHAR_MIN ...  #define WCHAR_MAX ...    #define WINT_MAX ...
```

Наименьшее и наибольшее значения каждого типа. `SIZE_MAX` — наибольший `size_t`, им проверяют умножение перед `malloc`: `if (n > SIZE_MAX / size) …`.

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    printf("int8:  %d .. %d\n", INT8_MIN, INT8_MAX);
    printf("int16: %d .. %d\n", INT16_MIN, INT16_MAX);
    printf("uint16 max: %u\n", (unsigned)UINT16_MAX);
    printf("int32 max: %ld\n", (long)INT32_MAX);
    return 0;
}
```

## int_least32_t, int_fast32_t, intmax_t, intptr_t, uintptr_t — другие целые типы {#other}

```c norun
int_least8_t ... int_least64_t   /* at least N bits, the smallest such type */
int_fast8_t  ... int_fast64_t    /* at least N bits, the fastest such type */
intmax_t, uintmax_t              /* the widest integer types */
intptr_t, uintptr_t              /* an integer that can hold a pointer */
INT32_C(v), UINT64_C(v), INTMAX_C(v)   /* a constant of the matching type */
```

`int_leastN_t` есть всегда, даже где нет `intN_t`. `int_fastN_t` — «не меньше N бит, но как удобнее процессору»: на 64-разрядной машине `int_fast16_t` бывает 8 байтов. `uintptr_t` позволяет превратить указатель в число (например, чтобы проверить выравнивание адреса) и обратно. Макрос `UINT64_C(1)` даёт константу `1` нужного типа, чтобы `UINT64_C(1) << 40` не переполнило `int`.

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    int_least16_t small = 1000;
    int_fast32_t counter = 0;
    for (int i = 0; i < 5; i++) counter += small;
    printf("counter = %ld\n", (long)counter);

    double d;
    uintptr_t addr = (uintptr_t)&d;
    printf("&d aligned to 4: %s\n", addr % 4 == 0 ? "yes" : "no");
    printf("intmax_t is at least 64 bits: %d\n", (int)sizeof(intmax_t) >= 8);
    return 0;
}
```
