---
id: ptr-3-3
title: Указатели на функции и сложные объявления
summary: Синтаксис указателя на функцию, typedef, обратные вызовы (callbacks), qsort и функции сравнения, таблицы диспетчеризации, функции, возвращающие указатель на функцию, правило чтения объявлений «по спирали» (справа налево).
sources: Reek «Pointers on C», гл. 13.2–13.3 (Advanced Declarations, Pointers to Functions); Mailund «Pointers in C Programming» (2021), гл. 13 «Function Pointers»; K&R 2nd ed., гл. 5.11–5.12; James «Deep C Dives», Dive 13 «First Class Functions»; van der Linden «Expert C Programming», гл. 3
---

## Функция тоже имеет адрес

Код функции лежит в памяти, и у него есть адрес. Указатель на функцию хранит этот адрес и позволяет вызвать функцию, не называя её по имени. Тип указателя включает тип результата и типы параметров:

```c debug
#include <stdio.h>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

int main(void)
{
    int (*op)(int, int);        /* op: pointer to a function (int, int) returning int */

    op = add;                   /* the function name decays to its address, like an array */
    printf("op(3, 4) = %d\n", op(3, 4));
    op = &mul;                  /* & is allowed but not needed */
    printf("(*op)(3, 4) = %d\n", (*op)(3, 4));
    return 0;
}
```

Скобки вокруг `*op` обязательны: `int *op(int, int);` объявляет **функцию**, возвращающую `int *`. Вызывать можно и `op(3, 4)`, и `(*op)(3, 4)`: это одно и то же.

### typedef делает код читаемым

```c norun
typedef int (*binop_t)(int, int);   /* binop_t is "pointer to function (int, int) -> int" */

binop_t op = add;
binop_t table[4];
```

## Обратные вызовы

Главное применение — передать функции **поведение** как параметр. Вызываемая функция отвечает за обход данных, а переданная — за то, что делать с каждым элементом. Такую переданную функцию называют **обратным вызовом** (*callback*):

```c
#include <stdio.h>

typedef int (*pred_t)(int);

int is_even(int x) { return x % 2 == 0; }
int is_positive(int x) { return x > 0; }

/* count_if: how many elements satisfy pred */
int count_if(const int *a, int n, pred_t pred)
{
    int c = 0;
    for (int i = 0; i < n; i++)
        if (pred(a[i]))
            c++;
    return c;
}

int main(void)
{
    int v[] = {4, -1, 7, 0, -6, 10};

    printf("even: %d, positive: %d\n", count_if(v, 6, is_even), count_if(v, 6, is_positive));
    return 0;
}
```

### qsort

`qsort` из `<stdlib.h>` сортирует массив любого типа. Она получает функцию сравнения с параметрами `const void *`, которая возвращает отрицательное число, ноль или положительное:

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct person { const char *name; int age; };

int by_age(const void *a, const void *b)
{
    const struct person *x = a, *y = b;
    return (x->age > y->age) - (x->age < y->age);   /* -1, 0 or 1, no overflow */
}

int by_name(const void *a, const void *b)
{
    const struct person *x = a, *y = b;
    return strcmp(x->name, y->name);
}

void print(const struct person *p, size_t n)
{
    for (size_t i = 0; i < n; i++)
        printf("%s(%d) ", p[i].name, p[i].age);
    printf("\n");
}

int main(void)
{
    struct person people[] = {{"Dennis", 70}, {"Ken", 81}, {"Brian", 82}, {"Bjarne", 74}};
    size_t n = sizeof people / sizeof people[0];

    qsort(people, n, sizeof people[0], by_age);
    print(people, n);
    qsort(people, n, sizeof people[0], by_name);
    print(people, n);
    return 0;
}
```

> [!WARNING]
> Частая ошибка — `return x->age - y->age;`. Для возрастов это работает, но для произвольных `int` вычитание может переполниться и дать неверный знак. Запись `(a > b) - (a < b)` безопасна всегда.

## Таблица диспетчеризации

Массив указателей на функции заменяет длинный `switch`. Индекс или найденный ключ сразу даёт нужное действие. Так устроены интерпретаторы команд, конечные автоматы, таблицы обработчиков прерываний:

```c stdin="3 + 4\n10 / 3\n6 * 7\n2 ^ 8\n5 % 0"
#include <stdio.h>

typedef int (*binop_t)(int, int);

static int add(int a, int b) { return a + b; }
static int sub(int a, int b) { return a - b; }
static int mul(int a, int b) { return a * b; }
static int div_(int a, int b) { return b ? a / b : 0; }
static int pow_(int a, int b) { int r = 1; while (b-- > 0) r *= a; return r; }

static const struct {
    char sym;
    binop_t fn;
} ops[] = {
    {'+', add}, {'-', sub}, {'*', mul}, {'/', div_}, {'^', pow_},
};

