---
id: pointer-params
title: Указатели в параметрах
summary: Функция, которая меняет переменные вызывающего, обмен значений, несколько результатов из одной функции, код успеха, как устроен вызов scanf, указатель на локальную переменную.
sources: Прата, гл. 9 («Using Pointers to Communicate Between Functions»); Кочан, гл. 11 («Pointers and Functions»); King, гл. 11.4–11.5; K&R, разд. 5.2
---

## Изменить переменную вызывающего

В части 4 выяснилось, что функция получает копии аргументов. Указатель решает эту задачу: передаём **адрес**, и функция добирается до самой переменной.

```c debug
#include <stdio.h>

void add_ten(int *n)
{
    *n += 10;
}

int main(void)
{
    int score = 5;

    add_ten(&score);
    printf("%d\n", score);
    return 0;
}
```

Сам указатель тоже передаётся **копией**. Но копия адреса ведёт туда же, куда оригинал. Пройдите пример по шагам: стрелка из кадра `add_ten` указывает в кадр `main`.

Две приметы, которые всегда идут вместе: **`&` в вызове** и **`*` в функции**.

## Обмен значений

```c debug
#include <stdio.h>

void swap(int *a, int *b)
{
    int temp = *a;

    *a = *b;
    *b = temp;
}

int main(void)
{
    int x = 1, y = 2;
    int v[3] = {30, 10, 20};

    swap(&x, &y);
    swap(&v[0], &v[2]);                 /* array elements are variables too */
    printf("%d %d | %d %d %d\n", x, y, v[0], v[1], v[2]);
    return 0;
}
```

Типичная ошибка — поменять местами **сами указатели**: `int *temp = a; a = b; b = temp;`. Изменятся только копии внутри функции, а `x` и `y` останутся прежними.

## Несколько результатов

`return` возвращает одно значение. Остальные результаты функция записывает по адресам — в **выходные параметры**:

```c debug stdin="17 5"
#include <stdio.h>

void divide(int a, int b, int *quotient, int *remainder)
{
    *quotient = a / b;
    *remainder = a % b;
}

int main(void)
{
    int a, b, q, r;

    scanf("%d %d", &a, &b);
    divide(a, b, &q, &r);
    printf("%d = %d * %d + %d\n", a, b, q, r);
    return 0;
}
```

### Успех и результат

Часто функция возвращает **признак успеха**, а сам результат отдаёт через параметр. Так устроена `scanf`. Теперь можно написать и свою:

```c stdin="9 4\n7 0\n"
#include <stdio.h>
#include <stdbool.h>

/* safe_divide: store a / b in *result; return false if b is zero */
bool safe_divide(int a, int b, double *result)
{
    if (b == 0) {
        return false;
    }
    *result = (double)a / b;
    return true;
}

int main(void)
{
    int a, b;
    double x;

    while (scanf("%d %d", &a, &b) == 2) {
        if (safe_divide(a, b, &x)) {
            printf("%.2f\n", x);
        } else {
            printf("cannot divide by zero\n");
        }
    }
    return 0;
}
```

Проверяйте признак успеха **до** того, как использовать результат: при неудаче в `x` осталось старое значение.

## Когда нужен указатель

| Задача | Решение |
|---|---|
| функция вычисляет одно значение | `return` |
| функция только читает переменную | обычный параметр |
| функция меняет переменную вызывающего | указатель |
| результатов несколько | указатели на выходные параметры |
| массив | передаётся указателем сам |

Не делайте указателями всё подряд: `return` проще и безопаснее.

Если функция получает указатель, но менять значение не должна, добавляют `const`: `void show(const int *p)`.

## Адрес локальной переменной

Локальная переменная исчезает, когда функция заканчивается. Возвращать её адрес **нельзя**:

```c norun
int *broken(void)
{
    int x = 5;
    return &x;              /* x no longer exists after the return */
}
```

Компилятор предупреждает: `function returns address of local variable`. А передавать адрес своей локальной переменной **вниз**, в вызываемую функцию, можно: пока та работает, переменная существует.

> [!EMBEDDED]
> Выходные параметры с кодом ошибки — обычный стиль библиотек для микроконтроллеров: `status = read_temperature(&celsius);`. Функция возвращает код состояния, потому что датчик может и не ответить.

```quiz
? Как вызвать `void reset(int *n)` для переменной `count`?
+ `reset(&count)`
- `reset(count)`
- `reset(*count)`

? Что напечатает программа?
| void f(int *a, int b) { *a = 7; b = 7; }
| int main(void)
| {
|     int x = 1, y = 1;
|     f(&x, y);
|     printf("%d %d", x, y);
|     return 0;
| }
+ 7 1
- 7 7
- 1 1

? Почему не работает `void swap(int *a, int *b) { int *t = a; a = b; b = t; }`?
+ меняются местами копии указателей, а не значения
- не хватает `return`
- указатели нельзя присваивать

? Как функция сообщает о двух результатах сразу?
+ через указатели-параметры
- двумя `return` подряд
- `return a, b;`

? Почему нельзя вернуть адрес локальной переменной?
+ переменная исчезает после завершения функции
- у неё нет адреса
- адреса нельзя возвращать
```

