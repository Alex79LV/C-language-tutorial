---
id: emb-5-8
title: Память ОСРВ
summary: Откуда ядро берёт память для задач и очередей — статическое создание и схемы кучи FreeRTOS heap_1…heap_5, выделение без освобождения, первый подходящий блок с объединением соседей, пул блоков одного размера, фрагментация, контроль переполнения стека задачи. Итоговые задачи части.
sources: Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 3 «Управление памятью» (Схемы Heap_1 … Heap_5), гл. 13 «Отладка и трассировка»; Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 5 «Управление памятью» (5.3 Стек выполнения, 5.4 Управление динамическим выделением памяти, 5.5 Блок защиты памяти); White E. «Making Embedded Systems», 2-е изд. (2024), гл. 11 «Need More RAM»
---

## Что ядру нужно в памяти

Каждая задача — это TCB и стек; каждая очередь — структура и место под элементы; таймеры, семафоры, группы событий — свои структуры. Взять эту память можно двумя путями:

- **Статически**: память объявляет приложение, а ядро её только размечает (`xTaskCreateStatic`, `xQueueCreateStatic`, в FreeRTOS при `configSUPPORT_STATIC_ALLOCATION`). Всё известно на этапе сборки, компоновщик сам скажет, если не хватает. Это путь для систем под MISRA и стандарты безопасности: правило 21.3 MISRA C:2012 запрещает `malloc` и `free`.
- **Динамически** из кучи ядра (`xTaskCreate`). Удобнее, но нужно выбрать, как куча устроена.

## Схемы кучи FreeRTOS

| Схема | Как выделяет | Освобождает | Когда брать |
|---|---|---|---|
| heap_1 | отрезает кусок от начала свободного места | нет | объекты создаются один раз при запуске и не удаляются — самый частый случай |
| heap_2 | наилучший подходящий блок | да, без объединения соседей | устарела, только для старых проектов |
| heap_3 | обёртка над `malloc` и `free` библиотеки, на время вызова останавливает планировщик | да | когда куча общая с библиотекой; самая непредсказуемая по времени |
| heap_4 | первый подходящий блок, остаток отделяется | да, соседние свободные блоки объединяются | выбор по умолчанию |
| heap_5 | как heap_4, но из нескольких несмежных областей ОЗУ | да | у микроконтроллера несколько банков памяти |

Размер кучи heap_1, heap_2 и heap_4 задаёт `configTOTAL_HEAP_SIZE` — это обычный статический массив. Ни одна схема не детерминирована по времени так, как пул блоков одного размера.

## heap_1: выделение без освобождения

Проще не бывает: указатель на начало свободного места сдвигается на размер запроса, округлённый до выравнивания. Освобождения нет — а значит, нет и фрагментации, и время выделения постоянное.

```c
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>

#define HEAP_SIZE 64u
#define ALIGN 8u

static uint8_t heap[HEAP_SIZE];
static uint32_t next_free;              /* offset of the first free byte */

/* Returns a block of at least size bytes aligned to 8, or NULL when the heap is used up. */
static void *heap1_alloc(uint32_t size)
{
    uint32_t start = (next_free + ALIGN - 1u) & ~(ALIGN - 1u);

    if ((size == 0u) || (start + size > HEAP_SIZE)) {
        return NULL;
    }
    next_free = start + size;
    return &heap[start];
}

int main(void)
{
    const uint32_t sizes[] = { 20u, 3u, 16u, 24u };

    for (uint32_t i = 0u; i < 4u; i++) {
        uint8_t *p = heap1_alloc(sizes[i]);

        if (p == NULL) {
            printf("alloc %2u: no memory (%u bytes left)\n", (unsigned)sizes[i], (unsigned)(HEAP_SIZE - next_free));
        } else {
            printf("alloc %2u: offset %2u\n", (unsigned)sizes[i], (unsigned)(p - heap));
        }
    }
    return 0;
}
```

Отступы между блоками — плата за выравнивание: блок на 3 байта занял 8. Счётчик `next_free` — заодно готовая статистика: FreeRTOS отдаёт её функцией `xPortGetFreeHeapSize`.

## heap_4: первый подходящий блок

Куча — цепочка блоков, у каждого в начале заголовок с размером и признаком «занят». Выделение ищет **первый** свободный блок нужного размера; если он заметно больше, остаток становится новым свободным блоком. Освобождение помечает блок свободным и **сливает** его с соседними свободными — иначе куча быстро распадётся на мелкие куски.

