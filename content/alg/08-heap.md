---
id: alg-2-3
title: Куча и очередь с приоритетом
summary: Двоичная куча в массиве, просеивание вверх и вниз, построение за O(n), сортировка кучей, очередь с приоритетом, k наибольших из потока, медиана потока, слияние многих последовательностей, очередь событий по времени.
sources: Mastering Algorithms with C, гл. 10 («Heaps and Priority Queues»); Data Structures Using C, 2nd ed., гл. 12 («Heaps»); C Unleashed, гл. 13; Intermediate C Programming, 2nd ed., гл. 27
---

## Задача

Нужно много раз добавлять элементы и забирать **наименьший** (или самый важный). Упорядоченный массив забирает за O(1), но добавляет за O(n); неупорядоченный — наоборот. Куча делает то и другое за O(log n).

## Дерево в массиве

**Двоичная куча** — почти полное двоичное дерево, где родитель не больше детей. Указатели не нужны: дерево лежит в массиве по уровням.

```text
index:   0  1  2  3  4  5
value:   1  3  2  7  4  5

            1
         3     2
        7 4   5
```

У узла `i` дети — `2i + 1` и `2i + 2`, родитель — `(i − 1) / 2`. Наименьший всегда в `a[0]`. Больше о порядке куча ничего не обещает.

```c debug
#include <stdio.h>

#define CAP 100

static int heap[CAP], count;

static void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

static void push(int x)
{
    int i = count++;

    heap[i] = x;
    while (i > 0 && heap[(i - 1) / 2] > heap[i]) {      /* sift up */
        swap(&heap[(i - 1) / 2], &heap[i]);
        i = (i - 1) / 2;
    }
}

static void sift_down(int i)
{
    for (;;) {
        int child = 2 * i + 1;

        if (child >= count) {
            break;
        }
        if (child + 1 < count && heap[child + 1] < heap[child]) {
            child++;                                    /* the smaller child */
        }
        if (heap[i] <= heap[child]) {
            break;
        }
        swap(&heap[i], &heap[child]);
        i = child;
    }
}

static int pop(void)
{
    int top = heap[0];

    heap[0] = heap[--count];
    sift_down(0);
    return top;
}

int main(void)
{
    int x[] = { 7, 3, 5, 1, 4, 2 };

    for (int i = 0; i < 6; i++) {
        push(x[i]);
    }
    while (count > 0) {
        printf("%d ", pop());
    }
    printf("\n");
    return 0;
}
```

Меняться при спуске нужно с **меньшим** ребёнком: иначе он окажется под большим.

## Сортировка кучей

Построить кучу из готового массива можно за O(n): просеять вниз все узлы от середины к началу. Дальше — снимать вершину и класть в конец. Второй памяти нет, худший случай O(n log n):

```c
#include <stdio.h>

static void sift_down(int a[], int n, int i)
{
    int x = a[i];

    for (;;) {
        int child = 2 * i + 1;

        if (child >= n) {
            break;
        }
        if (child + 1 < n && a[child + 1] > a[child]) {
            child++;
        }
        if (x >= a[child]) {
            break;
        }
        a[i] = a[child];
        i = child;
    }
    a[i] = x;
}

static void heap_sort(int a[], int n)
{
    for (int i = n / 2 - 1; i >= 0; i--) {
        sift_down(a, n, i);                 /* a max-heap: the largest is on top */
    }
    for (int end = n - 1; end > 0; end--) {
        int t = a[0];

        a[0] = a[end];
        a[end] = t;
        sift_down(a, end, 0);
    }
}

int main(void)
{
    int a[] = { 5, 2, 9, 4, 1, 7, 3, 8, 6 };

    heap_sort(a, 9);
    for (int i = 0; i < 9; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
```

Просеивание здесь не меняет местами, а сдвигает и ставит элемент в конце — присваиваний втрое меньше. Сортировка неустойчива.

## Очередь с приоритетом

