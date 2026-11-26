---
id: emb-5-4
title: Семафоры и мьютексы своими руками
summary: Ожидание без траты процессора, список ожидающих по приоритету, двоичный и счётный семафор, отложенная обработка прерывания, мьютекс с владельцем, наследование приоритета и чем мьютекс отличается от семафора.
sources: Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 3.4 «Semaphores», 3.5 «Thread Synchronization», 4.2 «Blocking semaphores»; Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 6 (Отложенная обработка прерываний, Бинарный семафор, Счетный семафор), гл. 10 «Мьютексы» (Задача привратник); Siewert S., Pratt J. «Real-Time Embedded Components and Systems» (2016), гл. 6 «Multiresource Services»
---

## Ждать, не тратя процессор

Самый простой семафор — переменная-счётчик и цикл ожидания:

```c norun
void sem_wait_spin(volatile int32_t *s)
{
    disable_interrupts();
    while (*s <= 0) {               /* busy wait: the CPU spins */
        enable_interrupts();        /* let others give the semaphore */
        disable_interrupts();
    }
    (*s)--;
    enable_interrupts();
}
```

Так начинает Valvano. Работает, но ждущая задача сжигает весь свой квант времени. Настоящее ядро делает иначе: если ждать нужно, задача **уходит из списка готовых** в список ожидания семафора, и планировщик о ней забывает. Отдача семафора смотрит в этот список и будит одну задачу.

```c norun
void sem_take(sem_t *s)                     /* in the kernel, interrupts disabled */
{
    if (s->count > 0) {
        s->count--;                         /* free: take it and go on */
    } else {
        block(current, &s->waiting);        /* leave the ready list */
        schedule();                         /* someone else runs; we come back with the token */
    }
}

void sem_give(sem_t *s)
{
    if (list_empty(&s->waiting)) {
        s->count++;                         /* nobody waits: keep the token */
    } else {
        make_ready(list_take_first(&s->waiting));   /* hand the token directly */
        if (it is more important than current) { schedule(); }
    }
}
```

Важная деталь: когда кто-то ждёт, `give` **не увеличивает** счётчик, а передаёт «жетон» прямо разбуженной задаче. Иначе между пробуждением и запуском третья задача успела бы перехватить семафор.

## Кого будить первым

Список ожидания в FreeRTOS упорядочен **по приоритету**, а среди равных — по порядку прихода. Так более важная задача не застрянет за менее важной. Valvano для простоты будит по кругу; это честно, но не годится, когда задачи разной важности.

## Двоичный и счётный

- **Двоичный** семафор (0 или 1) — сигнал «событие произошло». Классика — **отложенная обработка прерывания**: обработчик только отдаёт семафор (`xSemaphoreGiveFromISR`) и выходит, а долгую работу делает задача, которая его ждёт. Обработчик короткий, а работа идёт с приоритетом задачи, который выбирает разработчик.
- **Счётный** семафор считает события или свободные ресурсы. Если прерывания приходят быстрее, чем задача их обрабатывает, двоичный семафор «склеит» несколько событий в одно, а счётный запомнит каждое. Пул из N буферов — счётный семафор со значением N: взять буфер — `take`, вернуть — `give`.

Модель: прерывание приходит в моменты из таблицы, задача на каждое событие тратит 2 тика. Сравним двоичный и счётный семафор:

```c
#include <stdio.h>
#include <stdint.h>

static const uint32_t irq_at[] = { 1u, 2u, 3u, 9u, 15u, 16u };
#define IRQS (sizeof irq_at / sizeof irq_at[0])

static void simulate(uint32_t max_count)
{
    uint32_t count = 0u, busy = 0u, handled = 0u, next = 0u;

    for (uint32_t now = 0u; now < 24u; now++) {
        if ((next < IRQS) && (irq_at[next] == now)) {       /* the ISR: xSemaphoreGiveFromISR */
            next++;
            if (count < max_count) {
                count++;
            }
        }
        if (busy > 0u) {
            busy--;                                         /* the task is still working */
        } else if (count > 0u) {                            /* the task: xSemaphoreTake */
            count--;
            handled++;
            busy = 1u;                                      /* this tick plus one more */
        } else {
            /* the task is blocked: no CPU used */
        }
    }
    printf("%s semaphore: %u of %u events handled\n", max_count == 1u ? "binary  " : "counting",
           (unsigned)handled, (unsigned)IRQS);
}

int main(void)
{
    simulate(1u);
    simulate(10u);
    return 0;
}
```

