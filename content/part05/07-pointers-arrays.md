---
id: pointers-arrays
title: Указатели и массивы
summary: Имя массива как адрес первого элемента, p + i, a[i] как сокращение для *(a + i), обход указателем, разность указателей, части массива, что на самом деле передаётся в функцию.
sources: Прата, гл. 10 («Pointers and Arrays», «Pointer Operations»); Кочан, гл. 11 («Pointers and Arrays», «Operations on Pointers»); King, гл. 12; K&R, разд. 5.3–5.4
---

## Имя массива — адрес первого элемента

В выражениях имя массива превращается в указатель на его начало: `a` — то же, что `&a[0]`. Поэтому указателю можно присвоить массив без `&`:

```c debug
#include <stdio.h>

int main(void)
{
    int a[5] = {10, 20, 30, 40, 50};
    int *p = a;                 /* the same as &a[0] */

    printf("%d %d\n", *p, a[0]);
    p = &a[3];
    printf("%d\n", *p);
    return 0;
}
```

Теперь понятно, почему функция меняет массив вызывающего: она получает **указатель** на его первый элемент. Записи `int a[]` и `int *a` в параметрах означают одно и то же.

## Указатель плюс число

`p + 1` — адрес **следующего элемента**, а не следующего байта. Компилятор сам умножает на размер элемента:

```c addr debug
#include <stdio.h>

int main(void)
{
    int a[3] = {10, 20, 30};
    double d[3] = {1.5, 2.5, 3.5};

    for (int i = 0; i < 3; i++) {
        printf("%p: %d     %p: %.1f\n", (void *)(a + i), *(a + i), (void *)(d + i), *(d + i));
    }
    return 0;
}
```

Адреса в левом столбце растут на 4, в правом на 8.

Отсюда главное тождество: **`a[i]` — это `*(a + i)`**. Индексация — просто удобная запись. Она работает и для указателей: если `p` указывает на элемент, `p[2]` — второй после него.

```c
#include <stdio.h>

int main(void)
{
    int a[6] = {0, 10, 20, 30, 40, 50};
    int *p = a + 2;             /* points to a[2] */

    printf("%d %d %d %d\n", *p, p[0], p[1], p[-1]);
    return 0;
}
```

## Обход указателем

Указатель можно сдвигать: `p++` переводит его на следующий элемент.

```c debug
#include <stdio.h>

int sum(const int *begin, const int *end)
{
    int total = 0;

    for (const int *p = begin; p < end; p++) {
        total += *p;
    }
    return total;
}

int main(void)
{
    int a[5] = {1, 2, 3, 4, 5};

    printf("%d\n", sum(a, a + 5));          /* the whole array */
    printf("%d\n", sum(a + 1, a + 4));      /* 2 + 3 + 4 */
    return 0;
}
```

`end` указывает **за** последний элемент. Такой адрес вычислять и сравнивать можно, а разыменовывать нельзя. Пара `begin`, `end` задаёт любой кусок массива.

Выражение `*p++` берёт текущий элемент и сдвигает указатель — вы часто встретите его в чужом коде. Подробный разбор таких выражений — в [треке «Указатели»](#/l/ptr-1-2).

### Разность указателей

`q - p` — сколько **элементов** между ними. Так по указателю узнают индекс:

```c
#include <stdio.h>

/* find: pointer to the first x, or NULL */
const int *find(const int *a, int n, int x)
{
    for (const int *p = a; p < a + n; p++) {
        if (*p == x) {
            return p;
        }
    }
    return NULL;
}

int main(void)
{
    int a[] = {8, 3, 7, 5};
    const int *p = find(a, 4, 7);

    if (p != NULL)
        printf("%d at index %d\n", *p, (int)(p - a));
    printf("%s\n", find(a, 4, 100) == NULL ? "100 is not found" : "found");
    return 0;
}
```

Вычитать и сравнивать на «меньше» имеет смысл только указатели **в один и тот же** массив.

## Части массива

Функция с параметрами «указатель и длина» умеет работать и с частью массива — достаточно передать другой адрес:

```c
#include <stdio.h>

void fill(int *a, int n, int value)
{
    for (int i = 0; i < n; i++) {
        a[i] = value;
    }
}

int main(void)
{
    int a[8] = {0};

    fill(a, 8, 1);
    fill(a + 2, 3, 7);          /* a[2], a[3], a[4] */
    for (int i = 0; i < 8; i++)
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
```

## Массив и указатель — не одно и то же

| | массив `int a[5]` | указатель `int *p` |
|---|---|---|
| память | 5 элементов | один адрес |
| `sizeof` | 20 байт | 4 байта |
| присваивание | нельзя | можно: `p = a`, `p++` |

Объявление `int *p;` **не создаёт** места для элементов. Прежде чем писать `p[0]`, нужно направить `p` на массив.

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int *p;                     /* no array behind it */

    p[0] = 1;
    printf("%d\n", p[0]);
    return 0;
}
```

Индексы или указатели? Компилятор делает из них одинаковый код. Выбирайте то, что понятнее: для начала это почти всегда индексы.

```quiz
? Что означает `*(a + 3)`?
+ `a[3]`
- `a[0] + 3`
- адрес `a[3]`

