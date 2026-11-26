---
id: generic-code
title: Обобщённый код
summary: Три способа писать код для любого типа — void *, макросы-шаблоны и _Generic; выбор функции по типу, печать значения любого типа, проверка типа при компиляции, _Static_assert как защита, typeof.
sources: Прата, гл. 16 («Generic Selection»); Gustedt «Modern C», гл. 18 («Type-generic programming»); Кочан, гл. 11; K&R, разд. 5.11; Reek «Pointers on C», гл. 17
---

## Задача

Функция `max` для `int` не годится для `double`. В Си нет шаблонов, но есть три способа написать код один раз.

## Способ 1: void * и размер

Так устроена `qsort`: функция не знает типа, только размер элемента, а сравнение передают снаружи. Код один на все типы, но ошибку в типе компилятор не заметит.

```c
#include <stdio.h>
#include <string.h>

static void swap_any(void *a, void *b, size_t size)
{
    unsigned char *x = a, *y = b;

    for (size_t i = 0; i < size; i++) {
        unsigned char t = x[i];

        x[i] = y[i];
        y[i] = t;
    }
}

int main(void)
{
    double p = 1.5, q = 2.5;
    char s[6] = "left", t[6] = "right";

    swap_any(&p, &q, sizeof p);
    swap_any(s, t, sizeof s);
    printf("%.1f %.1f %s %s\n", p, q, s, t);
    return 0;
}
```

## Способ 2: макрос-шаблон

Макрос порождает **отдельную функцию для каждого типа**. Проверка типов сохраняется, скорость как у обычной функции:

```c
#include <stdio.h>

#define DEFINE_MAX(type, suffix)                    \
    static type max_##suffix(const type *a, int n)  \
    {                                               \
        type best = a[0];                           \
        for (int i = 1; i < n; i++) {               \
            if (a[i] > best) {                      \
                best = a[i];                        \
            }                                       \
        }                                           \
        return best;                                \
    }

DEFINE_MAX(int, int)
DEFINE_MAX(double, double)

int main(void)
{
    int a[] = { 3, 9, 4 };
    double b[] = { 0.5, 0.25 };

    printf("%d %.2f\n", max_int(a, 3), max_double(b, 2));
    return 0;
}
```

Ошибки внутри такого макроса трудно читать, поэтому функцию сначала пишут и отлаживают для `int`, а потом превращают в макрос.

## Способ 3: _Generic

`_Generic` выбирает **выражение по типу**. Удобно дать нескольким функциям общее имя:

```c
#include <stdio.h>

static int abs_int(int x)
{
    return (x < 0) ? -x : x;
}

static double abs_double(double x)
{
    return (x < 0) ? -x : x;
}

#define ABS(x) _Generic((x), int: abs_int, double: abs_double)(x)

int main(void)
{
    printf("%d %.1f\n", ABS(-5), ABS(-2.5));
    return 0;
}
```

Важно, где стоит `(x)`: `_Generic` выбирает **имя функции**, а вызов идёт после. Аргумент вычисляется один раз.

Если тип не подошёл ни к одной ветке и нет `default`, программа не скомпилируется:

```c error="compile"
#include <stdio.h>

#define KIND(x) _Generic((x), int: "int", double: "double")

int main(void)
{
    printf("%s\n", KIND("text"));
    return 0;
}
```

## Печать любого значения

```c
#include <stdio.h>

#define FORMAT(x) _Generic((x),     \
    char: "%c",                     \
    int: "%d",                      \
    unsigned: "%u",                 \
    long: "%ld",                    \
    double: "%g",                   \
    char *: "%s",                   \
    const char *: "%s")

#define PRINT(x) (printf(#x " = "), printf(FORMAT(x), (x)), printf("\n"))

int main(void)
{
    int count = 5;
    double ratio = 0.75;
    const char *name = "probe";

    PRINT(count);
    PRINT(ratio * 2);
    PRINT(name);
    PRINT('A');                 /* a character constant is an int */
    PRINT((char)'A');
    return 0;
}
```

Помните: `'A'` в Си имеет тип `int`, а `char` и `signed char` — **разные** типы.

## Проверки при компиляции

