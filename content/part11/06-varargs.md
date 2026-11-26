---
id: varargs
title: Функции с переменным числом аргументов
summary: Многоточие в параметрах, va_list, va_start, va_arg, va_end, как функция узнаёт число и типы аргументов, расширение типов, va_copy, обёртки вокруг printf, vsnprintf и безопасное форматирование, опасности и замены.
sources: Прата, гл. 16 («Variable Arguments: stdarg.h»); King, гл. 26.1; K&R, разд. 7.3; Gustedt «Modern C», гл. 17.4
---

## Как это устроено

`printf` принимает сколько угодно аргументов. Такую функцию можно написать и самому: последним параметром ставят многоточие, а к аргументам обращаются через `<stdarg.h>`.

```c debug
#include <stdio.h>
#include <stdarg.h>

static int sum(int count, ...)
{
    va_list ap;
    int total = 0;

    va_start(ap, count);                /* start after the last named parameter */
    for (int i = 0; i < count; i++) {
        total += va_arg(ap, int);       /* the next argument, as an int */
    }
    va_end(ap);
    return total;
}

int main(void)
{
    printf("%d %d\n", sum(3, 10, 20, 30), sum(0));
    return 0;
}
```

| Макрос | Что делает |
|---|---|
| `va_list ap` | «закладка»: какой аргумент следующий |
| `va_start(ap, last)` | начать после параметра `last` |
| `va_arg(ap, type)` | взять следующий аргумент как `type` |
| `va_copy(to, from)` | скопировать закладку |
| `va_end(ap)` | закончить; вызывать обязательно |

Хотя бы один обычный параметр перед многоточием нужен (до C23).

## Сколько и каких

Функция **не знает**, сколько аргументов ей передали и каких типов. Узнаёт она это одним из способов:

- число в первом параметре — как `sum` выше;
- **строка формата** — как `printf`;
- особое значение в конце.

```c
#include <stdio.h>
#include <stdarg.h>
#include <stddef.h>

static size_t total_length(const char *first, ...)
{
    va_list ap;
    size_t n = 0;

    va_start(ap, first);
    for (const char *s = first; s != NULL; s = va_arg(ap, const char *)) {
        while (*s != '\0') {
            n++;
            s++;
        }
    }
    va_end(ap);
    return n;
}

int main(void)
{
    printf("%d\n", (int)total_length("ab", "cde", "f", (const char *)NULL));
    return 0;
}
```

Приведение `(const char *)NULL` не лишнее: `NULL` может оказаться обычным нулём `int`, а функция прочтёт указатель.

## Типы аргументов

На месте многоточия действуют старые правила: `char` и `short` превращаются в `int`, `float` — в `double`. Поэтому `va_arg(ap, char)` и `va_arg(ap, float)` писать **нельзя**:

```c
#include <stdio.h>
#include <stdarg.h>

static void show(const char *types, ...)
{
    va_list ap;

    va_start(ap, types);
    for (; *types != '\0'; types++) {
        switch (*types) {
        case 'i':
            printf("int %d\n", va_arg(ap, int));
            break;
        case 'c':
            printf("char %c\n", va_arg(ap, int));           /* not char */
            break;
        case 'f':
            printf("real %.2f\n", va_arg(ap, double));      /* not float */
            break;
        case 's':
            printf("text %s\n", va_arg(ap, const char *));
            break;
        }
    }
    va_end(ap);
}

int main(void)
{
    show("ifsc", 42, 2.5f, "hello", 'x');
    return 0;
}
```

Ошибка в типе или числе аргументов — неопределённое поведение, и компилятор её не видит. Для функций «как `printf`» gcc умеет проверять формат, если добавить `__attribute__((format(printf, 1, 2)))`.

## Обёртка вокруг printf

Передать свои аргументы дальше в `printf` нельзя, для этого есть `vprintf`, `vfprintf`, `vsnprintf`: они принимают `va_list`.

```c
#include <stdio.h>
#include <stdarg.h>

static int messages = 0;

static void log_print(const char *tag, const char *format, ...)
{
    va_list ap;

    messages++;
    printf("%02d [%s] ", messages, tag);
    va_start(ap, format);
    vprintf(format, ap);
    va_end(ap);
    printf("\n");
}

int main(void)
{
    log_print("init", "%d sensors", 3);
    log_print("uart", "%s at %d baud", "open", 9600);
    return 0;
}
```

