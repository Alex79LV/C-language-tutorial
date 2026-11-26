---
id: kr-1-5
title: Строки и внешние переменные
summary: Программа «самая длинная строка» — символьные массивы, функции get_line и copy, завершающий '\0'. Затем та же программа на внешних переменных и разговор о том, почему так лучше не делать. Разделы 1.9–1.10, упражнения 1-16…1-24.
sources: K&R 2nd ed., гл. 1.9–1.10; Керниган, Ритчи (2001), гл. 1.9–1.10; Тондо, Гимпел «Книга ответов», упр. 1-16…1-24
---

## 1.9. Символьные массивы

Задача: прочитать текст и напечатать самую длинную строку. Схема программы:

```text
while (есть ещё строка)
    if (она длиннее самой длинной из прочитанных)
        запомнить её
        запомнить её длину
напечатать самую длинную строку
```

Части схемы естественно оформить отдельными функциями: `get_line` читает следующую строку, `copy` сохраняет её.

```c debug stdin="short\na much longer line\nmid-size line\n"
#include <stdio.h>

#define MAXLINE 1000    /* maximum input line length */

int get_line(char line[], int maxline);
void copy(char to[], const char from[]);

/* print the longest input line */
int main(void)
{
    int len;                /* current line length */
    int max = 0;            /* maximum length seen so far */
    char line[MAXLINE];     /* current input line */
    char longest[MAXLINE];  /* longest line saved here */

    while ((len = get_line(line, MAXLINE)) > 0)
        if (len > max) {
            max = len;
            copy(longest, line);
        }
    if (max > 0)            /* there was a line */
        printf("%s", longest);
    return 0;
}

/* get_line: read a line into s, return length (including '\n') */
int get_line(char s[], int lim)
{
    int c, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = c;
    if (c == '\n') {
        s[i] = c;
        ++i;
    }
    s[i] = '\0';
    return i;
}

/* copy: copy 'from' into 'to'; assume 'to' is big enough */
void copy(char to[], const char from[])
{
    int i = 0;

    while ((to[i] = from[i]) != '\0')
        ++i;
}
```

Запустите по шагам. Отладчик показывает массивы `line` и `longest` как строки в кавычках. Внутри `get_line` видно, как символы по одному заполняют массив.

Главное в разделе:

- **Строка в Си — массив `char`, который заканчивается нулевым символом `'\0'`.** Константа `"hello\n"` хранится в памяти как семь байт: `h e l l o \n \0`. Функции вроде `printf("%s")` печатают символы до первого `'\0'`. Поэтому `get_line` дописывает его в конец.
- `get_line` возвращает длину строки, а **0 означает конец ввода**. Пустая строка возвращает 1: в ней есть символ `'\n'`.
- `void` — функция ничего не возвращает. `copy` нужна ради действия, а не ради результата.
- Массив передаётся в функцию **по адресу**: `get_line` и `copy` пишут прямо в массивы `main`. Это исключение из правила «передача по значению» из раздела 1.8.
- `char line[]` в списке параметров — размер не указан, потому что массив создаёт вызывающая функция. `const char from[]` (в книге `const` нет) обещает, что функция не изменит исходную строку.
- Условие `i < lim - 1 && …` проверяется **слева направо**, и как только одна часть ложна, дальше не вычисляется. Поэтому лишний символ не будет прочитан и записан, когда массив уже полон.

> [!WARNING]
> В книге функция называется `getline`. Под Linux и macOS программа с таким именем не соберётся: в POSIX `stdio.h` уже объявляет `getline` с другими параметрами. Поэтому у нас `get_line`.

## 1.10. Внешние переменные и область видимости

Переменные `line`, `longest` из `main` — **локальные** (в книге их называют *automatic*). Они появляются при входе в функцию и исчезают при выходе, и никакая другая функция их не видит.

Альтернатива — **внешние** (глобальные) переменные: они объявлены вне всех функций, существуют всё время работы программы и доступны любой функции. Перепишем программу так:

