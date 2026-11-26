---
id: emb-2-4
title: Общие данные и критические секции
summary: Почему volatile не делает операцию атомарной, разорванное чтение многобайтовой переменной, потерянное обновление, критическая секция с сохранением состояния прерываний, двойное чтение, кольцевая очередь между обработчиком и главным циклом.
sources: IAR «C/C++ Compiler User Guide for 8051», «Monitor functions», «Protecting simultaneously accessed variables», «Rules for accesses»; Barr Group, правила 1.8 и 6.5; «Design Patterns for Embedded Systems in C», гл. 4 «Critical Region Pattern», «Queuing Pattern»
---

## Атомарность

Операция **атомарна**, если её нельзя прервать посередине. Даже простая на вид строка на Си — обычно несколько инструкций:

```
counter++;      ->   load  counter
                     add   1
                     store counter
```

`volatile` гарантирует, что чтение и запись произойдут. Но между ними всё равно может вклиниться прерывание. Руководство IAR прямо предупреждает: не рассчитывайте, что обращение к маленькой `volatile`-переменной атомарно, если не проверяете это по листингу ассемблера.

Бывают две основные поломки.

## Разорванное чтение

На 8-битном процессоре 16-битная переменная читается **по байту**. Если прерывание случится между байтами, получится смесь старого и нового:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static volatile uint8_t tick_lo = 0xFFu;        /* a 16-bit counter on an 8-bit CPU */
static volatile uint8_t tick_hi = 0x00u;

static void tick_isr(void)
{
    tick_lo++;
    if (tick_lo == 0u) {
        tick_hi++;
    }
}

static uint16_t read_ticks(bool interrupted)
{
    uint8_t lo = tick_lo;

    if (interrupted) {
        tick_isr();                             /* exactly between the two reads */
    }
    uint8_t hi = tick_hi;
    return (uint16_t)(((uint16_t)hi << 8) | lo);
}

int main(void)
{
    printf("quiet:       %u\n", (unsigned)read_ticks(false));
    printf("interrupted: %u\n", (unsigned)read_ticks(true));
    printf("real value:  %u\n", (unsigned)read_ticks(false));
    return 0;
}
```

Значения 511 у счётчика не было никогда: он перешёл от 255 к 256. Такая ошибка появляется раз в несколько часов, и поймать её отладчиком почти невозможно.

## Потерянное обновление

Вторая поломка — чтение-модификация-запись с двух сторон:

```c
#include <stdio.h>
#include <stdint.h>

static volatile uint8_t port = 0x00u;

static void button_isr(void)
{
    port |= 0x02u;
}

int main(void)
{
    uint8_t copy = port;        /* main: port |= 0x20, step 1 (read) */
    button_isr();               /* the interrupt sets bit 1 */
    copy |= 0x20u;              /* step 2 (modify) */
    port = copy;                /* step 3 (write): bit 1 is lost */

    printf("port = 0x%02X, expected 0x22\n", (unsigned)port);
    return 0;
}
```

## Критическая секция

Общее лекарство — запретить прерывания на время обращения. Но есть тонкость. Простая пара «запретить — разрешить» ломается при вложенности:

```c
#include <stdio.h>
#include <stdbool.h>

static bool irq_enabled = true;                 /* a model of the CPU flag */

static void update_inner_naive(void)
{
    irq_enabled = false;
    /* ... */
    irq_enabled = true;                         /* enables too early! */
}

static bool irq_save(void)
{
    bool was_enabled = irq_enabled;
    irq_enabled = false;
    return was_enabled;
}

static void irq_restore(bool was_enabled)
{
    irq_enabled = was_enabled;
}

static void update_inner(void)
{
    bool state = irq_save();
    /* ... */
    irq_restore(state);
}

