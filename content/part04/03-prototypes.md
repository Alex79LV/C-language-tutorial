---
id: prototypes
title: Прототипы функций
summary: Почему порядок функций важен, объявление и определение, прототип, чем (void) отличается от пустых скобок, как компилятор проверяет вызовы, что на самом деле лежит в заголовках.
sources: Прата, гл. 9 («ANSI C Function Prototyping»); Кочан, гл. 8 («Function Prototype Declaration»); King, гл. 9.2; Barr Group «Embedded C Coding Standard», правило 6.2
---

## Компилятор читает сверху вниз

Встретив вызов, компилятор должен уже знать функцию: какие у неё параметры и что она возвращает. Если функция определена **ниже** места вызова, он её ещё не видел:

```c error="compile"
#include <stdio.h>

int main(void)
{
    printf("%.1f\n", average(3, 4));    /* not declared yet */
    return 0;
}

double average(double a, double b)
{
    return (a + b) / 2;
}
```

В старом Си компилятор предположил бы, что функция возвращает `int`, и программа могла бы собраться и считать неправильно. Начиная с C99 это ошибка, хотя некоторые компиляторы ограничиваются предупреждением `implicit declaration of function`. Относитесь к нему как к ошибке.

Есть два решения: определять функции выше вызовов или написать **прототип**.

## Прототип

**Прототип** — объявление функции без тела, с точкой с запятой. Он сообщает всё, что нужно для проверки вызова:

```c debug
#include <stdio.h>

double average(double a, double b);     /* prototype */

int main(void)
{
    printf("%.1f\n", average(3, 4));
    return 0;
}

double average(double a, double b)      /* definition */
{
    return (a + b) / 2;
}
```

- **Объявление** говорит, что функция существует и как её вызывать. Объявлений может быть много.
- **Определение** содержит тело. Оно одно.

Имена параметров в прототипе необязательны: `double average(double, double);` тоже правильно. Но с именами он служит ещё и описанием.

Обычный порядок файла: заголовки, константы, прототипы, `main`, затем остальные функции. Читатель сначала видит главное, а подробности — потом.

## Что проверяет компилятор

Зная прототип, компилятор находит ошибки в вызовах:

```c error="compile"
#include <stdio.h>

int area(int width, int height);

int main(void)
{
    printf("%d\n", area(5));            /* too few arguments */
    printf("%d\n", area(5, 2, 1));      /* too many arguments */
    return 0;
}

int area(int width, int height)
{
    return width * height;
}
```

Ещё он преобразует аргументы к нужным типам: в `average(3, 4)` целые 3 и 4 становятся `double`. Без прототипа этого не произошло бы.

Если прототип и определение не совпадают, компилятор сообщит `conflicting types`.

## (void) и пустые скобки

До C23 пустые скобки в **объявлении** означают «параметры неизвестны», и компилятор перестаёт их проверять. Чтобы сказать «параметров нет», пишут `void`:

```c norun
int read_sensor();          /* old style: any arguments are accepted */
int read_sensor(void);      /* no parameters: arguments are an error */
```

Поэтому в этом учебнике всегда `int main(void)`. В C23 обе записи наконец означают одно и то же.

## Что в заголовках

