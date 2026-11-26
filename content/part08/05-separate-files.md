---
id: separate-files
title: Программа из нескольких файлов
summary: Зачем делить программу, раздельная компиляция, объявление и определение, свой заголовочный файл, что писать в .h и в .c, защита от повторного включения, ошибки компоновки.
sources: Прата, гл. 9 («Compiling Programs with Two or More Source Code Files») и 16 («File Inclusion»); Кочан, гл. 15 («Dividing Your Program into Multiple Files», «Using Header Files Effectively»); King, гл. 15; Barr Group, правила 4.2 и 4.3
---

## Зачем делить

Программа в тысячу строк в одном файле неудобна: трудно найти нужное, любые два человека правят одно и то же место, а компилятор каждый раз обрабатывает всё. Поэтому программу делят на файлы по **смыслу**: ввод, вычисления, печать.

Компилятор обрабатывает каждый `.c` **отдельно** и ничего не знает о других. Получаются объектные файлы, и только потом **компоновщик** соединяет их в одну программу:

```
main.c  ----> main.o  --\
                         +--> program.exe
stack.c ----> stack.o --/
```

## Первый пример

В этом уроке в редакторе сразу несколько файлов. Они идут друг за другом, у каждого заголовок с именем и своя нумерация строк; кнопки сверху переносят к нужному файлу.

```c
//// main.c
#include <stdio.h>

int add(int a, int b);          /* declared here, defined in math.c */

int main(void)
{
    printf("%d\n", add(2, 3));
    return 0;
}
//// math.c
int add(int a, int b)
{
    return a + b;
}
```

`main.c` нужен **прототип**: по нему компилятор проверит вызов. Само тело найдёт компоновщик. Из командной строки такая программа собирается так: `gcc main.c math.c -o program`.

## Объявление и определение

| | Объявление | Определение |
|---|---|---|
| смысл | «такое где-то есть» | «вот оно» |
| функция | `int add(int a, int b);` | с телом `{ … }` |
| сколько раз | сколько угодно | **ровно один раз** во всей программе |

Если определения нет, ошибку выдаёт не компилятор, а компоновщик:

```c error="compile"
//// main.c
#include <stdio.h>

int add(int a, int b);

int main(void)
{
    printf("%d\n", add(2, 3));
    return 0;
}
//// math.c
int sum(int a, int b)           /* the name is different */
{
    return a + b;
}
```

`undefined reference` («неопределённая ссылка») означает: имя объявлено и используется, но тела нет ни в одном файле. Чаще всего это опечатка или забытый файл в команде сборки.

## Заголовочный файл

Писать прототипы вручную в каждом файле опасно: определение изменится, а копии — нет, и компилятор этого не заметит. Поэтому прототипы собирают в **заголовочный файл**:

```c
//// main.c
#include <stdio.h>
#include "geometry.h"

int main(void)
{
    point_t a = { 0, 0 }, b = { 3, 4 };

    printf("%d\n", distance_squared(a, b));
    printf("%d\n", is_inside(b, MAX_COORD));
    return 0;
}
//// geometry.h
#ifndef GEOMETRY_H
#define GEOMETRY_H

#define MAX_COORD 100

typedef struct {
    int x;
    int y;
} point_t;

int distance_squared(point_t a, point_t b);
int is_inside(point_t p, int limit);

#endif
//// geometry.c
#include "geometry.h"

int distance_squared(point_t a, point_t b)
{
    int dx = a.x - b.x, dy = a.y - b.y;

    return dx * dx + dy * dy;
}

int is_inside(point_t p, int limit)
{
    return p.x >= 0 && p.x < limit && p.y >= 0 && p.y < limit;
}
```

Заголовок включают **и там, где функцию вызывают, и там, где она определена**. Второе важно: компилятор сверит прототип с определением и сообщит о расхождении.

## Что куда

