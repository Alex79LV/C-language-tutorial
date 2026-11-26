---
id: emb-5-5
title: Очереди сообщений
summary: Очередь ОСРВ изнутри — кольцевой буфер с копированием элементов и двумя списками ожидания, тайм-ауты, отправка из прерывания, данные по значению и по указателю, ящик на одно сообщение, сообщения из нескольких источников, расчёт длины очереди.
sources: Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 5 «Управление очередями» (Блокировка задач, Получение из нескольких источников, Данные переменной длины, Проблема использования очередей); Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 4.3 «First In First Out Queue»; Eliasz A. «Zephyr RTOS Embedded C Programming» (2024), гл. «Message Queues, Pipes, Mailboxes, and Workqueues»; White E. «Making Embedded Systems», 2-е изд. (2024), гл. 7 «Circular Buffers»
---

## Из чего сделана очередь

Очередь ОСРВ — это знакомый кольцевой буфер (урок [Последовательный порт](#/l/uart-protocol)) плюс две вещи:

1. элементы **копируются** внутрь очереди и обратно, поэтому размер элемента задаётся при создании (`xQueueCreate(length, item_size)`), а сам элемент может быть структурой;
2. у очереди **два списка ожидания**: задачи, которые ждут места (очередь полна), и задачи, которые ждут данных (очередь пуста).

```c norun
typedef struct {
    uint8_t *storage;              /* length * item_size bytes */
    uint32_t item_size, length;
    uint32_t head, count;          /* read position and the number of items */
    list_t wait_send, wait_receive;
} queue_t;
```

`send` копирует элемент в хвост; если в списке ждущих данных кто-то есть, будит самого важного. `receive` копирует элемент из головы; если кто-то ждал места — будит его. Если операция невозможна, задача блокируется не дольше заданного **тайм-аута**: `0` — не ждать вовсе, `portMAX_DELAY` — ждать сколько угодно. По истечении тайм-аута функция возвращает ошибку, и задача сама решает, что делать.

## Очередь в памяти

Вот очередь без списков ожидания — только хранение. Элементом служит структура: так сообщение несёт и данные, и источник.

```c
#include <stdio.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    uint8_t source;                     /* who sent it */
    int16_t value;
} msg_t;

#define QLEN 3u

typedef struct {
    uint8_t storage[QLEN * sizeof(msg_t)];
    uint32_t head, count;
} queue_t;

/* Copies *item to the tail. Returns 0 if the queue is full (the caller would block or give up). */
static int q_send(queue_t *q, const msg_t *item)
{
    if (q->count == QLEN) {
        return 0;
    }
    memcpy(&q->storage[((q->head + q->count) % QLEN) * sizeof(msg_t)], item, sizeof(msg_t));
    q->count++;
    return 1;
}

/* Copies the head item to *item. Returns 0 if the queue is empty. */
static int q_receive(queue_t *q, msg_t *item)
{
    if (q->count == 0u) {
        return 0;
    }
    memcpy(item, &q->storage[q->head * sizeof(msg_t)], sizeof(msg_t));
    q->head = (q->head + 1u) % QLEN;
    q->count--;
    return 1;
}

int main(void)
{
    queue_t q = { { 0u }, 0u, 0u };
    msg_t m;

    for (int16_t v = 10; v <= 40; v += 10) {
        msg_t out = { (uint8_t)(v / 10), v };

        printf("send %d: %s\n", v, q_send(&q, &out) ? "ok" : "full");
        out.value = -1;                 /* the queue holds a copy: changing out does not matter */
    }
    while (q_receive(&q, &m)) {
        printf("got %d from source %u\n", m.value, (unsigned)m.source);
    }
    return 0;
}
```

## По значению или по указателю

Копирование — главное достоинство очереди: после `send` отправитель может сразу менять свою переменную, у получателя своя копия, общих данных нет. Но большой элемент копировать дорого. Тогда в очередь кладут **указатель** на буфер, и нужно чётко решить, кто буфером владеет:

- буферы берут из пула (последний урок этой части), отправитель после `send` буфер больше не трогает, получатель после обработки возвращает его в пул;
- нельзя отправлять адрес локальной переменной: функция отправителя вернётся раньше, чем получатель прочтёт.

## Отправка из прерывания

Обработчик прерывания ждать не может. Поэтому `xQueueSendFromISR` никогда не блокируется: если места нет, она сразу возвращает ошибку (обработчик обычно считает потерянные данные). Если отправка разбудила задачу важнее прерванной, функция взводит флаг `higher_priority_task_woken`, и в конце обработчика вызывают `portYIELD_FROM_ISR(flag)`: переключение произойдёт сразу после выхода из прерывания, а не на следующем тике.

```c norun
void UART_IRQHandler(void)
{
    BaseType_t woken = pdFALSE;
    uint8_t byte = UART->DR;

    if (xQueueSendFromISR(rx_queue, &byte, &woken) != pdPASS) {
        rx_dropped++;
    }
    portYIELD_FROM_ISR(woken);
}
```

## Ящик на одно сообщение

Иногда важно только **последнее** значение: текущая температура, последняя команда. Тогда очередь длиной 1 используют как ящик: писатель **перезаписывает** значение (`xQueueOverwrite`), читатель **подсматривает** без извлечения (`xQueuePeek`). Писатель никогда не ждёт, читатель всегда видит свежие данные, а читателей может быть несколько.

## Несколько источников

Задача может ждать только одну очередь. Если данные приходят из разных мест, их направляют в **одну** очередь, а в сообщение добавляют поле источника — как `source` в примере выше. В FreeRTOS есть и наборы очередей (*queue sets*), но Мединцев, как и документация FreeRTOS, советует сначала попробовать общую очередь со структурой.

## Какой длины очередь

Очередь сглаживает всплески: прерывание присылает пачку байтов быстрее, чем задача успевает их разобрать. Если в среднем данные приходят быстрее, чем обрабатываются, никакой длины не хватит. Если медленнее — нужна длина, достаточная для самого большого всплеска. Её проверяют моделированием или измерением: многие ОСРВ умеют запоминать наибольшее заполнение очереди.

```quiz
? Что происходит с элементом при xQueueSend?
+ он копируется внутрь очереди
- в очередь кладётся его адрес
- он перемещается, и исходная переменная обнуляется

? Задача вызвала receive с тайм-аутом 0, а очередь пуста. Что будет?
+ функция сразу вернёт ошибку
- задача будет ждать вечно
- задача будет ждать один тик

? Почему обработчик прерывания пользуется xQueueSendFromISR?
+ она никогда не блокируется и сообщает, разбужена ли более важная задача
- она быстрее копирует
- обычная send не видна из прерывания

? Отправитель положил в очередь указатель на свой локальный массив и вернулся из функции. Что не так?
+ получатель прочитает память, которой уже нет
- ничего, очередь скопирует массив
- очередь переполнится

? Когда очередь любой длины не спасёт от потерь?
+ когда данные в среднем приходят быстрее, чем обрабатываются
- когда приходят пачками
- когда элементы — структуры
```

## Упражнения

````task
id: emb-ex-5-9
title: Упражнение E5-9. Очередь с перезаписью
---
Допишите функции очереди элементов `int16_t` длиной `L` (от 1 до 8) с хранением в массиве `storage`:

- `q_send(v)` — в хвост; если полна, вернуть 0;
- `q_receive(&v)` — из головы; если пуста, вернуть 0;
- `q_peek(&v)` — прочитать голову без извлечения; если пуста, вернуть 0;
- `q_overwrite(v)` — для ящика: если очередь пуста, положить; если **не** пуста, заменить **последний** (самый новый) элемент. Всегда успешна.

Ввод: `L`, затем команды `send v`, `recv`, `peek`, `over v`. Печать уже написана в `main`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXLEN 8u

static int16_t storage[MAXLEN];
static uint32_t len, head, count;

static int q_send(int16_t v)
{
    (void)v;
    return 0;
}

static int q_receive(int16_t *v)
{
    (void)v;
    return 0;
}

static int q_peek(int16_t *v)
{
    (void)v;
    return 0;
}

static void q_overwrite(int16_t v)
{
    (void)v;
}

int main(void)
{
    char cmd[8];
    unsigned l;
    int x;
    int16_t v;

    if (scanf("%u", &l) != 1 || l == 0u || l > MAXLEN) {
        return 1;
    }
    len = l;
    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "send") == 0 && scanf("%d", &x) == 1) {
            printf("send %d: %s\n", x, q_send((int16_t)x) ? "ok" : "full");
        } else if (strcmp(cmd, "over") == 0 && scanf("%d", &x) == 1) {
            q_overwrite((int16_t)x);
            printf("over %d\n", x);
        } else if (strcmp(cmd, "recv") == 0) {
            if (q_receive(&v)) printf("recv %d\n", v); else printf("recv: empty\n");
        } else if (strcmp(cmd, "peek") == 0) {
            if (q_peek(&v)) printf("peek %d\n", v); else printf("peek: empty\n");
        } else {
            break;
        }
    }
    printf("count %u\n", (unsigned)count);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define MAXLEN 8u