Куча хранит пары «приоритет — данные». Если приоритеты равны, куча порядка не сохраняет; нужен порядок поступления — добавьте вторым ключом номер.

Главное применение — **очередь событий**: каждое со своим временем, первым выполняется ближайшее. Так устроены планировщики и моделирование.

```c
#include <stdio.h>

typedef struct {
    unsigned time, seq;
    const char *name;
} event_t;

static event_t q[32];
static int count;
static unsigned next_seq;

static int earlier(const event_t *a, const event_t *b)
{
    return (a->time != b->time) ? a->time < b->time : a->seq < b->seq;
}

static void schedule(unsigned time, const char *name)
{
    event_t e = { time, next_seq++, name };
    int i = count++;

    while (i > 0 && earlier(&e, &q[(i - 1) / 2])) {
        q[i] = q[(i - 1) / 2];
        i = (i - 1) / 2;
    }
    q[i] = e;
}

static event_t take(void)
{
    event_t top = q[0], x = q[--count];
    int i = 0;

    for (;;) {
        int c = 2 * i + 1;

        if (c >= count) {
            break;
        }
        if (c + 1 < count && earlier(&q[c + 1], &q[c])) {
            c++;
        }
        if (!earlier(&q[c], &x)) {
            break;
        }
        q[i] = q[c];
        i = c;
    }
    q[i] = x;
    return top;
}

int main(void)
{
    schedule(30, "blink");
    schedule(10, "read");
    schedule(30, "send");
    schedule(20, "check");
    while (count > 0) {
        event_t e = take();

        printf("%u %s\n", e.time, e.name);
        if (e.time == 10) {
            schedule(e.time + 15, "read again");
        }
    }
    return 0;
}
```

## k наибольших

Из миллиона чисел нужны 10 наибольших. Держим кучу из 10 с **наименьшим** на вершине: новое число больше вершины — заменяет её. Время O(n log k), память O(k), поток можно не хранить. Обратите внимание: для наибольших нужна куча с минимумом.

## Медиана потока

Две кучи: в одной меньшая половина (наибольший на вершине), в другой большая (наименьший на вершине). Размеры держат равными или на единицу разными — медиана всегда на вершинах.

> [!EMBEDDED]
> Программные таймеры удобно держать в куче: ближайший срок — на вершине, аппаратный таймер настраивают только на него. Добавление и снятие — O(log n), при 32 таймерах это пять шагов, и худший случай известен.

```quiz
? Где дети узла с номером 4?
+ 9 и 10
- 5 и 6
- 8 и 9

? С каким ребёнком меняться при спуске в куче с минимумом?
+ с меньшим
- с левым
- с большим

? За сколько можно построить кучу из массива?
+ O(n)
- O(n log n)
- O(log n)

? Какая куча нужна для 10 наибольших из потока?
+ с минимумом на вершине
- с максимумом на вершине
- любая

? Номер родителя узла 10?
= 4
```

## Упражнения

````task
id: alg-ex-2-5
title: Упражнение G2-5. k наибольших
---
Вводится `k` (до 50), затем поток чисел неизвестной длины. Выведите `k` наибольших по **убыванию** (если чисел меньше — все). Хранить можно только `k` чисел: куча размера `k`. Сортировать весь поток нельзя; сами `k` чисел в конце снимаются с кучи.
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

static int heap[50], count;

static void sift_down(void)
{
    int i = 0, x = heap[0];

    for (;;) {
        int c = 2 * i + 1;

        if (c >= count) {
            break;
        }
        if (c + 1 < count && heap[c + 1] < heap[c]) {
            c++;
        }
        if (x <= heap[c]) {
            break;
        }
        heap[i] = heap[c];
        i = c;
    }
    heap[i] = x;
}