```c stdin="short\na much longer line\nmid-size line\n"
#include <stdio.h>

#define MAXLINE 1000

int max;                /* maximum length seen so far */
char line[MAXLINE];     /* current input line */
char longest[MAXLINE];  /* longest line saved here */

int get_line(void);
void copy(void);

/* print the longest input line; specialized version */
int main(void)
{
    int len;
    extern int max;         /* optional: the definition is above */
    extern char longest[];

    max = 0;
    while ((len = get_line()) > 0)
        if (len > max) {
            max = len;
            copy();
        }
    if (max > 0)
        printf("%s", longest);
    return 0;
}

int get_line(void)
{
    int c, i;
    extern char line[];

    for (i = 0; i < MAXLINE - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        line[i] = c;
    if (c == '\n') {
        line[i] = c;
        ++i;
    }
    line[i] = '\0';
    return i;
}

void copy(void)
{
    int i = 0;
    extern char line[], longest[];

    while ((longest[i] = line[i]) != '\0')
        ++i;
}
```

- **Определение** `int max;` вне функций выделяет память. **Объявление** `extern int max;` внутри функции лишь сообщает: «такая переменная есть где-то снаружи». Если определение стоит в том же файле выше, `extern` можно не писать. Он обязателен, когда переменная определена в **другом** файле.
- Внешние переменные автоматически обнуляются при запуске.
- Функции без параметров объявлены как `get_line(void)`. В C89 пустые скобки `()` означали «параметры не проверять», а не «параметров нет».

Сами авторы предупреждают: так писать соблазнительно, но опасно. Функции, которые общаются через глобальные переменные, скрыто зависят друг от друга. Эту версию `get_line` нельзя использовать для чтения в другой массив, а любая функция может случайно испортить `max`. Используйте глобальные переменные только тогда, когда без них действительно не обойтись.

> [!EMBEDDED]
> В прошивках глобальные переменные встречаются чаще: ими обмениваются основной цикл и обработчики прерываний. Такие переменные объявляют с `volatile`, а доступ к ним защищают. Подробно — в части 12 основного курса.

```quiz
? Сколько байт занимает в памяти строковая константа `"abc"`?
= 4
> Три символа и завершающий `'\0'`.

? Что вернёт `get_line` для пустой строки (пользователь сразу нажал Enter)?
- 0
+ 1
- −1
> В пустой строке есть один символ — `'\n'`. Ноль означает конец ввода.

? Может ли функция изменить элементы массива, переданного ей как аргумент?
+ да, потому что передаётся адрес начала массива
- нет, аргументы всегда передаются по значению
- только если массив глобальный
> Имя массива в аргументе превращается в адрес его первого элемента. Функция работает с тем же массивом.

? Чем `extern int max;` отличается от `int max;` вне функций?
+ `extern` только объявляет переменную, а `int max;` определяет её и выделяет память
- ничем
- `extern` делает переменную константой
> Определение — одно на всю программу, объявлений может быть сколько угодно.
```

## Упражнения

````task
id: kr-ex-1-16
title: Упражнение 1-16. Длинные строки без ограничения
---
Программа из раздела 1.9 запоминает строку не длиннее `MAXLINE - 1` символов. Измените её так, чтобы она верно определяла **длину** самой длинной строки любого размера, а сохраняла столько её текста, сколько поместится.

Чтобы тесты были короткими, возьмите `MAXLINE 16`. Напечатайте две строки:

1. длину самой длинной строки **без** символа `'\n'`;
2. её начало — не больше 15 символов (без `'\n'`).

Если самых длинных строк несколько, берите первую. Для ввода

```text
tiny
this line is longer than sixteen characters
mid
```

вывод:

```text
43
this line is lo
```
---starter
#include <stdio.h>

#define MAXLINE 16

int get_line(char s[], int lim);
void copy(char to[], const char from[]);

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

#define MAXLINE 16

int get_line(char s[], int lim);
void copy(char to[], const char from[]);

int main(void)
{
    int len, max = 0;
    char line[MAXLINE], longest[MAXLINE];

    while ((len = get_line(line, MAXLINE)) >= 0)
        if (len > max) {
            max = len;
            copy(longest, line);
        }
    if (max > 0)
        printf("%d\n%s\n", max, longest);
    return 0;
}

/* get_line: store up to lim-1 characters (without '\n'),
   return the full length of the line, or -1 at end of input */
