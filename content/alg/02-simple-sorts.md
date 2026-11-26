---
id: alg-1-2
title: Простые сортировки
summary: Что значит отсортировать, устойчивость, сортировка вставками и её инвариант, почти упорядоченные данные, вставки с двоичным поиском, сортировка Шелла, сортировка номеров вместо самих данных, порядок по нескольким ключам.
sources: Mastering Algorithms with C, гл. 12 («Insertion Sort»); Data Structures Using C, 2nd ed., гл. 14; Advanced Topics in C, гл. 1; K&R, разд. 3.5 (сортировка Шелла)
---

## Что уже было

Выбор, пузырёк и вставки — в уроке [Поиск и сортировка](#/l/search-sort). Все три — O(n²). Здесь — почему из них чаще всего берут **вставки** и как их ускорить.

## Вставки

Инвариант: перед шагом `i` первые `i` элементов упорядочены. Шаг вставляет следующий на его место:

```c debug
#include <stdio.h>

static void insertion_sort(int a[], int n)
{
    for (int i = 1; i < n; i++) {
        int x = a[i], j = i;

        while (j > 0 && a[j - 1] > x) {
            a[j] = a[j - 1];                /* shift, not swap: one assignment instead of three */
            j--;
        }
        a[j] = x;
    }
}

int main(void)
{
    int a[] = { 5, 2, 9, 1, 5, 6 };

    insertion_sort(a, 6);
    for (int i = 0; i < 6; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

Чем данные ближе к порядку, тем меньше работы. Число сдвигов равно числу **инверсий** — пар, стоящих не в том порядке. Уже упорядоченный массив — O(n), почти упорядоченный — почти O(n). Поэтому вставки хороши для данных, в которые изредка добавляют элемент.

## Устойчивость

Сортировка **устойчива**, если равные элементы остаются в исходном порядке. Для чисел это незаметно, для записей — важно: список, отсортированный по фамилии, после **устойчивой** сортировки по отделу внутри отдела останется по фамилии.

| Сортировка | Устойчива | Худший случай | Дополнительная память |
|---|---|---|---|
| вставками | да | O(n²) | O(1) |
| пузырьком | да | O(n²) | O(1) |
| выбором | нет | O(n²) | O(1) |
| Шелла | нет | зависит от шагов | O(1) |
| слиянием | да | O(n log n) | O(n) |
| быстрая | нет | O(n²) | O(log n) |
| кучей | нет | O(n log n) | O(1) |

Во вставках устойчивость держится на знаке: `a[j - 1] > x`. Напишите `>=` — и равные поменяются местами.

## Двоичные вставки

Место можно найти двоичным поиском: сравнений станет O(n log n), но сдвигов по-прежнему O(n²). Выгодно, когда сравнение **дорогое** (длинные строки), а сдвиг дешёвый (указатели).

## Сортировка Шелла

Главная беда вставок — элемент движется по одной позиции. Шелл предложил сначала упорядочить элементы, стоящие **далеко** друг от друга, с шагом `h`, потом шаг уменьшать. Последний проход с шагом 1 — обычные вставки, но массив уже почти упорядочен.

```c
#include <stdio.h>
#include <stdlib.h>

static long moves;

static void shell_sort(int a[], int n)
{
    int h = 1;

    while (h < n / 3) {
        h = 3 * h + 1;                      /* 1, 4, 13, 40, 121, … */
    }
    for (; h >= 1; h /= 3) {
        for (int i = h; i < n; i++) {
            int x = a[i], j = i;

            while (j >= h && a[j - h] > x) {
                a[j] = a[j - h];
                j -= h;
                moves++;
            }
            a[j] = x;
        }
    }
}

static void insertion_sort(int a[], int n)
{
    for (int i = 1; i < n; i++) {
        int x = a[i], j = i;

        while (j > 0 && a[j - 1] > x) {
            a[j] = a[j - 1];
            j--;
            moves++;
        }
        a[j] = x;
    }
}

int main(void)
{
    static int a[400], b[400];

    srand(1);
    for (int i = 0; i < 400; i++) {
        a[i] = b[i] = rand() % 10000;
    }
    moves = 0;
    insertion_sort(a, 400);
    printf("insertion: %ld moves\n", moves);
    moves = 0;
    shell_sort(b, 400);
    printf("shell:     %ld moves\n", moves);
    for (int i = 0; i < 400; i++) {
        if (a[i] != b[i]) {
            printf("different!\n");
        }
    }
    return 0;
}
```

Разница — больше чем в десять раз и растёт вместе с `n`, а код почти тот же. Точная сложность зависит от последовательности шагов; для этой она не хуже O(n^1,5).

## Сортировать номера

Большие записи двигать дорого. Вместо них сортируют массив **номеров** (или указателей), а записи остаются на месте. Заодно можно держать несколько порядков сразу: по имени, по дате.

```c
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[12];
    int dept;
} person_t;

static const person_t people[] = {
    { "Ivanov", 2 }, { "Brown", 1 }, { "Adams", 2 }, { "Clark", 1 }
};

#define COUNT 4

/* First by the department, then by the name. */
static int before(int i, int j)
{
    if (people[i].dept != people[j].dept) {
        return people[i].dept < people[j].dept;
    }
    return strcmp(people[i].name, people[j].name) < 0;
}

