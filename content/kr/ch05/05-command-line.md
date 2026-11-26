---
id: kr-5-5
title: Аргументы командной строки
summary: argc и argv, программа echo в двух версиях, поиск по образцу с ключами -x и -n и разбор *++argv[0]. Раздел 5.10, упражнения 5-10…5-13.
sources: K&R 2nd ed., гл. 5.10; Керниган, Ритчи (2001), гл. 5.10; «CLI Handbook» (cli-handbook.pdf в библиотеке) — как работают аргументы в командной строке
---

## 5.10. Аргументы командной строки

Программе на Си можно передать аргументы при запуске: `echo hello, world` или `gcc -Wall main.c`. Они приходят в `main` через два параметра:

```c norun
int main(int argc, char *argv[])
```

- `argc` (*argument count*) — число аргументов;
- `argv` (*argument vector*) — массив указателей на строки-аргументы.

По соглашению `argv[0]` — имя, под которым запущена программа, поэтому `argc` не меньше 1. Стандарт гарантирует, что `argv[argc]` — нулевой указатель.

```text
echo hello, world

argv ──► argv[0] ──► "echo"
         argv[1] ──► "hello,"
         argv[2] ──► "world"
         argv[3] ──► NULL          argc = 3
```

> [!NOTE]
> **Как передать аргументы в учебнике.** Нажмите **Input** над редактором. В поле **Command-line arguments** впишите аргументы через пробел, а слова с пробелами возьмите в кавычки: `-n "two words"`. В примерах этого урока аргументы уже подставлены. В учебной машине `argv[0]` равен `"prog"`, а у gcc это полный путь к программе, поэтому `argv[0]` в примерах не печатается.

### echo

Программа `echo` печатает свои аргументы через пробел. Первая версия рассматривает `argv` как массив указателей:

```c args="hello, world"
#include <stdio.h>

/* echo command-line arguments; 1st version */
int main(int argc, char *argv[])
{
    for (int i = 1; i < argc; i++)
        printf("%s%s", argv[i], (i < argc - 1) ? " " : "");
    printf("\n");
    return 0;
}
```

Вторая — как указатель на указатель. `argv` — локальная копия, её можно сдвигать: `*++argv` сначала переходит к следующему аргументу, затем берёт указатель на его строку.

```c debug args="hello, world"
#include <stdio.h>

/* echo command-line arguments; 2nd version */
int main(int argc, char *argv[])
{
    while (--argc > 0)
        printf((argc > 1) ? "%s " : "%s\n", *++argv);
    return 0;
}
```

Заметьте: строка формата `printf` — тоже выражение. Здесь её выбирает условная операция.

### Поиск по образцу с ключами

Улучшим программу поиска из раздела 4.1. Образец теперь задаётся первым аргументом, а не зашит в программу. Добавим и ключи, как у программ UNIX:

- `-x` (*except*) — печатать строки, которые **не** содержат образец;
- `-n` (*number*) — печатать номера строк.

Ключи можно писать в любом порядке и даже вместе: `-x -n` или `-nx`.

```c args="-n -x ion" stdin="Functions break large tasks\ninto smaller ones\nand hide details of operation\nfrom parts of the program\n"
#include <stdio.h>
#include <string.h>

#define MAXLINE 1000

int get_line(char *line, int max)
{
    int c;
    char *p = line;

    while (--max > 0 && (c = getchar()) != EOF && c != '\n')
        *p++ = c;
    if (c == '\n')
        *p++ = c;
    *p = '\0';
    return (int)(p - line);
}

/* find: print lines that match pattern from 1st argument */
int main(int argc, char *argv[])
{
    char line[MAXLINE];
    long lineno = 0;
    int c, except = 0, number = 0, found = 0;

    while (--argc > 0 && (*++argv)[0] == '-')
        while ((c = *++argv[0]))
            switch (c) {
            case 'x':
                except = 1;
                break;
            case 'n':
                number = 1;
                break;
            default:
                printf("find: illegal option %c\n", c);
                argc = 0;
                found = -1;
                break;
            }
    if (argc != 1)
        printf("Usage: find -x -n pattern\n");
    else
        while (get_line(line, MAXLINE) > 0) {
            lineno++;
            if ((strstr(line, *argv) != NULL) != except) {
                if (number)
                    printf("%ld:", lineno);
                printf("%s", line);
                found++;
            }
        }
    return found;
}
```

Поменяйте аргументы: уберите `-x`, напишите `-nx ion`, поставьте неизвестный ключ `-z`. Пройдите разбор ключей в **Debug**.

Разберём самое загадочное: `(*++argv)[0]` и `*++argv[0]`.

