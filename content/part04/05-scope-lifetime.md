---
id: scope-lifetime
title: Область видимости и время жизни
summary: Локальные переменные и блоки, затенение имён, глобальные переменные и их опасности, статические локальные переменные, которые помнят значение между вызовами.
sources: Прата, гл. 12 («Scope», «Storage Duration», «Static Variables with Block Scope»); Кочан, гл. 8 («Global Variables», «Automatic and Static Variables»); King, гл. 10; Barr Group «Embedded C Coding Standard», правило 1.8
---

## Два вопроса о переменной

- **Где видно имя?** Это *область видимости* (*scope*).
- **Сколько живёт объект в памяти?** Это *время жизни* (*storage duration*).

## Локальные переменные

Переменная, объявленная в функции, видна от объявления до конца своего **блока** — ближайших фигурных скобок. Живёт она, пока выполняется этот блок. Параметры функции — тоже локальные переменные.

```c debug
#include <stdio.h>

int main(void)
{
    int a = 1;

    if (a > 0) {
        int b = 2;                  /* exists only in this block */
        printf("%d %d\n", a, b);
    }
    for (int i = 0; i < 2; i++) {
        int square = i * i;         /* created anew on every iteration */
        printf("%d ", square);
    }
    printf("\n");
    /* b, i and square do not exist here */
    return 0;
}
```

Правило: объявляйте переменную **как можно ближе** к месту использования. Чем уже область видимости, тем меньше кода нужно держать в голове.

### Затенение

Во внутреннем блоке можно объявить переменную с тем же именем. Она **затеняет** (*shadows*) внешнюю. Это законно, но почти всегда ошибка:

```c
#include <stdio.h>

int main(void)
{
    int total = 0;

    for (int i = 1; i <= 3; i++) {
        int total = 0;              /* a different variable! */
        total += i;
    }
    printf("total = %d\n", total);  /* still 0 */
    return 0;
}
```

## Глобальные переменные

Переменная, объявленная **вне** функций, видна от объявления до конца файла, всем функциям. Она живёт всё время работы программы и без инициализации равна **нулю** (у локальных — мусор).

```c debug
#include <stdio.h>

int counter;                        /* starts as 0 */

void click(void)
{
    counter++;
}

int main(void)
{
    click();
    click();
    printf("%d clicks\n", counter);
    return 0;
}
```

### Почему ими не увлекаются

Глобальные переменные выглядят удобно: не нужны параметры. Но:

- по вызову `click()` не видно, что он меняет `counter`;
- изменить переменную может **любая** функция, и ошибку приходится искать по всей программе;
- функцию нельзя перенести в другую программу без её переменных;
- функцию трудно проверить: результат зависит не только от аргументов.

Правило: передавайте данные через **параметры и результат**. Глобальными делайте то, что действительно одно на всю программу. Глобальные **константы** безопасны: `const int max_speed = 120;`.

## Статические локальные переменные

Слово `static` перед локальной переменной меняет её **время жизни**: она существует всё время работы программы и **сохраняет значение между вызовами**. Область видимости остаётся прежней — только эта функция.

```c debug
#include <stdio.h>

int next_number(void)
{
    static int number = 100;        /* initialized only once */

    number++;
    return number;
}

int main(void)
{
    for (int i = 0; i < 3; i++) {
        printf("%d\n", next_number());
    }
    return 0;
}
```

Инициализация выполняется один раз, до начала программы. Уберите `static` и сравните вывод. В отладчике `number` находится не в кадре функции, а в разделе **Global & static**.

| Переменная | Где видна | Сколько живёт | Начальное значение |
|---|---|---|---|
| локальная | в блоке | пока выполняется блок | мусор |
| `static` локальная | в блоке | всё время | 0 |
| глобальная | до конца файла | всё время | 0 |

> [!EMBEDDED]
> Статические и глобальные переменные — основной способ хранить состояние устройства между вызовами из главного цикла: таймеры, режим, счётчик дребезга. Barr Group (правило 1.8) требует объявлять `static` всё, что не нужно за пределами файла, и `volatile` — переменные, которые меняет обработчик прерывания.

```quiz
? Что напечатает программа?
| int f(void)
| {
|     static int n = 0;
|     n += 2;
|     return n;
| }
| int main(void) { f(); f(); printf("%d", f()); return 0; }
= 6

? Чему равна глобальная переменная без инициализации?
= 0

? Где видна переменная, объявленная внутри `for (int i = 0; …)`?
+ только в этом цикле
- до конца функции
- во всей программе

? Что напечатает программа?
| int x = 5;
| void f(void) { int x = 1; x++; }
| int main(void) { f(); printf("%d", x); return 0; }
+ 5
- 6
- 2
> Локальная `x` в `f` затеняет глобальную.

? Сколько раз выполняется инициализация `static int n = 10;` внутри функции?
= 1
```

## Практика

