---
id: ptr-3-1
title: Указатели на указатели
summary: Зачем нужен int **, как функция меняет указатель вызывающего, выделение памяти через выходной параметр, связный список и удаление элемента через указатель на указатель («хороший вкус» по Торвальдсу), argv.
sources: Reek «Pointers on C», гл. 6.10 и 13.1; Mailund «Pointers in C Programming» (2021), гл. 11 «Adding a Level of Indirection», гл. 12 «Pass by Reference»; K&R 2nd ed., гл. 5.6 и 5.10; James «Deep C Dives», Dive 10
---

## Ещё один уровень косвенности

Указатель — переменная, значит, у неё тоже есть адрес. Переменная, в которой хранится адрес указателя, — **указатель на указатель**:

```c debug
#include <stdio.h>

int main(void)
{
    int x = 1, y = 2;
    int *p = &x;
    int **pp = &p;          /* pp points to p, which points to x */

    **pp = 10;              /* x = 10 */
    *pp = &y;               /* p = &y: we changed the pointer through pp */
    **pp += 5;              /* y = 7 */
    printf("x=%d y=%d *p=%d\n", x, y, *p);
    return 0;
}
```

В отладчике видна цепочка стрелок `pp → p → x`, а после `*pp = &y` средняя стрелка переключается на `y`. Правило разыменования такое: каждая `*` проходит по одной стрелке. `*pp` — это `p`, а `**pp` — объект, на который указывает `p`.

## Функция, меняющая указатель

Из урока о передаче по ссылке: чтобы функция изменила переменную вызывающего, ей передают адрес этой переменной. Если переменная сама указатель, её адрес имеет тип `T **`. Типичный случай — функция, которая выделяет память и возвращает код ошибки, а указатель отдаёт через параметр:

```c debug
#include <stdio.h>
#include <stdlib.h>

/* make_range: allocate an array {from, ..., to-1}; returns its length or -1 */
int make_range(int from, int to, int **out)
{
    int n = to - from;
    int *a;

    if (n <= 0 || (a = malloc(n * sizeof *a)) == NULL)
        return -1;
    for (int i = 0; i < n; i++)
        a[i] = from + i;
    *out = a;               /* changes the caller's pointer */
    return n;
}

int main(void)
{
    int *v = NULL;
    int n = make_range(3, 8, &v);

    for (int i = 0; i < n; i++)
        printf("%d ", v[i]);
    printf("(n = %d)\n", n);
    free(v);
    return 0;
}
```

Если бы параметр был `int *out`, функция присвоила бы адрес своей копии, а `v` в `main` остался бы `NULL`. Ошибка «передал указатель, а он не изменился» — самая частая при первом знакомстве со списками.

## Связный список и голова списка

В односвязном списке каждый узел хранит указатель на следующий. Сам список — это указатель на первый узел, **голову**. Добавление в начало меняет голову, поэтому функция получает `struct node **`:

```c debug
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

void push_front(struct node **head, int value)
{
    struct node *n = malloc(sizeof *n);
    if (n == NULL)
        return;
    n->value = value;
    n->next = *head;
    *head = n;
}

void print(const struct node *p)
{
    for (; p != NULL; p = p->next)
        printf("%d -> ", p->value);
    printf("NULL\n");
}

void free_list(struct node **head)
{
    while (*head) {
        struct node *dead = *head;
        *head = dead->next;
        free(dead);
    }
}

int main(void)
{
    struct node *list = NULL;

    for (int i = 1; i <= 3; i++)
        push_front(&list, i * 10);
    print(list);
    free_list(&list);
    print(list);            /* list was set to NULL by free_list */
    return 0;
}
```

## Удаление без особого случая

Чтобы удалить узел из списка, нужно изменить указатель, который на него указывает. Обычно это поле `next` предыдущего узла, но для первого узла — сама голова. Учебники часто пишут два случая:

```c norun
void remove_value(struct node **head, int v)
{
    struct node *prev = NULL, *cur = *head;

    while (cur && cur->value != v) {
        prev = cur;
        cur = cur->next;
    }
    if (cur == NULL)
        return;
    if (prev == NULL)
        *head = cur->next;          /* special case: removing the head */
    else
        prev->next = cur->next;
    free(cur);
}
```

Линус Торвальдс в известном интервью назвал другой вариант «хорошим вкусом». Будем хранить не указатель на узел, а **указатель на ту ссылку**, которая на него указывает. Это либо `head`, либо поле `next` предыдущего узла, но тип у них один — `struct node *`. Особый случай исчезает:

```c debug
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

void push_front(struct node **head, int value)
{
    struct node *n = malloc(sizeof *n);
    n->value = value;
    n->next = *head;
    *head = n;
}

/* remove_value: pp walks over the links themselves */
void remove_value(struct node **pp, int v)
{
    while (*pp && (*pp)->value != v)
        pp = &(*pp)->next;
    if (*pp) {
        struct node *dead = *pp;
        *pp = dead->next;           /* works for the head and for any other link */
        free(dead);
    }
}

void print(const struct node *p)
{
    for (; p; p = p->next)
        printf("%d ", p->value);
    printf("\n");
}

int main(void)
{
    struct node *list = NULL;

    for (int i = 5; i >= 1; i--)
        push_front(&list, i);
    print(list);
    remove_value(&list, 1);     /* head */
    remove_value(&list, 3);     /* middle */
    remove_value(&list, 5);     /* tail */
    remove_value(&list, 9);     /* absent */
    print(list);
    while (list) {
        struct node *n = list->next;
        free(list);
        list = n;
    }
    return 0;
}
```

Пройдите `remove_value` в отладчике. `pp` сначала указывает на переменную `list` в `main`, а потом — на поля `next` узлов. Mailund называет этот приём «добавить уровень косвенности».

