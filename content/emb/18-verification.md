---
id: emb-3-6
title: Проверка и покрытие
summary: Чем отличаются обзор, статический анализ и испытания, классы значений и границы, покрытие инструкций, ветвей и условий (MC/DC), что покрытие не доказывает, намеренные неисправности, мутации, прослеживаемость требований, итоговый список. Три итоговые задачи.
sources: IAR «Debugging Guide», «Code coverage» («Reasons for using code coverage»); IAR «C-STAT Static Analysis Guide»; Barr Group «Embedded C Coding Standard», введение (автоматические проверки и обзоры); MISRA C:2012 Rules 2.1, 2.2, 14.3
---

## Три пути

| Способ | Находит | Не находит |
|---|---|---|
| обзор кода человеком | неверный замысел, непонятный код | редкие сочетания |
| статический анализ | нарушения правил, неинициализированные переменные, выход за границы | неверные требования |
| испытания | неверное поведение | то, что не запускали |

Одно другого не заменяет. Порядок по цене: компилятор со всеми предупреждениями → анализатор → обзор → испытания модуля → испытания прибора. Чем позже найдена ошибка, тем она дороже.

## Какие значения проверять

Перебрать все входы нельзя. Их делят на **классы**, внутри которых программа ведёт себя одинаково, и берут представителя каждого. Ошибки чаще всего живут на **границах**, поэтому добавляют края: саму границу, на единицу меньше, на единицу больше.

Функция принимает процент 0…100:

| Класс | Значения |
|---|---|
| меньше допустимого | −1, `INT16_MIN` |
| граница снизу | 0, 1 |
| внутри | 50 |
| граница сверху | 99, 100 |
| больше допустимого | 101, `INT16_MAX` |

Отдельно — особые случаи: пустой массив, один элемент, все одинаковые, переполнение счётчика времени.

## Покрытие

Покрытие показывает, **что выполнилось** при испытаниях:

- **инструкций** (*statement*) — каждая инструкция хотя бы раз;
- **ветвей** (*branch*) — каждое условие было и истинным, и ложным;
- **MC/DC** — показано, что **каждая часть** сложного условия сама меняет результат.

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

/* A small coverage counter: one bit for every outcome. */
static uint32_t covered = 0u;

static bool seen(uint32_t n, bool outcome)
{
    covered |= 1u << ((n * 2u) + (outcome ? 1u : 0u));
    return outcome;
}

static bool start_allowed(bool door_closed, bool key_on, bool emergency)
{
    return seen(0u, door_closed) && seen(1u, key_on) && !seen(2u, emergency);
}

static void report(const char *title)
{
    printf("%s: ", title);
    for (uint32_t n = 0u; n < 3u; n++) {
        printf("%c%c ", ((covered >> ((n * 2u) + 1u)) & 1u) ? 'T' : '-', ((covered >> (n * 2u)) & 1u) ? 'F' : '-');
    }
    printf("\n");
}

