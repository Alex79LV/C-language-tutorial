---
id: gpio-registers
title: Регистры и выводы
summary: Регистр как ячейка памяти по адресу, структура регистров, volatile, настройка направления, запись и чтение выводов, маски, кнопка с подтяжкой, фронт нажатия, дребезг.
sources: «Design Patterns for Embedded Systems in C», гл. 3.1, 3.6; Прата, гл. 15; Barr Group, правила 1.8 и 5.3; King, гл. 20.3 («The volatile Type Qualifier», «Using Pointers as Addresses»)
---

## Регистр — это адрес

**Регистр** периферии — ячейка памяти, за которой стоит «железо». Записали число — на ножке появилось напряжение. На настоящем микроконтроллере адреса указаны в документации, и к ним обращаются через указатель:

```c norun
#define GPIO ((gpio_regs_t *)0x40020000u)       /* the address is from the manual */
```

Сама структура описывает порядок регистров. В учебной плате она такая:

```c norun
typedef struct {
    volatile uint32_t DIR;          /* 1 = output, 0 = input */
    volatile uint32_t IN;           /* levels of the pins */
    volatile uint32_t OUT;          /* levels of the output pins */
    volatile uint32_t IRQ;          /* interrupts, a later lesson */
    volatile uint32_t CHANGED;
} gpio_regs_t;
```

