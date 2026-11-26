---
id: emb-2-5
title: Эффективный код
summary: Что делает оптимизатор и как ему не мешать, размер типов, целые вместо float и числа с фиксированной точкой, таблицы вместо вычислений, локальные копии volatile и глобальных, пустые циклы задержки, сначала измерить.
sources: IAR «C/C++ Compiler User Guide for 8051», глава «Efficient coding for embedded applications» (Selecting data types, Controlling compiler optimizations, Writing optimization-friendly source code); Barr Group, правила 5.2, 5.4, 6.3
---

## Сначала измерить

Почти всё время программа проводит в нескольких процентах кода: внутренние циклы, обработчики прерываний. Ускорять остальное бессмысленно — только портить читаемость. Порядок такой:

1. Написать понятно и правильно.
2. Измерить: таймером, анализатором сигналов на ножке, профилировщиком.
3. Исправить то, что медленно. Измерить снова.

## Оптимизатор

| Уровень | gcc | IAR | Для чего |
|---|---|---|---|
| без оптимизации | `-O0`, `-Og` | None | отладка: переменные живут до конца блока |
| размер | `-Os` | High, Size | мало флеш-памяти |
| скорость | `-O2`, `-O3` | High, Speed | мало времени |

Оптимизатор выкидывает мёртвый код, держит переменные в регистрах, встраивает функции, выносит вычисления из циклов. Отлаживать такой код труднее: шаги «прыгают», переменной может не быть в памяти.

Вывод из этого простой: ручные «ускорения» вида `x << 1` вместо `x * 2` ничего не дают, компилятор делает это сам. Полезнее **не мешать** ему:

- **локальные переменные** лучше глобальных: компилятор точно знает, кто их меняет;
- **`static`** у функций и переменных модуля: компилятор видит все использования;
- **не брать адрес** локальной переменной без нужды: с адресом ей приходится жить в памяти;
- **прототипы** до вызова;
- **короткие `static`-функции** вместо макросов: встроятся сами.

## Локальная копия

Каждое обращение к `volatile` и часто к глобальной переменной — обращение к памяти. Если значение нужно несколько раз, сделайте копию:

```c
#include <stdio.h>
#include <stdint.h>

static uint32_t bus_reads = 0u;

static uint16_t read_register(void)     /* stands for a volatile register */
{
    bus_reads++;
    return 700u;
}

static uint32_t direct(void)
{
    uint32_t r = 0u;

    if (read_register() > 100u) {
        r = (uint32_t)read_register() * read_register();
    }
    return r;
}

static uint32_t with_copy(void)
{
    uint32_t r = 0u;
    const uint16_t value = read_register();     /* one consistent value */

    if (value > 100u) {
        r = (uint32_t)value * value;
    }
    return r;
}

int main(void)
{
    uint32_t a = direct();
    printf("direct: %u, bus reads %u\n", (unsigned)a, (unsigned)bus_reads);

    bus_reads = 0u;
    uint32_t b = with_copy();
    printf("copy:   %u, bus reads %u\n", (unsigned)b, (unsigned)bus_reads);
    return 0;
}
```

Копия не только быстрее. Она ещё и **правильнее**: значение регистра не изменится между проверкой и использованием.

## Типы

- На 8-битном процессоре `uint8_t` заметно быстрее `int`, а знаковые типы медленнее беззнаковых.
- На 32-битном локальной переменной выгоднее быть `uint32_t`: для `uint8_t` после каждой операции приходится отбрасывать старшие биты.
- Компромисс — `uint_fast8_t`: «не меньше 8 бит, самый быстрый на этой платформе».
- В **массивах и структурах** всегда берите наименьший подходящий: там решает память.
- Битовые поля шире одного бита медленнее обычных полей (совет руководства IAR).

## Деление

Деление — самая медленная целочисленная операция, на многих ядрах аппаратного деления нет вовсе. Беззнаковое деление на **степень двойки** компилятор превращает в сдвиг, поэтому размеры буферов выбирают 16, 32, 64. Со знаковым так просто не выйдет: `-1 / 2` — это 0, а сдвиг дал бы −1.

Округлять результат деления можно без вещественных чисел:

```c
#include <stdio.h>
#include <stdint.h>

static uint32_t div_round(uint32_t a, uint32_t b)
{
    return (a + (b / 2u)) / b;          /* half is added before the division */
}

int main(void)
{
    printf("%u %u\n", (unsigned)(7u / 4u), (unsigned)div_round(7u, 4u));
    printf("%u %u\n", (unsigned)(5u / 4u), (unsigned)div_round(5u, 4u));
    return 0;
}
```