int get_line(char s[], int lim)
{
    int c, len = 0;

    while ((c = getchar()) != EOF && c != '\n') {
        if (len < lim - 1)
            s[len] = c;
        ++len;
    }
    s[len < lim - 1 ? len : lim - 1] = '\0';
    if (c == EOF && len == 0)
        return -1;
    return len;
}

void copy(char to[], const char from[])
{
    int i = 0;

    while ((to[i] = from[i]) != '\0')
        ++i;
}
---tests
stdin: tiny\nthis line is longer than sixteen characters\nmid
stdout:
43
this line is lo
===
stdin: one\nthree\nfour
stdout:
5
three
===
stdin: a\nbb\n\nexactly fifteen\nxx
stdout:
15
exactly fifteen
---hint
Пусть `get_line` продолжает читать символы до `'\n'` или `EOF`, даже когда массив заполнен: записывает только первые `lim - 1`, а считает все.
---hint
Конец ввода нужно отличать от пустой строки. Например, возвращайте −1 при `EOF` в самом начале строки, а пустую строку — как 0.
````

````task
id: kr-ex-1-17
title: Упражнение 1-17. Строки длиннее порога
---
Напечатайте все строки ввода, длина которых (без `'\n'`) **больше** порога. В книге порог — 80 символов. Чтобы тесты были читаемыми, возьмите `#define LIMIT 20`.

Ввод:

```text
short line
this line has more than twenty chars
exactly twenty chars
```

вывод (в третьей строке ровно 20 символов, она не печатается):

```text
this line has more than twenty chars
```
---starter
#include <stdio.h>

#define MAXLINE 1000
#define LIMIT 20

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

#define MAXLINE 1000
#define LIMIT 20

int get_line(char s[], int lim);

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) > 0) {
        int text_len = (line[len - 1] == '\n') ? len - 1 : len;
        if (text_len > LIMIT)
            printf("%s", line);
    }
    return 0;
}

int get_line(char s[], int lim)
{
    int c, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = c;
    if (c == '\n') {
        s[i] = c;
        ++i;
    }
    s[i] = '\0';
    return i;
}
---tests
stdin: short line\nthis line has more than twenty chars\nexactly twenty chars
stdout:
this line has more than twenty chars
===
stdin: 123456789012345678901\n12345678901234567890\nanother long line of text here
stdout:
123456789012345678901
another long line of text here
===
stdin: nothing\nis long
stdout:
---hint
Возьмите `get_line` из раздела 1.9. Она возвращает длину вместе с `'\n'`, поэтому сравнивайте аккуратно: в строке ровно 20 символов плюс перевод строки.
````

````task
id: kr-ex-1-18
title: Упражнение 1-18. Хвостовые пробелы и пустые строки
---
Удалите в конце каждой строки пробелы и табуляции, а строки, ставшие пустыми, не печатайте совсем.

Ввод (точкой показан пробел): `hello···` / `······` / `world→` (→ — табуляция) — вывод: `hello` и `world`.

Подсказка для проверки: тесты сравнивают вывод, **не** игнорируя пустые строки. Пробелы в концах строк при проверке не видны, так что главное здесь — выбросить пустые строки.
---starter
#include <stdio.h>

#define MAXLINE 1000

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

#define MAXLINE 1000

int get_line(char s[], int lim);

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) > 0) {
        int i = len - 1;
        if (line[i] == '\n')
            --i;
        while (i >= 0 && (line[i] == ' ' || line[i] == '\t'))
            --i;
        if (i >= 0) {
            line[i + 1] = '\n';
            line[i + 2] = '\0';
            printf("%s", line);
        }
    }
    return 0;
}

int get_line(char s[], int lim)
{
    int c, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = c;
    if (c == '\n') {
        s[i] = c;
        ++i;
    }
    s[i] = '\0';
    return i;
}
---tests
stdin: hello   \n      \nworld\t
stdout:
hello
world
===
stdin: \n\nfirst\n\t \t\nsecond  word  \n\n
stdout:
first
second  word
---hint
Идите от конца строки к началу (с индекса `len - 1`), пропуская `'\n'`, пробелы и табуляции. Если ничего не осталось — строку не печатаем.
````

