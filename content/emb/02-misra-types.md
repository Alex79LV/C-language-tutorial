---
id: emb-1-2
title: MISRA. Типы и преобразования
summary: Типы с указанным размером вместо int и char, основные типы MISRA C:2012, смешение знаковых и беззнаковых, сужение и запоздалое расширение результата, инверсия ~ после расширения до int, суффикс U, вещественные числа в условиях и циклах.
sources: IAR «C-STAT Static Analysis Guide» — MISRA C:2012 Dir 4.6, Rules 7.2, 7.3, 10.1, 10.3, 10.4, 10.6, 10.8, 14.1, 14.4; IAR «MISRA C:2004 Reference Guide» — Rules 6.1–6.5, 10.1–10.6, 13.3, 13.4; IAR «C/C++ Compiler Guide», глава «Efficient coding» («Integer types and bit negation»); Barr Group, правила 5.2–5.4, 5.6
---

## Размер должен быть виден

Стандарт Си не говорит, сколько бит в `int`: на ПК 32, на 8-битном микроконтроллере обычно 16. Поэтому директива 4.6 советует писать типы, в имени которых виден размер и знак: `int16_t`, `uint8_t`, `uint32_t` из `<stdint.h>`. Barr Group (5.2) требует того же. Обычный `char` оставляют для текста, потому что его знаковость зависит от компилятора.

```c norun
uint16_t adc_value;      /* 0..65535 on every platform */
int32_t  position;       /* signed, 32 bits */
char     name[16];       /* text only */
bool     is_ready;       /* yes or no, not a number */
```

Сами по себе эти типы от ошибок не спасают: **в выражениях они всё равно превращаются в `int`**.

## Основные типы

В MISRA C:2012 у каждого выражения есть **основной тип** (*essential type*) — тот, который имел в виду автор, а не тот, что получился после расширения до `int`. Категорий шесть:

| Категория | Примеры |
|---|---|
| логический | `bool`, результат `a < b`, `!x`, `a && b` |
| символьный | `char`, `'A'` |
| перечисление | значения `enum` |
| знаковый | `int8_t`, `int32_t`, `5` |
| беззнаковый | `uint8_t`, `uint32_t`, `5u` |
| вещественный | `float`, `double`, `1.5f` |

Правила главы 10 сводятся к двум мыслям: **не смешивай категории** и **не меняй ширину незаметно**.

## Знаковое против беззнакового

Правило 10.4: у операндов арифметики и сравнения должна быть одна категория. Вот почему:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    int32_t temperature = -5;
    uint32_t limit = 10u;

    if (temperature < limit) {
        printf("below the limit\n");
    } else {
        printf("too hot!\n");               /* -5 became 4294967291 */
    }

    if (temperature < (int32_t)limit) {     /* both are signed now */
        printf("below the limit\n");
    } else {
        printf("too hot!\n");
    }
    return 0;
}
```

При сравнении `int32_t` и `uint32_t` знаковое число превращается в беззнаковое, и −5 становится огромным. Приведение `(int32_t)limit` верно, пока предел меньше 2³¹. Barr Group (1.6) требует у каждого приведения комментарий, почему оно безопасно.

## Сужение

Правило 10.3: значение нельзя присвоить объекту **более узкого** типа или другой категории без явного приведения.

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint16_t sample = 300u;
    uint8_t narrow = sample;                /* 300 - 256 = 44 */
    uint8_t limited;

    printf("narrow = %u\n", (unsigned)narrow);

    if (sample > UINT8_MAX) {               /* decide what to do, then cast */
        limited = UINT8_MAX;
    } else {
        limited = (uint8_t)sample;
    }
    printf("limited = %u\n", (unsigned)limited);
    return 0;
}
```

Приведение само по себе ничего не чинит. Смысл правила — заставить подумать, что делать со значением, которое не помещается.

## Расширение задним числом

Обратная ошибка — сделать результат шире **после** вычисления (правило 10.6). Умножение двух 32-битных чисел выполняется в 32 битах, даже если результат кладут в 64-битную переменную:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t a = 100000u, b = 100000u;
    uint64_t late = a * b;                  /* 32-bit multiplication */
    uint64_t early = (uint64_t)a * b;       /* 64-bit multiplication */

    printf("late  = %llu\n", (unsigned long long)late);
    printf("early = %llu\n", (unsigned long long)early);
    return 0;
}
```

Расширять нужно **операнд**, до операции. На 16-битной платформе то же самое происходит с `uint16_t a, b; uint32_t s = a + b;`.

> [!WARNING]
> Произведение двух `uint16_t` на ПК вычисляется в **знаковом** `int`. `60000 * 60000` в него не помещается, а переполнение знакового числа — неопределённое поведение, хотя оба сомножителя беззнаковые. Пишите `(uint32_t)a * b`.

## Инверсия

Операция `~` тоже работает после расширения до `int`:

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint8_t value = 0x7Fu;

    printf("~0x80u = 0x%X\n", ~0x80u);
    printf("direct: %s\n", (value == ~0x80u) ? "equal" : "different");
    printf("cast:   %s\n", (value == (uint8_t)~0x80u) ? "equal" : "different");
    return 0;
}
```

`~0x80u` — это `0xFFFFFF7F`, а не `0x7F`. Сравнение с байтом ложно **всегда**. На эту ловушку отдельно указывает руководство компилятора IAR, а MISRA C:2004 (10.5) требует сразу привести результат `~` и `<<` к исходному типу. Для беззнаковых чисел есть и другой путь — исключающее ИЛИ: `0x80u ^ 0xFFu`.

## Суффиксы и вещественные числа

