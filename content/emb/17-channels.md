---
id: emb-3-5
title: Каналы и резервирование
summary: Канал от датчика до выхода, защищённый одиночный канал с проверками, два одинаковых и два разных канала, сравнение с допуском, тройное резервирование и голосование, проверяющий канал, наблюдение за результатом, общие причины отказа.
sources: «Design Patterns for Embedded Systems in C», гл. 6.5 («Channel Pattern»), 6.6 («Protected Single Channel Pattern»), 6.7 («Dual Channel Pattern»), 6.7.7.1–6.7.7.5
---

## Канал

**Канал** — цепочка обработки от датчика до исполнительного устройства:

```text
sensor -> filter -> convert -> decide -> actuator
```

Каждое звено берёт данные предыдущего. Канал — единица резервирования: проверять, дублировать и переключать удобно его целиком.

## Защищённый одиночный канал

Самое дешёвое: канал один, но между звеньями — проверки (*protected single channel*). Отказ обнаруживается, продолжать работу нельзя — безопасное состояние.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { STEP_OK, STEP_SENSOR, STEP_CONVERT, STEP_OUTPUT } step_status_t;

static step_status_t channel(uint16_t raw, int32_t *power)
{
    step_status_t status = STEP_OK;
    int32_t temperature = 0;

    if ((raw < 20u) || (raw > 1000u)) {                 /* check: the sensor */
        status = STEP_SENSOR;
    } else {
        temperature = ((int32_t)raw * 2) - 400;         /* tenths of a degree */
        if (((temperature + 400) / 2) != (int32_t)raw) {    /* check: the reverse conversion */
            status = STEP_CONVERT;
        }
    }
    if (status == STEP_OK) {
        *power = (500 - temperature) / 5;
        if (*power > 100) {
            *power = 100;
        }
        if (*power < 0) {
            *power = 0;
        }
        if ((*power > 0) && (temperature >= 500)) {     /* check: the decision makes sense */
            status = STEP_OUTPUT;
        }
    }
    if (status != STEP_OK) {
        *power = 0;                                     /* the safe state */
    }
    return status;
}

int main(void)
{
    static const uint16_t samples[] = { 250u, 420u, 460u, 1010u };

    for (uint32_t i = 0u; i < (sizeof samples / sizeof samples[0]); i++) {
        int32_t power;
        step_status_t s = channel(samples[i], &power);

        printf("%u -> power %d, status %d\n", (unsigned)samples[i], (int)power, (int)s);
    }
    return 0;
}
```

Обратное преобразование — хороший приём проверки вычислений: если из результата не получается исходное число, что-то испорчено.

## Два канала

| | Одинаковые (*homogeneous*) | Разные (*heterogeneous*) |
|---|---|---|
| устройство | те же датчик и программа | другой датчик, другой алгоритм, другая команда |
| случайные отказы | замечают | замечают |
| систематические дефекты | **нет** | замечают |
| цена | копия | двойная разработка |

Два канала сравнивают. Точного равенства для измерений не бывает — нужен **допуск**, и расхождение должно **продержаться** (чтобы не мешали шум и сдвиг по времени):

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define TOLERANCE 15
#define PERSIST   3u

/* True while the channels agree (or disagree for a short time). */
static bool channels_agree(int32_t a, int32_t b)
{
    static uint32_t bad = 0u;
    int32_t d = a - b;

    if ((d > TOLERANCE) || (d < -TOLERANCE)) {
        if (bad < PERSIST) {
            bad++;
        }
    } else {
        bad = 0u;
    }
    return bad < PERSIST;
}

int main(void)
{
    static const int32_t a[] = { 100, 102, 130, 104, 150, 152, 155, 157 };
    static const int32_t b[] = { 101, 100, 101, 103, 105, 106, 104, 105 };

    for (uint32_t i = 0u; i < 8u; i++) {
        printf("%d", channels_agree(a[i], b[i]));
    }
    printf("\n");
    return 0;
}
```

Одиночное расхождение (130) простили, устойчивое — нет. Но **какой** из двух неправ, неизвестно: остаётся безопасное состояние.

## Три канала

При тройном резервировании (*TMR*) большинство решает, и работу можно **продолжать**. Для чисел голосование — это медиана: она отбрасывает одно любое неверное значение.

```c
#include <stdio.h>
#include <stdint.h>

static int32_t median3(int32_t a, int32_t b, int32_t c)
{
    int32_t min = (a < b) ? a : b;
    int32_t max = (a < b) ? b : a;

    return (c < min) ? min : ((c > max) ? max : c);
}

int main(void)
{
    printf("%d ", (int)median3(501, 498, 500));
    printf("%d ", (int)median3(501, 0, 500));
    printf("%d\n", (int)median3(501, 498, 9999));
    return 0;
}
```

Голосующее устройство само становится слабым местом: если оно одно, его отказ — отказ всей системы. И второй отказ TMR уже не переживёт, поэтому о первом обязательно **сообщают**.

## Проверяющий канал

Не всегда нужен полноценный второй канал. *Sanity check* — простой и грубый: «мощность не больше предела», «ворота не открываются на ходу». Он не умеет управлять, зато прост, независим и **имеет право остановить**.

