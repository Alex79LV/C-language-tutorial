---
id: pointers-intro
title: Указатели: первое знакомство
summary: Адрес переменной, операция &, переменная-указатель, разыменование *, чтение и запись через указатель, тип указателя, NULL и неинициализированные указатели.
sources: Прата, гл. 9 («Pointers: A First Look») и 10; Кочан, гл. 11; King, гл. 11.1–11.3; Reek «Pointers on C», гл. 6
---

## У каждой переменной есть адрес

Память — длинный ряд пронумерованных байтов. Номер байта, с которого начинается переменная, — её **адрес**. Его даёт операция **`&`**:

```c addr debug
#include <stdio.h>

int main(void)
{
    int age = 25;
    double weight = 70.5;

    printf("age    = %d, address %p\n", age, (void *)&age);
    printf("weight = %.1f, address %p\n", weight, (void *)&weight);
    return 0;
}
```

Адрес печатается в шестнадцатеричном виде спецификатором `%p`. Сами числа не важны и меняются от запуска к запуску. Важно, что по адресу переменную можно **найти**. Именно поэтому `scanf("%d", &age)` может в неё записать.

## Переменная, хранящая адрес

**Указатель** — переменная, в которой хранится адрес другой переменной:

```c debug
#include <stdio.h>

int main(void)
{
    int x = 10;
    int *p;                 /* p is a pointer to int */

    p = &x;                 /* p points to x */
    printf("%d\n", *p);     /* the value p points to */
    *p = 99;                /* changes x! */
    printf("x = %d\n", x);
    return 0;
}
```

- `int *p;` — объявление: «`p` указывает на `int`».
- `p = &x;` — записать в `p` адрес `x`.
- `*p` — **разыменование**: переменная, на которую указывает `p`. Пока `p` указывает на `x`, выражения `*p` и `x` — одно и то же.

Пройдите пример в отладчике: указатель показан **стрелкой**. Строка `*p = 99` меняет `x`, хотя имя `x` в ней не встречается.

### Два смысла звёздочки

В объявлении `int *p;` звёздочка — часть **типа**: «указатель на». В выражении `*p` это **операция**: «перейти по адресу». Запись `int *p = &x;` — объявление, где начальное значение получает `p`, а не `*p`.

| Выражение | Что это |
|---|---|
| `x` | значение переменной |
| `&x` | адрес переменной |
| `p` | адрес, записанный в указателе |
| `*p` | значение по этому адресу |

## Указатель можно перенаправить

```c debug
#include <stdio.h>

int main(void)
{
    int a = 1, b = 2;
    int *p = &a;

    *p = 10;                /* a = 10 */
    p = &b;                 /* now p points to b */
    *p = 20;                /* b = 20 */
    printf("a = %d, b = %d\n", a, b);

    int *q = p;             /* q points to the same variable */
    *q += 5;
    printf("b = %d, *p = %d, same: %d\n", b, *p, p == q);
    return 0;
}
```

`p = &b` меняет **сам указатель**, `*p = 20` — то, **на что** он указывает. Не путайте эти действия.

Два указателя равны, если хранят один и тот же адрес.

## Тип указателя

`int *`, `double *`, `char *` — разные типы. По типу компилятор знает, сколько байт читать по адресу и как их понимать. Присвоить `double *` адрес `int` нельзя: компилятор предупредит `incompatible pointer type`.

Сам указатель занимает одинаково, на что бы он ни указывал: на нашей платформе 4 байта, на 64-разрядной — 8.

## NULL — «никуда»

Если указывать пока не на что, указателю присваивают **`NULL`**. Перед разыменованием проверяют, что он не `NULL`:

```c
#include <stdio.h>

int main(void)
{
    int *p = NULL;

    if (p != NULL)
        printf("%d\n", *p);
    else
        printf("p points nowhere\n");
    return 0;
}
```

Разыменование `NULL` аварийно завершает программу:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int *p = NULL;

    *p = 5;
    printf("%d\n", *p);
    return 0;
}
```

Ещё опаснее указатель **без** начального значения: в нём случайный адрес, и запись портит неизвестно что.

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int *p;                 /* garbage inside */

    *p = 5;
    printf("%d\n", *p);
    return 0;
}
```

Правило: объявили указатель — сразу дайте ему адрес или `NULL`.