int main(void)
{
    irq_enabled = false;                        /* outer critical section */
    update_inner_naive();
    printf("naive: still protected? %s\n", irq_enabled ? "no" : "yes");
    irq_enabled = true;

    bool state = irq_save();                    /* outer critical section */
    update_inner();
    printf("save/restore: still protected? %s\n", irq_enabled ? "no" : "yes");
    irq_restore(state);
    printf("after: enabled? %s\n", irq_enabled ? "yes" : "no");
    return 0;
}
```

Правило: **запомнить прежнее состояние, запретить, сделать дело, вернуть прежнее состояние**. У IAR это функции `__get_interrupt_state`, `__disable_interrupt` и `__set_interrupt_state`, а слово `__monitor` делает то же для целой функции. У avr-gcc — макрос `ATOMIC_BLOCK(ATOMIC_RESTORESTATE)`, у ARM — `__get_PRIMASK` и `__set_PRIMASK`.

Секция должна быть **короткой**: на всё её время откладываются все прерывания. Обычно внутри только копирование:

```c norun
static uint16_t ticks_get(void)
{
    uint16_t copy;
    istate_t state = irq_save();

    copy = ticks;               /* nothing else here */
    irq_restore(state);
    return copy;
}
```

Защищать нужно **обе стороны** — и запись, и чтение. Если обработчики не вкладываются, внутри самого обработчика защита не нужна.

## Без запрета прерываний

Иногда можно обойтись без критической секции.

**Двойное чтение.** Старшую часть читают дважды; если она изменилась — повторяют:

```c norun
do {
    hi = tick_hi;
    lo = tick_lo;
} while (hi != tick_hi);
```

**Один пишет — другой читает.** Если переменную одного байта пишет только одна сторона, а другая только читает, терять нечего. На этом построена очередь.

## Очередь между обработчиком и главным циклом

Кольцевая очередь с **двумя** индексами: `head` меняет только обработчик, `tail` — только главный цикл. Пустая очередь — индексы равны. Одно место всегда свободно, чтобы отличать полную от пустой.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define QUEUE_SIZE 4u                   /* power of two */
#define QUEUE_MASK (QUEUE_SIZE - 1u)

static uint8_t queue[QUEUE_SIZE];
static volatile uint8_t head = 0u;      /* written by the ISR only */
static volatile uint8_t tail = 0u;      /* written by the main loop only */
static volatile uint8_t lost = 0u;

static void rx_isr(uint8_t byte)
{
    uint8_t next = (uint8_t)((head + 1u) & QUEUE_MASK);

    if (next == tail) {
        lost++;                         /* full */
    } else {
        queue[head] = byte;             /* data first... */
        head = next;                    /* ...then publish it */
    }
}

static bool queue_get(uint8_t *out)
{
    bool ok = (tail != head);

    if (ok) {
        *out = queue[tail];
        tail = (uint8_t)((tail + 1u) & QUEUE_MASK);
    }
    return ok;
}

int main(void)
{
    uint8_t b = 0u;

    for (uint8_t i = 10u; i < 15u; i++) {
        rx_isr(i);                      /* five bytes, room for three */
    }
    while (queue_get(&b)) {
        printf("%u ", (unsigned)b);
    }
    printf("lost %u\n", (unsigned)lost);
    return 0;
}
```

Порядок в `rx_isr` важен: сначала байт, потом индекс. Иначе главный цикл увидит элемент, который ещё не записан. Индексы должны быть такого размера, чтобы процессор читал и писал их **за одну инструкцию**: на 8-битном — `uint8_t`.

> [!EMBEDDED]
> На многоядерных процессорах и на больших ARM одного `volatile` мало: процессор сам переставляет обращения к памяти. Там между данными и индексом ставят **барьер памяти** или используют `<stdatomic.h>` из C11. На одноядерных микроконтроллерах без кэша для обмена с обработчиком хватает `volatile` и правильного порядка.

```quiz
? Что гарантирует `volatile`?
+ каждое обращение в коде выполняется
- операция не прерывается
- переменную видно в других файлах

? Чем опасна пара «запретить — разрешить» без сохранения состояния?
+ внутренняя секция разрешит прерывания раньше времени
- она работает медленнее
- она не компилируется на ARM

? Сколько элементов вмещает очередь с `QUEUE_SIZE 8` и двумя индексами?
= 7

? Что обработчик должен сделать раньше?
+ записать байт, потом сдвинуть `head`
- сдвинуть `head`, потом записать байт
- порядок не важен

? Нужна ли защита, если 8-битную переменную пишет только обработчик, а главный цикл её только читает (8-битный процессор)?
+ нет, хватит `volatile`
- да, всегда нужна критическая секция
```

## Упражнения

````task
id: emb-ex-2-7
title: Упражнение E2-7. Чтение счётчика
---
16-битный счётчик доступен только через `read_lo()` и `read_hi()`. Прерывание может сработать после любого обращения: модель вызывает его после обращения с номером `fire`.

Перепишите `tick_read` так, чтобы она никогда не возвращала значения, которого у счётчика не было. Прерывания не запрещайте, переменные `hw_lo` и `hw_hi` напрямую не читайте.
---starter
#include <stdio.h>
#include <stdint.h>

static uint8_t hw_lo, hw_hi;
static unsigned accesses, fire_at;

static void tick_isr(void)
{
    hw_lo++;
    if (hw_lo == 0u) {
        hw_hi++;
    }
}

static void after_access(void)
{
    accesses++;
    if (accesses == fire_at) {
        tick_isr();
    }
}

static uint8_t read_lo(void) { uint8_t v = hw_lo; after_access(); return v; }
static uint8_t read_hi(void) { uint8_t v = hw_hi; after_access(); return v; }

static uint16_t tick_read(void)
{
    uint8_t lo = read_lo();
    uint8_t hi = read_hi();

    return (uint16_t)(((uint16_t)hi << 8) | lo);
}

