---
id: embedded-project
title: Итоговый проект
summary: Прибор целиком — регулятор температуры из модулей, порядок работы над прошивкой, контрольный список. Три итоговые задачи — диммер, метеостанция и лифт. Что вы теперь умеете и куда идти дальше.
sources: «Design Patterns for Embedded Systems in C», гл. 3–6; Barr Group «Embedded C Coding Standard» (2018); все книги курса
---

## Прибор

Регулятор температуры: датчик на АЦП, нагреватель на выводе 1, светодиод ошибки на выводе 2, команды по последовательному порту. Требования:

1. раз в 10 мс измерить температуру;
2. ниже 300 — греть, выше 340 — не греть (единицы АЦП, для простоты);
3. значение меньше 10 или больше 1000 — датчик неисправен: нагрев выключить, зажечь ошибку;
4. команда `status` — ответить состоянием;
5. сторожевой таймер 50 мс.

```c stdin="0 adc 250\n30 adc 320\n55 adc 350\n80 adc 0\n100 uart status\n130 adc 280\n160 end\n"
//// main.c
#include "board.h"
#include "control.h"
#include "console.h"

#define HEATER (1u << 1)
#define ERROR  (1u << 2)

static volatile uint32_t ticks = 0;

static void on_timer(void)
{
    TIMER->STATUS &= ~TIMER_FLAG;
    ticks++;
}

static void set_pin(uint32_t mask, bool on)
{
    if (on) {
        GPIO->OUT |= mask;
    } else {
        GPIO->OUT &= ~mask;
    }
}

int main(void)
{
    control_t control = { .low = 300, .high = 340 };
    uint32_t last = 0;

    board_init();
    set_pin(HEATER | ERROR, false);             /* the safe state comes first */
    GPIO->DIR = HEATER | ERROR;
    TIMER->RELOAD = 1;
    TIMER->CTRL = TIMER_EN | TIMER_IRQ;
    irq_attach(IRQ_TIMER, on_timer);
    console_init();
    irq_enable();
    WDT->LOAD = 50;
    for (;;) {
        if (ticks - last >= 10) {
            last += 10;
            ADC->CTRL = ADC_START;
        }
        if ((ADC->STATUS & ADC_DONE) != 0) {
            ADC->STATUS &= ~ADC_DONE;
            control_update(&control, ADC->DATA);
            set_pin(HEATER, control.state == CONTROL_HEATING);
            set_pin(ERROR, control.state == CONTROL_FAULT);
        }
        console_poll(&control);
        WDT->KEY = WDT_FEED;
        board_sleep();
    }
}
//// control.h
#ifndef CONTROL_H
#define CONTROL_H

#include <stdint.h>

typedef enum { CONTROL_IDLE, CONTROL_HEATING, CONTROL_FAULT } control_state_t;

typedef struct {
    uint32_t low, high;                 /* the thresholds */
    control_state_t state;
    uint32_t value;                     /* the last measurement */
} control_t;

void control_update(control_t *c, uint32_t value);      /* no registers inside */
const char *control_name(const control_t *c);

#endif
//// control.c
#include "control.h"

#define SENSOR_MIN 10u
#define SENSOR_MAX 1000u

void control_update(control_t *c, uint32_t value)
{
    c->value = value;
    if (value < SENSOR_MIN || value > SENSOR_MAX) {
        c->state = CONTROL_FAULT;
    } else if (value < c->low) {
        c->state = CONTROL_HEATING;
    } else if (value > c->high || c->state == CONTROL_FAULT) {
        c->state = CONTROL_IDLE;
    }
}

const char *control_name(const control_t *c)
{
    static const char *const names[] = {
        [CONTROL_IDLE]    = "idle",
        [CONTROL_HEATING] = "heating",
        [CONTROL_FAULT]   = "fault"
    };

    return names[c->state];
}
//// console.h
#ifndef CONSOLE_H
#define CONSOLE_H

#include "control.h"

void console_init(void);
void console_poll(const control_t *c);          /* never waits */

#endif
//// console.c
#include "console.h"
#include "board.h"
#include <stdio.h>
#include <string.h>

#define RX_SIZE 32u
#define LINE_SIZE 20u
#define REPLY_SIZE 40u

static volatile char rx_data[RX_SIZE];
static volatile uint32_t rx_head = 0;
static uint32_t rx_tail = 0;

static char line[LINE_SIZE];
static size_t length = 0;
static char reply[REPLY_SIZE];
static size_t sent = 0;

static void on_uart(void)
{
    char c = (char)UART->RXDATA;

    UART->STATUS &= ~UART_RXNE;
    if (rx_head - rx_tail < RX_SIZE) {
        rx_data[rx_head % RX_SIZE] = c;
        rx_head++;
    }
}

void console_init(void)
{
    UART->CTRL = UART_RXIE;
    irq_attach(IRQ_UART, on_uart);
}

static void execute(const control_t *c)
{
    if (strcmp(line, "status") == 0) {
        snprintf(reply, sizeof reply, "%s %lu\n", control_name(c), (unsigned long)c->value);
    } else {
        snprintf(reply, sizeof reply, "unknown command\n");
    }
    sent = 0;
}

void console_poll(const control_t *c)
{
    if (reply[sent] != '\0') {                  /* send one character */
        if (UART->TXDATA == UART_EMPTY) {
            UART->TXDATA = (unsigned char)reply[sent];
            sent++;
        }
        return;                                 /* one command at a time */
    }
    while (rx_tail != rx_head && reply[sent] == '\0') {
        char ch = rx_data[rx_tail % RX_SIZE];

        rx_tail++;
        if (ch == '\n') {
            line[length] = '\0';
            length = 0;
            execute(c);
        } else if (length < LINE_SIZE - 1) {
            line[length] = ch;
            length++;
        }
    }
}
```

