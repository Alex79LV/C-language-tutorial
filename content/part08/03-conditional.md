---
id: conditional-compilation
title: Условная компиляция
summary: #if, #ifdef, #elif, #else, defined, отладочная печать, временное отключение кода, проверка настроек через #error и _Static_assert, ключ -D, различия платформ.
sources: Прата, гл. 16 («Other Directives», «Conditional Compilation»); Кочан, гл. 13; King, гл. 14.4–14.5; Barr Group, правило 2.1
---

## Часть кода может не попасть в программу

Обычный `if` решает во время выполнения. Директивы `#if` решают **до компиляции**: ненужный кусок текста просто исчезает.

```c
#include <stdio.h>

#define LANGUAGE 2              /* 1 = English, 2 = German, 3 = French */

int main(void)
{
#if LANGUAGE == 1
    printf("Hello\n");
#elif LANGUAGE == 2
    printf("Guten Tag\n");
#else
    printf("Bonjour\n");
#endif
    return 0;
}
```

Поменяйте `LANGUAGE` и запустите. В готовой программе остаётся **одна** строка, остальные компилятор не увидит.

В условии `#if` разрешены только целые константы, макросы, операции и `defined`. Переменных, `sizeof` и функций там нет: препроцессор о них не знает. Имя, которое не определено, считается **нулём** — опечатка в имени макроса ошибки не вызовет.

## Определён или нет

```c
#include <stdio.h>

#define DEBUG                   /* comment this line out */

int sum_to(int n)
{
    int sum = 0;

    for (int i = 1; i <= n; i++) {
        sum += i;
#ifdef DEBUG
        printf("  i=%d sum=%d\n", i, sum);
#endif
    }
    return sum;
}

int main(void)
{
    printf("%d\n", sum_to(4));
    return 0;
}
```

| Запись | Смысл |
|---|---|
| `#ifdef NAME` | если `NAME` определён |
| `#ifndef NAME` | если не определён |
| `#if defined(A) && !defined(B)` | составное условие |

Определить макрос можно и без правки файла — ключом компилятора: `gcc -DDEBUG prog.c` или `gcc -DLANGUAGE=1 prog.c`. Чтобы значение по умолчанию не мешало, пишут так:

```c norun
#ifndef LANGUAGE
#define LANGUAGE 1
#endif
```

## Отладочная печать

Чтобы не окружать `#ifdef` каждую печать, один раз определяют макрос:

```c
#include <stdio.h>

#define TRACE_ON 1

#if TRACE_ON
#define TRACE(text, value) printf("[%s:%d] %s = %d\n", __FILE__, __LINE__, text, value)
#else
#define TRACE(text, value) ((void)0)
#endif

int main(void)
{
    int x = 5;

    TRACE("x", x);
    x *= 3;
    TRACE("x after", x);
    printf("%d\n", x);
    return 0;
}
```

При `TRACE_ON 0` вызовы превращаются в ничего не делающее `((void)0)`. Это тот же приём, на котором построен `assert` из следующего урока.

## Временно отключить

Закомментировать кусок, внутри которого уже есть `/* */`, нельзя: комментарии не вкладываются. Надёжный способ:

```c norun
#if 0
    old_code();             /* with comments inside */
    more_old_code();
#endif
```

Barr Group (2.1) требует именно этого: отключённый код не комментируют, а убирают под `#if 0`, а лучше удаляют.

## Проверить настройки

Если настройки не сочетаются, пусть программа не собирается вовсе:

```c error="compile"
#include <stdio.h>

#define BUFFER_SIZE 100

#if (BUFFER_SIZE & (BUFFER_SIZE - 1)) != 0
#error BUFFER_SIZE must be a power of two
#endif

int main(void)
{
    printf("%d\n", BUFFER_SIZE);
    return 0;
}
```

Исправьте `BUFFER_SIZE` на 64 — ошибка исчезнет.

Там, где нужен `sizeof`, препроцессор бессилен. Есть `_Static_assert` (C11): его проверяет уже компилятор.

```c
#include <stdio.h>

typedef struct {
    short id;
    short value;
} packet_t;

_Static_assert(sizeof(packet_t) == 4, "packet_t must be 4 bytes");

int main(void)
{
    printf("%d\n", (int)sizeof(packet_t));
    return 0;
}
```

## Разные платформы

Компиляторы определяют имена своих платформ: `_WIN32`, `__linux__`, `__APPLE__`, `__AVR__`, `__arm__`. По ним выбирают подходящий код:

```c norun
#if defined(_WIN32)
#define PATH_SEPARATOR '\\'
#else
#define PATH_SEPARATOR '/'
#endif
```

