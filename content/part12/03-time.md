---
id: timers-tasks
title: Время без задержек
summary: Аппаратный таймер и его флаг, счётчик миллисекунд, почему задержка мешает, сравнение прошедшего времени, несколько задач в одном цикле, таблица задач, отложенное действие, переполнение счётчика.
sources: «Design Patterns for Embedded Systems in C», гл. 4.2 («Cyclic Executive Pattern»); «Embedded Software Development with C», гл. 2; Barr Group, правило 8.4
---

## Таймер

Считать вызовы `board_sleep()` можно только в модели. На настоящем микроконтроллере время отсчитывает **таймер**: он сам увеличивает счётчик и раз в период поднимает флаг.

| Регистр | Что в нём |
|---|---|
| `TIMER->RELOAD` | период, мс |
| `TIMER->CTRL` | `TIMER_EN` — включён, `TIMER_IRQ` — просить прерывание |
| `TIMER->COUNT` | текущий счёт |
| `TIMER->STATUS` | `TIMER_FLAG` — период прошёл; **сбрасывает программа** |

```c stdin="60 end\n"
#include "board.h"

#define LED 5u

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << LED;
    TIMER->RELOAD = 15;
    TIMER->CTRL = TIMER_EN;
    for (;;) {
        if ((TIMER->STATUS & TIMER_FLAG) != 0) {
            TIMER->STATUS &= ~TIMER_FLAG;       /* or we see it again at once */
            GPIO->OUT ^= 1u << LED;
        }
        board_sleep();
    }
}
```

Проверять флаг в цикле — это **опрос** (*polling*). Прерывания — в следующем уроке.

## Чем плоха задержка

Пока программа стоит в `wait_ms(500)`, она не видит кнопок и теряет данные. Две задержки подряд складываются, и вторая мигалка начинает зависеть от первой.

Выход: не ждать, а **спрашивать, пора ли**. Нужен общий счётчик миллисекунд:

```c stdin="3 pin 0 1\n9 pin 0 0\n12 pin 0 1\n14 pin 0 0\n60 end\n"
#include "board.h"

#define LED_SLOW 4u
#define LED_FAST 5u
#define LED_KEY  6u

static uint32_t now = 0;                /* milliseconds since the start */

static void slow_task(void)
{
    static uint32_t last = 0;

    if (now - last >= 20) {
        last += 20;
        GPIO->OUT ^= 1u << LED_SLOW;
    }
}

static void fast_task(void)
{
    static uint32_t last = 0;

    if (now - last >= 6) {
        last += 6;
        GPIO->OUT ^= 1u << LED_FAST;
    }
}

static void key_task(void)
{
    if (GPIO->IN & 1u) {
        GPIO->OUT |= 1u << LED_KEY;
    } else {
        GPIO->OUT &= ~(1u << LED_KEY);
    }
}

int main(void)
{
    board_init();
    GPIO->DIR |= (1u << LED_SLOW) | (1u << LED_FAST) | (1u << LED_KEY);
    for (;;) {
        slow_task();
        fast_task();
        key_task();
        board_sleep();
        now++;
    }
}
```

Посмотрите на диаграмму: три задачи идут независимо, кнопка отзывается сразу.

Каждая задача помнит **когда она работала в последний раз** и немедленно возвращается, если её время не пришло. `last += 20`, а не `last = now`: так опоздание одного раза не сдвигает все следующие.

## Прошедшее время

