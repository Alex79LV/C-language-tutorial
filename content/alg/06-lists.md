---
id: alg-2-1
title: Двусвязные списки и очереди
summary: Двусвязный список с кольцевым служебным узлом, вставка и удаление за O(1), список внутри структуры (container_of), список на массиве без malloc, деки, кэш LRU, монотонная очередь.
sources: Mastering Algorithms with C, гл. 5 («Linked Lists») и 6 («Stacks and Queues»); Data Structures Using C, 2nd ed., гл. 6 и 8; C Unleashed, гл. 11
---

## Две ссылки

Односвязный список — в уроке [Связный список](#/l/linked-list). Его неудобство: чтобы удалить узел, надо знать **предыдущий**. Если у узла две ссылки, удаление — O(1), нужен только сам узел.

Второе неудобство — особые случаи: пустой список, первый, последний. Их убирает **служебный узел**: список замыкается в кольцо через него, и у каждого настоящего узла всегда есть оба соседа.

```c debug
#include <stdio.h>
#include <stdlib.h>

struct node {
    struct node *prev, *next;
    int x;
};

static void list_init(struct node *head)
{
    head->prev = head->next = head;
}

/* Inserts n before the node at */
static void insert_before(struct node *at, struct node *n)
{
    n->prev = at->prev;
    n->next = at;
    at->prev->next = n;
    at->prev = n;
}

static void unlink(struct node *n)
{
    n->prev->next = n->next;
    n->next->prev = n->prev;
}

int main(void)
{
    struct node head;
    struct node a = { NULL, NULL, 1 }, b = { NULL, NULL, 2 }, c = { NULL, NULL, 3 };

    list_init(&head);
    insert_before(&head, &a);               /* before the head = at the end */
    insert_before(&head, &b);
    insert_before(head.next, &c);           /* at the beginning */
    unlink(&a);
    for (struct node *p = head.next; p != &head; p = p->next) {
        printf("%d ", p->x);
    }
    printf("| back: ");
    for (struct node *p = head.prev; p != &head; p = p->prev) {
        printf("%d ", p->x);
    }
    printf("\n");
    return 0;
}
```

Ни одного `if`: служебный узел заменил все проверки. Нарисуйте четыре присваивания `insert_before` на бумаге — порядок важен.

## Ссылки внутри структуры

Один и тот же объект может быть в нескольких списках. Вместо «узел с указателем на данные» ссылки кладут **внутрь** данных, а от ссылок к объекту возвращаются вычитанием смещения поля:

```c
#include <stdio.h>
#include <stddef.h>

struct link {
    struct link *prev, *next;
};

#define container_of(ptr, type, member) ((type *)((char *)(ptr) - offsetof(type, member)))

typedef struct {
    int id;
    struct link by_time;                    /* could be in two lists at once */
    struct link by_owner;
} task_t;

int main(void)
{
    task_t t = { 42, { NULL, NULL }, { NULL, NULL } };
    struct link *from_list = &t.by_owner;   /* this is all the list knows */
    task_t *task = container_of(from_list, task_t, by_owner);

    printf("%d %d\n", task->id, task == &t);
    return 0;
}
```

Так устроены списки в ядре Linux и в ОС реального времени: выделять память под узлы не нужно вовсе.

## Список на массиве

Узлы можно держать в массиве, а вместо указателей хранить **номера**. Память заранее известна, номер занимает байт, а список свободных узлов — такой же список:

```c debug
#include <stdio.h>
#include <stdint.h>

#define SIZE 5
#define NONE 0xFFu

static uint8_t next[SIZE];
static int value[SIZE];
static uint8_t free_list, first = NONE;

static void init(void)
{
    for (uint8_t i = 0; i < SIZE; i++) {
        next[i] = (i + 1 < SIZE) ? (uint8_t)(i + 1) : NONE;
    }
    free_list = 0;
}

static int push(int x)
{
    uint8_t n = free_list;

    if (n == NONE) {
        return 0;
    }
    free_list = next[n];
    value[n] = x;
    next[n] = first;
    first = n;
    return 1;
}

static int pop(int *x)
{
    uint8_t n = first;

    if (n == NONE) {
        return 0;
    }
    first = next[n];
    *x = value[n];
    next[n] = free_list;                    /* back to the free list */
    free_list = n;
    return 1;
}

int main(void)
{
    int x, pushed = 0;

    init();
    while (push(pushed * 10)) {
        pushed++;
    }
    printf("pushed %d:", pushed);
    while (pop(&x)) {
        printf(" %d", x);
    }
    printf("\n");
    return 0;
}
```

## LRU

Кэш хранит недавно использованное и при нехватке места выбрасывает **давнее всего** использованное (*least recently used*). Список по времени: использовали — перенести в начало, место кончилось — удалить последний. Обе операции O(1). Чтобы и **поиск** был O(1), рядом держат хеш-таблицу (следующий урок).

## Дек и монотонная очередь

**Дек** — очередь, открытая с двух сторон. С его помощью за O(n) находят максимум в каждом окне из `k` соседних элементов: в деке лежат номера, значения которых **убывают**. Новый элемент выталкивает с конца все меньшие — они уже никогда не станут максимумом.

```c debug
#include <stdio.h>

int main(void)
{
    int a[] = { 4, 2, 7, 1, 3, 3, 9, 5 };
    int deque[8], front = 0, back = 0;      /* indexes; a[deque[…]] decreases */
    const int k = 3;

    for (int i = 0; i < 8; i++) {
        while (back > front && a[deque[back - 1]] <= a[i]) {
            back--;
        }
        deque[back++] = i;
        if (deque[front] <= i - k) {
            front++;                        /* left the window */
        }
        if (i >= k - 1) {
            printf("%d ", a[deque[front]]);
        }
    }
    printf("\n");
    return 0;
}
```

Вложенный `while` не делает алгоритм квадратичным: каждый номер входит в дек один раз и выходит один раз — амортизированно O(1).

> [!EMBEDDED]
> Скользящие минимум и максимум нужны для обнаружения размаха сигнала и автоматической настройки порога. Наивный пересчёт окна на каждом отсчёте — O(k), монотонная очередь — O(1) в среднем.

```quiz
? Зачем кольцевому списку служебный узел?
+ исчезают особые случаи первого и последнего
- чтобы хранить длину
- для ускорения поиска

? Сколько присваиваний указателей в удалении из двусвязного кольца?
= 2

? Что делает `container_of`?
+ по адресу поля находит всю структуру
- проверяет тип
- выделяет память

? Что выбрасывает кэш LRU?
+ то, чем дольше всего не пользовались
- самое большое
- последнее добавленное

? Почему скользящий максимум через дек — O(n)?
+ каждый номер входит и выходит один раз
- дек короткий
- нет вложенных циклов
```

## Упражнения

````task
id: alg-ex-2-1
title: Упражнение G2-1. Кэш LRU
---
Кэш на 3 записи «ключ — значение». Команды: `p ключ значение` — записать (если ключ есть, заменить значение), `g ключ` — прочитать (печатается значение или `-1`). И запись, и чтение делают ключ самым свежим. При нехватке места удаляется самый давний. Команда `l` печатает ключи от свежего к давнему.

Список — двусвязный, с кольцевым служебным узлом, узлы в массиве. `malloc` нельзя. Поиск по ключу — перебором.
---starter
#include <stdio.h>
#include <stddef.h>

#define CAP 3

struct node {
    struct node *prev, *next;
    int key, value;
};

static struct node head = { &head, &head, 0, 0 };
static struct node nodes[CAP];
static int used;

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stddef.h>

#define CAP 3

struct node {
    struct node *prev, *next;
    int key, value;
};

static struct node head = { &head, &head, 0, 0 };
static struct node nodes[CAP];
static int used;

static void take_out(struct node *n)
{
    n->prev->next = n->next;
    n->next->prev = n->prev;
}

static void to_front(struct node *n)
{
    n->next = head.next;
    n->prev = &head;
    head.next->prev = n;
    head.next = n;
}

static struct node *find(int key)
{
    for (struct node *p = head.next; p != &head; p = p->next) {
        if (p->key == key) {
            return p;
        }
    }
    return NULL;
}

static void put(int key, int value)
{
    struct node *n = find(key);

    if (n != NULL) {
        take_out(n);
    } else if (used < CAP) {
        n = &nodes[used++];
    } else {
        n = head.prev;                      /* the oldest */
        take_out(n);
    }
    n->key = key;
    n->value = value;
    to_front(n);
}

static int get(int key)
{
    struct node *n = find(key);

    if (n == NULL) {
        return -1;
    }
    take_out(n);
    to_front(n);
    return n->value;
}

int main(void)
{
    char cmd;
    int k, v;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'p' && scanf("%d %d", &k, &v) == 2) {
            put(k, v);
        } else if (cmd == 'g' && scanf("%d", &k) == 1) {
            printf("%d\n", get(k));
        } else if (cmd == 'l') {
            for (struct node *p = head.next; p != &head; p = p->next) {
                printf("%d ", p->key);
            }
            printf("\n");
        }
    }
    return 0;
}
---rules
forbid /\b(malloc|calloc)\b/ Без динамической памяти.
---tests
stdin: p 1 10 p 2 20 p 3 30 g 1 p 4 40 g 2 l g 3 l
stdout:
10
-1
4 1 3 
30
3 4 1 
===
stdin: g 5 p 5 1 p 5 2 l g 5 p 6 1 p 7 1 p 8 1 l
stdout:
-1
5 
2
8 7 6 
---hint
Разложите на операции «изъять узел» и «поставить в начало». Самый давний — `head.prev`.
````

