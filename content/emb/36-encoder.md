---
id: emb-6-3
title: Квадратурный энкодер
summary: Два сигнала со сдвигом на четверть периода, код Грея, таблица переходов на 16 элементов, направление и ошибки, частота опроса, щелчки ручки и ускорение, аппаратный счётчик энкодера.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 14 «Motors and Movement» (Position Encoding); Jiménez M., Palomera R., Couvertier I. «Introduction to Embedded Systems Using Microcontrollers and the MSP430» (2014), гл. 8 «External World Interfaces»
---

Энкодер стоит на ручке громкости, на валу двигателя, в колёсике мыши. Инкрементный энкодер не знает, где вал находится; он сообщает, **на сколько шагов и в какую сторону** вал повернулся. Абсолютное положение программа считает сама от «дома» — концевика или метки нуля (White, гл. 14).

## Два сигнала со сдвигом

У энкодера два выхода, `A` и `B`. При вращении каждый даёт меандр, но `B` сдвинут на четверть периода. Если записать состояние двумя битами `AB`, при вращении в одну сторону они идут так:

```
A  ___|‾‾‾‾‾‾‾|_______|‾‾‾‾‾‾‾|___
B  _______|‾‾‾‾‾‾‾|_______|‾‾‾‾‾‾‾|

AB   00  10  11  01  00  10  11  01     clockwise: 0 -> 2 -> 3 -> 1 -> 0
                                       backwards: 0 -> 1 -> 3 -> 2 -> 0
```

Соседние состояния отличаются **одним битом** — это код Грея. Поэтому:

- по паре «было — стало» видно направление;
- если изменились **оба** бита, программа пропустила состояние и не знает, куда повернулся вал. Это ошибка;
- дребезг одного контакта даёт `+1`, `−1`, `+1`, `−1`… и сам себя компенсирует.

## Таблица переходов

Номер перехода — `было · 4 + стало`, от 0 до 15. Для каждого номера в таблице записан шаг: `+1`, `−1`, `0` или признак ошибки. Ни одного `if` о направлении:

```c
#include <stdio.h>
#include <stdint.h>

#define BAD 2                           /* both bits changed: a state was missed */

/* index = previous * 4 + current, state = A * 2 + B */
static const int8_t step_table[16] = {
     0, -1,  1, BAD,                    /* from 00 */
     1,  0, BAD, -1,                    /* from 01 */
    -1, BAD, 0,  1,                     /* from 10 */
    BAD, 1, -1,  0,                     /* from 11 */
};

static uint8_t previous;
static int32_t position;
static uint32_t errors;

/* Feeds one sample of the A and B lines. */
static void encoder_sample(uint8_t a, uint8_t b)
{
    uint8_t current = (uint8_t)((a << 1) | b);
    int8_t step = step_table[(previous << 2) | current];

    if (step == BAD) {
        errors++;                       /* direction unknown: count nothing */
    } else {
        position += step;
    }
    previous = current;
}

/* Feeds a string of states '0'..'3'. */
static void feed(const char *name, const char *states)
{
    position = 0;
    errors = 0u;
    previous = (uint8_t)(states[0] - '0');
    for (const char *s = states + 1; *s != '\0'; s++) {
        unsigned v = (unsigned)(*s - '0');

        encoder_sample((uint8_t)(v >> 1), (uint8_t)(v & 1u));
    }
    printf("%-10s position %3ld, errors %lu\n", name, (long)position, (unsigned long)errors);
}

int main(void)
{
    feed("forward", "023102310");          /* two full periods clockwise */
    feed("backward", "01320");
    feed("bounce", "020202310");           /* contact A bounces at the start */
    feed("missed", "0310");                /* 0 -> 3 skips a state */
    return 0;
}
```

Полный период — 4 перехода, поэтому два периода вперёд дают `position 8`. Дребезг в начале строки `bounce` дважды прибавил и отнял единицу, и в итоге получился ровно один период вперёд — `position 4`. Переход `0 → 3` из строки `missed` — ошибка: программа опрашивала линии слишком редко.

## Как часто опрашивать

Программа должна увидеть **каждое** состояние, иначе появятся ошибки. Если вал делает `R` оборотов в секунду, а у диска `P` периодов на оборот, переходов в секунду `4 · P · R`. Опрашивать нужно чаще, с запасом на дребезг:

| Устройство | Периодов на оборот | Скорость | Переходов в секунду | Чем читать |
|---|---|---|---|---|
| Ручка с щелчками | 20 | 2 оборота/с от руки | 160 | таймер 1 кГц в программе |
| Колёсико мыши | 24 | 5 оборотов/с | 480 | таймер 1–2 кГц |
| Энкодер на валу двигателя | 500 | 50 оборотов/с | 100 000 | аппаратный счётчик |

