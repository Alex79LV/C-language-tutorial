---
id: des-2-3
title: Наследование и полиморфизм
summary: Базовая структура первым полем, приведение к базе и обратно, общие функции для всех наследников, таблица виртуальных функций, вызов через таблицу, абстрактная база, вызов функции базы из наследника, цепочка уничтожения, чем платят за полиморфизм.
sources: Amini K. «Extreme C» (2019), гл. 8 («Inheritance and Polymorphism»); Schreiner A. «Object-Oriented Programming with ANSI-C» (1993), гл. 2 («Dynamic Linkage») и гл. 4 («Inheritance»); «Design Patterns for Embedded Systems in C», гл. 1.2 («OO or Structured – It's Your Choice»)
---

## База первым полем

Стандарт Си гарантирует: указатель на структуру, приведённый к типу её **первого поля**, указывает на это поле (C11 6.7.2.1). Значит, если положить «базовую» структуру первым полем «наследника», указатель на наследника можно передать любой функции базы:

```c
#include <stdio.h>

typedef struct {
    const char *name;
    int x, y;
} shape_t;

typedef struct {
    shape_t base;                       /* must be the first field */
    int w, h;
} rect_t;

typedef struct {
    shape_t base;
    int r;
} circle_t;

/* Works for every "subclass": it only touches the base part. */
static void shape_move(shape_t *s, int dx, int dy)
{
    s->x += dx;
    s->y += dy;
}

static void shape_print(const shape_t *s)
{
    printf("%s at (%d,%d)\n", s->name, s->x, s->y);
}

int main(void)
{
    rect_t r = { { "rect", 0, 0 }, 4, 3 };
    circle_t c = { { "circle", 5, 5 }, 2 };

    shape_move(&r.base, 2, 1);          /* or (shape_t *)&r: the same address */
    shape_move((shape_t *)&c, -1, 0);
    shape_print(&r.base);
    shape_print((shape_t *)&c);
    printf("same address: %d\n", (void *)&r == (void *)&r.base);
    return 0;
}
```

Приведение **к базе** безопасно всегда. Обратно — от `shape_t *` к `rect_t *` — только если объект **действительно** прямоугольник; иначе чтение `w` и `h` — неопределённое поведение. Как узнать, кто перед нами, — следующий раздел.

## Таблица виртуальных функций

Площадь у прямоугольника и треугольника считается по-разному, а вызывать её хочется одинаково: `shape_area(s)`. Для этого каждый объект несёт указатель на **таблицу функций своего вида** (*vtable*). Общая функция просто вызывает нужную из таблицы:

```c
#include <stdio.h>

typedef struct shape shape_t;

typedef struct {
    const char *kind;
    long (*area)(const shape_t *self);
    long (*perimeter)(const shape_t *self);
} shape_vtable_t;

struct shape {
    const shape_vtable_t *vt;           /* one table per kind, shared by all objects of the kind */
};

/* The "virtual" calls: the same code for every kind. */
static long shape_area(const shape_t *s)      { return s->vt->area(s); }
static long shape_perimeter(const shape_t *s) { return s->vt->perimeter(s); }

/* --- rectangle */
typedef struct {
    shape_t base;
    long w, h;
} rect_t;

static long rect_area(const shape_t *s)
{
    const rect_t *r = (const rect_t *)s;      /* safe: only rect_vt points here */

    return r->w * r->h;
}

static long rect_perimeter(const shape_t *s)
{
    const rect_t *r = (const rect_t *)s;

    return 2 * (r->w + r->h);
}

static const shape_vtable_t rect_vt = { "rect", rect_area, rect_perimeter };

/* --- square: a rectangle with its own name */
static const shape_vtable_t square_vt = { "square", rect_area, rect_perimeter };

static void rect_init(rect_t *r, long w, long h)
{
    r->base.vt = &rect_vt;
    r->w = w;
    r->h = h;
}

static void square_init(rect_t *r, long side)
{
    rect_init(r, side, side);           /* the base initialization first */
    r->base.vt = &square_vt;            /* then the kind is changed */
}

int main(void)
{
    rect_t a, b;
    shape_t *all[2];

    rect_init(&a, 4, 3);
    square_init(&b, 5);
    all[0] = &a.base;
    all[1] = &b.base;
    for (int i = 0; i < 2; i++) {
        printf("%-6s area %3ld, perimeter %3ld\n", all[i]->vt->kind, shape_area(all[i]), shape_perimeter(all[i]));
    }
    return 0;
}
```

Что здесь произошло:

- `shape_area` не знает о прямоугольниках — новые виды добавляются без её изменения;
- таблица одна на **вид**, а не на объект: объект хранит лишь указатель на неё;
- квадрат **унаследовал** функции прямоугольника, заменив только имя. Захоти он свою функцию — подставил бы её в свою таблицу (*переопределение*).

Именно так компилятор C++ реализует виртуальные функции.

## Абстрактная база

У «фигуры вообще» нет площади: `shape_t` сам по себе не создают, это **абстрактная** база. В Си это договор: функции создания у базы нет, только у наследников, а таблица наследника обязана заполнить все поля. Проверку можно поставить в инициализацию: `assert(vt->area != NULL)`.

## Уничтожение по цепочке

Если наследник владеет ресурсами, у таблицы появляется `destroy`. Функция наследника освобождает **своё**, потом вызывает уничтожение базы — в порядке, обратном созданию:

```c norun
static void thermo_destroy(device_t *d)
{
    thermo_t *t = (thermo_t *)d;

    free(t->table);                     /* the derived part first */
    sensor_destroy_part(&t->base);      /* then the base part, which frees its own fields */
}
```

## Чем платят

- Вызов через таблицу — лишнее чтение памяти и непрямой переход: компилятор не может встроить функцию.
- Приведения типов отключают проверки компилятора: ошибка в таблице — неопределённое поведение.
- Код труднее читать: по вызову `s->vt->area(s)` не видно, какая функция выполнится.

Поэтому полиморфизм берут, когда видов действительно много и они добавляются: драйверы устройств, фигуры редактора, узлы синтаксического дерева. Для двух-трёх видов, которые не меняются, честный `switch` по полю `kind` проще. MISRA C запрещает приведения между указателями на разные типы структур (правило 11.3) — в прошивках по MISRA полиморфизм строят на таблицах функций с параметром `void *`.

```quiz
? Почему базовую структуру кладут первым полем?
+ указатель на наследника можно привести к указателю на базу
- так меньше памяти
- иначе не скомпилируется

? Сколько таблиц виртуальных функций у тысячи прямоугольников?
= 1

? Когда безопасно привести shape_t * к rect_t *?
+ когда объект на самом деле прямоугольник
- всегда
- никогда

? В каком порядке освобождают части при уничтожении наследника?
+ сначала своё, потом часть базы
- сначала базу, потом своё
- порядок не важен
```

## Упражнения

````task
id: des-ex-2-5
title: Упражнение D2-5. Новый вид фигуры
---
Иерархия фигур готова: прямоугольник и квадрат. Добавьте **прямоугольный треугольник** с катетами `a` и `b`, не меняя общий код:

- `void triangle_init(triangle_t *t, long a, long b)`;
- площадь — `a · b / 2` (целочисленно);
- масштаб `scale(k)` умножает катеты на `k`;
- вид — `"triangle"`.

Ввод: фигуры `rect w h`, `square s`, `tri a b`. Программа печатает все, общую площадь, затем всё увеличивает вдвое и печатает площадь снова.
---starter
#include <stdio.h>
#include <string.h>

typedef struct shape shape_t;

typedef struct {
    const char *kind;
    long (*area)(const shape_t *self);
    void (*scale)(shape_t *self, long k);
} shape_vtable_t;

struct shape {
    const shape_vtable_t *vt;
};

typedef struct {
    shape_t base;
    long w, h;
} rect_t;

static long rect_area(const shape_t *s)
{
    const rect_t *r = (const rect_t *)s;

    return r->w * r->h;
}

static void rect_scale(shape_t *s, long k)
{
    rect_t *r = (rect_t *)s;

    r->w *= k;
    r->h *= k;
}

static const shape_vtable_t rect_vt = { "rect", rect_area, rect_scale };
static const shape_vtable_t square_vt = { "square", rect_area, rect_scale };

static void rect_init(rect_t *r, long w, long h)
{
    r->base.vt = &rect_vt;
    r->w = w;
    r->h = h;
}

static void square_init(rect_t *r, long side)
{
    rect_init(r, side, side);
    r->base.vt = &square_vt;
}

/* ---- your triangle */
typedef struct {
    shape_t base;
    long a, b;
} triangle_t;

void triangle_init(triangle_t *t, long a, long b)
{
}

/* ---- the common code: do not change */
typedef union {
    shape_t base;
    rect_t rect;
    triangle_t triangle;
} any_shape_t;

int main(void)
{
    static any_shape_t store[10];       /* zeroed: a shape without a kind has vt == NULL */
    shape_t *all[10];
    char kind[8];
    long x, y = 0;
    int n = 0;

    while (n < 10 && scanf("%7s %ld", kind, &x) == 2) {
        if (strcmp(kind, "rect") == 0 && scanf("%ld", &y) == 1) {
            rect_init(&store[n].rect, x, y);
        } else if (strcmp(kind, "tri") == 0 && scanf("%ld", &y) == 1) {
            triangle_init(&store[n].triangle, x, y);
        } else {
            square_init(&store[n].rect, x);
        }
        all[n] = &store[n].base;
        n++;
    }
    for (int pass = 0; pass < 2; pass++) {
        long total = 0;

        for (int i = 0; i < n; i++) {
            if (all[i]->vt == NULL) {
                printf("  (no kind)\n");
                continue;
            }
            printf("  %-8s %ld\n", all[i]->vt->kind, all[i]->vt->area(all[i]));
            total += all[i]->vt->area(all[i]);
            all[i]->vt->scale(all[i], 2);
        }
        printf("total %ld\n", total);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct shape shape_t;

typedef struct {
    const char *kind;
    long (*area)(const shape_t *self);
    void (*scale)(shape_t *self, long k);
} shape_vtable_t;

struct shape {
    const shape_vtable_t *vt;
};

typedef struct {
    shape_t base;
    long w, h;
} rect_t;

static long rect_area(const shape_t *s)
{
    const rect_t *r = (const rect_t *)s;

    return r->w * r->h;
}

static void rect_scale(shape_t *s, long k)
{
    rect_t *r = (rect_t *)s;

    r->w *= k;
    r->h *= k;
}

static const shape_vtable_t rect_vt = { "rect", rect_area, rect_scale };
static const shape_vtable_t square_vt = { "square", rect_area, rect_scale };

static void rect_init(rect_t *r, long w, long h)
{
    r->base.vt = &rect_vt;
    r->w = w;
    r->h = h;
}

static void square_init(rect_t *r, long side)
{
    rect_init(r, side, side);
    r->base.vt = &square_vt;
}

/* ---- your triangle */
typedef struct {
    shape_t base;
    long a, b;
} triangle_t;

static long triangle_area(const shape_t *s)
{
    const triangle_t *t = (const triangle_t *)s;

    return t->a * t->b / 2;
}

static void triangle_scale(shape_t *s, long k)
{
    triangle_t *t = (triangle_t *)s;

    t->a *= k;
    t->b *= k;
}

static const shape_vtable_t triangle_vt = { "triangle", triangle_area, triangle_scale };

void triangle_init(triangle_t *t, long a, long b)
{
    t->base.vt = &triangle_vt;
    t->a = a;
    t->b = b;
}

/* ---- the common code: do not change */
typedef union {
    shape_t base;
    rect_t rect;
    triangle_t triangle;
} any_shape_t;

int main(void)
{
    static any_shape_t store[10];       /* zeroed: a shape without a kind has vt == NULL */
    shape_t *all[10];
    char kind[8];
    long x, y = 0;
    int n = 0;

    while (n < 10 && scanf("%7s %ld", kind, &x) == 2) {
        if (strcmp(kind, "rect") == 0 && scanf("%ld", &y) == 1) {
            rect_init(&store[n].rect, x, y);
        } else if (strcmp(kind, "tri") == 0 && scanf("%ld", &y) == 1) {
            triangle_init(&store[n].triangle, x, y);
        } else {
            square_init(&store[n].rect, x);
        }
        all[n] = &store[n].base;
        n++;
    }
    for (int pass = 0; pass < 2; pass++) {
        long total = 0;

        for (int i = 0; i < n; i++) {
            if (all[i]->vt == NULL) {
                printf("  (no kind)\n");
                continue;
            }
            printf("  %-8s %ld\n", all[i]->vt->kind, all[i]->vt->area(all[i]));
            total += all[i]->vt->area(all[i]);
            all[i]->vt->scale(all[i], 2);
        }
        printf("total %ld\n", total);
    }
    return 0;
}
---rules
forbid /switch|strcmp\s*\(\s*all/ Общий код не меняется: вид определяет таблица, а не switch.
---tests
stdin: rect 4 3 tri 3 5 square 2
stdout:
  rect     12
  triangle 7
  square   4
total 23
  rect     48
  triangle 30
  square   16
total 94
===
stdin: tri 7 1
stdout:
  triangle 3
total 3
  triangle 14
total 14
---hint
Нужны две функции треугольника, его таблица `static const shape_vtable_t triangle_vt` и `triangle_init`, которая записывает в `base.vt` адрес этой таблицы.
````

````task
id: des-ex-2-6
title: Упражнение D2-6. Цепочка уничтожения
---
Три уровня: `device_t` (имя в куче), `sensor_t` (наследник device, массив последних показаний в куче) и `thermo_t` (наследник sensor, поправка и строка единиц в куче). Счётчик `live` считает живые блоки.

Device и sensor готовы. Напишите thermo:

- `thermo_t *thermo_new(const char *name, int offset)` — выделить объект, создать часть sensor (`sensor_init_part`), выделить строку `"C"`, поставить таблицу thermo; при ошибке — освободить всё полученное и вернуть `NULL`;
- `describe`: `thermo NAME: last L C, offset O`, где L — последнее показание **плюс поправка** (или `-` без показаний);
- `destroy`: освободить своё, затем `sensor_destroy_part`, затем сам объект.

Описание и уничтожение вызываются только через таблицу.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int live;                        /* live heap blocks */

static void *counted_malloc(size_t n) { void *p = malloc(n); live += (p != NULL); return p; }
static void counted_free(void *p)     { if (p != NULL) { live--; free(p); } }

typedef struct device device_t;

typedef struct {
    void (*describe)(const device_t *self);
    void (*destroy)(device_t *self);    /* frees the whole object */
} device_vtable_t;

struct device {
    const device_vtable_t *vt;
    char *name;
};

static int device_init_part(device_t *d, const char *name)
{
    d->name = counted_malloc(strlen(name) + 1);
    if (d->name == NULL) {
        return -1;
    }
    strcpy(d->name, name);
    return 0;
}

static void device_destroy_part(device_t *d)
{
    counted_free(d->name);
}

typedef struct {
    device_t base;
    int *readings;                      /* the last 4 */
    int count;
} sensor_t;

static int sensor_init_part(sensor_t *s, const char *name)
{
    if (device_init_part(&s->base, name) != 0) {
        return -1;
    }
    s->readings = counted_malloc(4 * sizeof s->readings[0]);
    if (s->readings == NULL) {
        device_destroy_part(&s->base);
        return -1;
    }
    s->count = 0;
    return 0;
}

static void sensor_destroy_part(sensor_t *s)
{
    counted_free(s->readings);
    device_destroy_part(&s->base);
}

static void sensor_add(sensor_t *s, int value)
{
    if (s->count == 4) {
        memmove(s->readings, s->readings + 1, 3 * sizeof s->readings[0]);
        s->count = 3;
    }
    s->readings[s->count++] = value;
}

/* ---- your thermometer */
typedef struct {
    sensor_t base;
    int offset;
    char *units;
} thermo_t;

thermo_t *thermo_new(const char *name, int offset)
{
    return NULL;
}

int main(void)
{
    char name[16];
    int offset, v;
    thermo_t *t[4];
    int n = 0;

    while (n < 4 && scanf("%15s %d", name, &offset) == 2) {
        t[n] = thermo_new(name, offset);
        if (t[n] == NULL) {
            printf("cannot create %s\n", name);
            return 0;
        }
        while (scanf("%d", &v) == 1) {
            sensor_add(&t[n]->base, v);
        }
        scanf("%*c");                   /* skip the ';' between thermometers */
        n++;
    }
    printf("live blocks: %d\n", live);
    for (int i = 0; i < n; i++) {
        device_t *d = (device_t *)t[i];

        d->vt->describe(d);
        d->vt->destroy(d);
    }
    printf("live blocks: %d\n", live);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int live;                        /* live heap blocks */

static void *counted_malloc(size_t n) { void *p = malloc(n); live += (p != NULL); return p; }
static void counted_free(void *p)     { if (p != NULL) { live--; free(p); } }

typedef struct device device_t;

typedef struct {
    void (*describe)(const device_t *self);
    void (*destroy)(device_t *self);    /* frees the whole object */
} device_vtable_t;

struct device {
    const device_vtable_t *vt;
    char *name;
};

static int device_init_part(device_t *d, const char *name)
{
    d->name = counted_malloc(strlen(name) + 1);
    if (d->name == NULL) {
        return -1;
    }
    strcpy(d->name, name);
    return 0;
}

static void device_destroy_part(device_t *d)
{
    counted_free(d->name);
}

typedef struct {
    device_t base;
    int *readings;                      /* the last 4 */
    int count;
} sensor_t;

static int sensor_init_part(sensor_t *s, const char *name)
{
    if (device_init_part(&s->base, name) != 0) {
        return -1;
    }
    s->readings = counted_malloc(4 * sizeof s->readings[0]);
    if (s->readings == NULL) {
        device_destroy_part(&s->base);
        return -1;
    }
    s->count = 0;
    return 0;
}

static void sensor_destroy_part(sensor_t *s)
{
    counted_free(s->readings);
    device_destroy_part(&s->base);
}

static void sensor_add(sensor_t *s, int value)
{
    if (s->count == 4) {
        memmove(s->readings, s->readings + 1, 3 * sizeof s->readings[0]);
        s->count = 3;
    }
    s->readings[s->count++] = value;
}

/* ---- your thermometer */
typedef struct {
    sensor_t base;
    int offset;
    char *units;
} thermo_t;

static void thermo_describe(const device_t *d)
{
    const thermo_t *t = (const thermo_t *)d;

    printf("thermo %s: last ", d->name);
    if (t->base.count == 0) {
        printf("-");
    } else {
        printf("%d", t->base.readings[t->base.count - 1] + t->offset);
    }
    printf(" %s, offset %d\n", t->units, t->offset);
}

static void thermo_destroy(device_t *d)
{
    thermo_t *t = (thermo_t *)d;

    counted_free(t->units);             /* own part first */
    sensor_destroy_part(&t->base);      /* then the base parts */
    counted_free(t);                    /* then the object itself */
}

static const device_vtable_t thermo_vt = { thermo_describe, thermo_destroy };

thermo_t *thermo_new(const char *name, int offset)
{
    thermo_t *t = counted_malloc(sizeof *t);

    if (t == NULL) {
        return NULL;
    }
    if (sensor_init_part(&t->base, name) != 0) {
        counted_free(t);
        return NULL;
    }
    t->units = counted_malloc(2);
    if (t->units == NULL) {
        sensor_destroy_part(&t->base);
        counted_free(t);
        return NULL;
    }
    strcpy(t->units, "C");
    t->offset = offset;
    t->base.base.vt = &thermo_vt;
    return t;
}

int main(void)
{
    char name[16];
    int offset, v;
    thermo_t *t[4];
    int n = 0;

    while (n < 4 && scanf("%15s %d", name, &offset) == 2) {
        t[n] = thermo_new(name, offset);
        if (t[n] == NULL) {
            printf("cannot create %s\n", name);
            return 0;
        }
        while (scanf("%d", &v) == 1) {
            sensor_add(&t[n]->base, v);
        }
        scanf("%*c");                   /* skip the ';' between thermometers */
        n++;
    }
    printf("live blocks: %d\n", live);
    for (int i = 0; i < n; i++) {
        device_t *d = (device_t *)t[i];

        d->vt->describe(d);
        d->vt->destroy(d);
    }
    printf("live blocks: %d\n", live);
    return 0;
}
---tests
stdin: hall -2 20 21 22 23 24 ; attic 1 ; cellar 0 5
stdout:
live blocks: 12
thermo hall: last 22 C, offset -2
thermo attic: last - C, offset 1
thermo cellar: last 5 C, offset 0
live blocks: 0
---hint
Порядок создания: объект, часть sensor (она сама создаст часть device), своя строка. Уничтожение — в обратном порядке. Таблица — `static const device_vtable_t` с двумя функциями, её адрес записывается в `t->base.base.vt`.
````
