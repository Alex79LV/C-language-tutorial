---
id: switch-statement
title: Выбор варианта: switch
summary: Инструкция switch, метки case и default, зачем нужен break, намеренное проваливание, несколько меток на одно действие, switch с перечислением enum и сравнение с else if.
sources: Прата, гл. 7 («Multiple Choice: switch and break»); Кочан, гл. 6; Шилдт «Полный справочник по C», гл. 3; King, гл. 5.3; Barr Group «Embedded C Coding Standard», правило 8.3
---

## Одна переменная — много значений

Когда одно и то же целое выражение сравнивают с набором констант, вместо цепочки `else if` удобнее `switch`:

```c debug stdin="3"
#include <stdio.h>

int main(void)
{
    int day;

    scanf("%d", &day);
    switch (day) {
    case 1:
        printf("Monday\n");
        break;
    case 2:
        printf("Tuesday\n");
        break;
    case 3:
        printf("Wednesday\n");
        break;
    default:
        printf("another day\n");
        break;
    }
    printf("done\n");
    return 0;
}
```

`switch` вычисляет выражение в скобках и **переходит** на метку `case` с таким же значением. Если её нет, выполняется `default`, а если нет и `default` — ничего. `break` заканчивает `switch`. Пройдите пример по [блок-схеме](#/flow/switch).

Ограничения:

- выражение — **целое** (`int`, `char`, `enum`); вещественные числа и строки не годятся;
- после `case` стоит **константа**: `case 5:`, `case 'a':`, `case MAX:`. Переменные и диапазоны не допускаются;
- две метки с одинаковым значением — ошибка компиляции.

## Символы: простой калькулятор

Символ — это число, поэтому `switch` хорошо подходит для команд:

```c stdin="12 * 5"
#include <stdio.h>

int main(void)
{
    double a, b;
    char op;

    if (scanf("%lf %c %lf", &a, &op, &b) != 3) {
        printf("bad input\n");
        return 1;
    }
    switch (op) {
    case '+':
        printf("%g\n", a + b);
        break;
    case '-':
        printf("%g\n", a - b);
        break;
    case '*':
        printf("%g\n", a * b);
        break;
    case '/':
        if (b != 0.0)
            printf("%g\n", a / b);
        else
            printf("division by zero\n");
        break;
    default:
        printf("unknown operator '%c'\n", op);
        break;
    }
    return 0;
}
```

## Без break: проваливание

Метка `case` — только точка входа. Если `break` нет, выполнение **проваливается** (*fall through*) в следующий вариант:

```c stdin="2"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    switch (n) {
    case 1: printf("one\n");
    case 2: printf("two\n");
    case 3: printf("three\n");
    }
    return 0;
}
```

Для `2` печатаются и `two`, и `three` ([схема](#/flow/switch-fall)). Чаще всего это забытый `break`, самая известная ошибка со `switch`. Компилятор с `-Wextra` может о ней предупредить.

### Несколько меток на одно действие

Полезный случай проваливания — **пустые** варианты. Они объединяют значения в группу:

```c stdin="e"
#include <stdio.h>

int main(void)
{
    char c;

    scanf(" %c", &c);
    switch (c) {
    case 'a': case 'e': case 'i': case 'o': case 'u':
        printf("vowel\n");
        break;
    default:
        printf("not a vowel\n");
        break;
    }
    return 0;
}
```

## switch и enum

Числа 1, 2, 3 в метках ничего не говорят читателю. Инструкция `enum` даёт целым константам имена: первая получает значение 0, следующая 1 и так далее.

```c stdin="2"
#include <stdio.h>

enum light { RED, YELLOW, GREEN };

int main(void)
{
    int state;

    scanf("%d", &state);
    switch (state) {
    case RED:
        printf("stop\n");
        break;
    case YELLOW:
        printf("get ready\n");
        break;
    case GREEN:
        printf("go\n");
        break;
    default:
        printf("the light is broken\n");
        break;
    }
    return 0;
}
```

> [!EMBEDDED]
> `switch` по переменной-состоянию — основа **конечных автоматов**: так пишут обработку протоколов, кнопок и режимов работы устройства. Barr Group (правило 8.3) требует ветку `default` в каждом `switch`, а намеренное проваливание — обязательно пояснять комментарием, например `/* fall through */`.

## switch или else if?

| `switch` | `else if` |
|---|---|
| одно целое выражение | любые условия |
| сравнение с константами | диапазоны, вещественные числа, несколько переменных |
| компилятор может построить таблицу переходов | проверки идут по порядку |

```quiz
? Какого типа может быть выражение в `switch`?
+ целого, в том числе `char`
- любого
- `double`

? Что напечатает программа?
| switch (1) {
| case 1: printf("A");
| case 2: printf("B"); break;
| default: printf("C");
| }
- A
+ AB
- ABC
> После `A` нет `break`, выполнение проваливается до `break` второго варианта.

? Что произойдёт, если ни одна метка не подошла и `default` нет?
+ ничего, выполнение продолжится после `switch`
- ошибка выполнения
- выполнится первый вариант

? Какая запись допустима?
+ `case 'x':`
- `case x > 5:`
- `case 1..5:`
> После `case` должна стоять целая константа.

? `enum size { SMALL, MEDIUM, LARGE };` Чему равно `LARGE`?
= 2
```

## Практика

````task
id: days-in-month
title: Дней в месяце
---
Прочитайте номер месяца (1–12) и напечатайте число дней в нём для невисокосного года. Для других значений напечатайте `invalid`. Используйте `switch` и сгруппируйте одинаковые варианты.
---starter
#include <stdio.h>

int main(void)
{
    int month;
    scanf("%d", &month);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int month;
    scanf("%d", &month);
    switch (month) {
    case 2:
        printf("28\n");
        break;
    case 4: case 6: case 9: case 11:
        printf("30\n");
        break;
    case 1: case 3: case 5: case 7: case 8: case 10: case 12:
        printf("31\n");
        break;
    default:
        printf("invalid\n");
        break;
    }
    return 0;
}
---rules
require /\bswitch\s*\(/ В программе используется `switch`.
---tests
stdin: 2
stdout:
28
===
stdin: 11
stdout:
30
===
stdin: 8
stdout:
31
===
stdin: 13
stdout:
invalid
===
stdin: 0
stdout:
invalid
---hint
Апрель, июнь, сентябрь и ноябрь — по 30 дней. Метки можно писать подряд: `case 4: case 6:`.
````

````task
id: fix-switch
title: Найдите ошибку
---
Программа должна печатать цену напитка по букве: `t` — чай 50, `c` — кофе 80, `w` — вода 20, всё остальное — `unknown`. Буквы могут быть и заглавными. Она компилируется, но работает неправильно. Исправьте её.
---starter
#include <stdio.h>

int main(void)
{
    char drink;
    int price = 0;

    scanf(" %c", &drink);
    switch (drink) {
    case 't':
        price = 50;
    case 'c':
        price = 80;
    case 'w':
        price = 20;
    default:
        printf("unknown\n");
    }
    printf("%d\n", price);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    char drink;
    int price = 0;

    scanf(" %c", &drink);
    switch (drink) {
    case 't': case 'T':
        price = 50;
        break;
    case 'c': case 'C':
        price = 80;
        break;
    case 'w': case 'W':
        price = 20;
        break;
    default:
        break;
    }
    if (price == 0) {
        printf("unknown\n");
    } else {
        printf("%d\n", price);
    }
    return 0;
}
---tests
stdin: t
stdout:
50
===
stdin: C
stdout:
80
===
stdin: w
stdout:
20
===
stdin: x
stdout:
unknown
---hint
Пройдите программу в отладчике со вводом `t` и посмотрите, сколько раз меняется `price`.
---hint
Для неизвестного напитка не должно печататься число. Как отличить этот случай после `switch`?
````

````task
id: traffic-light
title: Автомат светофора
---
Светофор имеет состояния RED, YELLOW, GREEN. Прочитайте текущее состояние числом (0 — RED, 1 — YELLOW, 2 — GREEN) и признак кнопки пешехода (0 или 1) и напечатайте следующее состояние словом:

- RED → `GREEN`;
- GREEN → `YELLOW`, но только если нажата кнопка, иначе остаётся `GREEN`;
- YELLOW → `RED`;
- любое другое число → `RED` (безопасное состояние).

Объявите `enum` и используйте его имена в метках `case`.
---starter
#include <stdio.h>

int main(void)
{
    int state, button;
    scanf("%d %d", &state, &button);

    return 0;
}
---solution
#include <stdio.h>

enum light { RED, YELLOW, GREEN };

int main(void)
{
    int state, button;
    scanf("%d %d", &state, &button);
    switch (state) {
    case RED:
        printf("GREEN\n");
        break;
    case GREEN:
        if (button) {
            printf("YELLOW\n");
        } else {
            printf("GREEN\n");
        }
        break;
    case YELLOW:
    default:
        printf("RED\n");
        break;
    }
    return 0;
}
---rules
require /\benum\b/ Состояния описаны перечислением `enum`.
require /\bcase\s+[A-Za-z_]/ В метках `case` стоят имена состояний.
---tests
stdin: 0 0
stdout:
GREEN
===
stdin: 2 0
stdout:
GREEN
===
stdin: 2 1
stdout:
YELLOW
===
stdin: 1 1
stdout:
RED
===
stdin: 7 0
stdout:
RED
---hint
`enum light { RED, YELLOW, GREEN };` — значения 0, 1 и 2 получатся сами.
````
