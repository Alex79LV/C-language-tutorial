---
id: des-4-4
title: Память и указатели — время жизни
summary: Правила MEM30-C, MEM31-C, MEM34-C, MEM35-C, EXP33-C, EXP34-C и DCL30-C. Чтение после free и двойное освобождение, указатель на локальную переменную, освобождение не той памяти, размер для malloc, realloc без потери данных, проверка NULL, утечки на путях ошибок, неинициализированные данные.
sources: SEI CERT C Coding Standard, Rule 08. Memory Management (MEM30-C, MEM31-C, MEM34-C, MEM35-C), Rule 03. Expressions (EXP33-C, EXP34-C), Rule 02. Declarations and Initialization (DCL30-C); Seacord «Effective C», 2nd ed. (2025), гл. 6 «Dynamically Allocated Memory» (Memory Management, Memory States, Debugging Allocated Storage Problems)
---

У каждого объекта в Си есть **время жизни**: локальная переменная живёт до выхода из блока, память из `malloc` — до `free`. Указатель же можно скопировать куда угодно и хранить сколько угодно. Указатель, который пережил свой объект, называют **висячим**, и почти все ошибки этого урока — его разновидности. Об этом же с точки зрения устройства программы — урок [Время жизни и владение](#/l/des-1-5).

## MEM30-C. Не обращаться к освобождённой памяти

После `free(p)` значение `p` не меняется — указатель по-прежнему «показывает» на тот же адрес. Но память уже принадлежит распределителю, и следующий `malloc` может отдать её другому объекту:

```c error="runtime"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char *session = malloc(16);
    if (session == NULL)
        return 1;
    strcpy(session, "user");
    free(session);

    char *other = malloc(16);            /* может получить тот же блок */
    if (other == NULL)
        return 1;
    strcpy(other, "admin");
    printf("session: %s\n", session);    /* чтение после free */
    free(other);
    return 0;
}
```

Машина останавливает программу: `heap-use-after-free`. Программа gcc, скорее всего, напечатает `admin` — сессия пользователя «стала» сессией администратора. Двойной `free` того же указателя портит списки распределителя, и следующий `malloc` может вернуть уже занятый блок.

Защита — **обнулять указатель сразу после `free`**: `free(p); p = NULL;`. Повторный `free(NULL)` по стандарту ничего не делает, а разыменование `NULL` машина и отладчик ловят сразу, а не через сто строк.

## DCL30-C. Не возвращать адрес локальной переменной

```c error="runtime"
#include <stdio.h>

static const char *format_id(int id)
{
    char buf[16];
    snprintf(buf, sizeof buf, "ID-%04d", id);
    return buf;                          /* buf исчезнет при выходе */
}

int main(void)
{
    printf("%s\n", format_id(42));
    return 0;
}
```

gcc предупреждает (`function returns address of local variable`), машина останавливает при чтении: `stack-use-after-scope`. Варианты исправления — из урока [Как вернуть данные](#/l/des-1-4): буфер передаёт вызывающий (`format_id(42, buf, sizeof buf)`), или результат в динамической памяти, которую освобождает вызывающий.

## MEM34-C. Освобождать только то, что выделено

`free` можно вызвать только для указателя, который вернули `malloc`, `calloc` или `realloc`, и только для **начала** блока. `free(&local)`, `free("literal")`, `free(p + 1)` — неопределённое поведение. Типичная ошибка: функция возвращает то статическую строку, то выделенную, и вызывающий не знает, освобождать ли.

## MEM35-C. Выделять достаточно памяти

```c norun
struct item *a = malloc(n * sizeof(struct item *));   /* ОШИБКА: размер указателя, а не структуры */
struct item *b = malloc(n * sizeof *b);               /* верно: размер того, на что указывает b */
```

Запись `sizeof *b` не надо менять при смене типа `b` — и она не может ошибиться типом. А умножение `n * sizeof *b` проверяется на заворот (INT30-C, [прошлый урок](#/l/des-4-2)): `if (n > SIZE_MAX / sizeof *b) reject;`, или `calloc(n, sizeof *b)`, который проверяет сам.

## realloc без потери данных

`realloc` при неудаче возвращает `NULL`, а **старый блок остаётся** выделенным и с данными. Запись `p = realloc(p, new_size)` при неудаче теряет единственный указатель на старый блок — утечка и потеря данных разом:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

struct vec {
    int *data;
    size_t len, cap;
};

/* Добавляет x; при нехватке памяти возвращает -1, и прежнее содержимое цело. */
static int vec_push(struct vec *v, int x)
{
    if (v->len == v->cap) {
        size_t cap = v->cap ? v->cap * 2 : 4;
        if (cap > SIZE_MAX / sizeof *v->data)          /* INT30-C для размера */
            return -1;
        int *tmp = realloc(v->data, cap * sizeof *v->data);
        if (tmp == NULL)
            return -1;                                 /* v->data не тронут */
        v->data = tmp;
        v->cap = cap;
    }
    v->data[v->len++] = x;
    return 0;
}

int main(void)
{
    struct vec v = { NULL, 0, 0 };
    for (int i = 1; i <= 10; i++)
        if (vec_push(&v, i * i) != 0) {
            printf("out of memory\n");
            break;
        }
    long sum = 0;
    for (size_t i = 0; i < v.len; i++)
        sum += v.data[i];
    printf("len %u cap %u sum %ld\n", (unsigned)v.len, (unsigned)v.cap, sum);
    free(v.data);
    return 0;
}
```

## EXP34-C и MEM31-C. Проверить NULL, освободить на всех путях

`malloc`, `calloc`, `realloc`, `fopen` могут вернуть `NULL`, и результат проверяется **каждый раз** (это ещё и ERR33-C — проверка ошибок библиотеки). На встраиваемой системе с кучей в пару килобайт нехватка памяти — обычное дело, а не теоретическая возможность.

Если функция выделяет несколько ресурсов, ошибка на третьем шаге должна освободить первые два — иначе каждая неудачная попытка оставляет утечку, и через час работы память кончается. Приём — одна точка выхода с метками очистки, из урока [Ошибки внутри функции](#/l/des-1-1).

## EXP33-C. Не читать неинициализированное

Локальная переменная без инициализатора и память из `malloc` содержат то, что лежало там раньше. Чтение — неопределённое поведение, а на практике — утечка чужих данных: структура с неинициализированным полем, отправленная по сети, передаёт кусок стека (это ещё и DCL39-C). `calloc` и инициализатор `= {0}` закрывают обе проблемы.

> [!EMBEDDED]
> MISRA C запрещает динамическую память после инициализации (правило 21.3) — и большая часть этого урока для прошивки снимается сама. Остаются висячие указатели на локальные переменные (обработчик прерывания, сохранивший указатель на буфер функции, которая уже вышла), утечки в пулах блоков фиксированного размера и неинициализированные структуры, уходящие в кадр обмена.

```quiz
? Что делает `free(NULL)`?
+ ничего — это разрешено стандартом
- аварийно завершает программу
- неопределённое поведение

? Почему `p = realloc(p, n)` — ошибка?
+ при неудаче realloc вернёт NULL, а единственный указатель на старый блок будет потерян
- realloc нельзя вызывать с тем же указателем
- realloc всегда возвращает новый адрес

? Чему равно выражение `sizeof *p` при `struct item *p`?
+ размеру `struct item`
- размеру указателя
- нулю, если p == NULL — нужно проверять

? Что можно передать в `free`?
+ указатель, который вернули malloc, calloc или realloc, или NULL
- указатель на любой элемент выделенного массива
- адрес локального массива

? Что напечатает программа gcc, которая читает после `free`?
+ что угодно: поведение не определено
- всегда 0
- всегда ошибку
```

## Упражнения

````task
id: des-ex-4-7
title: Упражнение D4-7. Растущий массив при нехватке памяти
---
В программе есть свой распределитель `xrealloc`: он работает как `realloc`, но отказывает (возвращает `NULL`, не трогая старый блок), если запрошено больше `limit` байтов. Так на компьютере моделируется маленькая куча микроконтроллера.

Первое число ввода — `limit`, дальше — числа, которые добавляются в массив функцией `vec_push`. Когда память кончилась, программа печатает `out of memory at <число>` и перестаёт добавлять. В конце — `kept <сколько> sum <сумма>`.

Заготовка пишет `v->data = xrealloc(v->data, ...)` и при отказе теряет всё. Исправьте `vec_push`: при отказе массив остаётся прежним. Размер умножайте с проверкой на заворот.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static size_t limit;

/* Модель маленькой кучи: отказ, если блок больше limit байтов. */
static void *xrealloc(void *p, size_t size)
{
    if (size > limit)
        return NULL;
    return realloc(p, size);
}

struct vec {
    int *data;
    size_t len, cap;
};

static int vec_push(struct vec *v, int x)
{
    if (v->len == v->cap) {
        size_t cap = v->cap ? v->cap * 2 : 2;
        v->data = xrealloc(v->data, cap * sizeof *v->data);
        if (v->data == NULL)
            return -1;
        v->cap = cap;
    }
    v->data[v->len++] = x;
    return 0;
}

int main(void)
{
    struct vec v = { NULL, 0, 0 };
    int x;

    unsigned long lim;
    if (scanf("%lu", &lim) != 1)
        return 1;
    limit = lim;
    while (scanf("%d", &x) == 1)
        if (vec_push(&v, x) != 0) {
            printf("out of memory at %d\n", x);
            break;
        }
    long sum = 0;
    if (v.data == NULL && v.len > 0) {
        printf("data lost\n");
        return 0;
    }
    for (size_t i = 0; i < v.len; i++)
        sum += v.data[i];
    printf("kept %u sum %ld\n", (unsigned)v.len, sum);
    free(v.data);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static size_t limit;

/* Модель маленькой кучи: отказ, если блок больше limit байтов. */
static void *xrealloc(void *p, size_t size)
{
    if (size > limit)
        return NULL;
    return realloc(p, size);
}

struct vec {
    int *data;
    size_t len, cap;
};

/* Добавляет x. При отказе распределителя -1, и v не меняется. */
static int vec_push(struct vec *v, int x)
{
    if (v->len == v->cap) {
        size_t cap = v->cap ? v->cap * 2 : 2;
        if (cap > SIZE_MAX / sizeof *v->data)
            return -1;
        int *tmp = xrealloc(v->data, cap * sizeof *v->data);
        if (tmp == NULL)
            return -1;
        v->data = tmp;
        v->cap = cap;
    }
    v->data[v->len++] = x;
    return 0;
}

int main(void)
{
    struct vec v = { NULL, 0, 0 };
    int x;

    unsigned long lim;
    if (scanf("%lu", &lim) != 1)
        return 1;
    limit = lim;
    while (scanf("%d", &x) == 1)
        if (vec_push(&v, x) != 0) {
            printf("out of memory at %d\n", x);
            break;
        }
    long sum = 0;
    if (v.data == NULL && v.len > 0) {
        printf("data lost\n");
        return 0;
    }
    for (size_t i = 0; i < v.len; i++)
        sum += v.data[i];
    printf("kept %u sum %ld\n", (unsigned)v.len, sum);
    free(v.data);
    return 0;
}
---tests
stdin: 1000 1 2 3 4 5
stdout:
kept 5 sum 15
===
stdin: 16 1 2 3 4 5 6
stdout:
out of memory at 5
kept 4 sum 10
===
stdin: 40 10 20 30 40 50 60 70 80 90 100 110
stdout:
out of memory at 90
kept 8 sum 360
===
stdin: 4 7 8
stdout:
out of memory at 7
kept 0 sum 0
---hint
Результат `xrealloc` — во временный указатель; в `v->data` и `v->cap` он попадает только после проверки на `NULL`. До умножения: `cap > SIZE_MAX / sizeof *v->data` — отказ.
````

````task
id: des-ex-4-8
title: Упражнение D4-8. Утечки на путях ошибок
---
Функция `open_channel` готовит канал обмена: выделяет буфер приёма, буфер передачи и таблицу из 16 записей. Любое выделение может не удаться — в программе для проверки это моделирует `xmalloc`: он отказывает на `fail_at`-м вызове (выделений четыре: структура, два буфера, таблица; 0 или число больше 4 — отказа нет) и считает живые блоки.

Заготовка при ошибке просто возвращает `NULL`, оставляя уже выделенное. Исправьте `open_channel`: при отказе на любом шаге всё выделенное до этого освобождается; при успехе канал закрывает `close_channel`.

Программа печатает `ok` или `failed` и число живых блоков после закрытия: `leaks 0` — правильно.
---starter
#include <stdio.h>
#include <stdlib.h>

static int calls, fail_at, live;

static void *xmalloc(size_t n)
{
    if (++calls == fail_at)
        return NULL;
    void *p = malloc(n);
    if (p != NULL)
        live++;
    return p;
}

static void xfree(void *p)
{
    if (p != NULL)
        live--;
    free(p);
}

struct channel {
    unsigned char *rx, *tx;
    int *table;
};

static struct channel *open_channel(void)
{
    struct channel *c = xmalloc(sizeof *c);
    if (c == NULL)
        return NULL;
    c->rx = xmalloc(64);
    if (c->rx == NULL)
        return NULL;
    c->tx = xmalloc(64);
    if (c->tx == NULL)
        return NULL;
    c->table = xmalloc(16 * sizeof *c->table);
    if (c->table == NULL)
        return NULL;
    return c;
}

static void close_channel(struct channel *c)
{
    if (c == NULL)
        return;
    xfree(c->table);
    xfree(c->tx);
    xfree(c->rx);
    xfree(c);
}

int main(void)
{
    while (scanf("%d", &fail_at) == 1) {
        calls = 0;
        live = 0;
        struct channel *c = open_channel();
        printf("fail_at %d: %s", fail_at, c ? "ok" : "failed");
        close_channel(c);
        printf(", leaks %d\n", live);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

static int calls, fail_at, live;

static void *xmalloc(size_t n)
{
    if (++calls == fail_at)
        return NULL;
    void *p = malloc(n);
    if (p != NULL)
        live++;
    return p;
}

static void xfree(void *p)
{
    if (p != NULL)
        live--;
    free(p);
}

struct channel {
    unsigned char *rx, *tx;
    int *table;
};

/* Все ресурсы или ничего: при отказе освобождается то, что успели выделить. */
static struct channel *open_channel(void)
{
    struct channel *c = xmalloc(sizeof *c);
    if (c == NULL)
        return NULL;
    c->rx = xmalloc(64);
    if (c->rx == NULL)
        goto fail_c;
    c->tx = xmalloc(64);
    if (c->tx == NULL)
        goto fail_rx;
    c->table = xmalloc(16 * sizeof *c->table);
    if (c->table == NULL)
        goto fail_tx;
    return c;

fail_tx:
    xfree(c->tx);
fail_rx:
    xfree(c->rx);
fail_c:
    xfree(c);
    return NULL;
}

static void close_channel(struct channel *c)
{
    if (c == NULL)
        return;
    xfree(c->table);
    xfree(c->tx);
    xfree(c->rx);
    xfree(c);
}

int main(void)
{
    while (scanf("%d", &fail_at) == 1) {
        calls = 0;
        live = 0;
        struct channel *c = open_channel();
        printf("fail_at %d: %s", fail_at, c ? "ok" : "failed");
        close_channel(c);
        printf(", leaks %d\n", live);
    }
    return 0;
}
---tests
stdin: 0 1 2 3 4 5
stdout:
fail_at 0: ok, leaks 0
fail_at 1: failed, leaks 0
fail_at 2: failed, leaks 0
fail_at 3: failed, leaks 0
fail_at 4: failed, leaks 0
fail_at 5: ok, leaks 0
---hint
Освобождать в обратном порядке: метки `fail_tx`, `fail_rx`, `fail_c` стоят друг за другом, и переход на любую из них освобождает всё, что выделено раньше. Или без `goto`: `calloc` для структуры (все поля `NULL`) и один вызов `close_channel(c)` при любой ошибке — `free(NULL)` ничего не делает.
````
