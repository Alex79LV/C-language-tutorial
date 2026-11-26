---
id: des-2-4
title: Итераторы
summary: Как дать пройти по элементам, не показывая устройство контейнера, доступ по номеру, курсор с функциями начала и следующего элемента, обход с обратным вызовом и ранней остановкой, изменение контейнера во время обхода.
sources: Preschern C. «Fluent C» (2022), гл. 7 («Flexible Iterator Interfaces»: Index Access, Cursor Iterator, Callback Iterator); Heathfield R., Kirby L. «C Unleashed» (2000), гл. 11 (обход связных структур)
---

## Задача

Модуль хранит элементы — в массиве, списке или дереве. Вызывающему нужно пройти по ним: напечатать, посчитать, найти. Если отдать ему внутренности (`list->head->next`), устройство контейнера уже нельзя будет поменять. Нужен способ **обходить, не зная устройства**. Таких способов три.

## Доступ по номеру

Самый простой интерфейс (*index access*): число элементов и элемент по номеру.

```c norun
size_t contacts_count(const contacts_t *c);
const contact_t *contacts_get(const contacts_t *c, size_t index);   /* NULL if out of range */
```

Вызывающему привычно — обычный `for`. Но если внутри связный список, каждый `get(i)` идёт с начала, и обход стоит O(n²). А если между вызовами элемент удалили, номера сдвигаются, и цикл пропустит элемент или покажет один дважды.

## Курсор

Курсор (*cursor iterator*) — маленький объект, который помнит, **где** обход сейчас. Функции: начать, взять следующий. Устройство курсора знает только модуль:

```c
#include <stdio.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

typedef struct {
    node_t *head;
} list_t;

typedef struct {
    const node_t *at;                   /* the next node to give out */
} list_iter_t;

static list_iter_t list_begin(const list_t *l)
{
    list_iter_t it = { l->head };

    return it;
}

/* Gives the next value; false when there are no more. */
static bool list_next(list_iter_t *it, int *value)
{
    if (it->at == NULL) {
        return false;
    }
    *value = it->at->value;
    it->at = it->at->next;
    return true;
}

int main(void)
{
    node_t c = { 30, NULL }, b = { 20, &c }, a = { 10, &b };
    list_t l = { &a };
    list_iter_t it = list_begin(&l);
    int v;

    while (list_next(&it, &v)) {
        printf("%d ", v);
    }
    printf("\n");
    return 0;
}
```

Обход стоит O(n) для любого контейнера, а курсоров может быть несколько одновременно. Курсор можно сделать умнее: пропускать неподходящие элементы, идти в обратную сторону. Если для курсора нужна память в куче, появляется функция `iter_end` — и обязанность её вызвать.

## Обход с обратным вызовом

Можно наоборот: вызывающий даёт функцию, а модуль сам вызывает её для каждого элемента (*callback iterator*). Это удобно, когда обойти контейнер сложно — дерево, хеш-таблица: всю сложность держит модуль, а вызывающему не нужен курсор. По договору функция возвращает, продолжать ли, — так обход можно прервать:

```c
#include <stdio.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct node {
    int key;
    struct node *left, *right;
} node_t;

typedef bool (*visit_fn)(void *ctx, int key);      /* false: stop */

/* In-order walk; returns false if the walk was stopped. */
static bool tree_walk(const node_t *n, visit_fn visit, void *ctx)
{
    if (n == NULL) {
        return true;
    }
    return tree_walk(n->left, visit, ctx) && visit(ctx, n->key) && tree_walk(n->right, visit, ctx);
}

static bool print_key(void *ctx, int key)
{
    (void)ctx;
    printf("%d ", key);
    return true;
}

typedef struct {
    int limit, found;
} first_above_t;

static bool find_above(void *ctx, int key)
{
    first_above_t *f = ctx;

    if (key > f->limit) {
        f->found = key;
        return false;                   /* found: stop the walk */
    }
    return true;
}

int main(void)
{
    node_t n1 = { 1, NULL, NULL }, n4 = { 4, NULL, NULL }, n7 = { 7, NULL, NULL }, n9 = { 9, NULL, NULL };
    node_t n3 = { 3, &n1, &n4 }, n8 = { 8, &n7, &n9 }, root = { 5, &n3, &n8 };
    first_above_t f = { 5, -1 };

    tree_walk(&root, print_key, NULL);
    printf("\n");
    tree_walk(&root, find_above, &f);
    printf("first above %d: %d\n", f.limit, f.found);
    return 0;
}
```