Посмотрите, как здесь встретилось почти всё из курса: модули и заголовки, структуры и `enum`, таблица по номерам, маски, `volatile`, прерывания, кольцевой буфер, гистерезис, автомат, сторожевой таймер. `control.c` не знает о плате — его можно проверить на компьютере.

## Порядок работы

1. Запишите требования, в том числе «что, если».
2. Нарисуйте состояния и переходы.
3. Разделите на модули: логика, драйверы, связь.
4. Напишите логику и проверки к ней — на компьютере.
5. Оживляйте плату по частям: мигалка → кнопка → порт → датчик.
6. Добавьте сторожевой таймер и проверки ошибок.
7. Сломайте всё, что можно: выдерните датчик, пришлите мусор, выключите питание.

## Контрольный список прошивки

- Безопасное состояние — до настройки остального?
- Общие с прерыванием переменные `volatile`, а сложные действия — в критической секции?
- Обработчики короткие и сбрасывают флаги?
- В главном цикле нет ожиданий без предела?
- Время сравнивается через разность?
- Все данные снаружи проверены?
- Сторожевой таймер сбрасывается в одном месте?
- Размер стека и памяти известен?
- Предупреждений компилятора и анализатора нет?

```quiz
? Что делает прошивка первым?
+ приводит выходы в безопасное состояние
- включает прерывания
- ждёт команды

? Почему `control.c` не включает `board.h`?
+ логику можно проверить без платы
- так быстрее
- в заголовке ошибка

? Почему `console_poll` передаёт по одному символу за вызов?
+ чтобы главный цикл не ждал передатчика
- порт принимает только один символ
- так короче

? Какой модуль придётся переписать для другой микросхемы?
+ тот, где есть регистры
- `control.c`
- все
```

## Итоговые задачи

````task
id: dimmer
title: Диммер
---
Яркость светодиода (вывод 3) задаётся широтно-импульсной модуляцией: период 10 мс, светодиод включён первые `level` миллисекунд периода (0 — всегда выключен, 10 — всегда включён). Кнопки: вход 0 — ярче на 2, вход 1 — темнее на 2 (по нажатию; от 0 до 10). Начальная яркость 4. Новая яркость действует **со следующего периода**. Первый период начинается в момент 0.
---starter
#include "board.h"

