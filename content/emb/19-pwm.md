---
id: emb-4-1
title: ШИМ
summary: Широтно-импульсная модуляция, период и скважность, таймер со счётчиком и регистром сравнения, выбор делителя и разрешение, теневой регистр и рывки, программный ШИМ, плавный пуск двигателя и мёртвая зона, светодиод и нелинейность глаза, сервопривод.
sources: Ward H. «Intermediate C Programming for the PIC Microcontroller» (2020), гл. 4 («Creating a Square Wave»: Pulse Width Modulation, The Mark Time or Duty Cycle, Setting the Speed of a DC Motor) и гл. 5 («DC Motors»: The Servo Motor); Тарасов А. «Си для встраиваемых систем» (2019), «Таблица поиска»
---

## Зачем

Вывод микроконтроллера умеет только «0» и «1». Чтобы светодиод горел вполсилы, а двигатель крутился медленнее, вывод быстро **переключают**: часть периода — 1, остальное — 0. Лампа, обмотка двигателя и глаз сглаживают импульсы и чувствуют **среднее** значение. Это и есть широтно-импульсная модуляция (ШИМ, *PWM*).

- **Период** `T` — время одного цикла; частота `f = 1 / T`.
- **Скважность** (*duty cycle*) — доля периода, когда на выходе 1: 0 % — всегда 0, 100 % — всегда 1.

При питании 12 В и скважности 25 % двигатель получает в среднем 3 В. Транзистор при этом либо полностью открыт, либо закрыт и почти не греется — поэтому ШИМ и выгоднее, чем гасить лишнее напряжение на резисторе.

## Таймер со сравнением

Программно дёргать вывод не нужно: это делает таймер. Счётчик идёт от 0 до `PERIOD − 1` и начинает заново; пока он меньше значения в **регистре сравнения**, выход равен 1:

```c
#include <stdio.h>
#include <stdint.h>

#define PERIOD 10u                      /* the counter runs 0..PERIOD-1 */

/* The level of the output for one value of the counter. */
static char pwm_level(uint32_t count, uint32_t compare)
{
    return (count < compare) ? '#' : '_';
}

int main(void)
{
    static const uint32_t compares[] = { 0u, 2u, 5u, 8u, 10u };

    for (uint32_t k = 0u; k < 5u; k++) {
        printf("compare %2u, duty %3u%%: ", (unsigned)compares[k], (unsigned)((compares[k] * 100u) / PERIOD));
        for (uint32_t t = 0u; t < (3u * PERIOD); t++) {
            putchar(pwm_level(t % PERIOD, compares[k]));
        }
        putchar('\n');
    }
    return 0;
}
```

Скважность — это `compare / PERIOD`. Значение 0 даёт постоянный 0, значение `PERIOD` — постоянную 1. Значит, ступеней у скважности `PERIOD + 1`.

## Делитель и разрешение

Счётчик таймера тактируется от частоты процессора через **делитель** (*prescaler*). Частота ШИМ:

```text
f_pwm = f_clock / (prescaler * PERIOD)
```

`PERIOD` у 16-битного таймера — не больше 65 536. Чем больше `PERIOD`, тем мельче ступень скважности, поэтому делитель берут **наименьший**, при котором период помещается в регистр:

```c
#include <stdio.h>
#include <stdint.h>

#define CLOCK_HZ   16000000u            /* the timer clock */
#define PERIOD_MAX 65536u               /* a 16-bit timer */

/* Prints the smallest prescaler, the period and the resulting frequency for the wanted one. */
static void pwm_setup(uint32_t freq)
{
    uint32_t ticks = CLOCK_HZ / freq;                             /* timer ticks per PWM period at prescaler 1 */
    uint32_t prescaler = (ticks + PERIOD_MAX - 1u) / PERIOD_MAX;  /* rounded up: the period must fit */
    uint32_t period = ((CLOCK_HZ / prescaler) + (freq / 2u)) / freq;

    printf("%6u Hz: prescaler %2u, period %5u, real %6u Hz\n", (unsigned)freq, (unsigned)prescaler,
           (unsigned)period, (unsigned)(CLOCK_HZ / (prescaler * period)));
}

int main(void)
{
    pwm_setup(50u);
    pwm_setup(1000u);
    pwm_setup(20000u);
    pwm_setup(400000u);
    return 0;
}
```

При 400 кГц у скважности всего 40 ступеней — шаг 2,5 %. Частота и точность спорят друг с другом.

Как выбирают частоту:

| Нагрузка | Частота | Почему |
|---|---|---|
| светодиод | от 200 Гц до нескольких кГц | ниже глаз замечает мерцание, особенно краем зрения и на видео |
| двигатель постоянного тока | около 20 кГц | ниже слышен писк обмотки |
| сервопривод | 50 Гц | так задано в его описании |
| нагреватель | доли герца | инерция огромна, а реле не любит частых включений |

## Теневой регистр

Скважность меняют на ходу, и тут есть ловушка. Пусть счётчик уже прошёл значение сравнения 2, выход стал 0, и программа пишет новое значение 6. Счётчик ещё меньше 6 — выход снова станет 1, и в одном периоде получится **два** импульса.

Поэтому у таймеров есть **теневой регистр** (*preload*, *shadow register*): программа пишет в него, а в рабочий регистр значение попадает только в начале следующего периода.

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define PERIOD 8u

/* Prints three periods; at tick 4 the program asks for compare 6 instead of 2. */
static void run(bool preload)
{
    uint32_t active = 2u, shadow = 2u;

    printf("%s", preload ? "preload: " : "direct:  ");
    for (uint32_t t = 0u; t < (3u * PERIOD); t++) {
        uint32_t count = t % PERIOD;

        if (t == 4u) {
            shadow = 6u;                    /* the program writes the new value */
            if (!preload) {
                active = shadow;            /* takes effect at once */
            }
        }
        if (preload && (count == 0u)) {
            active = shadow;                /* the hardware copies it at the period start */
        }
        putchar((count < active) ? '#' : '_');
    }
    putchar('\n');
}

int main(void)
{
    run(false);
    run(true);
    return 0;
}
```

Для светодиода лишний импульс незаметен, а у двигателя или импульсного источника питания он даёт рывок тока. Если в регистре таймера есть бит *preload enable* — его включают.

## Программный ШИМ

Аппаратных каналов ШИМ всегда мало. Медленный ШИМ (светодиоды, нагреватели) делают программно: в прерывании таймера считают такты периода и сравнивают с заданной скважностью для каждого вывода. Работает тот же приём, что у таймера: новую скважность берут только в начале периода. Цена — прерывание на **каждый** такт: при 100 ступенях и 200 Гц это 20 000 прерываний в секунду.

## Двигатель

Двигатель постоянного тока подключают через **мост** из четырёх ключей (*H-bridge*): одна пара включает ток в одну сторону, другая — в обратную. Два ключа одной стороны моста нельзя открыть вместе — получится короткое замыкание питания. Поэтому при переключении делают паузу (*dead time*); у таймеров для моторов она настраивается в регистре.

Ещё две особенности:

- **Мёртвая зона**: при малой скважности двигатель не трогается с места, а только греется. Ниже порога скважность сразу делают нулевой, а при пуске сразу прыгают на порог.
- **Плавный пуск**: резкий скачок скважности даёт бросок тока и удар по механике. Скважность меняют не больше чем на шаг за такт — это ограничение скорости нарастания (*slew rate*).

## Светодиод и глаз

Глаз чувствует яркость нелинейно: переход от 0 до 10 % скважности кажется огромным, а от 80 до 100 % почти незаметен. Если регулятор яркости меняет скважность равномерно, вся регулировка оказывается в начале шкалы. Помогает **таблица** — уровень яркости переводится в скважность по кривой. Таблицу считают заранее, в прошивке остаётся `const`-массив:

```c
#include <stdio.h>
#include <stdint.h>

#define LEVELS 9u
#define PERIOD 255u

/* Brightness level -> compare value. Here a square law; a real table often uses the power 2.2. */
static uint32_t level_to_compare(uint32_t level)
{
    return (level * level * PERIOD) / ((LEVELS - 1u) * (LEVELS - 1u));
}

int main(void)
{
    for (uint32_t level = 0u; level < LEVELS; level++) {
        printf("level %u: linear %3u, square %3u\n", (unsigned)level,
               (unsigned)((level * PERIOD) / (LEVELS - 1u)), (unsigned)level_to_compare(level));
    }
    return 0;
}
```

## Сервопривод

Сервопривод ждёт импульсы с периодом 20 мс (50 Гц), а угол задаёт **длительность** импульса: около 1 мс — один край, 1,5 мс — середина, 2 мс — другой край. Если такт таймера 1 мкс, период равен 20 000, а значение сравнения — от 1000 до 2000:

```c norun
compare = 1000u + ((angle * 1000u) / 180u);     /* angle 0..180 degrees */
```

Точные границы у разных моделей свои; выход за них — упор и перегрев. Поэтому угол **ограничивают** до пересчёта.

```quiz
? Таймер ШИМ считает от 0 до 199, значение сравнения 50. Какая скважность в процентах?
= 25

