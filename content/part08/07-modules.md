---
id: modules
title: Модули
summary: Интерфейс и реализация, приставка модуля в именах, модуль с одним скрытым состоянием, объект в структуре, непрозрачный тип, документирование заголовка, связность и зацепление.
sources: King, гл. 19 («Program Design»); Прата, гл. 17 («Abstract Data Types»); Кочан, гл. 15; Kamran Amini «Extreme C», гл. 6 (идея непрозрачного типа); Barr Group, правила 4.1–4.3, 5.1, 6.1
---

## Интерфейс и реализация

**Модуль** — пара файлов. Заголовок — **интерфейс**: что модуль умеет. Файл `.c` — **реализация**: как он это делает. Остальная программа смотрит только в заголовок.

Хороший модуль:

- делает **одно** дело (высокая связность);
- мало знает о других (слабое зацепление);
- прячет всё, что можно спрятать.

В Си нет пространств имён, поэтому имена модуля начинают с его **приставки**: `queue_put`, `queue_get`, `QUEUE_SIZE`. Сразу видно, где искать определение, и имена не столкнутся.

## Модуль с одним состоянием

Если «объект» в программе один — журнал, экран, генератор случайных чисел, — состояние прячут в `static`-переменных:

```c
//// main.c
#include <stdio.h>
#include "log.h"

int main(void)
{
    log_set_level(LOG_WARN);
    log_write(LOG_INFO, "started");
    log_write(LOG_WARN, "low battery");
    log_write(LOG_ERROR, "sensor lost");
    printf("%d messages, %d shown\n", log_total(), log_shown());
    return 0;
}
//// log.h
#ifndef LOG_H
#define LOG_H

typedef enum { LOG_INFO, LOG_WARN, LOG_ERROR } log_level_t;

/* Messages below this level are counted but not printed. */
void log_set_level(log_level_t level);
void log_write(log_level_t level, const char *text);
int log_total(void);
int log_shown(void);

#endif
//// log.c
#include "log.h"
#include <stdio.h>

static log_level_t min_level = LOG_INFO;
static int total = 0, shown = 0;

void log_set_level(log_level_t level)
{
    min_level = level;
}

void log_write(log_level_t level, const char *text)
{
    static const char *const names[] = { "info", "WARN", "ERROR" };

    total++;
    if (level >= min_level) {
        printf("%s: %s\n", names[level], text);
        shown++;
    }
}

int log_total(void)
{
    return total;
}

int log_shown(void)
{
    return shown;
}
```

## Несколько объектов

Если объектов может быть много, состояние складывают в структуру, а функции получают её адрес. Структура видна всем, поэтому её поля **могут** испортить снаружи:

```c norun
typedef struct {
    int data[16];
    int count;
} stack_t;                      /* everybody sees the members */

stack_t s;
s.count = 1000;                 /* nothing stops this */
```

## Непрозрачный тип

Можно объявить структуру, **не раскрывая** её полей. Такой тип называют непрозрачным (*opaque*):

```c debug
//// main.c
#include <stdio.h>
#include "stack.h"

int main(void)
{
    stack *a = stack_create(), *b = stack_create();
    int v;

    if (a == NULL || b == NULL) {
        return 1;
    }
    for (int i = 1; i <= 5; i++) {
        stack_push(a, i * i);
    }
    while (stack_pop(a, &v)) {
        stack_push(b, v);
    }
    while (stack_pop(b, &v)) {
        printf("%d ", v);
    }
    printf("\n");
    stack_destroy(a);
    stack_destroy(b);
    return 0;
}
//// stack.h
#ifndef STACK_H
#define STACK_H

#include <stdbool.h>

typedef struct stack stack;             /* the members are not known here */

stack *stack_create(void);              /* NULL: no memory */
void stack_destroy(stack *s);
bool stack_push(stack *s, int value);   /* false: no memory */
bool stack_pop(stack *s, int *value);   /* false: the stack is empty */

#endif
//// stack.c
#include "stack.h"
#include <stdlib.h>

struct stack {                          /* only this file knows */
    int *data;
    int count;
    int capacity;
};

stack *stack_create(void)
{
    return calloc(1, sizeof(stack));
}

void stack_destroy(stack *s)
{
    if (s != NULL) {
        free(s->data);
        free(s);
    }
}

bool stack_push(stack *s, int value)
{
    if (s->count == s->capacity) {
        int capacity = (s->capacity == 0) ? 4 : s->capacity * 2;
        int *data = realloc(s->data, capacity * sizeof *data);

        if (data == NULL) {
            return false;
        }
        s->data = data;
        s->capacity = capacity;
    }
    s->data[s->count] = value;
    s->count++;
    return true;
}

bool stack_pop(stack *s, int *value)
{
    if (s->count == 0) {
        return false;
    }
    s->count--;
    *value = s->data[s->count];
    return true;
}
```

