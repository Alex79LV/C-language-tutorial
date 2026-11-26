---
id: ptr-2-1
title: Адресная арифметика
summary: p + i и масштабирование по размеру элемента, разность указателей и ptrdiff_t, сравнения, адрес «за концом» массива, выход за границы. Указатели или индексы, полуоткрытые диапазоны [begin, end).
sources: Reek «Pointers on C», гл. 6.13 и 8.1.3–8.1.4; Mailund «Pointers in C Programming» (2021), гл. 5 «Arrays, Indices, and Pointer Arithmetic», гл. 8 «Substrings Through Ranges»; K&R 2nd ed., гл. 5.3–5.4; James «Deep C Dives», Dive 11
---

## p + i — это «на i элементов дальше»

Если `p` указывает на элемент массива, то `p + i` указывает на элемент, стоящий на `i` позиций дальше, а `p - i` — на `i` позиций раньше. Компилятор сам умножает `i` на размер элемента: для `int *` адрес растёт на `4 * i`, для `double *` — на `8 * i`, для `char *` — на `i`.

```c addr debug
#include <stdio.h>

int main(void)
{
    int a[4] = {10, 20, 30, 40};
    double d[4] = {1.5, 2.5, 3.5, 4.5};
    int *pi = a;
    double *pd = d;

    for (int i = 0; i < 4; i++)
        printf("pi+%d = %p  *(pi+%d) = %d    pd+%d = %p  *(pd+%d) = %.1f\n",
               i, (void *)(pi + i), i, *(pi + i), i, (void *)(pd + i), i, *(pd + i));
    return 0;
}
```

Адреса в левом столбце растут на 4, в правом — на 8. Именно поэтому у указателя есть тип: без него неизвестно, на сколько байт сдвигаться.

Индексация — это и есть адресная арифметика: `a[i]` по определению означает `*(a + i)`. Имя массива в выражении превращается в указатель на его первый элемент.

## Что можно делать с указателями

Стандарт разрешает немного операций, и все они имеют смысл только **внутри одного массива** (Reek, 6.13):

| Операция | Результат |
|---|---|
| `p + n`, `p - n`, `p++`, `p--` | указатель, сдвинутый на `n` элементов |
| `p - q` | число элементов между ними, тип `ptrdiff_t` (`%td`) |
| `p < q`, `p <= q`, `p == q`, ... | сравнение позиций в массиве |
| `p == NULL` | можно с любым указателем |

Складывать два указателя, умножать и делить их нельзя: «адрес плюс адрес» не имеет смысла. Вычитать и сравнивать указатели на **разные** массивы — неопределённое поведение.

```c
#include <stdio.h>

int main(void)
{
    int a[] = {3, 1, 4, 1, 5, 9, 2, 6};
    int *first = &a[1], *last = &a[6];

    printf("last - first = %td elements\n", last - first);
    printf("first < last: %d\n", first < last);
    printf("middle element: %d\n", *(first + (last - first) / 2));
    return 0;
}
```

Обратите внимание на середину: `first + (last - first) / 2`. Выражение `(first + last) / 2` не скомпилируется, ведь указатели складывать нельзя.

## Адрес за концом массива

Есть одно важное исключение. Указатель **на элемент сразу за последним** (`a + n`) вычислять и сравнивать разрешено. Разыменовывать его нельзя. Это позволяет писать циклы по диапазону:

```c debug
#include <stdio.h>

int main(void)
{
    int a[5] = {2, 4, 6, 8, 10};
    int sum = 0;

    for (const int *p = a; p != a + 5; p++)     /* a + 5 is "one past the end" */
        sum += *p;
    printf("sum = %d\n", sum);
    return 0;
}
```

Пара `[begin, end)`, где `begin` указывает на первый элемент, а `end` — за последний, называется **полуоткрытым диапазоном**. Так устроены диапазоны в C++ STL и во многих библиотеках на Си, и Mailund строит на них целую главу. Удобства:

- длина диапазона — просто `end - begin`;
- пустой диапазон — `begin == end`, отдельный случай не нужен;
- диапазон легко делить: `[begin, mid)` и `[mid, end)`.

## Выход за границы

Указатель, ушедший дальше, чем за конец массива, или до начала, — ошибка, даже если его не разыменовывают. А чтение или запись по такому адресу обычно не замечается сразу: портятся соседние переменные. Учебная машина проверяет каждое обращение:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int a[4] = {1, 2, 3, 4};
    int sum = 0;

    for (int *p = a; p <= a + 4; p++)    /* off by one: <= instead of < */
        sum += *p;
    printf("%d\n", sum);
    return 0;
}
```

## Указатели или индексы?

Reek (8.1.4) подробно сравнивает машинный код для цикла с индексом и с указателем. Раньше версия с указателем была заметно быстрее. Современные оптимизирующие компиляторы делают одинаковый код из обоих вариантов. Поэтому правило сегодня такое: **пишите то, что понятнее**. Индексы удобны, когда важна позиция элемента; указатели — когда функция работает с куском массива или строки и идёт по нему последовательно.

```quiz
? `double d[10]; double *p = d;` На сколько байт `p + 3` больше `p` (при `sizeof(double) == 8`)?
= 24

