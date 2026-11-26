---
id: kr-5-6
title: Указатели на функции. Сложные объявления
summary: Универсальная сортировка, которой функцию сравнения передают как аргумент; void *; ключ -n. Как читать объявления вроде char (*(*x())[])() и программа dcl, которая переводит их на английский. Разделы 5.11–5.12, упражнения 5-14…5-20.
sources: K&R 2nd ed., гл. 5.11–5.12; Керниган, Ритчи (2001), гл. 5.11–5.12; van der Linden «Expert C Programming», гл. 3 «Unscrambling Declarations in C»; Introduction_to_C___C++_Function_Pointers__Callbacks.pdf (в библиотеке)
---

## 5.11. Указатели на функции

Функция в Си — не переменная. Но можно получить **указатель на функцию**: его можно присваивать, хранить в массивах, передавать в другие функции и возвращать из них.

Изменим сортировку из раздела 5.6: с ключом `-n` строки сравниваются как **числа**, без ключа — как текст. Сам алгоритм сортировки один и тот же. Различается только функция **сравнения**, поэтому её передадут сортировке как аргумент.

```c debug args="-n" stdin="10\n9\n100\n-2.5\n33\n"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

/* the two comparison functions have the same type */
int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

int cmp_number(const void *a, const void *b)
{
    double v1 = atof(a), v2 = atof(b);
    return (v1 > v2) - (v1 < v2);       /* -1, 0 or 1 */
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

/* qsort_any: sort v[left]...v[right] using comp to compare elements */
void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines, numeric = 0;

    if (argc > 1 && strcmp(argv[1], "-n") == 0)
        numeric = 1;
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, numeric ? cmp_number : cmp_text);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
```

Запустите с `-n`, потом очистите аргументы и запустите снова. Текстовая сортировка поставит `100` раньше `33`.

Разберём новое:

- `int (*comp)(const void *, const void *)` — параметр `comp` является **указателем на функцию**, которая принимает два `const void *` и возвращает `int`. Скобки вокруг `*comp` обязательны: `int *comp(...)` — это объявление функции, которая **возвращает** `int *`.
- Имя функции без скобок — её адрес, как имя массива. Поэтому `numeric ? cmp_number : cmp_text` выбирает один из двух адресов, и `&` не нужен.
- Вызов через указатель: `(*comp)(v[i], v[left])`. Можно и короче: `comp(v[i], v[left])`.
- `void *` — **обобщённый указатель**. Любой указатель на объект можно превратить в `void *` и обратно без потери информации. Поэтому `qsort_any` ничего не знает о строках: она переставляет «указатели на что-то», а смысл знает только функция сравнения.

В отладчике войдите в `qsort_any` и посмотрите на параметр `comp`: его значение — `→ function cmp_number`.

> [!WARNING]
> В книге функции сравнения объявлены от `char *`, а при вызове `strcmp` приводится к нужному типу: `(int (*)(void*,void*))strcmp`. Стандарт считает вызов функции через указатель **несовместимого** типа неопределённым поведением. На обычных машинах это работает, но правильнее писать функции сравнения от `const void *`, как мы и сделали. Так же устроены стандартные `qsort` и `bsearch` из `<stdlib.h>`.

Стандартная `qsort` сортирует массив любых элементов. Ей передают размер элемента, а функции сравнения — **адреса** элементов:

```c
#include <stdio.h>
#include <stdlib.h>

int cmp_int(const void *a, const void *b)
{
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void)
{
    int v[] = {42, 7, 19, -3, 100, 0};
    size_t n = sizeof v / sizeof v[0];

    qsort(v, n, sizeof v[0], cmp_int);
    for (size_t i = 0; i < n; i++)
        printf("%d ", v[i]);
    printf("\n");
    return 0;
}
```

> [!TIP]
> Почему не `return x - y;`? Для больших чисел разность переполняет `int`, например `INT_MIN - 1`, а это неопределённое поведение. Выражение `(x > y) - (x < y)` всегда даёт −1, 0 или 1.

> [!EMBEDDED]
> Указатели на функции — основа **обратных вызовов** (*callbacks*) во встраиваемых системах. Это таблицы обработчиков прерываний (*vector table*), обработчики событий в драйверах, конечные автоматы в виде массива функций по состояниям. В библиотеке есть отдельный документ «Introduction to C/C++ Function Pointers & Callbacks».

## 5.12. Сложные объявления

Синтаксис объявлений Си критикуют, особенно когда в них участвуют указатели на функции. Он задуман так, чтобы объявление выглядело как **использование**: `int *p` — «выражение `*p` имеет тип `int`». Для простых случаев это удобно, для сложных — путает. Сравните:

```c norun
int *f();       /* f: function returning pointer to int */
int (*pf)();    /* pf: pointer to function returning int */
```

Звёздочка — префиксная операция с более низким приоритетом, чем `()`. Поэтому для «указателя на функцию» нужны скобки.

Правило чтения: начинайте с имени и идите **вправо**, пока это возможно (`[]` — «массив», `()` — «функция»), затем **влево** (`*` — «указатель на»). Скобки меняют направление.

| Объявление | Что это |
|---|---|
| `char **argv` | argv: pointer to pointer to char |
| `int (*daytab)[13]` | daytab: pointer to array[13] of int |
| `int *daytab[13]` | daytab: array[13] of pointer to int |
| `void *comp()` | comp: function returning pointer to void |
| `void (*comp)()` | comp: pointer to function returning void |
| `char (*(*x())[])()` | x: function returning pointer to array[] of pointer to function returning char |
| `char (*(*x[3])())[5]` | x: array[3] of pointer to function returning pointer to array[5] of char |

