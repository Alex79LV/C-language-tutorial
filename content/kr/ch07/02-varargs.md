---
id: kr-7-2
title: Переменные списки аргументов
summary: Как написать свою функцию с «...»: stdarg.h, va_list, va_start, va_arg, va_end. Своя версия printf — minprintf, функции-обёртки с vprintf и что происходит в памяти. Раздел 7.3, упражнение 7-3.
sources: K&R 2nd ed., гл. 7.3 и прил. B7; Керниган, Ритчи (2001), гл. 7.3; стандарт C11 (n1570), 7.16 «Variable arguments <stdarg.h>»
---

## 7.3. Переменные списки аргументов

Как устроена сама `printf`, которая принимает любое число аргументов любых типов? Книга показывает это на минимальной версии `minprintf`. Её объявление:

```c norun
void minprintf(char *fmt, ...);
```

Многоточие `...` означает, что дальше может идти сколько угодно аргументов неизвестных типов. Оно может стоять только **в конце** списка параметров, и перед ним должен быть хотя бы один именованный параметр.

Сложность в том, что у неименованных аргументов нет имён: как к ним обратиться? Для этого служат макросы из `<stdarg.h>`:

| Макрос | Назначение |
|---|---|
| `va_list ap;` | переменная, которая по очереди указывает на каждый неименованный аргумент |
| `va_start(ap, last)` | настроить `ap` на первый неименованный аргумент; `last` — последний именованный параметр |
| `va_arg(ap, type)` | вернуть очередной аргумент как значение типа `type` и сдвинуть `ap` |
| `va_end(ap)` | завершить работу; обязателен перед выходом из функции |

```c debug
#include <stdio.h>
#include <stdarg.h>

/* minprintf: minimal printf with variable argument list */
void minprintf(const char *fmt, ...)
{
    va_list ap;             /* points to each unnamed arg in turn */
    const char *p, *sval;
    int ival;
    double dval;

    va_start(ap, fmt);      /* make ap point to the 1st unnamed arg */
    for (p = fmt; *p; p++) {
        if (*p != '%') {
            putchar(*p);
            continue;
        }
        switch (*++p) {
        case 'd':
            ival = va_arg(ap, int);
            printf("%d", ival);
            break;
        case 'f':
            dval = va_arg(ap, double);
            printf("%f", dval);
            break;
        case 's':
            for (sval = va_arg(ap, char *); *sval; sval++)
                putchar(*sval);
            break;
        default:
            putchar(*p);
            break;
        }
    }
    va_end(ap);             /* clean up when done */
}

int main(void)
{
    minprintf("%s is %d years old, %f%% done\n", "Unix", 55, 99.5);
    return 0;
}
```

Запустите в **Debug** и войдите в `minprintf`. В кадре функции видно `ap`. Это указатель, который при каждом `va_arg` сдвигается на следующий аргумент: на 4 байта для `int` и `char *`, на 8 байт для `double`.

Главное, что нужно понять:

- **Функция сама не знает, сколько аргументов ей передали и каких они типов.** Это ей сообщает первый аргумент: `printf` узнаёт число и типы из строки формата. Если формат и аргументы не совпадают, `va_arg` прочитает чужие байты. Отсюда мусор от `printf("%d", 3.5)` из урока 2.5.
- **Аргументы проходят продвижение по умолчанию.** `char` и `short` превращаются в `int`, `float` — в `double`. Поэтому писать `va_arg(ap, char)` или `va_arg(ap, float)` нельзя: запрашивайте `int` и `double`.
- Можно пройти аргументы несколько раз: снова вызвать `va_start`, либо сохранить позицию через `va_copy` (C99).

> [!NOTE]
> Как это выглядит в памяти? В 32-битном соглашении о вызовах *cdecl* (его использует gcc под Windows и учебная машина) все аргументы лежат в стеке подряд. `va_list` там — просто `char *`, а `va_arg` сдвигает его на размер типа, округлённый до 4 байт. На 64-битных платформах первые аргументы передаются в регистрах, и `va_list` устроен сложнее. Поэтому всегда пользуйтесь макросами, а не адресной арифметикой.