`main.c` знает, что тип `stack` существует, и может хранить **указатель** на него. Но размер и поля неизвестны, поэтому создать переменную `stack s;` или написать `a->count` нельзя:

```c error="compile"
//// main.c
#include "box.h"

int main(void)
{
    box *b = box_create();

    b->value = 5;               /* the members are hidden */
    return 0;
}
//// box.h
#ifndef BOX_H
#define BOX_H
typedef struct box box;
box *box_create(void);
#endif
//// box.c
#include "box.h"
#include <stdlib.h>

struct box {
    int value;
};

box *box_create(void)
{
    return calloc(1, sizeof(box));
}
```

Вот что это даёт:

- правила модуля нельзя нарушить снаружи;
- реализацию можно заменить (массив на список), и остальные файлы не придётся менять.

Так устроен `FILE` из `<stdio.h>`: мы получаем `FILE *` и пользуемся функциями, не зная полей.

## Заголовок как договор

В комментариях заголовка пишут то, чего не видно из прототипа:

- что значит возвращаемое значение;
- допустимы ли `NULL` и отрицательные числа;
- **кто освобождает память**;
- порядок вызовов: сначала `init`, потом остальное.

Как функция работает внутри, там не пишут: это дело файла `.c`.

> [!EMBEDDED]
> Драйвер — типичный модуль: в `uart.h` — `uart_init`, `uart_send`, `uart_receive`, в `uart.c` — регистры и обработчик прерывания. Чтобы перенести программу на другую микросхему, меняют только `uart.c`. Этот слой называют HAL (*hardware abstraction layer*).

```quiz
? Что видит остальная программа?
+ заголовок модуля
- реализацию модуля
- только `main`

? Зачем приставка `queue_` в именах функций?
+ имена не столкнутся, и видно, откуда функция
- так требует компилятор
- чтобы имена были длиннее

? Что можно сделать с непрозрачным типом вне его модуля?
+ хранить указатель на него
- создать переменную этого типа
- обратиться к полям

? Где объявлены поля непрозрачной структуры?
+ в файле `.c` модуля
- в заголовке
- в `main.c`

? Что обязательно написать в заголовке рядом с функцией `…_create`?
+ кто и чем освобождает результат
- как устроен алгоритм внутри
- имя автора
```

## Практика

````task
id: queue-module
title: Модуль очереди
---
Напишите модуль очереди целых чисел с непрозрачным типом `queue`. Заголовок готов, нужна реализация `queue.c` на связном списке. `main.c` и `queue.h` не меняйте.
---starter
//// main.c
#include <stdio.h>
#include "queue.h"

int main(void)
{
    queue *q = queue_create();
    char cmd;
    int v;

    if (q == NULL) {
        return 1;
    }
    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+' && scanf("%d", &v) == 1) {
            queue_put(q, v);
        } else if (cmd == '-') {
            if (queue_get(q, &v)) {
                printf("%d\n", v);
            } else {
                printf("empty\n");
            }
        } else if (cmd == '?') {
            printf("size %d\n", queue_size(q));
        }
    }
    queue_destroy(q);
    return 0;
}
//// queue.h
#ifndef QUEUE_H
#define QUEUE_H

#include <stdbool.h>

typedef struct queue queue;

queue *queue_create(void);              /* NULL: no memory */
void queue_destroy(queue *q);           /* frees all the elements too */
bool queue_put(queue *q, int value);    /* false: no memory */
bool queue_get(queue *q, int *value);   /* false: the queue is empty */
int queue_size(const queue *q);

#endif
//// queue.c
#include "queue.h"
#include <stdlib.h>

---solution
//// main.c
#include <stdio.h>
#include "queue.h"

int main(void)
{
    queue *q = queue_create();
    char cmd;
    int v;

    if (q == NULL) {
        return 1;
    }
    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+' && scanf("%d", &v) == 1) {
            queue_put(q, v);
        } else if (cmd == '-') {
            if (queue_get(q, &v)) {
                printf("%d\n", v);
            } else {
                printf("empty\n");
            }
        } else if (cmd == '?') {
            printf("size %d\n", queue_size(q));
        }
    }
    queue_destroy(q);
    return 0;
}
//// queue.h
#ifndef QUEUE_H
#define QUEUE_H

