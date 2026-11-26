---
id: logical-operators
title: Логические операции
summary: Операции &&, || и !, сокращённое вычисление, проверка диапазона, правила де Моргана, тип bool и условная операция ?:.
sources: Прата, гл. 6 (тип _Bool) и 7 («Let's Get Logical», операция ?:); Кочан, гл. 6; King, гл. 5.1–5.2; Seacord «Effective C», гл. 4
---

## Несколько условий сразу

| Операция | Название | Истинна, когда |
|---|---|---|
| `a && b` | И | истинны **оба** |
| `a \|\| b` | ИЛИ | истинен **хотя бы один** |
| `!a` | НЕ | `a` ложно |

Как и сравнения, они дают 1 или 0:

```c stdin="23 0"
#include <stdio.h>

int main(void)
{
    int age, has_ticket;

    scanf("%d %d", &age, &has_ticket);
    if (age >= 18 && has_ticket)
        printf("Welcome\n");
    if (age < 18 || !has_ticket)
        printf("Access denied\n");
    return 0;
}
```

`!has_ticket` читается «нет билета». Это то же, что `has_ticket == 0`.

### Приоритет

Сравнения выполняются раньше `&&`, а `&&` — раньше `||`. Поэтому `a > 0 && b > 0` скобок не требует. А смесь `&&` и `||` лучше всегда заключать в скобки: `a && b || c` означает `(a && b) || c`, и об этом легко забыть. `!` сильнее сравнений: `!a == b` — это `(!a) == b`, а не `!(a == b)`.

## Проверка диапазона

В математике пишут 1 ≤ x ≤ 10. В Си так писать **нельзя**: выражение законно, но означает другое.

```c
#include <stdio.h>

int main(void)
{
    int x = 50;

    if (1 <= x <= 10)                   /* (1 <= 50) is 1, and 1 <= 10 is true */
        printf("wrong: 50 is between 1 and 10?\n");
    if (1 <= x && x <= 10)
        printf("never printed\n");
    else
        printf("right: 50 is out of range\n");
    return 0;
}
```

Сначала вычисляется `1 <= x`, то есть 0 или 1, и уже это число сравнивается с 10. Правильная запись — два сравнения через `&&`. gcc предупреждает о такой ошибке.

Другая частая ошибка — `if (x == 1 || 2)`. Она читается как `(x == 1) || 2`, а 2 — всегда истина. Нужно `x == 1 || x == 2`.

## Сокращённое вычисление

Операнды вычисляются слева направо, и **только пока результат неизвестен**:

- в `a && b`, если `a` ложно, `b` не вычисляется;
- в `a || b`, если `a` истинно, `b` не вычисляется.

Это гарантия языка, и ею пользуются для защиты от ошибок:

```c debug stdin="10 0"
#include <stdio.h>

int main(void)
{
    int total, count;

    scanf("%d %d", &total, &count);
    if (count != 0 && total / count > 5)    /* no division when count is 0 */
        printf("high average\n");
    else
        printf("no data or low average\n");
    return 0;
}
```

Если поменять условия местами, программа разделит на ноль. Схема этого вычисления — в окне [Flowcharts](#/flow/and).

> [!WARNING]
> `&` и `|` — **другие** операции, битовые. Они вычисляют оба операнда всегда, и `2 & 1` равно 0, хотя `2 && 1` равно 1. Им посвящён трек «Биты».

## Отрицание условия: правила де Моргана

Чтобы получить противоположное условие, меняют **и операции сравнения, и связки**:

| Условие | Противоположное |
|---|---|
| `a && b` | `!a \|\| !b` |
| `a \|\| b` | `!a && !b` |
| `x >= 1 && x <= 10` | `x < 1 \|\| x > 10` |

Вместо `if (!(x >= 1 && x <= 10))` обычно понятнее `if (x < 1 || x > 10)`.

## Тип bool

Для значений «да/нет» в C99 появился тип `_Bool`, а в заголовке `<stdbool.h>` — удобные имена `bool`, `true` и `false`. Переменная `bool` хранит только 0 или 1: любое ненулевое значение при присваивании становится единицей.

```c
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int year = 2024;
    bool leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    bool flag = 42;

    printf("leap = %d, flag = %d\n", leap, flag);
    if (leap)
        printf("%d is a leap year\n", year);
    return 0;
}
```

Пишите `if (leap)`, а не `if (leap == true)`: имя переменной уже читается как условие.

## Условная операция ?:

`условие ? a : b` — выражение: его значение равно `a`, если условие истинно, и `b` иначе. Вычисляется только одно из двух. Удобно, когда от условия зависит **значение**, а не действие:

```c stdin="1"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    printf("%d file%s\n", n, n == 1 ? "" : "s");

    int abs_n = n < 0 ? -n : n;
    printf("absolute value: %d\n", abs_n);
    return 0;
}
```

Вложенные `?:` читаются тяжело — для нескольких вариантов берите `if`.

```quiz
? Чему равно `5 > 3 && 2 > 4`?
= 0

? Чему равно `!7`?
= 0
> 7 — истина, её отрицание — 0.

? Как проверить, что `x` от 10 до 20 включительно?
+ `x >= 10 && x <= 20`
- `10 <= x <= 20`
- `x >= 10 || x <= 20`
> Вариант с `||` истинен для любого числа.

? Почему `if (n != 0 && 100 / n > 5)` безопасно при `n == 0`?
+ второе условие не вычисляется, если первое ложно
- деление на ноль даёт 0
- `&&` вычисляет правый операнд первым

? Какое условие противоположно `a == 1 || b == 2`?
+ `a != 1 && b != 2`
- `a != 1 || b != 2`
- `a == 2 && b == 1`

? Чему равно `x`?
| int a = 4;
| int x = a > 5 ? 10 : 20;
= 20
```

## Практика

````task
id: leap-year
title: Високосный год
---
Год високосный, если он делится на 4, но не делится на 100, **или** делится на 400. Прочитайте год и напечатайте `leap` или `common`. Обойдитесь одним условием.
---starter
#include <stdio.h>

int main(void)
{
    int year;
    scanf("%d", &year);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int year;
    scanf("%d", &year);
    if ((year % 4 == 0 && year % 100 != 0) || year % 400 == 0) {
        printf("leap\n");
    } else {
        printf("common\n");
    }
    return 0;
}
---tests
stdin: 2024
stdout:
leap
===
stdin: 2023
stdout:
common
===
stdin: 1900
stdout:
common
===
stdin: 2000
stdout:
leap
---hint
«Делится на 4» — это `year % 4 == 0`.
````

````task
id: triangle-kind
title: Треугольник
---
Прочитайте три целых числа — длины отрезков. Если хотя бы одно из них не положительно или из отрезков нельзя составить треугольник, напечатайте `not a triangle`. Иначе напечатайте `right`, если треугольник прямоугольный, и `ordinary`, если нет.

Треугольник существует, если **каждая** сторона меньше суммы двух других. Отрезки даны в произвольном порядке.
---starter
#include <stdio.h>

int main(void)
{
    int a, b, c;
    scanf("%d %d %d", &a, &b, &c);

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int a, b, c;
    scanf("%d %d %d", &a, &b, &c);
    if (a >= b + c || b >= a + c || c >= a + b || a <= 0 || b <= 0 || c <= 0) {
        printf("not a triangle\n");
    } else {
        bool right = a * a + b * b == c * c || a * a + c * c == b * b || b * b + c * c == a * a;
        if (right) {
            printf("right\n");
        } else {
            printf("ordinary\n");
        }
    }
    return 0;
}
---tests
stdin: 3 4 5
stdout:
right
===
stdin: 13 5 12
stdout:
right
===
stdin: 4 4 4
stdout:
ordinary
===
stdin: 1 2 3
stdout:
not a triangle
===
stdin: 9 2 2
stdout:
not a triangle
===
stdin: 0 5 5
stdout:
not a triangle
---hint
Условие «не треугольник» по правилу де Моргана: хотя бы одна сторона **не меньше** суммы двух других.
---hint
Гипотенузой может быть любая из трёх сторон — проверьте три варианта через `||`.
````

````task
id: clamp-value
title: Ограничить значение
---
Датчик выдаёт число, а индикатор умеет показывать только значения от `low` до `high`. Прочитайте три числа: `value low high` — и напечатайте значение, ограниченное этими пределами: меньшее `low` заменяется на `low`, большее `high` — на `high`.

Сделайте это условной операцией `?:`, без `if`.
---starter
#include <stdio.h>

int main(void)
{
    int value, low, high;
    scanf("%d %d %d", &value, &low, &high);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int value, low, high;
    scanf("%d %d %d", &value, &low, &high);
    value = value < low ? low : value;
    value = value > high ? high : value;
    printf("%d\n", value);
    return 0;
}
---rules
forbid /\bif\b/ Используйте условную операцию `?:` вместо `if`.
require /\?/ В программе есть условная операция `?:`.
---tests
stdin: 50 0 100
stdout:
50
===
stdin: -7 0 100
stdout:
0
===
stdin: 300 0 255
stdout:
255
===
stdin: -40 -20 -10
stdout:
-20
---hint
Сделайте два шага: сначала ограничьте снизу, затем сверху.
````