`_Static_assert` и `_Generic` вместе ловят ошибки типа раньше запуска:

```c
#include <stdio.h>
#include <stdint.h>

#define IS_TYPE(x, type) _Generic((x), type: 1, default: 0)

typedef struct {
    uint8_t id;
    uint8_t flags;
    uint16_t value;
} frame_t;

_Static_assert(sizeof(frame_t) == 4, "frame_t must be 4 bytes");
_Static_assert(IS_TYPE(((frame_t *)0)->value, uint16_t), "value must be 16 bits wide");

int main(void)
{
    printf("%d\n", IS_TYPE(2.5f, float));
    return 0;
}
```

Запись `((frame_t *)0)->value` пугает, но она не выполняется: `_Generic` смотрит только на **тип**.

## typeof

Расширение gcc `__typeof__(x)` (в C23 — `typeof`) даёт тип выражения. С ним макрос может завести временную переменную нужного типа:

```c
#include <stdio.h>

#define SWAP(a, b)                  \
    do {                            \
        __typeof__(a) tmp_ = (a);   \
        (a) = (b);                  \
        (b) = tmp_;                 \
    } while (0)

int main(void)
{
    int x = 1, y = 2;
    const char *s = "one", *t = "two";

    SWAP(x, y);
    SWAP(s, t);
    printf("%d %d %s %s\n", x, y, s, t);
    return 0;
}
```

## Что выбрать

| | `void *` | макрос-шаблон | `_Generic` |
|---|---|---|---|
| проверка типов | нет | да | да |
| размер кода | одна функция | по функции на тип | сколько написали |
| новые типы | любые | одна строка | ветка в списке |
| примеры | `qsort`, `memcpy` | контейнеры | `<tgmath.h>` |

> [!EMBEDDED]
> Обобщённый код на `void *` мешает компилятору и анализатору, MISRA (11.5) просит его избегать. Шаблоны удобны для кольцевых буферов разных типов: один проверенный текст вместо трёх копий.

```quiz
? Что выбирает `_Generic`?
+ выражение по типу аргумента, при компиляции
- функцию по значению аргумента
- тип переменной при запуске

? Какой тип у `'A'` в Си?
= int

? Вычисляется ли управляющее выражение `_Generic((x++), …)`?
+ нет
- да, один раз
- да, для каждой ветки

? Чем макрос-шаблон лучше `void *`?
+ сохраняется проверка типов
- меньше кода в программе
- его легче отлаживать

? Что будет, если тип не подошёл и нет `default`?
+ ошибка компиляции
- выберется первая ветка
- 0
```

## Практика

````task
id: generic-stack
title: Шаблон стека
---
Напишите макрос `DEFINE_STACK(type, name)`, который создаёт тип `name##_t` (массив на 4 элемента и счётчик) и функции `name##_push` (возвращает 0, если нет места) и `name##_pop` (возвращает 0, если пусто; значение — через указатель). `main` не меняйте.
---starter
#include <stdio.h>

#define STACK_SIZE 4

#define DEFINE_STACK(type, name)

DEFINE_STACK(int, istack)
DEFINE_STACK(double, dstack)

int main(void)
{
    istack_t a = { 0 };
    dstack_t b = { 0 };
    int x;
    double y;

    while (scanf("%d", &x) == 1) {
        if (!istack_push(&a, x)) {
            printf("full ");
        }
        dstack_push(&b, x / 2.0);
    }
    while (istack_pop(&a, &x)) {
        printf("%d ", x);
    }
    printf("| ");
    while (dstack_pop(&b, &y)) {
        printf("%.1f ", y);
    }
    printf("| %d %d\n", istack_pop(&a, &x), dstack_pop(&b, &y));
    return 0;
}
---solution
#include <stdio.h>

#define STACK_SIZE 4

#define DEFINE_STACK(type, name)                        \
    typedef struct {                                    \
        type data[STACK_SIZE];                          \
        int count;                                      \
    } name##_t;                                         \
    static int name##_push(name##_t *s, type value)     \
    {                                                   \
        if (s->count == STACK_SIZE) {                   \
            return 0;                                   \
        }                                               \
        s->data[s->count] = value;                      \
        s->count++;                                     \
        return 1;                                       \
    }                                                   \
    static int name##_pop(name##_t *s, type *value)     \
    {                                                   \
        if (s->count == 0) {                            \
            return 0;                                   \
        }                                               \
        s->count--;                                     \
        *value = s->data[s->count];                     \
        return 1;                                       \
    }