| В `.h` | В `.c` |
|---|---|
| прототипы функций | тела функций |
| `typedef`, `struct`, `enum` | переменные |
| `#define`-константы | вспомогательные функции `static` |
| `#include` того, что нужно самому заголовку | `#include` остального |

Чего в заголовке быть **не должно** — определений обычных функций и переменных. Заголовок включат два файла, и получится два определения:

```c error="compile"
//// main.c
#include <stdio.h>
#include "counter.h"

int main(void)
{
    printf("%d\n", counter);
    return 0;
}
//// counter.h
int counter = 5;                /* a definition in a header */
//// other.c
#include "counter.h"

int next(void)
{
    return ++counter;
}
```

## Защита от повторного включения

Заголовок может попасть в файл дважды: напрямую и через другой заголовок. Второе определение структуры — ошибка:

```c error="compile"
//// main.c
#include "point.h"
#include "line.h"               /* includes point.h too */

int main(void)
{
    line_t l = { { 1, 2 }, { 3, 4 } };

    return l.from.x - 1;
}
//// point.h
typedef struct {
    int x;
    int y;
} point_t;
//// line.h
#include "point.h"

typedef struct {
    point_t from;
    point_t to;
} line_t;
```

Защита — три строки вокруг всего содержимого, вы видели их в `geometry.h`:

```c norun
#ifndef POINT_H         /* the first time: not defined, so go on */
#define POINT_H         /* the second time everything is skipped */
...
#endif
```

Имя макроса получают из имени файла. Большинство компиляторов понимают и короткую запись `#pragma once`, но в стандарт она не входит.

> [!TIP]
> Хороший заголовок **самодостаточен**: его можно включить первым, и всё скомпилируется. Поэтому в `stack.c` строку `#include "stack.h"` ставят самой первой.

> [!EMBEDDED]
> Barr Group (4.2) требует: у каждого `.c` ровно один заголовок с тем же именем, в нём — только то, что нужно другим модулям, и защита от повторного включения. Подробнее о модулях — через два урока.

```quiz
? Что делает компоновщик?
+ соединяет объектные файлы и находит определения
- проверяет типы
- выполняет директивы `#`

? Что означает `undefined reference to 'f'`?
+ функция `f` объявлена, но не определена ни в одном файле
- у `f` неправильный тип
- забыт `#include <stdio.h>`

? Что нельзя писать в заголовке?
+ `int counter = 0;`
- `typedef int cents_t;`
- `int add(int a, int b);`

? Сколько определений функции может быть в программе?
= 1

