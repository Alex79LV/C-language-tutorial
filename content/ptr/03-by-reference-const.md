---
id: ptr-1-3
title: Передача по ссылке и const
summary: Почему функция не может изменить свой аргумент и как это обойти указателем. Несколько результатов из одной функции, выходные параметры, const-указатели и указатели-константы, правило чтения объявлений справа налево, restrict.
sources: Reek «Pointers on C», гл. 7.3 и 6.9; Mailund «Pointers in C Programming» (2021), гл. 3 «Call by Reference», «Const and Pointers», «Restricted Pointers»; K&R 2nd ed., гл. 5.2; Barr Group «Embedded C Coding Standard», правило 1.8 (const, volatile)
---

## Аргументы передаются по значению

В Си функция получает **копии** аргументов. Параметр — новая локальная переменная, и её изменение не трогает переменную вызывающей функции. Поэтому наивный `swap` не работает:

```c debug
#include <stdio.h>

void swap_wrong(int a, int b)       /* a and b are copies */
{
    int t = a;
    a = b;
    b = t;
}

void swap(int *a, int *b)           /* a and b point to the caller's variables */
{
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void)
{
    int x = 1, y = 2;

    swap_wrong(x, y);
    printf("after swap_wrong: x=%d y=%d\n", x, y);
    swap(&x, &y);
    printf("after swap:       x=%d y=%d\n", x, y);
    return 0;
}
```

В отладчике видно, что `swap_wrong` меняет местами свои собственные `a` и `b` в своём кадре стека. `swap` получает **адреса** `x` и `y`, и стрелки из её параметров ведут в кадр `main`.

Указатель тоже передаётся по значению: функция получает копию адреса. Но копия адреса указывает на тот же объект. Это и называют **передачей по ссылке** (*call by reference*) в Си: явной, через `&` при вызове и `*` в функции.

## Несколько результатов

`return` возвращает одно значение. Если результатов несколько, их возвращают через **выходные параметры** — указатели на переменные вызывающего. Часто сама функция при этом возвращает признак успеха, как `scanf`:

```c stdin="7384"
#include <stdio.h>

/* split_time: convert seconds to hours, minutes and seconds;
   returns 0 if the value is negative */
int split_time(long total, int *h, int *m, int *s)
{
    if (total < 0)
        return 0;
    *h = (int)(total / 3600);
    *m = (int)(total / 60 % 60);
    *s = (int)(total % 60);
    return 1;
}

int main(void)
{
    long t;
    int h, m, s;

    if (scanf("%ld", &t) == 1 && split_time(t, &h, &m, &s))
        printf("%ld s = %d:%02d:%02d\n", t, h, m, s);
    else
        printf("bad input\n");
    return 0;
}
```

Это ровно то, что делает `scanf`: поэтому ей передают `&t`, а не `t`. Забытый `&` — классическая ошибка новичка, и учебная машина её ловит.

> [!TIP]
> Если функция может не заполнить выходной параметр (ошибка, нет данных), документируйте это и проверяйте код возврата до того, как использовать результат.

## const и указатели

С указателем связаны **два** объекта: сам указатель и то, на что он указывает. `const` может защищать любой из них:

| Объявление | Можно менять `*p` | Можно менять `p` |
|---|---|---|
| `int *p` | да | да |
| `const int *p` (то же, что `int const *p`) | **нет** | да |
| `int *const p` | да | **нет** |
| `const int *const p` | **нет** | **нет** |

Объявления читают **справа налево** от имени: `int *const p` — «`p` — константа, указатель на `int`»; `const int *p` — «`p` — указатель на `int`, который константен».

```c error="compile"
#include <stdio.h>

int main(void)
{
    int a = 1, b = 2;
    const int *pc = &a;     /* pointer to const int */
    int *const cp = &a;     /* const pointer to int */

    pc = &b;                /* fine: the pointer itself may change */
    *cp = 10;               /* fine: the object may change */
    *pc = 5;                /* error: assignment of read-only location */
    cp = &b;                /* error: assignment of read-only variable */
    printf("%d %d\n", a, b);
    return 0;
}
```

### const в параметрах — это обещание

Самое полезное применение — параметры. `size_t strlen(const char *s)` обещает: «я не изменю твою строку». Компилятор проверяет обещание внутри функции, а вызывающий может спокойно передать даже строковый литерал.

```c
#include <stdio.h>

/* sum: the const tells the caller that the array is only read */
long sum(const int *a, int n)
{
    long s = 0;
    for (int i = 0; i < n; i++)
        s += a[i];          /* a[i] = 0; here would not compile */
    return s;
}

int main(void)
{
    int v[] = {1, 2, 3, 4};
    const int w[] = {10, 20};

    printf("%ld %ld\n", sum(v, 4), sum(w, 2));
    return 0;
}
```

Указатель `int *` неявно преобразуется в `const int *` — добавить защиту можно. Обратное преобразование (снять `const`) требует явного приведения, и запись через такой указатель в настоящий `const`-объект — неопределённое поведение.