Много таких кусков внутри функций превращают код в лабиринт. Лучше собрать различия в одном заголовке, а в остальной программе пользоваться готовыми именами.

> [!EMBEDDED]
> Одна прошивка часто собирается для нескольких плат: `#if defined(BOARD_REV_A)`. Обязательно добавляйте `#else` с `#error "unknown board"`: забытый ключ сборки лучше узнать от компилятора, чем от неработающего прибора.

```quiz
? Когда выбирается ветка `#if`?
+ до компиляции
- при запуске программы
- при каждом вызове функции

? Что значит неопределённое имя в `#if NAME > 0`?
+ 0
- ошибка компиляции
- пустая строка

? Что напечатает программа?
| #define A 3
| #if A > 2 && defined(B)
| puts("one");
| #elif A == 3
| puts("two");
| #else
| puts("three");
| #endif
= two

? Можно ли написать `#if sizeof(int) == 4`?
+ нет: препроцессор не знает типов
- да

? Чем лучше всего отключить большой кусок кода на время?
+ `#if 0 … #endif`
- `/* … */`
- удалить `main`
```

## Практика

````task
id: build-variants
title: Два варианта сборки
---
Программа переводит температуру. Если определён макрос `FAHRENHEIT`, она читает градусы Цельсия и печатает Фаренгейта (`c * 9 / 5 + 32`, целые), иначе — наоборот (`(f - 32) * 5 / 9`). Перед результатами печатается `C -> F` или `F -> C`.

Добавьте условную компиляцию. Макрос в начале файла **определён**; в программе должны быть обе ветки.
---starter
#include <stdio.h>

#define FAHRENHEIT

int main(void)
{
    int t;

    while (scanf("%d", &t) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

#define FAHRENHEIT

#ifdef FAHRENHEIT
#define TITLE "C -> F"
#define CONVERT(t) ((t) * 9 / 5 + 32)
#else
#define TITLE "F -> C"
#define CONVERT(t) (((t) - 32) * 5 / 9)
#endif

int main(void)
{
    int t;

    printf("%s\n", TITLE);
    while (scanf("%d", &t) == 1) {
        printf("%d\n", CONVERT(t));
    }
    return 0;
}
---rules
require /#\s*(ifdef\s+FAHRENHEIT|if\s+defined)/ Вариант выбирается директивой `#ifdef` или `#if defined`.
require /#\s*else/ Есть вторая ветка.
require /-\s*32/ Вторая ветка содержит обратную формулу.
---tests
stdin: 0 100 -40
stdout:
C -> F
32
212
-40
===
stdin: 37
stdout:
C -> F
98
---hint
Можно выбрать весь заголовок и формулу сразу: два набора макросов под `#ifdef … #else … #endif`.
````

````task
id: trace-macro
title: Отключаемая трассировка
---
Напишите макрос `TRACE(name, value)`, который при `TRACE_LEVEL >= 1` печатает `[name=value]` с новой строки, а иначе ничего не делает. Макрос `STEP()` при `TRACE_LEVEL >= 2` печатает `[step]`, иначе ничего.

Уровень задан в начале файла и равен 1. Тело функций менять нельзя. Оба макроса должны вести себя как одна инструкция.
---starter
#include <stdio.h>

#define TRACE_LEVEL 1

int gcd(int a, int b)
{
    while (b != 0) {
        int t = a % b;
        if (t == 0)
            TRACE("last", b);
        else
            STEP();
        a = b;
        b = t;
    }
    return a;
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d\n", gcd(a, b));
    }
    return 0;
}
---solution
#include <stdio.h>

#define TRACE_LEVEL 1

#if TRACE_LEVEL >= 1
#define TRACE(name, value) printf("[%s=%d]\n", name, value)
#else
#define TRACE(name, value) ((void)0)
#endif

#if TRACE_LEVEL >= 2
#define STEP() printf("[step]\n")
#else
#define STEP() ((void)0)
#endif

int gcd(int a, int b)
{
    while (b != 0) {
        int t = a % b;
        if (t == 0)
            TRACE("last", b);
        else
            STEP();
        a = b;
        b = t;
    }
    return a;
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d\n", gcd(a, b));
    }
    return 0;
}
---rules
require /#\s*if\s+TRACE_LEVEL\s*>=\s*2/ `STEP` зависит от `TRACE_LEVEL >= 2`.
require /\(void\)\s*0/ Отключённый макрос раскрывается в `((void)0)`.
---tests
stdin: 48 18
stdout:
[last=6]
6
===
stdin: 7 7\n9 4
stdout:
[last=7]
7
[last=1]
1
---hint
Четыре определения: для каждого макроса — включённый и отключённый вариант.
````