int main(void)
{
    board_init();

    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define LED    (1u << 3)
#define PLUS   (1u << 0)
#define MINUS  (1u << 1)
#define PERIOD 10u
#define STEP   2u

int main(void)
{
    uint32_t level = 4, active = 4, phase = 0, previous = 0;

    board_init();
    GPIO->DIR |= LED;
    for (;;) {
        uint32_t in = GPIO->IN;
        uint32_t pressed = in & ~previous;

        previous = in;
        if (phase == 0) {
            active = level;
        }
        if ((pressed & PLUS) != 0 && level < PERIOD) {
            level += STEP;
        }
        if ((pressed & MINUS) != 0 && level > 0) {
            level -= STEP;
        }
        if (phase < active) {
            GPIO->OUT |= LED;
        } else {
            GPIO->OUT &= ~LED;
        }
        phase = (phase + 1) % PERIOD;
        board_sleep();
    }
}
---tests
stdin: 12 pin 0 1\n15 pin 0 0\n40 end
stdout:
    0 ms  P3 = 1
    4 ms  P3 = 0
   10 ms  P3 = 1
   14 ms  P3 = 0
   20 ms  P3 = 1
   26 ms  P3 = 0
   30 ms  P3 = 1
   36 ms  P3 = 0
   40 ms  P3 = 1
   40 ms  end
===
stdin: 2 pin 1 1\n3 pin 1 0\n5 pin 1 1\n6 pin 1 0\n8 pin 1 1\n22 pin 0 1\n60 end
stdout:
    0 ms  P3 = 1
    4 ms  P3 = 0
   30 ms  P3 = 1
   32 ms  P3 = 0
   40 ms  P3 = 1
   42 ms  P3 = 0
   50 ms  P3 = 1
   52 ms  P3 = 0
   60 ms  P3 = 1
   60 ms  end
===
stdin: 1 pin 0 1\n2 pin 0 0\n3 pin 0 1\n4 pin 0 0\n5 pin 0 1\n6 pin 0 0\n7 pin 0 1\n30 end
stdout:
    0 ms  P3 = 1
    4 ms  P3 = 0
   10 ms  P3 = 1
   30 ms  end
---hint
Фаза — номер миллисекунды в периоде. В начале периода скопируйте заданную яркость в действующую.
````

````task
id: weather-station
title: Метеостанция
---
Плата измеряет сигнал каждые 5 мс (первое измерение запускается через 5 мс после старта) и хранит наименьшее, наибольшее и сумму с количеством. Команды по последовательному порту (каждый ответ заканчивается `\n`):

- `last` — последнее значение или `none`;
- `stats` — `min MIN max MAX avg AVG` (среднее — целая часть) или `none`;
- `reset` — забыть статистику (последнее значение остаётся), ответ `ok`;
- иначе — `?`.

Измерения не должны останавливаться во время передачи ответа. Значения меньше 5 и больше 1018 считаются ошибкой датчика и в статистику не входят; светодиод на выводе 0 горит, пока последнее измерение ошибочно. Статистику вынесите в отдельный модуль `stats.h`/`stats.c` без регистров.
---starter
//// main.c
#include "board.h"
#include "stats.h"

int main(void)
{
    board_init();

    for (;;) {
        board_sleep();
    }
}
//// stats.h

//// stats.c

---solution
//// main.c
#include "board.h"
#include "stats.h"
#include <stdio.h>
#include <string.h>

#define FAULT_LED (1u << 0)
#define PERIOD    5u
#define VALUE_MIN 5u
#define VALUE_MAX 1018u
#define LINE_SIZE 12u

static stats_t stats;
static char line[LINE_SIZE];
static size_t length = 0;
static char reply[50];
static size_t sent = 0;

static void execute(void)
{
    if (strcmp(line, "last") == 0) {
        if (stats.has_last) {
            snprintf(reply, sizeof reply, "%lu\n", (unsigned long)stats.last);
        } else {
            snprintf(reply, sizeof reply, "none\n");
        }
    } else if (strcmp(line, "stats") == 0) {
        if (stats.count > 0) {
            snprintf(reply, sizeof reply, "min %lu max %lu avg %lu\n", (unsigned long)stats.min,
                     (unsigned long)stats.max, (unsigned long)stats_average(&stats));
        } else {
            snprintf(reply, sizeof reply, "none\n");
        }
    } else if (strcmp(line, "reset") == 0) {
        stats_reset(&stats);
        snprintf(reply, sizeof reply, "ok\n");
    } else {
        snprintf(reply, sizeof reply, "?\n");
    }
    sent = 0;
}

static void receive(void)
{
    char c;

    if ((UART->STATUS & UART_RXNE) == 0) {
        return;
    }
    c = (char)UART->RXDATA;
    UART->STATUS &= ~UART_RXNE;
    if (c == '\n') {
        line[length] = '\0';
        length = 0;
        execute();
    } else if (length < LINE_SIZE - 1) {
        line[length] = c;
        length++;
    }
}

static void transmit(void)
{
    if (reply[sent] != '\0' && UART->TXDATA == UART_EMPTY) {
        UART->TXDATA = (unsigned char)reply[sent];
        sent++;
    }
}

static void measure(void)
{
    uint32_t x;

    if ((ADC->STATUS & ADC_DONE) == 0) {
        return;
    }
    ADC->STATUS &= ~ADC_DONE;
    x = ADC->DATA;
    if (x < VALUE_MIN || x > VALUE_MAX) {
        GPIO->OUT |= FAULT_LED;
    } else {
        GPIO->OUT &= ~FAULT_LED;
        stats_add(&stats, x);
    }
}

int main(void)
{
    uint32_t now = 0, last = 0;

    board_init();
    GPIO->DIR |= FAULT_LED;
    for (;;) {
        if (now - last >= PERIOD) {
            last += PERIOD;
            ADC->CTRL = ADC_START;
        }
        measure();
        receive();
        transmit();
        board_sleep();
        now++;
    }
}
//// stats.h
#ifndef STATS_H
#define STATS_H

#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t last, min, max, sum, count;
    bool has_last;
} stats_t;

