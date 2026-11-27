---
id: emb-6-4
title: Шаговый двигатель
summary: Обмотки и таблица коммутации, одна фаза, две фазы и полушаг, направление через индекс по кругу, скорость, пропуск шагов и разгон, расчёт задержек по Остину, удержание и поиск нуля, драйверы с входами STEP и DIR.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 14 «Motors and Movement» (Stepper Motors, Position Encoding); Jiménez M., Palomera R., Couvertier I. «Introduction to Embedded Systems Using Microcontrollers and the MSP430» (2014), 8.10.3–8.10.8 «Stepper Motor Interfaces»; Austin D. «Generate stepper-motor speed profiles in real time», Embedded Systems Programming, 2005
---

Шаговый двигатель поворачивается на точный угол за каждую смену тока в обмотках — обычно на 1,8°, 200 шагов на оборот. Положение программа знает **без датчика**: просто считает шаги (White, гл. 14). Поэтому шаговые двигатели стоят в принтерах, станках с ЧПУ, дозаторах и заслонках.

## Обмотки и таблица коммутации

У биполярного двигателя две обмотки, `A` и `B`. Каждую питает мост, который может пустить ток в одну или в другую сторону. Это четыре управляющие линии: `A+`, `A−`, `B+`, `B−`. Ротор встаёт туда, куда его тянут включённые обмотки; чтобы он шагнул, обмотки переключают в определённом порядке — это **коммутация**. Порядок хранят в таблице, как советует и учебник по MSP430 (8.10.8):

| Режим | Последовательность | Шагов на оборот | Момент |
|---|---|---|---|
| Одна фаза (*wave*) | `A+`, `B+`, `A−`, `B−` | 200 | меньше: включена одна обмотка |
| Две фазы (*full step*) | `A+B+`, `A−B+`, `A−B−`, `A+B−` | 200 | полный |
| Полушаг (*half step*) | восемь состояний: чередование одной и двух фаз | 400 | неровный: то одна, то две обмотки |

Программа держит индекс в таблице. Шаг вперёд — индекс `+1`, назад — `−1`, по кругу. Скорость задаёт таймер: чем чаще шаги, тем быстрее вращение.

```c
#include <stdio.h>
#include <stdint.h>

/* bit 0 = A+, 1 = A-, 2 = B+, 3 = B- */
static const uint8_t half_step[8] = { 0x1u, 0x5u, 0x4u, 0x6u, 0x2u, 0xAu, 0x8u, 0x9u };

static unsigned index_;                 /* position in the table */
static long position;                   /* half-steps from home */

static void coils_write(uint8_t v)      /* on a board: GPIO->OUT = ... */
{
    printf("%4ld  A%c%c B%c%c\n", position,
           (v & 0x1u) ? '+' : ' ', (v & 0x2u) ? '-' : ' ',
           (v & 0x4u) ? '+' : ' ', (v & 0x8u) ? '-' : ' ');
}

/* One half-step; dir is +1 or -1. Called from the timer interrupt. */
static void step(int dir)
{
    index_ = (index_ + (dir > 0 ? 1u : 7u)) & 7u;      /* +1 or -1 modulo 8 */
    position += dir;
    coils_write(half_step[index_]);
}

int main(void)
{
    coils_write(half_step[index_]);
    for (int i = 0; i < 5; i++) {
        step(+1);
    }
    for (int i = 0; i < 3; i++) {
        step(-1);
    }
    return 0;
}
```

Индекс `−1` по модулю 8 записан как `+7`: беззнаковое `index_ - 1` при нуле дало бы `UINT_MAX`, а `& 7` всё равно дало бы 7, но так намерение видно сразу. Обратите внимание: при полушаге обмотка `A` проходит `+`, ничего, `−`, ничего — ток в ней меняет знак, поэтому нужен мост, а не просто ключ.

## Пропуск шагов и разгон

Ротор с нагрузкой не может мгновенно разогнаться. Если сразу подать шаги с большой частотой, ротор не успеет за полем, начнёт дрожать на месте или проскочит шаги — и программа перестанет знать положение, ведь датчика нет. Поэтому скорость меняют по **трапеции**: разгон с постоянным ускорением, движение с постоянной скоростью, торможение.

При постоянном ускорении задержка между шагами должна уменьшаться как `1/√n`. Квадратный корень в прерывании дорог; Остин (2005) вывел приближение, где новая задержка получается из прошлой одним делением:

```
c[n] = c[n-1] - 2 * c[n-1] / (4n + 1)
```

Первую задержку `c[0]` выбирают по нужному ускорению. По Остину её берут примерно в 0,68 раза от точного значения, иначе первый шаг выходит слишком длинным по сравнению с остальными.

