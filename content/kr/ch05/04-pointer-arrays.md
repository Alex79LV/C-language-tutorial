---
id: kr-5-4
title: Массивы указателей и многомерные массивы
summary: Сортировка строк через массив указателей; двумерный массив дней в месяцах; инициализация массива указателей; чем int a[10][20] отличается от int *b[10]. Разделы 5.6–5.9, упражнения 5-7…5-9.
sources: K&R 2nd ed., гл. 5.6–5.9; Керниган, Ритчи (2001), гл. 5.6–5.9; van der Linden «Expert C Programming», гл. 9–10 о многомерных массивах
---

## 5.6. Массивы указателей; указатели на указатели

Указатели — тоже переменные, поэтому их можно хранить в массивах. Задача из книги: прочитать строки и напечатать их в алфавитном порядке, упрощённая версия программы `sort` из UNIX.

Строки имеют разную длину, и переставлять сами строки в памяти долго и неудобно. Решение: хранить строки где угодно, а сортировать **массив указателей** на них. Чтобы поменять две строки местами, достаточно обменять два указателя.

```text
            до сортировки                      после сортировки
lineptr[0] ──► "defghi"              lineptr[0] ──► "abc"
lineptr[1] ──► "jklmnopqrst"         lineptr[1] ──► "defghi"
lineptr[2] ──► "abc"                 lineptr[2] ──► "jklmnopqrst"
```

Программа состоит из трёх частей: прочитать строки, отсортировать, напечатать. Память под строки берёт `alloc` из урока K5.2:

```c debug stdin="pear\napple\nfig\nbanana\n"
#include <stdio.h>
#include <string.h>

#define MAXLINES 100        /* max number of lines to be sorted */
#define MAXLEN   100        /* max length of any input line */
#define ALLOCSIZE 1000

char *lineptr[MAXLINES];    /* pointers to text lines */

/* ---- alloc from section 5.4 ---- */
static char allocbuf[ALLOCSIZE];
static char *allocp = allocbuf;

char *alloc(int n)
{
    if (allocbuf + ALLOCSIZE - allocp >= n) {
        allocp += n;
        return allocp - n;
    }
    return NULL;
}

int get_line(char *s, int lim)
{
    int c;
    char *p = s;

    while (--lim > 0 && (c = getchar()) != EOF && c != '\n')
        *p++ = c;
    if (c == '\n')
        *p++ = c;
    *p = '\0';
    return (int)(p - s);
}

/* readlines: read input lines into lineptr; return their number or -1 */
int readlines(char *lineptr[], int maxlines)
{
    int len, nlines = 0;
    char *p, line[MAXLEN];

    while ((len = get_line(line, MAXLEN)) > 0) {
        if (nlines >= maxlines || (p = alloc(len)) == NULL)
            return -1;
        line[len - 1] = '\0';       /* delete newline */
        strcpy(p, line);
        lineptr[nlines++] = p;
    }
    return nlines;
}

/* writelines: write output lines */
void writelines(char *lineptr[], int nlines)
{
    while (nlines-- > 0)
        printf("%s\n", *lineptr++);
}

/* swap: interchange v[i] and v[j] — only the pointers move */
void swap(char *v[], int i, int j)
{
    char *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

/* qsort_lines: sort v[left]...v[right] into increasing order */
void qsort_lines(char *v[], int left, int right)
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if (strcmp(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_lines(v, left, last - 1);
    qsort_lines(v, last + 1, right);
}

/* sort input lines */
int main(void)
{
    int nlines;

    if ((nlines = readlines(lineptr, MAXLINES)) >= 0) {
        qsort_lines(lineptr, 0, nlines - 1);
        writelines(lineptr, nlines);
        return 0;
    }
    printf("error: input too big to sort\n");
    return 1;
}
```

Запустите **Debug** и раскройте `lineptr` в разделе **Global & static**: у каждого элемента стрелка `→ allocbuf[…]`. При сортировке меняются только адреса в `lineptr`, а сами символы в `allocbuf` остаются на месте.

Новое здесь:

