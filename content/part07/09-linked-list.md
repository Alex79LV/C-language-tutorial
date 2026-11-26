---
id: linked-list
title: Связный список
summary: Узел с указателем на следующий, вставка в начало и в конец, обход, поиск, удаление, освобождение списка, сравнение с массивом, вставка по порядку.
sources: Прата, гл. 17 («Beyond the Array to the Linked List», «The Linked List Versus the Array»); Кочан, гл. 11 («Linked Lists»); King, гл. 17.5; Reek «Pointers on C», гл. 12; Data Structures Using C
---

## Узлы

Массив лежит в памяти сплошным куском. Вставить элемент в начало — значит сдвинуть все остальные. **Связный список** устроен иначе: каждый элемент — **узел** — лежит отдельно и знает адрес следующего.

```
 head
  |
  v
[10 | *]--->[20 | *]--->[30 | NULL]
```

```c debug
#include <stdio.h>

typedef struct node {
    int value;
    struct node *next;          /* the address of the next node */
} node_t;

int main(void)
{
    node_t c = { 30, NULL };    /* the last one */
    node_t b = { 20, &c };
    node_t a = { 10, &b };
    node_t *head = &a;

    for (const node_t *p = head; p != NULL; p = p->next) {
        printf("%d ", p->value);
    }
    printf("\n");
    return 0;
}
```

Цикл обхода стоит запомнить: начать с головы, идти по `next`, пока не встретится `NULL`. Пустой список — это просто `head == NULL`.

Чтобы узлов могло быть сколько угодно, их берут из кучи.

## Вставка в начало

```c debug
#include <stdio.h>
#include <stdlib.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

/* Returns the new head. If there is no memory, the list does not change. */
node_t *push_front(node_t *head, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return head;
    }
    n->value = value;
    n->next = head;             /* the old first node becomes the second */
    return n;
}

void print_list(const node_t *head)
{
    for (const node_t *p = head; p != NULL; p = p->next) {
        printf("%d%s", p->value, (p->next != NULL) ? " -> " : "\n");
    }
}

void free_list(node_t *head)
{
    while (head != NULL) {
        node_t *next = head->next;      /* save before free */

        free(head);
        head = next;
    }
}

int main(void)
{
    node_t *head = NULL;

    for (int i = 1; i <= 4; i++) {
        head = push_front(head, i * 10);
    }
    print_list(head);
    free_list(head);
    return 0;
}
```

Вставка в начало не зависит от длины списка: два присваивания. Элементы идут в обратном порядке — последний вставленный оказывается первым.

> [!WARNING]
> В `free_list` адрес следующего узла сохраняют **до** `free(head)`. Запись `head = head->next` после `free(head)` обращается к освобождённой памяти.

## Вставка в конец

Чтобы не проходить весь список, хранят ещё и адрес последнего узла. Голову и хвост объединим в структуру:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

typedef struct {
    node_t *head;
    node_t *tail;
    int count;
} list_t;

bool push_back(list_t *l, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return false;
    }
    n->value = value;
    n->next = NULL;
    if (l->head == NULL) {
        l->head = n;            /* the first node */
    } else {
        l->tail->next = n;
    }
    l->tail = n;
    l->count++;
    return true;
}

void list_free(list_t *l)
{
    while (l->head != NULL) {
        node_t *next = l->head->next;

        free(l->head);
        l->head = next;
    }
    l->tail = NULL;
    l->count = 0;
}

int main(void)
{
    list_t l = { NULL, NULL, 0 };

    for (int i = 1; i <= 5; i++) {
        push_back(&l, i * i);
    }
    for (const node_t *p = l.head; p != NULL; p = p->next) {
        printf("%d ", p->value);
    }
    printf("(%d)\n", l.count);
    list_free(&l);
    return 0;
}
```

Пустой список — особый случай: предыдущего узла нет, и меняется голова. Проверяйте его в каждой функции.

## Удаление

Чтобы убрать узел, нужно изменить `next` у **предыдущего**. Поэтому идут с двумя указателями:

```c debug
#include <stdio.h>
#include <stdlib.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

node_t *push_front(node_t *head, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return head;
    }
    n->value = value;
    n->next = head;
    return n;
}

/* Removes the first node with this value and returns the head. */
node_t *remove_value(node_t *head, int value)
{
    node_t *prev = NULL, *cur = head;

    while (cur != NULL && cur->value != value) {
        prev = cur;
        cur = cur->next;
    }
    if (cur == NULL) {
        return head;                    /* not found */
    }
    if (prev == NULL) {
        head = cur->next;               /* the first node goes away */
    } else {
        prev->next = cur->next;         /* step over */
    }
    free(cur);
    return head;
}