````task
id: kr-ex-1-19
title: Упражнение 1-19. Функция reverse
---
Напишите функцию `void reverse(char s[])`, которая переворачивает строку `s` на месте. С её помощью напечатайте каждую строку ввода задом наперёд. Символ `'\n'` должен остаться в конце, а не переехать в начало.

Ввод `hello` → вывод `olleh`.
---starter
#include <stdio.h>

#define MAXLINE 1000

void reverse(char s[]);

int main(void)
{

    return 0;
}

void reverse(char s[])
{

}
---solution
#include <stdio.h>

#define MAXLINE 1000

int get_line(char s[], int lim);
void reverse(char s[]);

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) > 0) {
        if (line[len - 1] == '\n')
            line[len - 1] = '\0';
        reverse(line);
        printf("%s\n", line);
    }
    return 0;
}

/* reverse: reverse string s in place */
void reverse(char s[])
{
    int i = 0, j = 0;

    while (s[j] != '\0')
        ++j;
    for (--j; i < j; ++i, --j) {
        char tmp = s[i];
        s[i] = s[j];
        s[j] = tmp;
    }
}

int get_line(char s[], int lim)
{
    int c, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = c;
    if (c == '\n') {
        s[i] = c;
        ++i;
    }
    s[i] = '\0';
    return i;
}
---tests
stdin: hello
stdout:
olleh
===
stdin: The C Programming Language\nab\nx\n12345
stdout:
egaugnaL gnimmargorP C ehT
ba
x
54321
---hint
Найдите индекс последнего символа (перед `'\0'`). Затем меняйте местами `s[i]` и `s[j]`, сдвигая `i` вперёд, а `j` назад, пока они не встретятся.
````

````task
id: kr-ex-1-20
title: Упражнение 1-20. detab
---
Напишите программу `detab`, которая заменяет символы табуляции во вводе нужным числом пробелов — до следующей **позиции табуляции**. Позиции табуляции стоят через каждые 8 колонок: 0, 8, 16, … (`#define TABSTOP 8`). После перевода строки отсчёт колонок начинается заново.

Ввод `ab<TAB>c` → вывод `ab` + 6 пробелов + `c` (буква `c` встаёт в колонку 8).
---starter
#include <stdio.h>

#define TABSTOP 8

int main(void)
{
    int c, col = 0;     /* col: current output column */

    return 0;
}
---solution
#include <stdio.h>

#define TABSTOP 8

int main(void)
{
    int c, col = 0;     /* col: current output column */

    while ((c = getchar()) != EOF) {
        if (c == '\t') {
            do {
                putchar(' ');
                ++col;
            } while (col % TABSTOP != 0);
        } else {
            putchar(c);
            if (c == '\n')
                col = 0;
            else
                ++col;
        }
    }
    return 0;
}
---tests
stdin: ab\tc
stdout:
ab      c
===
stdin: \tx\nabcdefgh\ty\n1234567\tz
stdout:
        x
abcdefgh        y
1234567 z
---hint
Ведите счётчик текущей колонки `col`. Табуляция печатает пробелы, пока `col` не станет кратным 8 (но хотя бы один пробел).
````

````task
id: kr-ex-1-23
title: Упражнение 1-23. Удаление комментариев
---
Напишите программу, которая удаляет из программы на Си все комментарии `/* … */`. Учтите строки в двойных кавычках и символьные константы: внутри них `/*` — это не комментарий. Внутри строк может встречаться `\"`. Комментарии `//` обрабатывать не нужно (в C89 их не было).

Ввод:

```text
int x = 1; /* counter */
char *s = "/* not a comment */";
```

вывод (пробел перед удалённым комментарием сохраняется):

```text
int x = 1;
char *s = "/* not a comment */";
```
---starter
#include <stdio.h>

int main(void)
{
    int c;

    return 0;
}
---solution
#include <stdio.h>

#define CODE    0
#define COMMENT 1
#define STRING  2   /* inside "..." or '...' */