- `char *lineptr[MAXLINES]` — массив из `MAXLINES` элементов, каждый — **указатель на `char`**. `lineptr[i]` — указатель, `*lineptr[i]` — первый символ `i`-й строки.
- В `writelines` параметр `lineptr` — указатель на первый элемент массива, то есть **указатель на указатель** (`char **`). Поэтому работает `*lineptr++`: напечатать строку, на которую указывает текущий элемент, и перейти к следующему элементу.
- Сравнение строк — `strcmp`, а не `<`. Оператор `<` сравнил бы **адреса**.

## 5.7. Многомерные массивы

В Си есть прямоугольные многомерные массивы, хотя используются они реже массивов указателей. Пример: перевод даты «день месяца» в «день года» и обратно. Таблица дней в месяцах — двумерный массив. Первая строка для обычного года, вторая — для високосного:

```c debug
#include <stdio.h>

static char daytab[2][13] = {
    {0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31},
    {0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
};

int is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

/* day_of_year: set day of year from month & day */
int day_of_year(int year, int month, int day)
{
    int leap = is_leap(year);

    for (int i = 1; i < month; i++)
        day += daytab[leap][i];
    return day;
}

/* month_day: set month, day from day of year */
void month_day(int year, int yearday, int *pmonth, int *pday)
{
    int i, leap = is_leap(year);

    for (i = 1; yearday > daytab[leap][i]; i++)
        yearday -= daytab[leap][i];
    *pmonth = i;
    *pday = yearday;
}

int main(void)
{
    int m, d;

    printf("%d\n", day_of_year(1988, 3, 1));    /* leap year: 31 + 29 + 1 */
    month_day(1988, 60, &m, &d);
    printf("%d/%d\n", m, d);
    return 0;
}
```

- Двумерный массив — это одномерный массив, каждый элемент которого — массив. Поэтому индексы пишутся `daytab[i][j]`, а не `daytab[i, j]`. Элементы хранятся **по строкам**: правый индекс меняется быстрее всего.
- Столбец 0 не используется: номера месяцев идут от 1 до 12, и так проще.
- Тип `char` выбран для экономии памяти: 31 помещается в байт.
- `month_day` возвращает **два** значения через указатели `pmonth` и `pday`.
- Значение `is_leap` используется как **индекс** строки таблицы: 0 или 1.

Если двумерный массив передаётся в функцию, в объявлении параметра нужно указать число **столбцов**. Число строк можно не указывать: передаётся указатель на массив строк по 13 `char`. Три равнозначные записи:

```c norun
f(char daytab[2][13]) { ... }
f(char daytab[][13]) { ... }
f(char (*daytab)[13]) { ... }   /* pointer to an array of 13 chars */
```

Скобки в последней записи обязательны. Без них `char *daytab[13]` — массив из 13 указателей.

## 5.8. Инициализация массивов указателей

Функция `month_name(n)` возвращает указатель на название `n`-го месяца. Названия хранятся во **внутреннем статическом** массиве указателей и инициализируются строковыми константами:

```c
#include <stdio.h>

/* month_name: return name of n-th month */
const char *month_name(int n)
{
    static const char *name[] = {
        "Illegal month",
        "January", "February", "March",
        "April", "May", "June",
        "July", "August", "September",
        "October", "November", "December"
    };

    return (n < 1 || n > 12) ? name[0] : name[n];
}

int main(void)
{
    printf("%s, %s, %s\n", month_name(1), month_name(12), month_name(13));
    return 0;
}
```

Размер массива не указан: компилятор считает инициализаторы. Каждой строке выделяется память где-то в статической области, а в массив записываются указатели на неё.

## 5.9. Указатели и многомерные массивы

Новички часто путают двумерный массив и массив указателей:

```c norun
int a[10][20];      /* 200 ints in one block; a[3][4] is computed as 20*3+4 */
int *b[10];         /* only 10 pointers, not initialized */
```

