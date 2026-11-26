---
id: modern-declarations
title: Точные объявления
summary: const как договор, restrict, static в параметре-массиве, inline, _Noreturn, анонимные структуры и объединения, выравнивание и _Alignas, size_t и ptrdiff_t.
sources: Прата, гл. 12 («The restrict Type Qualifier»), 14 («Anonymous Structures», «Anonymous Unions»), 15 («Alignment Features»), 16 («Inline Functions», «_Noreturn Functions»); King, гл. 17.8 и 18.6; Gustedt «Modern C», гл. 12.7, 16.1–16.2; Сикорд, гл. 2 и 4
---

## Зачем уточнять

Объявление — это сообщение сразу двум читателям: человеку и компилятору. Чем точнее оно, тем больше ошибок найдётся при компиляции и тем быстрее будет код.

## const — договор

`const` в параметре обещает: функция **не изменит** данные.

```c
#include <stdio.h>

static int count_char(const char *s, char c)
{
    int n = 0;

    for (; *s != '\0'; s++) {
        n += (*s == c);
    }
    return n;
}

int main(void)
{
    const char *title = "committee";
    char *const buffer = (char[10]){ "fixed" };

    printf("%d %s\n", count_char(title, 'e'), buffer);
    return 0;
}
```

- `const char *p` — нельзя менять **данные** через `p`;
- `char *const p` — нельзя менять **сам указатель**;
- `const char *const p` — ни то ни другое.

Читайте справа налево: «`p` — константный указатель на `char`».

## restrict — не пересекаются

`restrict` обещает: на время работы функции к этим данным обращаются **только** через этот указатель. Компилятор вправе держать значения в регистрах и обрабатывать по несколько сразу.

```c
#include <stdio.h>

static void add_arrays(size_t n, int *restrict to, const int *restrict a, const int *restrict b)
{
    for (size_t i = 0; i < n; i++) {
        to[i] = a[i] + b[i];
    }
}

int main(void)
{
    int a[] = { 1, 2, 3 }, b[] = { 10, 20, 30 }, sum[3];

    add_arrays(3, sum, a, b);
    printf("%d %d %d\n", sum[0], sum[1], sum[2]);
    return 0;
}
```

Компилятор не проверяет обещание. Нарушили — поведение не определено. По `restrict` в объявлении видно, чем `memcpy` (области не пересекаются) отличается от `memmove` (могут пересекаться).

## static в параметре-массиве

```c
#include <stdio.h>

static int sum3(const int a[static 3])          /* at least 3 elements, not NULL */
{
    return a[0] + a[1] + a[2];
}

int main(void)
{
    int data[5] = { 1, 2, 3, 4, 5 };

    printf("%d\n", sum3(data));
    return 0;
}
```

`[static 3]` — обещание вызывающего: передан массив не короче трёх элементов. Компиляторы предупреждают о явных нарушениях.

## inline и _Noreturn

