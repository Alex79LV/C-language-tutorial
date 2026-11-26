---
id: kr-8-4
title: Пример — распределитель памяти
summary: Как устроены malloc и free: кольцевой список свободных блоков, заголовок блока и выравнивание через union, поиск «первый подходящий», слияние соседних блоков, morecore. Раздел 8.7, упражнения 8-6…8-8.
sources: K&R 2nd ed., гл. 8.7; Керниган, Ритчи (2001), гл. 8.7; Knuth «The Art of Computer Programming», т. 1, разд. 2.5; «Design Patterns for Embedded Systems in C» — статические пулы памяти
---

## 8.7. Пример — распределитель памяти

В главе 5 был простой стековый распределитель `alloc`/`afree`: память освобождалась только в обратном порядке. Теперь напишем настоящие `malloc` и `free`. Вызовы могут идти в любом порядке, и освобождённая память используется повторно.

### Идея

Свободная память — это **список свободных блоков**. Каждый блок начинается с **заголовка**: размер блока и указатель на следующий свободный блок. Список упорядочен по возрастанию адресов и **замкнут в кольцо**: последний блок указывает на первый.

- **`malloc(n)`** ищет в списке первый достаточно большой блок (*first fit*). Если блок ровно нужного размера, он целиком исключается из списка. Если больше, от его **конца** отрезается нужная часть, а начало остаётся в списке с уменьшенным размером. Если подходящего блока нет, у системы просят новый кусок памяти (`morecore`) и добавляют его в список.
- **`free(p)`** ищет в списке место для блока по адресу. Если освобождённый блок **примыкает** к соседнему свободному, они **сливаются** в один. Так память не дробится на мелкие куски.

### Выравнивание

Блок должен быть пригоден для хранения **любого** объекта, а значит, выровнен по самому строгому типу машины. Книга решает это так: заголовок объявляется как **`union`** со структурой и полем «самого требовательного» типа `Align`. Тогда размер заголовка кратен выравниванию, и память выдаётся целыми «единицами» размера заголовка.

```c norun
typedef long Align;             /* for alignment to long boundary */

union header {                  /* block header */
    struct {
        union header *ptr;      /* next block if on free list */
        unsigned size;          /* size of this block, in header units */
    } s;
    Align x;                    /* force alignment of blocks */
};

typedef union header Header;
```

Поле `x` никогда не используется. Оно только заставляет компилятор выровнять заголовок. Пользователю `malloc` возвращает адрес **сразу за заголовком**, поэтому `free` легко найти заголовок: `(Header *)p - 1`.

> [!NOTE]
> В UNIX `morecore` просит память у системы вызовом `sbrk(n)`, а сегодня обычно `mmap`. В Windows `sbrk` нет. Мы берём память из большого статического массива `arena` — так делают и во встраиваемых системах без операционной системы. Чтобы вывод был одинаковым везде, адреса печатаются как **смещения** от начала арены в единицах-заголовках.

```c debug
#include <stdio.h>

typedef long Align;

union header {
    struct {
        union header *ptr;
        unsigned size;
    } s;
    Align x;
};
typedef union header Header;

#define NALLOC      8           /* minimum number of units to request */
#define ARENA_UNITS 256

static Header arena[ARENA_UNITS];       /* our "system memory" */
static unsigned arena_used = 0;

static Header base;                     /* empty list to get started */
static Header *freep = NULL;            /* start of free list */

/* my_sbrk: get nunits more units from the arena, or NULL */
static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

/* morecore: ask the "system" for more memory */
static Header *morecore(unsigned nu)
{
    Header *up;

    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)     /* no space at all */
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));          /* put the new block on the free list */
    return freep;
}

/* my_malloc: general-purpose storage allocator */
void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {      /* no free list yet */
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {      /* big enough */
            if (p->s.size == nunits)    /* exactly */
                prevp->s.ptr = p->s.ptr;
            else {                      /* allocate tail end */
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)                 /* wrapped around free list */
            if ((p = morecore(nunits)) == NULL)
                return NULL;            /* none left */
    }
}

/* my_free: put block ap in the free list */
void my_free(void *ap)
{
    Header *bp, *p;

    bp = (Header *)ap - 1;              /* point to block header */
    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;                      /* freed block at start or end of arena */

    if (bp + bp->s.size == p->s.ptr) {  /* join to upper neighbour */
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {          /* join to lower neighbour */
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

/* show: print the free list as (offset, size) in header units */
void show(const char *title)
{
    printf("%-22s free:", title);
    if (freep != NULL) {
        Header *p = base.s.ptr;
        do {
            if (p != &base)
                printf(" [%d+%u]", (int)(p - arena), p->s.size);
            p = p->s.ptr;
        } while (p != base.s.ptr);
    }
    printf("   arena used: %u\n", arena_used);
}

int main(void)
{
    printf("sizeof(Header) = %zu\n", sizeof(Header));
    char *a = my_malloc(10);            /* 10 bytes -> 2 + 1 units */
    show("after malloc(10):");
    char *b = my_malloc(30);
    show("after malloc(30):");
    char *c = my_malloc(4);
    show("after malloc(4):");
    my_free(b);
    show("after free(b):");
    my_free(a);
    show("after free(a):");
    my_free(c);
    show("after free(c):");
    char *d = my_malloc(60);
    show("after malloc(60):");
    printf("d is at unit %d\n", (int)((Header *)d - 1 - arena));
    return 0;
}
```