- `(*++argv)[0]` — сдвинуть `argv` на следующий аргумент, взять строку и её **первый символ**. Скобки обязательны: `[]` связывает сильнее, чем `*` и `++`.
- `*++argv[0]` — это `*++(argv[0])`: сдвинуть указатель **внутри строки** текущего аргумента на следующий символ и взять этот символ. Так перебираются буквы в `-nx`.

Книга признаёт, что выражения вроде `*++argv[0]` трудно читать. Но в программах на Си они встречаются постоянно, поэтому их полезно понимать.

> [!TIP]
> В реальных программах для разбора ключей используют стандартную для POSIX функцию `getopt` (или `getopt_long` в GNU). Она понимает и `-x -n`, и `-xn`, и `--`, и ключи с аргументами вроде `-o file`.

```quiz
? Чему равен `argc` при запуске `prog -n 5 file.txt`?
= 4
> `argv[0]` = "prog", затем "-n", "5", "file.txt".

? Что такое `argv[argc]`?
- последний аргумент
+ нулевой указатель (NULL)
- выход за границы массива
> Стандарт гарантирует, что после последнего аргумента стоит NULL.

? Что даёт `(*++argv)[0]`, если `argv` указывал на `argv[0]`, а `argv[1]` — `"-x"`?
+ символ `'-'`
- символ `'x'`
- строку `"-x"`
> Сдвиг на следующий аргумент, затем первый символ его строки.

? Почему программа `find` возвращает `found`?
+ чтобы вызывающая программа (например, командный файл) узнала, сколько строк найдено
- так требует стандарт
- без этого ничего не напечатается
> Код возврата `main` — результат программы для операционной системы.
```

## Упражнения

````task
id: kr-ex-5-10
title: Упражнение 5-10. expr
---
Напишите программу `expr`, которая вычисляет выражение в обратной польской записи, заданное **аргументами командной строки**. Каждый операнд и каждая операция — отдельный аргумент:

```text
expr 2 3 4 + *        → 14
```

Поддержите `+`, `-`, `*`, `/` и числа (в том числе отрицательные, например `-3`). Результат печатается как `%.8g`. Ошибки: `error: stack empty`, `error: zero divisor`, `error: unknown <аргумент>`. После ошибки программа завершается с кодом 1.

> В настоящей командной строке `*` придётся экранировать: `expr 2 3 4 + '*'`, иначе оболочка подставит имена файлов. В учебнике аргументы передаются как есть.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXVAL 100

double stack[MAXVAL];
int depth = 0;

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXVAL 100

double stack[MAXVAL];
int depth = 0;

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
}

int pop(double *f)
{
    if (depth == 0) {
        printf("error: stack empty\n");
        return 0;
    }
    *f = stack[--depth];
    return 1;
}

static int is_number(const char *s)
{
    if (*s == '-' || *s == '+')
        s++;
    if (!isdigit((unsigned char)*s) && !(*s == '.' && isdigit((unsigned char)s[1])))
        return 0;
    return 1;
}

int main(int argc, char *argv[])
{
    double a, b;

    while (--argc > 0) {
        char *arg = *++argv;
        if (is_number(arg)) {
            push(atof(arg));
            continue;
        }
        if (arg[1] != '\0' || !(arg[0] == '+' || arg[0] == '-' || arg[0] == '*' || arg[0] == '/')) {
            printf("error: unknown %s\n", arg);
            return 1;
        }
        if (!pop(&b) || !pop(&a))
            return 1;
        switch (arg[0]) {
        case '+': push(a + b); break;
        case '-': push(a - b); break;
        case '*': push(a * b); break;
        case '/':
            if (b == 0.0) {
                printf("error: zero divisor\n");
                return 1;
            }
            push(a / b);
            break;
        }
    }
    if (!pop(&a))
        return 1;
    printf("%.8g\n", a);
    return 0;
}
---tests
args: 2 3 4 + *
stdout:
14
===
args: 10 -3 - 4 /
stdout:
3.25
===
args: 1 2 +
stdout:
3
===
args: 5 +
stdout:
error: stack empty
===
args: 1 0 /
stdout:
error: zero divisor
===
args: 2 x +
stdout:
error: unknown x
---hint
Перебирайте аргументы циклом `while (--argc > 0)` с `*++argv`. Если аргумент — число (начинается с цифры, точки или со знака, за которым идёт цифра), кладите `atof(arg)` в стек. Иначе это операция.
---hint
Аргумент `-` (одиночный минус) — операция, а `-3` — число. Различайте их по второму символу.
````

````task
id: kr-ex-5-11
title: Упражнение 5-11. detab с позициями табуляции
---
Измените `detab` из упражнения 1-20 так, чтобы позиции табуляции можно было задать **аргументами**: `detab 4 10 20` означает остановки в колонках 4, 10 и 20 (колонки считаются с 0). Без аргументов — остановки каждые 8 колонок, как раньше. Табуляция **после** последней заданной остановки заменяется одним пробелом.