*Monitor-actuator*: основной канал управляет, проверяющий смотрит на **результат** — настоящую скорость, температуру, положение — и отключает выход, если результат не соответствует команде.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define LAG_LIMIT 3u                    /* cycles the motor may need */

typedef struct {
    uint32_t wrong;
    bool tripped;                       /* latched: only a person resets it */
} monitor_t;

static bool monitor_allows(monitor_t *m, int32_t commanded, int32_t measured)
{
    int32_t d = commanded - measured;

    if ((d > 100) || (d < -100)) {
        m->wrong++;
    } else {
        m->wrong = 0u;
    }
    if (m->wrong > LAG_LIMIT) {
        m->tripped = true;
    }
    return !m->tripped;
}

int main(void)
{
    static const int32_t command[]  = { 0, 500, 500, 500, 500, 500, 0, 0, 0, 0, 0 };
    static const int32_t measured[] = { 0, 100, 300, 450, 490, 500, 500, 500, 500, 500, 500 };
    monitor_t m = { 0u, false };

    for (uint32_t i = 0u; i < 11u; i++) {
        printf("%d", monitor_allows(&m, command[i], measured[i]));
    }
    printf("\n");
    return 0;
}
```

Разгон простили (двигателю нужно время), а «команда стоп, но скорость не падает» — нет. Отключение **защёлкивается**: само не проходит.

## Общая причина

Два канала бесполезны, если их выведет из строя одно и то же: общее питание, общий генератор, общая библиотека с ошибкой, общее неверное требование. Список таких причин составляют отдельно и для каждой ищут разделение: разные источники, разные места в памяти, разные люди.

> [!EMBEDDED]
> Есть микроконтроллеры с двумя ядрами в *lockstep*: оба выполняют одну программу, а схема сравнивает их на каждом такте. Это однородное резервирование прямо в кристалле: случайные отказы ловятся, ошибки программы — нет.

```quiz
? Что делает защищённый одиночный канал при отказе?
+ переходит в безопасное состояние
- переключается на резерв
- продолжает по последнему значению

? От чего защищают только разные каналы?
+ от систематических дефектов
- от перевёрнутого бита
- от обрыва датчика

? Почему при сравнении двух каналов нужен допуск?
+ измерения никогда не равны точно
- чтобы сравнивать быстрее
- так требует MISRA

? Сколько одновременных отказов переживёт тройное резервирование?
= 1