int main(void)
{
    int order[COUNT];

    for (int i = 0; i < COUNT; i++) {
        int j = i;

        while (j > 0 && before(i, order[j - 1])) {
            order[j] = order[j - 1];
            j--;
        }
        order[j] = i;
    }
    for (int i = 0; i < COUNT; i++) {
        printf("%d %s\n", people[order[i]].dept, people[order[i]].name);
    }
    return 0;
}
```

Сравнение по нескольким ключам: первый различающийся ключ решает. Функция сравнения обязана быть **согласованной**: если `a < b` и `b < c`, то `a < c`.

```quiz
? Сколько сдвигов сделают вставки на уже упорядоченном массиве?
= 0

? Что такое устойчивая сортировка?
+ равные элементы сохраняют исходный порядок
- не портит память
- время не зависит от данных

? Почему сортировка Шелла быстрее обычных вставок?
+ элементы сразу прыгают далеко
- меньше кода
- она использует вторую память

? Сколько инверсий в массиве 3 1 2?
= 2

? Когда выгодно сортировать номера, а не записи?
+ когда записи большие
- когда записей две
- всегда
```

## Упражнения

````task
id: alg-ex-1-3
title: Упражнение G1-3. Двоичные вставки
---
Напишите **устойчивую** сортировку вставками с двоичным поиском места: `void binary_insertion(record_t a[], int n)` — по ключу `key`. Число сравнений ключей (функция `key_less`, она их считает) для 8 элементов — не больше 17. Печатаются записи и число сравнений.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    int key;
    char tag;
} record_t;

static int compared;

static int key_less(const record_t *a, const record_t *b)
{
    compared++;
    return a->key < b->key;
}

void binary_insertion(record_t a[], int n)
{
}

int main(void)
{
    record_t a[100];
    int n = 0;

    while (n < 100 && scanf("%d%c", &a[n].key, &a[n].tag) == 2) {
        n++;
    }
    binary_insertion(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d%c ", a[i].key, a[i].tag);
    }
    printf("\n%s\n", n == 8 ? (compared <= 17 ? "few" : "many") : "-");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct {
    int key;
    char tag;
} record_t;

static int compared;

static int key_less(const record_t *a, const record_t *b)
{
    compared++;
    return a->key < b->key;
}

void binary_insertion(record_t a[], int n)
{
    for (int i = 1; i < n; i++) {
        record_t x = a[i];
        int low = 0, high = i;              /* the place is in low..high */

        while (low < high) {
            int mid = low + (high - low) / 2;

            if (key_less(&x, &a[mid])) {
                high = mid;
            } else {
                low = mid + 1;              /* equal: to the right, that keeps the order */
            }
        }
        memmove(&a[low + 1], &a[low], (size_t)(i - low) * sizeof a[0]);
        a[low] = x;
    }
}

int main(void)
{
    record_t a[100];
    int n = 0;

    while (n < 100 && scanf("%d%c", &a[n].key, &a[n].tag) == 2) {
        n++;
    }
    binary_insertion(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d%c ", a[i].key, a[i].tag);
    }
    printf("\n%s\n", n == 8 ? (compared <= 17 ? "few" : "many") : "-");
    return 0;
}
---rules
require /key_less\s*\(/ Сравнивайте функцией `key_less`.
forbid /\bqsort\b/ Без `qsort`.
---tests
stdin: 5a 3b 5c 1d 3e 9f 1g 5h
stdout:
1d 1g 3b 3e 5a 5c 5h 9f 
few
===
stdin: 8a 7b 6c 5d 4e 3f 2g 1h
stdout:
1h 2g 3f 4e 5d 6c 7b 8a 
few
===
stdin: 2a 2b 2c
stdout:
2a 2b 2c 
-
---hint
Ищите **первый** элемент, который больше вставляемого: при равенстве идите вправо.
````

````task
id: alg-ex-1-4
title: Упражнение G1-4. Порядок по нескольким ключам
---
Вводятся записи `имя отдел зарплата` (до 50). Отсортируйте **номера** записей: отдел по возрастанию, внутри отдела зарплата по **убыванию**, при равной зарплате — имя по алфавиту. Сами записи не переставляйте. Любая сортировка, кроме `qsort`.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[20];
    int dept, pay;
} person_t;

static person_t p[50];

int main(void)
{
    int n = 0;

    while (n < 50 && scanf("%19s %d %d", p[n].name, &p[n].dept, &p[n].pay) == 3) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[20];
    int dept, pay;
} person_t;

static person_t p[50];

static int before(int i, int j)
{
    if (p[i].dept != p[j].dept) {
        return p[i].dept < p[j].dept;
    }
    if (p[i].pay != p[j].pay) {
        return p[i].pay > p[j].pay;
    }
    return strcmp(p[i].name, p[j].name) < 0;
}

int main(void)
{
    int n = 0, order[50];

    while (n < 50 && scanf("%19s %d %d", p[n].name, &p[n].dept, &p[n].pay) == 3) {
        n++;
    }
    for (int i = 0; i < n; i++) {
        int j = i;

        while (j > 0 && before(i, order[j - 1])) {
            order[j] = order[j - 1];
            j--;
        }
        order[j] = i;
    }
    for (int i = 0; i < n; i++) {
        printf("%d %d %s\n", p[order[i]].dept, p[order[i]].pay, p[order[i]].name);
    }
    return 0;
}
---rules
forbid /\bqsort\b/ Без `qsort`.
forbid /\bp\s*\[\s*\w+\s*\]\s*=[^=]/ Записи не переставляются.
---tests
stdin: Kim 2 100 Bob 1 90 Ann 2 100 Zed 1 95 Lee 2 120
stdout:
1 95 Zed
1 90 Bob
2 120 Lee
2 100 Ann
2 100 Kim
===
stdin: Solo 7 1
stdout:
7 1 Solo
---hint
Функция `before(i, j)` сравнивает записи по номерам, первый различающийся ключ решает.
````