На практике сложные объявления **разбивают на шаги** с помощью `typedef` (раздел 6.7):

```c norun
typedef int (*Comparator)(const void *, const void *);
void qsort_any(void *v[], int left, int right, Comparator comp);
```

### Программа dcl

Книга заканчивает главу программой `dcl`, которая переводит объявление Си на английский язык. Она построена по **грамматике** объявления, записанной упрощённо:

```text
dcl:         optional *'s  direct-dcl
direct-dcl:  name
             (dcl)
             direct-dcl()
             direct-dcl[optional size]
```

Две функции `dcl` и `dirdcl` **взаимно рекурсивны**: каждая вызывает другую. Это **рекурсивный спуск** — классический способ писать синтаксические анализаторы. Так, кстати, устроен и разбор программ в учебной машине этого учебника. Наша версия:

```c stdin="char **argv\nint (*daytab)[13]\nint *daytab[13]\nvoid (*comp)()\nchar (*(*x())[])()\nchar (*(*x[3])())[5]\n"
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100

enum { NAME, PARENS, BRACKETS };

int getch(void);
void ungetch(int c);
void dcl(void);
void dirdcl(void);

int tokentype;              /* type of last token */
char token[MAXTOKEN];       /* last token string */
char name[MAXTOKEN];        /* identifier name */
char datatype[MAXTOKEN];    /* data type: char, int, etc. */
char out[1000];             /* output string */

/* gettoken: return the next token */
int gettoken(void)
{
    int c;
    char *p = token;

    while ((c = getch()) == ' ' || c == '\t')
        ;
    if (c == '(') {
        if ((c = getch()) == ')') {
            strcpy(token, "()");
            return tokentype = PARENS;
        }
        ungetch(c);
        return tokentype = '(';
    }
    if (c == '[') {
        for (*p++ = c; (*p++ = getch()) != ']'; )
            ;
        *p = '\0';
        return tokentype = BRACKETS;
    }
    if (isalpha(c)) {
        for (*p++ = c; isalnum(c = getch()); )
            *p++ = c;
        *p = '\0';
        ungetch(c);
        return tokentype = NAME;
    }
    return tokentype = c;
}

/* dcl: parse a declarator */
void dcl(void)
{
    int ns;

    for (ns = 0; gettoken() == '*'; )   /* count *'s */
        ns++;
    dirdcl();
    while (ns-- > 0)
        strcat(out, " pointer to");
}

/* dirdcl: parse a direct declarator */
void dirdcl(void)
{
    int type;

    if (tokentype == '(') {             /* ( dcl ) */
        dcl();
        if (tokentype != ')')
            printf("error: missing )\n");
    } else if (tokentype == NAME)       /* variable name */
        strcpy(name, token);
    else
        printf("error: expected name or (dcl)\n");
    while ((type = gettoken()) == PARENS || type == BRACKETS)
        if (type == PARENS)
            strcat(out, " function returning");
        else {
            strcat(out, " array");
            strcat(out, token);
            strcat(out, " of");
        }
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

/* convert declaration to words */
int main(void)
{
    while (gettoken() != EOF) {         /* 1st token on line */
        strcpy(datatype, token);        /* is the datatype */
        out[0] = '\0';
        dcl();                          /* parse rest of line */
        if (tokentype != '\n')
            printf("syntax error\n");
        printf("%s:%s %s\n", name, out, datatype);
    }
    return 0;
}
```

Впишите в поле **Input** свои объявления. Попробуйте и неправильные, например `int (*x`. Программа выдаст ошибки, но не сможет после них восстановиться — это тема упражнения 5-18.

Книга приводит и обратную программу `undcl`. Она читает словесное описание вида `x () * [] * () char` (это `x is a function returning a pointer to an array of pointers to functions returning char`) и строит из него объявление `char (*(*x())[])()`.

```quiz
? Что объявлено: `int *f(int);`?
+ функция, возвращающая указатель на int
- указатель на функцию, возвращающую int
- массив указателей
> `()` связывает сильнее `*`. Для указателя на функцию нужно `int (*f)(int);`.

? Как вызвать функцию через указатель `int (*op)(int, int)`?
+ `op(2, 3)` или `(*op)(2, 3)`
- только `*op(2, 3)`
- `&op(2, 3)`
> Обе записи допустимы. `*op(2, 3)` означает разыменовать **результат** вызова.

? Прочитайте: `int (*a[4])(void)`.
+ массив из 4 указателей на функции без параметров, возвращающие int
- указатель на массив из 4 функций
- функция, возвращающая массив указателей
> От имени: `a[4]` — массив из 4 элементов, `*` — указателей, `(void)` — на функции, `int` — возвращающие int.

? Почему в функции сравнения лучше `(x > y) - (x < y)`, чем `x - y`?
+ разность может переполнить int, а сравнения — нет
- так быстрее
- `x - y` не компилируется для `const void *`
> Переполнение знакового int — неопределённое поведение.
```

## Упражнения: ключи сортировки

Во всех задачах ниже основа — программа сортировки из раздела 5.11. Ключи можно комбинировать: `-n -r`, `-f -r`.

````task
id: kr-ex-5-14
title: Упражнение 5-14. Ключ -r
---
Добавьте ключ `-r` (*reverse*) — сортировка по **убыванию**. Он должен работать и вместе с `-n`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

