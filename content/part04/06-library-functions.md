---
id: library-functions
title: Библиотечные функции и случайные числа
summary: Как читать описание функции, обзор math.h и stdlib.h, случайные числа rand и srand, число в диапазоне, exit и код завершения, проверки assert.
sources: Прата, гл. 12 («A Random-Number Function and a Static Variable», «Roll 'Em») и 16; King, гл. 9.5, 23.3 и 26.2; Шилдт «Полный справочник по C», гл. 13–17; C Standard Library Tutorial
---

## Как читать описание функции

Главное в описании — **прототип**. По нему видно, что передать и что получится:

```c norun
double pow(double x, double y);     /* math.h: x to the power of y */
int abs(int n);                     /* stdlib.h: absolute value of an int */
double fabs(double x);              /* math.h: absolute value of a double */
int isdigit(int c);                 /* ctype.h: nonzero if c is a digit */
```

Три вопроса к любой функции: какой **заголовок** подключить, какие **типы** у параметров и результата, что она делает в **особых случаях** (ноль, отрицательное число, ошибка).

Путаница `abs` и `fabs` — частая ошибка: `abs(-2.7)` сначала превратит −2.7 в целое −2 и вернёт 2.

## math.h

| Функция | Результат |
|---|---|
| `sqrt(x)`, `cbrt(x)` | квадратный, кубический корень |
| `pow(x, y)` | x в степени y |
| `fabs(x)` | модуль |
| `floor(x)`, `ceil(x)` | округление вниз, вверх |
| `round(x)` | до ближайшего целого, половины — от нуля |
| `fmod(x, y)` | остаток от деления вещественных чисел |
| `sin(x)`, `cos(x)`, `tan(x)` | угол **в радианах** |
| `exp(x)`, `log(x)`, `log10(x)` | e в степени x, натуральный и десятичный логарифм |

```c
#include <stdio.h>
#include <math.h>

#define PI 3.14159265358979323846

int main(void)
{
    printf("floor %.0f, ceil %.0f, round %.0f\n", floor(-2.5), ceil(-2.5), round(-2.5));
    printf("sin 30 degrees = %.3f\n", sin(30 * PI / 180));
    printf("2^0.5 = %.5f\n", pow(2, 0.5));
    printf("7.5 mod 2 = %.1f\n", fmod(7.5, 2));
    return 0;
}
```

> [!NOTE]
> В Linux при сборке с `math.h` нужно добавить библиотеку: `gcc prog.c -lm`. Без `-lm` компоновщик сообщит `undefined reference`.

## Случайные числа

`rand()` из `<stdlib.h>` возвращает псевдослучайное целое от 0 до `RAND_MAX`. «Псевдо» — потому что числа вычисляются по формуле из предыдущего. Начальное значение задаёт `srand`. Одинаковое начальное значение даёт **одинаковую** последовательность:

```c
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    srand(42);                          /* the seed */
    for (int i = 0; i < 5; i++) {
        printf("%d ", rand());
    }
    printf("\n");
    srand(42);                          /* the same seed again */
    printf("%d\n", rand());
    return 0;
}
```

Это удобно при отладке: ошибка повторится. Чтобы числа каждый раз были разными, начальным значением делают текущее время: `srand(time(NULL));` с заголовком `<time.h>`. Вызывают `srand` **один раз**, в начале программы.

### Число в диапазоне

Остаток от деления на `n` лежит от 0 до `n - 1`. Поэтому число от `low` до `high` включительно:

```c stdin="10"
#include <stdio.h>
#include <stdlib.h>

/* random_int: a random number from low to high inclusive */
int random_int(int low, int high)
{
    return low + rand() % (high - low + 1);
}

int main(void)
{
    int n;

    scanf("%d", &n);
    srand(2024);
    for (int i = 0; i < n; i++) {
        printf("%d ", random_int(1, 6));
    }
    printf("\n");
    return 0;
}
```

`rand()` годится для игр и учебных задач. Для паролей и шифрования она **непригодна**: её числа легко предсказать.

> [!NOTE]
> Формулу `rand` стандарт не задаёт, поэтому в Windows и Linux числа различаются. Учебная машина повторяет поведение MinGW.

## Завершение программы: exit

`return` завершает функцию, а `exit(код)` из `<stdlib.h>` — **всю программу**, из любого места. Код 0 (`EXIT_SUCCESS`) означает успех, другой (`EXIT_FAILURE`) — ошибку. Его видит операционная система.

```c stdin="5 x"
#include <stdio.h>
#include <stdlib.h>

/* read_int: read a number or stop the program */
int read_int(void)
{
    int n;

    if (scanf("%d", &n) != 1) {
        printf("error: a number is expected\n");
        exit(EXIT_FAILURE);
    }
    return n;
}

int main(void)
{
    int a = read_int();
    printf("first number: %d\n", a);
    int b = read_int();
    printf("sum: %d\n", a + b);         /* not reached for this input */
    return 0;
}
```

## Проверка предположений: assert

`assert(условие)` из `<assert.h>` ничего не делает, если условие верно, и **аварийно останавливает** программу с номером строки, если нет. Так проверяют то, что обязано выполняться, — например, допустимость параметров:

```c error="runtime"
#include <stdio.h>
#include <assert.h>

/* percent: part as a percentage of whole; whole must be positive */
int percent(int part, int whole)
{
    assert(whole > 0);
    return part * 100 / whole;
}

int main(void)
{
    printf("%d%%\n", percent(30, 60));
    printf("%d%%\n", percent(30, 0));       /* a bug in the program */
    return 0;
}
```

`assert` — для ошибок **программиста**. Неправильный ввод пользователя проверяют обычным `if`. Если перед `#include <assert.h>` написать `#define NDEBUG`, все проверки исчезнут из программы.

```quiz
? Чему равно `abs(-2.7)`?
+ 2
- 2.7
- 3
> `abs` принимает `int`: −2.7 превращается в −2.

? Какое выражение даёт случайное число от 1 до 6?
+ `1 + rand() % 6`
- `rand() % 6`
- `rand() % 7`

? Что будет, если `srand` вызвать дважды с одним значением?
+ последовательность начнётся сначала
- числа станут «случайнее»
- ошибка

? Чему равно `floor(-2.5)`?
= -3

? Для чего предназначен `assert`?
+ для ошибок в самой программе
- для проверки ввода пользователя
- для печати отладочных сообщений
```

## Практика

````task
id: distance-function
title: Расстояние между точками
---
Напишите функцию `distance(x1, y1, x2, y2)` — расстояние между точками на плоскости, и `is_inside(x, y, r)` — лежит ли точка внутри круга радиуса `r` с центром в начале координат (граница считается внутренней). Используйте во второй функции первую.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <math.h>

double distance(double x1, double y1, double x2, double y2)
{
    return 0;
}

bool is_inside(double x, double y, double r)
{
    return false;
}

int main(void)
{
    double x, y, r;

    while (scanf("%lf %lf %lf", &x, &y, &r) == 3) {
        printf("%.3f %s\n", distance(0, 0, x, y), is_inside(x, y, r) ? "inside" : "outside");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <math.h>

double distance(double x1, double y1, double x2, double y2)
{
    double dx = x2 - x1;
    double dy = y2 - y1;

    return sqrt(dx * dx + dy * dy);
}

bool is_inside(double x, double y, double r)
{
    return distance(0, 0, x, y) <= r;
}

int main(void)
{
    double x, y, r;

    while (scanf("%lf %lf %lf", &x, &y, &r) == 3) {
        printf("%.3f %s\n", distance(0, 0, x, y), is_inside(x, y, r) ? "inside" : "outside");
    }
    return 0;
}
---tests
stdin: 3 4 5 1 1 1
stdout:
5.000 inside
1.414 outside
===
stdin: -6 8 12 0 0 0
stdout:
10.000 inside
0.000 inside
---hint
По теореме Пифагора: корень из суммы квадратов разностей координат.
````

````task
id: dice-statistics
title: Бросаем кости
---
Программа бросает **две** шестигранные кости `n` раз и считает, сколько раз выпала сумма 7 и сколько раз — дубль (одинаковые числа). Начальное значение для `srand` и `n` читаются из ввода.

Напишите функцию `roll(void)`, возвращающую число от 1 до 6 по формуле `rand() % 6 + 1`, и допишите `main`. Первой бросается первая кость, второй — вторая.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    unsigned seed;
    int n, sevens = 0, doubles = 0;

    scanf("%u %d", &seed, &n);
    srand(seed);

    printf("sevens %d, doubles %d\n", sevens, doubles);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

int roll(void)
{
    return rand() % 6 + 1;
}

int main(void)
{
    unsigned seed;
    int n, sevens = 0, doubles = 0;

    scanf("%u %d", &seed, &n);
    srand(seed);
    for (int i = 0; i < n; i++) {
        int first = roll();
        int second = roll();
        if (first + second == 7) {
            sevens++;
        }
        if (first == second) {
            doubles++;
        }
    }
    printf("sevens %d, doubles %d\n", sevens, doubles);
    return 0;
}
---rules
require /\bint\s+roll\s*\(\s*void\s*\)/ Есть функция `int roll(void)`.
---tests
stdin: 1 100
stdout:
sevens 21, doubles 13
===
stdin: 42 6000
stdout:
sevens 1032, doubles 955
===
stdin: 7 0
stdout:
sevens 0, doubles 0
---hint
Результаты двух бросков сохраните в отдельных переменных: порядок двух вызовов в одном выражении не определён.
````
