---
id: stdarg
title: <stdarg.h>
group: Errors and control
summary: Функции с переменным числом аргументов, как `printf`: `va_list`, `va_start`, `va_arg`, `va_end`, `va_copy`.
---

Функция с переменным числом аргументов объявляется с многоточием после хотя бы одного обычного параметра: `int sum(int count, ...)`. Сколько аргументов передано и какого они типа, функция узнать не может — это сообщает сам вызов: число в первом аргументе, строка формата, как у `printf`, или завершающее значение-метка (`NULL`, `-1`).

Аргументы после многоточия проходят **повышение типов**: `char` и `short` становятся `int`, `float` — `double`. Поэтому `va_arg(ap, char)` и `va_arg(ap, float)` писать нельзя.

## va_list, va_start, va_arg, va_end — перебор аргументов {#va_start}

```c norun
typedef ... va_list;
void va_start(va_list ap, last);   /* last: the last named parameter */
type va_arg(va_list ap, type);
void va_end(va_list ap);
```

`va_start` готовит `ap` к перебору, начиная с аргумента после параметра `last`. Каждый `va_arg(ap, type)` **возвращает** очередной аргумент как значение типа `type` и сдвигается к следующему. Если тип не совпадает с переданным или аргументы кончились — поведение не определено. `va_end` завершает перебор; на каждый `va_start` должен быть свой `va_end` в той же функции.

```c
#include <stdarg.h>
#include <stdio.h>

/* Sum of count ints. */
static int sum(int count, ...) {
    va_list ap;
    int total = 0;
    va_start(ap, count);
    for (int i = 0; i < count; i++)
        total += va_arg(ap, int);
    va_end(ap);
    return total;
}

/* Concatenates strings until a NULL sentinel. */
static void print_all(const char *first, ...) {
    va_list ap;
    va_start(ap, first);
    for (const char *s = first; s != NULL; s = va_arg(ap, const char *))
        printf("%s", s);
    va_end(ap);
    printf("\n");
}

int main(void) {
    printf("%d\n", sum(3, 10, 20, 30));
    printf("%d\n", sum(0));
    print_all("one", ", ", "two", ", ", "three", (char *)NULL);
    return 0;
}
```

## va_copy — копия списка аргументов

```c norun
void va_copy(va_list dest, va_list src);    /* C99 */
```

Делает копию текущего состояния перебора: дальше `dest` и `src` перебираются независимо. Нужна, когда список проходят дважды — например, сначала узнают длину через `vsnprintf(NULL, 0, …)`, потом форматируют. Для копии тоже нужен `va_end`.

```c
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>

/* printf into a freshly allocated string of exactly the right size. */
static char *format_new(const char *fmt, ...) {
    va_list ap, again;
    va_start(ap, fmt);
    va_copy(again, ap);
    int len = vsnprintf(NULL, 0, fmt, ap);      /* pass 1: measure */
    va_end(ap);
    char *s = len >= 0 ? malloc((size_t)len + 1) : NULL;
    if (s) vsnprintf(s, (size_t)len + 1, fmt, again);   /* pass 2: write */
    va_end(again);
    return s;
}

int main(void) {
    char *s = format_new("%s scored %d points (%.1f%%)", "Ann", 47, 94.0);
    if (!s) return 1;
    printf("%s\n", s);
    free(s);
    return 0;
}
```
