---
id: stdbool
title: <stdbool.h>
group: Types and limits
summary: Логический тип `bool` со значениями `true` и `false` (C99).
---

## bool, true, false — логический тип

```c norun
#define bool  _Bool
#define true  1
#define false 0
```

`_Bool` — целый тип, который хранит только `0` или `1`: при записи любое ненулевое значение становится `1`. Это отличает его от `int`-флага: `bool b = 256;` даёт `1`, а `unsigned char c = 256;` — `0`. Печатают `bool` как `int` (`%d`). В C23 `bool`, `true` и `false` стали ключевыми словами, и заголовок больше не нужен.

```c
#include <stdbool.h>
#include <stdio.h>

static bool is_prime(int n) {
    if (n < 2) return false;
    for (int d = 2; d * d <= n; d++)
        if (n % d == 0) return false;
    return true;
}

int main(void) {
    for (int n = 1; n <= 12; n++)
        if (is_prime(n)) printf("%d ", n);
    printf("\n");
    bool b = 256;
    unsigned char c = (unsigned char)256;
    printf("bool from 256: %d, unsigned char from 256: %d\n", b, c);
    return 0;
}
```
