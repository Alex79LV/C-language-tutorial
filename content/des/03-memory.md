---
id: des-1-3
title: Где держать данные
summary: Стек по умолчанию, память на всё время программы, когда можно не освобождать, у каждого блока — назначенный владелец, обёртка над malloc со счётчиками и поиском утечек, обнуление указателя после free, пул блоков одного размера.
sources: Preschern C. «Fluent C» (2022), гл. 3 («Memory Management»: Stack First, Eternal Memory, Lazy Cleanup, Dedicated Ownership, Allocation Wrapper, Pointer Check, Memory Pool); Amini K. «Extreme C» (2019), гл. 5 («Stack and Heap»)
---

## Три места

| Где | Как | Живёт | Сколько | Освобождать |
|---|---|---|---|---|
| стек | локальная переменная | до конца блока | мало: килобайты — мегабайты | само |
| статическая память | `static`, глобальная | всю программу | известно при сборке | никогда |
| куча | `malloc` | пока не вызван `free` | сколько есть | вручную |

Выбирать место для каждой переменной заново утомительно, поэтому есть порядок по умолчанию.

## Сначала стек

Переменная на стеке освобождается сама и не может утечь. Поэтому по умолчанию данные кладут **в стек** (*stack first*) и уходят оттуда, только если есть причина:

- данных много (большой массив в стеке переполнит его, особенно в потоке или в прошивке — урок [Стек и куча](#/l/emb-2-2));
- данные должны пережить функцию;
- размер известен только при выполнении.

## Память на всё время

Если данные нужны всей программе и их размер известен заранее — **статическая** память (*eternal memory*): таблицы, буферы протоколов, пул сообщений. Её не надо выделять и освобождать, она не кончится посреди работы. Расплата — память занята, даже когда не нужна, и функции с такими данными нельзя вызывать из двух мест одновременно.

## Ленивое освобождение

Короткая утилита выделила память и через секунду завершилась — ОС заберёт всё сама. Не освобождать **намеренно** (*lazy cleanup*) допустимо, но только если:

- программа короткая и не будет работать долго;
- код не станет библиотекой или частью сервера;
- инструменты поиска утечек настроены этого не замечать.

Любое из условий нарушится — и ленивое освобождение станет утечкой. В прошивке и сервере его не бывает.

## Назначенный владелец

Главное правило работы с кучей: в момент написания `malloc` решить и **записать**, кто вызовет `free` (*dedicated ownership*). Привычные договоры:

- **кто выделил, тот и освобождает** — лучший вариант: пара `create`/`destroy` в одном модуле;
- **функция отдаёт владение вызывающему** — это видно из имени (`strdup`, `..._create`, `..._copy`) и сказано в комментарии у объявления;
- **владение переходит в контейнер** — после `list_add(list, item)` освобождает список.

```c norun
/* Returns a new string; the caller owns it and must free() it. */
char *path_join(const char *dir, const char *name);

/* Takes ownership of item: do not free it after the call. */
int queue_put(queue_t *q, message_t *item);
```

## Обёртка над malloc

Каждый `malloc` может вернуть `NULL`, и проверять это в сотне мест скучно. Обёртка (*allocation wrapper*) проверяет в одном месте, а заодно может считать блоки — так находят утечки:

```c
#include <stdio.h>
#include <stdlib.h>

static long live_blocks;

/* malloc that never returns NULL to the caller and counts blocks. */
static void *xmalloc(size_t size)
{
    void *p = malloc(size);

    if (p == NULL) {
        fprintf(stderr, "out of memory (%lu bytes)\n", (unsigned long)size);
        exit(EXIT_FAILURE);             /* this program cannot go on without memory */
    }
    live_blocks++;
    return p;
}

static void xfree(void *p)
{
    if (p != NULL) {
        live_blocks--;
        free(p);
    }
}

int main(void)
{
    char *a = xmalloc(10), *b = xmalloc(20), *c = xmalloc(30);

    xfree(a);
    xfree(c);
    (void)b;                            /* forgotten on purpose */
    printf("blocks still alive: %ld\n", live_blocks);
    return 0;
}
```

Аварийная остановка в обёртке годится для программы, которой без памяти делать нечего. В библиотеке обёртка возвращает `NULL` дальше, а в прошивке кучи обычно нет вовсе.

## Проверка указателя

Висячий указатель после `free` выглядит как настоящий. Если сразу после освобождения записать в него `NULL` (*pointer check*), повторное освобождение безвредно, а обращение к нему ловится проверкой:

```c norun
#define FREE(p) do { free(p); (p) = NULL; } while (0)

FREE(buffer);
...
if (buffer != NULL) {                   /* a real check now */
    use(buffer);
}
```

Приём не спасает от **копий** указателя: другая переменная продолжает смотреть на освобождённое. Поэтому указатель на кучу держат в одном месте — у владельца.

## Пул блоков

Частые `malloc` и `free` блоков разного размера дробят кучу: память вроде есть, но кусками, и большой блок не выделяется. Где важна предсказуемость, заводят **пул** (*memory pool*): заранее выделенный массив блоков одного размера и список свободных. Выделение и освобождение — несколько команд, время постоянное, дробления нет. Простой пул с флагами занятости уже был в уроке [Препроцессор и библиотека по MISRA](#/l/emb-1-5); в упражнении — пул со списком свободных блоков и проверкой ошибок.

```quiz
? Где по умолчанию держать небольшие данные функции?
+ в стеке
- в куче
- в глобальной переменной

? Когда допустимо не освобождать память намеренно?
+ в короткой программе, которая скоро завершится и не станет библиотекой
- в сервере, если памяти много
- в прошивке, если кучи хватает

? Что даёт запись `NULL` в указатель после free?
+ повторное освобождение безвредно, а обращение можно поймать проверкой
- память освобождается быстрее
- копии указателя тоже обнуляются

? От чего защищает пул блоков одного размера?
+ от дробления кучи и непредсказуемого времени выделения
- от утечек
- от переполнения стека
```

## Упражнения

````task
id: des-ex-1-5
title: Упражнение D1-5. Счётчики памяти
---
Напишите обёртку `void *mem_alloc(size_t size)` и `void mem_free(void *p)`, которая знает, сколько блоков и байтов сейчас выделено, и наибольшее число байтов за всё время. Перед каждым блоком храните его размер в заголовке `header_t` (он уже объявлен с выравниванием), а наружу отдавайте адрес сразу за заголовком. `mem_free(NULL)` ничего не делает.

Ввод: команды `a номер размер` (выделить в ячейку) и `f номер` (освободить ячейку, после этого в ней `NULL`). В конце печатается состояние.
---starter
#include <stdio.h>
#include <stdlib.h>

typedef union {
    size_t size;
    void *align_pointer;                /* makes the header as aligned as these types */
    long align_long;
} header_t;

static unsigned long live_blocks, live_bytes, peak_bytes;

void *mem_alloc(size_t size)
{
    return NULL;
}

void mem_free(void *p)
{
}

int main(void)
{
    void *slot[10] = { NULL };
    char cmd;
    int i;
    unsigned size;

    while (scanf(" %c %d", &cmd, &i) == 2 && i >= 0 && i < 10) {
        if (cmd == 'a' && scanf("%u", &size) == 1) {
            mem_free(slot[i]);
            slot[i] = mem_alloc(size);
        } else if (cmd == 'f') {
            mem_free(slot[i]);
            slot[i] = NULL;
        }
    }
    printf("live %lu blocks, %lu bytes, peak %lu bytes\n", live_blocks, live_bytes, peak_bytes);
    for (i = 0; i < 10; i++) {
        mem_free(slot[i]);
    }
    printf("after cleanup %lu blocks, %lu bytes\n", live_blocks, live_bytes);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

typedef union {
    size_t size;
    void *align_pointer;                /* makes the header as aligned as these types */
    long align_long;
} header_t;

static unsigned long live_blocks, live_bytes, peak_bytes;

void *mem_alloc(size_t size)
{
    header_t *h = malloc(sizeof *h + size);
    void *user = NULL;

    if (h != NULL) {
        h->size = size;
        live_blocks++;
        live_bytes += size;
        if (live_bytes > peak_bytes) {
            peak_bytes = live_bytes;
        }
        user = h + 1;                   /* the caller's part starts right after the header */
    }
    return user;
}

void mem_free(void *p)
{
    if (p != NULL) {
        header_t *h = (header_t *)p - 1;

        live_blocks--;
        live_bytes -= h->size;
        free(h);
    }
}

int main(void)
{
    void *slot[10] = { NULL };
    char cmd;
    int i;
    unsigned size;

    while (scanf(" %c %d", &cmd, &i) == 2 && i >= 0 && i < 10) {
        if (cmd == 'a' && scanf("%u", &size) == 1) {
            mem_free(slot[i]);
            slot[i] = mem_alloc(size);
        } else if (cmd == 'f') {
            mem_free(slot[i]);
            slot[i] = NULL;
        }
    }
    printf("live %lu blocks, %lu bytes, peak %lu bytes\n", live_blocks, live_bytes, peak_bytes);
    for (i = 0; i < 10; i++) {
        mem_free(slot[i]);
    }
    printf("after cleanup %lu blocks, %lu bytes\n", live_blocks, live_bytes);
    return 0;
}
---tests
stdin: a 0 100 a 1 50 f 0 a 2 30
stdout:
live 2 blocks, 80 bytes, peak 150 bytes
after cleanup 0 blocks, 0 bytes
===
stdin: a 0 10 a 0 20 a 0 5 f 3
stdout:
live 1 blocks, 5 bytes, peak 20 bytes
after cleanup 0 blocks, 0 bytes
===
stdin: f 1
stdout:
live 0 blocks, 0 bytes, peak 0 bytes
after cleanup 0 blocks, 0 bytes
---hint
`header_t *h = malloc(sizeof *h + size)`, размер в `h->size`, наружу `h + 1`. При освобождении шаг назад: `(header_t *)p - 1`.
````

````task
id: des-ex-1-6
title: Упражнение D1-6. Пул со списком свободных
---
Пул из 8 блоков по 32 байта в статическом массиве. Свободные блоки связаны в список: в первых байтах свободного блока лежит указатель на следующий свободный.

- `void pool_init(void)` — все блоки свободны, список идёт от блока 0 к 7;
- `void *pool_alloc(void)` — взять первый блок списка или `NULL`;
- `pool_status_t pool_free(void *p)` — `POOL_FOREIGN`, если адрес не начало блока этого пула; `POOL_DOUBLE`, если блок уже свободен; иначе вернуть его в **начало** списка и `POOL_OK`.

Чтобы узнавать свободные блоки быстро, держите массив флагов. Ввод: `a` — выделить, `f n` — освободить блок номер `n` пула, `x` — освободить чужой адрес. Вывод печатает `main`.
---starter
#include <stdio.h>
#include <stddef.h>
#include <stdbool.h>

#define BLOCKS     8
#define BLOCK_SIZE 32

typedef enum { POOL_OK, POOL_FOREIGN, POOL_DOUBLE } pool_status_t;

typedef union block {
    union block *next;                  /* while the block is free */
    unsigned char data[BLOCK_SIZE];     /* while it is in use */
} block_t;

static block_t blocks[BLOCKS];

void pool_init(void)
{
}

void *pool_alloc(void)
{
    return NULL;
}

pool_status_t pool_free(void *p)
{
    return POOL_OK;
}

int main(void)
{
    static const char *const names[] = { "ok", "foreign", "double" };
    char cmd;
    int n;
    int outside = 0;

    pool_init();
    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a') {
            block_t *b = pool_alloc();

            if (b == NULL) {
                printf("alloc: none\n");
            } else {
                printf("alloc: %d\n", (int)(b - blocks));
            }
        } else if (cmd == 'f' && scanf("%d", &n) == 1) {
            printf("free %d: %s\n", n, names[pool_free(&blocks[n])]);
        } else if (cmd == 'x') {
            printf("free outside: %s\n", names[pool_free(&outside)]);
            printf("free inside a block: %s\n", names[pool_free(blocks[0].data + 4)]);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stddef.h>
#include <stdbool.h>
#include <stdint.h>

#define BLOCKS     8
#define BLOCK_SIZE 32

typedef enum { POOL_OK, POOL_FOREIGN, POOL_DOUBLE } pool_status_t;

typedef union block {
    union block *next;                  /* while the block is free */
    unsigned char data[BLOCK_SIZE];     /* while it is in use */
} block_t;

static block_t blocks[BLOCKS];
static block_t *free_list;
static bool is_free[BLOCKS];

void pool_init(void)
{
    for (int i = 0; i < BLOCKS; i++) {
        blocks[i].next = (i + 1 < BLOCKS) ? &blocks[i + 1] : NULL;
        is_free[i] = true;
    }
    free_list = &blocks[0];
}

void *pool_alloc(void)
{
    block_t *b = free_list;

    if (b != NULL) {
        free_list = b->next;
        is_free[b - blocks] = false;
    }
    return b;
}

pool_status_t pool_free(void *p)
{
    /* Compare addresses as numbers: comparing pointers into different arrays is undefined. */
    uintptr_t start = (uintptr_t)blocks, addr = (uintptr_t)p;
    pool_status_t status = POOL_OK;

    if (addr < start || addr >= start + sizeof blocks || (addr - start) % sizeof(block_t) != 0) {
        status = POOL_FOREIGN;
    } else {
        size_t i = (addr - start) / sizeof(block_t);

        if (is_free[i]) {
            status = POOL_DOUBLE;
        } else {
            blocks[i].next = free_list;
            free_list = &blocks[i];
            is_free[i] = true;
        }
    }
    return status;
}

int main(void)
{
    static const char *const names[] = { "ok", "foreign", "double" };
    char cmd;
    int n;
    int outside = 0;

    pool_init();
    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a') {
            block_t *b = pool_alloc();

            if (b == NULL) {
                printf("alloc: none\n");
            } else {
                printf("alloc: %d\n", (int)(b - blocks));
            }
        } else if (cmd == 'f' && scanf("%d", &n) == 1) {
            printf("free %d: %s\n", n, names[pool_free(&blocks[n])]);
        } else if (cmd == 'x') {
            printf("free outside: %s\n", names[pool_free(&outside)]);
            printf("free inside a block: %s\n", names[pool_free(blocks[0].data + 4)]);
        }
    }
    return 0;
}
---tests
stdin: a a a f 1 f 1 a a
stdout:
alloc: 0
alloc: 1
alloc: 2
free 1: ok
free 1: double
alloc: 1
alloc: 3
===
stdin: a a a a a a a a a f 7 a x
stdout:
alloc: 0
alloc: 1
alloc: 2
alloc: 3
alloc: 4
alloc: 5
alloc: 6
alloc: 7
alloc: none
free 7: ok
alloc: 7
free outside: foreign
free inside a block: foreign
===
stdin: f 3
stdout:
free 3: double
---hint
Номер блока — `(адрес − начало) / sizeof(block_t)`, но сначала проверьте, что адрес внутри массива и делится нацело. Освобождённый блок кладётся в начало списка: `b->next = free_list; free_list = b;`.
````