Минусы: состояние обхода надо переносить через `ctx`, а логика вызывающего разрывается на две функции. И обход нельзя приостановить, чтобы продолжить потом.

## Изменение во время обхода

Самая частая ошибка с любым итератором — удалить элемент, на котором стоишь. Курсор указывает на освобождённый узел, следующий шаг читает мусор. Решения:

- курсор заранее запоминает **следующий** узел (так удаляют в цикле по списку);
- модуль даёт функцию «удалить текущий» через сам итератор;
- изменения откладывают: во время обхода собирают, что удалить, удаляют после;
- договор запрещает менять контейнер во время обхода — и это пишут в заголовке.

| | Номер | Курсор | Обратный вызов |
|---|---|---|---|
| простота для вызывающего | лучше всех | хорошо | хуже: отдельная функция и `ctx` |
| скорость на списке | O(n²) | O(n) | O(n) |
| сложные контейнеры | трудно | средне | легко |
| приостановить обход | да | да | нет |

```quiz
? Почему доступ по номеру плох для связного списка?
+ каждый get(i) идёт с начала, обход становится O(n²)
- номера нельзя хранить в int
- список не знает своего размера

? Как обход с обратным вызовом прерывают досрочно?
+ функция возвращает «стоп», модуль прекращает обход
- вызывают exit
- обнуляют контейнер

? Что делает курсор, чтобы текущий элемент можно было удалить?
+ заранее запоминает следующий элемент
- копирует весь список
- ничего, удалять можно всегда
```

## Упражнения

````task
id: des-ex-2-7
title: Упражнение D2-7. Курсор с фильтром
---
Журнал событий — связный список (новые в конце): время и уровень (0 — отладка, 1 — инфо, 2 — предупреждение, 3 — ошибка). Напишите курсор:

- `log_iter_t log_begin(const log_t *log, int min_level)` — обход событий с уровнем не ниже `min_level`;
- `bool log_next(log_iter_t *it, const event_t **e)` — следующее подходящее событие или `false`.

Ввод: события `время уровень`, затем `-1`, затем уровни фильтра. Для каждого уровня `main` печатает подходящие события.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct event {
    int time, level;
    struct event *next;
} event_t;

typedef struct {
    event_t *head, *tail;
} log_t;

typedef struct {
    const event_t *at;
    int min_level;
} log_iter_t;

log_iter_t log_begin(const log_t *log, int min_level)
{
    log_iter_t it = { NULL, 0 };

    return it;
}

bool log_next(log_iter_t *it, const event_t **e)
{
    return false;
}