> [!NOTE]
> Это первое знакомство. Подробный разбор — в треке «Указатели»: [память и адреса](#/l/ptr-1-1), [разыменование и выражения вида `*p++`](#/l/ptr-1-2).

```quiz
? Что хранит переменная `int *p`?
+ адрес переменной типа `int`
- целое число
- массив

? Чему равен `x`?
| int x = 3;
| int *p = &x;
| *p = *p * 2 + 1;
= 7

? Чем `p = &b` отличается от `*p = b`?
+ первое меняет указатель, второе — переменную, на которую он указывает
- ничем
- первое меняет `b`

? Что напечатает программа?
| int a = 5, b = 8;
| int *p = &a;
| int *q = &b;
| p = q;
| *p = 1;
| printf("%d %d", a, b);
+ 5 1
- 1 8
- 1 1
> После `p = q` оба указывают на `b`.

? Что можно делать с указателем, равным `NULL`?
+ сравнивать
- разыменовывать
- записывать по нему
```

## Практика

````task
id: pointer-to-larger
title: Указатель на большее
---
Прочитайте `a`, `b` и `bonus`. Заведите указатель `best` и направьте его на **большую** из переменных `a` и `b` (при равенстве — на `a`). Затем прибавьте `bonus` к этой переменной **через указатель** и напечатайте `a b`.

Присваивать `a` и `b` напрямую нельзя.
---starter
#include <stdio.h>

int main(void)
{
    int a, b, bonus;
    int *best = NULL;

    scanf("%d %d %d", &a, &b, &bonus);

    printf("%d %d\n", a, b);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a, b, bonus;
    int *best = NULL;

    scanf("%d %d %d", &a, &b, &bonus);
    if (a >= b) {
        best = &a;
    } else {
        best = &b;
    }
    *best += bonus;
    printf("%d %d\n", a, b);
    return 0;
}
---rules
forbid /\b(a|b)\s*(\+|-)?=[^=]/ Переменные `a` и `b` меняются только через указатель.
require /\*\s*best\b[^;]*=|\*\s*best\s*\+=/ Значение изменяется через `*best`.
---tests
stdin: 10 20 5
stdout:
10 25
===
stdin: 7 3 100
stdout:
107 3
===
stdin: 4 4 1
stdout:
5 4
---hint
`best = &a;` направляет указатель на `a`, а `*best += bonus;` меняет ту переменную, на которую он указывает.
````

````task
id: pointer-selector
title: Переключатель счётчиков
---
Есть три счётчика: `red`, `green`, `blue`. Программа читает команды-символы: `r`, `g`, `b` — выбрать счётчик, `+` — увеличить выбранный на 1, `-` — уменьшить на 1. Сначала не выбран ни один; команды `+` и `-` тогда печатают `nothing selected`. В конце печатаются все три значения.

Используйте **один указатель** на выбранный счётчик: в обработке `+` и `-` не должно быть проверок, какой именно выбран.
---starter
#include <stdio.h>

int main(void)
{
    int red = 0, green = 0, blue = 0;
    int *selected = NULL;
    char command;

    while (scanf(" %c", &command) == 1) {

    }
    printf("red %d, green %d, blue %d\n", red, green, blue);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int red = 0, green = 0, blue = 0;
    int *selected = NULL;
    char command;

    while (scanf(" %c", &command) == 1) {
        switch (command) {
        case 'r':
            selected = &red;
            break;
        case 'g':
            selected = &green;
            break;
        case 'b':
            selected = &blue;
            break;
        case '+':
        case '-':
            if (selected == NULL) {
                printf("nothing selected\n");
            } else if (command == '+') {
                (*selected)++;
            } else {
                (*selected)--;
            }
            break;
        default:
            break;
        }
    }
    printf("red %d, green %d, blue %d\n", red, green, blue);
    return 0;
}
---rules
require /=\s*&\s*(red|green|blue)\b/ Указатель получает адрес счётчика.
require /\*\s*selected/ Счётчик меняется через указатель `selected`.
---tests
stdin: r + + g - b + r -
stdout:
red 1, green -1, blue 1
===
stdin: + r + -
stdout:
nothing selected
red 0, green 0, blue 0
===
stdin: g g g +
stdout:
red 0, green 1, blue 0
---hint
Увеличить переменную по указателю: `(*selected)++`. Скобки обязательны: `*selected++` сдвинул бы указатель.
````
