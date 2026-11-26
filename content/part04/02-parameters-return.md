---
id: parameters-return
title: Параметры и результат
summary: Инструкция return, функции в выражениях, несколько точек выхода, функции-проверки с результатом bool, преобразование типов при вызове и возврате. Что будет, если забыть return.
sources: Прата, гл. 9 («Returning a Value from a Function with return», «Function Types»); Кочан, гл. 8; King, гл. 9.1–9.4; Barr Group «Embedded C Coding Standard», правило 6.2
---

## Функция, которая вычисляет

Вместо `void` можно указать тип результата и вернуть значение инструкцией **`return`**:

```c debug stdin="3 4"
#include <stdio.h>
#include <math.h>

double hypotenuse(double a, double b)
{
    return sqrt(a * a + b * b);
}

int main(void)
{
    double a, b;

    scanf("%lf %lf", &a, &b);
    double c = hypotenuse(a, b);
    printf("c = %.2f\n", c);
    printf("twice as long: %.2f\n", 2 * hypotenuse(a, b));
    return 0;
}
```

Вызов такой функции — **выражение**: его можно присвоить, напечатать, подставить в формулу или в другой вызов. Порядок событий показывает [блок-схема вызова](#/flow/call).

`return` делает две вещи: задаёт результат и **немедленно** завершает функцию. Всё, что написано после него, не выполнится.

### Печатать или возвращать?

Функция, которая **возвращает** значение, полезнее функции, которая его печатает: результат можно использовать дальше. Хорошее правило: вычисления и ввод-вывод держать в разных функциях.

## Несколько return

Функция может вернуть результат из разных мест. Это избавляет от лишних `else`:

```c stdin="-5 0 12"
#include <stdio.h>

/* sign: -1, 0 or 1 */
int sign(int n)
{
    if (n > 0) {
        return 1;
    }
    if (n < 0) {
        return -1;
    }
    return 0;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("sign(%d) = %d\n", n, sign(n));
    }
    return 0;
}
```

`return` выходит и из любых циклов, даже вложенных. В функции без результата пишут просто `return;`.

> [!NOTE]
> Barr Group (правило 6.2) **предпочитает** одну точку выхода — `return` в конце. Так проще убедиться, что перед выходом сделано всё нужное. Короткие проверки в начале функции обычно допускают. Выберите один стиль и придерживайтесь его.

## Функции-проверки

Функция, отвечающая на вопрос «да или нет», возвращает `bool`. Её имя удобно начинать с `is_` или `has_`, тогда условие читается как фраза:

```c stdin="2 15 97 1"
#include <stdio.h>
#include <stdbool.h>

bool is_prime(int n)
{
    if (n < 2) {
        return false;
    }
    for (int d = 2; d <= n / d; d++) {
        if (n % d == 0) {
            return false;               /* leaves the loop and the function */
        }
    }
    return true;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        if (is_prime(n)) {
            printf("%d is prime\n", n);
        } else {
            printf("%d is not prime\n", n);
        }
    }
    return 0;
}
```

Сравните с проверкой на простоту из урока 3.8: флаг и `break` больше не нужны.

Не пишите `if (n % 2 == 0) return true; else return false;` — достаточно `return n % 2 == 0;`.

## Типы при вызове и возврате

Аргументы **преобразуются** к типам параметров, а результат — к типу функции, как при присваивании:

```c
#include <stdio.h>

int whole(double x)
{
    return x;                   /* the fraction is dropped */
}

double half(int n)
{
    return n / 2;               /* integer division happens first! */
}

double real_half(int n)
{
    return n / 2.0;
}

int main(void)
{
    printf("%d\n", whole(7.9));
    printf("%d\n", whole(5));       /* int 5 becomes double 5.0 */
    printf("%.1f %.1f\n", half(7), real_half(7));
    return 0;
}
```

Тип `double` у функции `half` не помогает: деление целых выполнилось раньше, чем результат стал вещественным.

## Забытый return

Если функция с результатом дошла до конца без `return`, а вызывающий использует её значение, поведение **не определено**: может получиться что угодно.

```c norun
int max(int a, int b)
{
    if (a > b) {
        return a;
    }
    /* nothing is returned when a <= b */
}
```

gcc предупреждает: `control reaches end of non-void function`. Проверяйте, что **каждый** путь через функцию заканчивается `return`. Единственное исключение — `main`: если она дошла до конца, считается, что вернула 0.

```quiz
? Что напечатает программа?
| int f(int x)
| {
|     return x * 2;
|     printf("A");
| }
| int main(void) { printf("%d", f(3)); return 0; }
+ 6
- A6
- 6A
> `return` сразу завершает функцию.

? Чему равно `square(square(2))`, если `square(x)` возвращает `x * x`?
= 16

? Что вернёт `int f(void) { return 2.9; }`?
= 2
> Результат преобразуется к типу функции, дробная часть отбрасывается.

? Как короче записать `if (a < b) return true; else return false;`?
+ `return a < b;`
- `return a;`
- `if (a < b);`

? Что будет, если использовать результат функции, которая завершилась без `return`?
+ поведение не определено
- результат равен 0
- программа не скомпилируется
```

## Практика

````task
id: max-of-three
title: Наибольшее из трёх
---
Напишите функцию `max2(int a, int b)`, которая возвращает большее из двух чисел, и функцию `max3(int a, int b, int c)`, которая находит большее из трёх **через вызовы `max2`**.
---starter
#include <stdio.h>

int max2(int a, int b)
{
    return 0;
}

int max3(int a, int b, int c)
{
    return 0;
}

int main(void)
{
    int a, b, c;

    while (scanf("%d %d %d", &a, &b, &c) == 3) {
        printf("%d\n", max3(a, b, c));
    }
    return 0;
}
---solution
#include <stdio.h>

int max2(int a, int b)
{
    return a > b ? a : b;
}

int max3(int a, int b, int c)
{
    return max2(max2(a, b), c);
}

int main(void)
{
    int a, b, c;

    while (scanf("%d %d %d", &a, &b, &c) == 3) {
        printf("%d\n", max3(a, b, c));
    }
    return 0;
}
---rules
require /\bmax3\s*\(\s*int[\s\S]*\bmax2\s*\(/ Функция `max3` вызывает `max2`.
---tests
stdin: 1 2 3 9 4 7 5 8 5
stdout:
3
9
8
===
stdin: -5 -9 -7 0 0 0
stdout:
-5
0
---hint
Аргументом вызова может быть другой вызов: `max2(max2(a, b), c)`.
````

````task
id: celsius-table
title: Таблица температур
---
Напишите функцию `to_fahrenheit(double c)`: F = C · 9 / 5 + 32 — и `is_dangerous(double c)`, которая возвращает `true`, если температура **ниже** −20 или **выше** 45. Программа читает начало, конец и шаг и печатает таблицу. Опасные температуры отмечаются восклицательным знаком.
---starter
#include <stdio.h>
#include <stdbool.h>

double to_fahrenheit(double c)
{
    return 0;
}

bool is_dangerous(double c)
{
    return false;
}

int main(void)
{
    int from, to, step;

    scanf("%d %d %d", &from, &to, &step);
    for (int c = from; c <= to; c += step) {
        printf("%4d C = %6.1f F%s\n", c, to_fahrenheit(c), is_dangerous(c) ? " !" : "");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

double to_fahrenheit(double c)
{
    return c * 9 / 5 + 32;
}

bool is_dangerous(double c)
{
    return c < -20 || c > 45;
}

int main(void)
{
    int from, to, step;

    scanf("%d %d %d", &from, &to, &step);
    for (int c = from; c <= to; c += step) {
        printf("%4d C = %6.1f F%s\n", c, to_fahrenheit(c), is_dangerous(c) ? " !" : "");
    }
    return 0;
}
---tests
stdin: -40 60 20
stdout:
 -40 C =  -40.0 F !
 -20 C =   -4.0 F
   0 C =   32.0 F
  20 C =   68.0 F
  40 C =  104.0 F
  60 C =  140.0 F !
===
stdin: 44 46 1
stdout:
  44 C =  111.2 F
  45 C =  113.0 F
  46 C =  114.8 F !
---hint
`9 / 5` в целых числах равно 1. Параметр `c` — `double`, поэтому начните выражение с него: `c * 9 / 5`.
````

````task
id: fix-return
title: Найдите ошибку
---
Функция `count_divisors` должна возвращать количество делителей положительного числа, включая 1 и само число. Программа компилируется, но ответы неверны. Исправьте функцию; `main` не меняйте.
---starter
#include <stdio.h>

int count_divisors(int n)
{
    int count = 0;

    for (int d = 1; d < n; d++) {
        if (n % d == 0) {
            count++;
            return count;
        }
    }
    return count;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d\n", count_divisors(n));
    }
    return 0;
}
---solution
#include <stdio.h>

int count_divisors(int n)
{
    int count = 0;

    for (int d = 1; d <= n; d++) {
        if (n % d == 0) {
            count++;
        }
    }
    return count;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d\n", count_divisors(n));
    }
    return 0;
}
---tests
stdin: 6 7 1 36
stdout:
4
2
1
9
===
stdin: 100 97
stdout:
9
2
---hint
Пройдите функцию в отладчике для числа 6. Когда она заканчивается?
---hint
Ошибок две: одна с `return`, другая — с границей цикла.
````