Теперь понятно, зачем нужна строка `#include <stdio.h>`. Заголовок содержит **прототипы** библиотечных функций, в том числе `printf`, а их код лежит в библиотеке и подключается компоновщиком ([схема сборки](#/flow/build)). Без заголовка компилятор не знает, как вызывать функцию.

> [!EMBEDDED]
> Barr Group (правило 6.2) требует прототип для каждой функции, доступной из других файлов, причём в заголовочном файле модуля. Функции, нужные только внутри файла, объявляют со словом `static`. О программах из нескольких файлов — часть 8.

```quiz
? Чем прототип отличается от определения?
+ у прототипа нет тела
- прототип пишут после `main`
- прототип не имеет типа

? Что означает `int f(void);`?
+ у функции нет параметров
- функция ничего не возвращает
- параметры неизвестны

? Сколько определений может быть у функции?
= 1

? Зачем подключают `math.h`?
+ в нём прототипы математических функций
- в нём код математических функций
- без него не работает умножение

? Что сделает компилятор с вызовом `average(3, 4)`, зная прототип `double average(double, double);`?
+ преобразует 3 и 4 в `double`
- сообщит об ошибке
- передаст целые числа как есть
```

## Практика

````task
id: add-prototypes
title: Добавьте прототипы
---
Программа написана «сверху вниз»: `main` первой, функции после неё. Она не собирается. Добавьте прототипы, **не меняя порядок** функций и их код.
---starter
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int year;

    while (scanf("%d", &year) == 1) {
        printf("%d: %d days, ends with %d\n", year, days_in_year(year), last_digit(year));
    }
    return 0;
}

int days_in_year(int year)
{
    return is_leap(year) ? 366 : 365;
}

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int last_digit(int n)
{
    return n % 10;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int days_in_year(int year);
bool is_leap(int year);
int last_digit(int n);

int main(void)
{
    int year;

    while (scanf("%d", &year) == 1) {
        printf("%d: %d days, ends with %d\n", year, days_in_year(year), last_digit(year));
    }
    return 0;
}

int days_in_year(int year)
{
    return is_leap(year) ? 366 : 365;
}

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int last_digit(int n)
{
    return n % 10;
}
---rules
require /int\s+main[\s\S]*int\s+days_in_year\s*\([^)]*\)\s*\{/ Функции по-прежнему определены после `main`.
require /\bbool\s+is_leap\s*\([^)]*\)\s*;/ У функции `is_leap` есть прототип.
---tests
stdin: 2024 2023
stdout:
2024: 366 days, ends with 4
2023: 365 days, ends with 3
===
stdin: 1900 2000
stdout:
1900: 365 days, ends with 0
2000: 366 days, ends with 0
---hint
Прототип — первая строка определения с точкой с запятой на конце. Все три помещаются перед `main`.
````

````task
id: write-from-prototype
title: Функции по прототипам
---
В заготовке даны прототипы и `main`. Напишите определения:

- `digit_count(n)` — сколько цифр в неотрицательном числе (у нуля одна);
- `digit_at(n, position)` — цифра на месте `position`, считая **справа с нуля**: `digit_at(472, 0)` равно 2. Если цифры нет, вернуть 0;
- `is_palindrome(n)` — читается ли число одинаково в обе стороны. Используйте первые две функции.
---starter
#include <stdio.h>
#include <stdbool.h>

int digit_count(int n);
int digit_at(int n, int position);
bool is_palindrome(int n);

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d: %d digits, first %d, %s\n", n, digit_count(n), digit_at(n, digit_count(n) - 1),
               is_palindrome(n) ? "palindrome" : "ordinary");
    }
    return 0;
}

int digit_count(int n)
{
    return 0;
}

int digit_at(int n, int position)
{
    return 0;
}

bool is_palindrome(int n)
{
    return false;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int digit_count(int n);
int digit_at(int n, int position);
bool is_palindrome(int n);

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d: %d digits, first %d, %s\n", n, digit_count(n), digit_at(n, digit_count(n) - 1),
               is_palindrome(n) ? "palindrome" : "ordinary");
    }
    return 0;
}

int digit_count(int n)
{
    int count = 1;

    while (n >= 10) {
        n /= 10;
        count++;
    }
    return count;
}

int digit_at(int n, int position)
{
    for (int i = 0; i < position; i++) {
        n /= 10;
    }
    return n % 10;
}

bool is_palindrome(int n)
{
    int count = digit_count(n);

    for (int i = 0; i < count / 2; i++) {
        if (digit_at(n, i) != digit_at(n, count - 1 - i)) {
            return false;
        }
    }
    return true;
}
---tests
stdin: 472 12321 0 1221 10
stdout:
472: 3 digits, first 4, ordinary
12321: 5 digits, first 1, palindrome
0: 1 digits, first 0, palindrome
1221: 4 digits, first 1, palindrome
10: 2 digits, first 1, ordinary
===
stdin: 123421 7
stdout:
123421: 6 digits, first 1, ordinary
7: 1 digits, first 7, palindrome
---hint
Сравнивайте цифру с номером `i` справа и цифру с номером `count - 1 - i`. Достаточно пройти половину числа.
````
