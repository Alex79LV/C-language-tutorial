---
id: struct-pointers
title: Указатели на структуры
summary: Операция ->, изменение структуры в функции, const-указатель вместо копии, структура с указателями внутри, поверхностная копия, объект как параметр-контекст.
sources: Прата, гл. 14 («Pointers to Structures», «Using the Structure Address», «Structures or Pointer to Structures?», «Character Arrays or Character Pointers in a Structure»); Кочан, гл. 11 («Using Pointers and Structures»); King, гл. 17; Reek «Pointers on C», гл. 10
---

## Стрелка

Если функция должна изменить структуру, ей передают адрес:

```c debug
#include <stdio.h>

struct point {
    int x;
    int y;
};

void move(struct point *p, int dx, int dy)
{
    (*p).x += dx;               /* a member of the structure p points to */
    p->y += dy;                 /* the same thing, the usual form */
}

int main(void)
{
    struct point a = { 1, 2 };

    move(&a, 100, 50);
    printf("%d %d\n", a.x, a.y);
    return 0;
}
```

`p->y` — сокращение для `(*p).y`. Скобки в длинной записи нужны, потому что точка связывает сильнее звёздочки: `*p.y` читается как `*(p.y)`.

Правило простое:

- слева **структура** → точка: `a.x`;
- слева **указатель** → стрелка: `p->x`.

Если перепутать, компилятор подскажет:

```c error="compile"
#include <stdio.h>

struct point {
    int x;
    int y;
};

int main(void)
{
    struct point a = { 1, 2 };
    struct point *p = &a;

    printf("%d\n", p.x);        /* p is a pointer */
    return 0;
}
```

## const: посмотреть, но не трогать

Чтобы не копировать большую структуру, но и не позволить её испортить, передают указатель на `const`:

```c
#include <stdio.h>

struct sensor {
    char name[16];
    int samples[64];
    int count;
};

int average(const struct sensor *s)
{
    int sum = 0;

    if (s->count == 0) {
        return 0;
    }
    for (int i = 0; i < s->count; i++) {
        sum += s->samples[i];
    }
    return sum / s->count;
}

void add_sample(struct sensor *s, int value)
{
    if (s->count < 64) {
        s->samples[s->count] = value;
        s->count++;
    }
}

int main(void)
{
    struct sensor t = { .name = "oven" };

    add_sample(&t, 180);
    add_sample(&t, 190);
    add_sample(&t, 200);
    printf("%s: %d (%d bytes are not copied)\n", t.name, average(&t), (int)sizeof t);
    return 0;
}
```

По заголовку сразу видно, что функция делает: `const struct sensor *` — только смотрит, `struct sensor *` — меняет.

Так устроена большая часть программ на Си: структура хранит состояние, а функции получают её адрес первым параметром. Глобальные переменные при этом не нужны, и «датчиков» может быть сколько угодно.

> [!WARNING]
> Выражение `s->samples[i]` сначала берёт поле, потом индекс: `(s->samples)[i]`. А `&s->count` — адрес поля: `&(s->count)`. Стрелка и индекс связывают сильнее унарных операций.

## Указатель внутри структуры

Сравните два способа хранить имя:

```c norun
struct a { char name[20]; };            /* the text is inside */
struct b { const char *name; };         /* only an address is inside */
```

Во втором случае структура хранит **адрес**, а сам текст лежит где-то ещё. При копировании копируется адрес, и обе копии указывают на один и тот же текст:

```c debug
#include <stdio.h>

struct label {
    char *text;
    int size;
};

int main(void)
{
    char buffer[10] = "start";
    struct label a = { buffer, 12 };
    struct label b = a;             /* the pointer is copied, not the text */

    b.text[0] = 'S';
    b.size = 20;
    printf("%s %d\n", a.text, a.size);
    printf("%s %d\n", b.text, b.size);
    return 0;
}
```