### Функции-обёртки: vprintf

Часто нужна функция, которая принимает формат как `printf` и **передаёт его дальше**. Например, функция сообщения об ошибке. Вызвать `printf(fmt, ...)` с «теми же» аргументами нельзя. Для этого в библиотеке есть варианты с `va_list`: `vprintf`, `vfprintf`, `vsprintf`, `vsnprintf`.

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>

/* error: print an error message and exit */
void error(const char *fmt, ...)
{
    va_list args;

    va_start(args, fmt);
    fprintf(stderr, "error: ");
    vfprintf(stderr, fmt, args);
    fprintf(stderr, "\n");
    va_end(args);
    exit(1);
}

/* sum: add up n ints */
int sum(int n, ...)
{
    va_list ap;
    int total = 0;

    va_start(ap, n);
    while (n-- > 0)
        total += va_arg(ap, int);
    va_end(ap);
    return total;
}

int main(void)
{
    printf("%d %d %d\n", sum(0), sum(3, 1, 2, 3), sum(5, 10, 20, 30, 40, 50));
    if (sum(2, 2, 2) != 4)
        error("arithmetic is broken: %d != %d", sum(2, 2, 2), 4);
    error("file %s not found (code %d)", "data.txt", 2);
    return 0;
}
```

Сообщение об ошибке печатается красным: оно идёт в `stderr` (раздел 7.6). Функция `sum` показывает другой способ сообщить число аргументов — первым параметром.

> [!EMBEDDED]
> Во встраиваемых системах полноценная `printf` часто слишком велика: она тянет за собой вещественную арифметику и форматирование на десятки килобайт. Поэтому пишут свою облегчённую `uart_printf` по образцу `minprintf`: только `%d`, `%u`, `%x`, `%s`, `%c`, и вывод прямо в последовательный порт. Или используют готовые маленькие реализации, например `printf` из newlib-nano.

```quiz
? Как правильно получить из списка аргумент, который был передан как `char`?
+ `va_arg(ap, int)`
- `va_arg(ap, char)`
- `va_arg(ap, short)`
> При передаче через `...` `char` продвигается до `int`.

? Откуда `printf` знает, сколько аргументов ей передали?
- из скрытого счётчика, который добавляет компилятор
+ из строки формата: по числу и виду спецификаций
- из `va_end`
> Если формат не соответствует аргументам, функция прочитает не то, что передано.

? Можно ли объявить функцию `void f(...);` без именованных параметров?
- да
+ нет, до C23 нужен хотя бы один именованный параметр перед `...`
> `va_start` требует последний именованный параметр. В C23 это ограничение сняли.

? Зачем нужен `vfprintf`?
+ чтобы передать уже собранный `va_list` дальше, в функцию форматированного вывода
- чтобы выводить в файл быстрее
- чтобы печатать вещественные числа
> Функция-обёртка сама принимает `...`, создаёт `va_list` и отдаёт его `vfprintf`.
```

## Упражнение 7-3

````task
id: kr-ex-7-3
title: Упражнение 7-3. Расширенная minprintf
---
Доработайте `minprintf`, чтобы она понимала больше возможностей `printf`:

- преобразования `d`, `i`, `u`, `o`, `x`, `X`, `c`, `s`, `f`, `e`, `g`, `%%`;
- флаги `-`, `+`, пробел, `0`, `#`, ширину и точность, в том числе заданные `*`.

Подсказка из книги: не нужно форматировать числа самому. Соберите спецификацию целиком (от `%` до символа преобразования) в маленькую строку и вызовите `printf` с этой строкой и **одним** аргументом, полученным через `va_arg` нужного типа. Звёздочки замените числами при сборке.

Проверочная программа вызывает `minprintf` с разными форматами. Её вывод должен совпадать с выводом `printf`.
---starter
#include <stdio.h>
#include <stdarg.h>
#include <ctype.h>
#include <string.h>

