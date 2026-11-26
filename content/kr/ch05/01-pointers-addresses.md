---
id: kr-5-1
title: Указатели и адреса. Указатели в аргументах
summary: Что такое указатель, операции & и *, приоритеты *ip++ и (*ip)++. Как функция может изменить переменные вызывающего: swap и getint. Разделы 5.1–5.2, упражнения 5-1 и 5-2.
sources: K&R 2nd ed., гл. 5.1–5.2; Керниган, Ритчи (2001), гл. 5.1–5.2; Reek «Pointers on C» (есть русский перевод «Указатели в Си»); «Understanding and Using C Pointers» (2013) — в библиотеке
---

Указатели — переменные, в которых хранятся **адреса** других переменных. Книга говорит прямо: в Си указатели используются очень широко. Отчасти потому, что иногда без них задачу не решить. Отчасти потому, что с ними код получается компактнее и эффективнее. Указатели вместе с `goto` называли способом писать непонятные программы, и это правда, если обращаться с ними небрежно. Но с дисциплиной они дают ясность и простоту.

Эта глава — сердце Си. Не торопитесь и запускайте каждый пример в **Debug**: отладчик рисует, куда показывает каждый указатель.

> [!TIP]
> Указателям посвящены отдельные книги из библиотеки: K. Reek «Pointers on C» (и перевод «Указатели в Си»), «Understanding and Using C Pointers», «Pointers in C Programming». Если глава 5 покажется трудной, загляните туда.

## 5.1. Указатели и адреса

Память — пронумерованная последовательность байтов. Переменная `char` занимает один байт, `int` у нас — четыре байта подряд. **Указатель** — группа ячеек (у нас 4 байта), в которой хранится **адрес** другого объекта.

- Унарная операция `&` даёт **адрес** объекта: `p = &c;` записывает в `p` адрес `c`. Говорят: «`p` указывает на `c`». `&` применима только к объектам в памяти — переменным и элементам массивов. Нельзя взять адрес выражения, константы или `register`-переменной.
- Унарная операция `*` — **разыменование** (*indirection*): `*p` — это объект, на который указывает `p`.

```c debug
#include <stdio.h>

int main(void)
{
    int x = 1, y = 2, z[10];
    int *ip;            /* ip is a pointer to int */

    ip = &x;            /* ip now points to x */
    y = *ip;            /* y is now 1 */
    *ip = 0;            /* x is now 0 */
    ip = &z[0];         /* ip now points to z[0] */
    *ip = 42;           /* z[0] is now 42 */

    printf("x=%d y=%d z[0]=%d\n", x, y, z[0]);
    return 0;
}
```

Нажимайте **Step** и смотрите на строку `ip`. В колонке значения — адрес, а после стрелки — имя объекта, на который он указывает (`→ x`, потом `→ z[0]`). Наведите мышь на строку `ip`: объект, на который он указывает, подсветится.

Объявление `int *ip;` задумано как мнемоника: «выражение `*ip` имеет тип `int`». Так же читается прототип `double *dp, atof(char *);`: `*dp` и `atof(s)` имеют тип `double`.

Каждый указатель указывает на объект **определённого типа**. Исключение — `void *`, «указатель на что угодно». Его нельзя разыменовать, пока он не приведён к конкретному типу (о нём в разделе 5.11).

### Выражения с *ip

Если `ip` указывает на `x`, то `*ip` можно использовать везде, где можно использовать `x`:

```c
#include <stdio.h>

int main(void)
{
    int x = 5;
    int *ip = &x, *iq;

    *ip = *ip + 10;     /* x = 15 */
    int y = *ip + 1;    /* y = 16 */
    *ip += 1;           /* x = 16 */
    ++*ip;              /* x = 17 */
    (*ip)++;            /* x = 18: the parentheses are necessary */
    iq = ip;            /* iq points to the same x */
    *iq = 100;
    printf("x=%d y=%d\n", x, y);
    return 0;
}
```

> [!WARNING]
> В `(*ip)++` скобки **обязательны**. Унарные операции `*` и `++` имеют одинаковый приоритет и выполняются справа налево. Поэтому `*ip++` означает `*(ip++)`: увеличивается **указатель**, а не значение. Мы ещё не раз встретим `*p++` при обходе массивов.

## 5.2. Указатели и аргументы функций

Аргументы в Си передаются **по значению** (раздел 1.8). Поэтому функция не может изменить переменную вызывающего. Например, эта `swap` ничего не меняет:

```c debug
#include <stdio.h>

void swap_wrong(int x, int y)   /* WRONG: swaps the copies */
{
    int temp = x;
    x = y;
    y = temp;
}

int main(void)
{
    int a = 1, b = 2;
    swap_wrong(a, b);
    printf("a=%d b=%d\n", a, b);
    return 0;
}
```

В отладчике видно, что `x` и `y` в кадре `swap_wrong` — отдельные переменные со своими адресами. Решение — передать **адреса** переменных, а в функции работать с объектами через указатели:

```c debug
#include <stdio.h>

/* swap: interchange *px and *py */
void swap(int *px, int *py)
{
    int temp = *px;
    *px = *py;
    *py = temp;
}

int main(void)
{
    int a = 1, b = 2;
    swap(&a, &b);
    printf("a=%d b=%d\n", a, b);
    return 0;
}
```

Войдите в `swap`: у `px` стрелка `→ a`, у `py` стрелка `→ b`. Это адреса переменных **в кадре `main`**. Через них `swap` и меняет значения. Указатели-аргументы позволяют функции изменять объекты вызывающего, а также вернуть больше одного значения.

### getint

Хороший пример — функция `getint`, которая читает из ввода целое число. Ей нужно вернуть **две** вещи: само число и признак «удалось / не удалось / конец ввода». Число возвращается через указатель, признак — как значение функции. Так же устроена `scanf("%d", &n)`.

```c debug stdin="12 -7 +3\n"
#include <stdio.h>
#include <ctype.h>

int getch(void);
void ungetch(int c);

/* getint: read the next integer into *pn.
   Return 1 if a number was stored, 0 if the input is not a number, EOF at end. */
int getint(int *pn)
{
    int c, sign = 1, value = 0;

    do                                  /* skip white space */
        c = getch();
    while (isspace(c));
    if (c == EOF)
        return EOF;
    if (!isdigit(c) && c != '+' && c != '-') {
        ungetch(c);                     /* not a number: leave it for the caller */
        return 0;
    }
    if (c == '+' || c == '-') {
        sign = (c == '-') ? -1 : 1;
        c = getch();
    }
    while (isdigit(c)) {
        value = 10 * value + (c - '0');
        c = getch();
    }
    *pn = sign * value;
    if (c != EOF)
        ungetch(c);
    return 1;
}

/* the getch/ungetch pair from section 4.3 */
#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

int main(void)
{
    int n, array[10], count = 0;

    while (count < 10 && getint(&n) == 1)
        array[count++] = n;
    for (int i = 0; i < count; i++)
        printf("%d ", array[i]);
    printf("\n");
    return 0;
}
```

Вызов `getint(&array[n])` из книги делает то же, но пишет сразу в элемент массива. Адрес элемента — такой же законный аргумент, как адрес простой переменной.

```quiz
? Что напечатает фрагмент?
| int a = 3, b = 7;
| int *p = &a;
| *p = *p + b;
| p = &b;
| *p = 0;
| printf("%d %d", a, b);
= 10 0
> Через `p` сначала меняется `a` (3 + 7 = 10), затем `p` начинает указывать на `b`, и `b` становится 0.

? Что увеличивает `*ip++`?
- значение `*ip`
+ сам указатель `ip`; при этом выражение имеет значение `*ip` до увеличения
- оба
> `*` и `++` выполняются справа налево: `*(ip++)`.

? Почему `swap_wrong(a, b)` не меняет `a` и `b`?
+ функция получает копии значений, а не сами переменные
- нужно было объявить `a` и `b` глобальными
- переменные `temp` не хватает
> Чтобы изменить переменную вызывающего, нужно передать её адрес.

? Какое объявление означает «p — указатель на int»?
+ `int *p;`
- `int &p;`
- `*int p;`
> Читается так: «`*p` имеет тип `int`».
```

## Упражнения

````task
id: kr-ex-5-1
title: Упражнение 5-1. getint и одинокий знак
---
В книге `getint` считает знак `+` или `-`, за которым нет цифры, правильным числом ноль. Исправьте это: если после знака нет цифры, верните **оба** символа во ввод (сначала символ после знака, потом сам знак) и верните 0.

Проверочная программа читает числа. Если `getint` вернула 0, она снимает один символ через `getch` и печатает его как `skip 'c'`. Иначе печатает число.

Ввод `5 - 7 +x` → вывод:

```text
5
skip '-'
7
skip '+'
skip 'x'
```
---starter
#include <stdio.h>
#include <ctype.h>

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

