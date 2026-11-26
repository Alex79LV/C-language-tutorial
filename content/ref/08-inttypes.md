---
id: inttypes
title: <inttypes.h>
group: Types and limits
summary: Спецификации `printf` и `scanf` для типов `<stdint.h>`: `PRId32`, `PRIu64`, `SCNd64`.
---

Подключает [`<stdint.h>`](#/ref/stdint) и добавляет макросы-строки со спецификациями формата для типов точной ширины. `int64_t` в одной системе — `long`, в другой — `long long`, поэтому одна и та же запись `%ld` не подходит везде; макрос подставляет правильную.

## PRId32, PRIu64, PRIx8, SCNd64 — макросы формата {#pri}

```c norun
#define PRId32 "d"      /* printf, int32_t, decimal */
#define PRIu64 "llu"    /* printf, uint64_t; "lu" on 64-bit Linux */
#define PRIx16 "hx"     /* printf, hex */
#define SCNd64 "lld"    /* scanf, int64_t */
```

Имя складывается из частей: `PRI` для `printf` или `SCN` для `scanf`, затем преобразование (`d`, `i`, `u`, `o`, `x`, `X`) и ширина (`8`, `16`, `32`, `64`, `MAX`, `PTR`). Макрос — строка без знака `%`; соседние строковые литералы склеиваются, поэтому пишут `"%" PRId64`.

```c
#include <inttypes.h>
#include <stdio.h>

int main(void) {
    int32_t a = -123456;
    uint32_t b = 4000000000u;
    uint16_t c = 0xBEEF;
    printf("a = %" PRId32 "\n", a);
    printf("b = %" PRIu32 "\n", b);
    printf("c = 0x%" PRIX16 "\n", c);

    int32_t x;
    if (sscanf("777", "%" SCNd32, &x) == 1)
        printf("x = %" PRId32 "\n", x);
    return 0;
}
```

## imaxabs, imaxdiv, strtoimax, strtoumax — функции для intmax_t {#imax}

```c norun
intmax_t imaxabs(intmax_t j);
imaxdiv_t imaxdiv(intmax_t numer, intmax_t denom);
intmax_t strtoimax(const char *s, char **endptr, int base);
uintmax_t strtoumax(const char *s, char **endptr, int base);
```

Аналоги `abs`, `div` и `strtol` для самого широкого целого типа. Встречаются редко; в браузерной машине учебника их нет.

```c norun
intmax_t big = strtoimax("9000000000000", NULL, 10);
printf("%" PRIdMAX "\n", imaxabs(-big));
```