````task
id: alg-ex-2-2
title: Упражнение G2-2. Скользящий минимум
---
Вводится `k` и числа (до 1000). Выведите минимум каждого окна из `k` соседних чисел. Время O(n): монотонная очередь номеров, перебор окна запрещён. Если чисел меньше `k`, выведите `none`.
---starter
#include <stdio.h>

int main(void)
{
    static int a[1000];
    int n = 0, k;

    if (scanf("%d", &k) != 1) {
        return 1;
    }
    while (n < 1000 && scanf("%d", &a[n]) == 1) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    static int a[1000], deque[1000];
    int n = 0, k, front = 0, back = 0;

    if (scanf("%d", &k) != 1) {
        return 1;
    }
    while (n < 1000 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    if (n < k) {
        printf("none\n");
        return 0;
    }
    for (int i = 0; i < n; i++) {
        while (back > front && a[deque[back - 1]] >= a[i]) {
            back--;
        }
        deque[back++] = i;
        if (deque[front] <= i - k) {
            front++;
        }
        if (i >= k - 1) {
            printf("%d ", a[deque[front]]);
        }
    }
    printf("\n");
    return 0;
}
---tests
stdin: 3 4 2 7 1 3 3 9 5
stdout:
2 1 1 1 3 3 
===
stdin: 1 5 4 6
stdout:
5 4 6 
===
stdin: 4 1 2 3
stdout:
none
===
stdin: 2 5 5 5
stdout:
5 5 
---hint
Как скользящий максимум, но выталкивайте с конца **большие** (и равные).
````
