---
id: kr-weak-3
title: calloc и bfree
summary: Разбор решений упражнений 8-6 и 8-8. calloc умножает n на size без проверки, и произведение переполняется — память выделяется меньше, чем нужно. Частая «проверка» переполнения тоже ошибочна. bfree, вызванная до первого malloc, разыменовывает пустой список.
sources: K&R 2nd ed., гл. 8.7, упр. 8-6, 8-8; Керниган, Ритчи (2001), гл. 8.7; Тондо, Гимпел «The C Answer Book», 2nd ed., упр. 8-6 (с. 199), упр. 8-8 (с. 202); стандарт C11 (n1570), 6.2.5 п. 9 (беззнаковая арифметика по модулю)
---

Ошибки в распределителе памяти опаснее остальных: программа не падает сразу, а портит чужие данные, и ломается потом и в другом месте. Распределитель — из [урока 8.4 трека](#/l/kr-8-4).

## Упражнение 8-6: calloc

Условие: `calloc(n, size)` выделяет память под `n` объектов размера `size` и заполняет её нулями. Решение книги: `nb = n * size`, затем `malloc(nb)` и цикл, который пишет `nb` нулей.

### Слабое место: произведение переполняется

`n` и `size` — `unsigned`. В учебнике `unsigned` 32-битный, и произведение берётся **по модулю 2³²**: лишние старшие биты просто отбрасываются, без ошибки и предупреждения.

```c
#include <stdio.h>

int main(void)
{
    unsigned n = 65536, size = 65537;   /* 4295032832 bytes are needed */
    unsigned nb = n * size;

    printf("asked for %u bytes\n", nb);
    return 0;
}
```

Программе нужно больше 4 ГБ, а `calloc` попросит у `malloc` 65536 байт — и получит их. Вызывающий будет считать, что у него `n` объектов, и запишет за конец выделенного блока. Это не учебная выдумка: такая ошибка в `calloc` и похожих функциях находилась в настоящих библиотеках, и через неё портили память специально подобранным размером.

### Правильная проверка

Переполнение надо поймать **до** умножения: `n * size` не помещается в `unsigned`, если `size != 0 && n > UINT_MAX / size`. Деление здесь не может переполниться.

Частая ошибка — проверять результат: «если произведение меньше множителя, было переполнение». Для сложения беззнаковых это верно (`a + b < a` ровно тогда, когда сумма переполнилась), а для умножения — нет:

```c
#include <stdio.h>

int main(void)
{
    unsigned a = 65537, b = 65537;
    unsigned r = a * b;                 /* 4295098369 does not fit */

    printf("r = %u, r < a: %d\n", r, r < a);
    return 0;
}
```

Произведение переполнилось, но остаток `131073` больше обоих множителей, и «проверка» молчит.

## Упражнение 8-8: bfree

Условие: `bfree(p, n)` отдаёт в список свободных блоков произвольный кусок памяти — например, статический массив. Решение книги: если `n < sizeof(Header)`, вернуть 0; иначе записать в начало куска заголовок с размером `n / sizeof(Header)` и вызвать `free` для адреса после заголовка.

### Слабое место 1: вызов до первого malloc

Список свободных блоков создаётся при первом вызове `malloc`: до этого `freep` равен `NULL`. `free` в K&R начинает обход с `freep` и сразу читает `p->s.ptr`. Если программа отдала статический массив **раньше**, чем что-то выделила, — а для `bfree` это естественный порядок, — `free` разыменует `NULL`.

### Слабое место 2: выравнивание и размер

- Адрес статического массива `char` не обязан быть выровнен по `Header`. Заголовок по невыровненному адресу на x86 сработает, хотя и медленнее, а на многих других процессорах (ARM Cortex-M0, старые SPARC) вызовет аварию. Адрес нужно сдвинуть вверх до границы и уменьшить `n` на сдвиг.
- Проверка `n < sizeof(Header)` пропускает кусок ровно в один `Header`: получится блок из одного заголовка без места для данных. Нужно минимум **две** единицы.

Своё решение со всеми этими проверками вы уже писали в [упражнении 8-8](#/l/kr-8-4). Здесь задача — найти и исправить их в чужом коде.

```quiz
? `unsigned` 32-битный. Чему равно `65536u * 65536u`?
- 4294967296
+ 0
- программа падает с ошибкой переполнения
> 2³² по модулю 2³² — ноль. Беззнаковая арифметика в Си не переполняется с ошибкой, а «заворачивается».
? Какая проверка надёжно ловит переполнение `n * size` для `unsigned`?
- `n * size < n`
- `n * size < size`
+ `size != 0 && n > UINT_MAX / size`
> Первые две проверяют уже испорченный результат и пропускают, например, 65537 × 65537.
? Почему `bfree` до первого `malloc` опасна в решении книги?
+ список свободных блоков ещё не создан, `freep` равен `NULL`, и `free` его разыменует
- статический массив нельзя освобождать
- `bfree` возвращает 0
```

## Задачи

````task
id: kr-weak-ex-5
title: Контрпример для calloc
---
`book_bytes` считает, сколько байтов `calloc` из книги попросит у `malloc`: просто `n * size`. Подберите такие `n` и `size`, чтобы `calloc` попросила **меньше**, чем нужно на самом деле.

Правится только строка с `n` и `size`. Программа проверяет, «завернулось» ли произведение, и печатает `weak spot found`, если контрпример работает.
---starter
#include <stdio.h>

/* book_bytes: what the book's calloc passes to malloc */
unsigned book_bytes(unsigned n, unsigned size)
{
    return n * size;
}

int main(void)
{
    unsigned n = 10, size = 4;          /* put your counterexample here */
    unsigned nb = book_bytes(n, size);

    /* the true product fits only if dividing it back gives size again */
    int wrapped = n != 0 && nb / n != size;

    printf("product wrapped: %s\n", wrapped ? "yes" : "no");
    printf("%s\n", wrapped ? "weak spot found" : "not yet");
    return 0;
}
---solution
#include <stdio.h>

/* book_bytes: what the book's calloc passes to malloc */
unsigned book_bytes(unsigned n, unsigned size)
{
    return n * size;
}

int main(void)
{
    unsigned n = 65536, size = 65537;   /* put your counterexample here */
    unsigned nb = book_bytes(n, size);

    /* the true product fits only if dividing it back gives size again */
    int wrapped = n != 0 && nb / n != size;

    printf("product wrapped: %s\n", wrapped ? "yes" : "no");
    printf("%s\n", wrapped ? "weak spot found" : "not yet");
    return 0;
}
---tests
stdout:
product wrapped: yes
weak spot found
---hint
`unsigned` здесь 32-битный: произведение должно быть не меньше 2³² = 4294967296. Например, оба множителя около 65536.
````

````task
id: kr-weak-ex-6
title: Проверка переполнения умножения
---
`mul_size(n, size, &bytes)` должна записать в `bytes` произведение и вернуть 1, а если произведение не помещается в `unsigned` — вернуть 0. В заготовке стоит частая ошибочная проверка «произведение меньше множителя». Найдите, где она ошибается, и замените на правильную.

Программа читает пары `n size` до конца ввода и для каждой печатает число байтов или `overflow`. `unsigned` 32-битный, наибольшее значение — `4294967295`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

/* mul_size: bytes = n * size; 0 if the product does not fit */
int mul_size(unsigned n, unsigned size, unsigned *bytes)
{
    unsigned r = n * size;

    if (n != 0 && size != 0 && (r < n || r < size))
        return 0;
    *bytes = r;
    return 1;
}

int main(void)
{
    char a[32], b[32];
    unsigned bytes;

    while (scanf("%31s %31s", a, b) == 2) {
        unsigned n = (unsigned)strtoul(a, NULL, 10);
        unsigned size = (unsigned)strtoul(b, NULL, 10);
        if (mul_size(n, size, &bytes))
            printf("%u x %u = %u\n", n, size, bytes);
        else
            printf("%u x %u: overflow\n", n, size);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

/* mul_size: bytes = n * size; 0 if the product does not fit */
int mul_size(unsigned n, unsigned size, unsigned *bytes)
{
    if (size != 0 && n > UINT_MAX / size)
        return 0;
    *bytes = n * size;
    return 1;
}

int main(void)
{
    char a[32], b[32];
    unsigned bytes;

    while (scanf("%31s %31s", a, b) == 2) {
        unsigned n = (unsigned)strtoul(a, NULL, 10);
        unsigned size = (unsigned)strtoul(b, NULL, 10);
        if (mul_size(n, size, &bytes))
            printf("%u x %u = %u\n", n, size, bytes);
        else
            printf("%u x %u: overflow\n", n, size);
    }
    return 0;
}
---tests
stdin: 10 4\n65536 65536
stdout:
10 x 4 = 40
65536 x 65536: overflow
===
stdin: 65537 65537\n65535 65537\n65536 65537
stdout:
65537 x 65537: overflow
65535 x 65537 = 4294967295
65536 x 65537: overflow
===
stdin: 0 4294967295\n4294967295 0\n4294967295 1\n1 4294967295
stdout:
0 x 4294967295 = 0
4294967295 x 0 = 0
4294967295 x 1 = 4294967295
1 x 4294967295 = 4294967295
===
stdin: 2147483648 2\n2147483647 2\n3 1431655765\n3 1431655766
stdout:
2147483648 x 2: overflow
2147483647 x 2 = 4294967294
3 x 1431655765 = 4294967295
3 x 1431655766: overflow
---rules
forbid /r\s*<\s*n|r\s*<\s*size/ Проверка «произведение меньше множителя» не ловит переполнение умножения.
---hint
Попробуйте `65537 65537`: произведение переполнилось, но остаток больше обоих множителей.
---hint
Проверяйте до умножения: при `size != 0` произведение помещается, только если `n <= UINT_MAX / size`.
````

````task
id: kr-weak-ex-7
title: bfree до первого malloc
---
Распределитель — как в K&R, `bfree` — как в книге ответов. Программа отдаёт распределителю статический массив **до** первого вызова `my_malloc`, и `my_free` разыменовывает пустой список.

Исправьте `bfree` (остальные функции распределителя не меняйте):

- если список свободных блоков ещё не создан (`freep == NULL`), создайте его так же, как это делает `my_malloc`;
- сдвиньте адрес вверх до ближайшего кратного `sizeof(Header)` и уменьшите `n` на сдвиг;
- если после этого кусок меньше двух единиц `Header`, ничего не делайте и верните 0;
- иначе верните число единиц, отданных в список.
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

/* my_free: as in K&R, it expects the free list to exist */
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

/* bfree: give an arbitrary block p of n bytes to the free list */
unsigned bfree(void *p, unsigned n)
{
    Header *hp;

    if (n < sizeof(Header))
        return 0;
    hp = (Header *)p;
    hp->s.size = n / sizeof(Header);
    my_free((void *)(hp + 1));
    return hp->s.size;
}

static char buffer[100];

int main(void)
{
    printf("one header: %u units\n", bfree(buffer, sizeof(Header)));
    printf("added %u units\n", bfree(buffer + 1, sizeof buffer - 1));

    char *x = my_malloc(20);
    char *y = my_malloc(30);
    printf("x in buffer: %d, aligned: %d\n", x >= buffer && x < buffer + sizeof buffer,
           (uintptr_t)x % sizeof(Header) == 0);
    printf("y in buffer: %d, aligned: %d\n", y >= buffer && y < buffer + sizeof buffer,
           (uintptr_t)y % sizeof(Header) == 0);
    printf("arena used: %u\n", arena_used);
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

/* my_free: as in K&R, it expects the free list to exist */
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

/* bfree: give an arbitrary block p of n bytes to the free list;
   returns the number of Header units added, 0 if the block is too small */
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
    if (units < 2)                      /* a header and at least one unit */
        return 0;
    if (freep == NULL) {                /* no malloc yet: create the list */
        base.s.ptr = freep = &base;
        base.s.size = 0;
    }
    hp = (Header *)aligned;
    hp->s.size = units;
    my_free((void *)(hp + 1));
    return units;
}

static char buffer[100];

int main(void)
{
    printf("one header: %u units\n", bfree(buffer, sizeof(Header)));
    printf("added %u units\n", bfree(buffer + 1, sizeof buffer - 1));

    char *x = my_malloc(20);
    char *y = my_malloc(30);
    printf("x in buffer: %d, aligned: %d\n", x >= buffer && x < buffer + sizeof buffer,
           (uintptr_t)x % sizeof(Header) == 0);
    printf("y in buffer: %d, aligned: %d\n", y >= buffer && y < buffer + sizeof buffer,
           (uintptr_t)y % sizeof(Header) == 0);
    printf("arena used: %u\n", arena_used);
    return 0;
}
---tests
stdout:
one header: 0 units
added 11 units
x in buffer: 1, aligned: 1
y in buffer: 1, aligned: 1
arena used: 0
---hint
Начните с создания списка: те же три строки, что в начале `my_malloc`. Без них `my_free` читает `freep->s.ptr` при `freep == NULL`.
---hint
Выровненный адрес: `(addr + sizeof(Header) - 1) / sizeof(Header) * sizeof(Header)`, где `addr` — `(uintptr_t)p`. Единиц после сдвига: `(n - skip) / sizeof(Header)`, и их должно быть не меньше двух.
````