? Частота таймера 16 МГц, делитель 1, нужно 20 кГц. Чему равен `PERIOD`?
= 800

? Зачем нужен теневой регистр сравнения?
+ новое значение начинает действовать с начала периода, без лишних импульсов
- чтобы сохранить старое значение после сброса
- чтобы ШИМ работал без тактирования

? Почему двигатель часто питают ШИМ около 20 кГц?
+ ниже слышен писк обмотки
- на этой частоте больше крутящий момент
- двигатель не умеет работать медленнее

? Что задаёт угол сервопривода?
+ длительность импульса
- частота импульсов
- напряжение питания
```

## Упражнения

````task
id: emb-ex-4-1
title: Упражнение E4-1. Программный ШИМ
---
Три канала программного ШИМ, период 8 тактов. Напишите две функции:

- `void pwm_set(uint32_t channel, uint32_t duty)` — запомнить новую скважность (0..8, больше 8 — считать 8; неверный канал — ничего не делать);
- `uint32_t pwm_tick(void)` — один такт: вернуть маску выходов (бит `n` — канал `n`).

Новая скважность начинает действовать только **с начала периода** (такт 0, 8, 16…). Если до начала периода запросов несколько, действует последний. Запрос, пришедший в первый такт периода, действует уже в нём.

Ввод: три начальные скважности, затем запросы `такт канал скважность`. Программа выводит 24 такта: строку на канал.
---starter
#include <stdio.h>
#include <stdint.h>

void pwm_set(uint32_t channel, uint32_t duty)
{
}

uint32_t pwm_tick(void)
{
    return 0u;
}

int main(void)
{
    unsigned d0, d1, d2, at[20], ch[20], duty[20];
    uint32_t outputs[24];
    int n = 0;

    if (scanf("%u %u %u", &d0, &d1, &d2) != 3) {
        return 1;
    }
    pwm_set(0u, d0);
    pwm_set(1u, d1);
    pwm_set(2u, d2);
    while (n < 20 && scanf("%u %u %u", &at[n], &ch[n], &duty[n]) == 3) {
        n++;
    }
    for (unsigned t = 0u; t < 24u; t++) {
        for (int i = 0; i < n; i++) {
            if (at[i] == t) {
                pwm_set(ch[i], duty[i]);
            }
        }
        outputs[t] = pwm_tick();
    }
    for (unsigned c = 0u; c < 3u; c++) {
        for (unsigned t = 0u; t < 24u; t++) {
            putchar(((outputs[t] >> c) & 1u) != 0u ? '#' : '_');
        }
        putchar('\n');
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define CHANNELS 3u
#define PERIOD   8u

static uint32_t active[CHANNELS];       /* what the outputs use now */
static uint32_t shadow[CHANNELS];       /* what the program asked for */
static uint32_t counter;                /* 0..PERIOD-1 */

void pwm_set(uint32_t channel, uint32_t duty)
{
    if (channel < CHANNELS) {
        shadow[channel] = (duty > PERIOD) ? PERIOD : duty;
    }
}

uint32_t pwm_tick(void)
{
    uint32_t outputs = 0u;

    if (counter == 0u) {
        for (uint32_t c = 0u; c < CHANNELS; c++) {
            active[c] = shadow[c];      /* a new period: take the requested values */
        }
    }
    for (uint32_t c = 0u; c < CHANNELS; c++) {
        if (counter < active[c]) {
            outputs |= 1u << c;
        }
    }
    counter = (counter + 1u) % PERIOD;
    return outputs;
}

int main(void)
{
    unsigned d0, d1, d2, at[20], ch[20], duty[20];
    uint32_t outputs[24];
    int n = 0;

    if (scanf("%u %u %u", &d0, &d1, &d2) != 3) {
        return 1;
    }
    pwm_set(0u, d0);
    pwm_set(1u, d1);
    pwm_set(2u, d2);
    while (n < 20 && scanf("%u %u %u", &at[n], &ch[n], &duty[n]) == 3) {
        n++;
    }
    for (unsigned t = 0u; t < 24u; t++) {
        for (int i = 0; i < n; i++) {
            if (at[i] == t) {
                pwm_set(ch[i], duty[i]);
            }
        }
        outputs[t] = pwm_tick();
    }
    for (unsigned c = 0u; c < 3u; c++) {
        for (unsigned t = 0u; t < 24u; t++) {
            putchar(((outputs[t] >> c) & 1u) != 0u ? '#' : '_');
        }
        putchar('\n');
    }
    return 0;
}
---tests
stdin: 2 4 8\n5 0 6\n12 1 0\n16 2 1
stdout:
##______######__######__
####____####____________
#################_______
===
stdin: 0 0 0\n0 1 3\n7 0 9\n7 0 5\n15 3 8
stdout:
________#####___#####___
###_____###_____###_____
________________________
===
stdin: 8 1 0
stdout:
########################
#_______#_______#_______
________________________
---hint
Храните два массива: заказанные значения и действующие. Копируйте заказанные в действующие, когда счётчик такта равен нулю, и только потом сравнивайте.
````

````task
id: emb-ex-4-2
title: Упражнение E4-2. Плавный пуск
---
Напишите `uint32_t motor_step(uint32_t target)` — её вызывают раз в миллисекунду с желаемой скважностью, она возвращает скважность для таймера (0..1000):

- `target` больше 1000 — считать 1000; от 1 до 199 — считать 200 (ниже двигатель не крутится);
- за один вызов скважность растёт или падает **не больше чем на 50**;
- пуск: если скважность была 0, а цель больше нуля, сразу ставится 200;
- остановка: скважность снижается шагами до 200, а со следующего вызова становится 0.

Ввод: пары `сколько_раз цель`. Программа печатает момент и скважность при каждом **изменении**.
---starter
#include <stdio.h>
#include <stdint.h>

uint32_t motor_step(uint32_t target)
{
    return target;
}

int main(void)
{
    unsigned count, target, now = 0u;
    uint32_t last = 0u;

    while (scanf("%u %u", &count, &target) == 2) {
        for (unsigned i = 0u; i < count; i++) {
            uint32_t duty = motor_step(target);

            if (duty != last) {
                printf("%u ms: %u\n", now, (unsigned)duty);
                last = duty;
            }
            now++;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define DUTY_MAX 1000u
#define DUTY_MIN 200u                   /* below it the motor does not turn */
#define STEP     50u                    /* the most change per call */

static uint32_t duty;

uint32_t motor_step(uint32_t target)
{
    uint32_t goal = target;

    if (goal > DUTY_MAX) {
        goal = DUTY_MAX;
    } else if ((goal > 0u) && (goal < DUTY_MIN)) {
        goal = DUTY_MIN;
    } else {
        /* zero or a usable value */
    }
    if (goal > duty) {
        if (duty == 0u) {
            duty = DUTY_MIN;            /* jump over the dead zone */
        } else {
            duty = ((goal - duty) > STEP) ? (duty + STEP) : goal;
        }
    } else if (goal < duty) {
        uint32_t floor = (goal == 0u) ? DUTY_MIN : goal;

        if (duty > floor) {
            duty = ((duty - floor) > STEP) ? (duty - STEP) : floor;
        } else {
            duty = 0u;                  /* at the threshold and asked to stop */
        }
    } else {
        /* already there */
    }
    return duty;
}

int main(void)
{
    unsigned count, target, now = 0u;
    uint32_t last = 0u;

    while (scanf("%u %u", &count, &target) == 2) {
        for (unsigned i = 0u; i < count; i++) {
            uint32_t duty = motor_step(target);

            if (duty != last) {
                printf("%u ms: %u\n", now, (unsigned)duty);
                last = duty;
            }
            now++;
        }
    }
    return 0;
}
---tests
stdin: 2 0 10 420 6 0
stdout:
2 ms: 200
3 ms: 250
4 ms: 300
5 ms: 350
6 ms: 400
7 ms: 420
12 ms: 370
13 ms: 320
14 ms: 270
15 ms: 220
16 ms: 200
17 ms: 0
===
stdin: 3 90 3 5000 20 5000 3 1000 8 300
stdout:
0 ms: 200
3 ms: 250
4 ms: 300
5 ms: 350
6 ms: 400
7 ms: 450
8 ms: 500
9 ms: 550
10 ms: 600
11 ms: 650
12 ms: 700
13 ms: 750
14 ms: 800
15 ms: 850
16 ms: 900
17 ms: 950
18 ms: 1000
29 ms: 950
30 ms: 900
31 ms: 850
32 ms: 800
33 ms: 750
34 ms: 700
35 ms: 650
36 ms: 600
===
stdin: 4 230 4 0
stdout:
0 ms: 200
1 ms: 230
4 ms: 200
5 ms: 0
---hint
Сначала приведите цель к допустимой (ограничение и мёртвая зона), потом сделайте один шаг к ней. При остановке нижняя граница шагов — 200, а не 0.
````