Ввод `a<TAB>b<TAB>c` с аргументами `4 10` → `a` + 3 пробела + `b` (колонка 4) + 5 пробелов + `c` (колонка 10).
---starter
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8
#define MAXSTOPS 100

int main(int argc, char *argv[])
{
    int c, col = 0;

    while ((c = getchar()) != EOF) {
        if (c == '\t') {
            do {
                putchar(' ');
                ++col;
            } while (col % TABSTOP != 0);
        } else {
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8
#define MAXSTOPS 100

int stops[MAXSTOPS], nstops = 0;

/* next_stop: column of the next tab stop after col, or -1 if none */
int next_stop(int col)
{
    if (nstops == 0)
        return (col / TABSTOP + 1) * TABSTOP;
    for (int i = 0; i < nstops; i++)
        if (stops[i] > col)
            return stops[i];
    return -1;
}

int main(int argc, char *argv[])
{
    int c, col = 0;

    while (--argc > 0 && nstops < MAXSTOPS)
        stops[nstops++] = atoi(*++argv);

    while ((c = getchar()) != EOF) {
        if (c == '\t') {
            int stop = next_stop(col);
            if (stop < 0)
                stop = col + 1;         /* past the last stop: one blank */
            while (col < stop) {
                putchar(' ');
                ++col;
            }
        } else {
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
        }
    }
    return 0;
}
---tests
args: 4 10
stdin: a\tb\tc
stdout:
a   b     c
===
stdin: ab\tc
stdout:
ab      c
===
args: 2 5
stdin: \tx\ty\tz
stdout:
  x  y z
---hint
Сохраните аргументы в массив `stops` (`atoi(*++argv)`). При табуляции найдите первую остановку **правее** текущей колонки и печатайте пробелы, пока не дойдёте до неё.
````

````task
id: kr-ex-5-12
title: Упражнение 5-12. detab -m +n
---
Расширьте `detab` сокращённой записью `-m +n`: позиции табуляции стоят каждые `n` колонок, **начиная с колонки** `m`: `m`, `m+n`, `m+2n`, … Колонки считаются с 0. Любой из двух аргументов можно опустить и задать их в любом порядке. По умолчанию `m` = 0, `n` = 8. Если `n` меньше 1, берётся 8.

С аргументами `-4 +10` позиции табуляции — 4, 14, 24, …

Разбор аргументов здесь интереснее самой работы: один из ключей начинается с `+`.
---starter
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8

int main(int argc, char *argv[])
{
    int c, col = 0;

    while ((c = getchar()) != EOF) {
        if (c == '\t') {
            do {
                putchar(' ');
                ++col;
            } while (col % TABSTOP != 0);
        } else {
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8

int first = 0, step = TABSTOP;

/* next_stop: the first tab stop after column col */
int next_stop(int col)
{
    if (col < first)
        return first;
    return first + ((col - first) / step + 1) * step;
}

int main(int argc, char *argv[])
{
    int c, col = 0;

    while (--argc > 0) {
        ++argv;
        if ((*argv)[0] == '-')
            first = atoi(*argv + 1);
        else if ((*argv)[0] == '+')
            step = atoi(*argv + 1);
    }
    if (step < 1)
        step = TABSTOP;

    while ((c = getchar()) != EOF) {
        if (c == '\t') {
            for (int stop = next_stop(col); col < stop; ++col)
                putchar(' ');
        } else {
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
        }
    }
    return 0;
}
---tests
args: -4 +10
stdin: a\tb\tc
stdout:
a   b         c
===
stdin: ab\tc\n\tx
stdout:
ab      c
        x
===
args: +4
stdin: a\tb\tcdef\tg
stdout:
a   b   cdef    g
===
args: +5 -3
stdin: abc\td\te
stdout:
abc     d    e
===
args: -2 +0
stdin: a\tb\tc
stdout:
a b       c
---hint
Посмотрите на первый символ аргумента: `(*argv)[0]` или `**argv`. Число — в остатке строки: `atoi(*argv + 1)`.
---hint
Следующая позиция после `col`: если `col < m`, это `m`, иначе `m + ((col - m) / n + 1) * n`.
````

````task
id: kr-ex-5-12b
title: Упражнение 5-12. entab -m +n
---
Теперь то же для `entab`: позиции табуляции — `m`, `m+n`, `m+2n`, … Правила те же, что в упражнении 1-21: наименьшее число символов; если до позиции остался ровно один пробел, печатается пробел; вместо табуляции программа печатает два символа `\` и `t`.

В заготовке — решение 1-21 с постоянным шагом 8.
---starter
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8

/* next_stop: the first tab stop after column col */
int next_stop(int col)
{
    return (col / TABSTOP + 1) * TABSTOP;
}

void put_gap(int from, int to)
{
    int stop;

    while (from < to) {
        stop = next_stop(from);
        if (stop <= to && stop - from > 1) {
            printf("\\t");
            from = stop;
        } else {
            putchar(' ');
            ++from;
        }
    }
}

int main(int argc, char *argv[])
{
    int c, col = 0, out = 0;

    while ((c = getchar()) != EOF) {
        if (c == ' ')
            ++col;
        else if (c == '\t')
            col = next_stop(col);
        else {
            put_gap(out, col);
            putchar(c);
            col = (c == '\n') ? 0 : col + 1;
            out = col;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

#define TABSTOP 8

int first = 0, step = TABSTOP;

/* next_stop: the first tab stop after column col */
int next_stop(int col)
{
    if (col < first)
        return first;
    return first + ((col - first) / step + 1) * step;
}

void put_gap(int from, int to)
{
    int stop;

    while (from < to) {
        stop = next_stop(from);
        if (stop <= to && stop - from > 1) {
            printf("\\t");
            from = stop;
        } else {
            putchar(' ');
            ++from;
        }
    }
}

int main(int argc, char *argv[])
{
    int c, col = 0, out = 0;

    while (--argc > 0) {
        ++argv;
        if ((*argv)[0] == '-')
            first = atoi(*argv + 1);
        else if ((*argv)[0] == '+')
            step = atoi(*argv + 1);
    }
    if (step < 1)
        step = TABSTOP;

    while ((c = getchar()) != EOF) {
        if (c == ' ')
            ++col;
        else if (c == '\t')
            col = next_stop(col);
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
args: -4 +10
stdin: a   b         c
stdout:
a\tb\tc
===
stdin:         x
stdout:
\tx
===
args: +4
stdin: a       b   c  d
stdout:
a\t\tb\tc  d
===
args: +5 -3
stdin: ab   c             d
stdout:
ab   c\t\t\t d
---hint
Меняется только `next_stop` и разбор аргументов — их можно взять из `detab`.
````

````task
id: kr-ex-5-13
title: Упражнение 5-13. tail
---
Напишите программу `tail`, которая печатает **последние** `n` строк ввода. По умолчанию `n` = 10, но его можно задать аргументом: `tail -n` печатает последние `n` строк (например, `tail -3`). Если строк меньше `n`, печатаются все.

Книга требует, чтобы программа вела себя разумно при любых входных данных и аргументах и экономно расходовала память: строки хранятся так, как в программе сортировки из раздела 5.6, а не в двумерном массиве фиксированного размера. Достаточно хранить только последние `n` строк — например, в **кольцевом буфере** указателей.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define DEFLINES 10     /* default number of lines */
#define MAXLINES 100    /* the most we will keep */
#define MAXLEN   1000

int main(int argc, char *argv[])
{
    int n = DEFLINES;

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define DEFLINES 10     /* default number of lines */
#define MAXLINES 100    /* the most we will keep */
#define MAXLEN   1000

int main(int argc, char *argv[])
{
    int n = DEFLINES;
    char *ring[MAXLINES] = {NULL};
    char line[MAXLEN];
    long total = 0;

    if (argc > 1 && argv[1][0] == '-')
        n = atoi(argv[1] + 1);
    if (n < 1)
        n = 1;
    if (n > MAXLINES)
        n = MAXLINES;

    while (fgets(line, sizeof line, stdin) != NULL) {
        int slot = (int)(total % n);
        free(ring[slot]);                       /* forget the oldest line */
        ring[slot] = malloc(strlen(line) + 1);
        if (ring[slot] == NULL)
            return 1;
        strcpy(ring[slot], line);
        total++;
    }

    long first = total > n ? total - n : 0;
    for (long i = first; i < total; i++)
        printf("%s", ring[i % n]);
    for (int i = 0; i < n; i++)
        free(ring[i]);
    return 0;
}
---tests
args: -3
stdin: one\ntwo\nthree\nfour\nfive
stdout:
three
four
five
===
args: -5
stdin: a\nb
stdout:
a
b
===
stdin: 1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12
stdout:
3
4
5
6
7
8
9
10
11
12
===
args: -1
stdin: first\nlast line
stdout:
last line
---hint
Заведите массив из `n` указателей и пишите очередную строку в ячейку `total % n`. Старая строка в этой ячейке больше не нужна: она не попадает в последние `n`.
---hint
Память под строку возьмите через `malloc(strlen(line) + 1)` (раздел 7.8 и урок о динамической памяти) и освобождайте старую через `free`. `free(NULL)` безопасно ничего не делает.
````