int main(void)
{
    node_t *head = NULL;

    for (int i = 4; i >= 1; i--) {
        head = push_front(head, i);
    }
    head = remove_value(head, 3);
    head = remove_value(head, 1);
    head = remove_value(head, 99);
    while (head != NULL) {
        printf("%d ", head->value);
        head = remove_value(head, head->value);
    }
    printf("\n");
    return 0;
}
```

Удаление без особого случая для головы, через указатель на указатель, разобрано в уроке [Указатели на указатели](#/l/ptr-3-1).

## Список или массив

| | Массив | Список |
|---|---|---|
| элемент с номером `i` | сразу | идти от головы |
| вставка в начало | сдвиг всех | сразу |
| вставка в середину, если узел найден | сдвиг хвоста | сразу |
| память | только данные | плюс указатель на каждый элемент |
| скорость обхода | высокая: соседи рядом | ниже: узлы разбросаны |
| двоичный поиск | можно | нельзя |

На практике массив нужен чаще. Список хорош, когда элементы часто вставляют и убирают, а до нужного места всё равно добираются по порядку.

> [!EMBEDDED]
> Списки есть в любой операционной системе реального времени: очереди задач, таймеры, свободные блоки пула. Узлы при этом берут не из кучи, а из статического массива.

```quiz
? Что такое пустой список?
+ `head == NULL`
- узел с нулевым значением
- список из одного узла

? Как перейти к следующему узлу?
+ `p = p->next`
- `p++`
- `p = p + 1`

? Почему перед `free(head)` сохраняют `head->next`?
+ после `free` читать узел нельзя
- `free` меняет указатель
- так быстрее

? Что быстрее в списке, чем в массиве?
+ вставка в начало
- доступ к сотому элементу
- двоичный поиск

? Сколько узлов нужно изменить, чтобы удалить узел из середины (не считая самого удаляемого)?
= 1
```

## Практика

````task
id: sorted-insert
title: Вставка по порядку
---
Напишите `node_t *insert_sorted(node_t *head, int value)`: вставляет число в список, упорядоченный по возрастанию, и возвращает голову. Программа читает числа до конца ввода, вставляет их по одному и печатает список через пробел, затем освобождает память. Для пустого ввода печатается `empty`.

Массивов и сортировок в программе нет.
---starter
#include <stdio.h>
#include <stdlib.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

node_t *insert_sorted(node_t *head, int value)
{
    return head;
}

int main(void)
{
    node_t *head = NULL;
    int x;

    while (scanf("%d", &x) == 1) {
        head = insert_sorted(head, x);
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

node_t *insert_sorted(node_t *head, int value)
{
    node_t *n = malloc(sizeof *n);
    node_t *prev = NULL, *cur = head;

    if (n == NULL) {
        return head;
    }
    while (cur != NULL && cur->value < value) {
        prev = cur;
        cur = cur->next;
    }
    n->value = value;
    n->next = cur;
    if (prev == NULL) {
        return n;
    }
    prev->next = n;
    return head;
}

int main(void)
{
    node_t *head = NULL;
    int x;

    while (scanf("%d", &x) == 1) {
        head = insert_sorted(head, x);
    }
    if (head == NULL) {
        printf("empty\n");
    }
    while (head != NULL) {
        node_t *next = head->next;

        printf("%d%c", head->value, (next != NULL) ? ' ' : '\n');
        free(head);
        head = next;
    }
    return 0;
}
---rules
forbid /\w\s*\[/ Массивов в программе нет.
require /\bfree\s*\(/ Узлы освобождаются.
---tests
stdin: 5 1 4 2 3
stdout:
1 2 3 4 5
===
stdin: 7 7 -1 7
stdout:
-1 7 7 7
===
stdin:
stdout:
empty
---hint
Найдите первый узел, значение которого не меньше нового. Новый узел встаёт перед ним: `n->next = cur`, а у предыдущего меняется `next`.
````

````task
id: reverse-list
title: Развернуть список
---
Напишите `node_t *reverse(node_t *head)`: разворачивает список, переставляя указатели (новых узлов не создаёт). Программа читает слова (до 19 букв), собирает их в список по порядку, разворачивает и печатает через пробел.

Значения узлов не копируются: меняются только указатели `next`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct node {
    char word[20];
    struct node *next;
} node_t;

node_t *reverse(node_t *head)
{
    return head;
}

int main(void)
{
    node_t *head = NULL, *tail = NULL;
    char word[20];

    while (scanf("%19s", word) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct node {
    char word[20];
    struct node *next;
} node_t;

node_t *reverse(node_t *head)
{
    node_t *done = NULL;

    while (head != NULL) {
        node_t *next = head->next;

        head->next = done;
        done = head;
        head = next;
    }
    return done;
}

int main(void)
{
    node_t *head = NULL, *tail = NULL;
    char word[20];

    while (scanf("%19s", word) == 1) {
        node_t *n = malloc(sizeof *n);

        if (n == NULL) {
            break;
        }
        strcpy(n->word, word);
        n->next = NULL;
        if (head == NULL) {
            head = n;
        } else {
            tail->next = n;
        }
        tail = n;
    }
    head = reverse(head);
    while (head != NULL) {
        node_t *next = head->next;

        printf("%s%c", head->word, (next != NULL) ? ' ' : '\n');
        free(head);
        head = next;
    }
    return 0;
}
---rules
require /\breverse\s*\(\s*node_t\s*\*\s*\w+\s*\)\s*\{(?![\s\S]*?\bmalloc\b[\s\S]*?\bint\s+main)/ В функции `reverse` нет `malloc`: узлы не создаются заново.
---tests
stdin: one two three
stdout:
three two one
===
stdin: alone
stdout:
alone
===
stdin: a b c d e f
stdout:
f e d c b a
---hint
Снимайте узлы с головы по одному и ставьте их в начало нового списка `done`. Следующий узел запомните заранее.
````