binop_t lookup(char sym)
{
    for (size_t i = 0; i < sizeof ops / sizeof ops[0]; i++)
        if (ops[i].sym == sym)
            return ops[i].fn;
    return NULL;
}

int main(void)
{
    int a, b;
    char c;

    while (scanf("%d %c %d", &a, &c, &b) == 3) {
        binop_t f = lookup(c);
        if (f)
            printf("%d %c %d = %d\n", a, c, b, f(a, b));
        else
            printf("unknown operator '%c'\n", c);
    }
    return 0;
}
```

Чтобы добавить операцию, достаточно дописать строку в таблицу. Код разбора не меняется.

> [!EMBEDDED]
> Таблица векторов прерываний микроконтроллера Cortex-M — это массив указателей на функции-обработчики, размещённый по фиксированному адресу. А конечные автоматы во встраиваемых системах часто пишут как таблицу `state → функция-обработчик` («Design Patterns for Embedded Systems in C»).

## Чтение сложных объявлений

Объявления в Си строятся по принципу «объявление похоже на использование», и для сложных типов это трудно читать. Правило (Reek 13.2, van der Linden гл. 3): **начните с имени и читайте наружу — сначала вправо, пока не встретите `)`, потом влево**. Постфиксные `[]` и `()` сильнее префиксной `*`.

| Объявление | Читается |
|---|---|
| `int *a[10]` | `a` — массив из 10 указателей на `int` |
| `int (*a)[10]` | `a` — указатель на массив из 10 `int` |
| `int *f(void)` | `f` — функция, возвращающая указатель на `int` |
| `int (*f)(void)` | `f` — указатель на функцию, возвращающую `int` |
| `int (*f[4])(int)` | `f` — массив из 4 указателей на функции `(int) → int` |
| `int (*g(char))(int, int)` | `g` — функция `(char)`, возвращающая указатель на функцию `(int, int) → int` |
| `void (*signal(int, void (*)(int)))(int)` | `signal` — функция `(int, указатель на обработчик)`, возвращающая указатель на обработчик |

Последняя строка — настоящее объявление `signal` из `<signal.h>`. С `typedef` оно становится понятным:

```c norun
typedef void (*handler_t)(int);
handler_t signal(int sig, handler_t handler);
```

Практический совет: если объявление нужно разбирать по таблице, перепишите его через `typedef`.

```quiz
? Что объявляет `double (*f)(double);`?
+ указатель на функцию, принимающую и возвращающую `double`
- функцию, возвращающую указатель на `double`
- массив

? Что объявляет `char *(*p[3])(void);`?
+ массив из 3 указателей на функции без параметров, возвращающие `char *`
- указатель на массив из 3 строк
- функцию, возвращающую массив
> Имя `p`, справа `[3]` — массив из 3, слева `*` — указателей; дальше `(void)` справа — на функции без параметров; слева `char *` — возвращающие `char *`.

? Что должна вернуть функция сравнения для `qsort`, если первый элемент меньше второго?
+ отрицательное число
- 0
- положительное число

