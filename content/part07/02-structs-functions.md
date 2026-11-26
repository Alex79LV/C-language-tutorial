---
id: structs-functions
title: Структуры и функции
summary: Передача структуры по значению, структура как результат функции, функции-«операции» над типом, составной литерал, проверка правильности, цена копирования.
sources: Прата, гл. 14 («Telling Functions About Structures», «More on Structure Features», «Compound Literals and Structures»); Кочан, гл. 9 («Functions and Structures»); King, гл. 16.2; K&R, разд. 6.2
---

## Передача по значению

Структура передаётся в функцию так же, как `int`: функция получает **копию**.

```c debug
#include <stdio.h>

struct point {
    int x;
    int y;
};

void move(struct point p, int dx)
{
    p.x += dx;                  /* changes the copy only */
}

int main(void)
{
    struct point a = { 1, 2 };

    move(a, 100);
    printf("%d %d\n", a.x, a.y);
    return 0;
}
```

Пройдите по шагам: в кадре `move` появляется своя структура `p`, и она исчезает вместе с кадром. Массивы ведут себя иначе: функция работает с оригиналом. Но массив **внутри** структуры копируется.

## Структура как результат

Из функции можно вернуть структуру целиком — так одна функция возвращает несколько значений сразу:

```c
#include <stdio.h>

struct point {
    int x;
    int y;
};

struct range {
    int min;
    int max;
};

struct point moved(struct point p, int dx, int dy)
{
    p.x += dx;
    p.y += dy;
    return p;                   /* the changed copy */
}

struct range find_range(const int *a, int n)
{
    struct range r = { a[0], a[0] };

    for (int i = 1; i < n; i++) {
        if (a[i] < r.min) {
            r.min = a[i];
        }
        if (a[i] > r.max) {
            r.max = a[i];
        }
    }
    return r;
}

int main(void)
{
    int data[5] = { 7, -2, 15, 0, 4 };
    struct point a = { 1, 2 };
    struct range r = find_range(data, 5);

    a = moved(a, 100, 50);
    printf("%d %d\n", a.x, a.y);
    printf("%d..%d\n", r.min, r.max);
    return 0;
}
```

Запись `a = moved(a, 100, 50)` честная: по ней видно, что `a` меняется. Локальную структуру вернуть **можно** — возвращается копия. Нельзя вернуть **адрес** локальной переменной.

## Набор функций вокруг типа

Хорошая привычка: для каждой структуры завести несколько маленьких функций — создать, проверить, напечатать, сравнить. Остальная программа пользуется ими и не лезет в поля.

```c
#include <stdio.h>
#include <stdbool.h>

struct time {
    int hour;
    int min;
};

struct time make_time(int total_minutes)
{
    struct time t;

    total_minutes %= 24 * 60;
    if (total_minutes < 0) {
        total_minutes += 24 * 60;
    }
    t.hour = total_minutes / 60;
    t.min = total_minutes % 60;
    return t;
}

int to_minutes(struct time t)
{
    return t.hour * 60 + t.min;
}

bool is_valid(struct time t)
{
    return t.hour >= 0 && t.hour < 24 && t.min >= 0 && t.min < 60;
}

struct time add_minutes(struct time t, int minutes)
{
    return make_time(to_minutes(t) + minutes);
}

void print_time(struct time t)
{
    printf("%02d:%02d\n", t.hour, t.min);
}

int main(void)
{
    struct time start = { 23, 40 };

    print_time(add_minutes(start, 35));
    print_time(add_minutes(start, -24 * 60));
    printf("%d\n", is_valid((struct time){ 12, 75 }));
    return 0;
}
```

Если завтра время будет храниться иначе — например, просто числом минут, — изменятся только эти функции.

Запись `(struct time){ 12, 75 }` — **составной литерал** (C99): безымянная структура прямо в выражении. Удобно, когда значение нужно один раз.

## Цена копии

Передача по значению копирует **все** байты. Для пары чисел это ничего не стоит. Для структуры с массивом на килобайт каждый вызов — килобайт стека и время. Поэтому большие структуры передают через указатель, этому посвящён следующий урок.

| Передавать | Когда |
|---|---|
| по значению | структура маленькая (несколько чисел), менять оригинал не нужно |
| `const struct s *` | структура большая, менять не нужно |
| `struct s *` | функция должна изменить оригинал |