После вызова `vprintf` закладку `ap` второй раз использовать нельзя. Нужно пройти аргументы дважды — сделайте копию через `va_copy` **до** первого прохода.

## Строка нужной длины

`vsnprintf` с нулевым размером возвращает длину, которая **понадобилась бы**. Так строят строку, не угадывая размер:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>

static char *format_text(const char *format, ...)
{
    va_list ap, copy;
    char *text = NULL;
    int n;

    va_start(ap, format);
    va_copy(copy, ap);
    n = vsnprintf(NULL, 0, format, copy);       /* only count */
    va_end(copy);
    if (n >= 0) {
        text = malloc((size_t)n + 1);
        if (text != NULL) {
            vsnprintf(text, (size_t)n + 1, format, ap);
        }
    }
    va_end(ap);
    return text;                                /* free() it */
}

int main(void)
{
    char *s = format_text("%s-%04d-%.1f", "unit", 7, 2.25);

    if (s != NULL) {
        printf("'%s'\n", s);
        free(s);
    }
    return 0;
}
```

## Когда не нужно

Если типы одинаковые, лучше массив и составной литерал: проверка типов сохраняется.

```c
#include <stdio.h>

static int max_of(const int *a, size_t n)
{
    int best = a[0];

    for (size_t i = 1; i < n; i++) {
        if (a[i] > best) {
            best = a[i];
        }
    }
    return best;
}

#define MAX_OF(...) max_of((int[]){ __VA_ARGS__ }, sizeof((int[]){ __VA_ARGS__ }) / sizeof(int))

int main(void)
{
    printf("%d %d\n", MAX_OF(3, 9, 4), MAX_OF(7));
    return 0;
}
```

> [!EMBEDDED]
> MISRA C:2012 (правило 17.1) запрещает `<stdarg.h>`: ни типы, ни число аргументов не проверяются. В прошивках вместо `printf` часто пишут отдельные функции `print_str`, `print_int` — они и меньше, и безопаснее.

```quiz
? Как функция узнаёт, сколько аргументов передано?
+ никак: об этом должны сказать сами аргументы
- через `va_count`
- через `sizeof`

? Каким типом брать аргумент `char`?
= int

? Что нужно вызвать в конце?
= va_end

? Чем `vprintf` отличается от `printf`?
+ принимает `va_list` вместо многоточия
- печатает в строку
- проверяет типы