int main(void)
{
    int c, next, state = CODE, quote = 0;

    while ((c = getchar()) != EOF) {
        if (state == CODE) {
            if (c == '/') {
                next = getchar();
                if (next == '*') {
                    state = COMMENT;
                    continue;
                }
                putchar(c);
                if (next == EOF)
                    break;
                c = next;
            }
            if (c == '"' || c == '\'') {
                state = STRING;
                quote = c;
            }
            putchar(c);
        } else if (state == COMMENT) {
            if (c == '*') {
                next = getchar();
                if (next == '/')
                    state = CODE;
                else if (next != EOF)
                    ungetc(next, stdin);
            }
        } else {    /* STRING */
            putchar(c);
            if (c == '\\') {
                next = getchar();
                if (next == EOF)
                    break;
                putchar(next);
            } else if (c == quote)
                state = CODE;
        }
    }
    return 0;
}
---tests
stdin: int x = 1; /* counter */\nchar *s = "/* not a comment */";
stdout:
int x = 1;
char *s = "/* not a comment */";
===
stdin: a/**/b\n/* multi\n   line */c = '/';\nprintf("\"/*\"");
stdout:
ab
c = '/';
printf("\"/*\"");
===
stdin: x = 4 / 2; /* half ** */ y = 1;
stdout:
x = 4 / 2;  y = 1;
---hint
Программа — конечный автомат с состояниями «код», «комментарий», «строка». Переходы: `/*` в коде начинает комментарий, `*/` его заканчивает, кавычка в коде начинает строку, такая же кавычка в строке её заканчивает.
---hint
После `/` нужно заглянуть на следующий символ. Если это не `*`, оба символа надо напечатать: `4 / 2` — это деление. Функция `ungetc(c, stdin)` возвращает символ обратно во ввод.
---hint
В строке `\"` не закрывает её: после обратной черты печатайте следующий символ без анализа.
````

## Ещё три упражнения главы

Условия этих упражнений в книге оставляют много свободы. Чтобы решение можно было проверить автоматически, спорные места здесь уточнены.

````task
id: kr-ex-1-21
title: Упражнение 1-21. entab
---
Напишите `entab` — обратную к `detab` программу. Она заменяет цепочки пробелов **наименьшим** числом табуляций и пробелов, при котором текст выглядит так же. Позиции табуляции — через каждые 8 колонок.

Книга спрашивает, что печатать, если до позиции табуляции остался ровно один пробел: годится и табуляция, и пробел. Здесь в этом случае печатается **пробел**.