? Почему отключение проверяющим каналом защёлкивается?
+ чтобы неисправный прибор не включился снова сам
- чтобы экономить энергию
- иначе сработает сторожевой таймер
```

## Упражнения

````task
id: emb-ex-3-9
title: Упражнение E3-9. Голосование с отметками
---
Три датчика. Напишите `vote_t vote(const int32_t v[3], int32_t *result)`: результат — медиана. Датчик считается подозрительным, если отличается от медианы больше чем на 20. Для каждого датчика ведётся счётчик: подозрителен — +1 (не больше 10), нет — −1 (не меньше 0). Счётчик достиг 5 — датчик **отключён навсегда**.

- три рабочих — медиана, `VOTE_FULL`;
- два рабочих — среднее двух (деление к нулю), если они отличаются не больше чем на 20, — `VOTE_REDUCED`; иначе `VOTE_FAILED`;
- меньше двух — `VOTE_FAILED`.

Счётчики меняются только при трёх рабочих; отключение действует со **следующего** вызова. При `VOTE_FAILED` результат не меняется.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { VOTE_FULL, VOTE_REDUCED, VOTE_FAILED } vote_t;

static vote_t vote(const int32_t v[3], int32_t *result)
{
    return VOTE_FAILED;
}

int main(void)
{
    static const char *const names[] = { "full", "reduced", "failed" };
    int a, b, c;
    int32_t result = 0;

    while (scanf("%d %d %d", &a, &b, &c) == 3) {
        int32_t v[3] = { a, b, c };
        vote_t r = vote(v, &result);

        printf("%s %d\n", names[r], (int)result);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef enum { VOTE_FULL, VOTE_REDUCED, VOTE_FAILED } vote_t;

#define SENSORS     3u
#define TOLERANCE   20
#define COUNT_MAX   10u
#define COUNT_FAULT 5u

static uint32_t counters[SENSORS];
static bool off[SENSORS];

static bool differs(int32_t a, int32_t b)
{
    int32_t d = a - b;

    return (d > TOLERANCE) || (d < -TOLERANCE);
}

static int32_t median3(int32_t a, int32_t b, int32_t c)
{
    int32_t min = (a < b) ? a : b;
    int32_t max = (a < b) ? b : a;

    return (c < min) ? min : ((c > max) ? max : c);
}

static void update_counter(uint32_t i, bool suspicious)
{
    if (suspicious) {
        if (counters[i] < COUNT_MAX) {
            counters[i]++;
        }
    } else if (counters[i] > 0u) {
        counters[i]--;
    } else {
        /* stays zero */
    }
    if (counters[i] >= COUNT_FAULT) {
        off[i] = true;
    }
}

static vote_t vote(const int32_t v[3], int32_t *result)
{
    vote_t outcome = VOTE_FAILED;
    int32_t good[SENSORS];
    uint32_t n = 0u;

    for (uint32_t i = 0u; i < SENSORS; i++) {
        if (!off[i]) {
            good[n] = v[i];
            n++;
        }
    }
    if (n == SENSORS) {
        *result = median3(v[0], v[1], v[2]);
        for (uint32_t i = 0u; i < SENSORS; i++) {
            update_counter(i, differs(v[i], *result));
        }
        outcome = VOTE_FULL;
    } else if ((n == 2u) && !differs(good[0], good[1])) {
        *result = (good[0] + good[1]) / 2;
        outcome = VOTE_REDUCED;
    } else {
        /* not enough sensors or they disagree */
    }
    return outcome;
}

int main(void)
{
    static const char *const names[] = { "full", "reduced", "failed" };
    int a, b, c;
    int32_t result = 0;

    while (scanf("%d %d %d", &a, &b, &c) == 3) {
        int32_t v[3] = { a, b, c };
        vote_t r = vote(v, &result);

        printf("%s %d\n", names[r], (int)result);
    }
    return 0;
}
---tests
stdin: 100 102 101\n100 500 101\n100 102 101
stdout:
full 101
full 101
full 101
===
stdin: 100 900 110\n100 900 110\n100 900 110\n100 900 110\n100 900 110\n100 900 110\n100 900 131\n100 900 105
stdout:
full 110
full 110
full 110
full 110
full 110
reduced 105
failed 105
reduced 102
---hint
Сначала соберите значения рабочих датчиков. Медиана трёх, проверка двух и отказ — три разные ветки.
````

````task
id: emb-ex-3-10
title: Упражнение E3-10. Проверяющий канал двери
---
Основной канал даёт команды двери лифта: `O` — открыть, `C` — закрыть, `S` — стоять. Проверяющий канал получает команду, скорость кабины и состояние датчика препятствия и **разрешает** или заменяет команду:

- скорость не 0 и команда `O` — нарушение: вместо неё `C`;
- препятствие и команда `C` — вместо неё `O`, если кабина стоит, иначе `S`; это не нарушение;
- неизвестная команда — нарушение: `S`;
- после 3 нарушений (всего) канал **защёлкивается**: всегда `S` и состояние `LATCHED`, пока не придёт команда `R` (сброс человеком) при скорости 0 — она обнуляет счёт и даёт `S`.

`R` в обычном состоянии — просто `S`, не нарушение; при защёлкивании и ненулевой скорости — не действует.

Ввод: строки `команда скорость препятствие(0/1)`. Вывод: итоговая команда и `!`, если защёлкнуто.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t violations;
    bool latched;
} checker_t;

static char checker_filter(checker_t *c, char command, int32_t speed, bool obstacle)
{
    return command;
}

int main(void)
{
    checker_t c = { 0u, false };
    char command;
    int speed, obstacle;

    while (scanf(" %c %d %d", &command, &speed, &obstacle) == 3) {
        char out = checker_filter(&c, command, (int32_t)speed, obstacle != 0);

        printf("%c%s ", out, c.latched ? "!" : "");
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define VIOLATION_LIMIT 3u

typedef struct {
    uint32_t violations;
    bool latched;
} checker_t;

static char checker_filter(checker_t *c, char command, int32_t speed, bool obstacle)
{
    char out = 'S';
    bool violation = false;

    if (c->latched) {
        if ((command == 'R') && (speed == 0)) {
            c->latched = false;
            c->violations = 0u;
        }
    } else {
        switch (command) {
        case 'O':
            if (speed != 0) {
                violation = true;
                out = 'C';
            } else {
                out = 'O';
            }
            break;
        case 'C':
            if (!obstacle) {
                out = 'C';
            } else if (speed == 0) {
                out = 'O';
            } else {
                out = 'S';
            }
            break;
        case 'S':
        case 'R':
            out = 'S';
            break;
        default:
            violation = true;
            break;
        }
        if (violation) {
            c->violations++;
            if (c->violations >= VIOLATION_LIMIT) {
                c->latched = true;
                out = 'S';
            }
        }
    }
    return out;
}

int main(void)
{
    checker_t c = { 0u, false };
    char command;
    int speed, obstacle;

    while (scanf(" %c %d %d", &command, &speed, &obstacle) == 3) {
        char out = checker_filter(&c, command, (int32_t)speed, obstacle != 0);

        printf("%c%s ", out, c.latched ? "!" : "");
    }
    printf("\n");
    return 0;
}
---tests
stdin: O 0 0\nC 0 1\nC 5 1\nO 3 0\nC 0 0\nR 0 0
stdout:
O O S C C S
===
stdin: O 1 0\nX 0 0\nO 2 0\nC 0 0\nR 1 0\nR 0 0\nO 0 0\nO 1 0
stdout:
C S S! S! S! S O C
---hint
Сначала ветка «защёлкнуто», потом `switch` по команде. Защёлкивание проверяйте после того, как посчитано нарушение: третье нарушение сразу даёт `S!`.
````
