---
id: alg-2-4
title: Деревья поиска
summary: Удаление из двоичного дерева поиска, обходы без рекурсии, вырождение дерева, высота и баланс, повороты, AVL-дерево, следующий ключ и диапазоны, что дают красно-чёрные и B-деревья.
sources: Mastering Algorithms with C, гл. 9 («Trees»); Data Structures Using C, 2nd ed., гл. 9–11; C Unleashed, гл. 12 («Binary Search Trees»); Intermediate C Programming, 2nd ed., гл. 21
---

## Что уже есть

Вставка, поиск и обход — в уроке [Стек, очередь, дерево](#/l/stack-queue-tree) и в K&R [6.5](#/l/kr-6-3). Здесь — удаление, высота и баланс.

## Удаление

Три случая:

1. **нет детей** — убрать;
2. **один ребёнок** — поставить его на место узла;
3. **два ребёнка** — взять **наименьший в правом поддереве** (следующий по порядку), скопировать его ключ в узел и удалить тот узел: у него не больше одного ребёнка.

Удобно работать с указателем на **ссылку** (`struct node **`): менять ссылку родителя можно, не зная, левая она или правая.

```c debug
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

static struct node **find(struct node **link, int key)
{
    while (*link != NULL && (*link)->key != key) {
        link = (key < (*link)->key) ? &(*link)->left : &(*link)->right;
    }
    return link;                            /* the link to the node or to the place for it */
}

static void insert(struct node **root, int key)
{
    struct node **link = find(root, key);

    if (*link == NULL) {
        struct node *n = calloc(1, sizeof *n);

        if (n != NULL) {
            n->key = key;
            *link = n;
        }
    }
}

static void erase(struct node **root, int key)
{
    struct node **link = find(root, key), *n = *link;

    if (n == NULL) {
        return;
    }
    if (n->left != NULL && n->right != NULL) {
        struct node **min = &n->right;

        while ((*min)->left != NULL) {
            min = &(*min)->left;
        }
        n->key = (*min)->key;
        link = min;                         /* delete that node instead */
        n = *min;
    }
    *link = (n->left != NULL) ? n->left : n->right;
    free(n);
}

static void print(const struct node *n)
{
    if (n != NULL) {
        printf("(");
        print(n->left);
        printf("%d", n->key);
        print(n->right);
        printf(")");
    }
}

int main(void)
{
    struct node *root = NULL;
    int keys[] = { 50, 30, 70, 20, 40, 60, 80 };

    for (int i = 0; i < 7; i++) {
        insert(&root, keys[i]);
    }
    print(root);
    printf("\n");
    erase(&root, 50);
    erase(&root, 20);
    print(root);
    printf("\n");
    while (root != NULL) {
        erase(&root, root->key);
    }
    return 0;
}
```

## Вырождение

Время операций — O(высота). В случайном дереве высота около `2 log n`, но если ключи приходят **по порядку**, дерево превращается в список: высота `n`. Данные по порядку — обычное дело (номера, время), поэтому нужен **баланс**.

## Поворот

Поворот меняет родителя и ребёнка ролями и **сохраняет порядок** ключей:

```text
      y                x
     / \    right     / \
    x   C   ----->   A   y
   / \                  / \
  A   B                B   C
```

Слева направо и там, и там: A, x, B, y, C. Меняются всего две ссылки, время O(1).

## AVL

В AVL-дереве высоты двух поддеревьев **каждого** узла различаются не больше чем на 1. Тогда высота не больше `1,44 log n`: миллион ключей — не глубже 28. После вставки или удаления на обратном пути проверяют узлы и при перекосе в 2 поворачивают:

| Перекос | Поворот |
|---|---|
| влево, у левого ребёнка — влево или ровно | вправо |
| влево, у левого ребёнка — вправо | левого ребёнка влево, потом вправо |
| вправо | зеркально |

```c
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key, height;
    struct node *left, *right;
};

static int height(const struct node *n)
{
    return (n != NULL) ? n->height : 0;
}

static void update(struct node *n)
{
    int l = height(n->left), r = height(n->right);

    n->height = 1 + (l > r ? l : r);
}

static struct node *rotate_right(struct node *y)
{
    struct node *x = y->left;

    y->left = x->right;
    x->right = y;
    update(y);                              /* y is lower now: it goes first */
    update(x);
    return x;
}

static struct node *rotate_left(struct node *x)
{
    struct node *y = x->right;

    x->right = y->left;
    y->left = x;
    update(x);
    update(y);
    return y;
}

static struct node *balance(struct node *n)
{
    update(n);
    int diff = height(n->left) - height(n->right);

    if (diff > 1) {
        if (height(n->left->left) < height(n->left->right)) {
            n->left = rotate_left(n->left);
        }
        return rotate_right(n);
    }
    if (diff < -1) {
        if (height(n->right->right) < height(n->right->left)) {
            n->right = rotate_right(n->right);
        }
        return rotate_left(n);
    }
    return n;
}

static struct node *insert(struct node *n, int key)
{
    if (n == NULL) {
        n = calloc(1, sizeof *n);
        if (n != NULL) {
            n->key = key;
            n->height = 1;
        }
        return n;
    }
    if (key < n->key) {
        n->left = insert(n->left, key);
    } else if (key > n->key) {
        n->right = insert(n->right, key);
    }
    return balance(n);
}

static void destroy(struct node *n)
{
    if (n != NULL) {
        destroy(n->left);
        destroy(n->right);
        free(n);
    }
}

int main(void)
{
    struct node *root = NULL;

    for (int key = 1; key <= 1000; key++) {
        root = insert(root, key);           /* in order: the worst case for a plain tree */
        if (key == 7 || key == 100 || key == 1000) {
            printf("%d keys: height %d, root %d\n", key, height(root), root->key);
        }
    }
    destroy(root);
    return 0;
}
```

Функции возвращают **новый корень** поддерева: после поворота он другой, и родитель должен его записать.

## Обход без рекурсии

Рекурсия неглубока только у сбалансированного дерева. Обход со своим стеком: спускаемся влево, складывая узлы; снимаем верхний — печатаем; идём в его правое поддерево. Так же делают **итератор**: «дай следующий ключ».

## Диапазон

Порядок — главное преимущество дерева перед хеш-таблицей: наименьший, следующий после `x`, все от `a` до `b`. Поддеревья, которые целиком вне диапазона, при обходе отсекаются.

## Другие деревья

- **Красно-чёрное** — баланс слабее, зато меньше поворотов; в нём хранят ключи `std::map` из C++ и ядро Linux.
- **B-дерево** — в узле сотни ключей и столько же детей: высота 3–4 на миллиард записей. Так устроены базы данных и файловые системы: одно чтение с диска — один узел.
- **Декартово дерево** и **список с пропусками** — баланс случайностью; проще писать.

> [!EMBEDDED]
> В прошивке вместо дерева чаще берут упорядоченный массив и двоичный поиск: поиск тот же O(log n), памяти на ссылки нет, а вставки редки. Дерево нужно, когда данные меняются постоянно.

```quiz
? Какой ключ занимает место удалённого узла с двумя детьми?
+ наименьший в правом поддереве
- корень левого поддерева
- любой лист

? Что станет с обычным деревом, если вставлять 1, 2, 3, …?
+ выродится в список
- останется сбалансированным
- вставка завершится ошибкой

? Сохраняет ли поворот порядок ключей?
+ да
- нет
- только правый

? На сколько могут различаться высоты поддеревьев в AVL?
= 1

? Что умеет дерево, чего не умеет хеш-таблица?
+ выдать ключи по порядку
- искать быстрее O(1)
- хранить строки
```

## Упражнения

````task
id: alg-ex-2-7
title: Упражнение G2-7. Итератор дерева
---
Напишите итератор по дереву поиска без рекурсии: `void iter_init(iter_t *it, const struct node *root)` и `int iter_next(iter_t *it, int *key)` — следующий ключ по возрастанию, 0, если ключи кончились. В структуре — стек узлов (глубина до 100). Команда `n` печатает следующий ключ или `end`.
---starter
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

typedef struct {
    const struct node *stack[100];
    int depth;
} iter_t;

void iter_init(iter_t *it, const struct node *root)
{
}

int iter_next(iter_t *it, int *key)
{
    return 0;
}

int main(void)
{
    static struct node nodes[100];
    struct node *root = NULL;
    iter_t it;
    int n = 0, x;
    char cmd;

    while (n < 100 && scanf("%d", &x) == 1) {
        struct node **link = &root;

        while (*link != NULL) {
            link = (x < (*link)->key) ? &(*link)->left : &(*link)->right;
        }
        nodes[n].key = x;
        *link = &nodes[n++];
    }
    iter_init(&it, root);
    while (scanf(" %c", &cmd) == 1 && cmd == 'n') {
        if (iter_next(&it, &x)) {
            printf("%d ", x);
        } else {
            printf("end ");
        }
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

typedef struct {
    const struct node *stack[100];
    int depth;
} iter_t;

static void push_left(iter_t *it, const struct node *n)
{
    while (n != NULL) {
        it->stack[it->depth++] = n;
        n = n->left;
    }
}

void iter_init(iter_t *it, const struct node *root)
{
    it->depth = 0;
    push_left(it, root);
}

int iter_next(iter_t *it, int *key)
{
    if (it->depth == 0) {
        return 0;
    }
    const struct node *n = it->stack[--it->depth];

    *key = n->key;
    push_left(it, n->right);
    return 1;
}

int main(void)
{
    static struct node nodes[100];
    struct node *root = NULL;
    iter_t it;
    int n = 0, x;
    char cmd;

    while (n < 100 && scanf("%d", &x) == 1) {
        struct node **link = &root;

        while (*link != NULL) {
            link = (x < (*link)->key) ? &(*link)->left : &(*link)->right;
        }
        nodes[n].key = x;
        *link = &nodes[n++];
    }
    iter_init(&it, root);
    while (scanf(" %c", &cmd) == 1 && cmd == 'n') {
        if (iter_next(&it, &x)) {
            printf("%d ", x);
        } else {
            printf("end ");
        }
    }
    printf("\n");
    return 0;
}
---tests
stdin: 50 30 70 20 40 60 n n n n n n n n
stdout:
20 30 40 50 60 70 end end 
===
stdin: 1 2 3 n n n n
stdout:
1 2 3 end 
===
stdin: n
stdout:
end 
---hint
В стеке — узлы, чьи левые поддеревья уже пройдены. Выдав узел, положите в стек левую цепочку его правого поддерева.
````

````task
id: alg-ex-2-8
title: Упражнение G2-8. Счёт в диапазоне
---
Дерево AVL дополните полем `size` — число узлов в поддереве — и напишите `int count_less(const struct node *n, int x)` — сколько ключей **меньше** `x`, за O(высота), без обхода всего дерева. Команды: `a x` — добавить ключ (повторы игнорируются), `r a b` — число ключей от `a` до `b` включительно, `h` — высота дерева (в узлах).

Вставку и балансировку напишите по образцу урока; `size` обновляйте вместе с высотой.
---starter
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key, height, size;
    struct node *left, *right;
};

int count_less(const struct node *n, int x)
{
    return 0;
}

int main(void)
{
    struct node *root = NULL;

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

struct node {
    int key, height, size;
    struct node *left, *right;
};

static int height(const struct node *n)
{
    return (n != NULL) ? n->height : 0;
}

static int size(const struct node *n)
{
    return (n != NULL) ? n->size : 0;
}

static void update(struct node *n)
{
    int l = height(n->left), r = height(n->right);

    n->height = 1 + (l > r ? l : r);
    n->size = 1 + size(n->left) + size(n->right);
}

static struct node *rotate_right(struct node *y)
{
    struct node *x = y->left;

    y->left = x->right;
    x->right = y;
    update(y);
    update(x);
    return x;
}

static struct node *rotate_left(struct node *x)
{
    struct node *y = x->right;

    x->right = y->left;
    y->left = x;
    update(x);
    update(y);
    return y;
}

static struct node *balance(struct node *n)
{
    update(n);
    int diff = height(n->left) - height(n->right);

    if (diff > 1) {
        if (height(n->left->left) < height(n->left->right)) {
            n->left = rotate_left(n->left);
        }
        return rotate_right(n);
    }
    if (diff < -1) {
        if (height(n->right->right) < height(n->right->left)) {
            n->right = rotate_right(n->right);
        }
        return rotate_left(n);
    }
    return n;
}

static struct node *insert(struct node *n, int key)
{
    if (n == NULL) {
        n = calloc(1, sizeof *n);
        if (n != NULL) {
            n->key = key;
            n->height = 1;
            n->size = 1;
        }
        return n;
    }
    if (key < n->key) {
        n->left = insert(n->left, key);
    } else if (key > n->key) {
        n->right = insert(n->right, key);
    }
    return balance(n);
}

int count_less(const struct node *n, int x)
{
    int count = 0;

    while (n != NULL) {
        if (n->key < x) {
            count += 1 + size(n->left);
            n = n->right;
        } else {
            n = n->left;
        }
    }
    return count;
}

static void destroy(struct node *n)
{
    if (n != NULL) {
        destroy(n->left);
        destroy(n->right);
        free(n);
    }
}

int main(void)
{
    struct node *root = NULL;
    char cmd;
    int a, b;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a' && scanf("%d", &a) == 1) {
            root = insert(root, a);
        } else if (cmd == 'r' && scanf("%d %d", &a, &b) == 2) {
            printf("%d\n", count_less(root, b + 1) - count_less(root, a));
        } else if (cmd == 'h') {
            printf("%d\n", height(root));
        }
    }
    destroy(root);
    return 0;
}
---rules
require /count_less\s*\(/ Нужна функция `count_less`.
---tests
stdin: a 1 a 2 a 3 a 4 a 5 a 6 a 7 h r 2 5 r 0 100 r 8 9
stdout:
3
4
7
0
===
stdin: a 30 a 10 a 20 h a 20 r 10 20 r 20 20 r 11 19
stdout:
2
2
1
0
===
stdin: h r 1 2
stdout:
0
0
---hint
Идите от корня: узел меньше `x` — он и всё его левое поддерево подходят, дальше направо; иначе налево.
````