И `a[3][4]`, и `b[3][4]` — законные обращения к `int`. Но `a` — настоящий двумерный массив: память под 200 `int` выделена сразу. `b` — всего 10 указателей. Каждый ещё нужно направить на какой-нибудь массив, и эти массивы могут быть **разной длины**. Это главное преимущество массива указателей, и чаще всего так хранят строки:

```c debug
#include <stdio.h>

int main(void)
{
    const char *name[] = {"Illegal month", "Jan", "Feb", "Mar"};
    char aname[][15] = {"Illegal month", "Jan", "Feb", "Mar"};

    printf("pointers: %zu bytes + the strings\n", sizeof name);
    printf("2D array: %zu bytes\n", sizeof aname);
    printf("%s %s\n", name[2], aname[2]);
    return 0;
}
```

В отладчике `name` — четыре указателя на строки разной длины, а `aname` — прямоугольный блок 4 × 15 байт. В нём короткие строки дополнены нулями.

```quiz
? Что такое `char *lineptr[100]`?
+ массив из 100 указателей на `char`
- указатель на массив из 100 `char`
- массив из 100 строк по 100 символов
> Квадратные скобки «сильнее» звёздочки: сначала массив, его элементы — `char *`.

? Сколько байт у нас занимает `int a[10][20]` и сколько `int *b[10]`?
+ 800 и 40
- 800 и 800
- 40 и 40
> 200 × 4 байта у двумерного массива и 10 × 4 байта у массива указателей. Память под строки `b` нужно выделить отдельно.

? Какое объявление параметра принимает `int t[5][7]`?
+ `void f(int (*t)[7])`
- `void f(int **t)`
- `void f(int *t[7])`
> Двумерный массив превращается в указатель на строку из 7 `int`. `int **` — совсем другой тип.

? Почему строки при сортировке не копируются?
+ переставляются только указатели в массиве `lineptr`
- строки сортируются функцией `strcpy`
- массив `allocbuf` сортирует себя сам
> Обмен двух указателей — это всего 8 байт, независимо от длины строк.
```

## Упражнения

````task
id: kr-ex-5-7
title: Упражнение 5-7. readlines без alloc
---
Перепишите `readlines` так, чтобы строки сохранялись в массиве, который **передаёт `main`**, а не в памяти, которую выдаёт `alloc`. Книга спрашивает: насколько быстрее станет программа? (Ответ: почти не станет. Зато пропадёт зависимость от отдельного распределителя памяти.)

Новая сигнатура: `int readlines(char *lineptr[], int maxlines, char *store, int storesize)`. Программа сортирует строки ввода и печатает их. Если строки не помещаются, она печатает `error: input too big to sort`.
---starter
#include <stdio.h>
#include <string.h>

#define MAXLINES 100
#define MAXLEN   100
#define STORESIZE 1000

int get_line(char *s, int lim)
{
    int c;
    char *p = s;

    while (--lim > 0 && (c = getchar()) != EOF && c != '\n')
        *p++ = c;
    if (c == '\n')
        *p++ = c;
    *p = '\0';
    return (int)(p - s);
}

int readlines(char *lineptr[], int maxlines, char *store, int storesize)
{

}