int main(void)
{
    log_t log = { NULL, NULL };
    int t, level;

    while (scanf("%d", &t) == 1 && t >= 0 && scanf("%d", &level) == 1) {
        event_t *e = malloc(sizeof *e);

        if (e == NULL) {
            return 1;
        }
        e->time = t;
        e->level = level;
        e->next = NULL;
        if (log.tail != NULL) {
            log.tail->next = e;
        } else {
            log.head = e;
        }
        log.tail = e;
    }
    while (scanf("%d", &level) == 1) {
        log_iter_t it = log_begin(&log, level);
        const event_t *e;
        int n = 0;

        printf("level >= %d:", level);
        while (log_next(&it, &e)) {
            printf(" %d/%d", e->time, e->level);
            n++;
        }
        printf(" (%d)\n", n);
    }
    while (log.head != NULL) {
        event_t *next = log.head->next;

        free(log.head);
        log.head = next;
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct event {
    int time, level;
    struct event *next;
} event_t;

typedef struct {
    event_t *head, *tail;
} log_t;

typedef struct {
    const event_t *at;
    int min_level;
} log_iter_t;

/* Moves the cursor forward to the first suitable event (or to NULL). */
static void log_skip(log_iter_t *it)
{
    while (it->at != NULL && it->at->level < it->min_level) {
        it->at = it->at->next;
    }
}

log_iter_t log_begin(const log_t *log, int min_level)
{
    log_iter_t it = { log->head, min_level };

    log_skip(&it);
    return it;
}

bool log_next(log_iter_t *it, const event_t **e)
{
    if (it->at == NULL) {
        return false;
    }
    *e = it->at;
    it->at = it->at->next;
    log_skip(it);
    return true;
}

int main(void)
{
    log_t log = { NULL, NULL };
    int t, level;

    while (scanf("%d", &t) == 1 && t >= 0 && scanf("%d", &level) == 1) {
        event_t *e = malloc(sizeof *e);

        if (e == NULL) {
            return 1;
        }
        e->time = t;
        e->level = level;
        e->next = NULL;
        if (log.tail != NULL) {
            log.tail->next = e;
        } else {
            log.head = e;
        }
        log.tail = e;
    }
    while (scanf("%d", &level) == 1) {
        log_iter_t it = log_begin(&log, level);
        const event_t *e;
        int n = 0;

        printf("level >= %d:", level);
        while (log_next(&it, &e)) {
            printf(" %d/%d", e->time, e->level);
            n++;
        }
        printf(" (%d)\n", n);
    }
    while (log.head != NULL) {
        event_t *next = log.head->next;

        free(log.head);
        log.head = next;
    }
    return 0;
}
---tests
stdin: 10 1 20 0 30 3 40 2 50 0 60 3 -1 0 2 3 4
stdout:
level >= 0: 10/1 20/0 30/3 40/2 50/0 60/3 (6)
level >= 2: 30/3 40/2 60/3 (3)
level >= 3: 30/3 60/3 (2)
level >= 4: (0)
===
stdin: -1 1
stdout:
level >= 1: (0)
---hint
Удобно держать курсор всегда на следующем **подходящем** событии: вспомогательная функция пропускает неподходящие, её вызывают в `log_begin` и после каждого шага.
````

````task
id: des-ex-2-8
title: Упражнение D2-8. Обход с остановкой
---
Двоичное дерево поиска готово. Напишите обход по возрастанию с обратным вызовом и две функции для него:

- `bool tree_walk(const node_t *n, visit_fn visit, void *ctx)` — вызвать `visit` для каждого ключа по возрастанию; если она вернула `false`, остановиться; вернуть `false`, если обход прерван;
- `sum_until` — складывать ключи, пока сумма не станет **больше** предела (ключ, на котором это случилось, тоже входит в сумму), запомнить, сколько ключей сложено;
- `collect_range` — собрать в массив ключи из отрезка `[lo, hi]` и остановиться на первом ключе больше `hi`.

Ввод: ключи, `0`, затем предел суммы, затем `lo hi`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct node {
    int key;
    struct node *left, *right;
} node_t;

typedef bool (*visit_fn)(void *ctx, int key);

static node_t *tree_insert(node_t *n, int key)
{
    if (n == NULL) {
        n = calloc(1, sizeof *n);
        if (n != NULL) {
            n->key = key;
        }
    } else if (key < n->key) {
        n->left = tree_insert(n->left, key);
    } else if (key > n->key) {
        n->right = tree_insert(n->right, key);
    }
    return n;
}

static void tree_free(node_t *n)
{
    if (n != NULL) {
        tree_free(n->left);
        tree_free(n->right);
        free(n);
    }
}

typedef struct {
    long limit, sum;
    int used;
} sum_until_t;

typedef struct {
    int lo, hi;
    int keys[64], count;
    int visited;                        /* how many keys the walk showed us */
} range_t;

bool tree_walk(const node_t *n, visit_fn visit, void *ctx)
{
    return true;
}

static bool sum_until(void *ctx, int key)
{
    return false;
}

static bool collect_range(void *ctx, int key)
{
    return false;
}

int main(void)
{
    node_t *root = NULL;
    int key;
    sum_until_t s = { 0, 0, 0 };
    range_t r = { 0, 0, { 0 }, 0, 0 };

    while (scanf("%d", &key) == 1 && key != 0) {
        root = tree_insert(root, key);
    }
    if (scanf("%ld %d %d", &s.limit, &r.lo, &r.hi) != 3) {
        return 1;
    }
    bool whole = tree_walk(root, sum_until, &s);

    printf("sum %ld of %d keys%s\n", s.sum, s.used, whole ? ", limit not reached" : "");
    whole = tree_walk(root, collect_range, &r);
    printf("range:");
    for (int i = 0; i < r.count; i++) {
        printf(" %d", r.keys[i]);
    }
    printf(" (visited %d%s)\n", r.visited, whole ? ", all" : "");
    tree_free(root);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct node {
    int key;
    struct node *left, *right;
} node_t;

typedef bool (*visit_fn)(void *ctx, int key);

static node_t *tree_insert(node_t *n, int key)
{
    if (n == NULL) {
        n = calloc(1, sizeof *n);
        if (n != NULL) {
            n->key = key;
        }
    } else if (key < n->key) {
        n->left = tree_insert(n->left, key);
    } else if (key > n->key) {
        n->right = tree_insert(n->right, key);
    }
    return n;
}

static void tree_free(node_t *n)
{
    if (n != NULL) {
        tree_free(n->left);
        tree_free(n->right);
        free(n);
    }
}

typedef struct {
    long limit, sum;
    int used;
} sum_until_t;

typedef struct {
    int lo, hi;
    int keys[64], count;
    int visited;                        /* how many keys the walk showed us */
} range_t;

bool tree_walk(const node_t *n, visit_fn visit, void *ctx)
{
    if (n == NULL) {
        return true;
    }
    return tree_walk(n->left, visit, ctx) && visit(ctx, n->key) && tree_walk(n->right, visit, ctx);
}

static bool sum_until(void *ctx, int key)
{
    sum_until_t *s = ctx;

    s->sum += key;
    s->used++;
    return s->sum <= s->limit;          /* stop right after passing the limit */
}

static bool collect_range(void *ctx, int key)
{
    range_t *r = ctx;

    r->visited++;
    if (key > r->hi) {
        return false;                   /* sorted: nothing further can fit */
    }
    if (key >= r->lo && r->count < 64) {
        r->keys[r->count++] = key;
    }
    return true;
}

int main(void)
{
    node_t *root = NULL;
    int key;
    sum_until_t s = { 0, 0, 0 };
    range_t r = { 0, 0, { 0 }, 0, 0 };

    while (scanf("%d", &key) == 1 && key != 0) {
        root = tree_insert(root, key);
    }
    if (scanf("%ld %d %d", &s.limit, &r.lo, &r.hi) != 3) {
        return 1;
    }
    bool whole = tree_walk(root, sum_until, &s);

    printf("sum %ld of %d keys%s\n", s.sum, s.used, whole ? ", limit not reached" : "");
    whole = tree_walk(root, collect_range, &r);
    printf("range:");
    for (int i = 0; i < r.count; i++) {
        printf(" %d", r.keys[i]);
    }
    printf(" (visited %d%s)\n", r.visited, whole ? ", all" : "");
    tree_free(root);
    return 0;
}
---tests
stdin: 50 30 70 20 40 60 80 0 100 35 65
stdout:
sum 140 of 4 keys
range: 40 50 60 (visited 6)
===
stdin: 5 3 8 0 1000 1 100
stdout:
sum 16 of 3 keys, limit not reached
range: 3 5 8 (visited 3, all)
---hint
Обход по возрастанию: левое поддерево, ключ, правое. Связка `&&` останавливает вычисление, как только что-то вернуло `false`. Данные каждой функции — в своей структуре, которая приходит через `ctx`.
````