## Мьютекс — не просто двоичный семафор

Мьютекс защищает **ресурс**: шину, дисплей, общую структуру. Внешне это двоичный семафор, но с тремя отличиями:

1. У мьютекса есть **владелец**. Отпустить его может только тот, кто захватил. Семафор может отдать кто угодно, в том числе обработчик прерывания, — поэтому мьютекс из прерывания не берут и не отдают.
2. **Наследование приоритета**: пока владельца ждёт более важная задача, владелец работает с её приоритетом и не даёт средним задачам вклиниться (урок [Задачи и ОСРВ](#/l/emb-4-6), инверсия приоритетов). Когда отпускает — возвращает свой.
3. **Рекурсивный** мьютекс владелец может захватить повторно (счётчик вложенности), например из функции, которую вызывает сам под тем же мьютексом.

```c norun
void mutex_lock(mutex_t *m)
{
    if (m->owner == NULL) {
        m->owner = current;
    } else {
        if (current->prio > m->owner->prio) {
            set_priority(m->owner, current->prio);     /* inheritance */
        }
        block(current, &m->waiting);
        schedule();                                    /* back here as the new owner */
    }
}

void mutex_unlock(mutex_t *m)
{
    set_priority(current, current->base_prio);         /* give the borrowed priority back */
    m->owner = list_take_first(&m->waiting);           /* the most important waiter, or NULL */
    if (m->owner != NULL) {
        make_ready(m->owner);
        schedule();
    }
}
```

Наследование лечит инверсию, но не всё:

- если задача держит **несколько** мьютексов, вернуть «свой» приоритет нужно с учётом тех, что ещё не отпущены (FreeRTOS упрощает: снижает приоритет, только когда отпущены все);
- от **взаимной блокировки** наследование не спасает — помогает только единый порядок захвата.

## Задача-привратник

Часто лучше вообще обойтись без мьютекса. Ресурсом (например, выводом в UART) владеет одна задача — **привратник** (*gatekeeper*), а остальные присылают ей сообщения через очередь. Ни инверсии, ни блокировок: ресурс трогает только одна задача. Очереди — тема следующего урока.

```quiz
? Чем блокирующий семафор лучше цикла ожидания?
+ ждущая задача не занимает процессор: она убрана из списка готовых
- он быстрее отдаётся
- ему не нужен счётчик

? Кто-то ждёт семафор, и его отдают. Что происходит со счётчиком?
+ не меняется: жетон сразу передаётся разбуженной задаче
- увеличивается на 1
- обнуляется

? Прерывания пришли трижды, пока задача была занята. Что запомнит двоичный семафор?
+ одно событие
- три события
- ни одного

? Чем мьютекс отличается от двоичного семафора?
+ у него есть владелец и наследование приоритета
- он может считать до 10
- его можно отдавать из прерывания

? Что не лечит наследование приоритета?
+ взаимную блокировку
- инверсию приоритетов
- ожидание высокоприоритетной задачи за средней
```

## Упражнения

````task
id: emb-ex-5-7
title: Упражнение E5-7. Счётный семафор
---
Реализуйте счётный семафор со списком ожидания. Ввод: начальное значение `K`, число задач `N` (до 8), затем `N` пар `имя приоритет`, затем команды до конца ввода:

- `take X` — задача X берёт семафор. Если счётчик больше 0, он уменьшается: вывод `X takes, count C`. Иначе X встаёт в список ожидания: `X waits`.
- `give X` — задача X отдаёт семафор. Если кто-то ждёт, будится самый приоритетный (из равных — пришедший раньше), счётчик не меняется: `X gives to Y`. Иначе счётчик растёт: `X gives, count C`.
- `timeout X` — X перестаёт ждать: `X timed out`. Если X не ждала: `X is not waiting`.

Заблокированная задача не может выполнять команды: на `take` или `give` от неё выведите `X is blocked`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAX 8

static char name[MAX];
static unsigned prio[MAX];
static int waiting[MAX];                /* 0: not waiting; otherwise the arrival order */
static int n, count, arrivals;

static int find(char c)
{
    for (int i = 0; i < n; i++) {
        if (name[i] == c) {
            return i;
        }
    }
    return -1;
}

int main(void)
{
    char cmd[16], who;

    if (scanf("%d %d", &count, &n) != 2 || n > MAX) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf(" %c %u", &name[i], &prio[i]) != 2) {
            return 1;
        }
    }
    while (scanf("%15s %c", cmd, &who) == 2) {
        int t = find(who);

        if (t < 0) {
            continue;
        }
        /* your code */
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAX 8

static char name[MAX];
static unsigned prio[MAX];
static int waiting[MAX];                /* 0: not waiting; otherwise the arrival order */
static int n, count, arrivals;

static int find(char c)
{
    for (int i = 0; i < n; i++) {
        if (name[i] == c) {
            return i;
        }
    }
    return -1;
}

/* The waiter to wake: the highest priority, among equal ones the earliest; -1 if none. */
static int first_waiter(void)
{
    int best = -1;

    for (int i = 0; i < n; i++) {
        if (waiting[i] == 0) {
            continue;
        }
        if ((best < 0) || (prio[i] > prio[best]) || ((prio[i] == prio[best]) && (waiting[i] < waiting[best]))) {
            best = i;
        }
    }
    return best;
}

int main(void)
{
    char cmd[16], who;

    if (scanf("%d %d", &count, &n) != 2 || n > MAX) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf(" %c %u", &name[i], &prio[i]) != 2) {
            return 1;
        }
    }
    while (scanf("%15s %c", cmd, &who) == 2) {
        int t = find(who);

        if (t < 0) {
            continue;
        }
        if (strcmp(cmd, "timeout") == 0) {
            if (waiting[t] != 0) {
                waiting[t] = 0;
                printf("%c timed out\n", who);
            } else {
                printf("%c is not waiting\n", who);
            }
        } else if (waiting[t] != 0) {
            printf("%c is blocked\n", who);
        } else if (strcmp(cmd, "take") == 0) {
            if (count > 0) {
                count--;
                printf("%c takes, count %d\n", who, count);
            } else {
                waiting[t] = ++arrivals;
                printf("%c waits\n", who);
            }
        } else if (strcmp(cmd, "give") == 0) {
            int w = first_waiter();

            if (w >= 0) {
                waiting[w] = 0;
                printf("%c gives to %c\n", who, name[w]);
            } else {
                count++;
                printf("%c gives, count %d\n", who, count);
            }
        } else {
            /* unknown command: ignore */
        }
    }
    return 0;
}
---tests
stdin: 1 3 A 1 B 2 C 3 take A take B take C give A give C give B
stdout:
A takes, count 0
B waits
C waits
A gives to C
C gives to B
B gives, count 1
===
stdin: 2 4 P 1 Q 1 R 1 S 2 take P take Q take R take S take R timeout R give P give Q timeout Q
stdout:
P takes, count 1
Q takes, count 0
R waits
S waits
R is blocked
R timed out
P gives to S
Q gives, count 1
Q is not waiting
===
stdin: 0 2 T 5 I 9 take T give I give I take T take T
stdout:
T waits
I gives to T
I gives, count 1
T takes, count 0
T waits
---hint
Номер прихода в `waiting[i]` заодно говорит, ждёт ли задача. Выбор разбуженной — отдельная функция: наибольший приоритет, при равенстве — меньший номер прихода.
````