## Фиксированная точка

Без FPU одно сложение `float` — десятки инструкций. Дробные числа хранят целыми, **умноженными на степень двойки**. Формат Q8.8: 8 бит целой части и 8 дробной, то есть число умножено на 256.

```c debug
#include <stdio.h>
#include <stdint.h>

typedef int16_t q8_8_t;
#define Q_ONE 256

static q8_8_t q_mul(q8_8_t a, q8_8_t b)
{
    int32_t product = (int32_t)a * b;           /* now scaled by 256 * 256 */

    return (q8_8_t)(product / Q_ONE);           /* back to 256 */
}

static void q_print(q8_8_t q)
{
    int32_t hundredths = ((int32_t)q * 100) / Q_ONE;
    const char *sign = (hundredths < 0) ? "-" : "";

    if (hundredths < 0) {
        hundredths = -hundredths;
    }
    printf("%s%d.%02d\n", sign, (int)(hundredths / 100), (int)(hundredths % 100));
}

int main(void)
{
    q8_8_t gain = (q8_8_t)(3 * Q_ONE / 2);      /* 1.5 */
    q8_8_t x = (q8_8_t)(5 * Q_ONE / 2);         /* 2.5 */

    q_print((q8_8_t)(gain + x));                /* addition needs nothing special */
    q_print(q_mul(gain, x));
    q_print(q_mul(gain, (q8_8_t)-x));
    return 0;
}
```

Сложение — обычное. Умножение делают в **двойной** ширине и возвращают масштаб. Диапазон Q8.8 — от −128 до 127,996. При выходе за него нужно **насыщение**: оставить крайнее значение, а не дать числу «перевернуться».

## Таблица вместо вычисления

Если функция принимает мало разных значений, её результаты хранят в `static const` таблице:

```c
#include <stdio.h>
#include <stdint.h>

static uint32_t steps = 0u;

static uint8_t popcount_loop(uint8_t x)
{
    uint8_t n = 0u;

    for (uint8_t i = 0u; i < 8u; i++) {
        n = (uint8_t)(n + ((x >> i) & 1u));
        steps++;
    }
    return n;
}

static uint8_t popcount_table(uint8_t x)
{
    static const uint8_t bits[16] = { 0u, 1u, 1u, 2u, 1u, 2u, 2u, 3u, 1u, 2u, 2u, 3u, 2u, 3u, 3u, 4u };

    steps += 2u;
    return (uint8_t)(bits[x & 0x0Fu] + bits[x >> 4]);
}

int main(void)
{
    uint8_t a = popcount_loop(0xB7u);
    printf("loop:  %u in %u steps\n", (unsigned)a, (unsigned)steps);
    steps = 0u;
    uint8_t b = popcount_table(0xB7u);
    printf("table: %u in %u steps\n", (unsigned)b, (unsigned)steps);
    return 0;
}
```

Таблица на 16 элементов — компромисс: полная, на 256 байт, дала бы ответ за одно обращение. Для гладких функций (синус, датчик температуры) хранят редкие точки и **интерполируют** между ними.

## Пустой цикл

Задержка `for (i = 0; i < 1000; i++);` исчезает при оптимизации: цикл ничего не делает, и компилятор вправе его удалить. `volatile` у счётчика спасает от удаления, но время всё равно зависит от компилятора и частоты. Нормальный способ — **таймер**, ему посвящён следующий урок.

> [!EMBEDDED]
> Прежде чем оптимизировать на слух, включите ножку порта в начале участка и выключите в конце, а ширину импульса посмотрите осциллографом или логическим анализатором. Это самый честный профилировщик: он учитывает и прерывания, и ожидания памяти.

```quiz
? Компилятор заменит `x * 8u` сдвигом?
+ да, сам
- нет, нужно писать `x << 3`

? Почему копия регистра в локальной переменной ещё и правильнее?
+ значение не изменится между проверкой и использованием
- она хранится во флеш-памяти
- компилятор проверит её тип

? Сколько в Q8.8 будет 2,5 (целое число)?
= 640
> 2,5 · 256 = 640.

? Почему пустой цикл задержки исчезает?
+ у него нет видимого результата, и оптимизатор его удаляет
- процессор пропускает пустые инструкции
- он запрещён стандартом

? Где тип `uint8_t` выгоден на 32-битном процессоре?
+ в массивах и структурах
- в счётчиках циклов
- везде
```