`static inline` для коротких функций вы уже знаете из урока [Макросы с параметрами](#/l/function-macros).

`_Noreturn` (или `noreturn` из `<stdnoreturn.h>`) говорит, что функция **не возвращается**:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdnoreturn.h>

static noreturn void fail(const char *text)
{
    printf("fatal: %s\n", text);
    exit(2);
}

static int divide(int a, int b)
{
    if (b == 0) {
        fail("division by zero");
    }
    return a / b;
}

int main(void)
{
    printf("%d\n", divide(7, 2));
    printf("%d\n", divide(7, 0));
    return 0;
}
```

Компилятор не предупреждает о «пропущенном return» и лучше видит, что выполнится дальше.

## Анонимные структуры и объединения

Члены безымянной структуры или объединения доступны напрямую (C11):

```c
#include <stdio.h>

typedef struct {
    enum { KIND_INT, KIND_REAL } kind;
    union {                             /* no name */
        int i;
        double d;
    };
} value_t;

int main(void)
{
    value_t v = { .kind = KIND_REAL, .d = 2.5 };

    if (v.kind == KIND_REAL) {
        printf("%.1f\n", v.d);          /* not v.u.d */
    }
    return 0;
}
```

## Выравнивание

Процессору удобно читать `int` с адреса, кратного 4. `_Alignof` (`alignof` из `<stdalign.h>`) говорит, какое выравнивание нужно типу, а `_Alignas` задаёт более строгое:

```c
#include <stdio.h>
#include <stdalign.h>
#include <stdint.h>
#include <stddef.h>

typedef struct {
    char tag;
    alignas(16) unsigned char data[16];
} packet_t;

int main(void)
{
    alignas(16) unsigned char buffer[40];

    printf("%d %d\n", (int)alignof(int), (int)alignof(char));
    printf("%d\n", (int)((uintptr_t)buffer % 16));
    printf("%d %d\n", (int)offsetof(packet_t, data), (int)sizeof(packet_t));
    return 0;
}
```

Строгое выравнивание нужно для прямого доступа к памяти (DMA), векторных команд и таблиц прерываний.

## size_t и ptrdiff_t

- `size_t` — беззнаковый тип для размеров и индексов, печатается `%zu`;
- `ptrdiff_t` — знаковый тип для разности указателей, `%td`.

С `size_t` осторожнее в циклах «вниз»: `for (size_t i = n - 1; i >= 0; i--)` не закончится никогда — беззнаковое число не бывает отрицательным. Правильно: `for (size_t i = n; i-- > 0; )`.

> [!EMBEDDED]
> `const` у таблиц на микроконтроллере важен вдвойне: такие данные остаются во флеш-памяти и не занимают ОЗУ. Без `const` таблица будет скопирована в ОЗУ при запуске.

```quiz
? Что нельзя менять при `const int *p`?
+ данные, на которые указывает `p`
- сам указатель
- ничего

? Что обещает `restrict`?
+ данные доступны только через этот указатель
- указатель не `NULL`
- данные не меняются

? Что означает `int a[static 10]` в параметре?
+ передан массив не короче 10 элементов
- массив из ровно 10 элементов
- массив сохраняется между вызовами

? Чем `memmove` отличается от `memcpy`?
+ области могут пересекаться
- она быстрее
- она проверяет границы

? Когда закончится `for (size_t i = 5; i >= 0; i--)`?
+ никогда
- через 6 повторов
- через 5 повторов
```

## Практика

````task
id: tagged-value
title: Значение с меткой
---
Опишите `value_t`: метка и **анонимное** объединение из `long` (метка `'i'`), `double` (`'d'`) и `char[16]` (`'s'`). Напишите `value_t parse(const char *text)` и `void print_value(const value_t *v)`.

Программа читает слова. Целое число — `int 42`, число с точкой — `real 2.50` (два знака), остальное — `text abc` (до 15 символов). Размер `value_t` не больше 24 байтов.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char kind;
} value_t;

_Static_assert(sizeof(value_t) <= 24, "value_t is too big");

int main(void)
{
    char word[50];

    while (scanf("%49s", word) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char kind;
    union {
        long i;
        double d;
        char s[16];
    };
} value_t;

_Static_assert(sizeof(value_t) <= 24, "value_t is too big");

static value_t parse(const char *text)
{
    value_t v = { .kind = 'i' };
    char *end;

    v.i = strtol(text, &end, 10);
    if (end != text && *end == '\0') {
        return v;
    }
    v.kind = 'd';
    v.d = strtod(text, &end);
    if (end != text && *end == '\0') {
        return v;
    }
    v.kind = 's';
    v.s[0] = '\0';
    strncat(v.s, text, sizeof v.s - 1);
    return v;
}

static void print_value(const value_t *v)
{
    switch (v->kind) {
    case 'i':
        printf("int %ld\n", v->i);
        break;
    case 'd':
        printf("real %.2f\n", v->d);
        break;
    default:
        printf("text %s\n", v->s);
        break;
    }
}

int main(void)
{
    char word[50];

    while (scanf("%49s", word) == 1) {
        value_t v = parse(word);

        print_value(&v);
    }
    return 0;
}
---rules
require /\bunion\s*\{/ Есть объединение.
forbid /\bunion\s*\{[^}]*\}\s*\w+\s*;/ Объединение анонимное: без имени члена.
require /const\s+value_t\s*\*/ Функция печати получает `const value_t *`.
---tests
stdin: 42 -7 2.5 hello 12abc
stdout:
int 42
int -7
real 2.50
text hello
text 12abc
===
stdin: abcdefghijklmnopqrstuvwxyz 0 .5
stdout:
text abcdefghijklmno
int 0
real 0.50
---hint
Попробуйте `strtol`, потом `strtod`: число разобрано, если `end` стоит на конце строки.
````

````task
id: reverse-size-t
title: Обратный обход
---
Исправьте функции: они написаны с `size_t` и содержат ошибки «беззнакового нуля». `print_reversed` печатает массив с конца, `find_last` возвращает номер последнего вхождения или `n`, если его нет, `is_mirror` проверяет, читается ли массив одинаково в обе стороны. Типы параметров не меняйте.
---starter
#include <stdio.h>

void print_reversed(const int *a, size_t n)
{
    for (size_t i = n - 1; i >= 0; i--) {
        printf("%d ", a[i]);
    }
    printf("\n");
}

size_t find_last(const int *a, size_t n, int x)
{
    size_t i = n - 1;

    while (i >= 0 && a[i] != x) {
        i--;
    }
    return i;
}

int is_mirror(const int *a, size_t n)
{
    for (size_t i = 0; i <= n - 1; i++) {
        if (a[i] != a[n - i]) {
            return 0;
        }
    }
    return 1;
}

int main(void)
{
    int a[50], x;
    size_t n = 0;

    if (scanf("%d", &x) != 1) {
        return 1;
    }
    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d numbers\n", (int)n);
    print_reversed(a, n);
    printf("%d %d\n", (int)find_last(a, n, x), is_mirror(a, n));
    return 0;
}
---solution
#include <stdio.h>

void print_reversed(const int *a, size_t n)
{
    for (size_t i = n; i-- > 0; ) {
        printf("%d ", a[i]);
    }
    printf("\n");
}

size_t find_last(const int *a, size_t n, int x)
{
    for (size_t i = n; i-- > 0; ) {
        if (a[i] == x) {
            return i;
        }
    }
    return n;
}

int is_mirror(const int *a, size_t n)
{
    for (size_t i = 0; i < n / 2; i++) {
        if (a[i] != a[n - 1 - i]) {
            return 0;
        }
    }
    return 1;
}

int main(void)
{
    int a[50], x;
    size_t n = 0;

    if (scanf("%d", &x) != 1) {
        return 1;
    }
    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d numbers\n", (int)n);
    print_reversed(a, n);
    printf("%d %d\n", (int)find_last(a, n, x), is_mirror(a, n));
    return 0;
}
---rules
require /size_t\s+find_last\s*\(\s*const\s+int\s*\*\s*a\s*,\s*size_t\s+n/ Типы параметров не изменены.
---tests
stdin: 2\n1 2 3 2 1
stdout:
5 numbers
1 2 3 2 1 
3 1
===
stdin: 9\n4 5
stdout:
2 numbers
5 4 
2 0
===
stdin: 7
stdout:
0 numbers

0 1
===
stdin: 5\n5
stdout:
1 numbers
5 
0 1
---hint
Приём `for (size_t i = n; i-- > 0; )`: сначала сравнение, потом уменьшение, и пустой массив обрабатывается сам.
````