void swap(char *v[], int i, int j)
{
    char *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_lines(char *v[], int left, int right)
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if (strcmp(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_lines(v, left, last - 1);
    qsort_lines(v, last + 1, right);
}

int main(void)
{
    char *lineptr[MAXLINES];
    char store[STORESIZE];
    int nlines;

    if ((nlines = readlines(lineptr, MAXLINES, store, STORESIZE)) < 0) {
        printf("error: input too big to sort\n");
        return 1;
    }
    qsort_lines(lineptr, 0, nlines - 1);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAXLINES 100
#define MAXLEN   100
#define STORESIZE 1000

int get_line(char *s, int lim)
{
    int c;
    char *p = s;

    while (--lim > 0 && (c = getchar()) != EOF && c != '\n')
        *p++ = c;
    if (c == '\n')
        *p++ = c;
    *p = '\0';
    return (int)(p - s);
}

int readlines(char *lineptr[], int maxlines, char *store, int storesize)
{
    int len, nlines = 0;
    char line[MAXLEN];
    char *p = store, *end = store + storesize;

    while ((len = get_line(line, MAXLEN)) > 0) {
        if (nlines >= maxlines || end - p < len)
            return -1;
        if (line[len - 1] == '\n')
            line[len - 1] = '\0';
        strcpy(p, line);
        lineptr[nlines++] = p;
        p += strlen(p) + 1;
    }
    return nlines;
}

void swap(char *v[], int i, int j)
{
    char *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_lines(char *v[], int left, int right)
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if (strcmp(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_lines(v, left, last - 1);
    qsort_lines(v, last + 1, right);
}

int main(void)
{
    char *lineptr[MAXLINES];
    char store[STORESIZE];
    int nlines;

    if ((nlines = readlines(lineptr, MAXLINES, store, STORESIZE)) < 0) {
        printf("error: input too big to sort\n");
        return 1;
    }
    qsort_lines(lineptr, 0, nlines - 1);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---tests
stdin: pear\napple\nfig\nbanana
stdout:
apple
banana
fig
pear
===
stdin: zeta\nalpha\nAlpha\nbeta
stdout:
Alpha
alpha
beta
zeta
---hint
Ведите указатель `p` на свободное место в `store`. Каждая строка копируется туда, её адрес записывается в `lineptr`, а `p` сдвигается на длину строки плюс 1 (для `'\0'`).
---hint
Перед копированием проверяйте, что осталось место: `store + storesize - p >= len`.
````

````task
id: kr-ex-5-8
title: Упражнение 5-8. Проверка ошибок в датах
---
В `day_of_year` и `month_day` нет никакой проверки аргументов. Добавьте её:

- `day_of_year(year, month, day)` возвращает −1, если месяц не от 1 до 12 или день не от 1 до числа дней в этом месяце;
- `month_day(year, yearday, &m, &d)` возвращает 0 и записывает в `m` и `d` нули, если `yearday` меньше 1 или больше числа дней в году (365 или 366). При успехе возвращает 1.

Программа читает команды: `d год месяц день` — печатает `day_of_year`, `m год деньгода` — печатает `месяц/день` или `invalid`.
---starter
#include <stdio.h>

static char daytab[2][13] = {
    {0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31},
    {0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
};

int is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int day_of_year(int year, int month, int day)
{
    int leap = is_leap(year);

    for (int i = 1; i < month; i++)
        day += daytab[leap][i];
    return day;
}

int month_day(int year, int yearday, int *pmonth, int *pday)
{
    int i, leap = is_leap(year);

    for (i = 1; yearday > daytab[leap][i]; i++)
        yearday -= daytab[leap][i];
    *pmonth = i;
    *pday = yearday;
    return 1;
}

int main(void)
{
    char cmd;
    int y, a, b, m, d;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'd' && scanf("%d %d %d", &y, &a, &b) == 3)
            printf("%d\n", day_of_year(y, a, b));
        else if (cmd == 'm' && scanf("%d %d", &y, &a) == 2) {
            if (month_day(y, a, &m, &d))
                printf("%d/%d\n", m, d);
            else
                printf("invalid\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>

static char daytab[2][13] = {
    {0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31},
    {0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
};

int is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int day_of_year(int year, int month, int day)
{
    int leap = is_leap(year);

    if (month < 1 || month > 12 || day < 1 || day > daytab[leap][month])
        return -1;
    for (int i = 1; i < month; i++)
        day += daytab[leap][i];
    return day;
}

int month_day(int year, int yearday, int *pmonth, int *pday)
{
    int i, leap = is_leap(year);

    if (yearday < 1 || yearday > (leap ? 366 : 365)) {
        *pmonth = *pday = 0;
        return 0;
    }
    for (i = 1; yearday > daytab[leap][i]; i++)
        yearday -= daytab[leap][i];
    *pmonth = i;
    *pday = yearday;
    return 1;
}

int main(void)
{
    char cmd;
    int y, a, b, m, d;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'd' && scanf("%d %d %d", &y, &a, &b) == 3)
            printf("%d\n", day_of_year(y, a, b));
        else if (cmd == 'm' && scanf("%d %d", &y, &a) == 2) {
            if (month_day(y, a, &m, &d))
                printf("%d/%d\n", m, d);
            else
                printf("invalid\n");
        }
    }
    return 0;
}
---tests
stdin: d 1988 3 1\nd 2023 2 29\nd 2024 2 29\nd 2023 13 1\nd 2023 4 31\nd 2023 1 0
stdout:
61
-1
60
-1
-1
-1
===
stdin: m 1988 60\nm 2023 365\nm 2023 366\nm 2024 366\nm 2023 0
stdout:
2/29
12/31
invalid
12/31
invalid
---hint
Проверка `day > daytab[leap][month]` возможна только после того, как убедились, что `month` от 1 до 12. Иначе это выход за границы таблицы.
````

````task
id: kr-ex-5-9
title: Упражнение 5-9. Даты через указатели
---
Перепишите `day_of_year` и `month_day` с указателями вместо индексов. Результат не меняется, поэтому, кроме тестов, проверяется сам код: индексировать переменной (`daytab[leap][i]`, `p[i]`) нельзя. Единственное исключение — выбор строки таблицы `daytab[leap]`: он даёт указатель на её начало.

Программа читает команды `d год месяц день` и `m год деньгода`. Даты правильные.
---starter
#include <stdio.h>

static char daytab[2][13] = {
    {0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31},
    {0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
};

int is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int day_of_year(int year, int month, int day)
{
    int leap = is_leap(year);

    for (int i = 1; i < month; i++)
        day += daytab[leap][i];
    return day;
}

void month_day(int year, int yearday, int *pmonth, int *pday)
{
    int i, leap = is_leap(year);

    for (i = 1; yearday > daytab[leap][i]; i++)
        yearday -= daytab[leap][i];
    *pmonth = i;
    *pday = yearday;
}

int main(void)
{
    char cmd;
    int y, a, b, m, d;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'd' && scanf("%d %d %d", &y, &a, &b) == 3)
            printf("%d\n", day_of_year(y, a, b));
        else if (cmd == 'm' && scanf("%d %d", &y, &a) == 2) {
            month_day(y, a, &m, &d);
            printf("%d/%d\n", m, d);
        }
    }
    return 0;
}
---solution
#include <stdio.h>

static char daytab[2][13] = {
    {0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31},
    {0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
};

int is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int day_of_year(int year, int month, int day)
{
    const char *p = daytab[is_leap(year)];

    while (--month > 0)
        day += *++p;                /* p[0] is not used */
    return day;
}

void month_day(int year, int yearday, int *pmonth, int *pday)
{
    const char *start = daytab[is_leap(year)];
    const char *p = start + 1;

    while (yearday > *p)
        yearday -= *p++;
    *pmonth = (int)(p - start);     /* the distance is the month number */
    *pday = yearday;
}

int main(void)
{
    char cmd;
    int y, a, b, m, d;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'd' && scanf("%d %d %d", &y, &a, &b) == 3)
            printf("%d\n", day_of_year(y, a, b));
        else if (cmd == 'm' && scanf("%d %d", &y, &a) == 2) {
            month_day(y, a, &m, &d);
            printf("%d/%d\n", m, d);
        }
    }
    return 0;
}
---rules
forbid /(?<!daytab)\[\s*[A-Za-z_(]/ Индекса-переменной в квадратных скобках быть не должно (кроме `daytab[leap]`).
require /char\s*\*\s*\w+/ Функции обходят строку таблицы указателем `char *`.
---tests
stdin: d 1988 3 1\nd 2023 12 31\nd 2024 12 31\nd 2023 1 1
stdout:
61
365
366
1
===
stdin: m 1988 60\nm 2023 60\nm 2023 1\nm 2024 366\nm 1900 365
stdout:
2/29
3/1
1/1
12/31
12/31
---hint
`char *p = daytab[leap];` — указатель на начало нужной строки. Дальше двигайте его: `*++p`.
---hint
Номер месяца в `month_day` — разность указателей: текущего и начала строки.
````