int main(void)
{
    unsigned start;

    while (scanf("%u %u", &start, &fire_at) == 2) {
        uint16_t value;

        accesses = 0u;
        hw_lo = (uint8_t)(start & 0xFFu);
        hw_hi = (uint8_t)((start >> 8) & 0xFFu);
        value = tick_read();
        if ((value == start) || (value == (uint16_t)(start + 1u))) {
            printf("ok\n");
        } else {
            printf("wrong: %u\n", (unsigned)value);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static uint8_t hw_lo, hw_hi;
static unsigned accesses, fire_at;

static void tick_isr(void)
{
    hw_lo++;
    if (hw_lo == 0u) {
        hw_hi++;
    }
}

static void after_access(void)
{
    accesses++;
    if (accesses == fire_at) {
        tick_isr();
    }
}

static uint8_t read_lo(void) { uint8_t v = hw_lo; after_access(); return v; }
static uint8_t read_hi(void) { uint8_t v = hw_hi; after_access(); return v; }

static uint16_t tick_read(void)
{
    uint8_t hi, lo, again;

    do {
        hi = read_hi();
        lo = read_lo();
        again = read_hi();
    } while (hi != again);              /* the high byte moved: try again */

    return (uint16_t)(((uint16_t)hi << 8) | lo);
}

int main(void)
{
    unsigned start;

    while (scanf("%u %u", &start, &fire_at) == 2) {
        uint16_t value;

        accesses = 0u;
        hw_lo = (uint8_t)(start & 0xFFu);
        hw_hi = (uint8_t)((start >> 8) & 0xFFu);
        value = tick_read();
        if ((value == start) || (value == (uint16_t)(start + 1u))) {
            printf("ok\n");
        } else {
            printf("wrong: %u\n", (unsigned)value);
        }
    }
    return 0;
}
---rules
require /(?:\bread_(?:hi|lo)\s*\(\s*\)[\s\S]*){3}/ Счётчик читается через `read_hi` и `read_lo` не меньше трёх раз.
---tests
stdin: 1000 0\n255 1\n255 2\n255 3
stdout:
ok
ok
ok
ok
===
stdin: 65535 1\n65535 2\n65535 3\n511 1\n511 2\n254 1\n254 2
stdout:
ok
ok
ok
ok
ok
ok
ok
---hint
Прочитайте старший байт, младший и снова старший. Если старшие не совпали, начните сначала: цикл `do … while`.
````

````task
id: emb-ex-2-8
title: Упражнение E2-8. Вложенные секции
---
Модель процессора: флаг разрешения прерываний и счётчик ожидающих. Команды: `(` — войти в критическую секцию, `)` — выйти, `i` — пришло прерывание. Если прерывания разрешены, оно обрабатывается сразу (`irq N`, где `N` — номер по порядку), иначе ждёт. Ожидающие обрабатываются, когда прерывания снова разрешены.

Сейчас `irq_restore` разрешает прерывания всегда, и вложенные секции не работают. Исправьте `irq_save` и `irq_restore`.

`)` без пары печатает `error`. Вложенность — до 8, лишний `(` тоже даёт `error`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define MAX_DEPTH 8

static bool irq_enabled = true;
static unsigned pending = 0u;
static unsigned handled = 0u;

static void run_pending(void)
{
    while (irq_enabled && (pending > 0u)) {
        pending--;
        handled++;
        printf("irq %u\n", handled);
    }
}

static bool irq_save(void)
{
    irq_enabled = false;
    return true;
}

static void irq_restore(bool was_enabled)
{
    irq_enabled = true;
    run_pending();
}

int main(void)
{
    bool saved[MAX_DEPTH];
    int depth = 0;
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == '(') && (depth < MAX_DEPTH)) {
            saved[depth] = irq_save();
            depth++;
            printf("enter\n");
        } else if ((cmd == ')') && (depth > 0)) {
            printf("leave\n");
            depth--;
            irq_restore(saved[depth]);
        } else if (cmd == 'i') {
            pending++;
            run_pending();
        } else {
            printf("error\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define MAX_DEPTH 8

static bool irq_enabled = true;
static unsigned pending = 0u;
static unsigned handled = 0u;

static void run_pending(void)
{
    while (irq_enabled && (pending > 0u)) {
        pending--;
        handled++;
        printf("irq %u\n", handled);
    }
}

static bool irq_save(void)
{
    bool was_enabled = irq_enabled;

    irq_enabled = false;
    return was_enabled;
}

static void irq_restore(bool was_enabled)
{
    irq_enabled = was_enabled;
    run_pending();
}

int main(void)
{
    bool saved[MAX_DEPTH];
    int depth = 0;
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == '(') && (depth < MAX_DEPTH)) {
            saved[depth] = irq_save();
            depth++;
            printf("enter\n");
        } else if ((cmd == ')') && (depth > 0)) {
            printf("leave\n");
            depth--;
            irq_restore(saved[depth]);
        } else if (cmd == 'i') {
            pending++;
            run_pending();
        } else {
            printf("error\n");
        }
    }
    return 0;
}
---tests
stdin: i ( i ) i
stdout:
irq 1
enter
leave
irq 2
irq 3
===
stdin: ( i ( i ) i ) i )
stdout:
enter
enter
leave
leave
irq 1
irq 2
irq 3
irq 4
error
---hint
`irq_save` возвращает состояние, которое было **до** запрета. `irq_restore` возвращает именно его, а не `true`.
````