int main(void)
{
    int k, x, out[50];

    if (scanf("%d", &k) != 1 || k < 1 || k > 50) {
        return 1;
    }
    while (scanf("%d", &x) == 1) {
        if (count < k) {
            int i = count++;

            while (i > 0 && heap[(i - 1) / 2] > x) {
                heap[i] = heap[(i - 1) / 2];
                i = (i - 1) / 2;
            }
            heap[i] = x;
        } else if (x > heap[0]) {
            heap[0] = x;
            sift_down();
        }
    }
    int n = count;

    for (int i = n - 1; i >= 0; i--) {
        out[i] = heap[0];
        heap[0] = heap[--count];
        sift_down();
    }
    for (int i = 0; i < n; i++) {
        printf("%d ", out[i]);
    }
    printf("\n");
    return 0;
}
---rules
forbid /\bqsort\b/ Без `qsort`.
forbid /\[\s*(1000|500|10000)\s*\]/ Хранить весь поток нельзя.
---tests
stdin: 3 5 1 9 7 3 8 2
stdout:
9 8 7 
===
stdin: 5 2 -1 2
stdout:
2 2 -1 
===
stdin: 1 4 4 6 5
stdout:
6 
---hint
Куча с минимумом на вершине: вершина — самый слабый из отобранных. Снимая вершины, получаете числа по возрастанию — заполняйте ответ с конца.
````

````task
id: alg-ex-2-6
title: Упражнение G2-6. Программные таймеры
---
Очередь событий в куче (до 32). Команды: `s срок имя` — поставить (имя до 9 букв), `c имя` — снять **все** события с этим именем, `t время` — напечатать (через пробел, в конце перевод строки) и убрать все события со сроком не позже `время`, по порядку срока; при равных сроках — в порядке постановки; ничего нет — `-`.

При снятии удаляйте из середины кучи: на место удалённого ставится последний, и его просеивают в нужную сторону.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct {
    unsigned time, seq;
    char name[10];
} event_t;

static event_t q[32];
static int count;
static unsigned next_seq;

static int earlier(const event_t *a, const event_t *b)
{
    return (a->time != b->time) ? a->time < b->time : a->seq < b->seq;
}

static void place(int i, event_t x)
{
    while (i > 0 && earlier(&x, &q[(i - 1) / 2])) {
        q[i] = q[(i - 1) / 2];
        i = (i - 1) / 2;
    }
    for (;;) {
        int c = 2 * i + 1;

        if (c >= count) {
            break;
        }
        if (c + 1 < count && earlier(&q[c + 1], &q[c])) {
            c++;
        }
        if (!earlier(&q[c], &x)) {
            break;
        }
        q[i] = q[c];
        i = c;
    }
    q[i] = x;
}

static void take_out(int i)
{
    count--;
    if (i < count) {
        place(i, q[count]);
    }
}

int main(void)
{
    char cmd, name[10];
    unsigned time;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 's' && scanf("%u %9s", &time, name) == 2 && count < 32) {
            event_t e = { time, next_seq++, "" };

            strcpy(e.name, name);
            count++;
            place(count - 1, e);
        } else if (cmd == 'c' && scanf("%9s", name) == 1) {
            for (int i = 0; i < count; ) {
                if (strcmp(q[i].name, name) == 0) {
                    take_out(i);
                    i = 0;                  /* the order has changed: start again */
                } else {
                    i++;
                }
            }
        } else if (cmd == 't' && scanf("%u", &time) == 1) {
            int any = 0;

            while (count > 0 && q[0].time <= time) {
                printf("%s ", q[0].name);
                take_out(0);
                any = 1;
            }
            printf(any ? "\n" : "-\n");
        }
    }
    return 0;
}
---tests
stdin: s 30 blink s 10 read s 30 send s 20 check t 5 t 20 t 100
stdout:
-
read check 
blink send 
===
stdin: s 5 a s 4 b s 3 a s 9 c s 1 d c a t 10
stdout:
d b c 
===
stdin: s 7 x c x t 9 s 1 y t 1
stdout:
-
y 
---hint
Функция `place(i, x)` ставит `x` на место `i` и просеивает вверх или вниз — её хватает и для добавления, и для удаления из середины.
````
