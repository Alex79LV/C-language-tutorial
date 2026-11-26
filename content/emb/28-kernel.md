---
id: emb-5-3
title: Ядро: тики, задержки, планировщик
summary: Состояния задачи в ядре, прерывание тика, список отложенных задач, задача простоя, выбор самой приоритетной готовой задачи по битовой маске, квантование времени между равными приоритетами, задержка от конца работы и до момента времени.
sources: Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 4 «Управление задачами» (Приоритеты задач, Квантование времени, Блокировка задачи, Задача простоя, Планировщик), гл. 9 (TickLess Idle); Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 4.4 «Thread sleeping», 5.2 «Priority scheduler»; Лакамера Д. «Архитектура встраиваемых систем» (2023), 10.3 «Реализация планировщика»
---

## Что делает ядро

Переключатель из прошлого урока умеет «сменить задачу». Решать, **какую** задачу запускать, — дело планировщика. Ядро ОСРВ — это несколько структур данных и три места, где оно получает управление:

1. **Прерывание тика** (обычно раз в 1 мс, таймер SysTick): увеличивает счётчик времени и будит задачи, у которых истекла задержка.
2. **Вызовы API** из задач: `vTaskDelay`, ожидание очереди или семафора переводят задачу в ожидание; отправка в очередь может разбудить другую.
3. **Вызовы `…FromISR`** из обработчиков прерываний — тоже могут разбудить задачу.

Каждый раз в конце ядро спрашивает: не стала ли готовой задача важнее текущей? Если да — заказывает переключение (PendSV).

## Состояния и списки

| Состояние | Где лежит задача | Когда выходит |
|---|---|---|
| Выполняется | на неё указывает `current` | вытеснили или сама заблокировалась |
| Готова | список готовых своего приоритета | планировщик выбрал её |
| Заблокирована | список отложенных (по времени пробуждения) и/или список ожидания объекта | истекло время или пришло событие |
| Приостановлена | отдельный список | только `vTaskResume` |

В FreeRTOS у каждого приоритета свой список готовых задач (`pxReadyTasksLists[configMAX_PRIORITIES]`), а отложенные задачи лежат в списке, **упорядоченном по времени пробуждения**: прерывание тика смотрит только на начало списка и сразу останавливается, если первой задаче рано. Поэтому тик занимает постоянное время, сколько бы задач ни спало.

## Самая приоритетная готовая — за одну команду