Это **поверхностная копия**. Размер у каждой копии свой, а текст общий. Если текст — строковый литерал, который никто не меняет, это удобно и безопасно: объявляйте поле `const char *`. Если текст приходит из ввода, нужен массив внутри структуры или динамическая память (урок [malloc и free](#/l/malloc-free)).

Классическая ошибка — читать строку в неинициализированный указатель:

```c error="runtime"
#include <stdio.h>

struct person {
    char *name;                 /* points nowhere */
    int age;
};

int main(void)
{
    struct person p;

    scanf("%19s", p.name);      /* writes to a random address */
    printf("%s\n", p.name);
    return 0;
}
```

> [!EMBEDDED]
> Описание блока регистров микроконтроллера — тоже структура, а обращение `GPIOA->ODR` — обычная стрелка через указатель на фиксированный адрес. Подробно — в уроке [Регистры периферии](#/l/bits-3-1).

```quiz
? Как записать `(*p).x` короче?
= p->x

? Дано `struct point a; struct point *p = &a;`. Что ошибочно?
+ `p.x`
- `a.x`
- `p->x`
- `(&a)->x`

? Что обещает параметр `const struct sensor *s`?
+ функция не изменит структуру через `s`
- структура будет скопирована
- указатель нельзя передать дальше

? Что общего у двух копий структуры с полем `char *text`?
+ текст, на который указывает поле
- ничего
- все поля

? Что меняет `p->count++`?
+ поле `count` структуры, на которую указывает `p`
- сам указатель `p`
- копию структуры
```

## Практика

````task
id: stopwatch
title: Секундомер
---
Структура `struct watch` хранит часы, минуты и секунды. Напишите:

- `void tick(struct watch *w)` — прибавляет секунду (после 23:59:59 идёт 00:00:00);
- `void print_watch(const struct watch *w)` — печатает `hh:mm:ss`.

Программа читает начальное время и число секунд, прибавляет их по одной и печатает результат. Строк ввода может быть несколько.
---starter
#include <stdio.h>

struct watch {
    int hour;
    int min;
    int sec;
};

void tick(struct watch *w)
{

}

void print_watch(const struct watch *w)
{

}

int main(void)
{
    struct watch w;
    int n;

    while (scanf("%d:%d:%d %d", &w.hour, &w.min, &w.sec, &n) == 4) {
        for (int i = 0; i < n; i++) {
            tick(&w);
        }
        print_watch(&w);
    }
    return 0;
}
---solution
#include <stdio.h>

struct watch {
    int hour;
    int min;
    int sec;
};

void tick(struct watch *w)
{
    w->sec++;
    if (w->sec == 60) {
        w->sec = 0;
        w->min++;
    }
    if (w->min == 60) {
        w->min = 0;
        w->hour++;
    }
    if (w->hour == 24) {
        w->hour = 0;
    }
}

void print_watch(const struct watch *w)
{
    printf("%02d:%02d:%02d\n", w->hour, w->min, w->sec);
}

int main(void)
{
    struct watch w;
    int n;

    while (scanf("%d:%d:%d %d", &w.hour, &w.min, &w.sec, &n) == 4) {
        for (int i = 0; i < n; i++) {
            tick(&w);
        }
        print_watch(&w);
    }
    return 0;
}
---tests
stdin: 0:0:0 1
stdout:
00:00:01
===
stdin: 23:59:58 3\n12:59:59 1\n10:00:00 3661\n1:2:3 0
stdout:
00:00:01
13:00:00
11:01:01
01:02:03
---hint
Перенос идёт по цепочке: секунды, минуты, часы. После каждого увеличения проверьте предел.
````

````task
id: account-transfer
title: Перевод
---
Счёт — структура с именем и остатком в центах. Напишите `bool transfer(struct account *from, struct account *to, int amount)`: переводит сумму и возвращает `true`. Если сумма не положительна или на счёте не хватает денег, ничего не меняет и возвращает `false`. Перевод самому себе допустим и остаток не меняет.

В программе два счёта, `A` и `B`. Первая строка — их остатки. Дальше строки вида `A B 500`: откуда, куда, сколько. После каждой печатается `ok` или `refused`, в конце — остатки в виде `A 100, B 200`.
---starter
#include <stdio.h>
#include <stdbool.h>

struct account {
    char name;
    int balance;
};

bool transfer(struct account *from, struct account *to, int amount)
{
    return false;
}

int main(void)
{
    struct account a = { 'A', 0 }, b = { 'B', 0 };

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

struct account {
    char name;
    int balance;
};

bool transfer(struct account *from, struct account *to, int amount)
{
    if (amount <= 0 || from->balance < amount) {
        return false;
    }
    from->balance -= amount;
    to->balance += amount;
    return true;
}

int main(void)
{
    struct account a = { 'A', 0 }, b = { 'B', 0 };
    char from, to;
    int amount;

    if (scanf("%d %d", &a.balance, &b.balance) == 2) {
        while (scanf(" %c %c %d", &from, &to, &amount) == 3) {
            struct account *src = (from == 'A') ? &a : &b;
            struct account *dst = (to == 'A') ? &a : &b;

            printf("%s\n", transfer(src, dst, amount) ? "ok" : "refused");
        }
        printf("%c %d, %c %d\n", a.name, a.balance, b.name, b.balance);
    }
    return 0;
}
---rules
require /->\s*balance/ Функция работает с полями через `->`.
---tests
stdin: 1000 500\nA B 300\nB A 1000\nB A 800
stdout:
ok
refused
ok
A 1500, B 0
===
stdin: 100 0\nA A 100\nA B 0\nA B -5\nA B 100\nA B 1
stdout:
ok
refused
refused
ok
refused
A 0, B 100
---hint
Выбрать счёт по букве удобно указателем: `struct account *src = (from == 'A') ? &a : &b;`.
````