## Упражнения

````task
id: emb-ex-2-9
title: Упражнение E2-9. Умножение Q8.8
---
Напишите `q_mul`: произведение двух чисел Q8.8 с **округлением** и **насыщением**. Округление — до ближайшего, половина — от нуля: к произведению прибавляют 128 (или вычитают, если оно отрицательное) и делят на 256. Если результат не помещается в `int16_t`, возвращается 32767 или −32768, а `*saturated` становится `true`, иначе `false`.

Вход — пары целых (уже в Q8.8). Печатается результат и слово `saturated`, если было насыщение. Вещественных типов в программе нет.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static int16_t q_mul(int16_t a, int16_t b, bool *saturated)
{
    *saturated = false;
    return (int16_t)(a * b / 256);
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        bool saturated = false;
        int16_t r = q_mul((int16_t)a, (int16_t)b, &saturated);

        printf("%d%s\n", (int)r, saturated ? " saturated" : "");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static int16_t q_mul(int16_t a, int16_t b, bool *saturated)
{
    int32_t product = (int32_t)a * b;
    int32_t rounded;
    int16_t result;

    if (product >= 0) {
        rounded = (product + 128) / 256;
    } else {
        rounded = (product - 128) / 256;
    }

    *saturated = true;
    if (rounded > INT16_MAX) {
        result = INT16_MAX;
    } else if (rounded < INT16_MIN) {
        result = INT16_MIN;
    } else {
        result = (int16_t)rounded;
        *saturated = false;
    }
    return result;
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        bool saturated = false;
        int16_t r = q_mul((int16_t)a, (int16_t)b, &saturated);

        printf("%d%s\n", (int)r, saturated ? " saturated" : "");
    }
    return 0;
}
---rules
forbid /\b(float|double)\b/ Вещественных типов в программе нет.
---tests
stdin: 384 640\n384 -640\n256 256\n1 127\n1 128\n-1 128
stdout:
960
-960
256
0
1
-1
===
stdin: 32767 512\n-32768 512\n-32768 -32768\n32767 256\n-32768 256
stdout:
32767 saturated
-32768 saturated
32767 saturated
32767
-32768
---hint
Произведение считайте в `int32_t`. Сравнивайте с `INT16_MAX` и `INT16_MIN` **до** приведения к `int16_t`.
````

````task
id: emb-ex-2-10
title: Упражнение E2-10. Термистор по таблице
---
Температура термистора задана таблицей: 9 точек для кодов АЦП 0, 128, 256, …, 1024, в десятых долях градуса:

`1250 950 700 500 330 180 30 -150 -400`

Напишите `temperature(adc)` с линейной интерполяцией: номер отрезка — `adc / 128`, остаток `f = adc % 128`, результат `t[i] + (t[i+1] − t[i]) * f / 128` (деление целое, с отбрасыванием дробной части). Код больше 1023 — `bad`.

Вещественных типов нет, таблица — `static const`.
---starter
#include <stdio.h>
#include <stdint.h>

static int16_t temperature(uint16_t adc)
{
    return 0;
}

int main(void)
{
    unsigned adc;

    while (scanf("%u", &adc) == 1) {
        if (adc > 1023u) {
            printf("bad\n");
        } else {
            printf("%d\n", (int)temperature((uint16_t)adc));
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static int16_t temperature(uint16_t adc)
{
    static const int16_t table[9] = { 1250, 950, 700, 500, 330, 180, 30, -150, -400 };
    uint16_t i = (uint16_t)(adc / 128u);
    int32_t f = (int32_t)(adc % 128u);
    int32_t delta = (int32_t)table[i + 1u] - table[i];

    return (int16_t)(table[i] + ((delta * f) / 128));
}

int main(void)
{
    unsigned adc;

    while (scanf("%u", &adc) == 1) {
        if (adc > 1023u) {
            printf("bad\n");
        } else {
            printf("%d\n", (int)temperature((uint16_t)adc));
        }
    }
    return 0;
}
---rules
forbid /\b(float|double)\b/ Вещественных типов в программе нет.
require /\bstatic\s+const\b/ Таблица объявлена `static const`.
---tests
stdin: 0 64 128 512 1000
stdout:
1250
1100
950
330
-353
===
stdin: 1 127 1023 1024 600
stdout:
1248
953
-398
bad
227
---hint
Разность соседних точек отрицательная, поэтому считайте в `int32_t`: смешение с беззнаковым `f` испортит знак.
````