Табуляции на экране не видно, поэтому программа печатает вместо неё два символа: `\` и `t` — то есть `printf("\\t")`. Табуляции во вводе считаются сдвигом до следующей позиции.

Ввод из 8 пробелов и `x` → `\tx`. Ввод `abcdefg`, пробел, `x` → `abcdefg x`: до колонки 8 остался один пробел.
---starter
#include <stdio.h>

#define TABSTOP 8

int main(void)
{
    int c;

    while ((c = getchar()) != EOF)
        putchar(c);
    return 0;
}
---solution
#include <stdio.h>

#define TABSTOP 8

/* put_gap: move the output from column from to column to with the fewest characters */
void put_gap(int from, int to)
{
    int stop;

    while (from < to) {
        stop = (from / TABSTOP + 1) * TABSTOP;
        if (stop <= to && stop - from > 1) {
            printf("\\t");
            from = stop;
        } else {
            putchar(' ');
            ++from;
        }
    }
}

int main(void)
{
    int c;
    int col = 0;        /* column reached by the input */
    int out = 0;        /* column reached by the output */

    while ((c = getchar()) != EOF) {
        if (c == ' ')
            ++col;
        else if (c == '\t')
            col = (col / TABSTOP + 1) * TABSTOP;
        else {
            put_gap(out, col);
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
            out = col;
        }
    }
    return 0;
}
---tests
stdin:         x\nabcdefg x
stdout:
\tx
abcdefg x
===
stdin: ab      c\n                  far\na b  c
stdout:
ab\tc
\t\t  far
a b  c
===
stdin: ab\tc\n   \td\n1234567          z
stdout:
ab\tc
\td
1234567 \t z
---hint
Считайте две колонки: до какой дошёл ввод и до какой — вывод. Пробелы сдвигают только первую. Когда пришёл обычный символ, разницу нужно напечатать.
---hint
Следующая позиция табуляции после колонки `from`: `(from / TABSTOP + 1) * TABSTOP`. Табуляцию можно печатать, если эта позиция не дальше нужной колонки.
````

````task
id: kr-ex-1-22
title: Упражнение 1-22. fold
---
Напишите программу `fold`, которая «сворачивает» длинные строки: каждая строка вывода не длиннее `WIDTH` = 20 символов. Правила:

- строка не длиннее 20 символов печатается без изменений;
- длинная строка разрывается на **последнем** пробеле, перед которым стоит не больше 20 символов. Пробелы в месте разрыва не печатаются — ни в конце первой части, ни в начале второй;
- если подходящего пробела нет (очень длинное слово), строка разрывается ровно после 20 символов;
- остаток обрабатывается так же. Если после разрыва ничего не осталось, пустая строка не печатается.

Строки во вводе не длиннее 999 символов, не начинаются с пробела и не содержат табуляций.
---starter
#include <stdio.h>

#define WIDTH   20
#define MAXLINE 1000

int get_line(char s[], int lim)
{
    int c = EOF, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = (char)c;
    s[i] = '\0';
    return (c == EOF && i == 0) ? -1 : i;   /* -1 at end of input */
}

int main(void)
{
    char line[MAXLINE];

    while (get_line(line, MAXLINE) >= 0)
        printf("%s\n", line);
    return 0;
}
---solution
#include <stdio.h>

#define WIDTH   20
#define MAXLINE 1000

int get_line(char s[], int lim)
{
    int c = EOF, i;

    for (i = 0; i < lim - 1 && (c = getchar()) != EOF && c != '\n'; ++i)
        s[i] = (char)c;
    s[i] = '\0';
    return (c == EOF && i == 0) ? -1 : i;   /* -1 at end of input */
}

/* put_part: print s[from..to-1] as a line */
void put_part(char s[], int from, int to)
{
    for (int i = from; i < to; ++i)
        putchar(s[i]);
    putchar('\n');
}

/* fold: print s, len characters long, in lines of at most WIDTH characters */
void fold(char s[], int len)
{
    int start = 0, brk, end;

    while (len - start > WIDTH) {
        for (brk = start + WIDTH; brk > start && s[brk] != ' '; --brk)
            ;
        end = brk;
        while (end > start && s[end - 1] == ' ')    /* drop blanks before the break */
            --end;
        if (end == start) {                         /* no blank to break at */
            put_part(s, start, start + WIDTH);
            start += WIDTH;
        } else {
            put_part(s, start, end);
            start = brk;
            while (s[start] == ' ')                 /* drop blanks after the break */
                ++start;
            if (start == len)
                return;
        }
    }
    put_part(s, start, len);
}

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) >= 0)
        fold(line, len);
    return 0;
}
---tests
stdin: The quick brown fox jumps over the lazy dog\nshort line
stdout:
The quick brown fox
jumps over the lazy
dog
short line
===
stdin: abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ\nexactly twenty chars\nexactly twenty chars and more
stdout:
abcdefghijklmnopqrst
uvwxyz0123456789ABCD
EFGHIJ
exactly twenty chars
exactly twenty chars
and more
===
stdin: one two three         four five\n\na supercalifragilisticexpialidocious word
stdout:
one two three
four five

a
supercalifragilistic
expialidocious word
---hint
Ищите место разрыва с конца: начните с символа номер 20 от начала куска и идите влево до пробела. Символ с индексом `start + 20` — первый, который уже не помещается, и если это пробел, рвать можно прямо перед ним.
---hint
Найденный разрыв обработайте в обе стороны: отбросьте пробелы перед ним и после него.
````

````task
id: kr-ex-1-24
title: Упражнение 1-24. Проверка скобок
---
Напишите программу, которая ищет простейшие синтаксические ошибки в программе на Си: непарные скобки `()`, `[]`, `{}`, незакрытые кавычки и комментарии. Скобки внутри строк, символьных констант и комментариев (`/* */` и `//`) не считаются, `\"` и `\'` не закрывают кавычку.

Программа печатает **первую** найденную ошибку или `ok`:

- `line N: unexpected ')'` — закрывающая скобка не соответствует последней открытой (или открытых нет). `N` — строка этой скобки;
- `line N: unterminated string` или `line N: unterminated character constant` — строка кончилась раньше, чем кавычка закрылась;
- `line N: unterminated comment` — ввод кончился внутри `/* */`. `N` — строка, где комментарий начался;
- `line N: unclosed '('` — ввод кончился, а скобка не закрыта. Если таких несколько, выводится последняя открытая и её строка.

Строки нумеруются с 1.
---starter
#include <stdio.h>

#define MAXDEPTH 100

char open[MAXDEPTH];        /* brackets that are still open */
int  where[MAXDEPTH];       /* and the lines they are in */

int main(void)
{
    int c, line = 1;

    while ((c = getchar()) != EOF)
        if (c == '\n')
            ++line;
    printf("ok\n");
    return 0;
}
---solution
#include <stdio.h>

#define MAXDEPTH 100

char open[MAXDEPTH];        /* brackets that are still open */
int  where[MAXDEPTH];       /* and the lines they are in */

/* match: return the opening bracket for a closing one, 0 for anything else */
int match(int c)
{
    if (c == ')')
        return '(';
    if (c == ']')
        return '[';
    if (c == '}')
        return '{';
    return 0;
}

int main(void)
{
    int c, next, quote, begin;
    int line = 1, depth = 0;

    while ((c = getchar()) != EOF) {
        if (c == '\n')
            ++line;
        else if (c == '/') {
            next = getchar();
            if (next == '/') {                      // line comment
                while ((c = getchar()) != EOF && c != '\n')
                    ;
                ++line;
            } else if (next == '*') {               /* block comment */
                int prev = 0;
                begin = line;
                while ((c = getchar()) != EOF && !(prev == '*' && c == '/')) {
                    if (c == '\n')
                        ++line;
                    prev = c;
                }
                if (c == EOF) {
                    printf("line %d: unterminated comment\n", begin);
                    return 0;
                }
            } else
                ungetc(next, stdin);
        } else if (c == '"' || c == '\'') {
            quote = c;
            while ((c = getchar()) != EOF && c != '\n' && c != quote)
                if (c == '\\')
                    c = getchar();                  /* skip the escaped character */
            if (c != quote) {
                printf("line %d: unterminated %s\n", line,
                       quote == '"' ? "string" : "character constant");
                return 0;
            }
        } else if (c == '(' || c == '[' || c == '{') {
            if (depth < MAXDEPTH) {
                open[depth] = (char)c;
                where[depth++] = line;
            }
        } else if (match(c) != 0) {
            if (depth == 0 || open[depth - 1] != match(c)) {
                printf("line %d: unexpected '%c'\n", line, c);
                return 0;
            }
            --depth;
        }
    }
    if (depth > 0)
        printf("line %d: unclosed '%c'\n", where[depth - 1], open[depth - 1]);
    else
        printf("ok\n");
    return 0;
}
---tests
stdin: int main(void)\n{\n    int a[3] = {1, 2, 3};   // a comment with ) and "\n    /* another one: } ] */\n    return a[0] / 2;\n}
stdout:
ok
===
stdin: int main(void)\n{\n    if (x[1) }\n}
stdout:
line 3: unexpected ')'
===
stdin: char *s = "a \" ( b";\nint c = '\'' + ')' + '"';\nint f(int x);
stdout:
ok
===
stdin: int main(void)\n{\n    f(1, 2;\n    g();\n
stdout:
line 3: unclosed '('
===
stdin: a = b;\nchar *s = "no end;\n)
stdout:
line 2: unterminated string
===
stdin: x = 1;\n/* starts here\n and never ends\n{
stdout:
line 2: unterminated comment
===
stdin: int c = 'x;\n}
stdout:
line 1: unterminated character constant
===
stdin: }\n{
stdout:
line 1: unexpected '}'
---hint
Открывающие скобки складывайте в стек вместе с номером строки. Закрывающая скобка должна соответствовать вершине стека.
---hint
Строки, символьные константы и комментарии удобно прочитать до конца сразу, как только встретилось их начало. Тогда скобки внутри них до стека не дойдут.
---hint
После `/` посмотрите на следующий символ. Если это не `*` и не `/`, верните его во ввод: `ungetc(next, stdin)`.
````