static int16_t storage[MAXLEN];
static uint32_t len, head, count;

static int q_send(int16_t v)
{
    if (count == len) {
        return 0;
    }
    storage[(head + count) % len] = v;
    count++;
    return 1;
}

static int q_receive(int16_t *v)
{
    if (count == 0u) {
        return 0;
    }
    *v = storage[head];
    head = (head + 1u) % len;
    count--;
    return 1;
}

static int q_peek(int16_t *v)
{
    if (count == 0u) {
        return 0;
    }
    *v = storage[head];
    return 1;
}

static void q_overwrite(int16_t v)
{
    if (count == 0u) {
        (void)q_send(v);
    } else {
        storage[(head + count - 1u) % len] = v;     /* replace the newest item */
    }
}

int main(void)
{
    char cmd[8];
    unsigned l;
    int x;
    int16_t v;

    if (scanf("%u", &l) != 1 || l == 0u || l > MAXLEN) {
        return 1;
    }
    len = l;
    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "send") == 0 && scanf("%d", &x) == 1) {
            printf("send %d: %s\n", x, q_send((int16_t)x) ? "ok" : "full");
        } else if (strcmp(cmd, "over") == 0 && scanf("%d", &x) == 1) {
            q_overwrite((int16_t)x);
            printf("over %d\n", x);
        } else if (strcmp(cmd, "recv") == 0) {
            if (q_receive(&v)) printf("recv %d\n", v); else printf("recv: empty\n");
        } else if (strcmp(cmd, "peek") == 0) {
            if (q_peek(&v)) printf("peek %d\n", v); else printf("peek: empty\n");
        } else {
            break;
        }
    }
    printf("count %u\n", (unsigned)count);
    return 0;
}
---tests
stdin: 3 send 1 send 2 send 3 send 4 recv send 5 recv recv recv recv
stdout:
send 1: ok
send 2: ok
send 3: ok
send 4: full
recv 1
send 5: ok
recv 2
recv 3
recv 5
recv: empty
count 0
===
stdin: 1 over 7 peek over 8 peek recv peek send 9 send 10 over -3 recv
stdout:
over 7
peek 7
over 8
peek 8
recv 8
peek: empty
send 9: ok
send 10: full
over -3
recv -3
count 0
===
stdin: 4 send 1 recv send 2 recv send 3 send 4 send 5 over 50 recv recv recv peek
stdout:
send 1: ok
recv 1
send 2: ok
recv 2
send 3: ok
send 4: ok
send 5: ok
over 50
recv 3
recv 4
recv 50
peek: empty
count 0
---hint
Хвост — `(head + count) % len`, самый новый элемент — `(head + count - 1) % len`. Чтение двигает только `head` и `count`; не забудьте брать остаток от `len`, а не от `MAXLEN`.
````

