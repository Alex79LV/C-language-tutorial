---
id: ptr-2-2
title: Массивы, параметры и многомерные массивы
summary: Когда имя массива становится указателем, а когда нет. Массив-параметр и ловушка sizeof, многомерные массивы в памяти, указатель на массив int (*p)[N], передача матриц в функции, массив указателей против двумерного массива.
sources: Reek «Pointers on C», гл. 8.1.5–8.3; Mailund «Pointers in C Programming» (2021), гл. 5 «Pointers to Arrays», «Arrays and Function Arguments», «Multidimensional Arrays»; van der Linden «Expert C Programming», гл. 4 и 9; K&R 2nd ed., гл. 5.7–5.9
---

## Массив — не указатель

Имя массива в большинстве выражений **превращается** (*decays*) в указатель на первый элемент. Поэтому `a[i]`, `*(a + i)` и `p = a` работают одинаково для массивов и указателей. Но сам массив — не указатель. Есть три случая, где превращения нет:

- `sizeof a` — размер всего массива, а не указателя;
- `&a` — адрес всего массива, его тип `int (*)[N]`, «указатель на массив»;
- строковый литерал, которым инициализируют массив: `char s[] = "abc";`.

```c addr
#include <stdio.h>

int main(void)
{
    int a[5] = {1, 2, 3, 4, 5};
    int *p = a;

    printf("sizeof a = %zu, sizeof p = %zu\n", sizeof a, sizeof p);
    printf("a     = %p, a + 1  = %p\n", (void *)a, (void *)(a + 1));
    printf("&a    = %p, &a + 1 = %p\n", (void *)&a, (void *)(&a + 1));
    return 0;
}
```

`a` и `&a` — один и тот же адрес, но разные типы. `a + 1` сдвигается на один `int` (4 байта), а `&a + 1` — на **весь массив** (20 байт).

## Массив-параметр — это указатель

Параметр, объявленный как массив, на самом деле указатель. Записи `int a[]`, `int a[100]` и `int *a` в списке параметров **полностью равнозначны**. Число в скобках игнорируется. Отсюда ловушка: внутри функции `sizeof a` даёт размер указателя.

```c
#include <stdio.h>

void show(int a[100])           /* really: int *a */
{
    printf("inside:  sizeof a = %zu\n", sizeof a);
}

int main(void)
{
    int data[10] = {0};

    printf("outside: sizeof data = %zu, elements = %zu\n", sizeof data, sizeof data / sizeof data[0]);
    show(data);
    return 0;
}
```

gcc даже предупреждает: `'sizeof' on array function parameter will return size of 'int *'`. Поэтому функции, работающие с массивом, всегда получают **длину отдельным параметром** или пару указателей `[begin, end)`.

## Многомерные массивы в памяти

`int m[3][4]` — это массив из 3 элементов, каждый из которых — массив из 4 `int`. В памяти строки лежат одна за другой (*row-major order*): сначала все 4 элемента `m[0]`, потом `m[1]` и `m[2]`.

```c debug
#include <stdio.h>

int main(void)
{
    int m[3][4] = {
        {1, 2, 3, 4},
        {5, 6, 7, 8},
        {9, 10, 11, 12},
    };
    int *flat = &m[0][0];
    int (*row)[4] = m;          /* pointer to an array of 4 ints */

    printf("m[1][2] = %d, flat[1*4+2] = %d\n", m[1][2], flat[1 * 4 + 2]);
    printf("sizeof m = %zu, sizeof m[0] = %zu, sizeof *row = %zu\n", sizeof m, sizeof m[0], sizeof *row);
    row++;                      /* moves by a whole row: 16 bytes */
    printf("after row++: (*row)[0] = %d, row[1][3] = %d\n", (*row)[0], row[1][3]);
    return 0;
}
```

Имя `m` превращается в указатель на свой первый элемент — то есть на **строку** `int[4]`. Тип такого указателя `int (*)[4]`. Скобки обязательны:

- `int (*row)[4]` — указатель на массив из 4 `int`;
- `int *row[4]` — массив из 4 указателей на `int`. Совсем другое.

`m[i][j]` раскрывается в `*(*(m + i) + j)`: `m + i` — указатель на `i`-ю строку, `*(m + i)` — сама строка, превращённая в указатель на её первый `int`, плюс `j`.

## Матрица как параметр

Чтобы компилятор мог вычислить `m[i][j]`, ему нужна длина строки. Поэтому в параметре **все размеры, кроме первого, обязательны**:

```c
#include <stdio.h>

#define COLS 3

/* m is really int (*m)[COLS] */
int trace(int m[][COLS], int rows)
{
    int t = 0;
    for (int i = 0; i < rows && i < COLS; i++)
        t += m[i][i];
    return t;
}

int main(void)
{
    int a[3][COLS] = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};

    printf("trace = %d\n", trace(a, 3));
    return 0;
}
```

В C99 появились массивы переменной длины (VLA): `void f(int rows, int cols, int m[rows][cols])`. В C11 они стали необязательными, и во встраиваемом коде их обычно избегают. Учебная машина их понимает, как и gcc.

## Массив указателей

Для строк разной длины удобнее **массив указателей**. Каждый элемент указывает на свою строку, и строки занимают ровно столько памяти, сколько нужно (*ragged array*):