Даже с объединением остаётся **фрагментация**: свободных байтов в сумме много, а одного достаточно большого блока нет. Задача E5-15 — модель heap_4, и в её тестах это видно.

## Пул блоков одного размера

Если объекты одного размера (сообщения, буферы пакетов), лучше пул: массив блоков, а свободные связаны в список через первые байты самих блоков. Выделение и освобождение — O(1), фрагментации нет вовсе. Так устроены `k_mem_slab` в Zephyr и пулы в большинстве ОСРВ.

```c
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>

#define BLOCK_SIZE 16u
#define BLOCKS 4u

typedef union block {
    union block *next;                  /* while free: the link to the next free block */
    uint8_t data[BLOCK_SIZE];           /* while used: the user's bytes */
} block_t;

static block_t pool[BLOCKS];
static block_t *free_list;

static void pool_init(void)
{
    for (uint32_t i = 0u; i + 1u < BLOCKS; i++) {
        pool[i].next = &pool[i + 1u];
    }
    pool[BLOCKS - 1u].next = NULL;
    free_list = &pool[0];
}

static void *pool_alloc(void)
{
    block_t *b = free_list;

    if (b != NULL) {
        free_list = b->next;            /* O(1): take the head */
    }
    return b;
}

static void pool_free(void *p)
{
    block_t *b = p;

    b->next = free_list;                /* O(1): push to the head */
    free_list = b;
}

int main(void)
{
    void *a, *b, *c, *d, *e;

    pool_init();
    a = pool_alloc();
    b = pool_alloc();
    c = pool_alloc();
    printf("a=#%d b=#%d c=#%d\n", (int)((block_t *)a - pool), (int)((block_t *)b - pool), (int)((block_t *)c - pool));
    pool_free(b);
    b = pool_alloc();                   /* the block just freed comes back first */
    printf("again b=#%d\n", (int)((block_t *)b - pool));
    d = pool_alloc();                   /* one call per statement: argument order is unspecified */
    e = pool_alloc();
    printf("d=%s, e=%s\n", d ? "ok" : "NULL", e ? "ok" : "NULL");
    pool_free(a);
    pool_free(c);
    return 0;
}
```

## Стек задачи и его переполнение

Стек задачи выделяется один раз и не растёт. Переполнится — задача испортит соседнюю память (часто TCB или стек другой задачи), и ошибка проявится совсем в другом месте. Как ловят:

