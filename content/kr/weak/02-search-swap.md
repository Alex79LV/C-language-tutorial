---
id: kr-weak-2
title: Двоичный поиск и макрос swap
summary: Разбор решений упражнений 3-1 и 4-14. Двоичный поиск «с одной проверкой» читает элемент пустого массива и по-прежнему сравнивает дважды. Макрос swap в блоке ломает if-else, захватывает имя переменной и вычисляет аргументы дважды.
sources: K&R 2nd ed., гл. 3.3, упр. 3-1; гл. 4.11.2, упр. 4-14; Керниган, Ритчи (2001), гл. 3.3, 4.11.2; Тондо, Гимпел «The C Answer Book», 2nd ed., упр. 3-1 (с. 59–60), упр. 4-14 (с. 96)
---

Два коротких решения — и в каждом слабое место, которое не видно на примере из условия.

## Упражнение 3-1: поиск «с одной проверкой»

Условие: в двоичном поиске K&R внутри цикла две проверки (`x < v[mid]` и `x > v[mid]`); нужно оставить одну, а равенство проверить после цикла. Наше решение — в [уроке 3.1 трека](#/l/kr-3-1).

Решение книги (своими словами): `mid` вычисляется до цикла и в конце каждого шага; условие цикла — `low <= high && x != v[mid]`; внутри одна проверка `x < v[mid]`; после цикла — `if (x == v[mid]) return mid;`.

### Слабое место 1: пустой массив

При `n == 0` получается `low = 0`, `high = -1`, `mid = (0 + -1) / 2 = 0`. Условие цикла ложно сразу (`low <= high` не выполняется), и функция идёт к проверке после цикла — `x == v[0]`. Но у пустого массива нет элемента `v[0]`: это чтение за его границей. В настоящей программе оно вернёт мусор, и если мусор случайно равен `x`, поиск «найдёт» число в пустом массиве.

### Слабое место 2: проверок по-прежнему две

Внутри цикла написан один `if`, но условие самого цикла тоже сравнивает `x != v[mid]`. На каждом шаге — два сравнения с элементом, как и было. Книга сама признаёт, что выигрыша почти нет. Посчитаем обращения к элементам: функция `elem` читает элемент и увеличивает счётчик.

```c
#include <stdio.h>

static int reads;

/* elem: read v[i] and count the read */
static int elem(const int v[], int i)
{
    reads++;
    return v[i];
}

/* two comparisons per step, like the book's answer */
int search_book(int x, const int v[], int n)
{
    int low = 0, high = n - 1;
    int mid = (low + high) / 2;

    while (low <= high && x != elem(v, mid)) {
        if (x < elem(v, mid))
            high = mid - 1;
        else
            low = mid + 1;
        mid = (low + high) / 2;
    }
    return x == elem(v, mid) ? mid : -1;
}

/* one comparison per step, equality checked once after the loop */
int search_one(int x, const int v[], int n)
{
    int low = 0, high = n - 1;

    if (n <= 0)
        return -1;
    while (low < high) {
        int mid = low + (high - low) / 2;
        if (x <= elem(v, mid))
            high = mid;
        else
            low = mid + 1;
    }
    return elem(v, low) == x ? low : -1;
}

int main(void)
{
    int v[1000], r;

    for (int i = 0; i < 1000; i++)
        v[i] = 2 * i;
    reads = 0;
    r = search_book(1, v, 1000);        /* call first, then print reads */
    printf("book: %d, reads %d\n", r, reads);
    reads = 0;
    r = search_one(1, v, 1000);
    printf("one:  %d, reads %d\n", r, reads);
    return 0;
}
```

Для числа, которого в массиве нет, вариант книги прочитал элементы 21 раз, а вариант с настоящей одной проверкой — 11: вдвое меньше. Платой за это — поиск не останавливается, даже если наткнулся на число раньше времени. `mid` в нём считается как `low + (high - low) / 2`: сумма `low + high` может переполнить `int` на массиве больше `INT_MAX / 2` элементов, а разность — нет.

## Упражнение 4-14: макрос swap

Условие: определить макрос `swap(t, x, y)`, который меняет местами два аргумента типа `t`. Наше решение — в [уроке 4.4 трека](#/l/kr-4-4).

Решение книги: тело макроса — блок `{ t _z; _z = y; y = x; x = _z; }`. Книга сама называет одно слабое место: макрос не работает, если аргумент называется `_z`. Их больше.

### Слабое место 1: точка с запятой перед else

Макрос пишут как функцию — с `;` после вызова. Если вызов стоит в `if` без фигурных скобок, после подстановки получается блок, за ним пустая инструкция `;`, и `else` остаётся без своего `if`:

```c error="compile"
#include <stdio.h>

#define swap(t, x, y) { t _z; _z = y; y = x; x = _z; }

int main(void)
{
    int a = 2, b = 1;

    if (a > b)
        swap(int, a, b);    /* becomes { ... }; */
    else
        printf("in order\n");
    printf("%d %d\n", a, b);
    return 0;
}
```

gcc отвечает `error: 'else' without a previous 'if'`. Стандартное лечение — обернуть тело в `do { … } while (0)`. Это одна инструкция, которой нужна `;` после неё, как вызову функции.

### Слабое место 2: аргумент вычисляется дважды

`x` встречается в теле дважды (`y = x;` и `x = _z;`), и `y` тоже. Если аргумент — `a[i++]`, то `i` увеличится дважды, а значения уйдут не в те элементы:

```c
#include <stdio.h>

#define swap(t, x, y) do { t _z; _z = y; y = x; x = _z; } while (0)

int main(void)
{
    int a[4] = {10, 20, 30, 40}, i = 0;

    swap(int, a[i++], a[3]);
    printf("i = %d: %d %d %d %d\n", i, a[0], a[1], a[2], a[3]);
    return 0;
}
```

Хотели поменять `a[0]` и `a[3]`. Но `y = x;` превращается в `a[3] = a[i++];` — в `a[3]` уходит `a[0]`, и `i` становится 1. Затем `x = _z;` превращается в `a[i++] = _z;` — старое `a[3]` записывается уже в `a[1]`, и `i` становится 2. `a[0]` не изменился. Лечение — взять адреса аргументов один раз: `t *px = &(x);` и дальше работать через `*px`. Каждый аргумент тогда вычисляется ровно один раз.

### Слабое место 3: захват имени

Макрос подставляет текст, а не значения. Если переменная вызывающего называется так же, как временная переменная макроса, имя внутри блока означает уже временную переменную. Полностью от этого в Си не защититься, но можно сделать совпадение маловероятным: давать внутренним именам макроса длинные имена с суффиксом, например `swap_tmp_`.

> [!NOTE]
> Имя `_z` в блоке допустимо, но стандарт резервирует для реализации все имена, начинающиеся с `_` и заглавной буквы или с двух `_`, а имена с `_` в начале — ещё и на уровне файла. Суффикс вместо префикса снимает вопрос.

> [!WARNING]
> Если писать объявление двух указателей одной строкой — `t *px = &(x), *py = &(y);`, — то при `t` = `char *` получится `char * *px = …, *py = …`, и `py` будет иметь тип `char *`, а не `char **`. Каждое объявление — отдельной строкой.

```quiz
? Чем опасна строка `if (x == v[mid])` после цикла поиска при `n == 0`?
- деление на ноль при вычислении `mid`
+ читается `v[0]`, которого у пустого массива нет
- цикл никогда не кончится
> `mid = (0 + -1) / 2` равно 0 (деление в Си отбрасывает дробную часть к нулю), и проверка читает элемент за границей.
? Зачем тело макроса оборачивают в `do { … } while (0)`?
- чтобы макрос выполнялся в цикле
+ чтобы вызов макроса с `;` был одной инструкцией и не ломал `if … else`
- чтобы макрос можно было вызывать рекурсивно
? Сколько раз вычисляется `a[i++]` в `swap(int, a[i++], b)` у макроса из книги?
- один
+ два
- ни разу: макрос подставляет значение
> Аргумент `x` встречается в теле макроса дважды, и каждое вхождение — это заново вычисленное выражение `a[i++]`.
```

## Задачи

````task
id: kr-weak-ex-3
title: Поиск без чтения за границей
---
`binsearch` написана как в книге. Чтения элементов идут через `elem(v, n, i)`: она считает обращения и отмечает чтение за границей массива.

Исправьте `binsearch` так, чтобы:

- ни одного чтения за границей, в том числе при `n == 0`;
- на один поиск было не больше `⌈log₂ n⌉ + 1` обращений к `elem` (программа сама считает предел и печатает, сколько поисков его превысили).

Программа читает `n` (от 0 до 100), `n` упорядоченных разных чисел и искомые числа до конца ввода. Для каждого печатает индекс или −1, в конце — число чтений за границей и число поисков с лишними обращениями. В правильном решении обе цифры — 0.
---starter
#include <stdio.h>

static int outside = 0;     /* reads outside v[0..n-1] */
static int reads = 0;       /* reads in the current search */

/* elem: read v[i], counting the read and checking the bounds */
static int elem(const int v[], int n, int i)
{
    reads++;
    if (i < 0 || i >= n) {
        outside++;
        return 0;
    }
    return v[i];
}

int binsearch(int x, const int v[], int n)
{
    int low = 0, high = n - 1;
    int mid = (low + high) / 2;

    while (low <= high && x != elem(v, n, mid)) {
        if (x < elem(v, n, mid))
            high = mid - 1;
        else
            low = mid + 1;
        mid = (low + high) / 2;
    }
    if (x == elem(v, n, mid))
        return mid;
    return -1;
}

/* limit: ceil(log2 n) + 1 reads are enough for one search */
static int limit(int n)
{
    int lim = 1;

    for (int k = n; k > 1; k = (k + 1) / 2)
        lim++;
    return lim;
}

int main(void)
{
    int n, v[100], x, too_many = 0;

    if (scanf("%d", &n) != 1 || n < 0 || n > 100)
        return 1;
    for (int i = 0; i < n; i++)
        if (scanf("%d", &v[i]) != 1)
            return 1;
    while (scanf("%d", &x) == 1) {
        reads = 0;
        printf("%d\n", binsearch(x, v, n));
        if (reads > limit(n))
            too_many++;
    }
    printf("outside reads: %d\n", outside);
    printf("searches over the limit: %d\n", too_many);
    return 0;
}
---solution
#include <stdio.h>

static int outside = 0;     /* reads outside v[0..n-1] */
static int reads = 0;       /* reads in the current search */

/* elem: read v[i], counting the read and checking the bounds */
static int elem(const int v[], int n, int i)
{
    reads++;
    if (i < 0 || i >= n) {
        outside++;
        return 0;
    }
    return v[i];
}

int binsearch(int x, const int v[], int n)
{
    int low = 0, high = n - 1;

    if (n <= 0)
        return -1;
    while (low < high) {
        int mid = low + (high - low) / 2;
        if (x <= elem(v, n, mid))
            high = mid;
        else
            low = mid + 1;
    }
    return elem(v, n, low) == x ? low : -1;
}

/* limit: ceil(log2 n) + 1 reads are enough for one search */
static int limit(int n)
{
    int lim = 1;

    for (int k = n; k > 1; k = (k + 1) / 2)
        lim++;
    return lim;
}

int main(void)
{
    int n, v[100], x, too_many = 0;

    if (scanf("%d", &n) != 1 || n < 0 || n > 100)
        return 1;
    for (int i = 0; i < n; i++)
        if (scanf("%d", &v[i]) != 1)
            return 1;
    while (scanf("%d", &x) == 1) {
        reads = 0;
        printf("%d\n", binsearch(x, v, n));
        if (reads > limit(n))
            too_many++;
    }
    printf("outside reads: %d\n", outside);
    printf("searches over the limit: %d\n", too_many);
    return 0;
}
---tests
stdin: 0\n5 0
stdout:
-1
-1
outside reads: 0
searches over the limit: 0
===
stdin: 1\n7\n7 6 8
stdout:
0
-1
-1
outside reads: 0
searches over the limit: 0
===
stdin: 10\n2 3 5 7 11 13 17 19 23 29\n2 29 13 1 30 14 19
stdout:
0
9
5
-1
-1
-1
7
outside reads: 0
searches over the limit: 0
===
stdin: 7\n-30 -20 -10 0 10 20 30\n-30 30 0 -25 25
stdout:
0
6
3
-1
-1
outside reads: 0
searches over the limit: 0
---hint
Пустой массив проверьте отдельно, до всех чтений. Дальше сужайте отрезок `[low, high]` до одного элемента: при `x <= v[mid]` искомое в `[low, mid]`, иначе в `[mid + 1, high]`.
---hint
Одно обращение к `elem` на шаг и одно после цикла. Не вызывайте `elem` в условии цикла.
````

````task
id: kr-weak-ex-4
title: Надёжный swap
---
Определите макрос `swap(t, x, y)`, который меняет местами два значения типа `t` и выдерживает всё, что ломает макрос из книги:

- вызов `swap(...);` внутри `if` без фигурных скобок, перед `else`;
- переменная вызывающего с именем `_z`;
- аргумент с побочным эффектом `a[i++]` — он должен вычисляться один раз;
- тип-указатель `char *`.

Программа `main` уже написана и меняться не должна: она читает два числа и проверяет все четыре случая.
---starter
#include <stdio.h>

#define swap(t, x, y) { t _z; _z = y; y = x; x = _z; }

int main(void)
{
    int a, b, i = 0;
    int arr[4] = {10, 20, 30, 40};
    int _z = 5, y = 7;                  /* the name the book's macro uses */
    char *p = "first", *q = "second";

    if (scanf("%d %d", &a, &b) != 2)
        return 1;
    if (a > b)
        swap(int, a, b);
    else
        printf("already in order\n");
    printf("%d %d\n", a, b);

    swap(int, _z, y);
    printf("%d %d\n", _z, y);

    swap(int, arr[i++], arr[3]);
    printf("i = %d: %d %d %d %d\n", i, arr[0], arr[1], arr[2], arr[3]);

    swap(char *, p, q);
    printf("%s %s\n", p, q);
    return 0;
}
---solution
#include <stdio.h>

/* swap: take each address once, then exchange through the pointers */
#define swap(t, x, y)                   \
    do {                                \
        t *swap_px_ = &(x);             \
        t *swap_py_ = &(y);             \
        t swap_tmp_ = *swap_px_;        \
        *swap_px_ = *swap_py_;          \
        *swap_py_ = swap_tmp_;          \
    } while (0)

int main(void)
{
    int a, b, i = 0;
    int arr[4] = {10, 20, 30, 40};
    int _z = 5, y = 7;                  /* the name the book's macro uses */
    char *p = "first", *q = "second";

    if (scanf("%d %d", &a, &b) != 2)
        return 1;
    if (a > b)
        swap(int, a, b);
    else
        printf("already in order\n");
    printf("%d %d\n", a, b);

    swap(int, _z, y);
    printf("%d %d\n", _z, y);

    swap(int, arr[i++], arr[3]);
    printf("i = %d: %d %d %d %d\n", i, arr[0], arr[1], arr[2], arr[3]);

    swap(char *, p, q);
    printf("%s %s\n", p, q);
    return 0;
}
---tests
stdin: 3 1
stdout:
1 3
7 5
i = 1: 40 20 30 10
second first
===
stdin: 1 3
stdout:
already in order
1 3
7 5
i = 1: 40 20 30 10
second first
---hint
Тело — в `do { … } while (0)`. Внутри возьмите адреса аргументов в два указателя типа `t *`, каждый отдельным объявлением, и меняйте значения через них.
---hint
Внутренним переменным дайте имена, которых у вызывающего наверняка нет: например, с суффиксом `_`.
````