void minprintf(const char *fmt, ...)
{
    va_list ap;
    const char *p, *sval;
    int ival;
    double dval;

    va_start(ap, fmt);
    for (p = fmt; *p; p++) {
        if (*p != '%') {
            putchar(*p);
            continue;
        }
        switch (*++p) {
        case 'd':
            ival = va_arg(ap, int);
            printf("%d", ival);
            break;
        case 'f':
            dval = va_arg(ap, double);
            printf("%f", dval);
            break;
        case 's':
            for (sval = va_arg(ap, char *); *sval; sval++)
                putchar(*sval);
            break;
        default:
            putchar(*p);
            break;
        }
    }
    va_end(ap);
}

int main(void)
{
    minprintf("[%5d] [%-5d] [%+d] [%05d] [%i]\n", 42, 42, 42, 42, -7);
    minprintf("[%x] [%#X] [%o] [%u]\n", 255, 255, 8, 3000000000u);
    minprintf("[%c%c] [%10s] [%-6.3s] [%.*s]\n", 'o', 'k', "right", "left", 3, "abcdef");
    minprintf("[%.2f] [%10.3e] [%g] [%*d] [%%]\n", 3.14159, 12345.678, 0.0001, 6, 99);
    return 0;
}
---solution
#include <stdio.h>
#include <stdarg.h>
#include <ctype.h>
#include <string.h>

#define MAXSPEC 32

void minprintf(const char *fmt, ...)
{
    va_list ap;
    const char *p;
    char spec[MAXSPEC];

    va_start(ap, fmt);
    for (p = fmt; *p; p++) {
        if (*p != '%') {
            putchar(*p);
            continue;
        }
        int i = 0;
        spec[i++] = *p++;                           /* '%' */
        while (*p && strchr("-+ 0#", *p) && i < MAXSPEC - 12)
            spec[i++] = *p++;                       /* flags */
        if (*p == '*') {                            /* width from the args */
            i += sprintf(spec + i, "%d", va_arg(ap, int));
            p++;
        } else
            while (isdigit((unsigned char)*p) && i < MAXSPEC - 12)
                spec[i++] = *p++;
        if (*p == '.') {
            spec[i++] = *p++;
            if (*p == '*') {
                i += sprintf(spec + i, "%d", va_arg(ap, int));
                p++;
            } else
                while (isdigit((unsigned char)*p) && i < MAXSPEC - 2)
                    spec[i++] = *p++;
        }
        spec[i++] = *p;
        spec[i] = '\0';
        switch (*p) {
        case 'd': case 'i': case 'c':
            printf(spec, va_arg(ap, int));
            break;
        case 'u': case 'o': case 'x': case 'X':
            printf(spec, va_arg(ap, unsigned));
            break;
        case 'f': case 'e': case 'E': case 'g': case 'G':
            printf(spec, va_arg(ap, double));
            break;
        case 's':
            printf(spec, va_arg(ap, char *));
            break;
        case '%':
            putchar('%');
            break;
        default:                                    /* unknown: print as is */
            fputs(spec, stdout);
            break;
        }
        if (*p == '\0')
            break;
    }
    va_end(ap);
}

int main(void)
{
    minprintf("[%5d] [%-5d] [%+d] [%05d] [%i]\n", 42, 42, 42, 42, -7);
    minprintf("[%x] [%#X] [%o] [%u]\n", 255, 255, 8, 3000000000u);
    minprintf("[%c%c] [%10s] [%-6.3s] [%.*s]\n", 'o', 'k', "right", "left", 3, "abcdef");
    minprintf("[%.2f] [%10.3e] [%g] [%*d] [%%]\n", 3.14159, 12345.678, 0.0001, 6, 99);
    return 0;
}
---tests
stdout:
[   42] [42   ] [+42] [00042] [-7]
[ff] [0XFF] [10] [3000000000]
[ok] [     right] [lef   ] [abc]
[3.14] [ 1.235e+04] [0.0001] [    99] [%]
---hint
Скопируйте символы спецификации в массив `spec`: `%`, флаги, ширину, точность и символ преобразования. Затем выберите тип аргумента по последнему символу и вызовите `printf(spec, va_arg(ap, тип))`.
---hint
Звёздочку нельзя передать в `printf` вместе с одним аргументом. Возьмите число через `va_arg(ap, int)` сразу и впишите его в `spec` с помощью `sprintf`.
````