int cmp_number(const void *a, const void *b)
{
    double v1 = atof(a), v2 = atof(b);
    return (v1 > v2) - (v1 < v2);
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines, numeric = 0;

    for (int i = 1; i < argc; i++)
        if (strcmp(argv[i], "-n") == 0)
            numeric = 1;
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, numeric ? cmp_number : cmp_text);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

int cmp_number(const void *a, const void *b)
{
    double v1 = atof(a), v2 = atof(b);
    return (v1 > v2) - (v1 < v2);
}

int (*base_cmp)(const void *, const void *);   /* the comparison being reversed */

int cmp_reverse(const void *a, const void *b)
{
    return base_cmp(b, a);
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines, numeric = 0, reverse = 0;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-n") == 0)
            numeric = 1;
        else if (strcmp(argv[i], "-r") == 0)
            reverse = 1;
    }
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    base_cmp = numeric ? cmp_number : cmp_text;
    qsort_any((void **)lineptr, 0, nlines - 1, reverse ? cmp_reverse : base_cmp);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---tests
args: -r
stdin: pear\napple\nfig
stdout:
pear
fig
apple
===
args: -n -r
stdin: 10\n9\n100\n-2.5
stdout:
100
10
9
-2.5
===
args: -n
stdin: 10\n9\n100
stdout:
9
10
100
---hint
Проще всего завести ещё одну функцию сравнения, которая вызывает «настоящую», поменяв аргументы местами. Указатель на «настоящую» функцию можно хранить во внешней переменной.
````

````task
id: kr-ex-5-15
title: Упражнение 5-15. Ключ -f
---
Добавьте ключ `-f` (*fold*): при сравнении строк не различать регистр букв, так что `a` и `A` равны. Строки печатаются в исходном виде. Ключ работает вместе с `-r`.

Чтобы результат не зависел от алгоритма сортировки, строки, равные без учёта регистра, в тестах не встречаются.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

int cmp_number(const void *a, const void *b)
{
    double v1 = atof(a), v2 = atof(b);
    return (v1 > v2) - (v1 < v2);
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines, numeric = 0;

    for (int i = 1; i < argc; i++)
        if (strcmp(argv[i], "-n") == 0)
            numeric = 1;
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, numeric ? cmp_number : cmp_text);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

int cmp_fold(const void *a, const void *b)
{
    const unsigned char *s = a, *t = b;

    for ( ; tolower(*s) == tolower(*t); s++, t++)
        if (*s == '\0')
            return 0;
    return tolower(*s) - tolower(*t);
}

int cmp_number(const void *a, const void *b)
{
    double v1 = atof(a), v2 = atof(b);
    return (v1 > v2) - (v1 < v2);
}

int (*base_cmp)(const void *, const void *);

int cmp_reverse(const void *a, const void *b)
{
    return base_cmp(b, a);
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines, numeric = 0, reverse = 0, fold = 0;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-n") == 0)
            numeric = 1;
        else if (strcmp(argv[i], "-r") == 0)
            reverse = 1;
        else if (strcmp(argv[i], "-f") == 0)
            fold = 1;
    }
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    base_cmp = numeric ? cmp_number : fold ? cmp_fold : cmp_text;
    qsort_any((void **)lineptr, 0, nlines - 1, reverse ? cmp_reverse : base_cmp);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---tests
args: -f
stdin: banana\nApple\ncherry\nBlueberry
stdout:
Apple
banana
Blueberry
cherry
===
stdin: banana\nApple\ncherry\nBlueberry
stdout:
Apple
Blueberry
banana
cherry
===
args: -f -r
stdin: b\nA\nc
stdout:
c
b
A
---hint
Напишите `cmp_fold` по образцу `strcmp`, только сравнивайте `tolower(*s)` и `tolower(*t)`. Указатели внутри лучше сделать `const unsigned char *`, чтобы `tolower` получала неотрицательные значения.
````

````task
id: kr-ex-5-16
title: Упражнение 5-16. Ключ -d
---
Добавьте ключ `-d` (*directory order*): при сравнении учитываются **только** буквы, цифры и пробелы, остальные символы пропускаются. Так сортируют словари и указатели в книгах. Должен работать вместе с `-f`.

`-d`: строки `a-c`, `ab`, `a.a` сравниваются как `ac`, `ab`, `aa`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

int cmp_text(const void *a, const void *b)
{
    return strcmp(a, b);
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines;

    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, cmp_text);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];
int fold = 0, dir = 0;

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

static int counts(int c)
{
    return !dir || isalnum(c) || c == ' ' || c == '\0';
}

/* cmp_chars: compare with the -f and -d options */
int cmp_chars(const void *a, const void *b)
{
    const unsigned char *s = a, *t = b;

    for (;;) {
        while (!counts(*s))
            s++;
        while (!counts(*t))
            t++;
        int x = fold ? tolower(*s) : *s;
        int y = fold ? tolower(*t) : *t;
        if (x != y)
            return x - y;
        if (x == '\0')
            return 0;
        s++;
        t++;
    }
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int main(int argc, char *argv[])
{
    int nlines;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-f") == 0)
            fold = 1;
        else if (strcmp(argv[i], "-d") == 0)
            dir = 1;
    }
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, cmp_chars);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---tests
args: -d
stdin: a-c\nab\na.a
stdout:
a.a
ab
a-c
===
stdin: a-c\nab\na.a
stdout:
a-c
a.a
ab
===
args: -d -f
stdin: (Zeta)\nalpha!\nBeta
stdout:
alpha!
Beta
(Zeta)
---hint
В функции сравнения перед каждым шагом пропускайте у обеих строк символы, которые «не считаются», то есть не `isalnum` и не пробел. Конец строки `'\0'` пропускать нельзя.
````

