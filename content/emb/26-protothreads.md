---
id: emb-5-1
title: Протопотоки
summary: Задачи без собственного стека: продолжение с места остановки через switch, макросы PT_BEGIN, PT_WAIT_UNTIL, PT_YIELD, PT_END, где хранить переменные, чем протопотоки удобнее автоматов и где их предел.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 6 «Managing the Flow of Activity» (State Machines, Main Loops); Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 4.1 «Cooperation»; Мединцев В. «Операционные системы микроконтроллеров» (2023), гл. 1 «Суперцикл»
---

Эта часть разбирает ОСРВ изнутри: как задача ждёт, как ядро переключает задачи, как устроены семафоры, очереди, таймеры и куча. Нужен урок [Задачи и ОСРВ](#/l/emb-4-6): там описано, *что* даёт ОСРВ, здесь — *как* это сделано. Все программы — модели на Си: они выполняются и в браузере, и в gcc, но устроены так же, как ядра FreeRTOS и учебной ОСРВ из книги Valvano.

Начнём с самого лёгкого способа писать задачи, которые «ждут», — без ОСРВ вообще.

## Задача, которая ждёт

Вот что хочется написать для приёма пакета `$...;` по UART:

```c norun
for (;;) {
    wait_until(byte_ready());          /* the CPU must do other work meanwhile! */
    if (read_byte() == '$') {
        length = 0;
        do {
            wait_until(byte_ready());
            c = read_byte();
            buffer[length++] = c;
        } while (c != ';');
        handle(buffer, length);
    }
}
```

В главном цикле так нельзя: `wait_until` остановит всё остальное. Обычный выход — автомат (урок [Конечные автоматы](#/l/state-machines)): переменная состояния, `switch`, и каждый вызов делает один шаг. Работает, но последовательный алгоритм размазывается по состояниям, и читать его труднее.

**Протопоток** (*protothread*, идея Адама Данкелса) позволяет писать функцию как последовательный код с ожиданиями, а превращается она в тот же автомат. Каждый вызов функции продолжает работу **с места, где она остановилась в прошлый раз**, и возвращает управление, если ждать ещё нужно.

## Как это устроено

Трюк в том, что метки `case` в Си можно ставить внутри вложенных блоков `switch` — даже внутри цикла (так устроено и «устройство Даффа»). Запоминаем номер строки, на которой остановились, а при следующем вызове `switch` прыгает прямо туда:

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;                      /* where to continue; 0 = from the start */
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1

#define PT_BEGIN(pt)  switch ((pt)->line) { case 0:
#define PT_WAIT_UNTIL(pt, cond)                         \
    do {                                                \
        (pt)->line = __LINE__; case __LINE__:           \
        if (!(cond)) { return PT_WAITING; }             \
    } while (0)
#define PT_END(pt)    } (pt)->line = 0u; return PT_ENDED

static uint32_t now;                    /* system tick */

/* Prints three messages, 2 ticks apart. */
static int greeter(pt_t *pt)
{
    static uint32_t start;              /* static: locals are lost between calls */

    PT_BEGIN(pt);
    printf("%u: hello\n", (unsigned)now);
    start = now;
    PT_WAIT_UNTIL(pt, now - start >= 2u);
    printf("%u: still here\n", (unsigned)now);
    start = now;
    PT_WAIT_UNTIL(pt, now - start >= 2u);
    printf("%u: bye\n", (unsigned)now);
    PT_END(pt);
}

int main(void)
{
    pt_t pt = { 0u };

    for (now = 0u; now < 8u; now++) {
        if (greeter(&pt) == PT_ENDED) {
            printf("%u: ended\n", (unsigned)now);
            break;
        }
    }
    return 0;
}
```

Развернём макросы для первого ожидания:

```c norun
switch (pt->line) {
case 0:
    printf("hello");
    start = now;
    do {
        pt->line = 31;                  /* __LINE__ of this wait */
    case 31:                            /* the next call jumps straight here */
        if (!(now - start >= 2u)) { return PT_WAITING; }
    } while (0);
    ...
}
```

Протопоток — это автомат, у которого номера состояний — номера строк, а сами состояния компилятор расставил за нас. Цена — **два байта** на задачу (поле `line`) и ни байта стека между вызовами.

## Правила протопотоков

- **Локальные переменные не сохраняются** между вызовами: функция каждый раз начинается заново и прыгает в середину. Всё, что нужно после ожидания, храните в `static` переменных или, лучше, в структуре протопотока рядом с `line` — тогда одну функцию можно запустить в нескольких экземплярах.
- **Внутри протопотока нельзя писать свой `switch`**: его метки перепутаются с метками макросов.
- **Ждать можно только в самой функции протопотока**, не во вложенной. Вложенная функция — это отдельный протопоток со своим `pt_t`, и внешний ждёт её завершения: `PT_WAIT_UNTIL(pt, child(&child_pt) == PT_ENDED)`.
- Протопотоки **кооперативные**: долгий цикл без ожидания задержит всех.

> [!WARNING]
> Макросы протопотоков нарушают правила MISRA о `switch` (метки внутри вложенных блоков, правило 16.2 MISRA C:2012) и о макросах. В проекте под MISRA их оформляют как документированное отклонение или выбирают явные автоматы.

## Уступить очередь: PT_YIELD

Иногда ждать нечего, но работу хочется разбить на части, чтобы другие задачи не простаивали. `PT_YIELD` возвращает управление один раз и продолжает со следующего вызова. Флаг `yielded` объявлен внутри `PT_BEGIN`: при каждом новом вызове он снова равен 1, поэтому второй проход через ту же строку уже не уступает.

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;
    uint32_t i;                         /* the thread's own variable survives here */
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1

#define PT_BEGIN(pt)  { int yielded = 1; (void)yielded; switch ((pt)->line) { case 0:
#define PT_YIELD(pt)                                    \
    do {                                                \
        yielded = 0;                                    \
        (pt)->line = __LINE__; case __LINE__:           \
        if (yielded == 0) { return PT_WAITING; }        \
    } while (0)
#define PT_END(pt)    } } (pt)->line = 0u; return PT_ENDED

/* Counts to 3 and gives the CPU away after every number. */
static int counter(pt_t *pt, char name)
{
    PT_BEGIN(pt);
    for (pt->i = 1u; pt->i <= 3u; pt->i++) {
        printf("%c%u ", name, (unsigned)pt->i);
        PT_YIELD(pt);
    }
    PT_END(pt);
}

int main(void)
{
    pt_t a = { 0u, 0u }, b = { 0u, 0u };
    int a_done = 0, b_done = 0;

    while (!a_done || !b_done) {        /* a round-robin "scheduler" */
        if (!a_done) { a_done = (counter(&a, 'A') == PT_ENDED); }
        if (!b_done) { b_done = (counter(&b, 'B') == PT_ENDED); }
    }
    printf("\n");
    return 0;
}
```

Две задачи чередуются, а счётчик каждой живёт в её `pt_t`. Это главный цикл, но задачи в нём написаны последовательно.

## Протопотоки, автоматы и ОСРВ

| | Автомат | Протопоток | Задача ОСРВ |
|---|---|---|---|
| Память на задачу | переменная состояния | 2 байта | свой стек: сотни байт |
| Вид кода | `switch` по состояниям | последовательный | последовательный |
| Вытеснение | нет | нет | есть |
| Локальные переменные между ожиданиями | нет | нет | да |
| Ждать во вложенной функции | нет | нет | да |
| Нужна ОС | нет | нет | да |

Протопотоки хороши для протоколов, разбора ввода и последовательностей с паузами на маленьких микроконтроллерах. Если нужны вытеснение и честные локальные переменные, нужна настоящая задача со своим стеком — как её переключить, разберём в следующем уроке.

```quiz
? Где хранится место, с которого протопоток продолжит работу?
+ в поле структуры протопотока (номер строки)
- в стеке задачи
- в регистре процессора

? Почему после PT_WAIT_UNTIL нельзя полагаться на обычную локальную переменную?
+ функция вызывается заново, и локальные переменные создаются заново
- компилятор удаляет её
- её затирает прерывание

? Сколько стека занимает протопоток между вызовами?
+ нисколько
- столько же, сколько задача ОСРВ
- 2 байта стека

? Что произойдёт, если внутри протопотока написать свой switch с case?
+ его метки перепутаются с метками макросов
- ничего, это разрешено
- компилятор сам переименует метки
```

## Упражнения

````task
id: emb-ex-5-1
title: Упражнение E5-1. Приём пакета
---
Байты приходят по одному за тик. Ввод — строка символов: каждый символ — байт этого тика, точка `.` — в этот тик байта нет (строка до 100 символов, точек в пакетах не бывает).

Напишите протопоток `receiver`, который:

1. ждёт байт `$` (остальные байты до `$` пропускает);
2. собирает следующие байты до `;` (сами `$` и `;` в пакет не входят);
3. печатает `T: packet "текст"`, где `T` — номер тика, на котором пришёл `;` (тики с нуля);
4. если в пакете больше 8 байт, печатает `T: too long` на тике девятого байта, пропускает байты до `;` и снова ждёт `$`.

Используйте `PT_WAIT_UNTIL`; `switch` по своим состояниям писать нельзя. Флаг `ready` и байт `rx` выставляет главный цикл; когда протопоток забрал байт, он сбрасывает `ready`.
---starter
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;
    char buf[9];
    uint32_t len;
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1
#define PT_BEGIN(pt)  switch ((pt)->line) { case 0:
#define PT_WAIT_UNTIL(pt, cond)                         \
    do {                                                \
        (pt)->line = __LINE__; case __LINE__:           \
        if (!(cond)) { return PT_WAITING; }             \
    } while (0)
#define PT_END(pt)    } (pt)->line = 0u; return PT_ENDED

static uint32_t now;
static int ready;
static char rx;

static int receiver(pt_t *pt)
{
    PT_BEGIN(pt);
    for (;;) {
        PT_WAIT_UNTIL(pt, ready);
        ready = 0;
        /* your code: wait for '$', collect up to ';' */
    }
    PT_END(pt);
}

int main(void)
{
    char line[128];
    pt_t pt = { 0u, "", 0u };

    if (scanf("%127s", line) != 1) {
        return 1;
    }
    for (now = 0u; line[now] != '\0'; now++) {
        if (line[now] != '.') {
            rx = line[now];
            ready = 1;
        }
        (void)receiver(&pt);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;
    char buf[9];
    uint32_t len;
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1
#define PT_BEGIN(pt)  switch ((pt)->line) { case 0:
#define PT_WAIT_UNTIL(pt, cond)                         \
    do {                                                \
        (pt)->line = __LINE__; case __LINE__:           \
        if (!(cond)) { return PT_WAITING; }             \
    } while (0)
#define PT_END(pt)    } (pt)->line = 0u; return PT_ENDED

static uint32_t now;
static int ready;
static char rx;

static int receiver(pt_t *pt)
{
    PT_BEGIN(pt);
    for (;;) {
        PT_WAIT_UNTIL(pt, ready);
        ready = 0;
        if (rx != '$') {
            continue;                           /* noise before the start */
        }
        pt->len = 0u;
        for (;;) {
            PT_WAIT_UNTIL(pt, ready);
            ready = 0;
            if (rx == ';') {
                pt->buf[pt->len] = '\0';
                printf("%u: packet \"%s\"\n", (unsigned)now, pt->buf);
                break;
            }
            if (pt->len == 8u) {
                printf("%u: too long\n", (unsigned)now);
                do {                            /* drop the rest of the packet */
                    PT_WAIT_UNTIL(pt, ready);
                    ready = 0;
                } while (rx != ';');
                break;
            }
            pt->buf[pt->len] = rx;
            pt->len++;
        }
    }
    PT_END(pt);
}

int main(void)
{
    char line[128];
    pt_t pt = { 0u, "", 0u };

    if (scanf("%127s", line) != 1) {
        return 1;
    }
    for (now = 0u; line[now] != '\0'; now++) {
        if (line[now] != '.') {
            rx = line[now];
            ready = 1;
        }
        (void)receiver(&pt);
    }
    return 0;
}
---rules
forbid /case\s+(?!__LINE__|0:)[\w'(]/ Do not write your own switch states: use PT_WAIT_UNTIL
---tests
stdin: xx$ab;..$hello;
stdout:
5: packet "ab"
14: packet "hello"
===
stdin: $1234567890;$ok;
stdout:
9: too long
15: packet "ok"
===
stdin: ..$..;$x.y.z;q
stdout:
5: packet ""
12: packet "xyz"
---hint
Внутри бесконечного цикла: дождитесь байта, если это не `$` — `continue`. Потом второй цикл: ждите байт, на `;` печатайте пакет и выходите (`break`), иначе дописывайте в `pt->buf`. Длину храните в `pt->len`, а не в локальной переменной.
````

````task
id: emb-ex-5-2
title: Упражнение E5-2. Производитель и потребитель
---
Два протопотока обмениваются через ящик на одно сообщение (`box_full`, `box`). Главный цикл на каждом тике `now = 0, 1, 2, …` вызывает сначала `producer`, потом `consumer`.

- **producer** делает `N` изделий с номерами 1…N. Изделие `i` готово не раньше тика `(i - 1) · P`. Затем он ждёт, пока ящик опустеет, кладёт номер и печатает `T: put i`.
- **consumer** ждёт полного ящика, забирает номер (ящик пустеет), печатает `T: take i` и обрабатывает изделие `C` тиков: следующий раз он может взять изделие не раньше тика `взял + C`.

Когда потребитель обработал последнее изделие (на тике `взял + C`), он печатает `T: done` и завершается (`PT_END`), а главный цикл останавливается. Ввод: `N P C` (до 20, `P` и `C` от 1 до 10).
---starter
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;
    uint32_t i;                         /* item number */
    uint32_t t;                         /* a remembered tick */
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1
#define PT_BEGIN(pt)  switch ((pt)->line) { case 0:
#define PT_WAIT_UNTIL(pt, cond)                         \
    do {                                                \
        (pt)->line = __LINE__; case __LINE__:           \
        if (!(cond)) { return PT_WAITING; }             \
    } while (0)
#define PT_END(pt)    } (pt)->line = 0u; return PT_ENDED

static uint32_t now, n_items, make_time, use_time;
static int box_full;
static uint32_t box;

static int producer(pt_t *pt)
{
    PT_BEGIN(pt);
    /* your code */
    PT_END(pt);
}

static int consumer(pt_t *pt)
{
    PT_BEGIN(pt);
    /* your code */
    PT_END(pt);
}

int main(void)
{
    pt_t p = { 0u, 0u, 0u }, c = { 0u, 0u, 0u };
    unsigned n, mk, us;
    int p_done = 0;                     /* an ended protothread would start again: do not call it */

    if (scanf("%u %u %u", &n, &mk, &us) != 3) {
        return 1;
    }
    n_items = n;
    make_time = mk;
    use_time = us;
    for (now = 0u; now < 1000u; now++) {
        if (!p_done) {
            p_done = (producer(&p) == PT_ENDED);
        }
        if (consumer(&c) == PT_ENDED) {
            break;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t line;
    uint32_t i;                         /* item number */
    uint32_t t;                         /* a remembered tick */
} pt_t;

#define PT_WAITING 0
#define PT_ENDED   1
#define PT_BEGIN(pt)  switch ((pt)->line) { case 0:
#define PT_WAIT_UNTIL(pt, cond)                         \
    do {                                                \
        (pt)->line = __LINE__; case __LINE__:           \
        if (!(cond)) { return PT_WAITING; }             \
    } while (0)
#define PT_END(pt)    } (pt)->line = 0u; return PT_ENDED

static uint32_t now, n_items, make_time, use_time;
static int box_full;
static uint32_t box;

static int producer(pt_t *pt)
{
    PT_BEGIN(pt);
    for (pt->i = 1u; pt->i <= n_items; pt->i++) {
        PT_WAIT_UNTIL(pt, now >= (pt->i - 1u) * make_time);
        PT_WAIT_UNTIL(pt, !box_full);
        box = pt->i;
        box_full = 1;
        printf("%u: put %u\n", (unsigned)now, (unsigned)pt->i);
    }
    PT_END(pt);
}

static int consumer(pt_t *pt)
{
    PT_BEGIN(pt);
    for (pt->i = 1u; pt->i <= n_items; pt->i++) {
        PT_WAIT_UNTIL(pt, box_full);
        box_full = 0;
        printf("%u: take %u\n", (unsigned)now, (unsigned)box);
        pt->t = now;
        PT_WAIT_UNTIL(pt, now >= pt->t + use_time);
    }
    printf("%u: done\n", (unsigned)now);
    PT_END(pt);
}

int main(void)
{
    pt_t p = { 0u, 0u, 0u }, c = { 0u, 0u, 0u };
    unsigned n, mk, us;
    int p_done = 0;                     /* an ended protothread would start again: do not call it */

    if (scanf("%u %u %u", &n, &mk, &us) != 3) {
        return 1;
    }
    n_items = n;
    make_time = mk;
    use_time = us;
    for (now = 0u; now < 1000u; now++) {
        if (!p_done) {
            p_done = (producer(&p) == PT_ENDED);
        }
        if (consumer(&c) == PT_ENDED) {
            break;
        }
    }
    return 0;
}
---rules
forbid /case\s+(?!__LINE__|0:)[\w'(]/ Do not write your own switch states: use PT_WAIT_UNTIL
---tests
stdin: 3 2 1
stdout:
0: put 1
0: take 1
2: put 2
2: take 2
4: put 3
4: take 3
5: done
===
stdin: 4 1 3
stdout:
0: put 1
0: take 1
1: put 2
3: take 2
4: put 3
6: take 3
7: put 4
9: take 4
12: done
===
stdin: 2 5 5
stdout:
0: put 1
0: take 1
5: put 2
5: take 2
10: done
---hint
Производитель: цикл по `pt->i`, в нём два ожидания — времени и пустого ящика. Потребитель: цикл по `pt->i`, ожидание полного ящика, запомнить `pt->t = now`, ожидание `now >= pt->t + use_time`. Счётчики держите в `pt_t`, а не в локальных переменных.
````