? Чем плоха функция сравнения `return *(int *)a - *(int *)b;`?
+ разность может переполниться, и знак будет неверным
- она медленная
- `qsort` не принимает такие функции
```

## Упражнения

````task
id: ptr-ex-3-5
title: Упражнение P3-5. map и reduce
---
Напишите две функции высшего порядка:

```c
void map(int *a, int n, int (*f)(int));                       /* a[i] = f(a[i]) */
int reduce(const int *a, int n, int init, int (*f)(int, int)); /* f(...f(f(init, a[0]), a[1])..., a[n-1]) */
```

Программа читает числа до конца ввода, затем печатает: сумму (`reduce` с `add`), максимум (`reduce` с `max`, начальное значение — первый элемент), массив после `map` с `square`, и сумму квадратов.
---starter
#include <stdio.h>

void map(int *a, int n, int (*f)(int))
{

}

int reduce(const int *a, int n, int init, int (*f)(int, int))
{

}

int add(int a, int b) { return a + b; }
int max(int a, int b) { return a > b ? a : b; }
int square(int x) { return x * x; }

int main(void)
{
    int a[100], n = 0;

    while (n < 100 && scanf("%d", &a[n]) == 1)
        n++;
    if (n == 0)
        return 0;
    printf("sum %d\n", reduce(a, n, 0, add));
    printf("max %d\n", reduce(a, n, a[0], max));
    map(a, n, square);
    for (int i = 0; i < n; i++)
        printf("%d ", a[i]);
    printf("\nsum of squares %d\n", reduce(a, n, 0, add));
    return 0;
}
---solution
#include <stdio.h>

void map(int *a, int n, int (*f)(int))
{
    for (int i = 0; i < n; i++)
        a[i] = f(a[i]);
}

int reduce(const int *a, int n, int init, int (*f)(int, int))
{
    int acc = init;
    for (int i = 0; i < n; i++)
        acc = f(acc, a[i]);
    return acc;
}

int add(int a, int b) { return a + b; }
int max(int a, int b) { return a > b ? a : b; }
int square(int x) { return x * x; }

int main(void)
{
    int a[100], n = 0;

    while (n < 100 && scanf("%d", &a[n]) == 1)
        n++;
    if (n == 0)
        return 0;
    printf("sum %d\n", reduce(a, n, 0, add));
    printf("max %d\n", reduce(a, n, a[0], max));
    map(a, n, square);
    for (int i = 0; i < n; i++)
        printf("%d ", a[i]);
    printf("\nsum of squares %d\n", reduce(a, n, 0, add));
    return 0;
}
---tests
stdin: 3 -1 4 1 -5
stdout:
sum 2
max 4
9 1 16 1 25
sum of squares 52
===
stdin: -7
stdout:
sum -7
max -7
49
sum of squares 49
---hint
`reduce` хранит аккумулятор: начинает с `init` и для каждого элемента делает `acc = f(acc, a[i])`.
````

````task
id: ptr-ex-3-6
title: Упражнение P3-6. Сортировка по ключу из командной строки
---
Программа сортирует таблицу товаров. Ключ сортировки задаётся аргументом командной строки: `name`, `price` или `qty`; если перед ключом стоит `-r` (отдельным аргументом), порядок обратный. Напишите три функции сравнения для `qsort` и выберите нужную **через таблицу** `{имя ключа, функция}`. Для обратного порядка напишите обёртку, которая вызывает выбранную функцию через глобальный указатель и меняет знак.

При неизвестном ключе печатается `unknown key: <ключ>`. Формат строк таблицы: `%-8s %6.2f %4d`. Равных ключей в данных нет.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct item { const char *name; double price; int qty; };

struct item items[] = {
    {"bolt", 0.25, 900}, {"nut", 0.10, 800}, {"gear", 12.50, 7},
    {"spring", 1.75, 60}, {"axle", 30.00, 3},
};
#define N (sizeof items / sizeof items[0])

int main(int argc, char *argv[])
{

    for (size_t i = 0; i < N; i++)
        printf("%-8s %6.2f %4d\n", items[i].name, items[i].price, items[i].qty);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct item { const char *name; double price; int qty; };

struct item items[] = {
    {"bolt", 0.25, 900}, {"nut", 0.10, 800}, {"gear", 12.50, 7},
    {"spring", 1.75, 60}, {"axle", 30.00, 3},
};
#define N (sizeof items / sizeof items[0])

typedef int (*cmp_t)(const void *, const void *);

static int by_name(const void *a, const void *b)
{
    return strcmp(((const struct item *)a)->name, ((const struct item *)b)->name);
}

static int by_price(const void *a, const void *b)
{
    double x = ((const struct item *)a)->price, y = ((const struct item *)b)->price;
    return (x > y) - (x < y);
}

static int by_qty(const void *a, const void *b)
{
    int x = ((const struct item *)a)->qty, y = ((const struct item *)b)->qty;
    return (x > y) - (x < y);
}

static const struct { const char *key; cmp_t cmp; } keys[] = {
    {"name", by_name}, {"price", by_price}, {"qty", by_qty},
};

static cmp_t base_cmp;

static int reversed(const void *a, const void *b)
{
    return base_cmp(b, a);
}

int main(int argc, char *argv[])
{
    int rev = 0;
    const char *key = "name";

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-r") == 0)
            rev = 1;
        else
            key = argv[i];
    }
    base_cmp = NULL;
    for (size_t k = 0; k < sizeof keys / sizeof keys[0]; k++)
        if (strcmp(keys[k].key, key) == 0)
            base_cmp = keys[k].cmp;
    if (base_cmp == NULL) {
        printf("unknown key: %s\n", key);
        return 1;
    }
    qsort(items, N, sizeof items[0], rev ? reversed : base_cmp);
    for (size_t i = 0; i < N; i++)
        printf("%-8s %6.2f %4d\n", items[i].name, items[i].price, items[i].qty);
    return 0;
}
---tests
args: price
stdout:
nut        0.10  800
bolt       0.25  900
spring     1.75   60
gear      12.50    7
axle      30.00    3
===
args: -r qty
stdout:
bolt       0.25  900
nut        0.10  800
spring     1.75   60
gear      12.50    7
axle      30.00    3
===
args: name
stdout:
axle      30.00    3
bolt       0.25  900
gear      12.50    7
nut        0.10  800
spring     1.75   60
===
args: weight
stdout:
unknown key: weight
---hint
Таблица: `static const struct { const char *key; int (*cmp)(const void *, const void *); } keys[] = {...};`. Найдите строку с нужным ключом через `strcmp`.
---hint
Обёртка для обратного порядка: `static int reversed(const void *a, const void *b) { return base_cmp(b, a); }` — просто переставленные аргументы.
````