1. **Заполнение образцом**. При создании задачи стек заливают байтом `0xA5`. Сколько слов на дальнем конце стека сохранили образец, столько ни разу не понадобилось — это **запас** (*high water mark*, `uxTaskGetStackHighWaterMark`). Тот же приём для общего стека был в уроке [Стек и куча](#/l/emb-2-2).
2. **Проверка при переключении** (`configCHECK_FOR_STACK_OVERFLOW`): способ 1 — указатель стека вышел за границу; способ 2 — последние 16 байт стека уже не образец. При нарушении ядро вызывает `vApplicationStackOverflowHook`. Ловит не всё: переполнение могло случиться и пропасть между проверками.
3. **Блок защиты памяти** (MPU) Cortex-M: за концом стека ставят запрещённую область, и выход за неё сразу вызывает исключение. Самый надёжный способ, его описывает Лакамера в гл. 5.

Размер стека подбирают так: запускают все режимы работы, смотрят запас, добавляют 20–50 % на непроверенные пути и на кадры прерываний.

```quiz
? Чем хороша heap_1, хотя не умеет освобождать память?
+ нет фрагментации и время выделения постоянное
- она самая быстрая при удалении задач
- она работает с несколькими областями памяти

? Что делает heap_4 при освобождении блока?
+ сливает его с соседними свободными блоками
- возвращает память в malloc
- ничего, освобождение не поддерживается

? Почему пул блоков одного размера не фрагментируется?
+ любой свободный блок подходит для любого запроса
- он сам сдвигает блоки
- он выделяет только при запуске

? Как ядро узнаёт запас стека задачи?
+ считает слова на дальнем конце стека, сохранившие образец заливки
- спрашивает компилятор
- по размеру TCB
```

## Упражнения

````task
id: emb-ex-5-15
title: Упражнение E5-15. Куча первого подходящего блока
---
Смоделируйте heap_4 на куче из `S` байтов (`S` кратно 8, до 256). У каждого блока заголовок 8 байт. Сначала вся куча — один свободный блок размера `S`.

- `alloc X n` — нужно `ceil(n / 8) · 8 + 8` байт (`n ≥ 1`). Найдите **первый** по адресу свободный блок не меньше этого. Если после отрезания нужного остаётся не меньше 16 байт, остаток становится новым свободным блоком сразу за выделенным; иначе блок отдаётся целиком. Вывод `alloc X n: ok` или `alloc X n: no memory`.
- `free X` — блок X становится свободным и сливается с соседними свободными блоками. Вывод `free X` или `free X: unknown`.

После каждой команды выведите карту: блоки по адресу через пробел, `X:размер` для занятых и `.:размер` для свободных. В конце — `free F largest L`: сумма размеров свободных блоков и наибольший из них. Имена — одна буква, блоков не больше 32.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXB 32

typedef struct {
    char id;                            /* '.' for a free block */
    uint32_t size;                      /* with the 8-byte header */
} block_t;

static block_t b[MAXB];                 /* in address order */
static int nb;

static void print_map(void)
{
    for (int i = 0; i < nb; i++) {
        printf("%s%c:%u", i > 0 ? " " : "", b[i].id, (unsigned)b[i].size);
    }
    printf("\n");
}

int main(void)
{
    unsigned size;
    char cmd[8], id;

    if (scanf("%u", &size) != 1 || size == 0u || size > 256u || (size % 8u) != 0u) {
        return 1;
    }
    b[0].id = '.';
    b[0].size = size;
    nb = 1;
    while (scanf("%7s %c", cmd, &id) == 2) {
        unsigned n;

        if (strcmp(cmd, "alloc") == 0 && scanf("%u", &n) == 1) {
            /* your code */
        } else {
            /* your code */
        }
        print_map();
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXB 32

typedef struct {
    char id;                            /* '.' for a free block */
    uint32_t size;                      /* with the 8-byte header */
} block_t;

static block_t b[MAXB];                 /* in address order */
static int nb;

static void print_map(void)
{
    for (int i = 0; i < nb; i++) {
        printf("%s%c:%u", i > 0 ? " " : "", b[i].id, (unsigned)b[i].size);
    }
    printf("\n");
}

/* Removes block i, moving the following ones down. */
static void remove_block(int i)
{
    for (; i + 1 < nb; i++) {
        b[i] = b[i + 1];
    }
    nb--;
}

static int heap_alloc(char id, uint32_t n)
{
    uint32_t need = ((n + 7u) / 8u) * 8u + 8u;

    for (int i = 0; i < nb; i++) {
        if ((b[i].id != '.') || (b[i].size < need)) {
            continue;
        }
        if ((b[i].size - need >= 16u) && (nb < MAXB)) {
            for (int k = nb; k > i + 1; k--) {      /* make room for the remainder */
                b[k] = b[k - 1];
            }
            nb++;
            b[i + 1].id = '.';
            b[i + 1].size = b[i].size - need;
            b[i].size = need;
        }
        b[i].id = id;
        return 1;
    }
    return 0;
}

static int heap_free(char id)
{
    for (int i = 0; i < nb; i++) {
        if (b[i].id != id) {
            continue;
        }
        b[i].id = '.';
        if ((i + 1 < nb) && (b[i + 1].id == '.')) {     /* merge with the next */
            b[i].size += b[i + 1].size;
            remove_block(i + 1);
        }
        if ((i > 0) && (b[i - 1].id == '.')) {          /* merge with the previous */
            b[i - 1].size += b[i].size;
            remove_block(i);
        }
        return 1;
    }
    return 0;
}

int main(void)
{
    unsigned size;
    char cmd[8], id;
    uint32_t total = 0u, largest = 0u;

    if (scanf("%u", &size) != 1 || size == 0u || size > 256u || (size % 8u) != 0u) {
        return 1;
    }
    b[0].id = '.';
    b[0].size = size;
    nb = 1;
    while (scanf("%7s %c", cmd, &id) == 2) {
        unsigned n;

        if (strcmp(cmd, "alloc") == 0 && scanf("%u", &n) == 1) {
            printf("alloc %c %u: %s\n", id, n, heap_alloc(id, n) ? "ok" : "no memory");
        } else if (heap_free(id)) {
            printf("free %c\n", id);
        } else {
            printf("free %c: unknown\n", id);
        }
        print_map();
    }
    for (int i = 0; i < nb; i++) {
        if (b[i].id == '.') {
            total += b[i].size;
            largest = (b[i].size > largest) ? b[i].size : largest;
        }
    }
    printf("free %u largest %u\n", (unsigned)total, (unsigned)largest);
    return 0;
}
---tests
stdin: 96 alloc A 10 alloc B 20 alloc C 8 free B alloc D 4 free A free D
stdout:
alloc A 10: ok
A:24 .:72
alloc B 20: ok
A:24 B:32 .:40
alloc C 8: ok
A:24 B:32 C:16 .:24
free B
A:24 .:32 C:16 .:24
alloc D 4: ok
A:24 D:16 .:16 C:16 .:24
free A
.:24 D:16 .:16 C:16 .:24
free D
.:56 C:16 .:24
free 80 largest 56
===
stdin: 64 alloc A 8 alloc B 8 alloc C 8 alloc D 1 free A free C alloc E 16 free Q free B
stdout:
alloc A 8: ok
A:16 .:48
alloc B 8: ok
A:16 B:16 .:32
alloc C 8: ok
A:16 B:16 C:16 .:16
alloc D 1: ok
A:16 B:16 C:16 D:16
free A
.:16 B:16 C:16 D:16
free C
.:16 B:16 .:16 D:16
alloc E 16: no memory
.:16 B:16 .:16 D:16
free Q: unknown
.:16 B:16 .:16 D:16
free B
.:48 D:16
free 48 largest 48
===
stdin: 48 alloc A 30 alloc B 1 free A alloc C 20
stdout:
alloc A 30: ok
A:48
alloc B 1: no memory
A:48
free A
.:48
alloc C 20: ok
C:32 .:16
free 16 largest 16
---hint
Храните блоки массивом по адресу: адрес не нужен, достаточно порядка и размера. Разделение блока — вставка нового элемента после текущего (сдвиг вправо), слияние — сложение размеров и удаление соседа (сдвиг влево). При освобождении сначала слейте со следующим, потом с предыдущим.
````

````task
id: emb-ex-5-16
title: Упражнение E5-16. Запас стека задачи
---
При создании стек задачи залили словом `0xA5A5A5A5`. Стек растёт вниз: задача начинает с верхнего адреса, а нетронутые слова остаются внизу. Ввод: размер стека `S` в словах (до 64) и `S` шестнадцатеричных слов дампа **от младшего адреса к старшему**.

Запас — число слов подряд от младшего адреса, которые всё ещё равны образцу. Выведите:

- `used U of S words (P%)` — использовано `U = S - запас`, процент `U · 100 / S` с целочисленным делением;
- `free F words` — запас;
- если самое младшее слово испорчено — `OVERFLOW: the guard word is overwritten`;
- иначе, если запас меньше 4 слов (16 байт — так проверяет FreeRTOS способом 2), — `WARNING: less than 16 bytes left`;
- иначе — `ok`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned size;
    unsigned long word[64];

    if (scanf("%u", &size) != 1 || size == 0u || size > 64u) {
        return 1;
    }
    for (unsigned i = 0u; i < size; i++) {
        if (scanf("%lx", &word[i]) != 1) {
            return 1;
        }
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define PATTERN 0xA5A5A5A5ul

int main(void)
{
    unsigned size, spare = 0u, used;
    unsigned long word[64];

    if (scanf("%u", &size) != 1 || size == 0u || size > 64u) {
        return 1;
    }
    for (unsigned i = 0u; i < size; i++) {
        if (scanf("%lx", &word[i]) != 1) {
            return 1;
        }
    }
    while ((spare < size) && (word[spare] == PATTERN)) {
        spare++;
    }
    used = size - spare;
    printf("used %u of %u words (%u%%)\n", used, size, used * 100u / size);
    printf("free %u words\n", spare);
    if (word[0] != PATTERN) {
        printf("OVERFLOW: the guard word is overwritten\n");
    } else if (spare < 4u) {
        printf("WARNING: less than 16 bytes left\n");
    } else {
        printf("ok\n");
    }
    return 0;
}
---tests
stdin: 12 A5A5A5A5 A5A5A5A5 A5A5A5A5 A5A5A5A5 A5A5A5A5 A5A5A5A5 0 20000F10 800123D 1 0 0
stdout:
used 6 of 12 words (50%)
free 6 words
ok
===
stdin: 8 A5A5A5A5 A5A5A5A5 A5A5A5A5 7 0 0 0 0
stdout:
used 5 of 8 words (62%)
free 3 words
WARNING: less than 16 bytes left
===
stdin: 6 0 A5A5A5A5 A5A5A5A5 11 22 33
stdout:
used 6 of 6 words (100%)
free 0 words
OVERFLOW: the guard word is overwritten
---hint
Считайте слова подряд от `word[0]`, пока они равны `0xA5A5A5A5`. Порядок проверок важен: испорченное нижнее слово — переполнение, даже если выше остались нетронутые слова, поэтому оно проверяется первым.
````