```c debug
#include <stdio.h>

int main(void)
{
    char grid[3][10] = {"Mon", "Tuesday", "Wed"};          /* 30 bytes, fixed rows */
    const char *names[3] = {"Mon", "Tuesday", "Wed"};      /* 3 pointers to literals */

    printf("sizeof grid = %zu, sizeof names = %zu\n", sizeof grid, sizeof names);
    for (int i = 0; i < 3; i++)
        printf("%-8s %-8s %c\n", grid[i], names[i], names[i][1]);
    return 0;
}
```

Обращение `names[i][1]` выглядит так же, как для двумерного массива, но работает иначе: сначала из памяти читается указатель `names[i]`, потом берётся его элемент `1`. Так устроен и `argv` в `main`.

```quiz
? Чем отличаются `a + 1` и `&a + 1` для `int a[5]`?
+ `a + 1` сдвигается на 4 байта, `&a + 1` — на 20
- ничем
- `&a + 1` не компилируется

? Что такое `int (*p)[10]`?
+ указатель на массив из 10 `int`
- массив из 10 указателей на `int`
- функция

? Почему в `void f(int m[][4], int rows)` нельзя опустить `4`?
+ без длины строки компилятор не может вычислить адрес `m[i][j]`
- так требует стиль
- можно, `4` необязателен

? Что напечатает функция `void f(int a[50]) { printf("%zu", sizeof a); }` на нашей платформе?
= 4
> Параметр-массив — это указатель.
```

## Упражнения

````task
id: ptr-ex-2-3
title: Упражнение P2-3. Транспонирование на месте
---
Напишите `void transpose(int (*m)[N], int n)` для квадратной матрицы `n x n` (`n <= N`, `N` = 5): элемент `m[i][j]` меняется местами с `m[j][i]`. Используйте указатель на строку, как в объявлении. Программа читает `n` и матрицу, транспонирует и печатает её, числа через пробел.
---starter
#include <stdio.h>

#define N 5

void transpose(int (*m)[N], int n)
{

}

int main(void)
{
    int m[N][N], n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++)
            scanf("%d", &m[i][j]);

    return 0;
}
---solution
#include <stdio.h>

#define N 5

void transpose(int (*m)[N], int n)
{
    for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++) {
            int t = m[i][j];
            m[i][j] = m[j][i];
            m[j][i] = t;
        }
}

int main(void)
{
    int m[N][N], n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++)
            scanf("%d", &m[i][j]);
    transpose(m, n);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++)
            printf("%d%c", m[i][j], j + 1 < n ? ' ' : '\n');
    return 0;
}
---tests
stdin: 3\n1 2 3\n4 5 6\n7 8 9
stdout:
1 4 7
2 5 8
3 6 9
===
stdin: 2\n0 -1\n5 2
stdout:
0 5
-1 2
===
stdin: 1\n42
stdout:
42
---hint
Внутренний цикл начинайте с `j = i + 1`: обходите только верхний треугольник, иначе каждый обмен выполнится дважды и матрица вернётся в исходное состояние.
````

````task
id: ptr-ex-2-4
title: Упражнение P2-4. Суммы строк через указатель на строку
---
Напишите `void row_sums(const int (*begin)[COLS], const int (*end)[COLS], long *out)`. Она проходит по строкам матрицы указателем на строку от `begin` до `end` (полуоткрытый диапазон) и записывает в `out` сумму каждой строки. Индексы строк не используйте: только `row++`.

Программа читает число строк `r` (до 10) и матрицу `r x 4`, затем печатает суммы строк, а в последней строке — номер строки с наибольшей суммой (первой из равных).
---starter
#include <stdio.h>

#define COLS 4

void row_sums(const int (*begin)[COLS], const int (*end)[COLS], long *out)
{

}

int main(void)
{
    int m[10][COLS], r;
    long sums[10];

    scanf("%d", &r);
    for (int i = 0; i < r; i++)
        for (int j = 0; j < COLS; j++)
            scanf("%d", &m[i][j]);

    return 0;
}
---solution
#include <stdio.h>

#define COLS 4

void row_sums(const int (*begin)[COLS], const int (*end)[COLS], long *out)
{
    for (const int (*row)[COLS] = begin; row != end; row++) {
        long s = 0;
        for (const int *p = *row; p != *row + COLS; p++)
            s += *p;
        *out++ = s;
    }
}

int main(void)
{
    int m[10][COLS], r;
    long sums[10];
    int best = 0;

    scanf("%d", &r);
    for (int i = 0; i < r; i++)
        for (int j = 0; j < COLS; j++)
            scanf("%d", &m[i][j]);
    row_sums((const int (*)[COLS])m, (const int (*)[COLS])(m + r), sums);
    for (int i = 0; i < r; i++) {
        printf("row %d: %ld\n", i, sums[i]);
        if (sums[i] > sums[best])
            best = i;
    }
    printf("max row: %d\n", best);
    return 0;
}
---tests
stdin: 3\n1 2 3 4\n10 0 0 -1\n5 5 5 5
stdout:
row 0: 10
row 1: 9
row 2: 20
max row: 2
===
stdin: 2\n-1 -1 -1 -1\n-2 0 0 2
stdout:
row 0: -4
row 1: 0
max row: 1
---hint
`*row` — это строка `int[4]`, превращённая в указатель на её первый элемент. Пройдите её от `*row` до `*row + COLS`.
---hint
В Си `int (*)[4]` не превращается неявно в `const int (*)[4]` (в C23 уже превращается). Поэтому при вызове нужно явное приведение: `(const int (*)[COLS])m`.
````