````task
id: emb-ex-5-10
title: Упражнение E5-10. Длина очереди для всплесков
---
Обработчик прерывания UART кладёт байты в очередь длиной `L`, задача их забирает. Ввод: `L K` и строка цифр — по цифре на тик: сколько байтов (0–9) пришло в этот тик.

Каждый тик сначала работает прерывание: кладёт пришедшие байты по одному; байт, которому нет места, теряется. Потом задача: если она свободна и очередь не пуста, она забирает **один** байт и обрабатывает его `K` тиков (этот тик и ещё `K - 1`); пока обрабатывает, байты не берёт. После последнего тика строки задача продолжает работать, пока очередь не опустеет.

Выведите `handled H dropped D max M` — обработано, потеряно, наибольшее заполнение очереди (после работы прерывания), затем `no drops with L >= N` — наименьшая длина очереди, при которой при тех же данных потерь нет (переберите длины от 1 до 100).
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    unsigned qlen, k;
    char line[128];

    if (scanf("%u %u %127s", &qlen, &k, line) != 3 || k == 0u) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    uint32_t handled, dropped, max_fill;
} result_t;

/* Simulates the ISR and the task with a queue of qlen items. */
static result_t simulate(const char *line, uint32_t qlen, uint32_t k)
{
    result_t r = { 0u, 0u, 0u };
    uint32_t fill = 0u, busy = 0u, n = (uint32_t)strlen(line);

    for (uint32_t t = 0u; (t < n) || (fill > 0u) || (busy > 0u); t++) {
        if (t < n) {
            for (int b = line[t] - '0'; b > 0; b--) {       /* the ISR, xQueueSendFromISR */
                if (fill < qlen) {
                    fill++;
                } else {
                    r.dropped++;
                }
            }
        }
        if (fill > r.max_fill) {
            r.max_fill = fill;
        }
        if (busy > 0u) {
            busy--;
        } else if (fill > 0u) {
            fill--;
            r.handled++;
            busy = k - 1u;
        } else {
            /* blocked on the empty queue */
        }
    }
    return r;
}

int main(void)
{
    unsigned qlen, k;
    char line[128];
    result_t r;
    uint32_t need = 0u;

    if (scanf("%u %u %127s", &qlen, &k, line) != 3 || k == 0u) {
        return 1;
    }
    r = simulate(line, qlen, k);
    printf("handled %u dropped %u max %u\n", (unsigned)r.handled, (unsigned)r.dropped, (unsigned)r.max_fill);
    for (uint32_t l = 1u; (l <= 100u) && (need == 0u); l++) {
        if (simulate(line, l, k).dropped == 0u) {
            need = l;
        }
    }
    printf("no drops with L >= %u\n", (unsigned)need);
    return 0;
}
---tests
stdin: 2 2 30000300003000
stdout:
handled 6 dropped 3 max 2
no drops with L >= 4
===
stdin: 2 2 2222000
stdout:
handled 4 dropped 4 max 2
no drops with L >= 6
===
stdin: 3 3 50001000020000000
stdout:
handled 6 dropped 2 max 3
no drops with L >= 5
---hint
Вынесите моделирование в функцию с длиной очереди в параметре и возвращайте структуру с тремя счётчиками — тогда для поиска наименьшей длины её можно вызывать в цикле. Задача «занята» ещё `K - 1` тиков после того, как взяла байт.
````
