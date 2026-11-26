---
id: arrays-functions
title: Массивы и функции
summary: Как передать массив в функцию, почему нужна длина, почему функция меняет массив вызывающего, const в параметрах, ловушка sizeof, функции ввода и печати.
sources: Прата, гл. 10 («Functions, Arrays, and Pointers», «Protecting Array Contents»); Кочан, гл. 8 («Functions and Arrays»); King, гл. 9.3
---

## Массив как аргумент

Массив передают в функцию по имени, без скобок. В параметре пишут пустые скобки, а **длину** — отдельным параметром:

```c debug
#include <stdio.h>

int sum(int a[], int n)
{
    int total = 0;

    for (int i = 0; i < n; i++) {
        total += a[i];
    }
    return total;
}

int main(void)
{
    int small[] = {1, 2, 3};
    int big[] = {10, 20, 30, 40, 50};

    printf("%d\n", sum(small, 3));
    printf("%d\n", sum(big, 5));
    printf("%d\n", sum(big, 2));        /* only the first two */
    return 0;
}
```

Одна функция работает с массивами любой длины. Узнать длину сама она **не может**: вместе с массивом она не передаётся.

## Функция меняет массив вызывающего

Обычные аргументы копируются. Массив — исключение: копирования **нет**, функция работает с самим массивом.

```c debug
#include <stdio.h>

void double_all(int a[], int n)
{
    for (int i = 0; i < n; i++) {
        a[i] *= 2;
    }
}

int main(void)
{
    int v[3] = {5, 6, 7};

    double_all(v, 3);
    printf("%d %d %d\n", v[0], v[1], v[2]);
    return 0;
}
```

Пройдите пример в отладчике. У функции нет своего массива: её параметр показан **стрелкой** на массив в `main`. Это указатель, и о нём пойдёт речь через два урока. Пока достаточно правила: **массив передаётся не копией**.

Благодаря этому функция может **заполнить** массив. Частый вид функции ввода — вернуть, сколько элементов прочитано:

```c stdin="4 7 1"
#include <stdio.h>

#define MAX 100

/* read_array: read up to max numbers, return how many were read */
int read_array(int a[], int max)
{
    int n = 0;

    while (n < max && scanf("%d", &a[n]) == 1) {
        n++;
    }
    return n;
}

void print_array(const int a[], int n)
{
    for (int i = 0; i < n; i++) {
        printf("%d%s", a[i], i < n - 1 ? ", " : "\n");
    }
}

int main(void)
{
    int data[MAX];
    int n = read_array(data, MAX);

    print_array(data, n);
    return 0;
}
```

## const: обещание не менять

`print_array` не должна портить массив, и слово **`const`** в параметре это гарантирует: попытка записи не скомпилируется.

```c error="compile"
void clear_first(const int a[], int n)
{
    if (n > 0) {
        a[0] = 0;               /* error: the elements are read-only here */
    }
}

int main(void)
{
    int v[2] = {1, 2};
    clear_first(v, 2);
    return 0;
}
```

Пишите `const` во всех функциях, которые массив только читают. Так по прототипу сразу видно, кто меняет данные, а кто нет.

## Ловушка sizeof

Внутри функции приём `sizeof a / sizeof a[0]` **не работает**: параметр — не массив, и `sizeof` даёт размер указателя.

```c
#include <stdio.h>

int count(int a[])
{
    return sizeof a / sizeof a[0];          /* wrong! */
}

int main(void)
{
    int v[10] = {0};

    printf("in main: %d\n", (int)(sizeof v / sizeof v[0]));
    printf("in the function: %d\n", count(v));
    return 0;
}
```

Компилятор предупреждает: `'sizeof' on array function parameter`. Число в скобках параметра, `int a[10]`, он тоже не учитывает. Поэтому длина — всегда отдельный параметр.

## Вернуть массив?

Функция не может вернуть массив: `return` возвращает одно значение. Вместо этого результат записывают в массив, который передал вызывающий:

```c
#include <stdio.h>

#define N 4

/* add_arrays: result[i] = a[i] + b[i] */
void add_arrays(const int a[], const int b[], int result[], int n)
{
    for (int i = 0; i < n; i++) {
        result[i] = a[i] + b[i];
    }
}

int main(void)
{
    int a[N] = {1, 2, 3, 4}, b[N] = {10, 20, 30, 40}, c[N];

    add_arrays(a, b, c, N);
    for (int i = 0; i < N; i++)
        printf("%d ", c[i]);
    printf("\n");
    return 0;
}
```

```quiz
? Как вызвать `int sum(int a[], int n)` для массива `int v[5]`?
+ `sum(v, 5)`
- `sum(v[], 5)`
- `sum(v[5], 5)`

? Что напечатает программа?
| void f(int a[]) { a[0] = 9; }
| int main(void)
| {
|     int v[2] = {1, 2};
|     f(v);
|     printf("%d", v[0]);
|     return 0;
| }
= 9
> Массив не копируется: функция меняет массив вызывающего.

? Зачем писать `const int a[]` в параметре?
+ чтобы функция не могла изменить элементы
- чтобы массив скопировался
- чтобы программа работала быстрее

? Почему в функцию передают длину массива?
+ по параметру-массиву её узнать нельзя
- так требует стиль
- чтобы массив не изменился
```

## Практика