````task
id: emb-ex-5-8
title: Упражнение E5-8. Мьютекс с наследованием
---
Один мьютекс и задачи (до 8) со своими базовыми приоритетами. Ввод: `N`, затем `N` пар `имя приоритет`, затем команды до конца ввода:

- `lock X` — если мьютекс свободен, X становится владельцем. Иначе X ждёт (заблокированная задача команд не выполняет: тогда выведите только `X is blocked`).
- `unlock X` — если X не владелец, выведите `X is not the owner`. Иначе владельцем становится самый приоритетный ожидающий по **базовому** приоритету (из равных — пришедший раньше) и перестаёт ждать, либо мьютекс освобождается.

Текущий приоритет владельца — наибольший из его базового и базовых приоритетов всех ожидающих; у остальных задач он равен базовому.

После каждой выполненной команды выведите `команда X: owner=O prio=P waiting=список`, где `O` — владелец (или `-`, тогда без `prio=`), `P` — его текущий приоритет, список — имена ожидающих в порядке очереди через запятую или `-`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAX 8

static char name[MAX];
static unsigned base[MAX];
static int queue[MAX], queued;          /* waiting tasks in arrival order */
static int n, owner = -1;

static int find(char c)
{
    for (int i = 0; i < n; i++) {
        if (name[i] == c) {
            return i;
        }
    }
    return -1;
}

