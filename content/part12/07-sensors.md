---
id: sensors-adc
title: Датчики и АЦП
summary: Что измеряет АЦП, запуск преобразования, пересчёт в физические единицы целыми числами, шум и усреднение, скользящее среднее и медиана, порог с гистерезисом, проверка датчика на обрыв.
sources: «Embedded Software Development with C», гл. 2 и 9; Barr Group, правила 5.2–5.4; «Design Patterns for Embedded Systems in C», гл. 3.2
---

## От напряжения к числу

Датчик выдаёт напряжение, а **АЦП** (аналого-цифровой преобразователь) превращает его в число. 10-битный АЦП даёт 0–1023: 0 — ноль вольт, 1023 — опорное напряжение.

| Регистр | Смысл |
|---|---|
| `ADC->CTRL` | `ADC_START` — начать измерение; сбросится сам |
| `ADC->STATUS` | `ADC_DONE` — готово; сбрасывает программа |
| `ADC->DATA` | результат |

```c stdin="0 adc 512\n10 adc 1023\n20 adc 0\n30 end\n"
#include "board.h"
#include <stdio.h>

static uint32_t adc_read(void)
{
    ADC->CTRL |= ADC_START;
    while ((ADC->STATUS & ADC_DONE) == 0) {
        board_sleep();
    }
    ADC->STATUS &= ~ADC_DONE;
    return ADC->DATA;
}

int main(void)
{
    board_init();
    for (;;) {
        printf("%lu\n", (unsigned long)adc_read());
        for (int i = 0; i < 9; i++) {
            board_sleep();
        }
    }
}
```

Измерение занимает время (здесь 1 мс). В суперцикле его лучше запускать и забирать **в разных проходах**, не дожидаясь на месте.

## Целые вместо дробных

Пересчёт в милливольты при опорных 3300 мВ: `mv = raw * 3300 / 1023`. Сначала умножить, потом делить — иначе дробная часть пропадёт. И проверить, что произведение помещается: 1023 · 3300 = 3 375 900 — в `uint32_t` да, в `uint16_t` нет.

```c
#include <stdio.h>
#include <stdint.h>

/* 0..1023 -> millivolts, rounded */
static uint32_t to_millivolts(uint32_t raw)
{
    return (raw * 3300u + 511u) / 1023u;
}

/* A sensor with 10 mV per degree and 500 mV at 0 degrees: tenths of a degree. */
static int32_t to_tenths(uint32_t mv)
{
    return (int32_t)mv - 500;
}

int main(void)
{
    static const uint32_t samples[] = { 0, 155, 233, 512 };

    for (size_t i = 0; i < sizeof samples / sizeof samples[0]; i++) {
        uint32_t mv = to_millivolts(samples[i]);
        int32_t t = to_tenths(mv);
        int32_t size = (t < 0) ? -t : t;

        printf("%4lu -> %4lu mV -> %s%ld.%ld C\n", (unsigned long)samples[i], (unsigned long)mv,
               (t < 0) ? "-" : "", (long)(size / 10), (long)(size % 10));
    }
    return 0;
}
```