int getint(int *pn)
{
    int c, sign = 1, value = 0;

    do
        c = getch();
    while (isspace(c));
    if (c == EOF)
        return EOF;
    if (!isdigit(c) && c != '+' && c != '-') {
        ungetch(c);
        return 0;
    }
    if (c == '+' || c == '-') {
        sign = (c == '-') ? -1 : 1;
        c = getch();
    }
    while (isdigit(c)) {
        value = 10 * value + (c - '0');
        c = getch();
    }
    *pn = sign * value;
    if (c != EOF)
        ungetch(c);
    return 1;
}

int main(void)
{
    int n, r;

    while ((r = getint(&n)) != EOF) {
        if (r == 1)
            printf("%d\n", n);
        else
            printf("skip '%c'\n", getch());
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

int getint(int *pn)
{
    int c, sign = 1, value = 0;

    do
        c = getch();
    while (isspace(c));
    if (c == EOF)
        return EOF;
    if (!isdigit(c) && c != '+' && c != '-') {
        ungetch(c);
        return 0;
    }
    if (c == '+' || c == '-') {
        int s = c;
        sign = (c == '-') ? -1 : 1;
        c = getch();
        if (!isdigit(c)) {          /* a lone sign is not a number */
            if (c != EOF)
                ungetch(c);
            ungetch(s);
            return 0;
        }
    }
    while (isdigit(c)) {
        value = 10 * value + (c - '0');
        c = getch();
    }
    *pn = sign * value;
    if (c != EOF)
        ungetch(c);
    return 1;
}

int main(void)
{
    int n, r;

    while ((r = getint(&n)) != EOF) {
        if (r == 1)
            printf("%d\n", n);
        else
            printf("skip '%c'\n", getch());
    }
    return 0;
}
---tests
stdin: 5 - 7 +x
stdout:
5
skip '-'
7
skip '+'
skip 'x'
===
stdin: -12 +34 -0
stdout:
-12
34
0
---hint
Запомните знак в отдельной переменной. Если следующий символ не цифра, верните его во ввод, затем верните знак — в обратном порядке, ведь буфер работает как стек.
````

````task
id: kr-ex-5-2
title: Упражнение 5-2. getfloat
---
Напишите `getfloat(double *pf)` — аналог `getint` для вещественных чисел: необязательный знак, цифры, необязательная точка и цифры после неё (`3.14`, `-2.5`, `.5`, `7`). Возвращаемые значения такие же: 1 — число прочитано, 0 — не число, `EOF` — конец ввода. Экспоненту поддерживать не нужно.

Проверочная программа печатает каждое число через `%g`, а нечисловые символы пропускает так же, как в упражнении 5-1.
---starter
#include <stdio.h>
#include <ctype.h>

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

int getfloat(double *pf)
{

}

int main(void)
{
    double x;
    int r;

    while ((r = getfloat(&x)) != EOF) {
        if (r == 1)
            printf("%g\n", x);
        else
            printf("skip '%c'\n", getch());
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

int getfloat(double *pf)
{
    int c, sign = 1;
    double value = 0.0, power = 1.0;

    do
        c = getch();
    while (isspace(c));
    if (c == EOF)
        return EOF;
    if (!isdigit(c) && c != '+' && c != '-' && c != '.') {
        ungetch(c);
        return 0;
    }
    if (c == '+' || c == '-') {
        int s = c;
        sign = (c == '-') ? -1 : 1;
        c = getch();
        if (!isdigit(c) && c != '.') {
            if (c != EOF)
                ungetch(c);
            ungetch(s);
            return 0;
        }
    }
    while (isdigit(c)) {
        value = 10.0 * value + (c - '0');
        c = getch();
    }
    if (c == '.') {
        c = getch();
        while (isdigit(c)) {
            value = 10.0 * value + (c - '0');
            power *= 10.0;
            c = getch();
        }
    }
    *pf = sign * value / power;
    if (c != EOF)
        ungetch(c);
    return 1;
}

int main(void)
{
    double x;
    int r;

    while ((r = getfloat(&x)) != EOF) {
        if (r == 1)
            printf("%g\n", x);
        else
            printf("skip '%c'\n", getch());
    }
    return 0;
}
---tests
stdin: 3.14 -2.5 .5 7 x -y
stdout:
3.14
-2.5
0.5
7
skip 'x'
skip '-'
skip 'y'
===
stdin: +0.125 1000.75
stdout:
0.125
1000.75
---hint
Возьмите `getint` из упражнения 5-1 и добавьте дробную часть так же, как в `atof` (раздел 4.2): после точки каждая цифра добавляется к `value`, а `power` умножается на 10.
````
