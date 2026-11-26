---
id: kr-4-1
title: Основы функций. Функции, возвращающие не int
summary: Как разбить задачу на функции на примере поиска строк по образцу; return и объявления; функция atof и опасность вызова без прототипа. Разделы 4.1–4.2, упражнения 4-1 и 4-2.
sources: K&R 2nd ed., гл. 4.1–4.2; Керниган, Ритчи (2001), гл. 4.1–4.2; основной курс, часть 4 «Функции» (в разработке)
---

Глава 4 о том, как строить программы из функций: передавать данные, прятать подробности, делить программу на файлы. Книга называет функции главным средством борьбы со сложностью. Хорошо спроектированная функция позволяет забыть, **как** выполняется работа, и помнить только, **что** она делает.

## 4.1. Основы функций

Задача: напечатать все строки ввода, которые содержат заданный **образец** — упрощённый аналог программы `grep` из UNIX. Она естественно распадается на три части:

```text
while (есть ещё строка)
    if (строка содержит образец)
        напечатать её
```

Для каждой части напишем отдельную функцию. `get_line` уже знакома по главе 1. Новая — `strindex(s, t)`: она возвращает позицию, с которой строка `t` начинается в `s`, или −1, если `t` в `s` нет.

```c stdin="Functions break large computing tasks into smaller ones.\nThey hide details of operation\nfrom parts of the program that\ndon't need to know about them.\nC programs consist of many small functions.\n"
#include <stdio.h>

#define MAXLINE 1000

int get_line(char line[], int max);
int strindex(const char source[], const char pattern[]);

const char pattern[] = "ion";     /* pattern to search for */

/* find all lines matching pattern */
int main(void)
{
    char line[MAXLINE];
    int found = 0;

    while (get_line(line, MAXLINE) > 0)
        if (strindex(line, pattern) >= 0) {
            printf("%s", line);
            found++;
        }
    return found;       /* number of matching lines */
}

/* get_line: get line into s, return length */
int get_line(char s[], int lim)
{
    int c, i = 0;

    while (--lim > 0 && (c = getchar()) != EOF && c != '\n')
        s[i++] = c;
    if (c == '\n')
        s[i++] = c;
    s[i] = '\0';
    return i;
}

/* strindex: return index of t in s, -1 if none */
int strindex(const char s[], const char t[])
{
    for (int i = 0; s[i] != '\0'; i++) {
        int j = i, k = 0;
        while (t[k] != '\0' && s[j] == t[k]) {
            j++;
            k++;
        }
        if (k > 0 && t[k] == '\0')
            return i;
    }
    return -1;
}
```

Код возврата программы — число найденных строк. Он виден в строке состояния после запуска (*exit code*). Так `main` может сообщить результат тому, кто запустил программу, например командному файлу.

Что важно в разделе:

- Определение функции: `тип-результата имя(объявления параметров) { объявления и инструкции }`. Минимальная функция — `void dummy(void) {}`: ничего не делает и ничего не возвращает. Такие «заглушки» удобны, пока программа пишется по частям.
- `return выражение;` возвращает значение вызвавшей функции, и при необходимости оно приводится к типу результата. Вызывающая функция может это значение проигнорировать. Если функция дошла до `}` без `return`, управление тоже возвращается, но значение не определено. Для функции с результатом это ошибка.
- Функции можно располагать в любом порядке и даже в разных файлах. Программа из нескольких файлов собирается так: `gcc main.c getline.c strindex.c -o grep`. Подробнее — в уроке K4.3.

> [!TIP]
> Стандартная функция `strstr` из `<string.h>` делает то же, что `strindex`, но возвращает указатель на найденное место, а не индекс. С указателями мы встретимся в главе 5.

## 4.2. Функции, возвращающие не целые значения

Функция может возвращать значение любого типа. Напишем `atof`: строка → `double`. В стандартной библиотеке такая функция уже есть (`<stdlib.h>`), поэтому наша называется `atof_kr`:

```c debug
#include <stdio.h>
#include <ctype.h>

/* atof_kr: convert string s to double */
double atof_kr(const char s[])
{
    double val = 0.0, power = 1.0;
    int i = 0, sign;

    while (isspace((unsigned char)s[i]))        /* skip white space */
        i++;
    sign = (s[i] == '-') ? -1 : 1;
    if (s[i] == '+' || s[i] == '-')
        i++;
    for (; isdigit((unsigned char)s[i]); i++)   /* integer part */
        val = 10.0 * val + (s[i] - '0');
    if (s[i] == '.')
        i++;
    for (; isdigit((unsigned char)s[i]); i++) { /* fraction part */
        val = 10.0 * val + (s[i] - '0');
        power *= 10.0;
    }
    return sign * val / power;
}

int main(void)
{
    printf("%g %g %g\n", atof_kr("3.25"), atof_kr("  -0.5"), atof_kr("42"));
    return 0;
}
```

Идея: все цифры, и до точки, и после неё, собираются в одно целое число `val`. Для каждой цифры после точки `power` умножается на 10. В конце `val / power` ставит точку на место.

### Объявляйте функции до вызова

Вызывающая функция должна **знать**, что `atof_kr` возвращает `double`. Иначе компилятор не сможет правильно забрать результат. Поэтому функцию либо определяют выше вызова, либо объявляют прототипом:

```c norun
double atof_kr(const char s[]);     /* prototype: before the first call */
```

В C89 действовало опасное правило: если функция вызывалась без объявления, считалось, что она возвращает `int`. Программа собиралась и молча выдавала мусор: `double` из 8 байт читался как 4-байтовый `int`. Начиная с C99 так нельзя. gcc сообщает о неявном объявлении, а затем о конфликте типов. Запустите:

```c error="compile"
#include <stdio.h>

int main(void)
{
    double sum = 0.0;
    sum += atof_kr("1.5");      /* not declared yet! */
    printf("%g\n", sum);
    return 0;
}

double atof_kr(const char s[])
{
    return 1.5;                 /* stub */
}
```

Функцию `atoi` теперь можно записать через `atof`. Приведение `(int)` обязательно: оно показывает и компилятору, и читателю, что дробная часть отбрасывается намеренно.

```c norun
/* atoi: convert string s to integer using atof */
int atoi(const char s[])
{
    double atof(const char s[]);
    return (int) atof(s);
}
```

```quiz
? Что вернёт `strindex("ababc", "abc")`?
= 2
> Образец `abc` начинается с индекса 2. Первая попытка с индекса 0 (`aba…`) не удалась.

? Какое значение возвращает функция с типом `int`, если она дошла до `}` без `return`?
- 0
+ неопределённое («мусор»)
- −1
> Только `main` в C99 и новее неявно возвращает 0. Для остальных функций результат не определён, и использовать его — ошибка.

? Чему равна строка `"12.5"` в `atof_kr` на последнем шаге, до деления?
+ val = 125, power = 10
- val = 12.5, power = 1
- val = 125, power = 100
> Все цифры собираются в 125. После точки была одна цифра, поэтому power = 10.

? Почему в C89 вызов `atof` без объявления приводил к мусору?
+ компилятор считал, что функция возвращает `int`, и неверно забирал результат типа `double`
- функция не вызывалась
- аргумент не передавался
> Отсюда правило: каждая функция должна быть объявлена до вызова.
```

## Упражнения

````task
id: kr-ex-4-1
title: Упражнение 4-1. strrindex
---
Напишите функцию `strrindex(s, t)`, которая возвращает позицию **самого правого** вхождения `t` в `s`, или −1, если вхождений нет.

Программа читает пары строк (образец, затем строка, в которой ищем) и печатает результат.

Образец `ab`, строка `xabyab` → `4`.
---starter
#include <stdio.h>
#include <string.h>

int strrindex(const char s[], const char t[])
{

}