? `int a[10]; int *p = &a[2], *q = &a[7];` Чему равно `q - p`?
= 5

? Какое выражение законно?
+ `a + 10` для `int a[10]` (без разыменования)
- `*(a + 10)` для `int a[10]`
- `p + q` для двух указателей
> Адрес за последним элементом можно вычислять и сравнивать, но нельзя разыменовывать.

? Как найти середину диапазона `[lo, hi)` из указателей?
+ `lo + (hi - lo) / 2`
- `(lo + hi) / 2`
- `hi / 2 + lo / 2`
```

## Упражнения

````task
id: ptr-ex-2-1
title: Упражнение P2-1. Разворот двумя указателями
---
Напишите `void reverse(int *begin, int *end)`, которая переворачивает полуоткрытый диапазон `[begin, end)` на месте. Два указателя идут навстречу друг другу. Индексы внутри функции не используйте.

Программа читает `n`, `n` чисел и два индекса `i j`. Она переворачивает весь массив, печатает его, затем переворачивает обратно только диапазон `[i, j)` и печатает снова.
---starter
#include <stdio.h>

void reverse(int *begin, int *end)
{

}

void print(const int *begin, const int *end)
{
    for (const int *p = begin; p != end; p++)
        printf("%d%s", *p, p + 1 != end ? " " : "");
    printf("\n");
}

int main(void)
{
    int a[100], n, i, j;

    scanf("%d", &n);
    for (int k = 0; k < n; k++)
        scanf("%d", &a[k]);
    scanf("%d %d", &i, &j);

    return 0;
}
---solution
#include <stdio.h>

void reverse(int *begin, int *end)
{
    while (begin < end && begin < --end) {
        int t = *begin;
        *begin++ = *end;
        *end = t;
    }
}

void print(const int *begin, const int *end)
{
    for (const int *p = begin; p != end; p++)
        printf("%d%s", *p, p + 1 != end ? " " : "");
    printf("\n");
}

int main(void)
{
    int a[100], n, i, j;

    scanf("%d", &n);
    for (int k = 0; k < n; k++)
        scanf("%d", &a[k]);
    scanf("%d %d", &i, &j);
    reverse(a, a + n);
    print(a, a + n);
    reverse(a + i, a + j);
    print(a, a + n);
    return 0;
}
---tests
stdin: 6\n1 2 3 4 5 6\n1 4
stdout:
6 5 4 3 2 1
6 3 4 5 2 1
===
stdin: 1\n42\n0 1
stdout:
42
42
===
stdin: 5\n1 2 3 4 5\n2 2
stdout:
5 4 3 2 1
5 4 3 2 1
---hint
`end` указывает за последний элемент. Перед обменом сдвиньте его: `--end`. Цикл идёт, пока `begin < end`.
````

````task
id: ptr-ex-2-2
title: Упражнение P2-2. Поиск серии
---
Напишите функцию

```c
const int *longest_run(const int *begin, const int *end, const int **run_end);
```

Она находит в диапазоне самую длинную серию **одинаковых подряд идущих** чисел (при равенстве длин — первую), возвращает указатель на её начало и записывает в `*run_end` указатель за её конец. Для пустого диапазона возвращает `end` и `*run_end = end`.

Программа читает числа до конца ввода и печатает `start 2 length 3 value 7` (`start` — индекс начала серии) или `empty`.
---starter
#include <stdio.h>

const int *longest_run(const int *begin, const int *end, const int **run_end)
{

}

int main(void)
{
    int a[1000], n = 0;

    while (n < 1000 && scanf("%d", &a[n]) == 1)
        n++;

    return 0;
}
---solution
#include <stdio.h>

const int *longest_run(const int *begin, const int *end, const int **run_end)
{
    const int *best = end, *best_end = end;

    for (const int *p = begin; p != end; ) {
        const int *q = p + 1;
        while (q != end && *q == *p)
            q++;
        if (best == end || q - p > best_end - best) {
            best = p;
            best_end = q;
        }
        p = q;
    }
    *run_end = best_end;
    return best;
}

int main(void)
{
    int a[1000], n = 0;
    const int *b, *e;

    while (n < 1000 && scanf("%d", &a[n]) == 1)
        n++;
    b = longest_run(a, a + n, &e);
    if (b == a + n)
        printf("empty\n");
    else
        printf("start %td length %td value %d\n", b - a, e - b, *b);
    return 0;
}
---tests
stdin: 1 1 7 7 7 2 7 7
stdout:
start 2 length 3 value 7
===
stdin: 5 4 3
stdout:
start 0 length 1 value 5
===
stdin: 9 9 1 1
stdout:
start 0 length 2 value 9
===
stdin:
stdout:
empty
---hint
Внешний указатель `p` стоит на начале очередной серии, внутренний `q` бежит, пока значения равны `*p`. Длина серии — `q - p`, и следующая серия начинается с `q`.
---hint
Параметр `const int **run_end` — указатель на указатель: через него функция записывает второй результат. Подробнее о таких параметрах — в части 3.
````