````task
id: running-average
title: Среднее по мере поступления
---
Напишите функцию `double add_sample(double x)`. Она запоминает каждое переданное значение и возвращает среднее **всех** значений с начала программы. Сами значения хранить не нужно: достаточно суммы и количества. Глобальные переменные не используйте.
---starter
#include <stdio.h>

double add_sample(double x)
{
    return x;
}

int main(void)
{
    double x;

    while (scanf("%lf", &x) == 1) {
        printf("%.2f\n", add_sample(x));
    }
    return 0;
}
---solution
#include <stdio.h>

double add_sample(double x)
{
    static double sum = 0.0;
    static int count = 0;

    sum += x;
    count++;
    return sum / count;
}

int main(void)
{
    double x;

    while (scanf("%lf", &x) == 1) {
        printf("%.2f\n", add_sample(x));
    }
    return 0;
}
---rules
require /\bstatic\b/ Состояние хранится в статических переменных.
forbid /\n(int|double|float|long)\s+\w+\s*(=[^;]*)?;/ Глобальных переменных в программе нет.
---tests
stdin: 10 20 30
stdout:
10.00
15.00
20.00
===
stdin: -4 4 1.5
stdout:
-4.00
0.00
0.50
---hint
Нужны две статические переменные: сумма и количество.
````

````task
id: remove-globals
title: Уберите глобальные переменные
---
Программа считает площадь и периметр, но все функции общаются через глобальные переменные. Перепишите её: `area` и `perimeter` должны получать размеры **параметрами** и **возвращать** результат. Вывод не меняется. Глобальных переменных остаться не должно.
---starter
#include <stdio.h>

int width, height, result;

void area(void)
{
    result = width * height;
}

void perimeter(void)
{
    result = 2 * (width + height);
}

int main(void)
{
    while (scanf("%d %d", &width, &height) == 2) {
        area();
        printf("area %d", result);
        perimeter();
        printf(", perimeter %d\n", result);
    }
    return 0;
}
---solution
#include <stdio.h>

int area(int width, int height)
{
    return width * height;
}

int perimeter(int width, int height)
{
    return 2 * (width + height);
}

int main(void)
{
    int width, height;

    while (scanf("%d %d", &width, &height) == 2) {
        printf("area %d, perimeter %d\n", area(width, height), perimeter(width, height));
    }
    return 0;
}
---rules
forbid /\bvoid\s+(area|perimeter)\s*\(/ Функции `area` и `perimeter` возвращают результат.
require /\bint\s+area\s*\(\s*int\b/ Функция `area` получает размеры параметрами.
require /\bint\s+perimeter\s*\(\s*int\b/ Функция `perimeter` получает размеры параметрами.
---tests
stdin: 3 4
stdout:
area 12, perimeter 14
===
stdin: 5 5 1 10
stdout:
area 25, perimeter 20
area 10, perimeter 22
---hint
Переменные `width` и `height` станут локальными в `main`, а `result` не понадобится вовсе.
````

````task
id: debounce-function
title: Дребезг кнопки: функция с памятью
---
Вернёмся к кнопке из практикума части 3. Оформите подавление дребезга **функцией** `bool button_pressed(bool raw)`. Её вызывают на каждом измерении. Она помнит своё состояние между вызовами и возвращает `true` **только в тот момент**, когда принято нажатие, то есть состояние сменилось с «отпущена» на «нажата». Новое состояние принимается, если оно держится **3 измерения подряд**. Сначала кнопка отпущена.

Программа печатает номера измерений, на которых функция вернула `true`.
---starter
#include <stdio.h>
#include <stdbool.h>

bool button_pressed(bool raw)
{
    return raw;
}

int main(void)
{
    int raw, number = 0;

    while (scanf("%d", &raw) == 1) {
        number++;
        if (button_pressed(raw)) {
            printf("pressed at %d\n", number);
        }
    }
    printf("total samples: %d\n", number);
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define STABLE 3

bool button_pressed(bool raw)
{
    static bool state = false;
    static int run = 0;

    if (raw == state) {
        run = 0;
        return false;
    }
    run++;
    if (run < STABLE) {
        return false;
    }
    run = 0;
    state = raw;
    return state;
}

int main(void)
{
    int raw, number = 0;

    while (scanf("%d", &raw) == 1) {
        number++;
        if (button_pressed(raw)) {
            printf("pressed at %d\n", number);
        }
    }
    printf("total samples: %d\n", number);
    return 0;
}
---tests
stdin: 0 0 1 1 1 1 0 0 0
stdout:
pressed at 5
total samples: 9
===
stdin: 1 1 1 0 0 0 1 1 1 1
stdout:
pressed at 3
pressed at 9
total samples: 10
===
stdin: 1 0 1 1 0 1 1
stdout:
total samples: 7
===
stdin: 1 1 1 0 0 1 1 1 1 1
stdout:
pressed at 3
total samples: 10
---hint
Функции нужны две статические переменные: принятое состояние и счётчик измерений, которые от него отличаются.
````