#include <stdbool.h>

typedef struct queue queue;

queue *queue_create(void);              /* NULL: no memory */
void queue_destroy(queue *q);           /* frees all the elements too */
bool queue_put(queue *q, int value);    /* false: no memory */
bool queue_get(queue *q, int *value);   /* false: the queue is empty */
int queue_size(const queue *q);

#endif
//// queue.c
#include "queue.h"
#include <stdlib.h>

typedef struct node {
    int value;
    struct node *next;
} node_t;

struct queue {
    node_t *head;
    node_t *tail;
    int size;
};

queue *queue_create(void)
{
    return calloc(1, sizeof(queue));
}

void queue_destroy(queue *q)
{
    int v;

    while (queue_get(q, &v)) {
    }
    free(q);
}

bool queue_put(queue *q, int value)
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
    q->size++;
    return true;
}

bool queue_get(queue *q, int *value)
{
    node_t *n = q->head;

    if (n == NULL) {
        return false;
    }
    *value = n->value;
    q->head = n->next;
    q->size--;
    free(n);
    return true;
}

int queue_size(const queue *q)
{
    return q->size;
}
---rules
require /\bstruct\s+queue\s*\{/ Структура `queue` описана (в `queue.c`).
require /\bfree\s*\([\s\S]*\bfree\s*\(/ Освобождаются и узлы, и сама очередь.
---tests
stdin: + 1 + 2 + 3 ? - - ? - -
stdout:
size 3
1
2
size 1
3
empty
===
stdin: - + 5 - + 6 + 7 ?
stdout:
empty
5
size 2
---hint
`queue_destroy` может доставать элементы через `queue_get`, пока они есть, а потом освободить саму структуру.
````

````task
id: temperature-module
title: Модуль со скрытым состоянием
---
Напишите модуль `stats`: он получает числа и считает статистику, ничего не храня в массиве. Нужны `stats.h` и `stats.c` с функциями:

- `void stats_reset(void)`;
- `void stats_add(int x)`;
- `int stats_count(void)`, `int stats_min(void)`, `int stats_max(void)`;
- `int stats_average(void)` — целая часть; для пустой статистики все возвращают 0.

Состояние скрыто в `stats.c`. `main.c` не меняйте.
---starter
//// main.c
#include <stdio.h>
#include "stats.h"

int main(void)
{
    int x;
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a' && scanf("%d", &x) == 1) {
            stats_add(x);
        } else if (cmd == 'r') {
            stats_reset();
        } else if (cmd == 'p') {
            printf("%d: %d..%d, %d\n", stats_count(), stats_min(), stats_max(), stats_average());
        }
    }
    return 0;
}
//// stats.h

//// stats.c

---solution
//// main.c
#include <stdio.h>
#include "stats.h"

int main(void)
{
    int x;
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a' && scanf("%d", &x) == 1) {
            stats_add(x);
        } else if (cmd == 'r') {
            stats_reset();
        } else if (cmd == 'p') {
            printf("%d: %d..%d, %d\n", stats_count(), stats_min(), stats_max(), stats_average());
        }
    }
    return 0;
}
//// stats.h
#ifndef STATS_H
#define STATS_H

void stats_reset(void);
void stats_add(int x);
int stats_count(void);
int stats_min(void);            /* 0 if there are no values */
int stats_max(void);
int stats_average(void);

#endif
//// stats.c
#include "stats.h"

static int count = 0, sum = 0, min = 0, max = 0;

void stats_reset(void)
{
    count = 0;
    sum = 0;
    min = 0;
    max = 0;
}

void stats_add(int x)
{
    if (count == 0 || x < min) {
        min = x;
    }
    if (count == 0 || x > max) {
        max = x;
    }
    sum += x;
    count++;
}

int stats_count(void)
{
    return count;
}

int stats_min(void)
{
    return min;
}

int stats_max(void)
{
    return max;
}

int stats_average(void)
{
    return (count == 0) ? 0 : sum / count;
}
---rules
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У заголовка есть защита от повторного включения.
require /\bstatic\s+int\b/ Состояние объявлено `static`.
forbid /\bextern\b/ `extern`-переменных нет.
---tests
stdin: p a 5 a 9 a 4 p
stdout:
0: 0..0, 0
3: 4..9, 6
===
stdin: a -10 a -20 p r p a 7 p
stdout:
2: -20..-10, -15
0: 0..0, 0
1: 7..7, 7
---hint
Первое число — сразу и наименьшее, и наибольшее: условие `count == 0 || x < min`.
````
