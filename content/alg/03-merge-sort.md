---
id: alg-1-3
title: Сортировка слиянием
summary: Разделяй и властвуй, слияние двух упорядоченных частей, рекурсивная и восходящая сортировка, почему O(n log n), подсчёт инверсий, сортировка списка, слияние многих последовательностей и внешняя сортировка.
sources: Mastering Algorithms with C, гл. 12 («Merge Sort»); C Unleashed, гл. 13 («Rapid Sorting Techniques»); Advanced Topics in C, гл. 1 и 10; Data Structures Using C, 2nd ed., гл. 14
---

## Разделяй и властвуй

Приём для многих задач:

1. разделить задачу на части того же вида;
2. решить части (рекурсией);
3. собрать ответ из ответов.

Для сортировки: разделить массив пополам, отсортировать половины и **слить**. Слияние двух упорядоченных частей — один проход (оно уже было в уроке [Поиск и сортировка](#/l/search-sort)).

```c debug
#include <stdio.h>
#include <string.h>

static int buf[100];

/* Merges a[from..mid) and a[mid..to) */
static void merge(int a[], int from, int mid, int to)
{
    int i = from, j = mid, k = from;

    while (i < mid && j < to) {
        buf[k++] = (a[j] < a[i]) ? a[j++] : a[i++];     /* equal: from the left part first */
    }
    while (i < mid) {
        buf[k++] = a[i++];
    }
    while (j < to) {
        buf[k++] = a[j++];
    }
    memcpy(&a[from], &buf[from], (size_t)(to - from) * sizeof a[0]);
}

static void merge_sort(int a[], int from, int to)
{
    if (to - from < 2) {
        return;
    }
    int mid = from + (to - from) / 2;

    merge_sort(a, from, mid);
    merge_sort(a, mid, to);
    merge(a, from, mid, to);
}

int main(void)
{
    int a[] = { 8, 3, 5, 1, 9, 2, 7 };

    merge_sort(a, 0, 7);
    for (int i = 0; i < 7; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

Границы `[from, to)`: начало входит, конец нет. Тогда длина — `to - from`, а две половины стыкуются без `+1` и `−1`.

## Почему O(n log n)

Делить пополам можно `log n` раз — столько **уровней**. На каждом уровне все слияния вместе проходят `n` элементов. Итого `n log n`, и это **всегда**: худший случай не хуже среднего. Расплата — второй массив.

Условие `a[j] < a[i]` (строго) берёт при равенстве элемент из **левой** части — сортировка устойчива.

## Без рекурсии

Можно начать снизу: слить соседние элементы в пары, пары — в четвёрки и так далее. Стек не нужен:

```c
#include <stdio.h>
#include <string.h>

#define N 10

static void merge_sort(int a[], int n)
{
    static int b[N];

    for (int width = 1; width < n; width *= 2) {
        for (int from = 0; from < n; from += 2 * width) {
            int mid = from + width < n ? from + width : n;
            int to = from + 2 * width < n ? from + 2 * width : n;
            int i = from, j = mid;

            for (int k = from; k < to; k++) {
                if (i < mid && (j >= to || a[i] <= a[j])) {
                    b[k] = a[i++];
                } else {
                    b[k] = a[j++];
                }
            }
        }
        memcpy(a, b, (size_t)n * sizeof a[0]);
        printf("width %d:", width);
        for (int i = 0; i < n; i++) {
            printf(" %d", a[i]);
        }
        printf("\n");
    }
}

int main(void)
{
    int a[N] = { 7, 2, 9, 4, 1, 8, 3, 6, 5, 0 };

    merge_sort(a, N);
    return 0;
}
```

Внутри одного условия — оба случая «часть закончилась». Прочитайте его медленно: берём слева, если слева ещё есть, а справа кончилось **или** левый не больше.

## Инверсии

Когда из правой части берут элемент раньше левых, он «перепрыгивает» через все оставшиеся слева: столько инверсий и устраняется. Подсчёт инверсий превращается из O(n²) в O(n log n) — одной добавленной строкой (это упражнение).

## Список

Связный список сортируют именно слиянием: узлы не копируются, меняются только ссылки, второй массив не нужен. Середину находят двумя указателями — один идёт вдвое быстрее:

```c debug
#include <stdio.h>
#include <stdlib.h>

struct node {
    int x;
    struct node *next;
};

static struct node *merge(struct node *a, struct node *b)
{
    struct node head = { 0, NULL }, *tail = &head;      /* a dummy node: no special first case */

    while (a != NULL && b != NULL) {
        struct node **from = (b->x < a->x) ? &b : &a;

        tail->next = *from;
        tail = *from;
        *from = (*from)->next;
    }
    tail->next = (a != NULL) ? a : b;
    return head.next;
}

static struct node *sort(struct node *list)
{
    if (list == NULL || list->next == NULL) {
        return list;
    }
    struct node *slow = list, *fast = list->next;

    while (fast != NULL && fast->next != NULL) {
        slow = slow->next;
        fast = fast->next->next;
    }
    struct node *second = slow->next;

    slow->next = NULL;
    return merge(sort(list), sort(second));
}

int main(void)
{
    static struct node nodes[] = { { 4, NULL }, { 1, NULL }, { 3, NULL }, { 2, NULL }, { 5, NULL } };

    for (int i = 0; i < 4; i++) {
        nodes[i].next = &nodes[i + 1];
    }
    for (struct node *p = sort(nodes); p != NULL; p = p->next) {
        printf("%d ", p->x);
    }
    printf("\n");
    return 0;
}
```

## Внешняя сортировка

Данные не помещаются в память? Читают сколько помещается, сортируют, пишут в файл — получаются упорядоченные **серии**. Потом серии сливают: для слияния достаточно держать в памяти по одному элементу каждой. Так сортируют файлы в сотни раз больше памяти; тем же способом соединяют журналы от разных устройств.

> [!EMBEDDED]
> На микроконтроллере второго массива обычно нет, и слияние не берут. Зато слияние **потоков** — частая задача: события двух датчиков, каждый со своим временем, надо выдать в общем порядке. Для этого нужен один элемент от каждого потока.

```quiz
? Сложность сортировки слиянием в худшем случае?
+ O(n log n)
- O(n²)
- O(n)

? Сколько дополнительной памяти нужно для массива?
+ O(n)
- O(1)
- O(n²)

? Сколько уровней деления у массива из 8 элементов?
= 3

? Что сделает сортировку неустойчивой?
+ брать при равенстве элемент из правой части
- брать при равенстве элемент из левой части
- делить на неравные части

? Сколько элементов каждой серии достаточно держать в памяти при слиянии?
= 1
```

## Упражнения

````task
id: alg-ex-1-5
title: Упражнение G1-5. Число инверсий
---
Посчитайте инверсии — пары `i < j`, где `a[i] > a[j]`, — сортировкой слиянием за O(n log n). Равные элементы инверсии не образуют. Ввод: числа (до 1000). Вывод: число инверсий. Вложенный перебор пар запрещён.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    static int a[1000];
    int n = 0;

    while (n < 1000 && scanf("%d", &a[n]) == 1) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static int buf[1000];

static long sort(int a[], int from, int to)
{
    if (to - from < 2) {
        return 0;
    }
    int mid = from + (to - from) / 2;
    long count = sort(a, from, mid) + sort(a, mid, to);
    int i = from, j = mid, k = from;

    while (i < mid && j < to) {
        if (a[j] < a[i]) {
            buf[k++] = a[j++];
            count += mid - i;               /* it jumps over everything left in the first part */
        } else {
            buf[k++] = a[i++];
        }
    }
    while (i < mid) {
        buf[k++] = a[i++];
    }
    while (j < to) {
        buf[k++] = a[j++];
    }
    memcpy(&a[from], &buf[from], (size_t)(to - from) * sizeof a[0]);
    return count;
}

int main(void)
{
    static int a[1000];
    int n = 0;

    while (n < 1000 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%ld\n", sort(a, 0, n));
    return 0;
}
---rules
forbid /for\s*\([^)]*\)\s*\{?\s*for\s*\(/ Перебор всех пар запрещён.
---tests
stdin: 3 1 2
stdout:
2
===
stdin: 5 4 3 2 1
stdout:
10
===
stdin: 1 2 2 3
stdout:
0
===
stdin: 4 1 3 1 5 2 4
stdout:
8
---hint
Инверсии внутри половин посчитает рекурсия, между половинами — слияние: при взятии из правой части добавьте число оставшихся слева.
````

````task
id: alg-ex-1-6
title: Упражнение G1-6. Слияние потоков
---
Вводится `k` (до 8) и `k` упорядоченных потоков: каждый — время событий, в конце `-1`. Выведите все события по порядку: `время:поток`. При равном времени первым идёт поток с меньшим номером (с 0). Потоки хранятся в массивах (до 50 событий), слияние — за один общий проход: в каждый момент смотрите только **первый невыданный** элемент каждого потока. Сортировать нельзя.
---starter
#include <stdio.h>

int main(void)
{
    static int s[8][51];
    int k;

    if (scanf("%d", &k) != 1) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    static int s[8][51];
    int pos[8] = { 0 };
    int k;

    if (scanf("%d", &k) != 1) {
        return 1;
    }
    for (int i = 0; i < k; i++) {
        int n = 0;

        while (n < 50 && scanf("%d", &s[i][n]) == 1 && s[i][n] >= 0) {
            n++;
        }
        s[i][n] = -1;
    }
    for (;;) {
        int best = -1;

        for (int i = 0; i < k; i++) {
            int t = s[i][pos[i]];

            if (t >= 0 && (best < 0 || t < s[best][pos[best]])) {
                best = i;
            }
        }
        if (best < 0) {
            break;
        }
        printf("%d:%d ", s[best][pos[best]], best);
        pos[best]++;
    }
    printf("\n");
    return 0;
}
---rules
forbid /\bqsort\b/ Сортировать не нужно.
---tests
stdin: 3 1 4 9 -1 2 4 -1 3 -1
stdout:
1:0 2:1 3:2 4:0 4:1 9:0 
===
stdin: 2 -1 5 5 -1
stdout:
5:1 5:1 
---hint
На каждом шаге выберите поток с наименьшим очередным временем; строгое «меньше» отдаёт предпочтение меньшему номеру.
````
