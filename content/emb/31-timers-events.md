---
id: emb-5-6
title: Таймеры, группы событий, уведомления
summary: Программные таймеры и задача-демон, список таймеров по времени срабатывания, однократные и периодические таймеры без дрейфа, группы событий с ожиданием «все» и «любой», точка синхронизации, уведомления задач как лёгкая замена семафору.
sources: Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 7 «Программные таймеры» (Контекст программного таймера, Очередь команд таймера), гл. 11 «Группы событий» (Ожидание событий, Создание точки синхронизации), гл. 12 «Уведомления»; Eliasz A. «Zephyr RTOS Embedded C Programming» (2024), гл. «Zephyr RTOS Multithreading»; Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 3.3.8 «Periodic tasks»
---

## Программные таймеры

Аппаратных таймеров у микроконтроллера несколько, а «сделай это через 500 мс» нужно в десятке мест. Программный таймер — это запись «вызвать функцию `callback` в момент `expiry`», а ядро проверяет такие записи каждый тик.

В FreeRTOS функции таймеров выполняет специальная **задача-демон** (*timer service task*), а не прерывание тика. Отсюда правила:

- функция таймера **не должна блокироваться** и должна быть короткой: пока она работает, другие таймеры ждут;
- точность — тик плюс задержка, пока демон получит процессор (его приоритет задают в `configTIMER_TASK_PRIORITY`);
- `xTimerStart`, `xTimerStop`, `xTimerChangePeriod` из задач лишь кладут **команду** в очередь демона; если она полна, команда не пройдёт.

Таймер бывает **однократный** (сработал и остановился) и **периодический** (*auto-reload*). У периодического следующее срабатывание отсчитывают от **прошлого времени срабатывания**, а не от момента, когда отработала функция, — иначе период поплывёт, как у `vTaskDelay`.

## Список таймеров

Таймеры хранят в списке, **упорядоченном по времени срабатывания**. Тику нужно смотреть только в голову: если первый таймер ещё не созрел, остальные тем более. Вставка нового таймера — проход по списку до нужного места.

```c
#include <stdio.h>
#include <stdint.h>

#define MAXT 4u

typedef struct {
    const char *name;
    uint32_t expiry;
    uint32_t period;
    int periodic;
} soft_timer_t;

static soft_timer_t list[MAXT];            /* sorted by expiry */
static uint32_t used;

/* Inserts after all timers with the same or earlier expiry: equal ones fire in start order. */
static void insert(soft_timer_t t)
{
    uint32_t i = used;

    while ((i > 0u) && (list[i - 1u].expiry > t.expiry)) {
        list[i] = list[i - 1u];
        i--;
    }
    list[i] = t;
    used++;
}

/* The tick: fire all timers that are due now, they are at the head of the list. */
static void tick(uint32_t now)
{
    while ((used > 0u) && (list[0].expiry == now)) {
        soft_timer_t t = list[0];

        for (uint32_t i = 1u; i < used; i++) {
            list[i - 1u] = list[i];
        }
        used--;
        printf("%2u: %s\n", (unsigned)now, t.name);
        if (t.periodic) {
            t.expiry += t.period;               /* from the planned time: no drift */
            insert(t);
        }
    }
}

int main(void)
{
    insert((soft_timer_t){ "blink", 4u, 4u, 1 });
    insert((soft_timer_t){ "timeout", 10u, 0u, 0 });
    insert((soft_timer_t){ "poll", 6u, 6u, 1 });
    for (uint32_t now = 1u; now <= 16u; now++) {
        tick(now);
    }
    return 0;
}
```

Сдвиг массива при удалении головы стоит O(n). Ядра используют связные списки, а в некоторых (так делали в uC/OS и в ядре Linux старых версий) хранят в узле не абсолютное время, а **разницу** с предыдущим таймером — *дельта-список*: тик уменьшает только число в голове.

## Группы событий

Семафор говорит «одно событие произошло». Иногда задаче нужно дождаться **комбинации**: «данные датчика готовы **и** связь установлена» или «нажата **любая** из трёх кнопок». Группа событий — это слово битов (в FreeRTOS 24 бита) и ожидание по маске:

```c norun
#define EV_SENSOR (1u << 0)
#define EV_LINK   (1u << 1)

/* Wait until both bits are set, clear them on exit, no timeout. */
EventBits_t bits = xEventGroupWaitBits(events, EV_SENSOR | EV_LINK,
                                       pdTRUE,          /* clear on exit */
                                       pdTRUE,          /* wait for all */
                                       portMAX_DELAY);
```

- `wait for all = pdFALSE` — достаточно любого бита из маски;
- `clear on exit = pdTRUE` — дождавшись, задача сбросит биты маски (атомарно, внутри ядра);
- `xEventGroupSetBits` проверяет **всех** ожидающих: одни и те же биты могут разбудить несколько задач, а сброс по `clear on exit` делается после проверки всех.

Особый случай — **точка синхронизации** (`xEventGroupSync`, барьер): каждая из N задач ставит свой бит и ждёт, пока будут поставлены все. Так задачи начинают следующий этап одновременно.

> [!WARNING]
> `xEventGroupSetBitsFromISR` не меняет биты сразу: из прерывания нельзя за неизвестное время перебрать всех ожидающих, поэтому команда уходит в очередь задачи-демона. Значит, нужны включённые программные таймеры, и биты поставятся чуть позже.

## Уведомления задач

У каждой задачи FreeRTOS есть 32-битное **значение уведомления** и признак «есть уведомление». Отправить его можно прямо задаче, без отдельного объекта:

```c norun
/* ISR: like giving a counting semaphore, but without a semaphore */
vTaskNotifyGiveFromISR(uart_task, &woken);
portYIELD_FROM_ISR(woken);

/* The task: like taking it; pdTRUE clears the count, pdFALSE decrements it */
uint32_t events = ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
```

Уведомление может работать как двоичный или счётный семафор, как группа событий (`eSetBits`) или как ящик на одно 32-битное значение (`eSetValueWithOverwrite`). Оно быстрее и не тратит память на объект. Ограничения (Мединцев, гл. 12):

- получатель — ровно **одна** задача;
- уведомить можно только задачу — из прерывания или из другой задачи; обработчику прерывания уведомление не отправишь;
- отправитель не может ждать, пока получатель освободится, как ждут места в очереди.

| Что нужно | Средство |
|---|---|
| передать данные | очередь |
| одно событие, один получатель | уведомление |
| счёт событий, несколько получателей | счётный семафор |
| комбинация условий | группа событий |
| защитить ресурс | мьютекс или задача-привратник |
| сделать что-то позже или периодически | программный таймер |

```quiz
? Где выполняются функции программных таймеров FreeRTOS?
+ в задаче-демоне таймеров
- в прерывании тика
- в задаче, которая запустила таймер

? Почему функция таймера не должна блокироваться?
+ пока она ждёт, не срабатывают другие таймеры
- таймер удалится
- она выполняется в прерывании

? Периодический таймер с периодом 10 сработал в 20, а функция отработала к 23. Когда следующее срабатывание?
+ в 30
- в 33
- в 31

? Две задачи ждут один и тот же бит с clear on exit. Бит поставили. Сколько задач проснётся?
+ обе: сброс делается после проверки всех ожидающих
- одна, самая приоритетная
- ни одной

? Когда уведомление задачи не годится вместо семафора?
+ когда событие должны получать несколько задач
- когда событие приходит из прерывания
- когда нужен счёт событий
```

## Упражнения

````task
id: emb-ex-5-11
title: Упражнение E5-11. Служба таймеров
---
Реализуйте службу программных таймеров со списком, упорядоченным по времени срабатывания. Ввод — команды по возрастанию времени `T` (не больше 100):

- `T start имя период режим` — запустить таймер (`режим`: `1` периодический, `0` однократный): он сработает в `T + период`. Если таймер с таким именем уже запущен, он перезапускается: старая запись удаляется.
- `T stop имя` — остановить, если запущен.

Моделируйте тики от 0 до `H` включительно (`H` — первое число ввода). На каждом тике **сначала** выполните команды этого тика, **потом** вызовите все таймеры, у которых время срабатывания равно текущему: в порядке списка, а среди равных по времени — в порядке, в котором они попали в список. Срабатывание печатает `T: имя`; периодический таймер снова встаёт в список на `срабатывание + период`.

Имена — до 7 латинских букв, таймеров не больше 8.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXT 8u

typedef struct {
    char name[8];
    uint32_t expiry, period;
    int periodic;
} soft_timer_t;

