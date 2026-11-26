---
id: alg-1-4
title: Быстрая сортировка
summary: Разделение по опорному элементу, худший случай и как от него уйти, равные элементы и разделение на три части, глубина рекурсии, поиск k-го по величине без полной сортировки, как правильно пользоваться qsort.
sources: Mastering Algorithms with C, гл. 12 («Quicksort»); C Unleashed, гл. 13; K&R, разд. 4.10 и 5.11; Data Structures Using C, 2nd ed., гл. 14; Plauger, «The Standard C Library», гл. 13
---

## Идея

Выберем **опорный** элемент. Переставим массив так, чтобы слева были меньшие, справа большие. Опорный уже на своём месте, части сортируем рекурсивно. Слияния нет — вся работа в **разделении**.

```c debug
#include <stdio.h>

static void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

/* a[from..to): returns the final place of the pivot */
static int partition(int a[], int from, int to)
{
    int pivot = a[to - 1], border = from;       /* a[from..border) are less than the pivot */

    for (int i = from; i < to - 1; i++) {
        if (a[i] < pivot) {
            swap(&a[i], &a[border++]);
        }
    }
    swap(&a[border], &a[to - 1]);
    return border;
}

static void quick_sort(int a[], int from, int to)
{
    if (to - from < 2) {
        return;
    }
    int p = partition(a, from, to);

    quick_sort(a, from, p);
    quick_sort(a, p + 1, to);
}

int main(void)
{
    int a[] = { 6, 2, 9, 4, 1, 7, 5 };

    quick_sort(a, 0, 7);
    for (int i = 0; i < 7; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

Инвариант цикла: `a[from..border)` — меньше опорного, `a[border..i)` — не меньше. Пройдите разделение в отладчике.

## Худший случай

Если опорный каждый раз оказывается крайним, части — `0` и `n − 1`: уровней не `log n`, а `n`. Выходит O(n²) и такая же глубокая рекурсия. Для кода выше худший случай — **упорядоченный** массив, то есть совсем не редкость!

```c
#include <stdio.h>
#include <stdlib.h>

static long compared;
static int deepest;

static void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

static void quick_sort(int a[], int from, int to, int random_pivot, int depth)
{
    if (depth > deepest) {
        deepest = depth;
    }
    if (to - from < 2) {
        return;
    }
    if (random_pivot) {
        swap(&a[from + rand() % (to - from)], &a[to - 1]);
    }
    int pivot = a[to - 1], border = from;

    for (int i = from; i < to - 1; i++) {
        compared++;
        if (a[i] < pivot) {
            swap(&a[i], &a[border++]);
        }
    }
    swap(&a[border], &a[to - 1]);
    quick_sort(a, from, border, random_pivot, depth + 1);
    quick_sort(a, border + 1, to, random_pivot, depth + 1);
}

int main(void)
{
    static int a[400];

    srand(1);
    for (int kind = 0; kind < 2; kind++) {
        for (int i = 0; i < 400; i++) {
            a[i] = i;                           /* already sorted */
        }
        compared = 0;
        deepest = 0;
        quick_sort(a, 0, 400, kind, 0);
        printf("%s: %ld comparisons, depth %d\n", kind ? "random pivot" : "last element", compared, deepest);
    }
    return 0;
}
```

Лекарства: случайный опорный; **медиана трёх** (первый, средний, последний). Оба делают худший случай очень маловероятным, но не невозможным. Там, где это важно, берут сортировку кучей (урок [Куча](#/l/alg-2-3)) или сочетают: быстрая, а при слишком большой глубине — куча.

## Равные элементы

Если все элементы одинаковы, разделение выше тоже вырождается: «меньших» нет. Помогает разделение на **три** части: меньше, равно, больше. Равные сразу на местах:

```c
#include <stdio.h>

static void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

static void sort3(int a[], int from, int to)
{
    if (to - from < 2) {
        return;
    }
    int pivot = a[from + (to - from) / 2];
    int less = from, i = from, more = to;

    while (i < more) {                  /* [from,less) <, [less,i) ==, [more,to) > */
        if (a[i] < pivot) {
            swap(&a[i++], &a[less++]);
        } else if (a[i] > pivot) {
            swap(&a[i], &a[--more]);    /* i stays: the new a[i] is not examined yet */
        } else {
            i++;
        }
    }
    sort3(a, from, less);
    sort3(a, more, to);
}

