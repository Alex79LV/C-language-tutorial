---
id: structs-intro
title: Структуры
summary: Зачем объединять данные, шаблон структуры и переменные, обращение к полям через точку, инициализация по порядку и по именам, присваивание и сравнение, вложенные структуры, размер и пустоты.
sources: Прата, гл. 14 («Setting Up the Structure Declaration», «Defining a Structure Variable», «Nested Structures»); Кочан, гл. 9; Шилдт «Полный справочник по C», гл. 7; King, гл. 16.1
---

## Данные, которые ходят вместе

У точки на плоскости две координаты, у товара — название, цена и количество. Можно хранить их в отдельных переменных, но связь между ними останется только в голове программиста. Если товаров станет сто, понадобятся три параллельных массива, и стоит один раз отсортировать только один из них — данные перепутаются.

**Структура** объединяет несколько значений, возможно разных типов, в один объект:

```c debug
#include <stdio.h>

struct product {            /* the template: no memory yet */
    char name[20];
    int price;              /* cents */
    int count;
};

int main(void)
{
    struct product tea = { "Tea", 350, 12 };    /* a variable */

    tea.count -= 2;                             /* access to a member */
    printf("%s: %d x %d = %d\n", tea.name, tea.price, tea.count, tea.price * tea.count);
    return 0;
}
```

Нажмите **Debug** и посмотрите на память: поля лежат одно за другим внутри одной переменной.

Разберём по частям.

- `struct product { … };` — **шаблон**. Он описывает, из чего состоит структура, но переменной не создаёт. После `}` обязательна точка с запятой.
- `product` — **тег**, имя шаблона. Имя типа — два слова: `struct product`.
- `name`, `price`, `count` — **поля** (*members*).
- `tea` — переменная этого типа.
- `tea.count` — обращение к полю: имя переменной, точка, имя поля. С полем можно делать всё, что с обычной переменной того же типа.

Шаблон обычно пишут **вне функций**, в начале файла, чтобы им могли пользоваться все.

> [!WARNING]
> Забытая `;` после `}` шаблона даёт странные сообщения об ошибках на **следующих** строках. Если компилятор ругается на совершенно правильную функцию `main`, посмотрите, что стоит перед ней.

## Инициализация

По порядку полей или по именам — так называемая **назначенная** инициализация:

```c
#include <stdio.h>

struct date {
    int day;
    int month;
    int year;
};

int main(void)
{
    struct date a = { 12, 4, 1961 };                    /* in order */
    struct date b = { .year = 1957, .day = 4, .month = 10 };    /* by name */
    struct date c = { .year = 2000 };                   /* the rest are zeros */
    struct date zero = { 0 };                           /* all zeros */

    printf("%02d.%02d.%d\n", a.day, a.month, a.year);
    printf("%02d.%02d.%d\n", b.day, b.month, b.year);
    printf("%02d.%02d.%d\n", c.day, c.month, c.year);
    printf("%d\n", zero.year);
    return 0;
}
```

Инициализация по именам не зависит от порядка полей и сразу читается. Пропущенные поля становятся нулями — но только если инициализатор **есть**. Локальная структура без него содержит мусор, как любая локальная переменная.

## Присваивание

Структуру можно присвоить целиком — копируются все поля, включая массивы:

```c debug
#include <stdio.h>

struct product {
    char name[20];
    int price;
};

int main(void)
{
    struct product a = { "Coffee", 520 };
    struct product b;

    b = a;                      /* copies everything, the array too */
    b.price = 600;
    b.name[0] = 'T';
    printf("%s %d\n", a.name, a.price);
    printf("%s %d\n", b.name, b.price);
    return 0;
}
```

Копия независима: изменения в `b` не затронули `a`. Обратите внимание: просто массив присвоить нельзя, а массив внутри структуры копируется вместе с ней.

А вот **сравнить** структуры операцией `==` нельзя — сравнивают по полям:

```c error="compile"
#include <stdio.h>

struct point {
    int x;
    int y;
};

int main(void)
{
    struct point a = { 1, 2 }, b = { 1, 2 };

    if (a == b) {               /* not allowed */
        printf("equal\n");
    }
    return 0;
}
```

Правильно: `if (a.x == b.x && a.y == b.y)`.

## Структура внутри структуры

Полем может быть другая структура. К её полям обращаются через две точки:

```c
#include <stdio.h>

struct point {
    int x;
    int y;
};

struct rect {
    struct point corner;        /* the upper left corner */
    int width;
    int height;
};

int main(void)
{
    struct rect r = { { 10, 20 }, 100, 50 };

    r.corner.x += 5;
    printf("from (%d, %d) to (%d, %d)\n", r.corner.x, r.corner.y,
           r.corner.x + r.width, r.corner.y + r.height);
    return 0;
}
```

Включить структуру в саму себя нельзя: её размер был бы бесконечным. Зато можно включить **указатель** на такую же структуру, на этом построены списки в конце этой части.

## Размер и пустоты

Размер структуры бывает больше суммы размеров полей:

```c
#include <stdio.h>

struct mixed {
    char a;         /* 1 byte, then 3 bytes of padding */
    int b;          /* 4 bytes */
    char c;         /* 1 byte, then 3 bytes of padding */
};

struct sorted {
    int b;
    char a;
    char c;         /* then 2 bytes of padding */
};

int main(void)
{
    printf("%d %d\n", (int)sizeof(struct mixed), (int)sizeof(struct sorted));
    return 0;
}
```