````task
id: kr-ex-5-17
title: Упражнение 5-17. Сортировка по полям
---
Добавьте в программу сортировки **поля**: у каждого поля свои ключи. Книга оставляет формат на ваше усмотрение, здесь он такой:

- поля строки разделены двоеточием и нумеруются с 1. Недостающее поле считается пустым;
- каждый аргумент командной строки — номер поля (одна цифра) и буквы ключей после него: `f` — не различать регистр, `d` — учитывать только буквы, цифры и пробелы, `n` — сравнивать как числа, `r` — обратный порядок этого поля;
- строки сравниваются по первому аргументу, при равенстве — по второму и так далее. Если равны все поля, порядок определяет `strcmp` целых строк (поэтому результат однозначен);
- без аргументов сортируются целые строки через `strcmp`.

Пример: указатель книги с аргументами `1df 2n` сортируется сначала по термину, потом по номеру страницы.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

int cmp_lines(const void *a, const void *b)
{
    return strcmp(a, b);
}

int main(int argc, char *argv[])
{
    int nlines;

    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, cmp_lines);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXLINES 100
#define MAXLEN   100

char *lineptr[MAXLINES];

int readlines(char *lineptr[], int maxlines)
{
    char line[MAXLEN];
    int n = 0;

    while (n < maxlines && fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if ((lineptr[n] = malloc(strlen(line) + 1)) == NULL)
            return -1;
        strcpy(lineptr[n++], line);
    }
    return n;
}