int main(void)
{
    int a[] = { 2, 1, 2, 0, 2, 1, 2, 2, 0 };

    sort3(a, 0, 9);
    for (int i = 0; i < 9; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

## Глубина рекурсии

Чтобы стек не зависел от данных, рекурсивно вызывают только для **меньшей** части, а большую обрабатывают циклом. Тогда глубина не больше `log₂ n`, даже если время квадратичное.

## k-й по величине

Нужна медиана или десять лучших? Сортировать всё не обязательно. После разделения видно, в какой части искомый номер, — продолжают **только в ней**. В среднем это O(n): `n + n/2 + n/4 + … ≈ 2n`.

## qsort

В стандартной библиотеке — `qsort` (урок [Указатели на функции](#/l/ptr-3-3)). Ошибки, которые встречаются чаще всего:

```c
#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

static int compare(const void *pa, const void *pb)
{
    int a = *(const int *)pa, b = *(const int *)pb;

    return (a > b) - (a < b);           /* never a - b: it overflows */
}

int main(void)
{
    int a[] = { 5, INT_MIN, 3, INT_MAX, -1 };

    qsort(a, 5, sizeof a[0], compare);
    for (int i = 0; i < 5; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

- `return a - b` переполняется на больших числах;
- `qsort` **не обещает** устойчивости: чтобы её получить, добавьте в сравнение исходный номер;
- функция должна быть согласованной, иначе результат произвольный.

> [!EMBEDDED]
> Быстрая сортировка в прошивке — редкость: рекурсия и худший случай O(n²). MISRA C:2012 запрещает и рекурсию (правило 17.2), и `qsort` (21.9). Для медианы по 5–9 отсчётам достаточно вставок.

```quiz
? Что даёт плохой выбор опорного элемента?
+ O(n²) и глубокую рекурсию
- неверный результат
- неустойчивость

? Какой массив — худший случай для «опорный — последний»?
+ упорядоченный
- случайный
- из двух элементов

? Зачем обрабатывать рекурсией только меньшую часть?
+ глубина стека не больше log n
- меньше сравнений
- сортировка становится устойчивой

? Почему в функции сравнения нельзя писать `return a - b`?
+ разность может переполниться
- qsort ждёт только 0 и 1
- это медленно

? Средняя сложность поиска k-го по величине разделением?
+ O(n)
- O(n log n)
- O(log n)
```

## Упражнения

````task
id: alg-ex-1-7
title: Упражнение G1-7. k-й по величине
---
Напишите `int nth(int a[], int n, int k)` — элемент, который стоял бы на месте `k` (с 0) в упорядоченном массиве. Полностью сортировать нельзя: после разделения продолжайте только в нужной части. Рекурсии не нужно. Массив можно переставлять. Ввод: `n`, числа, `k`.
---starter
#include <stdio.h>

int nth(int a[], int n, int k)
{
    return 0;
}

int main(void)
{
    static int a[1000];
    int n, k;

    if (scanf("%d", &n) != 1 || n > 1000) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &a[i]) != 1) {
            return 1;
        }
    }
    while (scanf("%d", &k) == 1) {
        printf("%d\n", nth(a, n, k));
    }
    return 0;
}
---solution
#include <stdio.h>

static void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

int nth(int a[], int n, int k)
{
    int from = 0, to = n;

    while (to - from > 1) {
        int pivot = a[from + (to - from) / 2];
        int less = from, i = from, more = to;

        while (i < more) {
            if (a[i] < pivot) {
                swap(&a[i++], &a[less++]);
            } else if (a[i] > pivot) {
                swap(&a[i], &a[--more]);
            } else {
                i++;
            }
        }
        if (k < less) {
            to = less;
        } else if (k >= more) {
            from = more;
        } else {
            return pivot;
        }
    }
    return a[k];
}

int main(void)
{
    static int a[1000];
    int n, k;

    if (scanf("%d", &n) != 1 || n > 1000) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &a[i]) != 1) {
            return 1;
        }
    }
    while (scanf("%d", &k) == 1) {
        printf("%d\n", nth(a, n, k));
    }
    return 0;
}
---rules
forbid /\bqsort\b/ Без полной сортировки.
forbid /int\s+nth\s*\([^)]*\)\s*\{[\s\S]*\bnth\s*\([\s\S]*int\s+main/ Без рекурсии.
---tests
stdin: 7 9 1 8 2 7 3 6 0 3 6
stdout:
1
6
9
===
stdin: 5 4 4 4 1 9 1 2 3 4
stdout:
4
4
4
9
===
stdin: 1 42 0
stdout:
42
---hint
Разделите на три части. Если `k` попал в среднюю — ответ найден, иначе сузьте границы до левой или правой части.
````

````task
id: alg-ex-1-8
title: Упражнение G1-8. Устойчивый qsort
---
Отсортируйте строки по **длине** с помощью `qsort` так, чтобы строки одинаковой длины остались в исходном порядке. Ввод: слова (до 100, до 19 букв). Подсказка в условии: сортируйте структуры, где вместе со словом лежит его исходный номер.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char text[20];
    int number;
} word_t;

static int compare(const void *pa, const void *pb)
{
    const word_t *a = pa, *b = pb;
    size_t la = strlen(a->text), lb = strlen(b->text);

    if (la != lb) {
        return (la > lb) - (la < lb);
    }
    return (a->number > b->number) - (a->number < b->number);
}

int main(void)
{
    static word_t w[100];
    int n = 0;

    while (n < 100 && scanf("%19s", w[n].text) == 1) {
        w[n].number = n;
        n++;
    }
    qsort(w, (size_t)n, sizeof w[0], compare);
    for (int i = 0; i < n; i++) {
        printf("%s ", w[i].text);
    }
    printf("\n");
    return 0;
}
---rules
require /\bqsort\s*\(/ Нужен `qsort`.
---tests
stdin: pear fig apple kiwi plum nut banana date
stdout:
fig nut pear kiwi plum date apple banana 
===
stdin: c b a
stdout:
c b a 
---hint
При равной длине сравнивайте исходные номера: одинаковых пар тогда не бывает, и порядок однозначен.
````
