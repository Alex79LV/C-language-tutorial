---
id: errno
title: <errno.h>
group: Errors and control
summary: Переменная `errno`, в которую библиотека записывает код последней ошибки, и коды `EDOM`, `ERANGE`, `EILSEQ`.
---

## errno — код последней ошибки

```c norun
extern int errno;          /* in fact a macro: each thread has its own */
```

Многие функции библиотеки при неудаче записывают в `errno` положительный код ошибки. Успешный вызов `errno` **не обнуляет**, поэтому правило такое: сначала проверить результат функции, и только если он говорит об ошибке — смотреть `errno`. Для функций, у которых ошибочный результат не отличить от правильного (`strtol`, математика), `errno` обнуляют перед вызовом.

Текст ошибки дают [`strerror(errno)`](#/ref/string/strerror) и [`perror`](#/ref/stdio/perror). Любая следующая функция, даже `printf`, может изменить `errno`, поэтому значение сохраняют в переменную сразу.

```c
#include <errno.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    errno = 0;
    long v = strtol("123456789012345678901234567890", NULL, 10);
    printf("strtol: %s, v == LONG_MAX: %d\n", errno == ERANGE ? "ERANGE" : "ok", v > 0);

    errno = 0;
    double r = sqrt(-1.0);
    printf("sqrt(-1): %s, isnan: %d\n", errno == EDOM ? "EDOM" : "errno not set", isnan(r) != 0);
    return 0;
}
```

> [!NOTE]
> Математические функции могут сообщать об ошибке через `errno`, через флаги `<fenv.h>` или обоими способами — это видно по макросу `math_errhandling`. gcc в Windows `errno` для `sqrt` ставит, а с ключом `-ffast-math` — нет.

## EDOM, ERANGE, EILSEQ — коды ошибок стандарта {#codes}

```c norun
#define EDOM   33    /* argument outside the domain: sqrt(-1), log(-1) */
#define ERANGE 34    /* result does not fit: strtol overflow, exp(1000) */
#define EILSEQ 42    /* invalid multibyte sequence (C99) */
```

Стандарт Си определяет только эти три кода; числа у разных систем разные, поэтому сравнивают с именами. Остальные коды — из POSIX, но есть почти везде: `ENOENT` (нет файла), `EACCES` (нет доступа), `EEXIST` (файл уже есть), `ENOMEM` (нет памяти), `EINVAL` (неверный аргумент), `EBADF` (неверный дескриптор), `ENOSPC` (нет места на диске).

```c
#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    int codes[] = {EDOM, ERANGE, ENOENT, EACCES};
    const char *names[] = {"EDOM", "ERANGE", "ENOENT", "EACCES"};
    for (int i = 0; i < 4; i++)
        printf("%-7s distinct from 0: %d\n", names[i], codes[i] != 0);
    return 0;
}
```