Сравнивайте `now - last >= period`, а не `now >= last + period`. Счётчик `uint32_t` переполнится через 49 дней, и тогда второе условие ошибётся, а разность беззнаковых останется верной. Подробный разбор — в уроке [Время и главный цикл](#/l/emb-2-6).

## Таблица задач

Когда задач много, их описывают таблицей — получается **планировщик**:

```c stdin="50 end\n"
#include "board.h"
#include <stdio.h>

typedef struct {
    void (*run)(void);
    uint32_t period;
    uint32_t last;
} task_t;

static void blink(void)
{
    GPIO->OUT ^= 1u << 2;
}

static void measure(void)
{
    printf("measure\n");
}

int main(void)
{
    static task_t tasks[] = {
        { .run = blink,   .period = 12 },
        { .run = measure, .period = 20 }
    };
    uint32_t now = 0;

    board_init();
    GPIO->DIR |= 1u << 2;
    for (;;) {
        board_sleep();
        now++;
        for (size_t i = 0; i < sizeof tasks / sizeof tasks[0]; i++) {
            task_t *t = &tasks[i];

            if (now - t->last >= t->period) {
                t->last += t->period;
                t->run();
            }
        }
    }
}
```

Требование к задачам одно: каждая должна быть **короткой**. Если одна займёт 50 мс, опоздают все.

## Отложенное действие

«Включить на 30 мс после нажатия» — это не задержка, а **срок**: запомнить момент начала и проверять в цикле.

```c stdin="5 pin 0 1\n8 pin 0 0\n60 end\n"
#include "board.h"

#define LED 3u

int main(void)
{
    uint32_t now = 0, started = 0, previous = 0;
    bool active = false;

    board_init();
    GPIO->DIR |= 1u << LED;
    for (;;) {
        uint32_t key = GPIO->IN & 1u;

        if (key && !previous) {
            active = true;
            started = now;
            GPIO->OUT |= 1u << LED;
        }
        if (active && now - started >= 30) {
            active = false;
            GPIO->OUT &= ~(1u << LED);
        }
        previous = key;
        board_sleep();
        now++;
    }
}
```

Отдельный признак `active` нужен: по одному лишь `started == 0` нельзя понять, идёт ли отсчёт.

> [!EMBEDDED]
> Когда задач становится десятки и у них разные приоритеты, берут **операционную систему реального времени** (RTOS): FreeRTOS, Zephyr. Но большинство небольших приборов прекрасно работает на суперцикле с таблицей задач.

```quiz
? Кто сбрасывает флаг таймера в учебной плате?
+ программа
- таймер сам
- `board_sleep`

? Почему `now - last >= period` лучше, чем `now >= last + period`?
+ остаётся верным при переполнении счётчика
- быстрее
- короче

? Почему `last += period`, а не `last = now`?
+ опоздания не накапливаются
- чтобы не было переполнения
- разницы нет

? Какими должны быть задачи суперцикла?
+ короткими, без ожиданий внутри
- длинными, чтобы реже переключаться
- рекурсивными

? Как сделать «выключить через 30 мс», не останавливая программу?
+ запомнить момент начала и проверять прошедшее время
- вызвать `wait_ms(30)`
- использовать `goto`
```

## Практика

````task
id: task-table
title: Планировщик
---
Напишите планировщик на таблице задач. Задачи: вывод 0 переключается каждые 4 мс, вывод 1 — каждые 10 мс, вывод 2 — каждые 25 мс **и первый раз** через 5 мс после старта (поле `delay`: первый запуск через `delay` мс, дальше через `period`; если `delay` равно нулю, первый запуск через `period`).

Функции задач получают номер вывода параметром: `void (*run)(unsigned pin)`.
---starter
#include "board.h"

typedef struct {
    void (*run)(unsigned pin);
    unsigned pin;
    uint32_t period;
    uint32_t delay;
} task_t;

int main(void)
{
    board_init();
    GPIO->DIR |= 7u;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

typedef struct {
    void (*run)(unsigned pin);
    unsigned pin;
    uint32_t period;
    uint32_t delay;
    uint32_t start;             /* when the current wait began */
    uint32_t wait;              /* how long it is */
} task_t;

static void toggle(unsigned pin)
{
    GPIO->OUT ^= 1u << pin;
}

int main(void)
{
    static task_t tasks[] = {
        { .run = toggle, .pin = 0, .period = 4 },
        { .run = toggle, .pin = 1, .period = 10 },
        { .run = toggle, .pin = 2, .period = 25, .delay = 5 }
    };
    const size_t count = sizeof tasks / sizeof tasks[0];
    uint32_t now = 0;

    board_init();
    GPIO->DIR |= 7u;
    for (size_t i = 0; i < count; i++) {
        tasks[i].wait = (tasks[i].delay != 0) ? tasks[i].delay : tasks[i].period;
    }
    for (;;) {
        board_sleep();
        now++;
        for (size_t i = 0; i < count; i++) {
            task_t *t = &tasks[i];

            if (now - t->start >= t->wait) {
                t->start += t->wait;
                t->wait = t->period;
                t->run(t->pin);
            }
        }
    }
}
---rules
require /task_t\s+\w+\s*\[/ Задачи описаны таблицей.
require /\.\s*run\s*\(|->\s*run\s*\(/ Задача вызывается через указатель.
---tests
stdin: 32 end
stdout:
    0 ms  P0 = 0
    0 ms  P1 = 0
    0 ms  P2 = 0
    4 ms  P0 = 1
    5 ms  P2 = 1
    8 ms  P0 = 0
   10 ms  P1 = 1
   12 ms  P0 = 1
   16 ms  P0 = 0
   20 ms  P0 = 1
   20 ms  P1 = 0
   24 ms  P0 = 0
   28 ms  P0 = 1
   30 ms  P1 = 1
   30 ms  P2 = 0
   32 ms  P0 = 0
   32 ms  end
===
stdin: 60 end
stdout:
    0 ms  P0 = 0
    0 ms  P1 = 0
    0 ms  P2 = 0
    4 ms  P0 = 1
    5 ms  P2 = 1
    8 ms  P0 = 0
   10 ms  P1 = 1
   12 ms  P0 = 1
   16 ms  P0 = 0
   20 ms  P0 = 1
   20 ms  P1 = 0
   24 ms  P0 = 0
   28 ms  P0 = 1
   30 ms  P1 = 1
   30 ms  P2 = 0
   32 ms  P0 = 0
   36 ms  P0 = 1
   40 ms  P0 = 0
   40 ms  P1 = 0
   44 ms  P0 = 1
   48 ms  P0 = 0
   50 ms  P1 = 1
   52 ms  P0 = 1
   55 ms  P2 = 1
   56 ms  P0 = 0
   60 ms  P0 = 1
   60 ms  P1 = 0
   60 ms  end
---hint
Храните начало ожидания и его длину. Первый раз длина — `delay` (если не ноль), потом всегда `period`.
````

````task
id: long-press
title: Долгое нажатие
---
Кнопка на входе 0. Короткое нажатие (меньше 20 мс) переключает вывод 4 **в момент отпускания**. Долгое (20 мс и больше) переключает вывод 5 **сразу, как только прошло 20 мс**, и при отпускании ничего не делает.
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR |= (1u << 4) | (1u << 5);
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define LONG_MS 20u

int main(void)
{
    uint32_t now = 0, pressed_at = 0, previous = 0;
    bool handled = false;

    board_init();
    GPIO->DIR |= (1u << 4) | (1u << 5);
    for (;;) {
        uint32_t key = GPIO->IN & 1u;

        if (key && !previous) {
            pressed_at = now;
            handled = false;
        }
        if ((key || previous) && !handled && now - pressed_at >= LONG_MS) {
            handled = true;
            GPIO->OUT ^= 1u << 5;
        }
        if (!key && previous && !handled) {
            GPIO->OUT ^= 1u << 4;
        }
        previous = key;
        board_sleep();
        now++;
    }
}
---tests
stdin: 5 pin 0 1\n12 pin 0 0\n20 pin 0 1\n60 pin 0 0\n70 pin 0 1\n75 pin 0 0\n90 end
stdout:
    0 ms  P4 = 0
    0 ms  P5 = 0
   12 ms  P4 = 1
   40 ms  P5 = 1
   75 ms  P4 = 0
   90 ms  end
===
stdin: 10 pin 0 1\n29 pin 0 0\n40 pin 0 1\n60 pin 0 0\n80 end
stdout:
    0 ms  P4 = 0
    0 ms  P5 = 0
   29 ms  P4 = 1
   60 ms  P5 = 1
   80 ms  end
---hint
Запомните момент нажатия и признак «уже обработано». Сравнение `now - pressed_at >= 20` делайте, пока кнопка нажата. Во втором тесте нажатие длится ровно 20 мс: подумайте, какая проверка должна идти первой.
````
