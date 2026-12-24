---
id: warmup-4
title: Разминка: маленькие функции
summary: Пять коротких задач, в каждой — одна функция. Памятка: как прочитать заголовок функции, чем return отличается от printf.
sources: Задачи составлены для этого учебника
---

В этих задачах `main` уже написан, от вас нужна только функция. Начинайте с её заголовка — он отвечает на два вопроса: **что дают** функции и **что она возвращает**.

```c
#include <stdio.h>

// takes hours and minutes, returns minutes
int to_minutes(int hours, int minutes)
{
    return hours * 60 + minutes;
}

// takes a number, returns nothing: it only prints
void print_minutes(int total)
{
    printf("%d min\n", total);
}

int main(void)
{
    int t = to_minutes(2, 15);
    print_minutes(t);
    return 0;
}
```

| | `return` | `printf` |
|---|---|---|
| Что делает | отдаёт значение тому, кто вызвал | показывает текст на экране |
| Можно ли считать дальше | да: `to_minutes(1, 0) + 5` | нет |
| Что после него в функции | ничего: функция закончилась | следующая строка |

Если в условии сказано «функция **возвращает**», внутри неё печатать не нужно.

## Задачи

````task
id: warm-4-1
title: Разминка 1. Выходной или нет
---
Напишите функцию `is_weekend(int day)`. Она возвращает 1, если `day` — это 6 или 7 (суббота или воскресенье), и 0 для остальных дней.
---starter
#include <stdio.h>

int is_weekend(int day)
{
    return 0;
}

int main(void)
{
    for (int day = 1; day <= 7; day++) {
        if (is_weekend(day)) {
            printf("%d rest\n", day);
        } else {
            printf("%d work\n", day);
        }
    }
    return 0;
}
---solution
#include <stdio.h>

int is_weekend(int day)
{
    return day == 6 || day == 7;
}

int main(void)
{
    for (int day = 1; day <= 7; day++) {
        if (is_weekend(day)) {
            printf("%d rest\n", day);
        } else {
            printf("%d work\n", day);
        }
    }
    return 0;
}
---tests
stdout:
1 work
2 work
3 work
4 work
5 work
6 rest
7 rest
---hint
Сравнение само даёт 1 или 0, поэтому можно вернуть прямо его: `return day == 6 || day == 7;`. Вариант с `if` и двумя `return` тоже верный.
````

````task
id: warm-4-2
title: Разминка 2. Полоска
---
Напишите функцию `print_bar(int length, char symbol)`. Она печатает символ `length` раз и переводит строку. Возвращать ей нечего, поэтому тип — `void`. Если длина 0, получится пустая строка.

`main` рисует с её помощью диаграмму.
---starter
#include <stdio.h>

void print_bar(int length, char symbol)
{
    printf("%c\n", symbol);
}

int main(void)
{
    int value;

    while (scanf("%d", &value) == 1) {
        printf("%2d ", value);
        print_bar(value, '*');
    }
    print_bar(10, '-');
    return 0;
}
---solution
#include <stdio.h>

void print_bar(int length, char symbol)
{
    for (int i = 0; i < length; i++) {
        printf("%c", symbol);
    }
    printf("\n");
}

int main(void)
{
    int value;

    while (scanf("%d", &value) == 1) {
        printf("%2d ", value);
        print_bar(value, '*');
    }
    print_bar(10, '-');
    return 0;
}
---tests
stdin: 3 7 1
stdout:
 3 ***
 7 *******
 1 *
----------
===
stdin: 5 0 10
stdout:
 5 *****
 0
10 **********
----------
---hint
Цикл печатает символ без `\n`, а перевод строки — один раз, после цикла.
````

````task
id: warm-4-3
title: Разминка 3. Километры в час
---
Напишите функцию `to_ms(double kmh)`. Она переводит скорость из километров в час в метры в секунду и **возвращает** результат: `36` км/ч — это `10` м/с.
---starter
#include <stdio.h>

double to_ms(double kmh)
{
    return kmh;
}

int main(void)
{
    double speed;

    while (scanf("%lf", &speed) == 1) {
        printf("%.1f km/h = %.1f m/s\n", speed, to_ms(speed));
    }
    return 0;
}
---solution
#include <stdio.h>

double to_ms(double kmh)
{
    return kmh / 3.6;
}

int main(void)
{
    double speed;

    while (scanf("%lf", &speed) == 1) {
        printf("%.1f km/h = %.1f m/s\n", speed, to_ms(speed));
    }
    return 0;
}
---tests
stdin: 36 90
stdout:
36.0 km/h = 10.0 m/s
90.0 km/h = 25.0 m/s
===
stdin: 0 7.2 108
stdout:
0.0 km/h = 0.0 m/s
7.2 km/h = 2.0 m/s
108.0 km/h = 30.0 m/s
---hint
В километре 1000 метров, в часе 3600 секунд: делить надо на 3.6.
````

````task
id: warm-4-4
title: Разминка 4. Сколько цифр
---
Напишите функцию `count_digits(int n)`. Она возвращает, сколько цифр в записи неотрицательного числа: у `2026` их 4, у `7` — одна, у `0` — тоже одна.
---starter
#include <stdio.h>

int count_digits(int n)
{
    int count = 0;

    return count;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d has %d\n", n, count_digits(n));
    }
    return 0;
}
---solution
#include <stdio.h>

int count_digits(int n)
{
    int count = 1;

    while (n >= 10) {
        n /= 10;
        count++;
    }
    return count;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d has %d\n", n, count_digits(n));
    }
    return 0;
}
---tests
stdin: 2026 7
stdout:
2026 has 4
7 has 1
===
stdin: 0 9 10
stdout:
0 has 1
9 has 1
10 has 2
===
stdin: 99999 100000
stdout:
99999 has 5
100000 has 6
---hint
Одна цифра есть всегда. Пока число не меньше 10, делите его на 10 и прибавляйте единицу к счётчику.
````

````task
id: warm-4-5
title: Разминка 5. Почините факториал
---
Факториал числа `n` — произведение `1 * 2 * … * n`: для 4 это 24, для 0 — единица. Функция `factorial` всегда возвращает 0. Найдите причину и исправьте одну строку.
---starter
#include <stdio.h>

int factorial(int n)
{
    int result = 0;

    for (int i = 1; i <= n; i++) {
        result *= i;
    }
    return result;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d! = %d\n", n, factorial(n));
    }
    return 0;
}
---solution
#include <stdio.h>

int factorial(int n)
{
    int result = 1;

    for (int i = 1; i <= n; i++) {
        result *= i;
    }
    return result;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d! = %d\n", n, factorial(n));
    }
    return 0;
}
---tests
stdin: 4 1
stdout:
4! = 24
1! = 1
===
stdin: 0 10
stdout:
0! = 1
10! = 3628800
---hint
Сумму начинают с нуля. А что будет, если ноль умножить на любое число?
````