int main(void)
{
    (void)start_allowed(true, true, false);
    (void)start_allowed(false, true, false);
    report("2 tests");
    (void)start_allowed(true, false, false);
    (void)start_allowed(true, true, true);
    report("4 tests");
    return 0;
}
```

Два первых испытания дают **полное** покрытие ветвей по **итогу** условия: результат был и истинным, и ложным. Но ключ и аварийная кнопка по-настоящему не проверены. Для MC/DC из `n` условий обычно хватает `n + 1` испытания — здесь четырёх.

Отладчик IAR показывает покрытие прямо в окне кода, у gcc для этого есть `gcov`.

## Чего покрытие не доказывает

- 100 % инструкций не значит, что результат **проверяли**: испытание без сравнения покрывает всё и не находит ничего;
- не видно **отсутствующего** кода: забытую проверку покрыть нельзя;
- не проверяются времена и сочетания прерываний.

Непокрытое место — всегда вопрос: либо не хватает испытания, либо код **недостижим** и его быть не должно (MISRA C:2012, правила 2.1 и 14.3), либо это защита от «невозможного» — тогда её проверяют намеренной неисправностью.

## Намеренные неисправности

Защиту из этой части проверить обычными испытаниями нельзя: отказов не бывает по заказу. Их **вносят**: портят бит, рвут связь, останавливают задачу, выключают питание посреди записи. Без этого никто не знает, работает ли защита.

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint16_t value;
    uint16_t inverse;
} safe_u16_t;

static bool safe_valid(const safe_u16_t *s)
{
    uint16_t expected = (uint16_t)~s->inverse;

    return s->value == expected;
}

int main(void)
{
    uint32_t missed = 0u, total = 0u;

    for (uint32_t i = 0u; i < 32u; i++) {               /* every single and double flip */
        for (uint32_t j = i; j < 32u; j++) {
            uint32_t flips = (1u << i) | (1u << j);
            safe_u16_t s = { 1000u, (uint16_t)~1000u };

            s.value ^= (uint16_t)(flips & 0xFFFFu);
            s.inverse ^= (uint16_t)(flips >> 16);
            total++;
            missed += safe_valid(&s) ? 1u : 0u;
        }
    }
    printf("%u faults, %u missed\n", (unsigned)total, (unsigned)missed);
    return 0;
}
```

Инверсная копия заметила все одиночные переворачивания и не заметила 16 двойных — когда перевернулись **одинаковые** биты в обоих словах. Теперь это не мнение, а число.

## Мутации

А хороши ли сами испытания? Намеренно внесите в программу ошибку — замените `<` на `<=`, `+` на `-`, уберите строку — и запустите их. Если испытания **прошли**, они эту строку не проверяют. Такие изменения называют мутациями; есть инструменты, которые делают это автоматически.

## Прослеживаемость

Каждое требование должно вести к коду и к испытанию, а каждый кусок кода — к требованию. Таблица «требование — функция — испытание» сразу показывает и забытое, и лишнее.

## Итоговый список надёжной прошивки

- Для каждой опасности записаны безопасное состояние и срок?
- Выходы безопасны до настройки остального и при любом сбросе?
- Все коды ошибок проверяются, ожидания ограничены?
- Важные данные защищены, состояния далеки друг от друга?
- Сторож независимый, кормится в одном месте, следит за всеми задачами, проверен?
- Флеш, ОЗУ, стек, регистры, датчики, выходы проверяются с известным периодом?
- Известны общие причины отказа каналов?
- Покрытие измерено, непокрытое объяснено, неисправности внесены?
- Анализатор чист или отступления записаны?

> [!EMBEDDED]
> Инструменты, на которые вы полагаетесь, — компилятор, анализатор, генератор испытаний — для высоких уровней безопасности тоже должны быть **квалифицированы**: у них есть сертификат или доказано, что их ошибку заметят другими средствами.

```quiz
? Где чаще всего ошибки в значениях?
+ на границах классов
- в середине
- в комментариях

? Сколько испытаний обычно хватает для MC/DC условия из 4 частей?
= 5

? Что не видно по покрытию?
+ забытой проверки
- невыполненной строки
- ветки `else`

? Зачем вносить неисправности намеренно?
+ иначе защиту не проверить
- чтобы ускорить испытания
- чтобы увеличить покрытие любой ценой

? Мутация в программе, а испытания прошли. О чём это говорит?
+ испытания эту строку не проверяют
- программа стала лучше
- мутация невозможна
```

## Упражнения

````task
id: emb-ex-3-11
title: Упражнение E3-11. Найдите границы
---
Дана функция-эталон `level(x)` — её исходник виден, но **в одной из пяти копий** (`version` 1–5) допущена ошибка на границе или в знаке; копия 0 — верная. Напишите `bool passes(int (*f)(int16_t))`: набор испытаний с ожидаемыми значениями, который верная функция проходит, а все пять неверных — нет. Внутри `passes` вызывать `level_ok` нельзя: ожидаемые значения задайте таблицей по описанию.

