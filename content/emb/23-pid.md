---
id: emb-4-5
title: ПИД-регулятор
summary: Обратная связь, уставка и ошибка, двухпозиционное регулирование, пропорциональная часть и статическая ошибка, интегральная часть, насыщение и накопление интеграла, производная по измерению, регулятор в целых числах с фиксированной точкой, постоянный шаг, безударный переход из ручного режима, настройка.
sources: «Design Patterns for Embedded Systems in C», гл. 5.1 («Oh Behave»: непрерывное поведение, цикл ПИД-регулирования); Тарасов А. «Си для встраиваемых систем» (2019), «Расчеты с фиксированной запятой»
---

## Обратная связь

Нужно держать температуру печи, скорость двигателя, давление. Регулятор каждый шаг сравнивает **измерение** с **уставкой** (желаемым значением) и по **ошибке** решает, какое воздействие подать — мощность нагревателя, скважность ШИМ (урок [ШИМ](#/l/emb-4-1)):

```text
setpoint -> (+) -> error -> controller -> output -> plant -> measurement
             ^-                                                   |
             +----------------------------------------------------+
```

Простейший регулятор — **двухпозиционный**: холодно — включить, жарко — выключить, с гистерезисом (урок [Датчики и АЦП](#/l/sensors-adc)). Так работают утюг и холодильник. Температура при этом всё время качается вокруг уставки. Если нужна точность и плавность, выход делают не «да/нет», а числом.

## Модель объекта

Чтобы видеть поведение регулятора, нужен объект. Здесь — нагреватель в комнате: температура в сотых долях градуса, мощность в тысячных долях от полной. Каждую секунду температура приближается к `ambient + 5 · power` на 1/20 разности. Полная мощность даёт +50 °C.

```c norun
#define AMBIENT 2000                    /* 20.00 degrees */

static int32_t plant(int32_t temp, int32_t power)       /* one second */
{
    return temp + (((power * 5) - (temp - AMBIENT)) / 20);
}
```

## Пропорциональная часть

Выход пропорционален ошибке: `u = Kp · e`. Далеко — греем сильно, близко — слабо. Коэффициент дробный, поэтому он хранится как число с фиксированной точкой: 256 означает 1,0 (урок [Эффективный код](#/l/emb-2-5)).

У одного П-регулятора есть **статическая ошибка**: чтобы держать печь горячей, нужна мощность, а мощность он выдаёт только при ненулевой ошибке. Чем больше `Kp`, тем ошибка меньше, но тем сильнее регулятор раскачивает объект.

## Интегральная часть

Интеграл копит ошибку со временем: пока она есть, выход растёт. Он и убирает статическую ошибку:

```c
#include <stdio.h>
#include <stdint.h>

#define AMBIENT  2000                   /* hundredths of a degree */
#define SETPOINT 4000
#define KP       128                    /* 0.5 in Q8 */
#define KI       8                      /* 8/256 per second */

static int32_t plant(int32_t temp, int32_t power)
{
    return temp + (((power * 5) - (temp - AMBIENT)) / 20);
}

static int32_t limit(int32_t v)
{
    return (v < 0) ? 0 : ((v > 1000) ? 1000 : v);
}

int main(void)
{
    int32_t temp_p = AMBIENT, temp_pi = AMBIENT, integral = 0;

    printf("  s      P     PI\n");
    for (int32_t s = 0; s <= 160; s++) {
        int32_t e_p = SETPOINT - temp_p;
        int32_t e_pi = SETPOINT - temp_pi;
        int32_t u_p = limit((KP * e_p) / 256);
        int32_t u_pi = limit(((KP * e_pi) / 256) + (integral / 256));

        integral += KI * e_pi;          /* see below why this is not quite right */
        if ((s % 20) == 0) {
            printf("%3d %6d %6d\n", (int)s, (int)temp_p, (int)temp_pi);
        }
        temp_p = plant(temp_p, u_p);
        temp_pi = plant(temp_pi, u_pi);
    }
    return 0;
}
```

П-регулятор останавливается около 34 °C, ПИ-регулятор доходит до 40 °C, немного проскочив.

## Насыщение и накопление

Выход ограничен: больше полной мощности не дать. Если уставка далеко, выход долго стоит на пределе, а интеграл всё копит и копит. Когда температура дошла до уставки, накопленный интеграл ещё долго держит мощность высокой — **перерегулирование** (*integrator windup*).

Защита: не копить интеграл, когда выход на пределе и ошибка толкает его **дальше** за предел.

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define AMBIENT  2000
#define SETPOINT 6000
#define KP       128
#define KI       8

static int32_t plant(int32_t temp, int32_t power)
{
    return temp + (((power * 5) - (temp - AMBIENT)) / 20);
}

/* Runs 300 seconds and prints the highest temperature. */
static void run(bool anti_windup)
{
    int32_t temp = AMBIENT, integral = 0, highest = AMBIENT;

    for (int32_t s = 0; s < 300; s++) {
        int32_t e = SETPOINT - temp;
        int32_t u = ((KP * e) / 256) + (integral / 256);
        int32_t out = (u < 0) ? 0 : ((u > 1000) ? 1000 : u);
        bool pushes_further = ((u > 1000) && (e > 0)) || ((u < 0) && (e < 0));

        if (!anti_windup || !pushes_further) {
            integral += KI * e;
        }
        temp = plant(temp, out);
        highest = (temp > highest) ? temp : highest;
    }
    printf("%s: highest %d, at the end %d\n", anti_windup ? "with protection" : "without        ",
           (int)highest, (int)temp);
}

int main(void)
{
    run(false);
    run(true);
    return 0;
}
```

Без защиты печь перегрелась на шесть с лишним градусов. Для печи это брак, для двигателя — удар по механике.

## Производная

Производная смотрит на **скорость** изменения: температура быстро растёт к уставке — пора убавить заранее. Она гасит качания, но у неё две беды:

- **Шум.** Разность двух соседних измерений шумит гораздо сильнее, чем сами измерения. Измерение перед этим фильтруют (урок [Датчики и АЦП](#/l/sensors-adc)), а для медленных объектов производную часто не берут вовсе — тогда это ПИ-регулятор.
- **Скачок уставки.** Если брать производную ошибки, при резкой смене уставки ошибка прыгает и выход получает удар (*derivative kick*). Поэтому берут производную **измерения** с обратным знаком: для объекта то же самое, а уставка в неё не входит.

## Регулятор целиком

```c norun
typedef struct {
    int32_t kp, ki, kd;                 /* Q8: 256 = 1.0 */
    int32_t out_min, out_max;
    int32_t integral;                   /* Q8 */
    int32_t last;                       /* the previous measurement */
} pid_ctrl_t;

/* One step. Must be called with a fixed period: ki and kd already include it. */
int32_t pid_step(pid_ctrl_t *c, int32_t setpoint, int32_t measurement)
{
    int32_t e = setpoint - measurement;
    int32_t d = (c->kd * (c->last - measurement)) / 256;    /* on the measurement: no kick */
    int32_t u = ((c->kp * e) / 256) + (c->integral / 256) + d;
    int32_t out = (u < c->out_min) ? c->out_min : ((u > c->out_max) ? c->out_max : u);

    if (!(((u > c->out_max) && (e > 0)) || ((u < c->out_min) && (e < 0)))) {
        c->integral += c->ki * e;       /* anti-windup: not while pushing past a limit */
    }
    c->last = measurement;
    return out;
}
```

Что важно в прошивке:

- **Постоянный шаг.** `ki` и `kd` уже включают период: интеграл — это сумма ошибки за шаги, производная — разность за шаг. Регулятор вызывают строго по таймеру (урок [Время и главный цикл](#/l/emb-2-6)), а не «когда получится».
- **Переполнение.** Произведение коэффициента на ошибку и сам интеграл оценивают по наибольшим значениям. Интеграл ограничивают и сам по себе.
- **Безударный переход.** Когда оператор переключает установку из ручного режима в автоматический, выход не должен прыгнуть. Пока режим ручной, регулятор подстраивает свой интеграл так, чтобы его выход совпадал с ручным.
- **Отказ датчика.** Регулятор, которому подсунули оборванный датчик (урок [Самопроверка](#/l/emb-3-4)), разгонит нагреватель до упора. Правдоподобие измерения проверяют **до** регулятора, а при отказе — безопасное состояние.

## Настройка

Обычный ручной порядок: начать с одной П-части и увеличивать `Kp`, пока объект не начнёт качаться, потом уменьшить вдвое; добавить И-часть, пока статическая ошибка не уйдёт достаточно быстро; Д-часть — только если качания мешают. Есть и формулы (метод Циглера — Никольса), но окончательно коэффициенты подбирают на настоящем объекте — или на его модели, как здесь.

```quiz
? Почему одному П-регулятору остаётся статическая ошибка?
+ выход есть только при ненулевой ошибке, а для удержания нужен выход
- он слишком медленный
- он не видит уставку

? Что убирает статическую ошибку?
+ интегральная часть
- производная часть
- увеличение периода

? Что такое накопление интеграла (windup)?
+ интеграл растёт, пока выход упёрся в предел, и потом даёт перерегулирование
- переполнение переменной при делении
- шум производной

? Зачем производную берут от измерения, а не от ошибки?
+ при скачке уставки выход не получает удара
- так меньше шум
- так быстрее считать

? `Kp` хранится в формате Q8. Какое число записать для коэффициента 1,5?
= 384
```

## Упражнения

````task
id: emb-ex-4-9
title: Упражнение E4-9. ПИ-регулятор с ограничением
---
Напишите `int32_t pi_step(pi_t *c, int32_t setpoint, int32_t measurement)`. Коэффициенты и интеграл — в формате Q8 (256 = 1,0). Шаг:

1. `e = setpoint − measurement`;
2. `u = kp·e/256 + integral/256` (каждое деление отдельно, как в Си, к нулю);
3. выход — `u`, ограниченное отрезком `[out_min, out_max]`;
4. если **не** (`u > out_max` и `e > 0`) и **не** (`u < out_min` и `e < 0`), то `integral += ki·e`;
5. вернуть выход.

Ввод: `kp ki out_min out_max`, затем пары `уставка измерение`. Вывод — выход на каждом шаге.
---starter
#include <stdio.h>
#include <stdint.h>

typedef struct {
    int32_t kp, ki, out_min, out_max;
    int32_t integral;
} pi_t;

int32_t pi_step(pi_t *c, int32_t setpoint, int32_t measurement)
{
    return 0;
}

int main(void)
{
    int kp, ki, lo, hi, sp, m;

    if (scanf("%d %d %d %d", &kp, &ki, &lo, &hi) != 4) {
        return 1;
    }
    pi_t c = { kp, ki, lo, hi, 0 };

    while (scanf("%d %d", &sp, &m) == 2) {
        printf("%d\n", (int)pi_step(&c, sp, m));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    int32_t kp, ki, out_min, out_max;
    int32_t integral;
} pi_t;

int32_t pi_step(pi_t *c, int32_t setpoint, int32_t measurement)
{
    int32_t e = setpoint - measurement;
    int32_t u = ((c->kp * e) / 256) + (c->integral / 256);
    int32_t out = u;
    bool pushes_up = (u > c->out_max) && (e > 0);
    bool pushes_down = (u < c->out_min) && (e < 0);

    if (out > c->out_max) {
        out = c->out_max;
    } else if (out < c->out_min) {
        out = c->out_min;
    } else {
        /* within the limits */
    }
    if (!pushes_up && !pushes_down) {
        c->integral += c->ki * e;
    }
    return out;
}

int main(void)
{
    int kp, ki, lo, hi, sp, m;

    if (scanf("%d %d %d %d", &kp, &ki, &lo, &hi) != 4) {
        return 1;
    }
    pi_t c = { kp, ki, lo, hi, 0 };

    while (scanf("%d %d", &sp, &m) == 2) {
        printf("%d\n", (int)pi_step(&c, sp, m));
    }
    return 0;
}
---tests
stdin: 256 64 0 1000\n100 0\n100 50\n100 80\n100 100\n100 100\n100 120
stdout:
100
75
57
42
42
22
===
stdin: 512 128 0 1000\n5000 0\n5000 0\n5000 4000\n5000 4900\n5000 5000\n5000 5100
stdout:
1000
1000
1000
200
50
0
===
stdin: 256 256 -100 100\n0 50\n0 50\n0 50\n0 -10\n0 0
stdout:
-50
-100
-100
-90
-90
---hint
Сначала посчитайте `u` по старому интегралу, потом ограничьте выход, и только потом решайте, менять ли интеграл. Для решения нужно именно неограниченное `u`.
````

````task
id: emb-ex-4-10
title: Упражнение E4-10. ПИД с ручным режимом
---
Регулятор работает в двух режимах. Коэффициенты и интеграл — Q8, деления — как в Си.

`int32_t pid_auto(pid_ctrl_t *c, int32_t sp, int32_t m)` — шаг автоматического режима:

1. `e = sp − m`, `p = kp·e/256`, `d = kd·(last − m)/256`, где `last` — измерение прошлого шага (у самого первого шага `last = m`);
2. `u = p + integral/256 + d`, выход — `u` в пределах `[0, 1000]`;
3. защита интеграла — как в прошлом упражнении: не копить, если `u > 1000` и `e > 0` или `u < 0` и `e < 0`; иначе `integral += ki·e`;
4. `last = m`.

`void pid_manual(pid_ctrl_t *c, int32_t sp, int32_t m, int32_t out)` — шаг ручного режима, выход задаёт оператор: `last = m`, а интеграл ставится так, чтобы при том же измерении автоматический шаг выдал `out` без Д-части: `integral = (out − kp·(sp − m)/256)·256`.

Ввод: `kp ki kd`, затем шаги `a sp m` (автомат) и `m sp m out` (ручной). Вывод — выход каждого шага.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    int32_t kp, ki, kd;
    int32_t integral, last;
    bool started;                       /* false until the first step */
} pid_ctrl_t;

int32_t pid_auto(pid_ctrl_t *c, int32_t sp, int32_t m)
{
    return 0;
}

void pid_manual(pid_ctrl_t *c, int32_t sp, int32_t m, int32_t out)
{
}

int main(void)
{
    int kp, ki, kd, sp, m, out;
    char mode;

    if (scanf("%d %d %d", &kp, &ki, &kd) != 3) {
        return 1;
    }
    pid_ctrl_t c = { kp, ki, kd, 0, 0, false };

    while (scanf(" %c %d %d", &mode, &sp, &m) == 3) {
        if (mode == 'm' && scanf("%d", &out) == 1) {
            pid_manual(&c, sp, m, out);
            printf("manual %d\n", out);
        } else {
            printf("auto %d\n", (int)pid_auto(&c, sp, m));
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    int32_t kp, ki, kd;
    int32_t integral, last;
    bool started;                       /* false until the first step */
} pid_ctrl_t;

#define OUT_MIN 0
#define OUT_MAX 1000

int32_t pid_auto(pid_ctrl_t *c, int32_t sp, int32_t m)
{
    if (!c->started) {
        c->last = m;                    /* no derivative on the very first step */
        c->started = true;
    }
    int32_t e = sp - m;
    int32_t d = (c->kd * (c->last - m)) / 256;
    int32_t u = ((c->kp * e) / 256) + (c->integral / 256) + d;
    int32_t out = (u < OUT_MIN) ? OUT_MIN : ((u > OUT_MAX) ? OUT_MAX : u);

    if (!(((u > OUT_MAX) && (e > 0)) || ((u < OUT_MIN) && (e < 0)))) {
        c->integral += c->ki * e;
    }
    c->last = m;
    return out;
}

void pid_manual(pid_ctrl_t *c, int32_t sp, int32_t m, int32_t out)
{
    c->integral = (out - ((c->kp * (sp - m)) / 256)) * 256;    /* the next auto step starts from out */
    c->last = m;
    c->started = true;
}

int main(void)
{
    int kp, ki, kd, sp, m, out;
    char mode;

    if (scanf("%d %d %d", &kp, &ki, &kd) != 3) {
        return 1;
    }
    pid_ctrl_t c = { kp, ki, kd, 0, 0, false };

    while (scanf(" %c %d %d", &mode, &sp, &m) == 3) {
        if (mode == 'm' && scanf("%d", &out) == 1) {
            pid_manual(&c, sp, m, out);
            printf("manual %d\n", out);
        } else {
            printf("auto %d\n", (int)pid_auto(&c, sp, m));
        }
    }
    return 0;
}
---tests
stdin: 256 32 512\na 500 400\na 500 420\na 500 450\na 800 460\na 800 520
stdout:
auto 100
auto 52
auto 12
auto 348
auto 231
===
stdin: 128 16 256\nm 600 300 250\nm 600 310 260\na 600 310\na 600 330\na 600 380
stdout:
manual 250
manual 260
auto 260
auto 248
auto 210
===
stdin: 256 0 0\na 0 100\nm 900 100 700\na 900 100
stdout:
auto 0
manual 700
auto 700
---hint
Флаг `started` нужен, чтобы у первого шага не было производной. В ручном режиме решите уравнение `out = p + integral/256` относительно интеграла.
````
