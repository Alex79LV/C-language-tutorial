---
id: emb-4-6
title: Задачи и ОСРВ
summary: Когда главного цикла не хватает, задачи и их состояния, вытеснение по приоритетам, назначение приоритетов по периоду, загрузка процессора и время отклика, очереди, семафоры и мьютексы, инверсия приоритетов и наследование, взаимная блокировка, обработчики прерываний и ОСРВ, цена операционной системы.
sources: «Embedded Software Development with C», гл. 5 («Real-Time Operating Systems»: Task Scheduling, RTOS Events, When to Use RTOS); «Design Patterns for Embedded Systems in C», гл. 4 (4.1 «Basic Concurrency Concepts», 4.3 «Static Priority Pattern», 4.5 «Guarded Call Pattern», 4.6 «Queuing Pattern», 4.9 «Ordered Locking»); Тарасов А. «Си для встраиваемых систем» (2019), «Операционная система FreeRTOS»
---

## Когда главного цикла мало

Главный цикл с таблицей задач (урок [Время и главный цикл](#/l/emb-2-6)) работает, пока каждая задача **короткая**. Пусть регулятор должен срабатывать каждые 5 мс, а перерисовка экрана занимает 30 мс. В главном цикле регулятор будет ждать, пока экран не дорисуется. Можно порезать перерисовку на шаги-автоматы, но с каждой долгой задачей код становится всё запутаннее.

Операционная система реального времени (ОСРВ) решает это **вытеснением**: у каждой задачи свой стек и своя бесконечная функция, а планировщик в любой момент может прервать менее важную задачу ради более важной.

## Задачи и состояния

```text
            +--------- the event or the time came ---------+
            v                                               |
  ready -> running -> waits (a delay, a queue, a mutex) -> blocked
    ^         |
    +---------+ a more important task became ready
```

- **Выполняется** — одна задача на ядро.
- **Готова** — может работать, но процессор занят более важной.
- **Заблокирована** — ждёт времени, сообщения, семафора. Процессора не тратит.

Планировщик ОСРВ с фиксированными приоритетами устроен просто: выполняется **самая приоритетная из готовых**. Переключение (*context switch*) сохраняет регистры одной задачи в её стек и достаёт регистры другой. Оно происходит по прерыванию таймера ОС, по прерыванию от устройства или когда задача сама блокируется.

Задача в ОСРВ почти всегда — бесконечный цикл, который **ждёт**:

```c norun
/* FreeRTOS */
static void control_task(void *arg)
{
    TickType_t last = xTaskGetTickCount();

    (void)arg;
    for (;;) {
        regulate();
        vTaskDelayUntil(&last, pdMS_TO_TICKS(5));   /* blocked till the next 5 ms; not a busy loop */
    }
}

xTaskCreate(control_task, "control", 256, NULL, 3, NULL);   /* stack in words, priority 3 */
vTaskStartScheduler();                                      /* never returns */
```

## Вытеснение

Посмотрим, как планировщик раздаёт процессор трём задачам. У каждой — период (она становится готовой каждые столько мс) и время работы. Чем выше в списке, тем важнее:

```c
#include <stdio.h>
#include <stdint.h>

#define TASKS 3u

static const uint32_t period[TASKS] = { 5u, 10u, 20u };
static const uint32_t cost[TASKS]   = { 1u, 3u, 6u };

int main(void)
{
    uint32_t left[TASKS] = { 0u, 0u, 0u };

    for (uint32_t t = 0u; t < 40u; t++) {
        uint32_t run = TASKS;

        for (uint32_t i = 0u; i < TASKS; i++) {
            if ((t % period[i]) == 0u) {
                left[i] = cost[i];      /* a new job of task i */
            }
        }
        for (uint32_t i = TASKS; i > 0u; i--) {
            if (left[i - 1u] > 0u) {
                run = i - 1u;           /* the highest priority ready task wins */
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
    return 0;
}
```

Задача C часто прерывается, но успевает до своего следующего периода. Точки — процессор свободен (там он спит, урок [Сон](#/l/emb-4-4)).

## Как назначить приоритеты

Правило **монотонных частот** (*rate monotonic*): чем короче период, тем выше приоритет. Для независимых периодических задач это лучший выбор из фиксированных приоритетов.

Быстрая проверка — **загрузка** `U = Σ Cᵢ / Tᵢ` (время работы делить на период). Если она не больше границы, все задачи гарантированно успевают:

| Задач | Граница |
|---|---|
| 1 | 100 % |
| 2 | 82,8 % |
| 3 | 78,0 % |
| много | 69,3 % |

Граница — достаточное условие, а не необходимое: набор с загрузкой 90 % может и успевать. Точный ответ даёт **время отклика** — самое долгое время от готовности задачи до конца её работы. Для задачи `i` оно равно её собственному времени плюс время всех более приоритетных задач, которые успеют стать готовыми за это время:

```text
R = C_i + sum over j more important than i of ceil(R / T_j) * C_j
```

`R` есть с обеих сторон, поэтому его ищут повторением, начиная с `R = C_i`, пока число не перестанет меняться. Если `R ≤ T_i` — задача успевает.

## Связь между задачами

Общие глобальные переменные между задачами опасны так же, как между прерыванием и главным циклом (урок [Общие данные](#/l/emb-2-4)), только переключиться задача может где угодно. ОСРВ даёт готовые средства:

- **Очередь** — копирует сообщения от одной задачи к другой; читающая задача спит, пока очередь пуста. Лучший способ: нет общих данных — нет гонок.
- **Семафор** — сигнал «событие произошло». Типичное применение: обработчик прерывания отдаёт семафор, задача ждёт его и делает долгую работу.
- **Мьютекс** — замок на общий ресурс (шину I2C, дисплей): захватил, поработал, отпустил.

```c norun
static QueueHandle_t samples;                   /* xQueueCreate(16, sizeof(uint16_t)) */

static void adc_task(void *arg)
{
    for (;;) {
        uint16_t v = adc_read();

        if (xQueueSend(samples, &v, 0) != pdPASS) {
            overflow_count++;                   /* the queue is full: count, do not wait */
        }
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}

static void filter_task(void *arg)
{
    uint16_t v;

    for (;;) {
        if (xQueueReceive(samples, &v, portMAX_DELAY) == pdTRUE) {      /* sleeps while empty */
            filter_add(v);
        }
    }
}
```

> [!WARNING]
> В обработчике прерывания нельзя ждать. Там вызывают только функции с суффиксом `FromISR` (`xQueueSendFromISR`, `xSemaphoreGiveFromISR`), которые никогда не блокируются.

## Инверсия приоритетов

Самая известная беда ОСРВ. Низкоприоритетная задача L захватила мьютекс. Высокоприоритетная H хочет тот же мьютекс и ждёт. Тут становится готовой средняя M, которой мьютекс не нужен, — и вытесняет L. Теперь H ждёт не только L, но и M, хотя M менее важна. Так в 1997 году раз за разом перезапускался марсоход Mars Pathfinder.

Лечение — **наследование приоритета**: пока L держит мьютекс, нужный H, L работает с приоритетом H. В FreeRTOS мьютекс (`xSemaphoreCreateMutex`) делает это сам, а простой двоичный семафор — нет.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define TASKS 3u
#define NOBODY TASKS

typedef struct {
    char name;
    uint32_t priority;                  /* bigger is more important */
    uint32_t release;                   /* when it becomes ready */
    uint32_t plain;                     /* work before it needs the mutex */
    uint32_t locked;                    /* work while holding the mutex */
} task_t;

static void simulate(bool inheritance)
{
    task_t t[TASKS] = {
        { 'L', 1u, 0u, 0u, 4u },
        { 'H', 3u, 1u, 1u, 2u },
        { 'M', 2u, 2u, 5u, 0u }
    };
    uint32_t owner = NOBODY;

    printf("%s: ", inheritance ? "inheritance" : "plain mutex");
    for (uint32_t now = 0u; now < 14u; now++) {
        uint32_t run = NOBODY, best = 0u;

        for (uint32_t i = 0u; i < TASKS; i++) {
            bool ready = (now >= t[i].release) && ((t[i].plain + t[i].locked) > 0u);
            bool blocked = (t[i].plain == 0u) && (owner != NOBODY) && (owner != i);
            uint32_t prio = t[i].priority;

            if (inheritance && (owner == i)) {
                for (uint32_t j = 0u; j < TASKS; j++) {         /* someone more important waits for us */
                    if ((now >= t[j].release) && (t[j].plain == 0u) && (t[j].locked > 0u) && (j != i)) {
                        prio = (t[j].priority > prio) ? t[j].priority : prio;
                    }
                }
            }
            if (ready && !blocked && (prio > best)) {
                best = prio;
                run = i;
            }
        }
        if (run == NOBODY) {
            putchar('.');
        } else if (t[run].plain > 0u) {
            t[run].plain--;
            putchar(t[run].name);
        } else {
            owner = run;                /* takes the mutex (or already has it) */
            t[run].locked--;
            putchar(t[run].name);
            if (t[run].locked == 0u) {
                owner = NOBODY;
                if (t[run].name == 'H') {
                    printf(" <- H done at %u ", (unsigned)(now + 1u));
                }
            }
        }
    }
    putchar('\n');
}

int main(void)
{
    simulate(false);
    simulate(true);
    return 0;
}
```

Без наследования H заканчивает позже M, при наследовании — сразу, как L отпустит мьютекс.

## Взаимная блокировка

Задача 1 держит мьютекс шины и ждёт мьютекс дисплея, задача 2 — наоборот. Обе ждут вечно (*deadlock*). Правила:

- захватывать несколько мьютексов всегда в **одном порядке** (*ordered locking*);
- держать мьютекс как можно короче и не ждать внутри него ничего другого;
- ждать с ограничением времени и считать истёкшее ожидание ошибкой.

## Цена ОСРВ

- **Память**: у каждой задачи свой стек, его размер подбирают по наибольшей глубине (урок [Стек и куча](#/l/emb-2-2)); в FreeRTOS есть проверка переполнения стека задачи.
- **Сложность**: гонки, блокировки и инверсии — ошибки, которых в главном цикле не было; их труднее воспроизвести.
- **Предсказуемость**: время работы надо считать вместе с переключениями и обработчиками.
- **Сертификация**: в системах безопасности ОС тоже должна иметь сертификат, и это отдельные продукты.

Если задач немного и они короткие, главного цикла с таблицей или автоматов, которые обрабатывают события до конца (*run to completion*), обычно хватает. ОСРВ берут, когда есть долгие задачи рядом со срочными, сложные протоколы связи или стороннее ПО, которое написано под ОС.

```quiz
? Какую задачу выполняет планировщик с фиксированными приоритетами?
+ самую приоритетную из готовых
- ту, что дольше всех ждёт
- по очереди каждую

? Как назначают приоритеты по правилу монотонных частот?
+ чем короче период, тем выше приоритет
- чем дольше работа, тем выше приоритет
- всем одинаковые

? Загрузка трёх задач — 75 %. Успеют ли они при монотонных частотах?
+ да, это ниже границы 78 %
- нет
- нельзя сказать

? Что лечит наследование приоритета?
+ инверсию приоритетов
- взаимную блокировку
- переполнение стека задачи

? Задачи захватывают мьютексы шины и дисплея в разном порядке. Что может случиться?
+ взаимная блокировка
- инверсия приоритетов
- переполнение очереди
```

## Упражнения

````task
id: emb-ex-4-11
title: Упражнение E4-11. Расписание с вытеснением
---
Периодические задачи A, B, C… (до 5) перечислены по убыванию приоритета: `период время_работы`. Все становятся готовыми в момент 0, потом каждый период. В каждую миллисекунду работает самая приоритетная задача, у которой осталась работа.

Если задача снова становится готовой, а прошлая её работа **не закончена**, это пропуск срока: остаток прошлой работы отбрасывается, начинается новая.

Смоделируйте первые `H` мс (до 100). Выведите строку: на каждую миллисекунду букву задачи или `.`, затем пропуски — `X missed at T` по времени (в одно время — по порядку задач), или `no misses`.

Ввод: `H`, затем задачи.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned horizon, period[5], cost[5];
    int n = 0;

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    while (n < 5 && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned horizon, period[5], cost[5];
    uint32_t left[5] = { 0u, 0u, 0u, 0u, 0u };
    char line[101];
    char miss_task[500];
    uint32_t miss_time[500], misses = 0u;
    int n = 0;

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    while (n < 5 && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }
    for (uint32_t t = 0u; t < horizon; t++) {
        int run = -1;

        for (int i = 0; i < n; i++) {
            if ((t % period[i]) == 0u) {
                if (left[i] > 0u) {
                    miss_task[misses] = (char)('A' + i);
                    miss_time[misses] = t;
                    misses++;
                }
                left[i] = cost[i];
            }
        }
        for (int i = 0; (i < n) && (run < 0); i++) {
            if (left[i] > 0u) {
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
        printf("%c missed at %u\n", miss_task[k], (unsigned)miss_time[k]);
    }
    return 0;
}
---tests
stdin: 20 4 1 5 2 20 5
stdout:
ABBCABBCACBBACCBAB..
no misses
===
stdin: 24 4 2 6 2 12 3
stdout:
AABBAABBAACCAABBAABBAACC
C missed at 12
===
stdin: 10 3 1
stdout:
A..A..A..A
no misses
---hint
В каждую миллисекунду сначала выдайте новые работы (и проверьте, не осталась ли старая), потом найдите первую по порядку задачу с остатком работы.
````

````task
id: emb-ex-4-12
title: Упражнение E4-12. Время отклика
---
Задачи перечислены по убыванию приоритета: `период время_работы` (до 8). Для каждой найдите время отклика повторением: `R = C_i + Σ ceil(R / T_j) · C_j` по всем более приоритетным `j`. Начните с `R = C_i`, повторяйте, пока `R` не перестанет меняться. Если `R` стало больше периода задачи, остановитесь: задача не успевает.

Выведите для каждой задачи `X: R ok` или `X: over T` (`T` — её период). В конце — загрузку `load P.p%`: в десятых долях процента это сумма `Cᵢ · 1000 / Tᵢ`, где каждое деление целочисленное.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned period[8], cost[8];
    int n = 0;

    while (n < 8 && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned period[8], cost[8];
    int n = 0;
    uint32_t load = 0u;

    while (n < 8 && scanf("%u %u", &period[n], &cost[n]) == 2 && period[n] > 0u) {
        n++;
    }
    for (int i = 0; i < n; i++) {
        uint32_t r = cost[i], previous = 0u;

        while ((r != previous) && (r <= period[i])) {
            previous = r;
            r = cost[i];
            for (int j = 0; j < i; j++) {
                r += ((previous + period[j] - 1u) / period[j]) * cost[j];   /* ceil(previous / T_j) */
            }
        }
        if (r <= period[i]) {
            printf("%c: %u ok\n", 'A' + i, (unsigned)r);
        } else {
            printf("%c: over %u\n", 'A' + i, period[i]);
        }
    }
    for (int i = 0; i < n; i++) {
        load += (cost[i] * 1000u) / period[i];         /* tenths of a percent */
    }
    printf("load %u.%u%%\n", (unsigned)(load / 10u), (unsigned)(load % 10u));
    return 0;
}
---tests
stdin: 4 1 5 2 20 5
stdout:
A: 1 ok
B: 3 ok
C: 15 ok
load 90.0%
===
stdin: 5 2 7 3 30 4
stdout:
A: 2 ok
B: 5 ok
C: 28 ok
load 96.1%
===
stdin: 10 3 15 4 40 9
stdout:
A: 3 ok
B: 7 ok
C: 26 ok
load 79.1%
---hint
Деление с округлением вверх в целых числах: `(a + b - 1) / b`. Вложенный цикл: внешний — по задачам, средний — повторение, внутренний — сумма по более приоритетным.
````