Это сложная программа, и лучший способ её понять — пройти по шагам. Нажмите **Debug**, раскройте `arena` и `base` в разделе **Global & static**. Следите за выводом `show`:

1. Первый `malloc(10)` находит пустой список и вызывает `morecore`. Тот «берёт у системы» 8 единиц и через `my_free` кладёт их в список. От конца этого блока отрезаются 3 единицы: 1 на заголовок и 2 на 10 байт.
2. `malloc(30)` — это 4 + 1 = 5 единиц, ровно столько, сколько осталось. Блок целиком уходит из списка, и список становится пустым. Следующий `malloc(4)` уже не находит места, и `morecore` берёт у «системы» ещё 8 единиц (смещение 8).
3. `free(b)` возвращает блок в список, и свободные куски `[0+5]` и `[8+6]` лежат по возрастанию адресов. После `free(a)` и `free(c)` соседние блоки **сливаются**, и в конце в списке снова один блок `[0+16]`. Поэтому `malloc(60)` помещается без новых запросов к «системе».

### Ключевые приёмы

- **`nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1`** — округление размера вверх до целого числа заголовков, плюс один заголовок для самого блока.
- **Отрезание от конца блока** избавляет от правки указателей: заголовок свободной части остаётся на месте, меняется только его размер.
- **`base`** — вырожденный блок нулевого размера. С него начинается кольцо, поэтому пустой список не нужно обрабатывать отдельно.
- **`freep`** указывает на место, где поиск остановился в прошлый раз. Следующий поиск продолжается оттуда, и блоки используются равномернее. Кнут называет это *next fit*.
- **Приведение типов** здесь законно: память из арены рассматривается то как `Header`, то как байты пользователя. Это единственное место программы, где так обращаются с типами, и книга подчёркивает, что всё машинно-зависимое собрано в одном месте.

> [!EMBEDDED]
> Во встраиваемых системах обычный `malloc` часто запрещён (MISRA C, Barr Group). Память фрагментируется, а время выделения непредсказуемо. Вместо него используют статические массивы, **пулы блоков фиксированного размера** (выделение и освобождение за постоянное время, без фрагментации) или распределители из ОС реального времени, например `heap_1.c`…`heap_5.c` во FreeRTOS. Схема `heap_4` — почти дословно распределитель из этого раздела, с объединением соседних блоков.

```quiz
? Сколько единиц-заголовков займёт `my_malloc(20)` при `sizeof(Header) == 8`?
= 4
> (20 + 7) / 8 = 3 единицы данных и ещё 1 заголовок.

? Зачем в `union header` поле `Align x`, которое никогда не используется?
+ чтобы размер и выравнивание заголовка подходили для объекта любого типа
- чтобы хранить контрольную сумму
- оно нужно `free` для проверки
> `union` выравнивается по самому требовательному полю.

? Что делает `free`, если освобождаемый блок примыкает к свободному соседу?
+ сливает их в один блок
- ничего особенного
- возвращает блок «системе»
> Без слияния память раздробилась бы на мелкие куски.

? Почему `malloc` отрезает память от конца свободного блока, а не от начала?
+ тогда заголовок оставшейся свободной части не нужно перемещать и перецеплять указатели
- так быстрее работает `memcpy`
- конец блока всегда выровнен лучше
> Меняется только размер оставшегося блока.
```