int main(void)
{
    char t[100], s[200];

    while (fgets(t, sizeof t, stdin) && fgets(s, sizeof s, stdin)) {
        t[strcspn(t, "\n")] = '\0';
        s[strcspn(s, "\n")] = '\0';
        printf("%d\n", strrindex(s, t));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int strrindex(const char s[], const char t[])
{
    int ls = (int)strlen(s), lt = (int)strlen(t);

    if (lt == 0)
        return -1;
    for (int i = ls - lt; i >= 0; i--) {
        int k = 0;
        while (t[k] != '\0' && s[i + k] == t[k])
            k++;
        if (t[k] == '\0')
            return i;
    }
    return -1;
}

int main(void)
{
    char t[100], s[200];

    while (fgets(t, sizeof t, stdin) && fgets(s, sizeof s, stdin)) {
        t[strcspn(t, "\n")] = '\0';
        s[strcspn(s, "\n")] = '\0';
        printf("%d\n", strrindex(s, t));
    }
    return 0;
}
---tests
stdin: ab\nxabyab\nion\nfunctions and instructions\nzz\nnothing here
stdout:
4
22
-1
===
stdin: aa\naaaa\nhello\nhello
stdout:
2
0
---hint
Проще всего перебирать начальную позицию справа налево: от `strlen(s) - strlen(t)` до 0, и вернуть первую найденную.
````

````task
id: kr-ex-4-2
title: Упражнение 4-2. atof с экспонентой
---
Расширьте `atof_kr`, чтобы она понимала научную запись: число может заканчиваться буквой `e` или `E` и целым показателем со знаком или без, например `123.45e-6` или `1E3`.

Программа читает слова и печатает результат `atof_kr` для каждого через `%g`.
---starter
#include <stdio.h>
#include <ctype.h>

double atof_kr(const char s[])
{
    double val = 0.0, power = 1.0;
    int i = 0, sign;

    while (isspace((unsigned char)s[i]))
        i++;
    sign = (s[i] == '-') ? -1 : 1;
    if (s[i] == '+' || s[i] == '-')
        i++;
    for (; isdigit((unsigned char)s[i]); i++)
        val = 10.0 * val + (s[i] - '0');
    if (s[i] == '.')
        i++;
    for (; isdigit((unsigned char)s[i]); i++) {
        val = 10.0 * val + (s[i] - '0');
        power *= 10.0;
    }
    /* add the exponent here */
    return sign * val / power;
}

int main(void)
{
    char w[64];

    while (scanf("%63s", w) == 1)
        printf("%g\n", atof_kr(w));
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

double atof_kr(const char s[])
{
    double val = 0.0, power = 1.0;
    int i = 0, sign;

    while (isspace((unsigned char)s[i]))
        i++;
    sign = (s[i] == '-') ? -1 : 1;
    if (s[i] == '+' || s[i] == '-')
        i++;
    for (; isdigit((unsigned char)s[i]); i++)
        val = 10.0 * val + (s[i] - '0');
    if (s[i] == '.')
        i++;
    for (; isdigit((unsigned char)s[i]); i++) {
        val = 10.0 * val + (s[i] - '0');
        power *= 10.0;
    }
    val = sign * val / power;

    if (s[i] == 'e' || s[i] == 'E') {
        int esign, exp = 0;
        i++;
        esign = (s[i] == '-') ? -1 : 1;
        if (s[i] == '+' || s[i] == '-')
            i++;
        for (; isdigit((unsigned char)s[i]); i++)
            exp = 10 * exp + (s[i] - '0');
        for (; exp > 0; exp--)
            val = (esign > 0) ? val * 10.0 : val / 10.0;
    }
    return val;
}

int main(void)
{
    char w[64];

    while (scanf("%63s", w) == 1)
        printf("%g\n", atof_kr(w));
    return 0;
}
---tests
stdin: 123.45e-6 1E3 2.5e+2 -4e1 7 0.001E2
stdout:
0.00012345
1000
250
-40
7
0.1
---hint
После дробной части проверьте `s[i] == 'e' || s[i] == 'E'`. Затем прочитайте знак и цифры показателя так же, как читается целая часть.
---hint
Умножайте (или делите) `val` на 10 столько раз, каков показатель. Делить на 10 точнее, чем умножать на 0.1: число 0.1 в двоичном виде не представляется точно.
````