? Зачем `va_copy`?
+ чтобы пройти аргументы второй раз
- чтобы скопировать аргументы в массив
- чтобы освободить память
```

## Практика

````task
id: mini-printf
title: Своя маленькая printf
---
Напишите `void mini_printf(const char *format, ...)`: понимает `%d` (целое), `%s` (строка), `%c` (символ), `%b` (беззнаковое в двоичном виде без ведущих нулей), `%%`. Любой другой символ после `%` печатается вместе с `%`. Внутри разрешён только `putchar`.
---starter
#include <stdio.h>
#include <stdarg.h>

void mini_printf(const char *format, ...)
{
}

int main(void)
{
    char name[30];
    int x;

    mini_printf("100%% %c\n", '!');
    while (scanf("%29s %d", name, &x) == 2) {
        mini_printf("%s = %d (%b) %q\n", name, x, (unsigned)x);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdarg.h>

static void put_unsigned(unsigned x, unsigned base)
{
    if (x >= base) {
        put_unsigned(x / base, base);
    }
    putchar((int)('0' + x % base));
}

static void put_int(int x)
{
    unsigned u = (unsigned)x;

    if (x < 0) {
        putchar('-');
        u = 0u - u;
    }
    put_unsigned(u, 10);
}

static void put_text(const char *s)
{
    for (; *s != '\0'; s++) {
        putchar(*s);
    }
}

void mini_printf(const char *format, ...)
{
    va_list ap;

    va_start(ap, format);
    for (; *format != '\0'; format++) {
        if (*format != '%' || format[1] == '\0') {
            putchar(*format);
            continue;
        }
        format++;
        switch (*format) {
        case 'd':
            put_int(va_arg(ap, int));
            break;
        case 's':
            put_text(va_arg(ap, const char *));
            break;
        case 'c':
            putchar(va_arg(ap, int));
            break;
        case 'b':
            put_unsigned(va_arg(ap, unsigned), 2);
            break;
        case '%':
            putchar('%');
            break;
        default:
            putchar('%');
            putchar(*format);
            break;
        }
    }
    va_end(ap);
}

int main(void)
{
    char name[30];
    int x;

    mini_printf("100%% %c\n", '!');
    while (scanf("%29s %d", name, &x) == 2) {
        mini_printf("%s = %d (%b) %q\n", name, x, (unsigned)x);
    }
    return 0;
}
---rules
require /\bva_arg\s*\(/ Аргументы берутся через `va_arg`.
require /\bva_end\s*\(/ Вызывается `va_end`.
forbid /[^_\w]printf\s*\(|\bputs\s*\(|\bsprintf\s*\(|\bvprintf\s*\(/ Внутри используется только `putchar`.
---tests
stdin: a 5 width 1024
stdout:
100% !
a = 5 (101) %q
width = 1024 (10000000000) %q
===
stdin: zero 0 neg -1 min -2147483648
stdout:
100% !
zero = 0 (0) %q
neg = -1 (11111111111111111111111111111111) %q
min = -2147483648 (10000000000000000000000000000000) %q
---hint
Отрицательное число превратите в беззнаковое: `0u - (unsigned)x` работает и для `INT_MIN`. Цифры удобно печатать рекурсивно.
````

````task
id: join-strings
title: Соединить строки
---
Напишите `char *join(const char *separator, int count, ...)`: соединяет `count` строк через разделитель и возвращает новую строку в динамической памяти (`NULL` при нехватке). Пройдите аргументы дважды: сначала посчитайте длину, потом скопируйте. `main` не меняйте.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <string.h>

char *join(const char *separator, int count, ...)
{
    return NULL;
}

static void show(char *s)
{
    if (s == NULL) {
        printf("NULL\n");
        return;
    }
    printf("%d [%s]\n", (int)strlen(s), s);
    free(s);
}

int main(void)
{
    char a[30], b[30], c[30];

    while (scanf("%29s %29s %29s", a, b, c) == 3) {
        show(join(", ", 3, a, b, c));
        show(join("", 2, c, a));
        show(join("-", 1, b));
        show(join("-", 0));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <string.h>

char *join(const char *separator, int count, ...)
{
    va_list ap, copy;
    size_t length = 0;
    char *result;

    va_start(ap, count);
    va_copy(copy, ap);
    for (int i = 0; i < count; i++) {
        length += strlen(va_arg(copy, const char *));
        if (i > 0) {
            length += strlen(separator);
        }
    }
    va_end(copy);
    result = malloc(length + 1);
    if (result != NULL) {
        result[0] = '\0';
        for (int i = 0; i < count; i++) {
            if (i > 0) {
                strcat(result, separator);
            }
            strcat(result, va_arg(ap, const char *));
        }
    }
    va_end(ap);
    return result;
}

static void show(char *s)
{
    if (s == NULL) {
        printf("NULL\n");
        return;
    }
    printf("%d [%s]\n", (int)strlen(s), s);
    free(s);
}

int main(void)
{
    char a[30], b[30], c[30];

    while (scanf("%29s %29s %29s", a, b, c) == 3) {
        show(join(", ", 3, a, b, c));
        show(join("", 2, c, a));
        show(join("-", 1, b));
        show(join("-", 0));
    }
    return 0;
}
---rules
require /\bva_end\s*\([\s\S]*\bva_end\s*\(/ `va_end` вызывается для каждой закладки.
require /\bmalloc\s*\(/ Память выделяется по посчитанной длине.
---tests
stdin: red green blue
stdout:
16 [red, green, blue]
7 [bluered]
5 [green]
0 []
===
stdin: a b c
stdout:
7 [a, b, c]
2 [ca]
1 [b]
0 []
---hint
`va_copy` делают до первого прохода. Не забудьте место для разделителей и нулевого символа.
````
