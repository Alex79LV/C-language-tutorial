---
id: stack-queue-tree
title: Стек, очередь, дерево
summary: Абстрактный тип данных — что умеет и как устроен, стек и очередь на списке, двоичное дерево поиска, рекурсивная вставка, обход и освобождение, когда что выбирать.
sources: Прата, гл. 17 («Abstract Data Types», «Getting Queued with an ADT», «Binary Search Trees»); King, гл. 17; K&R, разд. 6.5; Data Structures Using C
---

## Что умеет и как устроен

Тип данных можно описать двумя способами: **что с ним можно делать** и **как он хранится**. Первое — **интерфейс**, второе — **реализация**. Если программа пользуется только интерфейсом, реализацию можно заменить, и программа этого не заметит. Такой тип называют **абстрактным** (*ADT*).

## Стек

**Стек**: последним пришёл — первым ушёл. Операции: `push` (положить), `pop` (снять), `is_empty`.

```c debug
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

/* ---------- implementation */
typedef struct node {
    int value;
    struct node *next;
} node_t;

typedef struct {
    node_t *top;
} stack_t;

bool stack_push(stack_t *s, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return false;
    }
    n->value = value;
    n->next = s->top;
    s->top = n;
    return true;
}

bool stack_pop(stack_t *s, int *value)
{
    node_t *n = s->top;

    if (n == NULL) {
        return false;
    }
    *value = n->value;
    s->top = n->next;
    free(n);
    return true;
}

/* ---------- the program uses the interface only */
int main(void)
{
    stack_t s = { NULL };
    int v;

    for (int i = 1; i <= 4; i++) {
        stack_push(&s, i);
    }
    while (stack_pop(&s, &v)) {
        printf("%d ", v);
    }
    printf("\n");
    return 0;
}
```

Вершина стека — голова списка, поэтому обе операции мгновенны. Стек на массиве из практикума [Практикум: массивы в деле](#/l/arrays-practice) имел бы тот же интерфейс.

## Очередь

**Очередь**: первым пришёл — первым ушёл. Кладут в хвост, берут из головы.

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

typedef struct {
    node_t *head;               /* take from here */
    node_t *tail;               /* put here */
} queue_t;

bool queue_put(queue_t *q, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return false;
    }
    n->value = value;
    n->next = NULL;
    if (q->head == NULL) {
        q->head = n;
    } else {
        q->tail->next = n;
    }
    q->tail = n;
    return true;
}

bool queue_get(queue_t *q, int *value)
{
    node_t *n = q->head;

    if (n == NULL) {
        return false;
    }
    *value = n->value;
    q->head = n->next;
    if (q->head == NULL) {
        q->tail = NULL;         /* the queue is empty again */
    }
    free(n);
    return true;
}

int main(void)
{
    queue_t q = { NULL, NULL };
    int v;

    queue_put(&q, 10);
    queue_put(&q, 20);
    if (queue_get(&q, &v)) {
        printf("%d ", v);
    }
    queue_put(&q, 30);
    while (queue_get(&q, &v)) {
        printf("%d ", v);
    }
    printf("\n");
    return 0;
}
```

## Двоичное дерево поиска

В списке поиск идёт подряд. Чтобы искать быстрее, узлу дают **два** указателя: в левой ветви всё меньше его, в правой — больше.

```
            40
           /  \
         20    60
        /  \     \
      10   30    70
```

На каждом шаге поиска одна ветвь отбрасывается. Если дерево «раскидистое», в миллионе элементов хватит примерно двадцати шагов.

```c debug
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct tree {
    int key;
    struct tree *left;
    struct tree *right;
} tree_t;

/* Inserts the key if it is not there yet. Returns the root of this subtree. */
tree_t *insert(tree_t *t, int key)
{
    if (t == NULL) {
        tree_t *n = malloc(sizeof *n);

        if (n != NULL) {
            n->key = key;
            n->left = NULL;
            n->right = NULL;
        }
        return n;
    }
    if (key < t->key) {
        t->left = insert(t->left, key);
    } else if (key > t->key) {
        t->right = insert(t->right, key);
    }
    return t;
}

bool contains(const tree_t *t, int key)
{
    while (t != NULL && t->key != key) {
        t = (key < t->key) ? t->left : t->right;
    }
    return t != NULL;
}

void print_tree(const tree_t *t)
{
    if (t != NULL) {
        print_tree(t->left);            /* everything smaller */
        printf("%d ", t->key);
        print_tree(t->right);           /* everything bigger */
    }
}

void free_tree(tree_t *t)
{
    if (t != NULL) {
        free_tree(t->left);
        free_tree(t->right);
        free(t);                        /* after the children */
    }
}

int main(void)
{
    int keys[6] = { 40, 20, 60, 10, 30, 70 };
    tree_t *root = NULL;

    for (int i = 0; i < 6; i++) {
        root = insert(root, keys[i]);
    }
    print_tree(root);
    printf("\n%d %d\n", contains(root, 30), contains(root, 35));
    free_tree(root);
    return 0;
}
```

Дерево — рекурсивная структура: каждая ветвь сама дерево. Поэтому функции короче всего пишутся рекурсией:

- пустое дерево — база;
- обход «левая ветвь, узел, правая ветвь» выдаёт ключи **по возрастанию**;
- освобождают сначала ветви, потом узел.

Если вставлять уже упорядоченные числа, дерево вытянется в список, и поиск снова станет медленным. Задача K&R со счётчиком слов на дереве — в уроке [Самоссылающиеся структуры. Двоичное дерево](#/l/kr-6-3).

## Что выбрать

| Нужно | Подходит |
|---|---|
| доступ по номеру, редкие вставки | массив |
| последний пришёл — первый ушёл | стек |
| обработка по порядку прихода | очередь |
| частые вставки и удаления в известном месте | список |
| быстрый поиск и порядок | дерево или отсортированный массив |

```quiz
? В стек положили 1, 2, 3. Что снимет первый `pop`?
= 3