void stats_add(stats_t *s, uint32_t x);
void stats_reset(stats_t *s);               /* the last value stays */
uint32_t stats_average(const stats_t *s);   /* 0 if there are no values */

#endif
//// stats.c
#include "stats.h"

void stats_add(stats_t *s, uint32_t x)
{
    s->last = x;
    s->has_last = true;
    if (s->count == 0 || x < s->min) {
        s->min = x;
    }
    if (s->count == 0 || x > s->max) {
        s->max = x;
    }
    s->sum += x;
    s->count++;
}

void stats_reset(stats_t *s)
{
    s->min = 0;
    s->max = 0;
    s->sum = 0;
    s->count = 0;
}

uint32_t stats_average(const stats_t *s)
{
    return (s->count == 0) ? 0 : s->sum / s->count;
}
---rules
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У заголовка есть защита.
forbid /board_sleep\s*\(\s*\)[\s\S]*board_sleep\s*\(\s*\)/ Вызов `board_sleep()` в программе один: передача не ждёт.
---tests
stdin: 0 adc 100\n12 adc 300\n22 uart stats\n60 uart last\n80 end
stdout:
    0 ms  P0 = 0
   50 ms  UART: min 100 max 300 avg 220
   67 ms  UART: 300
   80 ms  end
===
stdin: 0 uart last\n0 adc 500\n20 adc 1023\n30 adc 200\n50 uart reset\n65 adc 400\n80 uart stats\n120 uart who\n140 end
stdout:
    0 ms  P0 = 0
    9 ms  UART: none
   21 ms  P0 = 1
   31 ms  P0 = 0
   57 ms  UART: ok
  108 ms  UART: min 200 max 400 avg 333
  124 ms  UART: ?
  140 ms  end
---hint
Три коротких действия за проход: забрать измерение, принять символ, передать символ. Ответ лежит в массиве, номер следующего символа — в переменной.
````

````task
id: elevator
title: Лифт
---
Лифт на 4 этажа (0–3). Кнопки вызова — входы 0–3 (по нажатию, вызовы запоминаются). Датчик этажа не нужен: между соседними этажами лифт едет 10 мс. Выходы: вывод 8 — едет вверх, 9 — едет вниз, 10 — двери открыты (15 мс). Начало — этаж 0, двери закрыты.

Правила:

- вызов с этажа, где лифт стоит с закрытыми дверями, сразу открывает двери; вызов с этажа, где двери уже открыты, не учитывается;
- проезжая этаж с вызовом, лифт останавливается и открывает двери (вызов снимается);
- направление сохраняется, пока в нём есть вызовы; иначе меняется; когда лифт стоит без дела, сначала проверяются этажи **выше**;
- после закрытия дверей лифт сразу едет дальше, если есть вызовы.

При каждом открытии дверей напечатайте `floor N`.
---starter
#include "board.h"
#include <stdio.h>