void swap(void *v[], int i, int j)
{
    void *temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

void qsort_any(void *v[], int left, int right, int (*comp)(const void *, const void *))
{
    int last;

    if (left >= right)
        return;
    swap(v, left, (left + right) / 2);
    last = left;
    for (int i = left + 1; i <= right; i++)
        if ((*comp)(v[i], v[left]) < 0)
            swap(v, ++last, i);
    swap(v, left, last);
    qsort_any(v, left, last - 1, comp);
    qsort_any(v, last + 1, right, comp);
}

char **keys;            /* key arguments: field number and option letters */
int nkeys = 0;

/* find_field: return the start of field n (1, 2, ...) of s and store its end */
const char *find_field(const char *s, int n, const char **end)
{
    while (--n > 0) {
        while (*s != '\0' && *s != ':')
            s++;
        if (*s == ':')
            s++;
    }
    for (*end = s; **end != '\0' && **end != ':'; ++*end)
        ;
    return s;
}

/* cmp_text: compare two fields, dir: only letters, digits and blanks count */
int cmp_text(const char *s, const char *send, const char *t, const char *tend, int fold, int dir)
{
    for (;;) {
        while (dir && s < send && !isalnum((unsigned char)*s) && *s != ' ')
            s++;
        while (dir && t < tend && !isalnum((unsigned char)*t) && *t != ' ')
            t++;
        if (s >= send || t >= tend)
            return (s < send) - (t < tend);
        int x = (unsigned char)*s++, y = (unsigned char)*t++;
        if (fold) {
            x = tolower(x);
            y = tolower(y);
        }
        if (x != y)
            return x - y;
    }
}

/* cmp_lines: compare two lines field by field */
int cmp_lines(const void *a, const void *b)
{
    for (int i = 0; i < nkeys; i++) {
        const char *options = keys[i] + 1;
        const char *send, *tend;
        const char *s = find_field(a, keys[i][0] - '0', &send);
        const char *t = find_field(b, keys[i][0] - '0', &tend);
        int result;

        if (strchr(options, 'n') != NULL) {
            double x = atof(s), y = atof(t);        /* atof stops at ':' */
            result = (x > y) - (x < y);
        } else
            result = cmp_text(s, send, t, tend, strchr(options, 'f') != NULL, strchr(options, 'd') != NULL);
        if (strchr(options, 'r') != NULL)
            result = -result;
        if (result != 0)
            return result;
    }
    return strcmp(a, b);
}

int main(int argc, char *argv[])
{
    int nlines;

    keys = argv + 1;
    nkeys = argc - 1;
    if ((nlines = readlines(lineptr, MAXLINES)) < 0) {
        printf("input too big to sort\n");
        return 1;
    }
    qsort_any((void **)lineptr, 0, nlines - 1, cmp_lines);
    for (int i = 0; i < nlines; i++)
        printf("%s\n", lineptr[i]);
    return 0;
}
---tests
args: 1df 2n
stdin: pointer:93\narray:100\nPointer:8\n*pointer:205\nArray:22\nstruct:127
stdout:
Array:22
array:100
Pointer:8
pointer:93
*pointer:205
struct:127
===
args: 2nr
stdin: nut:800\nbolt:25\ngear:7\nscrew:800
stdout:
nut:800
screw:800
bolt:25
gear:7
===
args: 3 1f
stdin: b:1:x\nA:2:x\nc:3\nB:0:w\na:9:x
stdout:
c:3
B:0:w
A:2:x
a:9:x
b:1:x
===
stdin: b:2\na:3\nB:1
stdout:
B:1
a:3
b:2
---hint
Функция сравнения проходит по аргументам по порядку и возвращает первый ненулевой результат. Если все поля равны — `strcmp` целых строк.
---hint
Поле удобно задать парой указателей: на начало и за конец. Копировать его не нужно.
---hint
`strchr(options, 'n') != NULL` проверяет, есть ли буква `n` среди ключей поля.
````

````task
id: kr-ex-5-18
title: Упражнение 5-18. dcl и ошибки
---
Программа `dcl` после ошибки теряется: печатает лишние сообщения и разбирает остаток строки как новое объявление, а на `int x[3` без `]` читает за конец массива. Научите её восстанавливаться. Для каждой строки ввода печатается **ровно одна** строка:

- перевод объявления, если оно правильное, — в том же виде, что и раньше;
- `syntax error`, если нет. Остаток строки пропускается, и разбор продолжается со следующей.

Пустые строки (и строки из одних пробелов) пропускаются молча. Объявление должно начинаться с имени типа из одного слова. Последняя строка ввода заканчивается `\n`.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100

enum { NAME, PARENS, BRACKETS };

int getch(void);
void ungetch(int c);
void dcl(void);
void dirdcl(void);

int tokentype;              /* type of last token */
char token[MAXTOKEN];       /* last token string */
char name[MAXTOKEN];        /* identifier name */
char datatype[MAXTOKEN];    /* data type: char, int, etc. */
char out[1000];             /* output string */

/* gettoken: return the next token */
int gettoken(void)
{
    int c;
    char *p = token;

    while ((c = getch()) == ' ' || c == '\t')
        ;
    if (c == '(') {
        if ((c = getch()) == ')') {
            strcpy(token, "()");
            return tokentype = PARENS;
        }
        ungetch(c);
        return tokentype = '(';
    }
    if (c == '[') {
        for (*p++ = c; (*p++ = getch()) != ']'; )
            ;
        *p = '\0';
        return tokentype = BRACKETS;
    }
    if (isalpha(c)) {
        for (*p++ = c; isalnum(c = getch()); )
            *p++ = c;
        *p = '\0';
        ungetch(c);
        return tokentype = NAME;
    }
    return tokentype = c;
}

/* dcl: parse a declarator */
void dcl(void)
{
    int ns;

    for (ns = 0; gettoken() == '*'; )   /* count *'s */
        ns++;
    dirdcl();
    while (ns-- > 0)
        strcat(out, " pointer to");
}

/* dirdcl: parse a direct declarator */
void dirdcl(void)
{
    int type;

    if (tokentype == '(') {             /* ( dcl ) */
        dcl();
        if (tokentype != ')')
            printf("error: missing )\n");
    } else if (tokentype == NAME)       /* variable name */
        strcpy(name, token);
    else
        printf("error: expected name or (dcl)\n");
    while ((type = gettoken()) == PARENS || type == BRACKETS)
        if (type == PARENS)
            strcat(out, " function returning");
        else {
            strcat(out, " array");
            strcat(out, token);
            strcat(out, " of");
        }
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

/* convert declarations to words */
int main(void)
{
    while (gettoken() != EOF) {         /* 1st token on line */
        strcpy(datatype, token);        /* is the datatype */
        out[0] = '\0';
        dcl();                          /* parse rest of line */
        if (tokentype != '\n')
            printf("syntax error\n");
        printf("%s:%s %s\n", name, out, datatype);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100

enum { NAME, PARENS, BRACKETS };

int getch(void);
void ungetch(int c);
void dcl(void);
void dirdcl(void);

int tokentype;              /* type of last token */
char token[MAXTOKEN];       /* last token string */
char name[MAXTOKEN];        /* identifier name */
char datatype[MAXTOKEN];    /* data type: char, int, etc. */
char out[1000];             /* output string */

int failed;                 /* nonzero after a syntax error in the current line */

/* gettoken: return the next token */
int gettoken(void)
{
    int c;
    char *p = token;

    while ((c = getch()) == ' ' || c == '\t')
        ;
    if (c == '(') {
        if ((c = getch()) == ')') {
            strcpy(token, "()");
            return tokentype = PARENS;
        }
        ungetch(c);
        return tokentype = '(';
    }
    if (c == '[') {
        *p++ = (char)c;
        while ((c = getch()) != ']' && c != '\n' && c != EOF)
            if (p < token + MAXTOKEN - 2)
                *p++ = (char)c;
        if (c != ']') {                 /* no ] in this line */
            ungetch(c);
            failed = 1;
            return tokentype = '[';
        }
        *p++ = (char)c;
        *p = '\0';
        return tokentype = BRACKETS;
    }
    if (isalpha(c)) {
        *p++ = (char)c;
        while (isalnum(c = getch()))
            if (p < token + MAXTOKEN - 1)
                *p++ = (char)c;
        *p = '\0';
        ungetch(c);
        return tokentype = NAME;
    }
    return tokentype = c;
}

/* dcl: parse a declarator */
void dcl(void)
{
    int ns;

    for (ns = 0; gettoken() == '*'; )
        ns++;
    dirdcl();
    while (ns-- > 0)
        strcat(out, " pointer to");
}

/* dirdcl: parse a direct declarator */
void dirdcl(void)
{
    int type;

    if (tokentype == '(') {
        dcl();
        if (tokentype != ')')
            failed = 1;
    } else if (tokentype == NAME)
        strcpy(name, token);
    else
        failed = 1;
    if (failed)                         /* do not read past the error */
        return;
    while ((type = gettoken()) == PARENS || type == BRACKETS)
        if (type == PARENS)
            strcat(out, " function returning");
        else {
            strcat(out, " array");
            strcat(out, token);
            strcat(out, " of");
        }
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

/* convert declarations to words */
int main(void)
{
    while (gettoken() != EOF) {
        if (tokentype == '\n')          /* empty line */
            continue;
        failed = (tokentype != NAME);
        out[0] = name[0] = '\0';
        if (!failed) {
            strcpy(datatype, token);
            dcl();
        }
        if (!failed && tokentype == '\n') {
            printf("%s:%s %s\n", name, out, datatype);
            continue;
        }
        printf("syntax error\n");
        while (tokentype != '\n' && tokentype != EOF)
            gettoken();                 /* skip the rest of the line */
    }
    return 0;
}
---tests
stdin: char **argv\nint (*x\nint (*daytab)[13]\n
stdout:
argv: pointer to pointer to char
syntax error
daytab: pointer to array[13] of int
===
stdin: int x[3\nint *)\nvoid (*comp)()\n* int\nint a b c\nchar (*(*x())[])()\n
stdout:
syntax error
syntax error
comp: pointer to function returning void
syntax error
syntax error
x: function returning pointer to array[] of pointer to function returning char
===
stdin: \n   \nint ((x)\nint 5\nint y\n
stdout:
syntax error
syntax error
y: int
===
stdin: int (*f(\nint *p[2](\nint *q[2]\n
stdout:
syntax error
syntax error
q: array[2] of pointer to int
---hint
Вместо печати сообщения поднимайте общий флаг ошибки. Главное — после ошибки больше не читать лексемы внутри `dcl` и `dirdcl`, иначе съедите `\n`.
---hint
В `main`: если флаг поднят или строка не кончилась на `\n`, напечатайте `syntax error` и читайте лексемы, пока не встретится `\n` или `EOF`.
---hint
В ветке `[` функции `gettoken` остановитесь не только на `]`, но и на `\n` и `EOF`, а перевод строки верните во ввод.
````

````task
id: kr-ex-5-19
title: Упражнение 5-19. undcl без лишних скобок
---
`undcl` строит объявление по словесному описанию: `x () * [] * () char` означает «`x` — функция, возвращающая указатель на массив указателей на функции, возвращающие `char`». Версия из книги заключает в скобки **каждый** указатель и вместо `char *x` печатает `char (*x)`.

Измените программу так, чтобы скобки появлялись только там, где без них объявление имело бы другой смысл.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100

enum { NAME, PARENS, BRACKETS };

int tokentype;
char token[MAXTOKEN];
char out[1000];

/* gettoken: return the next token */
int gettoken(void)
{
    int c;
    char *p = token;

    while ((c = getchar()) == ' ' || c == '\t')
        ;
    if (c == '(') {
        if ((c = getchar()) == ')') {
            strcpy(token, "()");
            return tokentype = PARENS;
        }
        ungetc(c, stdin);
        return tokentype = '(';
    }
    if (c == '[') {
        *p++ = (char)c;
        while ((c = getchar()) != ']' && c != EOF && p < token + MAXTOKEN - 2)
            *p++ = (char)c;
        *p++ = ']';
        *p = '\0';
        return tokentype = BRACKETS;
    }
    if (isalpha(c)) {
        *p++ = (char)c;
        while (isalnum(c = getchar()) && p < token + MAXTOKEN - 1)
            *p++ = (char)c;
        *p = '\0';
        ungetc(c, stdin);
        return tokentype = NAME;
    }
    return tokentype = c;
}

/* undcl: convert word description to declaration */
int main(void)
{
    int type;
    char temp[1100];

    while (gettoken() != EOF) {
        strcpy(out, token);
        while ((type = gettoken()) != '\n' && type != EOF)
            if (type == PARENS || type == BRACKETS)
                strcat(out, token);
            else if (type == '*') {
                sprintf(temp, "(*%s)", out);
                strcpy(out, temp);
            } else if (type == NAME) {
                sprintf(temp, "%s %s", token, out);
                strcpy(out, temp);
            } else
                printf("invalid input at %s\n", token);
        printf("%s\n", out);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100

enum { NAME, PARENS, BRACKETS };

int tokentype;
char token[MAXTOKEN];
char out[1000];

/* gettoken: return the next token */
int gettoken(void)
{
    int c;
    char *p = token;

    while ((c = getchar()) == ' ' || c == '\t')
        ;
    if (c == '(') {
        if ((c = getchar()) == ')') {
            strcpy(token, "()");
            return tokentype = PARENS;
        }
        ungetc(c, stdin);
        return tokentype = '(';
    }
    if (c == '[') {
        *p++ = (char)c;
        while ((c = getchar()) != ']' && c != EOF && p < token + MAXTOKEN - 2)
            *p++ = (char)c;
        *p++ = ']';
        *p = '\0';
        return tokentype = BRACKETS;
    }
    if (isalpha(c)) {
        *p++ = (char)c;
        while (isalnum(c = getchar()) && p < token + MAXTOKEN - 1)
            *p++ = (char)c;
        *p = '\0';
        ungetc(c, stdin);
        return tokentype = NAME;
    }
    return tokentype = c;
}

/* undcl: convert word description to declaration */
int main(void)
{
    int type, star;             /* star: the last thing added was a * */
    char temp[1100];

    while (gettoken() != EOF) {
        strcpy(out, token);
        star = 0;
        while ((type = gettoken()) != '\n' && type != EOF)
            if (type == PARENS || type == BRACKETS) {
                if (star) {     /* () and [] bind tighter than * */
                    sprintf(temp, "(%s)", out);
                    strcpy(out, temp);
                    star = 0;
                }
                strcat(out, token);
            } else if (type == '*') {
                sprintf(temp, "*%s", out);
                strcpy(out, temp);
                star = 1;
            } else if (type == NAME) {
                sprintf(temp, "%s %s", token, out);
                strcpy(out, temp);
            } else
                printf("invalid input at %s\n", token);
        printf("%s\n", out);
    }
    return 0;
}
---tests
stdin: x () * [] * () char\nx * char\nargv * * char\n
stdout:
char (*(*x())[])()
char *x
char **argv
===
stdin: daytab * [13] int\ndaytab [13] * int\ncomp * () void\nf () * int\n
stdout:
int (*daytab)[13]
int *daytab[13]
void (*comp)()
int *f()
===
stdin: x [3] * () * [5] char\np * * [4] int\nn int\n
stdout:
char (*(*x[3])())[5]
int (**p)[4]
int n
---hint
Скобки нужны, только если сразу **после** указателя идёт `()` или `[]`: они связывают сильнее, чем `*`.
---hint
Не ставьте скобки сразу. Запомните, что последней была добавлена `*`, и заключите всё в скобки, когда встретится `()` или `[]`.
````

````task
id: kr-ex-5-20
title: Упражнение 5-20. dcl с параметрами и const
---
Расширьте `dcl`: она должна понимать типы из нескольких слов, квалификаторы `const` и `volatile` и типы параметров функций. Требования:

- тип — одно или несколько слов из списка `void char short int long float double signed unsigned const volatile`; печатается в том же порядке: `const char`, `unsigned long`;
- `* const` печатается как `const pointer to`, так же с `volatile`;
- `()` печатается как ` function returning`, а с параметрами — ` function taking (…) returning`. Параметры печатаются через запятую и пробел в виде «описание тип», например `pointer to const char` или просто `int`. Имена параметров не печатаются. `(void)` печатается как `(void)`;
- параметром может быть любое объявление, в том числе указатель на функцию и массив, с именем или без него;
- при ошибке печатается `syntax error`.

Пример: `int (*comp)(const void *, const void *)` → `comp: pointer to function taking (pointer to const void, pointer to const void) returning int`.

В заготовке строка читается целиком, а `next` выдаёт лексемы: `NAME`, `BRACKETS` (вместе с `[...]`), `END` или сам символ. Параметры пока не разбираются.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100
#define MAXLINE  500
#define MAXOUT   1000

enum { END, NAME, BRACKETS };

char line[MAXLINE];         /* current line */
const char *lp;             /* next character in it */
int tokentype;              /* type of last token */
char token[MAXTOKEN];       /* last token string */
int failed;                 /* nonzero after a syntax error */

/* next: read the next token of the line */
void next(void)
{
    char *p = token;

    while (*lp == ' ' || *lp == '\t')
        lp++;
    if (isalpha((unsigned char)*lp) || *lp == '_') {
        while ((isalnum((unsigned char)*lp) || *lp == '_') && p < token + MAXTOKEN - 1)
            *p++ = *lp++;
        tokentype = NAME;
    } else if (*lp == '[') {
        while (*lp != '\0' && *lp != ']' && p < token + MAXTOKEN - 2)
            *p++ = *lp++;
        if (*lp == ']')
            *p++ = *lp++;
        else
            failed = 1;
        tokentype = BRACKETS;
    } else if (*lp == '\0')
        tokentype = END;
    else
        tokentype = (unsigned char)*lp++;
    *p = '\0';
}

void dcl(char *out, char *name);

/* specifiers: read the type; so far it is a single word */
void specifiers(char *out)
{
    if (tokentype != NAME)
        failed = 1;
    strcpy(out, token);
    next();
}

/* dirdcl: parse a direct declarator */
void dirdcl(char *out, char *name)
{
    if (tokentype == '(') {
        next();
        dcl(out, name);
        if (tokentype != ')')
            failed = 1;
        next();
    } else if (tokentype == NAME) {
        strcpy(name, token);
        next();
    }
    while (!failed && (tokentype == '(' || tokentype == BRACKETS))
        if (tokentype == BRACKETS) {
            strcat(out, " array");
            strcat(out, token);
            strcat(out, " of");
            next();
        } else {
            next();
            if (tokentype != ')')       /* parameters are not supported yet */
                failed = 1;
            strcat(out, " function returning");
            next();
        }
}

/* dcl: parse a declarator */
void dcl(char *out, char *name)
{
    if (tokentype == '*') {
        next();
        dcl(out, name);
        strcat(out, " pointer to");
    } else
        dirdcl(out, name);
}

/* convert declarations to words */
int main(void)
{
    char name[MAXTOKEN], type[MAXOUT], out[MAXOUT];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        lp = line;
        failed = 0;
        name[0] = type[0] = out[0] = '\0';
        next();
        specifiers(type);
        dcl(out, name);
        if (failed || tokentype != END || name[0] == '\0')
            printf("syntax error\n");
        else
            printf("%s:%s %s\n", name, out, type);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAXTOKEN 100
#define MAXLINE  500
#define MAXOUT   1000

enum { END, NAME, BRACKETS };

char line[MAXLINE];         /* current line */
const char *lp;             /* next character in it */
int tokentype;              /* type of last token */
char token[MAXTOKEN];       /* last token string */
int failed;                 /* nonzero after a syntax error */

/* next: read the next token of the line */
void next(void)
{
    char *p = token;

    while (*lp == ' ' || *lp == '\t')
        lp++;
    if (isalpha((unsigned char)*lp) || *lp == '_') {
        while ((isalnum((unsigned char)*lp) || *lp == '_') && p < token + MAXTOKEN - 1)
            *p++ = *lp++;
        tokentype = NAME;
    } else if (*lp == '[') {
        while (*lp != '\0' && *lp != ']' && p < token + MAXTOKEN - 2)
            *p++ = *lp++;
        if (*lp == ']')
            *p++ = *lp++;
        else
            failed = 1;
        tokentype = BRACKETS;
    } else if (*lp == '\0')
        tokentype = END;
    else
        tokentype = (unsigned char)*lp++;
    *p = '\0';
}

void dcl(char *out, char *name);

int is_qualifier(void)
{
    return tokentype == NAME && (strcmp(token, "const") == 0 || strcmp(token, "volatile") == 0);
}

/* is_type: is the token a word of a type? */
int is_type(void)
{
    static const char *words[] = { "void", "char", "short", "int", "long", "float", "double",
                                   "signed", "unsigned", "const", "volatile", NULL };

    if (tokentype != NAME)
        return 0;
    for (const char **w = words; *w != NULL; w++)
        if (strcmp(token, *w) == 0)
            return 1;
    return 0;
}

/* specifiers: read all the words of a type */
void specifiers(char *out)
{
    if (!is_type())
        failed = 1;
    for (; is_type(); next()) {
        if (out[0] != '\0')
            strcat(out, " ");
        strcat(out, token);
    }
}

/* is_group: does the current ( open a nested declarator, not a parameter list? */
int is_group(void)
{
    const char *save = lp;
    int result;

    next();
    result = tokentype == '*' || tokentype == '(' || (tokentype == NAME && !is_type());
    lp = save;                  /* look ahead only */
    tokentype = '(';
    return result;
}

/* params: parse a parameter list, the current token is ( */
void params(char *out)
{
    next();
    if (tokentype == ')') {
        strcat(out, " function returning");
        next();
        return;
    }
    strcat(out, " function taking (");
    for (;;) {
        char type[MAXOUT] = "", desc[MAXOUT] = "", name[MAXTOKEN] = "";

        specifiers(type);
        dcl(desc, name);
        if (failed)
            return;
        if (desc[0] != '\0') {
            strcat(out, desc + 1);      /* without the leading blank */
            strcat(out, " ");
        }
        strcat(out, type);
        if (tokentype != ',')
            break;
        strcat(out, ", ");
        next();
    }
    if (tokentype != ')')
        failed = 1;
    next();
    strcat(out, ") returning");
}

/* dirdcl: parse a direct declarator; the name may be missing in a parameter */
void dirdcl(char *out, char *name)
{
    if (tokentype == '(' && is_group()) {
        next();
        dcl(out, name);
        if (tokentype != ')')
            failed = 1;
        next();
    } else if (tokentype == NAME && !is_type()) {
        strcpy(name, token);
        next();
    }
    while (!failed && (tokentype == '(' || tokentype == BRACKETS))
        if (tokentype == BRACKETS) {
            strcat(out, " array");
            strcat(out, token);
            strcat(out, " of");
            next();
        } else
            params(out);
}

/* dcl: parse a declarator */
void dcl(char *out, char *name)
{
    if (tokentype == '*') {
        char quals[MAXTOKEN] = "";

        for (next(); is_qualifier(); next()) {
            strcat(quals, " ");
            strcat(quals, token);
        }
        dcl(out, name);
        strcat(out, quals);
        strcat(out, " pointer to");
    } else
        dirdcl(out, name);
}

/* convert declarations to words */
int main(void)
{
    char name[MAXTOKEN], type[MAXOUT], out[MAXOUT];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        lp = line;
        failed = 0;
        name[0] = type[0] = out[0] = '\0';
        next();
        specifiers(type);
        dcl(out, name);
        if (failed || tokentype != END || name[0] == '\0')
            printf("syntax error\n");
        else
            printf("%s:%s %s\n", name, out, type);
    }
    return 0;
}
---tests
stdin: int (*comp)(const void *, const void *)\nchar **argv\nconst char *s\nchar *const p\n
stdout:
comp: pointer to function taking (pointer to const void, pointer to const void) returning int
argv: pointer to pointer to char
s: pointer to const char
p: const pointer to char
===
stdin: unsigned long f(void)\nint g()\nvoid (*signal(int, void (*)(int)))(int)\n
stdout:
f: function taking (void) returning unsigned long
g: function returning int
signal: function taking (int, pointer to function taking (int) returning void) returning pointer to function taking (int) returning void
===
stdin: int main(int argc, char *argv[])\nvolatile unsigned int *const reg[4]\nchar (*(*x[3])(double))[5]\n
stdout:
main: function taking (int, array[] of pointer to char) returning int
reg: array[4] of const pointer to volatile unsigned int
x: array[3] of pointer to function taking (double) returning pointer to array[5] of char
===
stdin: foo x\nint f(int,)\nint (*p\nint f(x)\nint *\nconst char *const *pp\n
stdout:
syntax error
syntax error
syntax error
syntax error
syntax error
pp: pointer to const pointer to const char
---hint
Параметр устроен как обычное объявление: тип и описатель, у которого может не быть имени. Поэтому для него вызываются те же `specifiers` и `dcl`, только с собственными массивами.
---hint
Скобка `(` после типа без имени неоднозначна: `void (*)(int)` — вложенный описатель, `int (int)` — список параметров. Загляните на лексему вперёд: `*`, `(` или имя означают вложенный описатель.
---hint
У `* const` слово `const` относится к самому указателю. Запомните его, разберите остальной описатель и лишь затем допишите ` const pointer to`.
````
