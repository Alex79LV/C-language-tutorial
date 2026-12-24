---
id: warmup-2
title: Разминка: числа и ввод
summary: Пять коротких задач по схеме «прочитать — посчитать — напечатать». Памятка по scanf и printf и частая ошибка с делением целых.
sources: Задачи составлены для этого учебника
---

Почти каждая программа этой части устроена одинаково: **прочитать, посчитать, напечатать**. Держите эту схему перед глазами.

```c stdin="3 40"
#include <stdio.h>

int main(void)
{
    int boxes, parts;

    scanf("%d %d", &boxes, &parts);      // 1. read
    int total = boxes * parts;           // 2. calculate
    printf("total %d\n", total);         // 3. print
    return 0;
}
```

| Тип | Прочитать | Напечатать |
|---|---|---|
| `int` | `scanf("%d", &n)` | `printf("%d", n)` |
| `double` | `scanf("%lf", &x)` | `printf("%.2f", x)` — два знака после точки |
| `char` | `scanf(" %c", &c)` | `printf("%c", c)` |

Три вещи, которые забывают чаще всего:

- знак `&` перед переменной в `scanf`;
- `%lf` при чтении `double`: с `%f` прочитается мусор;
- `7 / 2` — это `3`, а не `3.5`: оба числа целые. Чтобы получить дробь, одно из чисел делают вещественным: `7 / 2.0`.

## Задачи

````task
id: warm-2-1
title: Разминка 1. Возраст станка
---
Программа читает год выпуска станка и текущий год. Напечатайте, сколько станку лет:

```text
The machine is 14 years old
```

(для ввода `2012 2026`).
---starter
#include <stdio.h>

int main(void)
{
    int made, now;

    scanf("%d %d", &made, &now);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int made, now;

    scanf("%d %d", &made, &now);
    printf("The machine is %d years old\n", now - made);
    return 0;
}
---tests
stdin: 2012 2026
stdout:
The machine is 14 years old
===
stdin: 1998 2026
stdout:
The machine is 28 years old
===
stdin: 2026 2026
stdout:
The machine is 0 years old
---hint
Возраст — это разность двух чисел. Её можно вычислить прямо внутри `printf`: `printf("... %d ...\n", now - made);`
````

````task
id: warm-2-2
title: Разминка 2. Коробки и остаток
---
Детали раскладывают по коробкам. Программа читает число деталей и сколько помещается в коробку. Напечатайте, сколько получится **полных** коробок и сколько деталей останется:

```text
boxes 8, left 3
```

(для ввода `99 12`).
---starter
#include <stdio.h>

int main(void)
{
    int parts, per_box;

    scanf("%d %d", &parts, &per_box);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int parts, per_box;

    scanf("%d %d", &parts, &per_box);
    printf("boxes %d, left %d\n", parts / per_box, parts % per_box);
    return 0;
}
---tests
stdin: 99 12
stdout:
boxes 8, left 3
===
stdin: 40 8
stdout:
boxes 5, left 0
===
stdin: 5 10
stdout:
boxes 0, left 5
---hint
Деление целых `/` даёт число полных коробок, а `%` — остаток.
````

````task
id: warm-2-3
title: Разминка 3. Цена со скидкой
---
Программа читает цену (`double`) и скидку в процентах (`int`). Напечатайте цену со скидкой, два знака после точки:

```text
price 180.00
```

(для ввода `200 10`).
---starter
#include <stdio.h>

int main(void)
{
    double price;
    int percent;

    scanf("%lf %d", &price, &percent);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    double price;
    int percent;

    scanf("%lf %d", &price, &percent);
    double result = price - price * percent / 100;
    printf("price %.2f\n", result);
    return 0;
}
---tests
stdin: 200 10
stdout:
price 180.00
===
stdin: 59.5 0
stdout:
price 59.50
===
stdin: 80 25
stdout:
price 60.00
===
stdin: 12 100
stdout:
price 0.00
---hint
Скидка — это `price * percent / 100`. Вычтите её из цены. Для двух знаков после точки — `%.2f`.
````

````task
id: warm-2-4
title: Разминка 4. Почините среднее
---
Программа читает два целых числа и должна печатать их среднее с одним знаком после точки. Для `3 4` нужно `average 3.5`, а она печатает `average 3.0`. Исправьте одну строку.
---starter
#include <stdio.h>

int main(void)
{
    int a, b;

    scanf("%d %d", &a, &b);
    double average = (a + b) / 2;
    printf("average %.1f\n", average);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a, b;

    scanf("%d %d", &a, &b);
    double average = (a + b) / 2.0;
    printf("average %.1f\n", average);
    return 0;
}
---tests
stdin: 3 4
stdout:
average 3.5
===
stdin: 10 20
stdout:
average 15.0
===
stdin: -5 2
stdout:
average -1.5
---hint
Деление выполняется раньше присваивания, и к этому моменту оба числа ещё целые. Сделайте вещественным делитель.
````

````task
id: warm-2-5
title: Разминка 5. Расход топлива
---
Программа читает, сколько литров залили и сколько километров проехали (оба числа `double`). Напечатайте расход на 100 км с одним знаком после точки:

```text
7.5 l/100km
```

(для ввода `45 600`).
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    double litres, km;

    scanf("%lf %lf", &litres, &km);
    printf("%.1f l/100km\n", litres / km * 100);
    return 0;
}
---tests
stdin: 45 600
stdout:
7.5 l/100km
===
stdin: 30.5 500
stdout:
6.1 l/100km
===
stdin: 8 100
stdout:
8.0 l/100km
---hint
Литры на один километр — `litres / km`. На сто километров — в сто раз больше. Переменные объявите сами: `double litres, km;`
````