? `double d[10];` На сколько байт `d + 2` больше `d`?
= 16

? Что напечатает программа?
| int a[4] = {5, 6, 7, 8};
| int *p = a + 1;
| printf("%d", p[2]);
= 8

? Чему равно `&a[7] - &a[2]`?
= 5

? Что можно сделать с указателем `a + n` для массива из `n` элементов?
+ сравнить с ним другой указатель
- разыменовать
- записать по нему значение
```

## Практика

````task
id: sum-range
title: Сумма куска
---
Напишите `int sum_range(const int *begin, const int *end)` — сумма элементов от `begin` включительно до `end` не включительно. Обходите массив указателем, без индексов.

Программа читает `n`, затем `n` чисел, затем пары границ `from to` (индексы, `to` не включается) и печатает сумму каждого куска.
---starter
#include <stdio.h>

#define MAX 100

int sum_range(const int *begin, const int *end)
{
    return 0;
}

int main(void)
{
    int a[MAX], n, from, to;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    while (scanf("%d %d", &from, &to) == 2) {
        printf("%d\n", sum_range(a + from, a + to));
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

int sum_range(const int *begin, const int *end)
{
    int total = 0;

    for (const int *p = begin; p < end; p++) {
        total += *p;
    }
    return total;
}

int main(void)
{
    int a[MAX], n, from, to;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    while (scanf("%d %d", &from, &to) == 2) {
        printf("%d\n", sum_range(a + from, a + to));
    }
    return 0;
}
---rules
forbid /sum_range\s*\([^)]*\)\s*\{[^}]*\[/ Внутри `sum_range` нет индексов в квадратных скобках.
---tests
stdin: 5\n1 2 3 4 5\n0 5 1 3 4 4
stdout:
15
5
0
===
stdin: 3\n-1 10 -1\n0 3 2 3
stdout:
8
-1
---hint
Цикл: `for (const int *p = begin; p < end; p++)`.
````

````task
id: find-pointer
title: Найти и исправить
---
Напишите `int *find_first_negative(int *a, int n)` — указатель на первый отрицательный элемент или `NULL`. Программа с её помощью заменяет нулями **все** отрицательные элементы: пока функция что-то находит, по указателю записывается 0. В конце печатаются индексы замен через пробел и получившийся массив.
---starter
#include <stdio.h>

#define MAX 100

int *find_first_negative(int *a, int n)
{
    return NULL;
}

int main(void)
{
    int a[MAX], n = 0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("replaced at:");

    printf("\nresult:");
    for (int i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

int *find_first_negative(int *a, int n)
{
    for (int *p = a; p < a + n; p++) {
        if (*p < 0) {
            return p;
        }
    }
    return NULL;
}

int main(void)
{
    int a[MAX], n = 0;
    int *p;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("replaced at:");
    while ((p = find_first_negative(a, n)) != NULL) {
        printf(" %d", (int)(p - a));
        *p = 0;
    }
    printf("\nresult:");
    for (int i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 4 -2 7 -9 0
stdout:
replaced at: 1 3
result: 4 0 7 0 0
===
stdin: 1 2
stdout:
replaced at:
result: 1 2
===
stdin: -5
stdout:
replaced at: 0
result: 0
---hint
Индекс по указателю: `p - a`. Для печати через `%d` приведите разность к `int`.
````