## argv

`char *argv[]` в параметрах `main` — это `char **argv`: указатель на первый элемент массива указателей на строки. `*argv` — первая строка, `**argv` — её первый символ, `argv[i][j]` — символ `j` строки `i`. Массив заканчивается элементом `argv[argc] == NULL`.

```c args="alpha beta gamma"
#include <stdio.h>

int main(int argc, char **argv)
{
    (void)argc;
    for (char **p = argv + 1; *p != NULL; p++)
        printf("%s starts with '%c'\n", *p, **p);
    return 0;
}
```

```quiz
? `int x = 5; int *p = &x; int **pp = &p;` Что означает `**pp`?
+ `x`
- `p`
- адрес `p`

? Функция должна изменить указатель `char *s` вызывающего. Каким должен быть параметр?
+ `char **ps`
- `char *ps`
- `char ps[]`

? Почему при удалении через `struct node **pp` не нужен особый случай для головы?
+ `pp` может указывать и на переменную-голову, и на поле `next`: у них один тип
- голова никогда не удаляется
- `free` сам обновляет голову

? Чему равен `argv[argc]`?
+ `NULL`
- пустой строке
- последнему аргументу
```

## Упражнения

````task
id: ptr-ex-3-1
title: Упражнение P3-1. Вставка в упорядоченный список
---
Напишите `void insert_sorted(struct node **pp, int value)`, которая вставляет число в возрастающий список, сохраняя порядок (равные — после уже имеющихся). Используйте приём с указателем на ссылку, без особого случая для головы.

Программа читает числа до конца ввода, вставляет каждое и печатает список, затем освобождает его.
---starter
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

void insert_sorted(struct node **pp, int value)
{

}

int main(void)
{
    struct node *list = NULL;
    int x;

    while (scanf("%d", &x) == 1)
        insert_sorted(&list, x);
    for (struct node *p = list; p; p = p->next)
        printf("%d ", p->value);
    printf("\n");
    while (list) {
        struct node *n = list->next;
        free(list);
        list = n;
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

void insert_sorted(struct node **pp, int value)
{
    struct node *n;

    while (*pp && (*pp)->value <= value)
        pp = &(*pp)->next;
    if ((n = malloc(sizeof *n)) == NULL)
        return;
    n->value = value;
    n->next = *pp;
    *pp = n;
}

int main(void)
{
    struct node *list = NULL;
    int x;

    while (scanf("%d", &x) == 1)
        insert_sorted(&list, x);
    for (struct node *p = list; p; p = p->next)
        printf("%d ", p->value);
    printf("\n");
    while (list) {
        struct node *n = list->next;
        free(list);
        list = n;
    }
    return 0;
}
---tests
stdin: 5 1 4 2 3
stdout:
1 2 3 4 5
===
stdin: 3 3 -1 10 3
stdout:
-1 3 3 3 10
===
stdin: 7
stdout:
7
---hint
Двигайте `pp` по ссылкам, пока следующий узел не больше вставляемого значения: `while (*pp && (*pp)->value <= value) pp = &(*pp)->next;`. Новый узел встаёт на место `*pp`.
````

````task
id: ptr-ex-3-2
title: Упражнение P3-2. Удалить все отрицательные
---
Напишите `int remove_negative(struct node **pp)`, которая удаляет из списка **все** узлы с отрицательными значениями, освобождает их память и возвращает число удалённых. Узлы могут идти подряд и стоять в начале списка.

Программа строит список из чисел ввода в том же порядке, удаляет отрицательные и печатает `removed 3: 4 0 7`.
---starter
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

int remove_negative(struct node **pp)
{

}

int main(void)
{
    struct node *list = NULL, **tail = &list;
    int x, k;

    while (scanf("%d", &x) == 1) {      /* append keeps the input order */
        struct node *n = malloc(sizeof *n);
        n->value = x;
        n->next = NULL;
        *tail = n;
        tail = &n->next;
    }
    k = remove_negative(&list);
    printf("removed %d:", k);
    for (struct node *p = list; p; p = p->next)
        printf(" %d", p->value);
    printf("\n");
    while (list) {
        struct node *n = list->next;
        free(list);
        list = n;
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

int remove_negative(struct node **pp)
{
    int count = 0;

    while (*pp) {
        if ((*pp)->value < 0) {
            struct node *dead = *pp;
            *pp = dead->next;       /* pp stays: the next node moved into this link */
            free(dead);
            count++;
        } else
            pp = &(*pp)->next;
    }
    return count;
}

int main(void)
{
    struct node *list = NULL, **tail = &list;
    int x, k;

    while (scanf("%d", &x) == 1) {      /* append keeps the input order */
        struct node *n = malloc(sizeof *n);
        n->value = x;
        n->next = NULL;
        *tail = n;
        tail = &n->next;
    }
    k = remove_negative(&list);
    printf("removed %d:", k);
    for (struct node *p = list; p; p = p->next)
        printf(" %d", p->value);
    printf("\n");
    while (list) {
        struct node *n = list->next;
        free(list);
        list = n;
    }
    return 0;
}
---tests
stdin: -1 -2 4 -3 0 7
stdout:
removed 3: 4 0 7
===
stdin: -5 -6
stdout:
removed 2:
===
stdin: 1 2
stdout:
removed 0: 1 2
---hint
После удаления узла **не** сдвигайте `pp`: в ссылку `*pp` встал следующий узел, и его тоже нужно проверить. Сдвигайтесь только мимо узла, который остаётся.
---hint
Заметьте, что `main` добавляет в конец списка тем же приёмом: `tail` — указатель на последнюю ссылку.
````