int main(void)
{
    char cmd[16], who;

    if (scanf("%d", &n) != 1 || n > MAX) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf(" %c %u", &name[i], &base[i]) != 2) {
            return 1;
        }
    }
    while (scanf("%15s %c", cmd, &who) == 2) {
        int t = find(who);

        if (t < 0) {
            continue;
        }
        /* your code */
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAX 8

static char name[MAX];
static unsigned base[MAX];
static int queue[MAX], queued;          /* waiting tasks in arrival order */
static int n, owner = -1;

static int find(char c)
{
    for (int i = 0; i < n; i++) {
        if (name[i] == c) {
            return i;
        }
    }
    return -1;
}

static int is_waiting(int t)
{
    for (int k = 0; k < queued; k++) {
        if (queue[k] == t) {
            return 1;
        }
    }
    return 0;
}

/* The owner's current priority: its own or inherited from the waiters. */
static unsigned owner_priority(void)
{
    unsigned p = base[owner];

    for (int k = 0; k < queued; k++) {
        if (base[queue[k]] > p) {
            p = base[queue[k]];
        }
    }
    return p;
}

static void print_state(const char *cmd, char who)
{
    printf("%s %c: owner=", cmd, who);
    if (owner < 0) {
        printf("-");
    } else {
        printf("%c prio=%u", name[owner], owner_priority());
    }
    printf(" waiting=");
    if (queued == 0) {
        printf("-");
    }
    for (int k = 0; k < queued; k++) {
        printf("%s%c", k > 0 ? "," : "", name[queue[k]]);
    }
    printf("\n");
}

int main(void)
{
    char cmd[16], who;

    if (scanf("%d", &n) != 1 || n > MAX) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf(" %c %u", &name[i], &base[i]) != 2) {
            return 1;
        }
    }
    while (scanf("%15s %c", cmd, &who) == 2) {
        int t = find(who);

        if (t < 0) {
            continue;
        }
        if (is_waiting(t)) {
            printf("%c is blocked\n", who);
            continue;
        }
        if (strcmp(cmd, "lock") == 0) {
            if (owner < 0) {
                owner = t;
            } else if (owner != t) {
                queue[queued++] = t;
            } else {
                /* already the owner: nothing to do */
            }
        } else if (strcmp(cmd, "unlock") == 0) {
            if (owner != t) {
                printf("%c is not the owner\n", who);
                continue;
            }
            owner = -1;
            if (queued > 0) {
                int best = 0;

                for (int k = 1; k < queued; k++) {
                    if (base[queue[k]] > base[queue[best]]) {
                        best = k;
                    }
                }
                owner = queue[best];
                for (int k = best; k < queued - 1; k++) {
                    queue[k] = queue[k + 1];
                }
                queued--;
            }
        } else {
            continue;
        }
        print_state(cmd, who);
    }
    return 0;
}
---tests
stdin: 3 L 1 M 2 H 3 lock L lock H lock M unlock L unlock H unlock M
stdout:
lock L: owner=L prio=1 waiting=-
lock H: owner=L prio=3 waiting=H
lock M: owner=L prio=3 waiting=H,M
unlock L: owner=H prio=3 waiting=M
unlock H: owner=M prio=2 waiting=-
unlock M: owner=- waiting=-
===
stdin: 2 A 1 B 1 lock A unlock B lock B lock A unlock A unlock B
stdout:
lock A: owner=A prio=1 waiting=-
B is not the owner
lock B: owner=A prio=1 waiting=B
lock A: owner=A prio=1 waiting=B
unlock A: owner=B prio=1 waiting=-
unlock B: owner=- waiting=-
===
stdin: 4 W 1 X 4 Y 2 Z 4 lock W lock Y lock X lock Z unlock W unlock X unlock Z unlock Y
stdout:
lock W: owner=W prio=1 waiting=-
lock Y: owner=W prio=2 waiting=Y
lock X: owner=W prio=4 waiting=Y,X
lock Z: owner=W prio=4 waiting=Y,X,Z
unlock W: owner=X prio=4 waiting=Y,Z
unlock X: owner=Z prio=4 waiting=Y
unlock Z: owner=Y prio=2 waiting=-
unlock Y: owner=- waiting=-
---hint
Очередь ожидающих — массив номеров в порядке прихода. Текущий приоритет владельца не нужно хранить: его можно вычислить каждый раз как максимум базовых приоритетов владельца и ожидающих. При `unlock` найдите в очереди первый максимум по базовому приоритету и удалите его сдвигом.
````