> [!EMBEDDED]
> Barr Group рекомендует объявлять `const` все параметры-указатели, через которые функция только читает. Во встраиваемых системах `const`-данные ещё и помещаются компилятором во флеш-память, а не в дефицитное ОЗУ, — например таблицы и строки.

## restrict

`restrict` (C99) — обещание компилятору: «пока жив этот указатель, к объекту обращаются **только** через него». Тогда компилятор может не перечитывать память после каждой записи. Так объявлены `memcpy` и `strcpy`:

```c norun
void *memcpy(void *restrict dst, const void *restrict src, size_t n);
```

Отсюда правило: области `memcpy` не должны перекрываться (для перекрывающихся есть `memmove`). Нарушение обещания `restrict` — неопределённое поведение, проверять его компилятор не обязан.

```quiz
? Почему `void inc(int x) { x++; }` не увеличивает переменную вызывающей функции?
+ `x` — копия аргумента, локальная переменная функции
- `++` не работает с параметрами
- нужно было написать `return x`
> Аргументы в Си всегда передаются по значению.

? Что запрещает объявление `const char *s`?
+ изменять символы через `s`
- изменять сам указатель `s`
- и то и другое

? Как прочитать `char *const p`?
+ `p` — константный указатель на `char`
- `p` — указатель на константный `char`
- `p` — константный `char`

? Можно ли передать `int *` в функцию с параметром `const int *`?
+ да, неявно
- только с приведением типа
- нельзя
```

## Упражнения

````task
id: ptr-ex-1-5
title: Упражнение P1-5. Сортировка трёх переменных
---
Напишите `void sort3(int *a, int *b, int *c)`, которая переставляет значения трёх переменных вызывающего так, чтобы `*a <= *b <= *c`. Используйте `swap` из урока. Программа читает три числа, сортирует и печатает их.
---starter
#include <stdio.h>

void swap(int *a, int *b)
{
    int t = *a;
    *a = *b;
    *b = t;
}

void sort3(int *a, int *b, int *c)
{

}

int main(void)
{
    int x, y, z;

    scanf("%d %d %d", &x, &y, &z);
    sort3(&x, &y, &z);
    printf("%d %d %d\n", x, y, z);
    return 0;
}
---solution
#include <stdio.h>

void swap(int *a, int *b)
{
    int t = *a;
    *a = *b;
    *b = t;
}

void sort3(int *a, int *b, int *c)
{
    if (*a > *b)
        swap(a, b);
    if (*b > *c)
        swap(b, c);
    if (*a > *b)
        swap(a, b);
}

int main(void)
{
    int x, y, z;

    scanf("%d %d %d", &x, &y, &z);
    sort3(&x, &y, &z);
    printf("%d %d %d\n", x, y, z);
    return 0;
}
---tests
stdin: 3 1 2
stdout:
1 2 3
===
stdin: 9 8 7
stdout:
7 8 9
===
stdin: 5 -1 5
stdout:
-1 5 5
===
stdin: 1 2 3
stdout:
1 2 3
---hint
Три сравнения с обменом: `(a, b)`, `(b, c)`, снова `(a, b)`. Внутри `sort3` параметры уже указатели, поэтому `swap(a, b)` — без `&`.
````

````task
id: ptr-ex-1-6
title: Упражнение P1-6. Статистика массива
---
Напишите функцию

```c
int stats(const int *a, int n, int *min, int *max, double *mean);
```

Она заполняет три выходных параметра и возвращает 1, а если `n <= 0` — ничего не трогает и возвращает 0. Программа читает `n` и числа и печатает `min -3 max 8 mean 2.50` или `no data`. Массив в функции не должен изменяться (`const`).
---starter
#include <stdio.h>

int stats(const int *a, int n, int *min, int *max, double *mean)
{

}

int main(void)
{
    int a[100], n, lo, hi;
    double avg;

    scanf("%d", &n);
    for (int i = 0; i < n; i++)
        scanf("%d", &a[i]);

    return 0;
}
---solution
#include <stdio.h>

int stats(const int *a, int n, int *min, int *max, double *mean)
{
    long sum = 0;
    int lo, hi;

    if (n <= 0)
        return 0;
    lo = hi = a[0];
    for (int i = 0; i < n; i++) {
        if (a[i] < lo)
            lo = a[i];
        if (a[i] > hi)
            hi = a[i];
        sum += a[i];
    }
    *min = lo;
    *max = hi;
    *mean = (double)sum / n;
    return 1;
}

int main(void)
{
    int a[100], n, lo, hi;
    double avg;

    scanf("%d", &n);
    for (int i = 0; i < n; i++)
        scanf("%d", &a[i]);
    if (stats(a, n, &lo, &hi, &avg))
        printf("min %d max %d mean %.2f\n", lo, hi, avg);
    else
        printf("no data\n");
    return 0;
}
---tests
stdin: 4\n8 -3 4 1
stdout:
min -3 max 8 mean 2.50
===
stdin: 1\n7
stdout:
min 7 max 7 mean 7.00
===
stdin: 0
stdout:
no data
---hint
Считайте в локальных переменных и запишите в `*min`, `*max`, `*mean` в конце: так при ошибке выходные параметры остаются нетронутыми.
````