## Упражнения

Во всех задачах основа — распределитель из этого урока.

````task
id: kr-ex-8-6
title: Упражнение 8-6. calloc
---
Стандартная `calloc(n, size)` возвращает указатель на `n` объектов размера `size`, причём память **обнулена**. Напишите `my_calloc` через `my_malloc`. Не забудьте случай, когда `n * size` переполняет `unsigned`: тогда нужно вернуть `NULL`.

Проверочная программа «пачкает» память, освобождает её и снова выделяет через `my_calloc`.
---starter
#include <stdio.h>
#include <string.h>
#include <limits.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

void my_free(void *ap)
{
    Header *bp = (Header *)ap - 1, *p;

    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

void *my_calloc(unsigned n, unsigned size)
{

}

int main(void)
{
    unsigned char *junk = my_malloc(40);
    memset(junk, 0xAB, 40);
    my_free(junk);

    int *v = my_calloc(10, sizeof(int));
    int sum = 0;
    for (int i = 0; i < 10; i++)
        sum += v[i];
    printf("calloc(10, int): %s, sum = %d\n", v ? "ok" : "NULL", sum);
    printf("same memory reused: %d\n", (void *)v == (void *)junk);
    printf("overflow: %s\n", my_calloc(UINT_MAX / 2, 4) == NULL ? "NULL" : "not NULL");
    printf("too big: %s\n", my_calloc(1000, 100) == NULL ? "NULL" : "not NULL");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <limits.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

void my_free(void *ap)
{
    Header *bp = (Header *)ap - 1, *p;

    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

/* my_calloc: allocate zeroed space for n objects of the given size */
void *my_calloc(unsigned n, unsigned size)
{
    unsigned char *p;

    if (size != 0 && n > UINT_MAX / size)       /* n * size would overflow */
        return NULL;
    if ((p = my_malloc(n * size)) != NULL)
        for (unsigned i = 0; i < n * size; i++)
            p[i] = 0;
    return p;
}

int main(void)
{
    unsigned char *junk = my_malloc(40);
    memset(junk, 0xAB, 40);
    my_free(junk);

    int *v = my_calloc(10, sizeof(int));
    int sum = 0;
    for (int i = 0; i < 10; i++)
        sum += v[i];
    printf("calloc(10, int): %s, sum = %d\n", v ? "ok" : "NULL", sum);
    printf("same memory reused: %d\n", (void *)v == (void *)junk);
    printf("overflow: %s\n", my_calloc(UINT_MAX / 2, 4) == NULL ? "NULL" : "not NULL");
    printf("too big: %s\n", my_calloc(1000, 100) == NULL ? "NULL" : "not NULL");
    return 0;
}
---tests
stdout:
calloc(10, int): ok, sum = 0
same memory reused: 1
overflow: NULL
too big: NULL
---hint
Проверка переполнения: `n * size` переполняется ровно тогда, когда `size != 0 && n > UINT_MAX / size`. Делайте её до умножения.
````

````task
id: kr-ex-8-7
title: Упражнение 8-7. Проверки в malloc и free
---
`my_malloc` принимает запрос любого размера без проверки, а `my_free` верит, что блок действительно выделен ею и что размер в заголовке правильный. Добавьте проверки, которые легко сделать:

- `my_malloc(0)` возвращает `NULL`. Запрос больше `MAXBYTES` байт — тоже `NULL`, и в «систему» за памятью не ходим;
- `my_free(NULL)` ничего не делает;
- `my_free(p)` для указателя **вне арены**, с размером блока 0 или с блоком, выходящим за конец использованной арены, печатает `free: bad pointer` и ничего не делает.
---starter
#include <stdio.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
#define MAXBYTES (ARENA_UNITS * sizeof(Header) / 2)
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

void my_free(void *ap)
{
    Header *bp = (Header *)ap - 1, *p;

    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

int main(void)
{
    static int not_from_malloc[4];
    char *a = my_malloc(16);

    printf("malloc(0): %s\n", my_malloc(0) ? "block" : "NULL");
    printf("malloc(huge): %s, arena used %u\n", my_malloc(100000) ? "block" : "NULL", arena_used);
    my_free(NULL);
    my_free(not_from_malloc);
    ((Header *)a - 1)->s.size = 0;          /* corrupt the header */
    my_free(a);
    ((Header *)a - 1)->s.size = 3;          /* repair it */
    my_free(a);
    printf("after a valid free, malloc(16) reuses it: %d\n", my_malloc(16) == (void *)a);
    return 0;
}
---solution
#include <stdio.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
#define MAXBYTES (ARENA_UNITS * sizeof(Header) / 2)
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);
static void link_free(Header *bp);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    link_free(up);
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits;

    if (nbytes == 0 || nbytes > MAXBYTES)
        return NULL;
    nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;
    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

/* link_free: insert block bp into the free list (no checks) */
static void link_free(Header *bp)
{
    Header *p;

    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

/* my_free: check the block, then put it on the free list */
void my_free(void *ap)
{
    Header *bp;

    if (ap == NULL)
        return;
    bp = (Header *)ap - 1;
    if (bp < arena || bp >= arena + arena_used ||
        bp->s.size == 0 || bp->s.size > (unsigned)(arena + arena_used - bp)) {
        printf("free: bad pointer\n");
        return;
    }
    link_free(bp);
}

int main(void)
{
    static int not_from_malloc[4];
    char *a = my_malloc(16);

    printf("malloc(0): %s\n", my_malloc(0) ? "block" : "NULL");
    printf("malloc(huge): %s, arena used %u\n", my_malloc(100000) ? "block" : "NULL", arena_used);
    my_free(NULL);
    my_free(not_from_malloc);
    ((Header *)a - 1)->s.size = 0;          /* corrupt the header */
    my_free(a);
    ((Header *)a - 1)->s.size = 3;          /* repair it */
    my_free(a);
    printf("after a valid free, malloc(16) reuses it: %d\n", my_malloc(16) == (void *)a);
    return 0;
}
---tests
stdout:
malloc(0): NULL
malloc(huge): NULL, arena used 8
free: bad pointer
free: bad pointer
after a valid free, malloc(16) reuses it: 1
---hint
Сравнивать указатель с границами арены законно: `bp < arena || bp >= arena + arena_used`. Это указатели на один и тот же массив.
---hint
Внимание: `morecore` тоже вызывает `my_free`, и свежий блок проходит проверки. Удобнее вынести вставку в список в отдельную функцию без проверок, а в `my_free` оставить проверки и её вызов.
````

````task
id: kr-ex-8-8
title: Упражнение 8-8. bfree
---
Напишите функцию `bfree(p, n)`, которая отдаёт в список свободных блоков **произвольный** кусок памяти `p` из `n` байтов. Например, статический массив, который программе больше не нужен. После этого `my_malloc` может выдавать память из этого куска.

Учтите, что:

- адрес `p` может быть не выровнен по `Header`. Сдвиньте его вверх до ближайшей границы и уменьшите `n` на столько же;
- кусок должен вмещать хотя бы два заголовка (один под заголовок блока и минимум одну единицу данных). Иначе `bfree` ничего не делает и возвращает 0;
- `bfree` возвращает число единиц-заголовков, добавленных в список.

Проверочная программа отдаёт в распределитель статический буфер и проверяет, что `my_malloc` берёт память из него, не трогая арену.
---starter
#include <stdio.h>
#include <stdint.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

void my_free(void *ap)
{
    Header *bp = (Header *)ap - 1, *p;

    if (freep == NULL) {                    /* the list may not exist yet */
        base.s.ptr = freep = &base;
        base.s.size = 0;
    }
    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

/* bfree: free an arbitrary block p of n bytes; return the number of units added */
unsigned bfree(void *p, unsigned n)
{

}

static char buffer[100];

int main(void)
{
    printf("tiny block: %u units\n", bfree(buffer, 10));
    unsigned units = bfree(buffer + 1, sizeof buffer - 1);  /* deliberately misaligned */
    printf("added %u units\n", units);

    char *x = my_malloc(20);
    char *y = my_malloc(30);
    printf("x in buffer: %d\n", x >= buffer && x < buffer + sizeof buffer);
    printf("y in buffer: %d\n", y >= buffer && y < buffer + sizeof buffer);
    printf("arena used: %u\n", arena_used);
    char *z = my_malloc(50);                /* does not fit any more */
    printf("z in arena: %d, arena used: %u\n", z >= (char *)arena && z < (char *)(arena + ARENA_UNITS), arena_used);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef long Align;
union header { struct { union header *ptr; unsigned size; } s; Align x; };
typedef union header Header;

#define NALLOC 8
#define ARENA_UNITS 256
static Header arena[ARENA_UNITS];
static unsigned arena_used = 0;
static Header base;
static Header *freep = NULL;

static Header *my_sbrk(unsigned nunits)
{
    if (arena_used + nunits > ARENA_UNITS)
        return NULL;
    arena_used += nunits;
    return arena + arena_used - nunits;
}

void my_free(void *ap);

static Header *morecore(unsigned nu)
{
    Header *up;
    if (nu < NALLOC)
        nu = NALLOC;
    if ((up = my_sbrk(nu)) == NULL)
        return NULL;
    up->s.size = nu;
    my_free((void *)(up + 1));
    return freep;
}

void *my_malloc(unsigned nbytes)
{
    Header *p, *prevp;
    unsigned nunits = (nbytes + sizeof(Header) - 1) / sizeof(Header) + 1;

    if ((prevp = freep) == NULL) {
        base.s.ptr = freep = prevp = &base;
        base.s.size = 0;
    }
    for (p = prevp->s.ptr; ; prevp = p, p = p->s.ptr) {
        if (p->s.size >= nunits) {
            if (p->s.size == nunits)
                prevp->s.ptr = p->s.ptr;
            else {
                p->s.size -= nunits;
                p += p->s.size;
                p->s.size = nunits;
            }
            freep = prevp;
            return (void *)(p + 1);
        }
        if (p == freep)
            if ((p = morecore(nunits)) == NULL)
                return NULL;
    }
}

void my_free(void *ap)
{
    Header *bp = (Header *)ap - 1, *p;

    if (freep == NULL) {                    /* the list may not exist yet */
        base.s.ptr = freep = &base;
        base.s.size = 0;
    }
    for (p = freep; !(bp > p && bp < p->s.ptr); p = p->s.ptr)
        if (p >= p->s.ptr && (bp > p || bp < p->s.ptr))
            break;
    if (bp + bp->s.size == p->s.ptr) {
        bp->s.size += p->s.ptr->s.size;
        bp->s.ptr = p->s.ptr->s.ptr;
    } else
        bp->s.ptr = p->s.ptr;
    if (p + p->s.size == bp) {
        p->s.size += bp->s.size;
        p->s.ptr = bp->s.ptr;
    } else
        p->s.ptr = bp;
    freep = p;
}

/* bfree: free an arbitrary block p of n bytes; return the number of units added */
unsigned bfree(void *p, unsigned n)
{
    uintptr_t addr = (uintptr_t)p;
    uintptr_t aligned = (addr + sizeof(Header) - 1) / sizeof(Header) * sizeof(Header);
    unsigned skip = (unsigned)(aligned - addr);
    unsigned units;
    Header *hp;

    if (n < skip)
        return 0;
    units = (n - skip) / sizeof(Header);
    if (units < 2)                          /* header + at least one unit */
        return 0;
    hp = (Header *)aligned;
    hp->s.size = units;
    my_free((void *)(hp + 1));
    return units;
}

static char buffer[100];

int main(void)
{
    printf("tiny block: %u units\n", bfree(buffer, 10));
    unsigned units = bfree(buffer + 1, sizeof buffer - 1);  /* deliberately misaligned */
    printf("added %u units\n", units);

    char *x = my_malloc(20);
    char *y = my_malloc(30);
    printf("x in buffer: %d\n", x >= buffer && x < buffer + sizeof buffer);
    printf("y in buffer: %d\n", y >= buffer && y < buffer + sizeof buffer);
    printf("arena used: %u\n", arena_used);
    char *z = my_malloc(50);                /* does not fit any more */
    printf("z in arena: %d, arena used: %u\n", z >= (char *)arena && z < (char *)(arena + ARENA_UNITS), arena_used);
    return 0;
}
---tests
stdout:
tiny block: 0 units
added 11 units
x in buffer: 1
y in buffer: 1
arena used: 0
z in arena: 1, arena used: 8
---hint
Выровненный адрес — ближайший сверху, кратный `sizeof(Header)`: `(addr + sizeof(Header) - 1) / sizeof(Header) * sizeof(Header)`. Для арифметики с адресом приведите указатель к `uintptr_t` из `<stdint.h>`.
---hint
Запишите размер в единицах в заголовок и вызовите `my_free` для адреса **после** заголовка — так же, как это делает `morecore`.
````