````task
id: array-toolkit
title: Набор функций для массива
---
Напишите функции:

- `int max_index(const int a[], int n)` — индекс наибольшего элемента (первого из равных);
- `int count_equal(const int a[], int n, int x)` — сколько элементов равны `x`;
- `void reverse(int a[], int n)` — развернуть массив на месте.

Функция `main` готова.
---starter
#include <stdio.h>

#define MAX 100

int max_index(const int a[], int n)
{
    return 0;
}

int count_equal(const int a[], int n, int x)
{
    return 0;
}

void reverse(int a[], int n)
{

}

int main(void)
{
    int a[MAX], n;

    while (scanf("%d", &n) == 1 && n > 0 && n <= MAX) {
        for (int i = 0; i < n; i++) {
            scanf("%d", &a[i]);
        }
        int best = max_index(a, n);
        printf("max %d at %d, %d time(s); reversed:", a[best], best, count_equal(a, n, a[best]));
        reverse(a, n);
        for (int i = 0; i < n; i++) {
            printf(" %d", a[i]);
        }
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

int max_index(const int a[], int n)
{
    int best = 0;

    for (int i = 1; i < n; i++) {
        if (a[i] > a[best]) {
            best = i;
        }
    }
    return best;
}

int count_equal(const int a[], int n, int x)
{
    int count = 0;

    for (int i = 0; i < n; i++) {
        if (a[i] == x) {
            count++;
        }
    }
    return count;
}

void reverse(int a[], int n)
{
    for (int i = 0; i < n / 2; i++) {
        int temp = a[i];
        a[i] = a[n - 1 - i];
        a[n - 1 - i] = temp;
    }
}

int main(void)
{
    int a[MAX], n;

    while (scanf("%d", &n) == 1 && n > 0 && n <= MAX) {
        for (int i = 0; i < n; i++) {
            scanf("%d", &a[i]);
        }
        int best = max_index(a, n);
        printf("max %d at %d, %d time(s); reversed:", a[best], best, count_equal(a, n, a[best]));
        reverse(a, n);
        for (int i = 0; i < n; i++) {
            printf(" %d", a[i]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 5 3 9 1 9 4 4 -5 -2 -8 -2
stdout:
max 9 at 1, 2 time(s); reversed: 4 9 1 9 3
max -2 at 1, 2 time(s); reversed: -2 -8 -2 -5
===
stdin: 1 7
stdout:
max 7 at 0, 1 time(s); reversed: 7
---hint
Все три приёма есть в прошлом уроке — осталось оформить их функциями.
````

````task
id: arrays-equal
title: Сравнить массивы
---
Напишите функцию `bool equal(const int a[], int na, const int b[], int nb)` — одинаковы ли массивы по длине и содержанию, и `bool same_values(const int a[], int na, const int b[], int nb)` — содержат ли они одни и те же значения **столько же раз**, но, возможно, в другом порядке. Для второй удобно написать вспомогательную функцию, которая считает вхождения числа.
---starter
#include <stdio.h>
#include <stdbool.h>

#define MAX 100

bool equal(const int a[], int na, const int b[], int nb)
{
    return false;
}

bool same_values(const int a[], int na, const int b[], int nb)
{
    return false;
}

int read_array(int a[], int max)
{
    int n;

    if (scanf("%d", &n) != 1 || n > max) {
        return -1;
    }
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    return n;
}

int main(void)
{
    int a[MAX], b[MAX], na, nb;

    while ((na = read_array(a, MAX)) >= 0 && (nb = read_array(b, MAX)) >= 0) {
        printf("%s\n", equal(a, na, b, nb) ? "equal" : same_values(a, na, b, nb) ? "same values" : "different");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define MAX 100

bool equal(const int a[], int na, const int b[], int nb)
{
    if (na != nb) {
        return false;
    }
    for (int i = 0; i < na; i++) {
        if (a[i] != b[i]) {
            return false;
        }
    }
    return true;
}

int count(const int a[], int n, int x)
{
    int c = 0;

    for (int i = 0; i < n; i++) {
        if (a[i] == x) {
            c++;
        }
    }
    return c;
}

bool same_values(const int a[], int na, const int b[], int nb)
{
    if (na != nb) {
        return false;
    }
    for (int i = 0; i < na; i++) {
        if (count(a, na, a[i]) != count(b, nb, a[i])) {
            return false;
        }
    }
    return true;
}

int read_array(int a[], int max)
{
    int n;

    if (scanf("%d", &n) != 1 || n > max) {
        return -1;
    }
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    return n;
}

int main(void)
{
    int a[MAX], b[MAX], na, nb;

    while ((na = read_array(a, MAX)) >= 0 && (nb = read_array(b, MAX)) >= 0) {
        printf("%s\n", equal(a, na, b, nb) ? "equal" : same_values(a, na, b, nb) ? "same values" : "different");
    }
    return 0;
}
---tests
stdin: 3 1 2 3  3 1 2 3  3 1 2 3  3 3 1 2
stdout:
equal
same values
===
stdin: 3 1 1 2  3 1 2 2  2 1 2  3 1 2 1  0  0
stdout:
different
different
equal
---hint
Сначала сравните длины. Если они разные, массивы точно различаются.
---hint
Значения совпадают, если каждое число встречается в обоих массивах поровну.
````
