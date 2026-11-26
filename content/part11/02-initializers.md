---
id: modern-initializers
title: Инициализация по именам и составные литералы
summary: Указатели инициализации для массивов и структур, вложенные указатели, таблицы с индексами из enum, обнуление, составной литерал, его время жизни, параметры по именам, значение структуры по умолчанию.
sources: Прата, гл. 10 («Designated Initializers», «Compound Literals») и 14 («Compound Literals and Structures»); King, гл. 8.1 и 9.3; Gustedt «Modern C», гл. 5.5; Сикорд, гл. 2
---

## Поля по именам

Значения в фигурных скобках можно подписать — это **указатель инициализации** (*designator*):

```c
#include <stdio.h>

typedef struct {
    int width, height;
    const char *title;
    int resizable;
} window_t;

int main(void)
{
    window_t a = { 640, 480, "Main", 0 };                       /* by position */
    window_t b = { .title = "Log", .width = 300, .height = 200 };  /* by name */

    printf("%s %dx%d\n", a.title, a.width, a.height);
    printf("%s %dx%d %d\n", b.title, b.width, b.height, b.resizable);
    return 0;
}
```

Преимущества:

- порядок не важен, и если поля в структуре переставят, код не сломается;
- видно, что означает каждое число;
- пропущенные поля становятся **нулями** (`resizable` выше).

## Элементы по номерам

В массиве указывают индекс. Дальше нумерация продолжается с него:

```c
#include <stdio.h>

int main(void)
{
    int days[13] = { [1] = 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 };
    int sparse[] = { [2] = 7, [9] = 1 };

    printf("%d %d %d\n", days[0], days[2], days[12]);
    printf("%d %d\n", (int)(sizeof sparse / sizeof sparse[0]), sparse[5]);
    return 0;
}
```

Лучшее применение — таблица, где номер — константа из `enum`. Порядок строк больше не может разойтись с перечислением:

```c
#include <stdio.h>

enum { RED, GREEN, BLUE, COLOR_COUNT };

static const char *const names[COLOR_COUNT] = {
    [GREEN] = "green",
    [BLUE]  = "blue",
    [RED]   = "red"
};

int main(void)
{
    for (int c = 0; c < COLOR_COUNT; c++) {
        printf("%d %s\n", c, names[c]);
    }
    return 0;
}
```

Указатели можно соединять: `{ .items[2].name = "x" }`. Пустая запись `{ 0 }` обнуляет всё.

## Составной литерал

Запись `(тип){ … }` создаёт **безымянный объект** этого типа:

```c
#include <stdio.h>

typedef struct {
    int x, y;
} point_t;

static int distance(point_t a, point_t b)
{
    int dx = a.x - b.x, dy = a.y - b.y;

    return dx * dx + dy * dy;
}

static int sum(const int *a, int n)
{
    int s = 0;

    for (int i = 0; i < n; i++) {
        s += a[i];
    }
    return s;
}

int main(void)
{
    point_t p = { 1, 1 };

    printf("%d\n", distance((point_t){ 0, 0 }, (point_t){ .x = 3, .y = 4 }));
    printf("%d\n", sum((int[]){ 5, 6, 7 }, 3));
    p = (point_t){ .y = 9 };                    /* assignment after the definition */
    printf("%d %d\n", p.x, p.y);
    return 0;
}
```

Последняя строка особенно полезна: после определения присвоить структуре список в скобках нельзя, а составной литерал — можно. Заодно все остальные поля обнуляются.

> [!WARNING]
> Это не приведение типа, а настоящий объект. Внутри функции он живёт до конца **блока**. Вернуть его адрес из функции нельзя — останется висячий указатель. Литерал вне функций живёт всю программу.

```c error="runtime"
#include <stdio.h>

static int *make(void)
{
    return (int[]){ 1, 2, 3 };          /* the array dies here */
}

int main(void)
{
    int *p = make();

    printf("%d\n", p[0]);
    return 0;
}
```

## Параметры по именам

У функции много параметров — легко перепутать порядок. Вместо них передают структуру, а составной литерал превращает это в «параметры по именам»:

```c
#include <stdio.h>

typedef struct {
    int baud;
    int bits;
    char parity;                /* 0 means none */
} uart_config_t;

static void uart_open(const uart_config_t *c)
{
    int bits = (c->bits != 0) ? c->bits : 8;        /* 0 = the default */

    printf("%d %d %c\n", c->baud, bits, c->parity ? c->parity : 'N');
}

int main(void)
{
    uart_open(&(uart_config_t){ .baud = 9600 });
    uart_open(&(uart_config_t){ .baud = 115200, .parity = 'E', .bits = 7 });
    return 0;
}
```

Не указанное поле равно нулю, и функция заменяет ноль значением по умолчанию. Поэтому поля проектируют так, чтобы ноль означал «как обычно».

> [!EMBEDDED]
> Так настраивают периферию в библиотеках производителей: структура с параметрами и вызов `HAL_UART_Init(&config)`. Таблицы прерываний и команд удобно задавать по номерам: `[USART1_IRQn] = usart1_handler`.