Температура хранится в **десятых долях градуса**: 245 — это 24,5. Числа с фиксированной точкой и таблицы пересчёта — в уроке [Эффективный код](#/l/emb-2-5).

Осторожнее со знаком: `-5 / 10` равно 0, и «минус» при печати потеряется. Поэтому знак печатается отдельно.

## Шум

Соседние измерения всегда немного различаются. Самое простое средство — **среднее** нескольких. Чтобы не хранить все и не складывать заново, используют **скользящее среднее**:

```c
#include <stdio.h>
#include <stdint.h>

#define WINDOW 4u

typedef struct {
    uint16_t data[WINDOW];
    uint32_t sum;
    uint32_t next;              /* where the next value goes */
    uint32_t filled;            /* how many values are there, up to WINDOW */
} average_t;

static uint32_t average_add(average_t *a, uint16_t x)
{
    a->sum = a->sum - a->data[a->next] + x;     /* the oldest one leaves */
    a->data[a->next] = x;
    a->next = (a->next + 1) % WINDOW;
    if (a->filled < WINDOW) {
        a->filled++;
    }
    return a->sum / a->filled;
}

int main(void)
{
    static const uint16_t in[] = { 100, 104, 96, 100, 100, 180, 100, 100 };
    average_t a = { 0 };

    for (size_t i = 0; i < sizeof in / sizeof in[0]; i++) {
        printf("%u -> %lu\n", in[i], (unsigned long)average_add(&a, in[i]));
    }
    return 0;
}
```

Выброс 180 испортил целых четыре результата. Против одиночных выбросов лучше **медиана** — среднее по величине из трёх или пяти: выброс она просто не заметит.

## Гистерезис

Включать вентилятор при 500 и выключать при 499 — плохая мысль: от шума он будет дёргаться. Нужны **два порога**:

```c stdin="0 adc 480\n10 adc 505\n20 adc 498\n30 adc 503\n40 adc 455\n50 adc 440\n60 adc 470\n80 end\n"
#include "board.h"

#define FAN      2u
#define ON_LEVEL  500u
#define OFF_LEVEL 450u

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << FAN;
    ADC->CTRL = ADC_START;
    for (;;) {
        if ((ADC->STATUS & ADC_DONE) != 0) {
            uint32_t level = ADC->DATA;

            ADC->STATUS &= ~ADC_DONE;
            ADC->CTRL = ADC_START;              /* the next measurement */
            if (level >= ON_LEVEL) {
                GPIO->OUT |= 1u << FAN;
            } else if (level <= OFF_LEVEL) {
                GPIO->OUT &= ~(1u << FAN);
            }                                   /* between: no change */
        }
        board_sleep();
    }
}
```

Между порогами состояние **не меняется**. Разность порогов берут больше, чем размах шума.

## Датчик сломался

Обрыв и замыкание дают крайние значения: 0 или 1023. Хорошая прошивка это замечает:

- значение вне разумных пределов — **ошибка**, а не «очень холодно»;
- датчик не меняется совсем — возможно, тоже ошибка;
- при ошибке — безопасное действие: выключить нагрев, сообщить.

> [!EMBEDDED]
> Частоту измерений выбирают не реже двух раз за период самого быстрого полезного изменения (теорема Котельникова), а перед АЦП ставят фильтр. Но большинству датчиков температуры хватает и одного измерения в секунду.

```quiz
? Какое наибольшее число даёт 10-битный АЦП?
= 1023

? Как считать милливольты целыми?
+ `raw * 3300 / 1023`
- `raw / 1023 * 3300`
- `3300 / raw`

? Какой фильтр лучше против одиночных выбросов?
+ медиана
- среднее
- сумма

? Зачем два порога?
+ чтобы выход не дёргался от шума около одного порога
- чтобы измерять точнее
- чтобы экономить память

? Что означает постоянное значение 1023 у датчика температуры?
+ вероятно, обрыв или замыкание
- очень жарко
- АЦП выключен
```

## Практика

````task
id: level-meter
title: Индикатор уровня
---
Восемь светодиодов на выводах 8–15 показывают уровень сигнала: горит `raw * 8 / 1023` светодиодов (целая часть), начиная с вывода 8. Измерение — каждые 10 мс: первое запускается сразу, результат выводится, как только готов; ждать на месте нельзя. Светодиоды ниже измерения не мигают: меняются только те, которые должны.
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR = 0xFF00u;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define SHIFT  8
#define LEDS   0xFF00u
#define PERIOD 10u

int main(void)
{
    uint32_t now = 0, last = 0;

    board_init();
    GPIO->DIR = LEDS;
    ADC->CTRL = ADC_START;
    for (;;) {
        if (now - last >= PERIOD) {
            last += PERIOD;
            ADC->CTRL = ADC_START;
        }
        if ((ADC->STATUS & ADC_DONE) != 0) {
            uint32_t n = ADC->DATA * 8u / 1023u;

            ADC->STATUS &= ~ADC_DONE;
            GPIO->OUT = (GPIO->OUT & ~LEDS) | (((1u << n) - 1u) << SHIFT);
        }
        board_sleep();
        now++;
    }
}
---tests
stdin: 0 adc 400\n15 adc 1023\n25 adc 127\n40 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    0 ms  P11 = 0
    0 ms  P12 = 0
    0 ms  P13 = 0
    0 ms  P14 = 0
    0 ms  P15 = 0
    1 ms  P8 = 1
    1 ms  P9 = 1
    1 ms  P10 = 1
   21 ms  P11 = 1
   21 ms  P12 = 1
   21 ms  P13 = 1
   21 ms  P14 = 1
   21 ms  P15 = 1
   31 ms  P8 = 0
   31 ms  P9 = 0
   31 ms  P10 = 0
   31 ms  P11 = 0
   31 ms  P12 = 0
   31 ms  P13 = 0
   31 ms  P14 = 0
   31 ms  P15 = 0
   40 ms  end
===
stdin: 0 adc 0\n5 adc 128\n30 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    0 ms  P11 = 0
    0 ms  P12 = 0
    0 ms  P13 = 0
    0 ms  P14 = 0
    0 ms  P15 = 0
   11 ms  P8 = 1
   30 ms  end
---hint
`n` единиц — `(1u << n) - 1`. Период отсчитывайте отдельно от готовности результата.
````

````task
id: adc-median
title: Медиана и гистерезис
---
Программа измеряет сигнал **каждую миллисекунду** (новое измерение запускается сразу после готовности предыдущего). По каждому измерению вычисляется медиана трёх последних (пока измерений меньше трёх, выход не меняется). Вывод 3 включается, когда медиана 600 или больше, и выключается, когда 550 или меньше.

Функция `uint32_t median3(uint32_t a, uint32_t b, uint32_t c)` — отдельная.
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << 3;
    ADC->CTRL = ADC_START;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define OUTPUT (1u << 3)
#define HIGH   600u
#define LOW    550u

static uint32_t median3(uint32_t a, uint32_t b, uint32_t c)
{
    uint32_t min = (a < b) ? a : b;
    uint32_t max = (a < b) ? b : a;

    if (c < min) {
        return min;
    }
    return (c > max) ? max : c;
}

int main(void)
{
    uint32_t h[3] = { 0 };
    unsigned count = 0;

    board_init();
    GPIO->DIR |= OUTPUT;
    ADC->CTRL = ADC_START;
    for (;;) {
        if ((ADC->STATUS & ADC_DONE) != 0) {
            ADC->STATUS &= ~ADC_DONE;
            h[2] = h[1];
            h[1] = h[0];
            h[0] = ADC->DATA;
            ADC->CTRL = ADC_START;
            if (count < 3) {
                count++;
            }
            if (count == 3) {
                uint32_t m = median3(h[0], h[1], h[2]);

                if (m >= HIGH) {
                    GPIO->OUT |= OUTPUT;
                } else if (m <= LOW) {
                    GPIO->OUT &= ~OUTPUT;
                }
            }
        }
        board_sleep();
    }
}
---rules
require /median3\s*\(\s*uint32_t/ Медиана вычисляется отдельной функцией.
---tests
stdin: 0 adc 500\n5 adc 1000\n6 adc 500\n10 adc 700\n20 adc 0\n21 adc 700\n30 adc 580\n40 adc 540\n60 end
stdout:
    0 ms  P3 = 0
   11 ms  P3 = 1
   41 ms  P3 = 0
   60 ms  end
===
stdin: 0 adc 650\n20 adc 100\n22 adc 650\n40 end
stdout:
    0 ms  P3 = 0
    3 ms  P3 = 1
   21 ms  P3 = 0
   23 ms  P3 = 1
   40 ms  end
---hint
Медиана трёх: найдите меньшее и большее из первых двух и «зажмите» между ними третье. Выброс на 5–6 мс длится одно измерение, и медиана его не замечает.
````
