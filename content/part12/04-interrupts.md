---
id: irq-basics
title: Прерывания
summary: Что такое прерывание и обработчик, подключение и разрешение, сброс флага, тик таймера, прерывание от вывода, флаг для главного цикла, volatile и критическая секция, опрос или прерывание.
sources: «Design Patterns for Embedded Systems in C», гл. 3.7 («Interrupt Pattern»), 3.8 («Polling Pattern»), 4.4; Barr Group, правила 1.8 и 6.5; «Low-Level Programming» (Жирков), гл. 6
---

## Телефонный звонок

Опрос — это выглядывать в окно каждую минуту: не пришёл ли гость. **Прерывание** — дверной звонок: можно заниматься своим делом, а когда позвонят — отложить его, открыть и вернуться.

Порядок такой:

1. периферия поднимает **флаг** и просит прерывание;
2. процессор заканчивает текущую команду и запоминает, где остановился;
3. вызывает **обработчик** — функцию, которую вы для этого назначили;
4. обработчик делает дело, **сбрасывает флаг** и завершается;
5. процессор продолжает с того же места.

Главный цикл об этом не знает.

## Тик

```c stdin="50 end\n"
#include "board.h"

#define LED 5u

static volatile uint32_t ticks = 0;         /* shared with the handler */

static void on_timer(void)
{
    TIMER->STATUS &= ~TIMER_FLAG;           /* first of all */
    ticks++;
}

int main(void)
{
    uint32_t last = 0;

    board_init();
    GPIO->DIR |= 1u << LED;
    TIMER->RELOAD = 1;
    TIMER->CTRL = TIMER_EN | TIMER_IRQ;
    irq_attach(IRQ_TIMER, on_timer);
    irq_enable();                           /* disabled after reset */
    for (;;) {
        if (ticks - last >= 12) {
            last += 12;
            GPIO->OUT ^= 1u << LED;
        }
        board_sleep();
    }
}
```

Миллисекунды теперь считает обработчик, а главный цикл только смотрит на `ticks`. Даже если цикл задержится, время не собьётся.

Переменная, которую меняет обработчик, а читает `main`, обязана быть `volatile`: компилятор не видит, что её кто-то меняет.

## Забытый флаг

Если обработчик не сбросит флаг, прерывание тут же случится снова — и так бесконечно. Учебная плата это замечает:

```c stdin="7 pin 4 1\n50 end\n"
#include "board.h"

static volatile uint32_t presses = 0;

static void on_pin(void)
{
    presses++;                              /* the flag is not cleared */
}

int main(void)
{
    board_init();
    GPIO->IRQ = 1u << 4;
    irq_attach(IRQ_PIN, on_pin);
    irq_enable();
    for (;;) {
        board_sleep();
    }
}
```

Добавьте первой строкой обработчика `GPIO->CHANGED = 0;` — программа заработает.

## Правила обработчика

- **Короткий**: поднять флаг, переложить байт, увеличить счётчик. Долгая работа — в главном цикле.
- **Не ждёт**: никаких циклов ожидания и `board_sleep()`.
- **Не печатает**: `printf` медленный и не рассчитан на вызов из прерывания.
- **Сбрасывает свой флаг**, по возможности сразу.
- Функции, общие с главным циклом, должны это допускать.

Обычная связь — **флаг**:

```c stdin="5 pin 0 1\n15 pin 0 0\n30 pin 0 1\n35 pin 0 0\n50 end\n"
#include "board.h"

static volatile bool button_event = false;

static void on_pin(void)
{
    uint32_t changed = GPIO->CHANGED;

    GPIO->CHANGED = 0;
    if ((changed & 1u) && (GPIO->IN & 1u)) {    /* a rising edge of pin 0 */
        button_event = true;
    }
}

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << 6;
    GPIO->IRQ = 1u << 0;                        /* watch pin 0 */
    irq_attach(IRQ_PIN, on_pin);
    irq_enable();
    for (;;) {
        if (button_event) {
            button_event = false;               /* clear it before the work */
            GPIO->OUT ^= 1u << 6;
        }
        board_sleep();
    }
}
```

