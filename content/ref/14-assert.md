---
id: assert
title: <assert.h>
group: Errors and control
summary: Проверка условий, которые обязаны выполняться: `assert` во время работы и `static_assert` при компиляции.
---

## assert, NDEBUG — проверка во время работы {#assert}

```c norun
void assert(scalar expression);    /* a macro */
```

Если выражение ложно, `assert` печатает в `stderr` текст условия, имя файла, номер строки и функцию, затем вызывает [`abort`](#/ref/stdlib/abort). Если истинно — ничего не делает.

Это средство для поиска **ошибок программиста** — условий, которые при правильном коде нарушиться не могут: индекс внутри массива, указатель не `NULL`, список отсортирован. Ошибки данных (нет файла, неверный ввод) проверяют обычным `if`: если до `#include <assert.h>` определить макрос `NDEBUG` (обычно ключом `-DNDEBUG` в окончательной сборке), все `assert` исчезают из программы вместе с выражениями внутри. Поэтому в `assert` не пишут действий с побочным эффектом: `assert(fclose(f) == 0)` без отладки не закроет файл.

```c
#include <assert.h>
#include <stdio.h>

/* Average of n values; the caller guarantees n > 0. */
static double average(const int *v, int n) {
    assert(v != NULL);
    assert(n > 0 && "average of an empty array");   /* the text shows in the message */
    long sum = 0;
    for (int i = 0; i < n; i++) sum += v[i];
    return (double)sum / n;
}

int main(void) {
    int data[] = {4, 8, 15, 16, 23, 42};
    printf("average = %.2f\n", average(data, 6));
    printf("all checks passed\n");
    return 0;
}
```

Если вызвать `average(data, 0)`, программа остановится с сообщением вроде `Assertion failed: n > 0 && "average of an empty array", file prog.c, line 7`.

## static_assert, _Static_assert — проверка при компиляции {#static_assert}

```c norun
#define static_assert _Static_assert    /* C11; a keyword in C23 */
_Static_assert(constant-expression, "message");
```

Проверяет константное выражение во время **компиляции**: если оно ложно, компилятор выдаёт ошибку с текстом сообщения. Ничего не стоит во время работы. Им проверяют предположения о платформе и согласованность таблиц. В `<assert.h>` из MinGW 6.3, на котором проверяется учебник, макроса `static_assert` нет, поэтому пример написан с ключевым словом `_Static_assert` — оно работает в любом компиляторе C11.

```c
#include <assert.h>
#include <limits.h>
#include <stdio.h>

enum color { RED, GREEN, BLUE, COLOR_COUNT };
static const char *const color_names[] = {"red", "green", "blue"};

_Static_assert(CHAR_BIT == 8, "this code assumes 8-bit bytes");
_Static_assert(sizeof color_names / sizeof color_names[0] == COLOR_COUNT,
               "color_names must have one entry per color");

int main(void) {
    for (int c = RED; c < COLOR_COUNT; c++)
        printf("%d: %s\n", c, color_names[c]);
    return 0;
}
```