Прерывание на каждый фронт `A` и `B` кажется экономнее опроса, но дребезг механического энкодера даёт пачки прерываний по нескольку микросекунд. Для ручек проще и надёжнее опрос по таймеру. Для двигателя программа не успеет ни так, ни так: у многих микроконтроллеров у таймера есть **режим энкодера**. Счётчик сам считает переходы `A` и `B` вверх или вниз, а программа только читает его регистр.

## Щелчки ручки

У механической ручки есть **фиксации**: на каждый щелчок приходится полный период, 4 перехода, и в покое ручка стоит в одном состоянии — обычно `11`, когда оба контакта разомкнуты и подтяжки дают единицы. Делить `position` на 4 плохо: дребезг около фиксации даст лишний щелчок, если позиция колеблется около кратного 4. Надёжнее накапливать шаги и засчитывать щелчок, только когда ручка **вернулась в состояние покоя**, а накоплено хотя бы два шага в одну сторону. Это упражнение E6-5.

```quiz
? Почему по двум сигналам энкодера видно направление вращения?
+ сигнал B сдвинут на четверть периода, и порядок состояний в разные стороны разный
- у энкодера есть третий провод направления
- по длительности импульсов

? Что значит переход, в котором изменились оба бита AB?
+ программа пропустила состояние, направление неизвестно
- вал повернулся на два шага вперёд
- вал остановился

? Почему дребезг одного контакта не портит счёт по таблице переходов?
+ дребезг даёт пары +1 и −1, которые компенсируют друг друга
- таблица пропускает быстрые изменения
- контакты энкодера не дребезжат

? Чем читать энкодер на валу двигателя на 100 000 переходов в секунду?
+ аппаратным счётчиком таймера в режиме энкодера
- опросом в главном цикле
- прерыванием на каждый фронт
```

## Упражнения

````task
id: emb-ex-6-5
title: Упражнение E6-5. Ручка со щелчками
---
Линии ручки опрашиваются раз в миллисекунду. Ввод: строка состояний `AB` (символы `0`…`3`, до 200 символов), первый символ — состояние на тике 0. Ручка в покое стоит в состоянии `3`.

Напишите обработку отсчёта:

1. Шаг перехода берётся из `step_table`; ошибочный переход увеличивает счётчик ошибок и обнуляет накопленные шаги.
2. Шаги накапливаются в `acc`. Когда ручка приходит в состояние покоя `3`: если `acc ≥ 2` — щелчок вперёд, если `acc ≤ −2` — щелчок назад; в обоих случаях и при `|acc| < 2` накопленное обнуляется.
3. Значение `value` начинается с 5 и меняется на ±1 за щелчок, но не выходит за 0…9. На каждый щелчок печатается `T: cw V` или `T: ccw V` (`T` — тик, `V` — новое значение), даже если значение упёрлось в границу.

В конце печатается `errors N`.
---starter
#include <stdio.h>
#include <stdint.h>

#define BAD 2

static const int8_t step_table[16] = {
     0, -1,  1, BAD,
     1,  0, BAD, -1,
    -1, BAD, 0,  1,
    BAD, 1, -1,  0,
};

#define REST 3u

static uint8_t previous = REST;
static int acc;
static int value = 5;
static unsigned errors;

/* Handles the state sampled at tick t. */
static void sample(unsigned t, uint8_t current)
{
    (void)t;
    previous = current;                 /* your code */
}