## Критическая секция

Обработчик может вмешаться **между** двумя действиями главного цикла. Если он и цикл меняют одни и те же данные, на это время прерывания запрещают:

```c norun
uint32_t take_count(void)
{
    uint32_t n;

    irq_disable();              /* nobody interferes here */
    n = count;
    count = 0;
    irq_enable();
    return n;
}
```

Без запрета событие, случившееся между чтением и обнулением, пропало бы. Секция должна быть очень короткой: пока она длится, события ждут.

`volatile` от этого **не защищает**: он заставляет читать память, но не делает два действия неделимыми. Примеры потерь и правильное восстановление состояния — в уроке [Общие данные и критические секции](#/l/emb-2-4).

> [!NOTE]
> В учебной плате обработчики выполняются только внутри `board_sleep()`, поэтому «вклиниться» в середину вашего кода они не могут. На настоящем процессоре — могут, между любыми двумя командами. Пишите так, будто плата настоящая.

## Опрос или прерывание

| | Опрос | Прерывание |
|---|---|---|
| код | проще | сложнее |
| отклик | через проход цикла | сразу |
| короткий импульс | можно пропустить | не пропустить |
| процессор спит | нет | может |
| отладка | легче | труднее |

Редкие и срочные события — прерывания. Медленные (кнопка, температура) — опрос по таймеру.

> [!EMBEDDED]
> На настоящем микроконтроллере функция-обработчик имеет особое имя (`TIM2_IRQHandler`) или объявление (`ISR(TIMER0_OVF_vect)`, `#pragma vector`), а адрес её лежит в **таблице векторов**. Устройство таблицы — в уроке [Прерывания](#/l/emb-2-3).

```quiz
? Что обработчик обязан сделать с флагом?
+ сбросить
- установить
- ничего

? Зачем `volatile` у `ticks`?
+ переменную меняет обработчик, и компилятор об этом не знает
- чтобы она была быстрее
- чтобы запретить прерывания

? Что нельзя делать в обработчике?
+ ждать и печатать
- менять переменные
- сбрасывать флаг

? Что такое критическая секция?
+ участок кода, во время которого прерывания запрещены
- самый важный обработчик
- начало `main`

? Защищает ли `volatile` от потери события между чтением и обнулением?
+ нет
- да
```

## Практика

````task
id: pulse-counter
title: Счётчик импульсов
---
На вход 2 приходят импульсы. Обработчик `IRQ_PIN` считает **нарастающие** фронты. Каждые 25 мс (таймер, прерывание с периодом 1 мс) главный цикл забирает счётчик — читает и обнуляет в критической секции — и печатает `printf("%lu pulses\n", …)`. Печатать и ждать в обработчиках нельзя.
---starter
#include "board.h"
#include <stdio.h>

static volatile uint32_t ticks = 0;
static volatile uint32_t pulses = 0;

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

#define PERIOD 25u
#define INPUT  (1u << 2)

static volatile uint32_t ticks = 0;
static volatile uint32_t pulses = 0;

static void on_timer(void)
{
    TIMER->STATUS &= ~TIMER_FLAG;
    ticks++;
}

static void on_pin(void)
{
    uint32_t changed = GPIO->CHANGED;

    GPIO->CHANGED = 0;
    if ((changed & GPIO->IN & INPUT) != 0) {
        pulses++;
    }
}

static uint32_t take_pulses(void)
{
    uint32_t n;

    irq_disable();
    n = pulses;
    pulses = 0;
    irq_enable();
    return n;
}

int main(void)
{
    uint32_t last = 0;

    board_init();
    GPIO->IRQ = INPUT;
    TIMER->RELOAD = 1;
    TIMER->CTRL = TIMER_EN | TIMER_IRQ;
    irq_attach(IRQ_TIMER, on_timer);
    irq_attach(IRQ_PIN, on_pin);
    irq_enable();
    for (;;) {
        if (ticks - last >= PERIOD) {
            last += PERIOD;
            printf("%lu pulses\n", (unsigned long)take_pulses());
        }
        board_sleep();
    }
}
---rules
require /irq_disable\s*\(\s*\)[\s\S]*irq_enable\s*\(\s*\)/ Есть критическая секция.
require /irq_attach\s*\(\s*IRQ_PIN/ Фронты считает обработчик `IRQ_PIN`.
---tests
stdin: 3 pin 2 1\n4 pin 2 0\n8 pin 2 1\n20 pin 2 0\n24 pin 2 1\n40 pin 2 0\n60 end
stdout:
3 pulses
0 pulses
   60 ms  end
===
stdin: 30 pin 2 1\n35 pin 2 0\n45 pin 2 1\n55 pin 2 0\n70 pin 2 1\n80 end
stdout:
0 pulses
2 pulses
1 pulses
   80 ms  end
---hint
Нарастающий фронт: вывод изменился (`CHANGED`) и сейчас на нём единица. Время считает обработчик таймера.
````

````task
id: reaction-timer
title: Измеритель реакции
---
Через 30 мс после старта загорается светодиод на выводе 7. Игрок нажимает кнопку (вход 0, прерывание `IRQ_PIN`). Обработчик запоминает момент нажатия (`ticks`), главный цикл гасит светодиод и печатает `reaction N ms` — сколько прошло от включения светодиода. Нажатие до включения — `too early`, светодиод не загорается. После результата программа больше ничего не печатает. Тик — прерывание таймера.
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

#define LED   (1u << 7)
#define KEY   (1u << 0)
#define START 30u

static volatile uint32_t ticks = 0;
static volatile uint32_t pressed_at = 0;
static volatile bool pressed = false;

static void on_timer(void)
{
    TIMER->STATUS &= ~TIMER_FLAG;
    ticks++;
}

static void on_pin(void)
{
    uint32_t changed = GPIO->CHANGED;

    GPIO->CHANGED = 0;
    if ((changed & GPIO->IN & KEY) != 0 && !pressed) {
        pressed_at = ticks;
        pressed = true;
    }
}

int main(void)
{
    bool lit = false, done = false;

    board_init();
    GPIO->DIR |= LED;
    GPIO->IRQ = KEY;
    TIMER->RELOAD = 1;
    TIMER->CTRL = TIMER_EN | TIMER_IRQ;
    irq_attach(IRQ_TIMER, on_timer);
    irq_attach(IRQ_PIN, on_pin);
    irq_enable();
    for (;;) {
        if (!done && pressed) {
            done = true;
            if (lit) {
                GPIO->OUT &= ~LED;
                printf("reaction %lu ms\n", (unsigned long)(pressed_at - START));
            } else {
                printf("too early\n");
            }
        }
        if (!done && !lit && ticks >= START) {
            lit = true;
            GPIO->OUT |= LED;
        }
        board_sleep();
    }
}
---rules
require /irq_attach\s*\(\s*IRQ_TIMER/ Время считает обработчик таймера.
require /irq_attach\s*\(\s*IRQ_PIN/ Нажатие ловит обработчик вывода.
---tests
stdin: 52 pin 0 1\n60 pin 0 0\n70 pin 0 1\n100 end
stdout:
    0 ms  P7 = 0
   30 ms  P7 = 1
reaction 22 ms
   52 ms  P7 = 0
  100 ms  end
===
stdin: 12 pin 0 1\n20 pin 0 0\n40 pin 0 1\n80 end
stdout:
    0 ms  P7 = 0
too early
   80 ms  end
===
stdin: 50 end
stdout:
    0 ms  P7 = 0
   30 ms  P7 = 1
   50 ms  end
---hint
Обработчик вывода только запоминает `ticks` и поднимает признак. Всё остальное решает главный цикл.
````