- Беззнаковые константы пишут с суффиксом `u` или `U` (правило 7.2): `0x80u`, `10u`.
- Строчная `l` в суффиксе запрещена (7.3): `10l` слишком похоже на `101`. Пишут `10L`.
- Счётчик цикла не бывает вещественным (14.1). Ошибка округления меняет число шагов:

```c
#include <stdio.h>

int main(void)
{
    int steps = 0;

    for (double x = 0.0; x < 1.0; x += 0.1) {
        steps++;
    }
    printf("expected 10 steps, got %d\n", steps);

    steps = 0;
    for (int i = 0; i < 10; i++) {          /* integer counter */
        double x = i / 10.0;
        (void)x;
        steps++;
    }
    printf("integer counter: %d\n", steps);
    return 0;
}
```

- Вещественные числа не сравнивают на равенство (Barr 5.4, MISRA C:2004 13.3). Сравнивают модуль разности с допуском.
- Условие в `if` и `while` должно быть логическим (14.4): `if (count != 0)`, а не `if (count)`. Barr (5.6) требует того же.

> [!EMBEDDED]
> На микроконтроллере без FPU каждое действие с `float` — вызов библиотечной функции. Руководство компилятора IAR для 8051 прямо советует заменять вещественные числа целыми и брать самые узкие **беззнаковые** типы. На 8-битном процессоре `uint8_t i` в цикле быстрее, чем `int i`. На 32-битном — наоборот, поэтому для счётчиков есть `uint_fast8_t`.

```quiz
? Чему равно `(uint8_t)300u`?
= 44

? Почему условие `x == ~0x80u` для `uint8_t x` всегда ложно?
+ `~0x80u` — это `0xFFFFFF7F`, байт не может быть таким большим
- `~` нельзя применять к константам
- приоритет `==` выше, чем у `~`

? Где умножение точно выполнится в 64 битах? `a` и `b` — `uint32_t`.
+ `(uint64_t)a * b`
- `(uint64_t)(a * b)`
- `uint64_t p = a * b;`

? К какой категории основных типов относится `a < b`?
+ логической
- знаковой: это `int`

? Что нарушает `for (float t = 0; t < 1; t += 0.1f)`?
+ 14.1: вещественный счётчик цикла
- 7.2: нет суффикса `u`
```

## Упражнения

````task
id: emb-ex-1-3
title: Упражнение E1-3. Площадь треугольника
---
Функция `triangle_area` получает катеты `uint16_t` и возвращает площадь `w * h / 2`. Для больших чисел она ошибается. Найдите причину и исправьте. Расширьте **операнд**, а не результат.
---starter
#include <stdio.h>
#include <stdint.h>

static uint32_t triangle_area(uint16_t w, uint16_t h)
{
    uint32_t area = w * h / 2;

    return area;
}

int main(void)
{
    unsigned w, h;

    while (scanf("%u %u", &w, &h) == 2) {
        printf("%u\n", (unsigned)triangle_area((uint16_t)w, (uint16_t)h));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static uint32_t triangle_area(uint16_t w, uint16_t h)
{
    uint32_t area = ((uint32_t)w * h) / 2u;

    return area;
}

int main(void)
{
    unsigned w, h;

    while (scanf("%u %u", &w, &h) == 2) {
        printf("%u\n", (unsigned)triangle_area((uint16_t)w, (uint16_t)h));
    }
    return 0;
}
---rules
require /\(\s*uint32_t\s*\)\s*[wh]\b/ Один из операндов приведён к `uint32_t` до умножения (правило 10.6).
---tests
stdin: 10 5
stdout:
25
===
stdin: 60000 60000\n65535 65535\n3 3
stdout:
1800000000
2147418112
4
---hint
`w` и `h` расширяются до `int`, и произведение переполняет его. Приведите `w` к `uint32_t` до умножения.
````

````task
id: emb-ex-1-4
title: Упражнение E1-4. Контрольный байт
---
В конце пакета стоит контрольный байт — инверсия младшего байта суммы остальных. Программа читает строки: в каждой несколько чисел в шестнадцатеричной записи, последнее — контрольный байт. Она печатает `ok` или `bad`.

Сейчас она всегда печатает `bad`. Исправьте функцию `packet_ok`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>

static bool packet_ok(const uint8_t *data, int n)
{
    uint8_t sum = 0u;

    for (int i = 0; i < n - 1; i++) {
        sum += data[i];
    }
    return data[n - 1] == ~sum;
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t data[32];
        int n = 0;
        char *p = line, *end;

        for (unsigned long v = strtoul(p, &end, 16); end != p && n < 32; v = strtoul(p, &end, 16)) {
            data[n] = (uint8_t)v;
            n++;
            p = end;
        }
        if (n > 1) {
            printf("%s\n", packet_ok(data, n) ? "ok" : "bad");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>

static bool packet_ok(const uint8_t *data, int n)
{
    uint32_t sum = 0u;

    for (int i = 0; i < n - 1; i++) {
        sum += data[i];
    }
    return data[n - 1] == (uint8_t)~sum;    /* keep the low byte only */
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint8_t data[32];
        int n = 0;
        char *p = line, *end;

        for (unsigned long v = strtoul(p, &end, 16); end != p && n < 32; v = strtoul(p, &end, 16)) {
            data[n] = (uint8_t)v;
            n++;
            p = end;
        }
        if (n > 1) {
            printf("%s\n", packet_ok(data, n) ? "ok" : "bad");
        }
    }
    return 0;
}
---tests
stdin: 01 02 03 F9\n01 02 03 F8\nFF FF 01 00
stdout:
ok
bad
ok
===
stdin: 80 7F\n00 FF\n10 20 30 40 5F\n10 20 30 40 60
stdout:
ok
ok
ok
bad
---hint
`~sum` вычисляется в `int`: старшие биты становятся единицами. Оставьте младший байт: `(uint8_t)~sum` или `sum ^ 0xFFu`.
````