DEFINE_STACK(int, istack)
DEFINE_STACK(double, dstack)

int main(void)
{
    istack_t a = { 0 };
    dstack_t b = { 0 };
    int x;
    double y;

    while (scanf("%d", &x) == 1) {
        if (!istack_push(&a, x)) {
            printf("full ");
        }
        dstack_push(&b, x / 2.0);
    }
    while (istack_pop(&a, &x)) {
        printf("%d ", x);
    }
    printf("| ");
    while (dstack_pop(&b, &y)) {
        printf("%.1f ", y);
    }
    printf("| %d %d\n", istack_pop(&a, &x), dstack_pop(&b, &y));
    return 0;
}
---rules
require /name##_push/ Имя функции собирается через `##`.
require /\btype\s+\w+\s*\[/ Массив объявлен с типом-параметром.
---tests
stdin: 1 2 3
stdout:
3 2 1 | 1.5 1.0 0.5 | 0 0
===
stdin: 5 6 7 8 9
stdout:
full 8 7 6 5 | 4.0 3.5 3.0 2.5 | 0 0
===
stdin: 
stdout:
| | 0 0
---hint
Сначала напишите обычный стек для `int`, потом замените тип на `type`, имя — на `name##_…` и добавьте `\` в конце строк.
````

````task
id: generic-compare
title: Одинаковы ли
---
Напишите макрос `EQUAL(a, b)`: для `int` и `char` — точное сравнение, для `double` — разность меньше 1e-9, для `char *` и `const char *` — сравнение строк. Выбор — через `_Generic` по типу первого аргумента; другие типы не должны компилироваться. `main` не меняйте.
---starter
#include <stdio.h>
#include <string.h>
#include <math.h>

#define EQUAL(a, b) 0

int main(void)
{
    char s[20], t[20];
    int i, j;
    double x, y;
    const char *fixed = "fixed";

    if (scanf("%d %d %lf %lf %19s %19s", &i, &j, &x, &y, s, t) != 6) {
        return 1;
    }
    printf("%d %d %d %d\n", EQUAL(i, j), EQUAL(x, y), EQUAL(s, t), EQUAL(fixed, s));
    printf("%d %d\n", EQUAL(x * 3, y * 3), EQUAL((char)i, (char)j));
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <math.h>

static int equal_int(int a, int b)
{
    return a == b;
}

static int equal_double(double a, double b)
{
    return fabs(a - b) < 1e-9;
}

static int equal_text(const char *a, const char *b)
{
    return strcmp(a, b) == 0;
}

#define EQUAL(a, b) _Generic((a),   \
    char: equal_int,                \
    int: equal_int,                 \
    double: equal_double,           \
    char *: equal_text,             \
    const char *: equal_text)(a, b)

int main(void)
{
    char s[20], t[20];
    int i, j;
    double x, y;
    const char *fixed = "fixed";

    if (scanf("%d %d %lf %lf %19s %19s", &i, &j, &x, &y, s, t) != 6) {
        return 1;
    }
    printf("%d %d %d %d\n", EQUAL(i, j), EQUAL(x, y), EQUAL(s, t), EQUAL(fixed, s));
    printf("%d %d\n", EQUAL(x * 3, y * 3), EQUAL((char)i, (char)j));
    return 0;
}
---rules
require /\b_Generic\s*\(/ Выбор сделан через `_Generic`.
forbid /\bdefault\s*:/ Ветки `default` нет.
---tests
stdin: 5 5 0.1 0.1 cat cat
stdout:
1 1 1 0
1 1
===
stdin: 300 44 1.0 1.0000000001 fixed Fixed
stdout:
0 1 0 1
1 1
===
stdin: 1 2 0.5 0.51 a b
stdout:
0 0 0 0
0 0
---hint
`_Generic` выбирает имя функции, вызов `(a, b)` стоит после него. Массив `char s[20]` имеет здесь тип `char *`.
````