Описание: `x` < 0 → −1; 0…99 → 0; 100…899 → 1; 900…999 → 2; 1000 и больше → 3.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static int level_ok(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_1(int16_t x)
{
    return (x <= 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_2(int16_t x)
{
    return (x < 0) ? -1 : (x <= 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_3(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 899) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_4(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x <= 1000) ? 2 : 3;
}

static int level_5(int16_t x)
{
    return ((uint16_t)x > 40000u) ? 3 : (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static bool passes(int (*f)(int16_t))
{
    return true;
}

int main(void)
{
    static int (*const versions[])(int16_t) = { level_ok, level_1, level_2, level_3, level_4, level_5 };
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d: %s\n", n, passes(versions[n]) ? "pass" : "fail");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static int level_ok(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_1(int16_t x)
{
    return (x <= 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_2(int16_t x)
{
    return (x < 0) ? -1 : (x <= 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_3(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 899) ? 1 : (x < 1000) ? 2 : 3;
}

static int level_4(int16_t x)
{
    return (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x <= 1000) ? 2 : 3;
}

static int level_5(int16_t x)
{
    return ((uint16_t)x > 40000u) ? 3 : (x < 0) ? -1 : (x < 100) ? 0 : (x < 900) ? 1 : (x < 1000) ? 2 : 3;
}

typedef struct {
    int16_t x;
    int expected;
} test_t;

static bool passes(int (*f)(int16_t))
{
    static const test_t tests[] = {
        { INT16_MIN, -1 }, { -1, -1 }, { 0, 0 }, { 99, 0 }, { 100, 1 }, { 500, 1 },
        { 899, 1 }, { 900, 2 }, { 999, 2 }, { 1000, 3 }, { INT16_MAX, 3 }
    };
    bool ok = true;

    for (uint32_t i = 0u; i < (sizeof tests / sizeof tests[0]); i++) {
        if (f(tests[i].x) != tests[i].expected) {
            ok = false;
        }
    }
    return ok;
}

int main(void)
{
    static int (*const versions[])(int16_t) = { level_ok, level_1, level_2, level_3, level_4, level_5 };
    int n;

    while (scanf("%d", &n) == 1) {
        printf("%d: %s\n", n, passes(versions[n]) ? "pass" : "fail");
    }
    return 0;
}
---rules
require /bool\s+passes\s*\([^{]*\)\s*\{(?![\s\S]*level_ok\s*\()/ Внутри `passes` эталон не вызывается.
---tests
stdin: 0 1 2 3 4 5
stdout:
0: pass
1: fail
2: fail
3: fail
4: fail
5: fail
===
stdin: 0
stdout:
0: pass
---hint
По два значения на каждую границу: последнее в одном классе и первое в следующем, плюс крайние значения типа и отрицательное рядом с нулём.
````

````task
id: emb-ex-3-12
title: Упражнение E3-12. MC/DC
---
Условие: `(a && b) || c`. Вводятся наборы испытаний — тройки цифр 0/1 через пробел, строка — один набор. Определите, выполняет ли набор MC/DC: для **каждого** из трёх входов есть пара испытаний, которые отличаются **только** этим входом и дают **разный** результат. Печатайте `ok` или входы, для которых пары нет: `missing a c`.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <stdbool.h>

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <stdbool.h>

#define INPUTS 3u
#define CASES  (1u << INPUTS)

static bool result(uint32_t bits)
{
    bool a = (bits & 1u) != 0u;
    bool b = (bits & 2u) != 0u;
    bool c = (bits & 4u) != 0u;

    return (a && b) || c;
}

/* Reads the line into a set: bit n means that the combination n is tested. */
static uint32_t parse(char *line)
{
    uint32_t set = 0u;

    for (char *w = strtok(line, " \n"); w != NULL; w = strtok(NULL, " \n")) {
        uint32_t bits = 0u;

        for (uint32_t i = 0u; (i < INPUTS) && (w[i] != '\0'); i++) {
            if (w[i] == '1') {
                bits |= 1u << i;
            }
        }
        set |= 1u << bits;
    }
    return set;
}

static bool has_pair(uint32_t set, uint32_t input)
{
    bool found = false;

    for (uint32_t x = 0u; x < CASES; x++) {
        uint32_t y = x ^ (1u << input);

        if ((((set >> x) & 1u) != 0u) && (((set >> y) & 1u) != 0u) && (result(x) != result(y))) {
            found = true;
        }
    }
    return found;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        uint32_t set = parse(line);
        bool complete = true;

        for (uint32_t i = 0u; i < INPUTS; i++) {
            if (!has_pair(set, i)) {
                printf("%s %c", complete ? "missing" : "", (int)('a' + i));
                complete = false;
            }
        }
        printf("%s\n", complete ? "ok" : "");
    }
    return 0;
}
---tests
stdin: 110 010 100 001\n110 010 100 000 001
stdout:
missing c
ok
===
stdin: 000 001\n110 010\n110 010 100 101
stdout:
missing a b
missing b c
ok
---hint
Набор испытаний — множество из 8 возможных троек, то есть 8 битов. Пара для входа — это `x` и `x` с переключённым битом.
````

````task
id: emb-ex-3-13
title: Упражнение E3-13. Итоговая: охранник нагревателя
---
Соберите приёмы части в одном модуле. `guard_t` хранит защищённую инверсией уставку, состояние (`GUARD_OFF` 0x55AA, `GUARD_HEAT` 0xA55A, `GUARD_FAULT` 0x3CC3) и счётчики. Функции:

- `guard_init(g, setpoint)` — уставка, состояние `OFF`;
- `guard_step(g, t1, t2)` — раз в цикл, два датчика (десятые доли): 
  1. уставка не сходится с инверсией или состояние не из трёх — `FAULT`;
  2. любой датчик вне 0…1200 или датчики отличаются больше чем на 30 — плохой цикл; **три** плохих подряд — `FAULT`; при плохом цикле нагрев выключен (`OFF`), но это ещё не отказ;
  3. среднее (деление к нулю) меньше `setpoint - 20` — `HEAT`, больше `setpoint` — `OFF`, иначе без изменений;
  4. нагрев идёт 5 циклов подряд, а среднее не выросло **хотя бы на 1** относительно начала нагрева — `FAULT` (нагреватель не греет). Проверка — на пятом цикле в состоянии `HEAT`; если рост есть, отсчёт начинается заново с текущего среднего;
- `FAULT` защёлкивается.

Команды: `i уставка`, `s t1 t2` (печатается `off`, `heat`, `fault`), `x` — испортить уставку.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define GUARD_OFF   0x55AAu
#define GUARD_HEAT  0xA55Au
#define GUARD_FAULT 0x3CC3u

typedef struct {
    int16_t setpoint;
    int16_t inverse;
    uint16_t state;
} guard_t;

static void guard_init(guard_t *g, int16_t setpoint)
{
}

static void guard_step(guard_t *g, int16_t t1, int16_t t2)
{
}

int main(void)
{
    guard_t g;
    char cmd;
    int a, b;

    guard_init(&g, 500);
    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 'i') && (scanf("%d", &a) == 1)) {
            guard_init(&g, (int16_t)a);
        } else if ((cmd == 's') && (scanf("%d %d", &a, &b) == 2)) {
            guard_step(&g, (int16_t)a, (int16_t)b);
            printf("%s ", (g.state == GUARD_OFF) ? "off" : (g.state == GUARD_HEAT) ? "heat" : "fault");
        } else if (cmd == 'x') {
            g.setpoint = (int16_t)(g.setpoint + 64);
        }
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define GUARD_OFF   0x55AAu
#define GUARD_HEAT  0xA55Au
#define GUARD_FAULT 0x3CC3u

#define T_MIN       0
#define T_MAX       1200
#define T_DIFF      30
#define HYSTERESIS  20
#define BAD_LIMIT   3u
#define HEAT_CYCLES 5u

typedef struct {
    int16_t setpoint;
    int16_t inverse;
    uint16_t state;
    uint32_t bad;               /* bad cycles in a row */
    uint32_t heating;           /* cycles since the heating check began */
    int16_t start;              /* the average at that moment */
} guard_t;

static void guard_init(guard_t *g, int16_t setpoint)
{
    g->setpoint = setpoint;
    g->inverse = (int16_t)~setpoint;
    g->state = GUARD_OFF;
    g->bad = 0u;
    g->heating = 0u;
    g->start = 0;
}

static bool is_sound(const guard_t *g)
{
    return (g->setpoint == (int16_t)~g->inverse) &&
           ((g->state == GUARD_OFF) || (g->state == GUARD_HEAT));
}

static bool in_range(int16_t t)
{
    return (t >= T_MIN) && (t <= T_MAX);
}

static bool sensors_good(int16_t t1, int16_t t2)
{
    int32_t d = (int32_t)t1 - (int32_t)t2;

    return in_range(t1) && in_range(t2) && (d <= T_DIFF) && (d >= -T_DIFF);
}

static void regulate(guard_t *g, int16_t average)
{
    if (average < (g->setpoint - HYSTERESIS)) {
        if (g->state != GUARD_HEAT) {
            g->state = GUARD_HEAT;
            g->heating = 0u;
            g->start = average;
        }
    } else if (average > g->setpoint) {
        g->state = GUARD_OFF;
    } else {
        /* between the thresholds nothing changes */
    }
    if (g->state == GUARD_HEAT) {
        g->heating++;
        if (g->heating == HEAT_CYCLES) {
            if (average <= g->start) {
                g->state = GUARD_FAULT;
            }
            g->heating = 0u;
            g->start = average;
        }
    }
}

static void guard_step(guard_t *g, int16_t t1, int16_t t2)
{
    if (g->state != GUARD_FAULT) {
        if (!is_sound(g)) {
            g->state = GUARD_FAULT;
        } else if (!sensors_good(t1, t2)) {
            g->bad++;
            g->state = (g->bad >= BAD_LIMIT) ? (uint16_t)GUARD_FAULT : (uint16_t)GUARD_OFF;
        } else {
            g->bad = 0u;
            regulate(g, (int16_t)(((int32_t)t1 + (int32_t)t2) / 2));
        }
    }
}

int main(void)
{
    guard_t g;
    char cmd;
    int a, b;

    guard_init(&g, 500);
    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == 'i') && (scanf("%d", &a) == 1)) {
            guard_init(&g, (int16_t)a);
        } else if ((cmd == 's') && (scanf("%d %d", &a, &b) == 2)) {
            guard_step(&g, (int16_t)a, (int16_t)b);
            printf("%s ", (g.state == GUARD_OFF) ? "off" : (g.state == GUARD_HEAT) ? "heat" : "fault");
        } else if (cmd == 'x') {
            g.setpoint = (int16_t)(g.setpoint + 64);
        }
    }
    printf("\n");
    return 0;
}
---rules
require /~/ Уставка защищена инверсией.
---tests
stdin: s 470 472 s 480 482 s 495 497 s 501 503 s 490 490 s 470 470
stdout:
heat heat heat off off heat
===
stdin: s 400 400 s 400 900 s 400 900 s 400 400 s 400 900 s 1300 400 s 400 431 s 400 400
stdout:
heat off off heat off off fault fault
===
stdin: s 300 300 s 300 301 s 300 300 s 301 300 s 300 300 s 300 300
stdout:
heat heat heat heat fault fault
===
stdin: s 300 300 s 302 302 s 304 304 s 306 306 s 308 308 s 308 308 s 308 308 s 308 308 s 308 308 s 308 308
stdout:
heat heat heat heat heat heat heat heat heat fault
===
stdin: s 300 300 x s 310 310 i 400 s 300 300
stdout:
heat fault heat
---hint
Порядок проверок: защёлка, целостность, датчики, регулирование. Отсчёт нагрева начинается при входе в `HEAT`; пятый цикл считается вместе с первым.
````
