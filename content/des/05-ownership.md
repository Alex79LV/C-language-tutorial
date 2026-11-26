---
id: des-1-5
title: Время жизни и владение
summary: Модуль без состояния, модуль с одним глобальным состоянием и его ограничения, экземпляр, которым владеет вызывающий, общий экземпляр и счётчик ссылок, кто когда создаёт и уничтожает, как переделать глобальное состояние в экземпляры.
sources: Preschern C. «Fluent C» (2022), гл. 5 («Data Lifetime and Ownership»: Stateless Software-Module, Software-Module with Global State, Caller-Owned Instance, Shared Instance); Amini K. «Extreme C» (2019), гл. 7 («Composition and Aggregation»)
---

## Чьё это состояние

Прошлые уроки отвечали на вопрос «где лежит память». Теперь — «кто ею владеет и сколько она живёт». От ответа зависит, можно ли вызвать модуль из двух мест, из двух потоков, можно ли его проверить тестом.

Четыре варианта, от простого к сложному:

| Вариант | Состояние | Сколько экземпляров | Кто создаёт и уничтожает |
|---|---|---|---|
| модуль без состояния | нет | — | никто |
| модуль с глобальным состоянием | `static` в модуле | один | модуль, при запуске |
| экземпляр вызывающего | в структуре | сколько угодно | вызывающий |
| общий экземпляр | в структуре | один на нескольких пользователей | модуль, по счётчику ссылок |

## Без состояния

Функция зависит только от аргументов: `strlen`, `crc16`, `parse_date` (*stateless software-module*). Её можно вызывать откуда угодно, в любом порядке, хоть из прерывания, и проверять одним вызовом. Если можно — делайте так.

## Глобальное состояние