? В очередь положили 1, 2, 3. Что вернёт первый `get`?
= 1

? Где в двоичном дереве поиска лежат ключи меньше корня?
+ в левой ветви
- в правой ветви
- где угодно

? Почему `free_tree` освобождает узел последним?
+ после `free` нельзя прочитать адреса ветвей
- так требует `malloc`
- чтобы не нарушить порядок ключей

? Что станет с деревом, если вставлять 1, 2, 3, 4, 5?
+ вытянется в правую цепочку
- будет сбалансировано
- потеряет элементы
```

## Практика

````task
id: postfix-stack
title: Обратная польская запись
---
Выражение записано по-польски: сначала операнды, потом операция. `3 4 + 2 *` означает `(3 + 4) * 2`. В строке целые числа и знаки `+ - * /`, разделённые пробелами. Напечатайте результат каждой строки или `error` (не хватает операндов, лишние операнды, деление на ноль, непонятный элемент). Пустые строки пропускаются.

Стек сделайте на связном списке. Он должен опустеть и после ошибки.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

static bool push(node_t **top, int value)
{
    node_t *n = malloc(sizeof *n);

    if (n == NULL) {
        return false;
    }
    n->value = value;
    n->next = *top;
    *top = n;
    return true;
}

static bool pop(node_t **top, int *value)
{
    node_t *n = *top;

    if (n == NULL) {
        return false;
    }
    *value = n->value;
    *top = n->next;
    free(n);
    return true;
}

static bool step(node_t **top, const char *token)
{
    char *end;
    long number = strtol(token, &end, 10);

    if (end != token && *end == '\0') {
        return push(top, (int)number);
    }
    if (strlen(token) != 1 || strchr("+-*/", token[0]) == NULL) {
        return false;
    }

    int b, a;
    if (!pop(top, &b) || !pop(top, &a)) {
        return false;
    }
    switch (token[0]) {
    case '+': return push(top, a + b);
    case '-': return push(top, a - b);
    case '*': return push(top, a * b);
    default:
        return b != 0 && push(top, a / b);
    }
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        node_t *top = NULL;
        bool ok = true;
        int result = 0, rest;
        char *token = strtok(line, " \n");

        if (token == NULL) {
            continue;
        }
        for (; ok && token != NULL; token = strtok(NULL, " \n")) {
            ok = step(&top, token);
        }
        ok = ok && pop(&top, &result) && top == NULL;
        if (ok) {
            printf("%d\n", result);
        } else {
            printf("error\n");
        }
        while (pop(&top, &rest)) {
        }
    }
    return 0;
}
---rules
require /\bmalloc\s*\(/ Стек сделан на узлах из кучи.
require /\bfree\s*\(/ Узлы освобождаются.
---tests
stdin: 3 4 + 2 *\n10 2 8 * + 3 -
stdout:
14
23
===
stdin: 1 +\n1 2\n4 0 /\n5 x +\n\n-7 2 /\n42
stdout:
error
error
error
error
-3
42
---hint
Число — положить в стек. Операция — снять два, второй снятый — левый операнд. В конце в стеке должно остаться ровно одно число.
````

````task
id: tree-words
title: Словарь на дереве
---
Прочитайте слова до конца ввода (до 19 строчных букв) и подсчитайте каждое с помощью двоичного дерева. Напечатайте слова по алфавиту: `слово количество`. В конце — `depth N`: наибольшее число узлов на пути от корня (для пустого дерева 0). Вся память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct tree {
    char word[20];
    int count;
    struct tree *left;
    struct tree *right;
} tree_t;

int main(void)
{
    tree_t *root = NULL;
    char word[20];

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct tree {
    char word[20];
    int count;
    struct tree *left;
    struct tree *right;
} tree_t;

tree_t *insert(tree_t *t, const char *word)
{
    if (t == NULL) {
        tree_t *n = malloc(sizeof *n);

        if (n != NULL) {
            strcpy(n->word, word);
            n->count = 1;
            n->left = NULL;
            n->right = NULL;
        }
        return n;
    }

    int cmp = strcmp(word, t->word);
    if (cmp < 0) {
        t->left = insert(t->left, word);
    } else if (cmp > 0) {
        t->right = insert(t->right, word);
    } else {
        t->count++;
    }
    return t;
}

void print_tree(const tree_t *t)
{
    if (t != NULL) {
        print_tree(t->left);
        printf("%s %d\n", t->word, t->count);
        print_tree(t->right);
    }
}

int depth(const tree_t *t)
{
    if (t == NULL) {
        return 0;
    }

    int l = depth(t->left), r = depth(t->right);
    return 1 + (l > r ? l : r);
}

void free_tree(tree_t *t)
{
    if (t != NULL) {
        free_tree(t->left);
        free_tree(t->right);
        free(t);
    }
}

int main(void)
{
    tree_t *root = NULL;
    char word[20];

    while (scanf("%19s", word) == 1) {
        root = insert(root, word);
    }
    print_tree(root);
    printf("depth %d\n", depth(root));
    free_tree(root);
    return 0;
}
---rules
require /\bfree\s*\(/ Дерево освобождается.
---tests
stdin: dog cat fish dog ant cat dog
stdout:
ant 1
cat 2
dog 3
fish 1
depth 3
===
stdin: a b c d
stdout:
a 1
b 1
c 1
d 1
depth 4
===
stdin:
stdout:
depth 0
---hint
Глубина дерева — единица плюс большая из глубин ветвей, у пустого дерева — 0.
````