> [!TIP]
> Как именно структура попадает в стек и возвращается из функции, хорошо видно во вкладке [Emulator](#/emu): выберите там пример `C: structure fields` или вставьте свой.

```quiz
? Что напечатает программа?
| struct p { int x; };
| void f(struct p a) { a.x = 9; }
| int main(void) { struct p q = { 1 }; f(q); printf("%d", q.x); return 0; }
= 1

? Можно ли вернуть из функции локальную структуру?
+ да, возвращается копия
- нет, она исчезнет
- только через указатель

? Можно ли вернуть **адрес** локальной структуры?
+ нет: переменная исчезнет вместе с функцией
- да, это быстрее

? Что копируется при передаче структуры с массивом `int a[100]`?
+ все 100 элементов
- только адрес массива
- ничего

? Что такое `(struct point){ 3, 4 }`?
+ составной литерал: безымянная структура
- приведение числа к структуре
- объявление переменной
```

## Практика

````task
id: fraction-sum
title: Дроби
---
Структура `fraction` хранит числитель и знаменатель. Напишите функции:

- `struct fraction make_fraction(int num, int den)` — сокращает дробь и делает знаменатель положительным (`den` не равен нулю);
- `struct fraction add(struct fraction a, struct fraction b)`;
- `struct fraction mul(struct fraction a, struct fraction b)`.

Программа читает две дроби `a b c d` (то есть a/b и c/d) и печатает их сумму и произведение. Дробь с знаменателем 1 печатается как целое число.
---starter
#include <stdio.h>

struct fraction {
    int num;
    int den;
};

int main(void)
{
    int a, b, c, d;

    while (scanf("%d %d %d %d", &a, &b, &c, &d) == 4) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

struct fraction {
    int num;
    int den;
};

int gcd(int a, int b)
{
    a = abs(a);
    b = abs(b);
    while (b != 0) {
        int t = a % b;
        a = b;
        b = t;
    }
    return a;
}

struct fraction make_fraction(int num, int den)
{
    struct fraction f;
    int g = gcd(num, den);

    if (den < 0) {
        g = -g;
    }
    f.num = num / g;
    f.den = den / g;
    return f;
}

struct fraction add(struct fraction a, struct fraction b)
{
    return make_fraction(a.num * b.den + b.num * a.den, a.den * b.den);
}

struct fraction mul(struct fraction a, struct fraction b)
{
    return make_fraction(a.num * b.num, a.den * b.den);
}

void print_fraction(struct fraction f)
{
    if (f.den == 1) {
        printf("%d\n", f.num);
    } else {
        printf("%d/%d\n", f.num, f.den);
    }
}

int main(void)
{
    int a, b, c, d;

    while (scanf("%d %d %d %d", &a, &b, &c, &d) == 4) {
        struct fraction x = make_fraction(a, b);
        struct fraction y = make_fraction(c, d);

        print_fraction(add(x, y));
        print_fraction(mul(x, y));
    }
    return 0;
}
---tests
stdin: 1 2 1 3
stdout:
5/6
1/6
===
stdin: 1 2 1 2\n3 -4 2 4\n0 5 7 1
stdout:
1
1/4
-1/4
-3/8
7
0
---hint
Наибольший общий делитель считайте от модулей. Если знаменатель отрицательный, разделите оба числа на `-g`.
````

````task
id: time-interval
title: Сколько длится смена
---
В строке ввода начало и конец смены: `22:30 6:15`. Если конец меньше начала, смена закончилась на следующий день; если равен — она длилась сутки. Напечатайте длительность в виде `7:45`. Для неправильного времени (часы 0–23, минуты 0–59) — `bad time`.

Напишите функции `is_valid` и `duration`, которые получают структуры по значению.
---starter
#include <stdio.h>
#include <stdbool.h>

struct time {
    int hour;
    int min;
};

int main(void)
{
    struct time a, b;

    while (scanf("%d:%d %d:%d", &a.hour, &a.min, &b.hour, &b.min) == 4) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

struct time {
    int hour;
    int min;
};

bool is_valid(struct time t)
{
    return t.hour >= 0 && t.hour <= 23 && t.min >= 0 && t.min <= 59;
}

struct time duration(struct time from, struct time to)
{
    int minutes = (to.hour * 60 + to.min) - (from.hour * 60 + from.min);
    struct time d;

    if (minutes <= 0) {
        minutes += 24 * 60;
    }
    d.hour = minutes / 60;
    d.min = minutes % 60;
    return d;
}

int main(void)
{
    struct time a, b;

    while (scanf("%d:%d %d:%d", &a.hour, &a.min, &b.hour, &b.min) == 4) {
        if (is_valid(a) && is_valid(b)) {
            struct time d = duration(a, b);
            printf("%d:%02d\n", d.hour, d.min);
        } else {
            printf("bad time\n");
        }
    }
    return 0;
}
---rules
require /\bduration\s*\(\s*struct\s+time\b/ Функция `duration` получает структуры.
---tests
stdin: 22:30 6:15
stdout:
7:45
===
stdin: 9:00 17:30\n8:00 8:00\n23:59 0:00\n24:00 1:00\n5:60 6:00
stdout:
8:30
24:00
0:01
bad time
bad time
---hint
Переведите оба времени в минуты. Если разность не положительна, прибавьте сутки.
````