int main(void)
{
    char line[256];

    if (scanf("%255s", line) != 1) {
        return 1;
    }
    previous = (uint8_t)(line[0] - '0');
    for (unsigned t = 1u; line[t] != '\0'; t++) {
        sample(t, (uint8_t)(line[t] - '0'));
    }
    printf("errors %u\n", errors);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define BAD 2

static const int8_t step_table[16] = {
     0, -1,  1, BAD,
     1,  0, BAD, -1,
    -1, BAD, 0,  1,
    BAD, 1, -1,  0,
};

#define REST 3u

static uint8_t previous = REST;
static int acc;
static int value = 5;
static unsigned errors;

/* Handles the state sampled at tick t. */
static void sample(unsigned t, uint8_t current)
{
    int8_t step = step_table[(previous << 2) | current];

    previous = current;
    if (step == BAD) {
        errors++;
        acc = 0;
        return;
    }
    acc += step;
    if (current != REST) {
        return;
    }
    if (acc >= 2) {
        value = value < 9 ? value + 1 : 9;
        printf("%u: cw %d\n", t, value);
    } else if (acc <= -2) {
        value = value > 0 ? value - 1 : 0;
        printf("%u: ccw %d\n", t, value);
    }
    acc = 0;
}

int main(void)
{
    char line[256];

    if (scanf("%255s", line) != 1) {
        return 1;
    }
    previous = (uint8_t)(line[0] - '0');
    for (unsigned t = 1u; line[t] != '\0'; t++) {
        sample(t, (uint8_t)(line[t] - '0'));
    }
    printf("errors %u\n", errors);
    return 0;
}
---rules
require /step_table\s*\[/ Take the step from step_table
---tests
stdin: 3310233102331023
stdout:
5: cw 6
10: cw 7
15: cw 8
errors 0
===
stdin: 33132013233201323
stdout:
7: ccw 4
14: ccw 3
errors 0
===
stdin: 3131310233131023102310231023102310231
stdout:
8: cw 6
15: cw 7
19: cw 8
23: cw 9
27: cw 9
31: cw 9
35: cw 9
errors 0
===
stdin: 3302313210233
stdout:
4: cw 6
11: cw 7
errors 2
---hint
Сначала шаг по таблице и `previous = current`. Ошибка — счётчик ошибок, `acc = 0`, выход. Иначе `acc += step`; если состояние не `3`, больше ничего. В состоянии `3` сравните `acc` с ±2, измените `value` с ограничением, напечатайте и обнулите `acc`.
````

````task
id: emb-ex-6-6
title: Упражнение E6-6. Ускорение ручки
---
Чтобы ручкой можно было быстро пройти от 0 до 1000, шаг зависит от скорости вращения. Ввод: щелчки по одному на строке, `t d`, где `t` — время в миллисекундах (растёт), `d` — `1` или `-1`.

Шаг щелчка зависит от интервала с прошлым щелчком **в ту же сторону**:

| Интервал | Шаг |
|---|---|
| меньше 40 мс | 25 |
| от 40 до 99 мс | 5 |
| 100 мс и больше, первый щелчок или смена направления | 1 |

Значение начинается с 0 и ограничено 0…1000. После каждого щелчка печатайте `t: value (step s)`.
---starter
#include <stdio.h>
#include <stdint.h>

static int value;

/* Returns the step for a click in direction d at time t (ms). */
static int click_step(unsigned long t, int d)
{
    (void)t;
    (void)d;
    return 1;                           /* your code */
}

int main(void)
{
    unsigned long t;
    int d;

    while (scanf("%lu %d", &t, &d) == 2) {
        int step = click_step(t, d);

        value += d * step;
        if (value < 0) {
            value = 0;
        }
        if (value > 1000) {
            value = 1000;
        }
        printf("%lu: %d (step %d)\n", t, value, step);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static int value;

static unsigned long last_time;
static int last_dir;                    /* 0 = no click yet */

/* Returns the step for a click in direction d at time t (ms). */
static int click_step(unsigned long t, int d)
{
    int step = 1;

    if (d == last_dir) {
        unsigned long gap = t - last_time;

        if (gap < 40u) {
            step = 25;
        } else if (gap < 100u) {
            step = 5;
        }
    }
    last_time = t;
    last_dir = d;
    return step;
}

int main(void)
{
    unsigned long t;
    int d;

    while (scanf("%lu %d", &t, &d) == 2) {
        int step = click_step(t, d);

        value += d * step;
        if (value < 0) {
            value = 0;
        }
        if (value > 1000) {
            value = 1000;
        }
        printf("%lu: %d (step %d)\n", t, value, step);
    }
    return 0;
}
---tests
stdin: 0 1 200 1 260 1 290 1 310 1 500 1
stdout:
0: 1 (step 1)
200: 2 (step 1)
260: 7 (step 5)
290: 32 (step 25)
310: 57 (step 25)
500: 58 (step 1)
===
stdin: 0 1 30 1 60 1 80 -1 100 -1 130 -1 300 -1
stdout:
0: 1 (step 1)
30: 26 (step 25)
60: 51 (step 25)
80: 50 (step 1)
100: 25 (step 25)
130: 0 (step 25)
300: 0 (step 1)
===
stdin: 0 -1 1000 1 1020 1 1040 1 1060 1
stdout:
0: 0 (step 1)
1000: 1 (step 1)
1020: 26 (step 25)
1040: 51 (step 25)
1060: 76 (step 25)
---hint
Запомните время и направление прошлого щелчка в `static` переменных. Если направление то же — разница времени выбирает шаг 25, 5 или 1; иначе шаг 1. В конце обновите запомненные значения.
````