Один бит — один вывод. `GPIO->OUT |= 1u << 5` включает вывод 5 и не трогает остальные: всё, что вы узнали о масках в уроке [Маски и флаги](#/l/bit-masks), здесь и пригодится.

## Зачем volatile

Обычная переменная меняется только тогда, когда её меняет программа, и компилятор на это рассчитывает: читает один раз и помнит значение. Регистр меняется **сам**. Без `volatile` компилятор вправе превратить ожидание в бесконечный цикл:

```c norun
uint32_t *in = (uint32_t *)0x40020004u;     /* volatile is missing */

while ((*in & 1u) == 0) {                   /* may be read only once */
}
```

`volatile` требует: **каждое** чтение и **каждая** запись выполняются в точности. Барр (правило 1.8) обязывает ставить его у регистров и у переменных, общих с прерыванием.

## Вывод

```c stdin="30 end\n"
#include "board.h"

enum { RED = 4, GREEN = 5, BLUE = 6 };

#define PIN(n) (1u << (n))

static void pin_write(unsigned n, bool level)
{
    if (level) {
        GPIO->OUT |= PIN(n);
    } else {
        GPIO->OUT &= ~PIN(n);
    }
}

int main(void)
{
    board_init();
    GPIO->DIR |= PIN(RED) | PIN(GREEN) | PIN(BLUE);
    for (unsigned n = RED; ; n = (n == BLUE) ? RED : n + 1) {
        pin_write(n, true);
        for (int i = 0; i < 5; i++) {
            board_sleep();
        }
        pin_write(n, false);
    }
}
```

`GPIO->OUT = PIN(RED)` выключил бы все остальные выводы. Поэтому пишут `|=` и `&= ~`.

## Ввод

Чтение вывода — `(GPIO->IN >> n) & 1u`. Кнопка на входе 3 управляет светодиодом на выводе 5:

```c stdin="5 pin 3 1\n20 pin 3 0\n30 pin 3 1\n35 pin 3 0\n50 end\n"
#include "board.h"

#define BUTTON 3u
#define LED    5u

static bool pin_read(unsigned n)
{
    return ((GPIO->IN >> n) & 1u) != 0;
}

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << LED;                     /* BUTTON stays an input */
    for (;;) {
        if (pin_read(BUTTON)) {
            GPIO->OUT |= 1u << LED;
        } else {
            GPIO->OUT &= ~(1u << LED);
        }
        board_sleep();
    }
}
```

На диаграмме видны обе линии: вход зелёный, выход синий. Выход отстаёт не больше чем на один проход цикла.

Часто кнопка соединяет вход с землёй, и нажатая даёт **ноль** (*active low*). Тогда прячьте это в одной функции: `return ((GPIO->IN >> n) & 1u) == 0;`.

## Фронт

«Нажата» — это **состояние**, «нажали» — **событие**. Чтобы отреагировать один раз, нужно помнить предыдущее значение:

```c stdin="5 pin 3 1\n25 pin 3 0\n40 pin 3 1\n45 pin 3 0\n60 end\n"
#include "board.h"

#define BUTTON 3u
#define LED    5u

int main(void)
{
    uint32_t previous = 0;

    board_init();
    GPIO->DIR |= 1u << LED;
    for (;;) {
        uint32_t now = (GPIO->IN >> BUTTON) & 1u;

        if (now == 1 && previous == 0) {        /* a rising edge */
            GPIO->OUT ^= 1u << LED;
        }
        previous = now;
        board_sleep();
    }
}
```

Сразу для всех выводов: `pressed = now & ~previous` — единицы там, где был ноль, а стала единица.

## Дребезг

Контакты кнопки при нажатии несколько миллисекунд «прыгают»: 0-1-0-1-1. Программа увидит несколько нажатий вместо одного. Поэтому состояние принимают, только если оно **держится** некоторое время (5–20 мс). Как это сделать — в уроке [Конечные автоматы](#/l/state-machines).

> [!TIP]
> Названия выводов собирайте в одном месте: `enum { LED = 5, BUTTON = 3 };`. Когда схему изменят, править придётся одну строку.

> [!EMBEDDED]
> У настоящих микроконтроллеров настроек больше: подтяжка, скорость, режим «альтернативной функции», тактирование порта. Забытое тактирование — самая частая причина «почему не мигает». Регистры установки и сброса, которые меняют вывод одной записью, описаны в уроке [Регистры периферии](#/l/bits-3-1).

```quiz
? Что запрещает `volatile`?
+ пропускать и переставлять обращения к этой ячейке
- менять переменную
- читать переменную дважды

? Как включить вывод 7, не трогая остальные?
+ `GPIO->OUT |= 1u << 7;`
- `GPIO->OUT = 1u << 7;`
- `GPIO->OUT = 7;`

? Как найти выводы, на которых только что появилась единица?
+ `now & ~previous`
- `now ^ previous`
- `now | previous`

? Что такое дребезг?
+ быстрые ложные переключения контактов при нажатии
- слишком долгое нажатие
- ошибка компилятора

? Сколько выводов настроит `GPIO->DIR |= 0xF0u`?
= 4
```

## Практика

````task
id: three-buttons
title: Три кнопки
---
Кнопки на входах 0, 1, 2 нажаты, когда на входе **ноль** (сценарий в момент 0 устанавливает на них единицы). Светодиоды на выводах 8, 9, 10. Каждый светодиод горит, пока нажата его кнопка; светодиод на выводе 11 горит, пока нажаты **хотя бы две** кнопки. Используйте маски и сдвиг, а не три одинаковых `if`.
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

#define BUTTONS 0x7u
#define LEDS    (BUTTONS << 8)
#define MANY    (1u << 11)

int main(void)
{
    board_init();
    GPIO->DIR |= LEDS | MANY;
    for (;;) {
        uint32_t pressed = ~GPIO->IN & BUTTONS;
        uint32_t out = GPIO->OUT & ~(LEDS | MANY);

        out |= pressed << 8;
        if ((pressed & (pressed - 1u)) != 0) {      /* more than one bit is set */
            out |= MANY;
        }
        GPIO->OUT = out;
        board_sleep();
    }
}
---rules
require /<<\s*8/ Состояние кнопок переносится на светодиоды сдвигом.
---tests
stdin: 0 pin 0 1\n0 pin 1 1\n0 pin 2 1\n5 pin 0 0\n10 pin 2 0\n15 pin 0 1\n20 pin 2 1\n30 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    0 ms  P11 = 0
    5 ms  P8 = 1
   10 ms  P10 = 1
   10 ms  P11 = 1
   15 ms  P8 = 0
   15 ms  P11 = 0
   20 ms  P10 = 0
   30 ms  end
===
stdin: 0 pin 0 1\n0 pin 1 1\n0 pin 2 1\n3 pin 0 0\n3 pin 1 0\n3 pin 2 0\n9 pin 1 1\n12 end
stdout:
    0 ms  P8 = 0
    0 ms  P9 = 0
    0 ms  P10 = 0
    0 ms  P11 = 0
    3 ms  P8 = 1
    3 ms  P9 = 1
    3 ms  P10 = 1
    3 ms  P11 = 1
    9 ms  P9 = 0
   12 ms  end
---hint
Нажатые кнопки — `~GPIO->IN & 7`. «Больше одного бита» — `x & (x - 1)` не ноль.
````

````task
id: press-counter
title: Счётчик нажатий
---
При каждом нажатии кнопки (вход 0, нажата — единица) число на светодиодах 4–7 увеличивается на 1; после 15 снова 0. Младший бит числа — на выводе 4. Кнопка на входе 1 при нажатии сбрасывает число в 0. Остальные выводы программа не трогает.
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR |= 0xF0u;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define PLUS  (1u << 0)
#define CLEAR (1u << 1)
#define SHIFT 4
#define LEDS  (0xFu << SHIFT)

int main(void)
{
    uint32_t previous = 0, count = 0;

    board_init();
    GPIO->DIR |= LEDS;
    for (;;) {
        uint32_t now = GPIO->IN;
        uint32_t pressed = now & ~previous;

        if (pressed & PLUS) {
            count = (count + 1u) & 0xFu;
        }
        if (pressed & CLEAR) {
            count = 0;
        }
        GPIO->OUT = (GPIO->OUT & ~LEDS) | (count << SHIFT);
        previous = now;
        board_sleep();
    }
}
---tests
stdin: 5 pin 0 1\n8 pin 0 0\n10 pin 0 1\n20 pin 0 0\n25 pin 0 1\n26 pin 0 0\n30 pin 1 1\n40 end
stdout:
    0 ms  P4 = 0
    0 ms  P5 = 0
    0 ms  P6 = 0
    0 ms  P7 = 0
    5 ms  P4 = 1
   10 ms  P4 = 0
   10 ms  P5 = 1
   25 ms  P4 = 1
   30 ms  P4 = 0
   30 ms  P5 = 0
   40 ms  end
===
stdin: 1 pin 0 1\n2 pin 0 0\n3 pin 0 1\n4 pin 0 0\n5 pin 0 1\n6 pin 0 0\n7 pin 0 1\n8 pin 0 0\n20 end
stdout:
    0 ms  P4 = 0
    0 ms  P5 = 0
    0 ms  P6 = 0
    0 ms  P7 = 0
    1 ms  P4 = 1
    3 ms  P4 = 0
    3 ms  P5 = 1
    5 ms  P4 = 1
    7 ms  P4 = 0
    7 ms  P5 = 0
    7 ms  P6 = 1
   20 ms  end
---hint
Событие — фронт: `now & ~previous`. Вывести число: сбросить четыре бита и поставить `count << 4`.
````