Как быстро найти самый высокий приоритет, у которого есть готовые задачи? Храним битовую маску: бит `p` взведён, если в списке приоритета `p` есть задача. Ответ — номер старшего взведённого бита. На Cortex-M3/M4 его даёт одна команда `CLZ` (число нулей слева), и FreeRTOS этим пользуется (`configUSE_PORT_OPTIMISED_TASK_SELECTION`). Без такой команды помогает таблица на 16 значений (урок [Классические битовые приёмы](#/l/bits-2-1)):

```c
#include <stdio.h>
#include <stdint.h>

/* The number of the highest set bit; mask != 0. A 4-bit table, then shifts. */
static uint32_t top_priority(uint32_t mask)
{
    static const uint8_t top4[16] = { 0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3 };
    uint32_t base = 0u;

    if ((mask & 0xFFFF0000u) != 0u) { mask >>= 16; base += 16u; }
    if ((mask & 0x0000FF00u) != 0u) { mask >>= 8;  base += 8u; }
    if ((mask & 0x000000F0u) != 0u) { mask >>= 4;  base += 4u; }
    return base + top4[mask];
}

int main(void)
{
    uint32_t ready = 0u;

    ready |= 1u << 0;                   /* the idle task, priority 0, is always ready */
    ready |= 1u << 3;
    ready |= 1u << 5;
    printf("run priority %u\n", (unsigned)top_priority(ready));
    ready &= ~(1u << 5);                /* the priority 5 task blocked */
    printf("run priority %u\n", (unsigned)top_priority(ready));
    ready &= ~(1u << 3);
    printf("run priority %u\n", (unsigned)top_priority(ready));
    return 0;
}
```

## Задача простоя

Если готовых задач нет, процессору всё равно нужно что-то выполнять. Ядро при запуске создаёт **задачу простоя** (*idle task*) с самым низким приоритетом; она всегда готова, поэтому маска никогда не пустая. В ней:

- освобождается память удалённых задач;
- вызывается функция-крючок пользователя (`vApplicationIdleHook`) — например, проверка стеков;
- процессор усыпляется до следующего прерывания (урок [Сон](#/l/emb-4-4)). В режиме *tickless idle* FreeRTOS даже останавливает тик на время сна и потом поправляет счётчик времени.

Задача простоя никогда не должна блокироваться — иначе планировщику некого будет выбрать.

## Модель ядра

Соберём ядро целиком. Задачи периодические: работа длиной `cost` тиков, потом задержка. У A и B равный приоритет — между ними ядро делит время **по кругу**, по тику каждой (*time slicing*, в FreeRTOS `configUSE_TIME_SLICING`). C важнее и вытесняет их обеих. Точка в строке — работает задача простоя.

```c
#include <stdio.h>
#include <stdint.h>

#define TASKS 3u

typedef enum { READY, BLOCKED } state_t;

typedef struct {
    char name;
    uint32_t prio;                      /* bigger is more important */
    uint32_t cost;                      /* ticks of work per job */
    uint32_t pause;                     /* delay after the job */
    state_t state;
    uint32_t wake;                      /* when a blocked task becomes ready */
    uint32_t left;                      /* work left in the current job */
} tcb_t;

static tcb_t task[TASKS] = {
    { 'A', 1u, 3u, 4u, READY, 0u, 3u },
    { 'B', 1u, 2u, 6u, READY, 0u, 2u },
    { 'C', 2u, 1u, 5u, READY, 0u, 1u },
};
static uint32_t now, last = TASKS - 1u;    /* last: the task that ran last, for round robin */

/* The tick interrupt: wake the tasks whose delay is over. */
static void tick(void)
{
    for (uint32_t i = 0u; i < TASKS; i++) {
        if ((task[i].state == BLOCKED) && (task[i].wake == now)) {
            task[i].state = READY;
            task[i].left = task[i].cost;
        }
    }
}

/* The scheduler: the highest priority ready task; equal priorities take turns,
   so the search starts right after the task that ran last. TASKS means idle. */
static uint32_t schedule(void)
{
    uint32_t best = TASKS;

    for (uint32_t k = 1u; k <= TASKS; k++) {
        uint32_t i = (last + k) % TASKS;

        if ((task[i].state == READY) && ((best == TASKS) || (task[i].prio > task[best].prio))) {
            best = i;
        }
    }
    return best;
}

int main(void)
{
    for (now = 0u; now < 30u; now++) {
        uint32_t run;

        tick();
        run = schedule();
        if (run == TASKS) {
            putchar('.');
            continue;
        }
        putchar(task[run].name);
        last = run;
        task[run].left--;
        if (task[run].left == 0u) {                 /* the job is done: vTaskDelay(pause) */
            task[run].state = BLOCKED;
            task[run].wake = now + 1u + task[run].pause;
        }
    }
    putchar('\n');
    return 0;
}
```

Обратите внимание: поиск начинается со следующей после `last` задачи, и из равных по приоритету побеждает **первая найденная** — так A и B чередуются. C, когда готова, побеждает всегда.

## Задержка «на» и задержка «до»

Задача в примере после работы ждёт `pause` тиков **от момента, когда закончила**. Это `vTaskDelay(n)`. Если работа задачи иногда длится дольше (её вытеснили, данные пришли позже), то и следующий запуск сдвигается: период «плывёт», и ошибка копится.

Для периодических задач нужна задержка **до момента времени**: `vTaskDelayUntil(&last_wake, period)` — проснуться в `last_wake + period` и прибавить период к `last_wake`. Сколько бы ни длилась работа, запуски идут ровно через `period`:

```c norun
TickType_t last_wake = xTaskGetTickCount();

for (;;) {
    sample_and_filter();
    vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(10));   /* releases at 0, 10, 20, 30 ... */
}
```

Если работа заняла больше периода, момент пробуждения уже в прошлом — `vTaskDelayUntil` вернётся сразу, и задача попытается догнать расписание. Это признак перегрузки, его стоит проверять.

> [!NOTE]
> Счётчик тиков когда-нибудь переполнится. FreeRTOS держит два списка отложенных задач — для пробуждения до переполнения и после — и меняет их местами, когда счётчик проходит через ноль. В своих программах время сравнивают разностью без знака (`now - start >= delay`), как в уроке [Время и главный цикл](#/l/emb-2-6).

```quiz
? Что делает прерывание тика в ОСРВ?
+ увеличивает счётчик времени и будит задачи, у которых истекла задержка
- выполняет все задачи по очереди
- только сбрасывает сторожевой таймер

? Зачем список отложенных задач упорядочен по времени пробуждения?
+ тик проверяет только начало списка, и время тика не зависит от числа задач
- так меньше памяти
- иначе задачи не проснутся

? Когда работает задача простоя?
+ когда нет ни одной другой готовой задачи
- каждый тик
- после каждой задачи

? Задача работает 3 мс, потом вызывает vTaskDelay(10). Каков её период?
+ не меньше 13 мс и плавает, если работу вытесняют
- ровно 10 мс
- ровно 13 мс

? Чем vTaskDelayUntil лучше для периодической задачи?
+ моменты запуска не сдвигаются от длительности работы
- она экономит память
- она не требует тика
```

## Упражнения

````task
id: emb-ex-5-5
title: Упражнение E5-5. Плывущий период
---
Задача A (приоритет 1) каждый раз работает `C` тиков, а потом ждёт. Ей мешает более важная задача B (приоритет 2): она становится готовой в моменты `0, BP, 2·BP, …` и работает `BC` тиков (`BC < BP`). Каждый тик выполняется одна единица работы самой важной готовой задачи.

Смоделируйте `H` тиков (до 200) два раза:

- `delay`: закончив работу на тике `t`, A вызывает `vTaskDelay(P)` и снова готова на тике `t + 1 + P`;
- `until`: A готова на тиках `0, P, 2·P, …`; если к очередному такому тику прошлая работа не закончена, этот запуск пропускается (новая работа не начинается).

Первая работа A в обоих случаях готова на тике 0. Выведите для каждого варианта строку: имя варианта и тики, в которые работы A **начались** (первый тик, когда A получила процессор), через пробел.

Ввод: `P C BP BC H`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned p, c, bp, bc, h;

    if (scanf("%u %u %u %u %u", &p, &c, &bp, &bc, &h) != 5 || h > 200u) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* Runs the model; until != 0 selects vTaskDelayUntil. Prints the start ticks of A's jobs. */
static void simulate(int until, uint32_t p, uint32_t c, uint32_t bp, uint32_t bc, uint32_t h)
{
    uint32_t a_left = c, b_left = 0u, a_wake = 0u;
    int a_ready = 1, a_started = 0;

    printf("%s:", until ? "until" : "delay");
    for (uint32_t now = 0u; now < h; now++) {
        if ((now % bp) == 0u) {
            b_left = bc;                        /* a new job of B */
        }
        if (until && (now > 0u) && ((now % p) == 0u) && !a_ready) {
            a_ready = 1;                        /* release on the grid */
            a_left = c;
            a_started = 0;
        }
        if (!until && !a_ready && (now == a_wake)) {
            a_ready = 1;
            a_left = c;
            a_started = 0;
        }
        if (b_left > 0u) {
            b_left--;
        } else if (a_ready) {
            if (!a_started) {
                printf(" %u", (unsigned)now);
                a_started = 1;
            }
            a_left--;
            if (a_left == 0u) {
                a_ready = 0;
                a_wake = now + 1u + p;
            }
        } else {
            /* idle */
        }
    }
    printf("\n");
}

int main(void)
{
    unsigned p, c, bp, bc, h;

    if (scanf("%u %u %u %u %u", &p, &c, &bp, &bc, &h) != 5 || h > 200u) {
        return 1;
    }
    simulate(0, p, c, bp, bc, h);
    simulate(1, p, c, bp, bc, h);
    return 0;
}
---tests
stdin: 10 2 7 3 60
stdout:
delay: 3 17 31 45 59
until: 3 10 20 31 40 52
===
stdin: 5 1 4 1 30
stdout:
delay: 1 7 13 19 25
until: 1 5 10 15 21 25
===
stdin: 8 3 6 4 60
stdout:
delay: 4 22 40 58
until: 4 16 28 40 52
---hint
Удобно написать одну функцию моделирования с флагом варианта и вызвать её дважды. На каждом тике: выдать новую работу B, если пора; сделать A готовой (по `a_wake` или по сетке `k·P`); выполнить один тик работы B, иначе A. Начало работы — первый тик, когда A получила процессор после того, как стала готовой.
````

````task
id: emb-ex-5-6
title: Упражнение E5-6. Планировщик с квантованием
---
Задачи (до 8) заданы строками `имя приход приоритет работа`: в тик `приход` задача становится готовой и ей нужно `работа` тиков процессора; потом она завершается. Больший приоритет важнее.

Допишите `schedule`: каждый тик выполняется самая приоритетная готовая задача; среди равных по приоритету — по кругу: поиск начинается с задачи, следующей **по номеру строки** за той, что выполнялась последней, и побеждает первая найденная из лучших. Если готовых нет — простой.

Программа печатает строку по тику на символ (имя задачи или `.`) до завершения всех задач и затем для каждой задачи `имя: done at T`, где `T` — тик, на котором она получила последнюю единицу работы.
---starter
#include <stdio.h>
#include <stdint.h>

#define MAX 8

static char name[MAX];
static unsigned arrive[MAX], prio[MAX], work[MAX];
static uint32_t left[MAX], done_at[MAX];
static int n;
static uint32_t last = MAX - 1u;

/* Returns the task to run at tick now, or -1 for idle. */
static int schedule(uint32_t now)
{
    (void)now;
    return -1;
}

int main(void)
{
    uint32_t finished = 0u;

    while (n < MAX && scanf(" %c %u %u %u", &name[n], &arrive[n], &prio[n], &work[n]) == 4) {
        left[n] = work[n];
        n++;
    }
    for (uint32_t now = 0u; (finished < (uint32_t)n) && (now < 200u); now++) {
        int run = schedule(now);

        if (run < 0) {
            putchar('.');
            continue;
        }
        putchar(name[run]);
        last = (uint32_t)run;
        left[run]--;
        if (left[run] == 0u) {
            done_at[run] = now;
            finished++;
        }
    }
    putchar('\n');
    for (int i = 0; i < n; i++) {
        printf("%c: done at %u\n", name[i], (unsigned)done_at[i]);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAX 8

static char name[MAX];
static unsigned arrive[MAX], prio[MAX], work[MAX];
static uint32_t left[MAX], done_at[MAX];
static int n;
static uint32_t last = MAX - 1u;

/* Returns the task to run at tick now, or -1 for idle. */
static int schedule(uint32_t now)
{
    int best = -1;

    for (uint32_t k = 1u; k <= (uint32_t)n; k++) {
        int i = (int)((last + k) % (uint32_t)n);
        int ready = (now >= arrive[i]) && (left[i] > 0u);

        if (ready && ((best < 0) || (prio[i] > prio[best]))) {
            best = i;
        }
    }
    return best;
}

int main(void)
{
    uint32_t finished = 0u;

    while (n < MAX && scanf(" %c %u %u %u", &name[n], &arrive[n], &prio[n], &work[n]) == 4) {
        left[n] = work[n];
        n++;
    }
    for (uint32_t now = 0u; (finished < (uint32_t)n) && (now < 200u); now++) {
        int run = schedule(now);

        if (run < 0) {
            putchar('.');
            continue;
        }
        putchar(name[run]);
        last = (uint32_t)run;
        left[run]--;
        if (left[run] == 0u) {
            done_at[run] = now;
            finished++;
        }
    }
    putchar('\n');
    for (int i = 0; i < n; i++) {
        printf("%c: done at %u\n", name[i], (unsigned)done_at[i]);
    }
    return 0;
}
---tests
stdin: A 0 1 4 B 0 1 3 C 2 2 2
stdout:
ABCCABABA
A: done at 8
B: done at 7
C: done at 3
===
stdin: A 1 1 2 B 5 3 1 C 0 1 3
stdout:
CACACB
A: done at 3
B: done at 5
C: done at 4
===
stdin: X 0 2 2 Y 0 2 2 Z 0 2 2 W 0 1 1
stdout:
XYZXYZW
X: done at 3
Y: done at 4
Z: done at 5
W: done at 6
---hint
Перебирайте `k = 1 … n` и индекс `(last + k) % n`: так первой проверяется задача после последней выполненной. Готова задача, если `now >= arrive[i]` и работа осталась. Заменяйте лучшую, только если приоритет **строго** больше — тогда из равных останется первая найденная.
````