## Практика

````task
id: order-three
title: Три числа по порядку
---
Напишите `void order(int *a, int *b)`, которая меняет значения местами, если `*a > *b`, и с её помощью — `void order3(int *a, int *b, int *c)`, упорядочивающую три переменные по возрастанию.
---starter
#include <stdio.h>

void order(int *a, int *b)
{

}

void order3(int *a, int *b, int *c)
{

}

int main(void)
{
    int x, y, z;

    while (scanf("%d %d %d", &x, &y, &z) == 3) {
        order3(&x, &y, &z);
        printf("%d %d %d\n", x, y, z);
    }
    return 0;
}
---solution
#include <stdio.h>

void order(int *a, int *b)
{
    if (*a > *b) {
        int temp = *a;
        *a = *b;
        *b = temp;
    }
}

void order3(int *a, int *b, int *c)
{
    order(a, b);
    order(b, c);
    order(a, b);
}

int main(void)
{
    int x, y, z;

    while (scanf("%d %d %d", &x, &y, &z) == 3) {
        order3(&x, &y, &z);
        printf("%d %d %d\n", x, y, z);
    }
    return 0;
}
---tests
stdin: 3 2 1 1 2 3 5 -1 5
stdout:
1 2 3
1 2 3
-1 5 5
===
stdin: 2 3 1 9 9 0
stdout:
1 2 3
0 9 9
---hint
Внутри `order3` параметры уже указатели, поэтому `order(a, b)` — без `&`.
````

````task
id: time-parts
title: Разложить время
---
Напишите функцию `bool split_time(int seconds, int *h, int *m, int *s)`. Для неотрицательного числа секунд, меньшего чем в сутках (86400), она записывает часы, минуты и секунды и возвращает `true`. Иначе возвращает `false` и **ничего не записывает**. И обратную `int join_time(int h, int m, int s)`.
---starter
#include <stdio.h>
#include <stdbool.h>

bool split_time(int seconds, int *h, int *m, int *s)
{
    return false;
}

int join_time(int h, int m, int s)
{
    return 0;
}

int main(void)
{
    int seconds, h = -1, m = -1, s = -1;

    while (scanf("%d", &seconds) == 1) {
        if (split_time(seconds, &h, &m, &s)) {
            printf("%02d:%02d:%02d = %d\n", h, m, s, join_time(h, m, s));
        } else {
            printf("bad time, still %d %d %d\n", h, m, s);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

bool split_time(int seconds, int *h, int *m, int *s)
{
    if (seconds < 0 || seconds >= 24 * 3600) {
        return false;
    }
    *h = seconds / 3600;
    *m = seconds / 60 % 60;
    *s = seconds % 60;
    return true;
}

int join_time(int h, int m, int s)
{
    return h * 3600 + m * 60 + s;
}

int main(void)
{
    int seconds, h = -1, m = -1, s = -1;

    while (scanf("%d", &seconds) == 1) {
        if (split_time(seconds, &h, &m, &s)) {
            printf("%02d:%02d:%02d = %d\n", h, m, s, join_time(h, m, s));
        } else {
            printf("bad time, still %d %d %d\n", h, m, s);
        }
    }
    return 0;
}
---tests
stdin: 3661 0 86399
stdout:
01:01:01 = 3661
00:00:00 = 0
23:59:59 = 86399
===
stdin: -5 7200 86400
stdout:
bad time, still -1 -1 -1
02:00:00 = 7200
bad time, still 2 0 0
---hint
Сначала проверьте аргумент, и только потом записывайте по указателям.
````

````task
id: array-min-max
title: Наименьшее и наибольшее сразу
---
Напишите `bool min_max(const int a[], int n, int *min, int *max)`. За **один** проход она находит оба значения. Для пустого массива возвращает `false`. Программа печатает `min -3 max 9 range 12` или `empty`.
---starter
#include <stdio.h>
#include <stdbool.h>

#define MAX 100

bool min_max(const int a[], int n, int *min, int *max)
{
    return false;
}

int main(void)
{
    int a[MAX], n = 0, low, high;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    if (min_max(a, n, &low, &high)) {
        printf("min %d max %d range %d\n", low, high, high - low);
    } else {
        printf("empty\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define MAX 100

bool min_max(const int a[], int n, int *min, int *max)
{
    if (n == 0) {
        return false;
    }
    *min = *max = a[0];
    for (int i = 1; i < n; i++) {
        if (a[i] < *min) {
            *min = a[i];
        }
        if (a[i] > *max) {
            *max = a[i];
        }
    }
    return true;
}

int main(void)
{
    int a[MAX], n = 0, low, high;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    if (min_max(a, n, &low, &high)) {
        printf("min %d max %d range %d\n", low, high, high - low);
    } else {
        printf("empty\n");
    }
    return 0;
}
---tests
stdin: 4 -3 9 0
stdout:
min -3 max 9 range 12
===
stdin: 5
stdout:
min 5 max 5 range 0
===
stdin:
stdout:
empty
===
stdin: -8 -2 -30
stdout:
min -30 max -2 range 28
---hint
Начните с первого элемента: `*min = *max = a[0];`.
````