Процессору удобно, когда `int` лежит по адресу, кратному 4. Поэтому компилятор вставляет **пустые байты** (*padding*). Отсюда два правила:

- размер узнают через `sizeof`, а не складывают вручную;
- если структур много, поля выгодно располагать от больших к меньшим.

> [!EMBEDDED]
> Пустоты — причина не посылать структуру «как есть» по линии связи: у другого процессора их может быть иначе (Barr Group, 5.5). Как собирать пакет по байтам, показано в уроке [Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3).

```quiz
? Что создаёт строка?
| struct point { int x; int y; };
+ шаблон, переменных пока нет
- переменную `point`
- массив из двух чисел

? Как обратиться к высоте прямоугольника `struct rect r`?
= r.height

? Чему равно `c.month`?
| struct date c = { .year = 2000 };
= 0

? Что можно сделать со структурами целиком?
+ присвоить одну другой
- сравнить через `==`
- сложить

? Почему `sizeof` структуры `{ char a; int b; }` равен 8, а не 5?
+ компилятор вставил пустые байты для выравнивания
- `char` в структуре занимает 4 байта
- лишнее место занимает имя структуры
```

## Практика

````task
id: point-quadrant
title: Отрезок
---
Опишите структуру `point` с целыми `x` и `y`. Программа читает четыре числа — координаты концов отрезка — и печатает **квадрат** длины, а затем середину, если обе её координаты целые, иначе `no integer middle`.

Формат: `25` и на следующей строке `(3, 4)`.
---starter
#include <stdio.h>

struct point {
    int x;
    int y;
};

int main(void)
{
    struct point a, b;

    if (scanf("%d %d %d %d", &a.x, &a.y, &b.x, &b.y) == 4) {

    }
    return 0;
}
---solution
#include <stdio.h>

struct point {
    int x;
    int y;
};

int main(void)
{
    struct point a, b;

    if (scanf("%d %d %d %d", &a.x, &a.y, &b.x, &b.y) == 4) {
        int dx = b.x - a.x, dy = b.y - a.y;

        printf("%d\n", dx * dx + dy * dy);
        if ((a.x + b.x) % 2 == 0 && (a.y + b.y) % 2 == 0) {
            printf("(%d, %d)\n", (a.x + b.x) / 2, (a.y + b.y) / 2);
        } else {
            printf("no integer middle\n");
        }
    }
    return 0;
}
---tests
stdin: 0 0 6 8
stdout:
100
(3, 4)
===
stdin: 1 1 2 2
stdout:
2
no integer middle
===
stdin: -5 3 5 -3
stdout:
136
(0, 0)
---hint
Середина целая, когда суммы координат чётные. Адреса полей для `scanf`: `&a.x` — операция `.` связывает сильнее, чем `&`.
````

````task
id: date-compare
title: Что раньше
---
Программа читает даты парами в виде `день месяц год день месяц год` до конца ввода и для каждой пары печатает `before`, `after` или `same` — какова первая дата относительно второй.

Используйте структуру `struct date`.
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

struct date {
    int day;
    int month;
    int year;
};

int main(void)
{
    struct date a, b;

    while (scanf("%d %d %d %d %d %d", &a.day, &a.month, &a.year, &b.day, &b.month, &b.year) == 6) {
        int diff = a.year - b.year;

        if (diff == 0) {
            diff = a.month - b.month;
        }
        if (diff == 0) {
            diff = a.day - b.day;
        }
        if (diff < 0) {
            printf("before\n");
        } else if (diff > 0) {
            printf("after\n");
        } else {
            printf("same\n");
        }
    }
    return 0;
}
---rules
require /\bstruct\s+date\s*\{/ В программе описана структура `struct date`.
---tests
stdin: 12 4 1961 4 10 1957
stdout:
after
===
stdin: 1 1 2000 2 1 2000\n31 12 1999 1 1 2000\n5 5 2005 5 5 2005\n1 2 2000 31 1 2000
stdout:
before
before
same
after
---hint
Сначала сравните годы. Если равны — месяцы, если и они равны — дни.
````

````task
id: receipt-struct
title: Самая дорогая покупка
---
Каждая строка ввода: название (одно слово, до 19 букв), цена в центах и количество. Найдите строку с наибольшей **стоимостью** (цена × количество) и напечатайте `название: стоимость`. Если таких несколько — первую. Для пустого ввода напечатайте `nothing`.

Храните в программе только две структуры: текущую и лучшую. Лучшую сохраняйте присваиванием целиком.
---starter
#include <stdio.h>

struct item {
    char name[20];
    int price;
    int count;
};

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

struct item {
    char name[20];
    int price;
    int count;
};

int main(void)
{
    struct item cur, best = { "", 0, 0 };
    int found = 0;

    while (scanf("%19s %d %d", cur.name, &cur.price, &cur.count) == 3) {
        if (!found || cur.price * cur.count > best.price * best.count) {
            best = cur;
            found = 1;
        }
    }
    if (found) {
        printf("%s: %d\n", best.name, best.price * best.count);
    } else {
        printf("nothing\n");
    }
    return 0;
}
---rules
forbid /\bstrcpy\b|\bmemcpy\b/ Структура копируется присваиванием, `strcpy` и `memcpy` не нужны.
---tests
stdin: tea 350 2\ncoffee 520 3\nsugar 99 10
stdout:
coffee: 1560
===
stdin: a 10 10\nb 50 2\nc 100 1
stdout:
a: 100
===
stdin:
stdout:
nothing
---hint
Для первой строки лучшей ещё нет, поэтому нужен признак `found`. Дальше — `best = cur;`.
````