int main(void)
{
    board_init();

    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"
#include <stdio.h>

#define UP       (1u << 8)
#define DOWN     (1u << 9)
#define DOORS    (1u << 10)
#define OUTPUTS  (UP | DOWN | DOORS)
#define FLOORS   4u
#define TRAVEL   10u
#define OPEN     15u

typedef enum { IDLE, MOVING, OPENED } state_t;

typedef struct {
    state_t state;
    uint32_t floor;
    uint32_t calls;             /* bit n: a call from floor n */
    bool going_up;
    uint32_t since;
} elevator_t;

static bool calls_above(const elevator_t *e)
{
    return (e->calls >> (e->floor + 1)) != 0;
}

static bool calls_below(const elevator_t *e)
{
    return (e->calls & ((1u << e->floor) - 1u)) != 0;
}

static void enter(elevator_t *e, state_t state, uint32_t now)
{
    uint32_t out = GPIO->OUT & ~OUTPUTS;

    e->state = state;
    e->since = now;
    if (state == MOVING) {
        out |= e->going_up ? UP : DOWN;
    } else if (state == OPENED) {
        out |= DOORS;
        e->calls &= ~(1u << e->floor);
        printf("floor %lu\n", (unsigned long)e->floor);
    }
    GPIO->OUT = out;
}

/* Decides what to do on a floor with the doors closed. */
static void decide(elevator_t *e, uint32_t now)
{
    if ((e->calls >> e->floor) & 1u) {
        enter(e, OPENED, now);
        return;
    }
    if (e->calls == 0) {
        e->going_up = true;                 /* an idle elevator looks up first */
        enter(e, IDLE, now);
        return;
    }
    if (e->going_up && !calls_above(e)) {
        e->going_up = false;
    } else if (!e->going_up && !calls_below(e)) {
        e->going_up = true;
    }
    enter(e, MOVING, now);
}

int main(void)
{
    elevator_t e = { .going_up = true };
    uint32_t now = 0, previous = 0;

    board_init();
    GPIO->DIR |= OUTPUTS;
    for (;;) {
        uint32_t in = GPIO->IN & ((1u << FLOORS) - 1u);

        e.calls |= in & ~previous;
        previous = in;
        switch (e.state) {
        case IDLE:
            if (e.calls != 0) {
                decide(&e, now);
            }
            break;
        case MOVING:
            if (now - e.since >= TRAVEL) {
                e.floor = e.going_up ? e.floor + 1 : e.floor - 1;
                decide(&e, now);
            }
            break;
        case OPENED:
        default:
            e.calls &= ~(1u << e.floor);
            if (now - e.since >= OPEN) {
                decide(&e, now);
            }
            break;
        }
        board_sleep();
        now++;
    }
}
---rules
require /\benum\b/ Состояния названы в `enum`.
---tests
stdin: 5 pin 2 1\n6 pin 2 0\n60 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    5 ms  P8 = 1
floor 2
   25 ms  P8 = 0
   25 ms  P10 = 1
   40 ms  P10 = 0
   60 ms  end
===
stdin: 5 pin 3 1\n6 pin 3 0\n8 pin 1 1\n9 pin 1 0\n20 pin 0 1\n21 pin 0 0\n140 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    5 ms  P8 = 1
floor 1
   15 ms  P8 = 0
   15 ms  P10 = 1
   30 ms  P8 = 1
   30 ms  P10 = 0
floor 3
   50 ms  P8 = 0
   50 ms  P10 = 1
   65 ms  P9 = 1
   65 ms  P10 = 0
floor 0
   95 ms  P9 = 0
   95 ms  P10 = 1
  110 ms  P10 = 0
  140 ms  end
===
stdin: 3 pin 0 1\n4 pin 0 0\n30 pin 0 1\n31 pin 0 0\n35 pin 0 1\n36 pin 0 0\n70 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
floor 0
    3 ms  P10 = 1
   18 ms  P10 = 0
floor 0
   30 ms  P10 = 1
   45 ms  P10 = 0
   70 ms  end
---hint
Вызовы — биты одного числа: «есть выше» — сдвиг вправо, «есть ниже» — маска. Решение «что делать на этаже» — одна функция, её вызывают после приезда, после закрытия дверей и при вызове стоящего лифта.
````

## Что вы теперь умеете

Вы прошли основной курс: от `printf("Hello")` до прибора с прерываниями. Вы умеете

- писать, собирать и отлаживать программы из нескольких файлов;
- работать с памятью, указателями, структурами, файлами и битами;
- проектировать модули и автоматы;
- читать предупреждения и избегать неопределённого поведения;
- управлять периферией микроконтроллера.

## Куда дальше

| Хочется | Где |
|---|---|
| классические задачи | вкладка K&R |
| указатели до конца | вкладка Pointers |
| биты, регистры, CRC | вкладка Bits |
| MISRA, запуск, стек, прерывания | вкладка Embedded |
| увидеть, во что превращается Си | [Emulator](#/emu) |
| книги | Gustedt «Modern C», Сикорд «Эффективный C», «Design Patterns for Embedded Systems in C» |

Лучшее упражнение — **свой прибор**: мигалка, термометр, часы. Возьмите недорогую плату, прочитайте раздел о GPIO в её документации и повторите урок [Регистры и выводы](#/l/gpio-registers) на настоящем железе.