? Зачем в `geometry.c` включать `geometry.h`?
+ чтобы компилятор сверил прототипы с определениями
- иначе файл не соберётся никогда
- чтобы функция работала быстрее
```

## Практика

````task
id: write-header
title: Напишите заголовок
---
Функции в `text.c` готовы, но `main.c` о них не знает. Напишите `text.h`: прототипы обеих функций и защиту от повторного включения. Подключите заголовок в **оба** файла `.c`. Тела функций и `main` не меняйте.
---starter
//// main.c
#include <stdio.h>

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        printf("%d %d\n", count_words(line), count_char(line, 'a'));
    }
    return 0;
}
//// text.h

//// text.c
#include <ctype.h>

int count_words(const char *s)
{
    int n = 0, inside = 0;

    for (; *s != '\0'; s++) {
        if (isspace((unsigned char)*s)) {
            inside = 0;
        } else if (!inside) {
            inside = 1;
            n++;
        }
    }
    return n;
}

int count_char(const char *s, char c)
{
    int n = 0;

    for (; *s != '\0'; s++) {
        if (*s == c) {
            n++;
        }
    }
    return n;
}
---solution
//// main.c
#include <stdio.h>
#include "text.h"

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        printf("%d %d\n", count_words(line), count_char(line, 'a'));
    }
    return 0;
}
//// text.h
#ifndef TEXT_H
#define TEXT_H

int count_words(const char *s);
int count_char(const char *s, char c);

#endif
//// text.c
#include "text.h"
#include <ctype.h>

int count_words(const char *s)
{
    int n = 0, inside = 0;

    for (; *s != '\0'; s++) {
        if (isspace((unsigned char)*s)) {
            inside = 0;
        } else if (!inside) {
            inside = 1;
            n++;
        }
    }
    return n;
}

int count_char(const char *s, char c)
{
    int n = 0;

    for (; *s != '\0'; s++) {
        if (*s == c) {
            n++;
        }
    }
    return n;
}
---rules
require /#include\s*""[\s\S]*#include\s*""/ Заголовок подключён в обоих файлах.
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ Есть защита от повторного включения.
require /int\s+count_words\s*\(\s*const\s+char\s*\*\s*\w*\s*\)\s*;/ В заголовке есть прототип `count_words`.
---tests
stdin: a banana and an apple\nsky
stdout:
5 7
1 0
===
stdin:    \none
stdout:
0 0
1 0
---hint
Прототип — заголовок функции с точкой с запятой вместо тела.
````

````task
id: split-program
title: Разделите программу
---
Вся программа лежит в `main.c`. Перенесите функции о времени в `clock.c`, тип и прототипы — в `clock.h`. В `main.c` должна остаться только функция `main`.
---starter
//// main.c
#include <stdio.h>

typedef struct {
    int hour;
    int min;
} clock_t_;

int to_minutes(clock_t_ c)
{
    return c.hour * 60 + c.min;
}

clock_t_ from_minutes(int m)
{
    clock_t_ c = { m / 60 % 24, m % 60 };

    return c;
}

clock_t_ add(clock_t_ c, int minutes)
{
    return from_minutes(to_minutes(c) + minutes);
}

int main(void)
{
    clock_t_ c;
    int m;

    while (scanf("%d:%d %d", &c.hour, &c.min, &m) == 3) {
        clock_t_ r = add(c, m);
        printf("%02d:%02d\n", r.hour, r.min);
    }
    return 0;
}
//// clock.h

//// clock.c

---solution
//// main.c
#include <stdio.h>
#include "clock.h"

int main(void)
{
    clock_t_ c;
    int m;

    while (scanf("%d:%d %d", &c.hour, &c.min, &m) == 3) {
        clock_t_ r = add(c, m);
        printf("%02d:%02d\n", r.hour, r.min);
    }
    return 0;
}
//// clock.h
#ifndef CLOCK_H
#define CLOCK_H

typedef struct {
    int hour;
    int min;
} clock_t_;

int to_minutes(clock_t_ c);
clock_t_ from_minutes(int m);
clock_t_ add(clock_t_ c, int minutes);

#endif
//// clock.c
#include "clock.h"

int to_minutes(clock_t_ c)
{
    return c.hour * 60 + c.min;
}

clock_t_ from_minutes(int m)
{
    clock_t_ c = { m / 60 % 24, m % 60 };

    return c;
}

clock_t_ add(clock_t_ c, int minutes)
{
    return from_minutes(to_minutes(c) + minutes);
}
---rules
require /int\s+main\s*\(\s*void\s*\)[\s\S]*clock_t_\s+add\s*\([^;{]*\)\s*\{/ Тело `add` стоит после `main`, то есть в `clock.c`.
forbid /clock_t_\s+add\s*\([^;{]*\)\s*\{[\s\S]*int\s+main/ В `main.c` тела `add` больше нет.
require /clock_t_\s+add\s*\([^;{]*\)\s*;/ В заголовке есть прототип `add`.
---tests
stdin: 23:50 20\n10:00 125
stdout:
00:10
12:05
===
stdin: 0:0 0\n12:30 1440
stdout:
00:00
12:30
---hint
В `clock.h` — `typedef` и три прототипа под защитой, в `clock.c` — `#include "clock.h"` и тела.
````