Модулю нужна память между вызовами: генератор случайных чисел, журнал, драйвер единственного UART. Состояние прячут в `static` внутри `.c`-файла (*software-module with global state*, урок [Модули](#/l/modules)):

```c
#include <stdio.h>
#include <stdint.h>

/* random.c: one hidden state for the whole program */
static uint32_t state = 1u;

static void random_seed(uint32_t seed)
{
    state = (seed != 0u) ? seed : 1u;
}

static uint32_t random_next(void)
{
    state ^= state << 13;               /* xorshift32 */
    state ^= state >> 17;
    state ^= state << 5;
    return state;
}

int main(void)
{
    random_seed(2024u);
    for (int i = 0; i < 4; i++) {
        printf("%u ", (unsigned)(random_next() % 100u));
    }
    printf("\n");
    return 0;
}
```

Это просто, но у такого модуля ровно **одно** состояние на всю программу:

- двум частям программы нужны независимые последовательности — нельзя;
- вызов из потока и из прерывания одновременно — гонка;
- тест должен вернуть модуль в начальное состояние, а функции «сбросить всё» обычно нет.

## Экземпляр вызывающего

Решение — вынести состояние в структуру и передавать её в каждую функцию (*caller-owned instance*). Память структуры принадлежит вызывающему: на стеке, в статической памяти, в куче — как ему удобнее:

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint32_t state;
} random_t;

static void random_seed(random_t *r, uint32_t seed)
{
    r->state = (seed != 0u) ? seed : 1u;
}

static uint32_t random_next(random_t *r)
{
    r->state ^= r->state << 13;
    r->state ^= r->state >> 17;
    r->state ^= r->state << 5;
    return r->state;
}

int main(void)
{
    random_t dice, cards;               /* two independent generators on the stack */

    random_seed(&dice, 2024u);
    random_seed(&cards, 7u);
    for (int i = 0; i < 4; i++) {
        printf("%u/%u ", (unsigned)(random_next(&dice) % 6u + 1u), (unsigned)(random_next(&cards) % 52u));
    }
    printf("\n");
    return 0;
}
```

Если поля структуры не должны быть видны вызывающему, её делают непрозрачной и добавляют `create`/`destroy` (урок [Модули](#/l/modules), часть 2 этого трека). Но и открытая структура — уже большой шаг: состояние больше не глобальное.

## Общий экземпляр

Иногда ресурс **один**, а пользователей несколько: соединение с сервером, открытый файл журнала, шина I2C. Каждый пользователь не может закрыть его, когда закончил, — другие ещё работают. Выход — **счётчик ссылок** (*shared instance*): модуль отдаёт один и тот же экземпляр, считает, сколько пользователей его взяли, и уничтожает, когда последний вернул.

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int refs;
    int handle;
} log_file_t;

static log_file_t *shared;

static log_file_t *log_acquire(void)
{
    if (shared == NULL) {
        shared = malloc(sizeof *shared);
        if (shared == NULL) {
            return NULL;
        }
        shared->refs = 0;
        shared->handle = 42;
        printf("  open\n");
    }
    shared->refs++;
    return shared;
}

static void log_release(log_file_t *f)
{
    if (f != NULL && --f->refs == 0) {
        printf("  close\n");
        free(f);
        shared = NULL;
    }
}

int main(void)
{
    log_file_t *a = log_acquire();
    log_file_t *b = log_acquire();

    printf("same: %d, users: %d\n", a == b, a->refs);
    log_release(a);
    printf("a released\n");
    log_release(b);
    printf("b released\n");
    return 0;
}
```

Правила счётчика ссылок:

- каждый `acquire` парный своему `release` — как `malloc` и `free`;
- после `release` пользователь своим указателем больше не пользуется, даже если объект ещё жив;
- если брать и отдавать могут разные потоки, сам счётчик нужно защищать (урок [Общие данные](#/l/emb-2-4)).

## Что выбрать

Начинайте с модуля **без состояния**. Нужна память между вызовами — **экземпляр вызывающего**: его легче всего проверять и использовать дважды. Глобальное состояние оставляют для того, что правда единственно (аппаратный блок, журнал всей программы). Общий экземпляр — когда ресурс единственный, а время его жизни определяют пользователи.

```quiz
? Чем плох модуль с глобальным состоянием?
+ у него одно состояние на всю программу
- его нельзя скомпилировать отдельно
- он медленнее

? Где лежит память экземпляра, которым владеет вызывающий?
+ где решит вызывающий: стек, статическая память или куча
- всегда в куче
- в модуле

? Когда уничтожается общий экземпляр со счётчиком ссылок?
+ когда последний пользователь его вернул
- когда первый пользователь его вернул
- в конце программы

? Какой вариант проще всего проверить тестом?
+ модуль без состояния
- модуль с глобальным состоянием
- общий экземпляр
```

## Упражнения

````task
id: des-ex-1-9
title: Упражнение D1-9. Экземпляр вместо глобального
---
Есть модуль скользящего среднего с глобальным состоянием: среднее последних **4** значений. Двум датчикам он не годится. Переделайте его в экземпляр вызывающего:

- `void avg_init(avg_t *a)` — пусто;
- `int avg_add(avg_t *a, int value)` — добавить значение и вернуть среднее имеющихся (до 4), деление целочисленное.

Ввод: пары `датчик значение`, датчиков два (0 и 1). Вывод печатает `main`.
---starter
#include <stdio.h>

/* The old module: one state for the whole program. Turn it into avg_t. */
typedef struct {
    int dummy;
} avg_t;

void avg_init(avg_t *a)
{
}

int avg_add(avg_t *a, int value)
{
    return value;
}

int main(void)
{
    avg_t sensors[2];
    int sensor, value;

    avg_init(&sensors[0]);
    avg_init(&sensors[1]);
    while (scanf("%d %d", &sensor, &value) == 2 && (sensor == 0 || sensor == 1)) {
        printf("sensor %d: %d\n", sensor, avg_add(&sensors[sensor], value));
    }
    return 0;
}
---solution
#include <stdio.h>

#define WINDOW 4

typedef struct {
    int values[WINDOW];
    int next;                           /* where the next value goes */
    int count;                          /* how many values there are, up to WINDOW */
    long sum;
} avg_t;

void avg_init(avg_t *a)
{
    a->next = 0;
    a->count = 0;
    a->sum = 0;
}

int avg_add(avg_t *a, int value)
{
    if (a->count == WINDOW) {
        a->sum -= a->values[a->next];   /* the oldest value leaves the window */
    } else {
        a->count++;
    }
    a->values[a->next] = value;
    a->sum += value;
    a->next = (a->next + 1) % WINDOW;
    return (int)(a->sum / a->count);
}

int main(void)
{
    avg_t sensors[2];
    int sensor, value;

    avg_init(&sensors[0]);
    avg_init(&sensors[1]);
    while (scanf("%d %d", &sensor, &value) == 2 && (sensor == 0 || sensor == 1)) {
        printf("sensor %d: %d\n", sensor, avg_add(&sensors[sensor], value));
    }
    return 0;
}
---rules
forbid /(^|\n)static\s+(int|long)\b/ Состояние — в структуре, не в глобальных переменных.
---tests
stdin: 0 10 1 100 0 20 0 30 1 200 0 40 0 50 1 -300
stdout:
sensor 0: 10
sensor 1: 100
sensor 0: 15
sensor 0: 20
sensor 1: 150
sensor 0: 25
sensor 0: 35
sensor 1: 0
---hint
В структуре — кольцевой буфер на 4 значения, место для следующего, число значений и сумма. Когда буфер полон, из суммы вычитается самое старое значение.
````

````task
id: des-ex-1-10
title: Упражнение D1-10. Общие соединения
---
Модуль раздаёт соединения с серверами. Напишите:

- `conn_t *conn_acquire(const char *host)` — если соединение с этим сервером уже есть, увеличить счётчик и вернуть его; иначе создать (`malloc`), напечатать `  open ИМЯ`, счётчик 1. Соединений одновременно не больше 4; если места нет — `NULL`.
- `void conn_release(conn_t *c)` — уменьшить счётчик; на нуле напечатать `  close ИМЯ`, освободить и убрать из списка. `NULL` допустим.

Ввод: `get ячейка сервер` и `put ячейка` (ячеек 10). Вывод печатает `main`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char host[32];
    int refs;
} conn_t;

conn_t *conn_acquire(const char *host)
{
    return NULL;
}

void conn_release(conn_t *c)
{
}

int main(void)
{
    conn_t *slot[10] = { NULL };
    char cmd[8], host[32];
    int i;

    while (scanf("%7s %d", cmd, &i) == 2 && i >= 0 && i < 10) {
        if (strcmp(cmd, "get") == 0 && scanf("%31s", host) == 1) {
            conn_release(slot[i]);
            slot[i] = conn_acquire(host);
            printf("slot %d: %s (%d users)\n", i, slot[i] ? slot[i]->host : "none", slot[i] ? slot[i]->refs : 0);
        } else if (strcmp(cmd, "put") == 0) {
            conn_release(slot[i]);
            slot[i] = NULL;
            printf("slot %d: empty\n", i);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char host[32];
    int refs;
} conn_t;

#define MAX_CONNECTIONS 4

static conn_t *open_list[MAX_CONNECTIONS];

conn_t *conn_acquire(const char *host)
{
    int free_place = -1;

    for (int i = 0; i < MAX_CONNECTIONS; i++) {
        if (open_list[i] != NULL && strcmp(open_list[i]->host, host) == 0) {
            open_list[i]->refs++;
            return open_list[i];
        }
        if (open_list[i] == NULL && free_place < 0) {
            free_place = i;
        }
    }
    if (free_place < 0) {
        return NULL;
    }
    conn_t *c = malloc(sizeof *c);

    if (c != NULL) {
        strncpy(c->host, host, sizeof c->host - 1);
        c->host[sizeof c->host - 1] = '\0';
        c->refs = 1;
        open_list[free_place] = c;
        printf("  open %s\n", c->host);
    }
    return c;
}

void conn_release(conn_t *c)
{
    if (c != NULL && --c->refs == 0) {
        for (int i = 0; i < MAX_CONNECTIONS; i++) {
            if (open_list[i] == c) {
                open_list[i] = NULL;
            }
        }
        printf("  close %s\n", c->host);
        free(c);
    }
}

int main(void)
{
    conn_t *slot[10] = { NULL };
    char cmd[8], host[32];
    int i;

    while (scanf("%7s %d", cmd, &i) == 2 && i >= 0 && i < 10) {
        if (strcmp(cmd, "get") == 0 && scanf("%31s", host) == 1) {
            conn_release(slot[i]);
            slot[i] = conn_acquire(host);
            printf("slot %d: %s (%d users)\n", i, slot[i] ? slot[i]->host : "none", slot[i] ? slot[i]->refs : 0);
        } else if (strcmp(cmd, "put") == 0) {
            conn_release(slot[i]);
            slot[i] = NULL;
            printf("slot %d: empty\n", i);
        }
    }
    return 0;
}
---tests
stdin: get 0 alpha get 1 beta get 2 alpha put 0 put 2 put 1
stdout:
  open alpha
slot 0: alpha (1 users)
  open beta
slot 1: beta (1 users)
slot 2: alpha (2 users)
slot 0: empty
  close alpha
slot 2: empty
  close beta
slot 1: empty
===
stdin: get 0 a get 1 b get 2 c get 3 d get 4 e put 3 get 4 e get 5 e
stdout:
  open a
slot 0: a (1 users)
  open b
slot 1: b (1 users)
  open c
slot 2: c (1 users)
  open d
slot 3: d (1 users)
slot 4: none (0 users)
  close d
slot 3: empty
  open e
slot 4: e (1 users)
slot 5: e (2 users)
---hint
Держите массив из 4 указателей на открытые соединения. При выдаче сначала ищите сервер среди открытых, заодно запомните первое пустое место. При возврате на нуле уберите соединение из массива и только потом освободите.
````