static soft_timer_t list[MAXT];         /* sorted by expiry */
static uint32_t used;

int main(void)
{
    unsigned horizon, t, period;
    int mode, have = 0;
    char cmd[8], name[8];

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    have = (scanf("%u %7s %7s", &t, cmd, name) == 3);
    for (uint32_t now = 0u; now <= horizon; now++) {
        while (have && t == now) {
            if (strcmp(cmd, "start") == 0 && scanf("%u %d", &period, &mode) == 2) {
                /* your code: (re)start the timer */
            } else {
                /* your code: stop the timer */
            }
            have = (scanf("%u %7s %7s", &t, cmd, name) == 3);
        }
        /* your code: fire the due timers */
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXT 8u

typedef struct {
    char name[8];
    uint32_t expiry, period;
    int periodic;
} soft_timer_t;

static soft_timer_t list[MAXT];         /* sorted by expiry */
static uint32_t used;

static void remove_at(uint32_t i)
{
    for (; i + 1u < used; i++) {
        list[i] = list[i + 1u];
    }
    used--;
}

static void remove_name(const char *name)
{
    for (uint32_t i = 0u; i < used; i++) {
        if (strcmp(list[i].name, name) == 0) {
            remove_at(i);
            return;
        }
    }
}

/* Inserts after all timers with the same or earlier expiry. */
static void insert(const soft_timer_t *t)
{
    uint32_t i = used;

    if (used == MAXT) {
        return;
    }
    while ((i > 0u) && (list[i - 1u].expiry > t->expiry)) {
        list[i] = list[i - 1u];
        i--;
    }
    list[i] = *t;
    used++;
}

int main(void)
{
    unsigned horizon, t, period;
    int mode, have = 0;
    char cmd[8], name[8];

    if (scanf("%u", &horizon) != 1 || horizon > 100u) {
        return 1;
    }
    have = (scanf("%u %7s %7s", &t, cmd, name) == 3);
    for (uint32_t now = 0u; now <= horizon; now++) {
        while (have && t == now) {
            if (strcmp(cmd, "start") == 0 && scanf("%u %d", &period, &mode) == 2) {
                soft_timer_t nt;

                remove_name(name);
                strcpy(nt.name, name);
                nt.period = period;
                nt.periodic = mode;
                nt.expiry = now + period;
                insert(&nt);
            } else {
                remove_name(name);
            }
            have = (scanf("%u %7s %7s", &t, cmd, name) == 3);
        }
        while ((used > 0u) && (list[0].expiry == now)) {
            soft_timer_t due = list[0];

            remove_at(0u);
            printf("%u: %s\n", (unsigned)now, due.name);
            if (due.periodic) {
                due.expiry += due.period;
                insert(&due);
            }
        }
    }
    return 0;
}
---tests
stdin: 12 0 start led 3 1 0 start once 5 0 7 stop led
stdout:
3: led
5: once
6: led
===
stdin: 20 0 start a 4 1 0 start b 2 1 6 start a 5 1 15 stop b
stdout:
2: b
4: a
4: b
6: b
8: b
10: b
11: a
12: b
14: b
16: a
===
stdin: 10 1 start x 3 0 2 start y 2 0 4 start x 4 0 5 start z 3 1 9 stop z
stdout:
4: y
8: x
8: z
---hint
Нужны три вспомогательные функции: удалить элемент по номеру (сдвиг), удалить по имени, вставить с сохранением порядка (сдвигать вправо, пока впереди время **больше**). Срабатывание: пока голова списка созрела — снять её, напечатать, а периодический таймер вставить снова.
````

````task
id: emb-ex-5-12
title: Упражнение E5-12. Группа событий
---
Смоделируйте группу событий (8 бит, сначала все 0) и ожидающие задачи. Команды идут по порядку:

- `set X маска` — источник X ставит биты (маска шестнадцатеричная). Затем проверяются **все** ожидающие задачи в порядке начала ожидания: задача просыпается, если её условие выполнено, — вывод `name wakes, bits=BB` (значение группы **до** сброса). Биты задач с `clear` копятся и сбрасываются **после** проверки всех. Если никто не проснулся, вывод `X sets, bits=BB`.
- `wait имя маска all|any clear|keep` — задача начинает ждать. Если условие уже выполнено, она не ждёт: `name passes, bits=BB`, и при `clear` биты маски сразу сбрасываются. Иначе `name waits`.
- `clear X маска` — сбросить биты: `X clears, bits=BB`.

`all` — нужны все биты маски, `any` — хотя бы один. `BB` — две шестнадцатеричные цифры, заглавные. В конце выведите `bits=BB` и имена всё ещё ждущих задач через пробел (или `none`).
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXW 8

typedef struct {
    char name[8];
    uint32_t mask;
    int all, clear;
} waiter_t;

static waiter_t w[MAXW];
static int nw;
static uint32_t bits;

int main(void)
{
    char cmd[8], who[8], how[8], clr[8];
    unsigned mask;

    while (scanf("%7s %7s %x", cmd, who, &mask) == 3) {
        if (strcmp(cmd, "wait") == 0 && scanf("%7s %7s", how, clr) == 2) {
            /* your code */
        } else if (strcmp(cmd, "set") == 0) {
            /* your code */
        } else {
            /* your code */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXW 8

typedef struct {
    char name[8];
    uint32_t mask;
    int all, clear;
} waiter_t;

static waiter_t w[MAXW];
static int nw;
static uint32_t bits;

static int satisfied(const waiter_t *x)
{
    return x->all ? ((bits & x->mask) == x->mask) : ((bits & x->mask) != 0u);
}

int main(void)
{
    char cmd[8], who[8], how[8], clr[8];
    unsigned mask;

    while (scanf("%7s %7s %x", cmd, who, &mask) == 3) {
        if (strcmp(cmd, "wait") == 0 && scanf("%7s %7s", how, clr) == 2) {
            waiter_t x;

            strcpy(x.name, who);
            x.mask = mask & 0xFFu;
            x.all = (strcmp(how, "all") == 0);
            x.clear = (strcmp(clr, "clear") == 0);
            if (satisfied(&x)) {
                printf("%s passes, bits=%02X\n", who, (unsigned)bits);
                if (x.clear) {
                    bits &= ~x.mask;
                }
            } else if (nw < MAXW) {
                w[nw++] = x;
                printf("%s waits\n", who);
            } else {
                /* no room: ignore */
            }
        } else if (strcmp(cmd, "set") == 0) {
            uint32_t to_clear = 0u;
            int woke = 0, k = 0;

            bits |= mask & 0xFFu;
            for (int i = 0; i < nw; i++) {
                if (satisfied(&w[i])) {
                    printf("%s wakes, bits=%02X\n", w[i].name, (unsigned)bits);
                    if (w[i].clear) {
                        to_clear |= w[i].mask;
                    }
                    woke = 1;
                } else {
                    w[k++] = w[i];              /* still waiting: keep the order */
                }
            }
            nw = k;
            if (!woke) {
                printf("%s sets, bits=%02X\n", who, (unsigned)bits);
            }
            bits &= ~to_clear;
        } else {
            bits &= ~(mask & 0xFFu);
            printf("%s clears, bits=%02X\n", who, (unsigned)bits);
        }
    }
    printf("bits=%02X\n", (unsigned)bits);
    if (nw == 0) {
        printf("none\n");
    } else {
        for (int i = 0; i < nw; i++) {
            printf("%s%s", i > 0 ? " " : "", w[i].name);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: wait ctrl 3 all clear set adc 1 set link 2 wait log 1 any keep
stdout:
ctrl waits
adc sets, bits=01
ctrl wakes, bits=03
log waits
bits=00
log
===
stdin: wait a 4 any clear wait b 4 any clear wait c 6 all keep set isr 4 set isr 2 set isr 4
stdout:
a waits
b waits
c waits
a wakes, bits=04
b wakes, bits=04
isr sets, bits=02
c wakes, bits=06
bits=06
none
===
stdin: set x F clear y 3 wait t1 C all clear wait t2 1 any keep set z 1 wait t3 30 any keep
stdout:
x sets, bits=0F
y clears, bits=0C
t1 passes, bits=0C
t2 waits
t2 wakes, bits=01
t3 waits
bits=01
t3
---hint
Удобна функция `satisfied`: для `all` — `(bits & mask) == mask`, для `any` — `(bits & mask) != 0`. При `set` пройдите по ожидающим, разбуженных уберите, оставшихся сдвиньте к началу массива, а маски для сброса копите в отдельной переменной и примените после цикла.
````