```c
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t c = 20000u;                /* the first delay, us */
    uint32_t total = 0u;

    for (uint32_t n = 1u; n <= 12u; n++) {
        printf("step %2lu: %5lu us  (%4lu steps/s)\n", (unsigned long)(n - 1u),
               (unsigned long)c, (unsigned long)(1000000u / c));
        total += c;
        c -= 2u * c / (4u * n + 1u);    /* the next delay */
    }
    printf("12 steps in %lu us\n", (unsigned long)total);
    return 0;
}
```

Скорость растёт быстро вначале и всё медленнее потом — это и есть постоянное ускорение, если смотреть на время, а не на номер шага. Когда задержка дошла до минимальной (максимальная скорость), её перестают уменьшать. Торможение — та же таблица задержек в обратном порядке. Если путь короткий и до максимальной скорости разогнаться не успеваем, профиль получается **треугольником**: половину пути разгон, половину торможение. Это упражнение E6-8.

## Удержание, ноль и драйверы

- **Удержание.** Когда двигатель стоит под током, он держит положение с полным моментом, но греется. Если нагрузка не сдвинет вал, обмотки выключают или снижают ток.
- **Ноль.** После включения программа не знает, где вал. Двигатель медленно ведут к концевику, пока тот не сработает, и называют это место нулём (White, гл. 14, *home sensor*).
- **Драйверы.** Готовые драйверы (A4988, DRV8825 и подобные) делают коммутацию сами и ограничивают ток. У них два входа: `DIR` — направление и `STEP` — импульс на шаг. Многие умеют **микрошаг**: ток в обмотках меняется ступенями по синусу, и шаг делится на 8–256 частей. Программе остаётся то же самое: считать шаги и выдерживать задержки между импульсами.

> [!WARNING]
> Ток обмотки в сотни миллиампер вывод микроконтроллера не выдержит: обмотки включают только через мост или драйвер. При выключении ключа обмотка даёт выброс напряжения, поэтому в мосте нужны защитные диоды.

```quiz
? Как программа знает положение вала шагового двигателя без датчика?
+ считает выданные шаги от известного нуля
- по току в обмотках
- по таблице коммутации

? Чем полушаг отличается от режима двух фаз?
+ состояний вдвое больше, одна и две включённые обмотки чередуются, шаг вдвое меньше
- обмотки включаются вполсилы
- двигатель вращается вдвое быстрее

? Почему шаговый двигатель разгоняют постепенно?
+ ротор с нагрузкой не успевает за полем и пропускает шаги
- чтобы не перегреть микроконтроллер
- так требует таблица коммутации

? Как в формуле Остина меняется задержка между шагами?
+ из прошлой задержки вычитается её доля 2/(4n+1)
- задержка уменьшается на постоянную величину
- задержка вычисляется через квадратный корень на каждом шаге
```

## Упражнения

````task
id: emb-ex-6-7
title: Упражнение E6-7. Позиционер
---
Двигатель в режиме полушага, после включения он стоит в нуле с индексом таблицы 0. Ввод: целевые положения в полушагах, по одному числу. Допустимый ход — от 0 до 400.

Для каждой цели:

- если цель вне 0…400 — печатается `rejected X`, двигатель стоит;
- иначе двигатель шагает к цели по одному полушагу; после каждого шага `coils_write` печатает положение и обмотки (функция уже написана); в конце — `at P`. Если двигатель уже в цели, печатается только `at P`.

После всех целей обмотки выключаются: `coils_write(0)` и строка `off`.
---starter
#include <stdio.h>
#include <stdint.h>

static const uint8_t half_step[8] = { 0x1u, 0x5u, 0x4u, 0x6u, 0x2u, 0xAu, 0x8u, 0x9u };

static unsigned index_;
static long position;

static void coils_write(uint8_t v)
{
    printf("%4ld  A%c%c B%c%c\n", position,
           (v & 0x1u) ? '+' : ' ', (v & 0x2u) ? '-' : ' ',
           (v & 0x4u) ? '+' : ' ', (v & 0x8u) ? '-' : ' ');
}

/* Moves to `target` half-steps, printing every step. */
static void move_to(long target)
{
    (void)target;                       /* your code */
}