```quiz
? Чему равны поля, не указанные в `{ .x = 5 }`?
+ нулю
- мусору
- значениям предыдущей переменной

? Сколько элементов в `int a[] = { [4] = 1 };`?
= 5

? Что такое `(point_t){ 1, 2 }`?
+ безымянный объект типа `point_t`
- приведение типа
- объявление переменной

? Сколько живёт составной литерал внутри функции?
+ до конца блока
- всю программу
- до точки с запятой

? Как присвоить структуре `p` новые значения всех полей?
+ `p = (point_t){ 1, 2 };`
- `p = { 1, 2 };`
- `p{1, 2};`
```

## Практика

````task
id: command-table
title: Таблица кодов
---
Даны коды ответа: `OK` 200, `CREATED` 201, `BAD_REQUEST` 400, `NOT_FOUND` 404, `SERVER_ERROR` 500. Постройте массив строк на 600 элементов с инициализацией **по номерам**: текст для каждого кода (`OK`, `Created`, `Bad Request`, `Not Found`, `Server Error`). Программа читает коды и печатает `404 Not Found`; для кода без текста или вне массива — `404 unknown`.
---starter
#include <stdio.h>

enum { OK = 200, CREATED = 201, BAD_REQUEST = 400, NOT_FOUND = 404, SERVER_ERROR = 500 };

int main(void)
{
    int code;

    while (scanf("%d", &code) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX_CODE 600

enum { OK = 200, CREATED = 201, BAD_REQUEST = 400, NOT_FOUND = 404, SERVER_ERROR = 500 };

static const char *const texts[MAX_CODE] = {
    [OK]           = "OK",
    [CREATED]      = "Created",
    [BAD_REQUEST]  = "Bad Request",
    [NOT_FOUND]    = "Not Found",
    [SERVER_ERROR] = "Server Error"
};

int main(void)
{
    int code;

    while (scanf("%d", &code) == 1) {
        const char *text = (code >= 0 && code < MAX_CODE) ? texts[code] : NULL;

        printf("%d %s\n", code, (text != NULL) ? text : "unknown");
    }
    return 0;
}
---rules
require /\[\s*NOT_FOUND\s*\]\s*=/ Элементы заданы по номерам: `[NOT_FOUND] = …`.
forbid /\bswitch\b/ `switch` не используется.
---tests
stdin: 200 404 500 418
stdout:
200 OK
404 Not Found
500 Server Error
418 unknown
===
stdin: 0 -1 600 201 400
stdout:
0 unknown
-1 unknown
600 unknown
201 Created
400 Bad Request
---hint
Не указанные указатели равны `NULL`. Сначала проверьте, что код внутри массива.
````

````task
id: draw-options
title: Настройки по именам
---
Напишите функцию `void draw_line(const line_options_t *o)`: печатает `length` символов `fill` (по умолчанию длина 10, символ `-`), в начале и в конце — символ `edge`, если он задан (входит в длину), а перед линией — `indent` пробелов. Нулевое поле означает значение по умолчанию. `main` не меняйте.
---starter
#include <stdio.h>

typedef struct {
    int length;
    int indent;
    char fill;
    char edge;
} line_options_t;

void draw_line(const line_options_t *o)
{
}

int main(void)
{
    int n;

    draw_line(&(line_options_t){ 0 });
    draw_line(&(line_options_t){ .fill = '=', .length = 5 });
    draw_line(&(line_options_t){ .edge = '+', .indent = 3 });
    while (scanf("%d", &n) == 1) {
        draw_line(&(line_options_t){ .length = n, .edge = '|', .fill = '.' });
    }
    return 0;
}
---solution
#include <stdio.h>

typedef struct {
    int length;
    int indent;
    char fill;
    char edge;
} line_options_t;

void draw_line(const line_options_t *o)
{
    int length = (o->length != 0) ? o->length : 10;
    char fill = (o->fill != '\0') ? o->fill : '-';

    for (int i = 0; i < o->indent; i++) {
        putchar(' ');
    }
    for (int i = 0; i < length; i++) {
        int is_edge = (i == 0 || i == length - 1);

        putchar((is_edge && o->edge != '\0') ? o->edge : fill);
    }
    putchar('\n');
}

int main(void)
{
    int n;

    draw_line(&(line_options_t){ 0 });
    draw_line(&(line_options_t){ .fill = '=', .length = 5 });
    draw_line(&(line_options_t){ .edge = '+', .indent = 3 });
    while (scanf("%d", &n) == 1) {
        draw_line(&(line_options_t){ .length = n, .edge = '|', .fill = '.' });
    }
    return 0;
}
---tests
stdin: 4 1
stdout:
----------
=====
   +--------+
|..|
|
===
stdin: 0 2
stdout:
----------
=====
   +--------+
|........|
||
---hint
Сначала вычислите настоящую длину и символ: ноль заменяется значением по умолчанию.
````
