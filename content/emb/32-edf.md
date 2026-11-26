---
id: emb-5-7
title: Ближайший срок: EDF
summary: Динамические приоритеты — выполняется работа с ближайшим крайним сроком, граница загрузки 100 % для EDF против 69–83 % для монотонных частот, сроки короче периода, поведение при перегрузке («эффект домино»), где EDF есть в реальных системах.
sources: Siewert S., Pratt J. «Real-Time Embedded Components and Systems With Linux and RTOS», 2-е изд. (2016), гл. 2 «System Resources», гл. 3 «Processing» (Rate Monotonic, Deadline Monotonic, Dynamic Priority Policies), гл. 7 «Soft Real-Time Services»; Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 4.7 «Fixed Scheduling», 5.2 «Priority scheduler»; Eliasz A. «Zephyr RTOS Embedded C Programming» (2024)
---

## Приоритет по сроку

В уроке [Задачи и ОСРВ](#/l/emb-4-6) приоритеты были **фиксированными**: назначили по периоду (монотонные частоты) — и так навсегда. Граница загрузки для такого способа — от 100 % для одной задачи до 69 % для многих: выше неё задачи могут не успевать, даже если процессор свободен часть времени.

Можно иначе: в каждый момент выполнять ту работу, у которой **ближайший крайний срок** (*earliest deadline first*, EDF). Приоритеты меняются на ходу: задача с длинным периодом, у которой срок вот-вот наступит, обгоняет «быструю» задачу, которой спешить некуда.

Лю и Лейланд в 1973 году доказали: если срок каждой работы — начало следующего периода, то EDF успевает **всегда, когда загрузка не больше 100 %**. Лучше на одном процессоре с вытеснением не может ни один способ: если какое-то расписание успевает, успевает и EDF.

## Сравним на одном наборе

Две задачи: период 5, работа 2; период 7, работа 4. Загрузка `2/5 + 4/7 = 97 %` — выше границы монотонных частот для двух задач (82,8 %):

```c
#include <stdio.h>
#include <stdint.h>

#define TASKS 2u

static const uint32_t period[TASKS] = { 5u, 7u };
static const uint32_t cost[TASKS]   = { 2u, 4u };

/* edf = 0: fixed priorities, task 0 first (rate monotonic); edf = 1: the earliest deadline first. */
static void simulate(int edf)
{
    uint32_t left[TASKS] = { 0u, 0u }, deadline[TASKS] = { 0u, 0u };

    printf("%s ", edf ? "EDF" : "RM ");
    for (uint32_t t = 0u; t < 35u; t++) {
        uint32_t run = TASKS;

        for (uint32_t i = 0u; i < TASKS; i++) {
            if ((t % period[i]) == 0u) {
                if (left[i] > 0u) {
                    printf("[%c missed at %u]", (int)('A' + i), (unsigned)t);
                }
                left[i] = cost[i];
                deadline[i] = t + period[i];
            }
        }
        for (uint32_t i = 0u; i < TASKS; i++) {
            if ((left[i] > 0u) && ((run == TASKS) || (edf && (deadline[i] < deadline[run])))) {
                run = i;
            }
        }
        if (run < TASKS) {
            left[run]--;
            putchar((int)('A' + run));
        } else {
            putchar('.');
        }
    }
    putchar('\n');
}

int main(void)
{
    simulate(0);
    simulate(1);
    return 0;
}
```

При монотонных частотах задача B не успевает уже в первом периоде: A вытесняет её, и к моменту 7 у B остаётся работа. EDF в тот момент, когда сроку B осталось меньше, чем сроку A, даёт процессор B — и обе успевают.

## Сроки короче периода

Часто ответ нужен раньше конца периода: датчик опрашивают раз в 10 мс, а результат нужен через 4 мс после опроса. Тогда у задачи три числа: период `T`, работа `C` и относительный срок `D ≤ T`.

- Для фиксированных приоритетов правило меняется на **монотонные сроки** (*deadline monotonic*): чем короче `D`, тем выше приоритет. Проверка — то же время отклика, сравниваемое с `D`.
- Для EDF достаточная проверка — **плотность** `Σ Cᵢ / Dᵢ ≤ 1`. Она строже загрузки: набор с плотностью больше 1 может и успевать, точный ответ даёт моделирование до наименьшего общего кратного периодов.

## Перегрузка

У EDF есть слабое место. При перегрузке (загрузка больше 100 % — датчик зашумел, пришло больше прерываний) фиксированные приоритеты ведут себя **предсказуемо**: не успевают самые низкоприоритетные задачи, а важные работают как прежде. EDF же отдаёт процессор работе, у которой срок ближе, даже если она уже безнадёжно опаздывает, — и начинают опаздывать **все** задачи по очереди. Это называют **эффектом домино**. В задаче E5-14 это видно на наборе с загрузкой 128 %: монотонные частоты теряют все работы только самой длинной задачи, а EDF вдобавок теряет половину работ соседней. Поэтому в системах, где перегрузка возможна, EDF дополняют контролем: работа, которая уже не успевает, снимается (как в моделях этого урока), а задачам выделяют бюджеты времени.

## Где EDF есть

- FreeRTOS и большинство ОСРВ для микроконтроллеров — только фиксированные приоритеты. EDF там можно построить сверху: задача-диспетчер меняет приоритеты вызовом `vTaskPrioritySet`.
- Zephyr — включается настройкой `CONFIG_SCHED_DEADLINE`: среди задач **равного** приоритета раньше выполняется та, у которой ближе срок (`k_thread_deadline_set`).
- Linux — политика `SCHED_DEADLINE` (EDF с бюджетами), об этом пишет Siewert в главах о Linux в системах реального времени.

Цена EDF — каждое событие требует пересортировки готовых работ по сроку, а приоритеты задач больше не видны в коде. Поэтому монотонные частоты и сейчас выбор по умолчанию, а EDF берут, когда процессор нужно загрузить почти полностью.

```quiz
? Какую работу выполняет планировщик EDF?
+ ту, у которой ближайший крайний срок
- ту, у которой самый короткий период
- ту, что ждёт дольше всех

? При какой загрузке EDF гарантированно успевает (срок равен периоду)?
+ не больше 100 %
- не больше 69 %
- не больше 82,8 %

? Что такое эффект домино?
+ при перегрузке EDF начинают опаздывать все задачи по очереди
- задачи с равным сроком вытесняют друг друга
- одна ошибка роняет все задачи

? Как назначают фиксированные приоритеты, если срок короче периода?
+ по монотонным срокам: чем короче срок, тем выше приоритет
- по монотонным частотам
- по длине работы
```

## Упражнения

````task
id: emb-ex-5-13
title: Упражнение E5-13. Планировщик EDF
---
Задачи A, B, C… (до 6) заданы тройками `период работа срок` (`срок ≤ период`). Работы выдаются в моменты `0, T, 2T, …`; абсолютный срок работы — момент выдачи плюс `срок`.

Каждый тик выполняется единица работы с **наименьшим абсолютным сроком**; при равенстве — задачи, которая раньше в списке. Если в начале тика абсолютный срок незаконченной работы равен этому тику, работа не успела: остаток снимается и печатается пропуск. Проверку сроков делайте **до** выдачи новых работ в этом тике.

Ввод: `H` (до 100), затем тройки. Выведите строку из `H` символов (буква задачи или `.`), затем пропуски по времени строками `X missed at T` (в одно время — по порядку задач) или `no misses`, затем плотность `density P%` — сумму `работа · 100 / срок` по задачам, где каждое деление целочисленное.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAXT 6

int main(void)
{
    unsigned horizon, period[MAXT], cost[MAXT], dl[MAXT];
    int n = 0;

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    while (n < MAXT && scanf("%u %u %u", &period[n], &cost[n], &dl[n]) == 3 && period[n] > 0u) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAXT 6

int main(void)
{
    unsigned horizon, period[MAXT], cost[MAXT], dl[MAXT];
    uint32_t left[MAXT] = { 0u }, due[MAXT] = { 0u };
    char line[101], miss_name[600];
    uint32_t miss_time[600], misses = 0u, density = 0u;
    int n = 0;

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    while (n < MAXT && scanf("%u %u %u", &period[n], &cost[n], &dl[n]) == 3 && period[n] > 0u) {
        n++;
    }
    for (uint32_t t = 0u; t < horizon; t++) {
        int run = -1;

        for (int i = 0; i < n; i++) {
            if ((left[i] > 0u) && (due[i] == t)) {          /* the deadline has come */
                miss_name[misses] = (char)('A' + i);
                miss_time[misses] = t;
                misses++;
                left[i] = 0u;
            }
        }
        for (int i = 0; i < n; i++) {
            if ((t % period[i]) == 0u) {
                left[i] = cost[i];
                due[i] = t + dl[i];
            }
        }
        for (int i = 0; i < n; i++) {
            if ((left[i] > 0u) && ((run < 0) || (due[i] < due[run]))) {
                run = i;
            }
        }
        if (run >= 0) {
            left[run]--;
            line[t] = (char)('A' + run);
        } else {
            line[t] = '.';
        }
    }
    line[horizon] = '\0';
    printf("%s\n", line);
    if (misses == 0u) {
        printf("no misses\n");
    }
    for (uint32_t k = 0u; k < misses; k++) {
        printf("%c missed at %u\n", miss_name[k], (unsigned)miss_time[k]);
    }
    for (int i = 0; i < n; i++) {
        density += (cost[i] * 100u) / dl[i];
    }
    printf("density %u%%\n", (unsigned)density);
    return 0;
}
---tests
stdin: 35 5 2 5 7 4 7
stdout:
AABBBBAABBBBAABAABBBAABBBBAABBAABB.
no misses
density 97%
===
stdin: 24 6 2 3 8 3 8 12 3 12
stdout:
AABBBCAACCBBAABCBBAABCC.
no misses
density 128%
===
stdin: 20 4 2 4 5 3 5
stdout:
AABBBAABBBAABBBAAABB
A missed at 16
density 110%
---hint
Порядок внутри тика: проверить сроки (и снять опоздавшие работы), выдать новые работы, выбрать работу с наименьшим `due`, выполнить единицу. Строгое сравнение `<` при выборе оставляет из равных более раннюю в списке задачу.
````

````task
id: emb-ex-5-14
title: Упражнение E5-14. Перегрузка
---
Сравните поведение монотонных частот и EDF при перегрузке. Задачи (до 6) — пары `период работа`, срок равен периоду, задачи перечислены по возрастанию периода (так что при монотонных частотах приоритет — порядок в списке).

Для каждого способа смоделируйте `H` тиков (до 200): работы выдаются в `0, T, 2T, …`; если к моменту выдачи новой работы прошлая не закончена, это пропуск, остаток снимается. Выполняется: для `RM` — первая в списке задача с работой, для `EDF` — работа с наименьшим абсолютным сроком (при равенстве — раньше в списке).

Выведите загрузку `load P%` (сумма `работа · 100 / период` с целочисленным делением), затем для каждого способа строку: `RM:` или `EDF:` и через пробел для каждой задачи `X=выполнено/выдано` — сколько работ задачи закончено и сколько выдано за `H` тиков.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAXT 6

int main(void)
{
    unsigned horizon, period[MAXT], cost[MAXT];
    int n = 0;

    if (scanf("%u", &horizon) != 1 || horizon > 200u) {
        return 1;
    }
    while (n < MAXT && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAXT 6

static unsigned horizon, period[MAXT], cost[MAXT];
static int n;

/* Simulates one policy and prints done/released for every task. */
static void simulate(int edf)
{
    uint32_t left[MAXT] = { 0u }, due[MAXT] = { 0u }, done[MAXT] = { 0u }, released[MAXT] = { 0u };

    for (uint32_t t = 0u; t < horizon; t++) {
        int run = -1;

        for (int i = 0; i < n; i++) {
            if ((t % period[i]) == 0u) {
                left[i] = cost[i];                  /* an unfinished job is dropped */
                due[i] = t + period[i];
                released[i]++;
            }
        }
        for (int i = 0; i < n; i++) {
            if (left[i] == 0u) {
                continue;
            }
            if ((run < 0) || (edf && (due[i] < due[run]))) {
                run = i;
            }
        }
        if (run >= 0) {
            left[run]--;
            if (left[run] == 0u) {
                done[run]++;
            }
        }
    }
    printf("%s:", edf ? "EDF" : "RM");
    for (int i = 0; i < n; i++) {
        printf(" %c=%u/%u", 'A' + i, (unsigned)done[i], (unsigned)released[i]);
    }
    printf("\n");
}

int main(void)
{
    uint32_t load = 0u;

    if (scanf("%u", &horizon) != 1 || horizon > 200u) {
        return 1;
    }
    while (n < MAXT && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }
    for (int i = 0; i < n; i++) {
        load += (cost[i] * 100u) / period[i];
    }
    printf("load %u%%\n", (unsigned)load);
    simulate(0);
    simulate(1);
    return 0;
}
---tests
stdin: 60 4 2 6 3 12 4
stdout:
load 133%
RM: A=15/15 B=5/10 C=0/5
EDF: A=15/15 B=10/10 C=0/5
===
stdin: 70 5 2 7 4
stdout:
load 97%
RM: A=14/14 B=8/10
EDF: A=14/14 B=10/10
===
stdin: 120 3 1 4 1 6 2 8 3
stdout:
load 128%
RM: A=40/40 B=30/30 C=20/20 D=0/15
EDF: A=40/40 B=30/30 C=10/20 D=0/15
---hint
Одна функция моделирования с флагом способа. Для `RM` выбирается первая задача с работой, для `EDF` — с меньшим `due`. Выполненной работа считается, когда её остаток дошёл до нуля; пропуски отдельно считать не нужно — это разница «выдано минус выполнено» (последняя выданная работа может быть ещё не закончена к концу моделирования).
````