int main(void)
{
    long target;

    while (scanf("%ld", &target) == 1) {
        move_to(target);
    }
    coils_write(0u);
    printf("off\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static const uint8_t half_step[8] = { 0x1u, 0x5u, 0x4u, 0x6u, 0x2u, 0xAu, 0x8u, 0x9u };

static unsigned index_;
static long position;

static void coils_write(uint8_t v)
{
    printf("%4ld  A%c%c B%c%c\n", position,
           (v & 0x1u) ? '+' : ' ', (v & 0x2u) ? '-' : ' ',
           (v & 0x4u) ? '+' : ' ', (v & 0x8u) ? '-' : ' ');
}

/* One half-step in direction dir (+1 or -1). */
static void step(int dir)
{
    index_ = (index_ + (dir > 0 ? 1u : 7u)) & 7u;
    position += dir;
    coils_write(half_step[index_]);
}

/* Moves to `target` half-steps, printing every step. */
static void move_to(long target)
{
    if (target < 0 || target > 400) {
        printf("rejected %ld\n", target);
        return;
    }
    while (position != target) {
        step(target > position ? +1 : -1);
    }
    printf("at %ld\n", position);
}

int main(void)
{
    long target;

    while (scanf("%ld", &target) == 1) {
        move_to(target);
    }
    coils_write(0u);
    printf("off\n");
    return 0;
}
---rules
require /half_step\s*\[/ Take the coil states from the half_step table
---tests
stdin: 3 1
stdout:
   1  A+  B+
   2  A   B+
   3  A - B+
at 3
   2  A   B+
   1  A+  B+
at 1
   1  A   B
off
===
stdin: 0 -5 9 401 9 7
stdout:
at 0
rejected -5
   1  A+  B+
   2  A   B+
   3  A - B+
   4  A - B
   5  A - B -
   6  A   B -
   7  A+  B -
   8  A+  B
   9  A+  B+
at 9
rejected 401
at 9
   8  A+  B
   7  A+  B -
at 7
   7  A   B
off
---hint
Пока `position != target`, делайте шаг в сторону цели: индекс `+1` или `+7` по модулю 8 (`& 7`), `position` плюс или минус один, `coils_write(half_step[index_])`. Проверку диапазона сделайте до движения.
````

````task
id: emb-ex-6-8
title: Упражнение E6-8. Профиль скорости
---
Ввод: `N c0 cmin` — число шагов (1…200), первая и минимальная задержки в микросекундах (`c0 ≥ cmin`).

Постройте задержки всех `N` шагов:

1. **Разгон**: `d[0] = c0`, следующая `c = d[n−1] − 2·d[n−1] / (4n + 1)` (целочисленно). Разгон продолжается, пока новая `c` не меньше `cmin` и число шагов разгона `A` меньше `N / 2` (целочисленно). Если очередная `c` меньше `cmin`, скорость достигнута.
2. **Движение**: `N − 2A` шагов с задержкой `cmin`, если скорость достигнута, иначе с последней задержкой разгона (или с `c0`, если `A = 0`).
3. **Торможение**: задержки разгона в обратном порядке.

Печатайте все задержки через пробел, затем строку `accel A, cruise C, total T us`.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAX_STEPS 200u

int main(void)
{
    unsigned long n, c0, cmin;
    unsigned long delay[MAX_STEPS];

    if (scanf("%lu %lu %lu", &n, &c0, &cmin) != 3 || n == 0u || n > MAX_STEPS || c0 < cmin) {
        return 1;
    }
    (void)delay;                        /* your code */
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAX_STEPS 200u

int main(void)
{
    unsigned long n, c0, cmin;
    unsigned long delay[MAX_STEPS];
    unsigned long accel = 0u, cruise_delay, total = 0u;
    int reached = 0;

    if (scanf("%lu %lu %lu", &n, &c0, &cmin) != 3 || n == 0u || n > MAX_STEPS || c0 < cmin) {
        return 1;
    }
    /* the ramp: Austin's approximation of constant acceleration */
    if (n / 2u > 0u) {
        delay[0] = c0;
        accel = 1u;
        while (accel < n / 2u) {
            unsigned long prev = delay[accel - 1u];
            unsigned long c = prev - 2u * prev / (4u * accel + 1u);

            if (c < cmin) {
                reached = 1;
                break;
            }
            delay[accel] = c;
            accel++;
        }
    }
    cruise_delay = accel == 0u ? c0 : reached ? cmin : delay[accel - 1u];
    for (unsigned long i = accel; i < n - accel; i++) {
        delay[i] = cruise_delay;
    }
    for (unsigned long i = 0u; i < accel; i++) {
        delay[n - 1u - i] = delay[i];   /* braking mirrors the ramp */
    }
    for (unsigned long i = 0u; i < n; i++) {
        printf(i == 0u ? "%lu" : " %lu", delay[i]);
        total += delay[i];
    }
    printf("\naccel %lu, cruise %lu, total %lu us\n", accel, n - 2u * accel, total);
    return 0;
}
---tests
stdin: 20 10000 3000
stdout:
10000 6000 4667 3949 3485 3154 3000 3000 3000 3000 3000 3000 3000 3000 3154 3485 3949 4667 6000 10000
accel 6, cruise 8, total 86510 us
===
stdin: 8 10000 1000
stdout:
10000 6000 4667 3949 3949 4667 6000 10000
accel 4, cruise 0, total 49232 us
===
stdin: 1 5000 1000
stdout:
5000
accel 0, cruise 1, total 5000 us
===
stdin: 5 4000 4000
stdout:
4000 4000 4000 4000 4000
accel 1, cruise 3, total 20000 us
---hint
Заполняйте `delay[]` в три приёма: разгон от индекса 0, середину — одинаковой задержкой, торможение — копией разгона с конца массива (`delay[n − 1 − i] = delay[i]`). Номер в формуле — номер вычисляемого шага: для `d[1]` это `4·1 + 1 = 5`.
````
