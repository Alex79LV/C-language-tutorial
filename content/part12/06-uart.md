---
id: uart-protocol
title: Последовательный порт
summary: Как передаётся байт, регистры UART, передача с ожиданием и через очередь, приём опросом и прерыванием, кольцевой буфер, потеря символов, сборка строки, разбор команд, ответы об ошибках.
sources: «Embedded Software Development with C», гл. 6; «Design Patterns for Embedded Systems in C», гл. 4.6 («Queuing Pattern»); Barr Group, правила 1.8 и 6.5; King, гл. 22.5
---

## Байт по проводу

**UART** передаёт байты по одному проводу бит за битом. Обеим сторонам нужно договориться о скорости (*baud rate*): 115200 бод — около 11 байтов в миллисекунду. В учебной плате — **один символ в миллисекунду** в каждую сторону.

| Регистр | Смысл |
|---|---|
| `UART->TXDATA` | сюда пишут символ; `UART_EMPTY`, когда передатчик свободен |
| `UART->RXDATA` | принятый символ |
| `UART->STATUS` | `UART_RXNE` — символ пришёл, `UART_OVERRUN` — символ потерян |
| `UART->CTRL` | `UART_RXIE` — прерывание при приёме |

Флаги в `STATUS` сбрасывает программа.

## Передача

```c stdin="60 end\n"
#include "board.h"

static void uart_put(char c)
{
    while (UART->TXDATA != UART_EMPTY) {
        board_sleep();                      /* the transmitter is busy */
    }
    UART->TXDATA = (unsigned char)c;
}

static void uart_print(const char *s)
{
    for (; *s != '\0'; s++) {
        uart_put(*s);
    }
}

int main(void)
{
    board_init();
    uart_print("Hello!\n");
    uart_print("Board is ready\n");
    for (;;) {
        board_sleep();
    }
}
```

Посмотрите на время: плата печатает строку, когда передан `\n`. Семь символов заняли 7 мс — и всё это время программа **ждала**. Если записать символ в занятый передатчик, предыдущий пропадёт.

## Приём

```c stdin="5 uart abc\n40 end\n"
#include "board.h"
#include <stdio.h>

int main(void)
{
    board_init();
    for (;;) {
        if ((UART->STATUS & UART_RXNE) != 0) {
            char c = (char)UART->RXDATA;

            UART->STATUS &= ~UART_RXNE;         /* ready for the next one */
            printf("received %d\n", c);
        }
        board_sleep();
    }
}
```

Символ хранится в единственном регистре. Не успели прочитать — следующий его затрёт, и поднимется `UART_OVERRUN`. Опрос годится, только если главный цикл **быстрее** линии.

## Кольцевой буфер

Надёжный способ — прерывание и **очередь**. Обработчик только перекладывает символ, а главный цикл разбирает их, когда дойдут руки:

```c stdin="5 uart hello\n15 uart world\n80 end\n"
#include "board.h"
#include <stdio.h>

#define RX_SIZE 16u                 /* a power of two */

static volatile char rx_data[RX_SIZE];
static volatile uint32_t rx_head = 0;       /* changed only by the handler */
static uint32_t rx_tail = 0;                /* changed only by the main loop */

static void on_uart(void)
{
    char c = (char)UART->RXDATA;

    UART->STATUS &= ~UART_RXNE;
    if (rx_head - rx_tail < RX_SIZE) {
        rx_data[rx_head % RX_SIZE] = c;
        rx_head++;
    }                                       /* else: the queue is full, drop it */
}

static bool uart_get(char *c)
{
    if (rx_tail == rx_head) {
        return false;
    }
    *c = rx_data[rx_tail % RX_SIZE];
    rx_tail++;
    return true;
}

int main(void)
{
    board_init();
    UART->CTRL = UART_RXIE;
    irq_attach(IRQ_UART, on_uart);
    irq_enable();
    for (;;) {
        char c;

        for (int i = 0; i < 20; i++) {      /* a slow main loop */
            board_sleep();
        }
        printf("[");
        while (uart_get(&c)) {
            putchar(c == '\n' ? '|' : c);
        }
        printf("]\n");
    }
}
```

Главный цикл просыпается раз в 20 мс, но ни один символ не потерян. Очередь безопасна без запрета прерываний, потому что у каждого указателя **один хозяин**: `rx_head` меняет только обработчик, `rx_tail` — только главный цикл.

## Строка и команда

Символы собирают в строку до `\n`, потом разбирают:

```c stdin="2 uart led on\n20 uart led off\n45 uart fly away\n90 end\n"
#include "board.h"
#include <string.h>

#define LINE_SIZE 20u
#define LED 5u

static void uart_print(const char *s)
{
    for (; *s != '\0'; s++) {
        while (UART->TXDATA != UART_EMPTY) {
            board_sleep();
        }
        UART->TXDATA = (unsigned char)*s;
    }
}

static const char *execute(const char *line)
{
    if (strcmp(line, "led on") == 0) {
        GPIO->OUT |= 1u << LED;
        return "ok\n";
    }
    if (strcmp(line, "led off") == 0) {
        GPIO->OUT &= ~(1u << LED);
        return "ok\n";
    }
    return "error: unknown command\n";
}

int main(void)
{
    char line[LINE_SIZE];
    size_t length = 0;

    board_init();
    GPIO->DIR |= 1u << LED;
    for (;;) {
        if ((UART->STATUS & UART_RXNE) != 0) {
            char c = (char)UART->RXDATA;

            UART->STATUS &= ~UART_RXNE;
            if (c == '\n') {
                line[length] = '\0';
                length = 0;
                uart_print(execute(line));
            } else if (length < LINE_SIZE - 1) {
                line[length] = c;
                length++;
            }
        }
        board_sleep();
    }
}
```

Что здесь важно:

- длина строки ограничена, лишние символы отбрасываются;
- **каждая** команда получает ответ, даже неверная;
- функция `execute` не знает о порте — её легко проверить.

## Двоичный протокол

Текст удобен человеку. Между приборами чаще передают **пакеты**: начало, длина, данные, контрольная сумма. Приём пакета — конечный автомат «жду начало → длина → данные → сумма», с ограничением времени на каждый шаг. Разбор пакетов и CRC — в уроке [Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3).

> [!EMBEDDED]
> На настоящем UART флаг приёма обычно сбрасывается чтением регистра данных, а передачу тоже ведут по прерыванию: обработчик берёт следующий байт из очереди. Большие объёмы передаёт DMA — без участия процессора.

```quiz
? Что будет, если записать символ в занятый передатчик платы?
+ предыдущий символ пропадёт
- передатчик подождёт
- ошибка компиляции

? О чём говорит `UART_OVERRUN`?
+ символ пришёл раньше, чем прочитали предыдущий
- передача закончена
- скорость неверна

? Почему очередь с двумя указателями безопасна без запрета прерываний?
+ каждый указатель меняет только одна сторона
- указатели объявлены `const`
- очередь очень длинная

? Что делать, если строка длиннее буфера?
+ отбрасывать лишнее, не выходя за границы
- писать дальше
- перезапустить плату

? Где должен выполняться разбор команды?
+ в главном цикле
- в обработчике прерывания
```

## Практика

````task
id: uart-echo
title: Эхо с очередью
---
Плата принимает строки и отправляет их обратно заглавными буквами. Символы могут приходить подряд, поэтому приём — по прерыванию в кольцевой буфер на 32 символа. Передача не должна ждать: за один проход цикла передаётся не больше одного символа, и только если передатчик свободен. В главном цикле один вызов `board_sleep()`.
---starter
#include "board.h"
#include <ctype.h>

int main(void)
{
    board_init();

    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"
#include <ctype.h>

#define RX_SIZE 32u

static volatile char rx_data[RX_SIZE];
static volatile uint32_t rx_head = 0;
static uint32_t rx_tail = 0;

static void on_uart(void)
{
    char c = (char)UART->RXDATA;

    UART->STATUS &= ~UART_RXNE;
    if (rx_head - rx_tail < RX_SIZE) {
        rx_data[rx_head % RX_SIZE] = c;
        rx_head++;
    }
}

static bool uart_get(char *c)
{
    if (rx_tail == rx_head) {
        return false;
    }
    *c = rx_data[rx_tail % RX_SIZE];
    rx_tail++;
    return true;
}

int main(void)
{
    board_init();
    UART->CTRL = UART_RXIE;
    irq_attach(IRQ_UART, on_uart);
    irq_enable();
    for (;;) {
        char c;

        if (UART->TXDATA == UART_EMPTY && uart_get(&c)) {
            UART->TXDATA = (uint32_t)toupper((unsigned char)c);
        }
        board_sleep();
    }
}
---rules
require /irq_attach\s*\(\s*IRQ_UART/ Приём идёт по прерыванию.
forbid /board_sleep\s*\(\s*\)[\s\S]*board_sleep\s*\(\s*\)/ Вызов `board_sleep()` в программе один.
---tests
stdin: 3 uart hello\n30 uart two words\n80 end
stdout:
    8 ms  UART: HELLO
   39 ms  UART: TWO WORDS
   80 ms  end
===
stdin: 1 uart abc\n2 uart de\n3 uart f\n60 end
stdout:
    4 ms  UART: ABC
    7 ms  UART: DE
    9 ms  UART: F
   60 ms  end
---hint
Обработчик кладёт символ в очередь. Главный цикл: если передатчик свободен и очередь не пуста — переложить один символ.
````

````task
id: uart-console
title: Консоль управления
---
Команды (строки до 30 символов): `set N V` — вывод `N` (0–15) сделать выходом и установить уровень `V` (0 или 1), ответ `ok`; `get N` — ответ `N=0` или `N=1` по регистру `IN`; `sum a b` — ответ: сумма целых. Неизвестная команда — `error: command`, неверные параметры (не числа, лишние слова, номер или уровень вне диапазона) — `error: arguments`. Пустая строка пропускается. Ответ заканчивается `\n`.

Приём можно сделать опросом, но во время передачи ответа символы теряться не должны: в тестах следующая команда приходит после ответа.
---starter
#include "board.h"
#include <stdio.h>
#include <string.h>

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
#include <string.h>

#define LINE_SIZE 31u

static void uart_print(const char *s)
{
    for (; *s != '\0'; s++) {
        while (UART->TXDATA != UART_EMPTY) {
            board_sleep();
        }
        UART->TXDATA = (unsigned char)*s;
    }
}

static void execute(const char *line, char *reply, size_t size)
{
    char name[8], extra;
    int a, b, n;

    if (sscanf(line, "%7s%n", name, &n) != 1) {
        reply[0] = '\0';
        return;
    }
    line += n;
    if (strcmp(name, "set") == 0) {
        if (sscanf(line, "%d %d %c", &a, &b, &extra) != 2 || a < 0 || a > 15 || b < 0 || b > 1) {
            snprintf(reply, size, "error: arguments\n");
            return;
        }
        GPIO->DIR |= 1u << a;
        GPIO->OUT = (GPIO->OUT & ~(1u << a)) | ((uint32_t)b << a);
        snprintf(reply, size, "ok\n");
    } else if (strcmp(name, "get") == 0) {
        if (sscanf(line, "%d %c", &a, &extra) != 1 || a < 0 || a > 15) {
            snprintf(reply, size, "error: arguments\n");
            return;
        }
        snprintf(reply, size, "%d=%d\n", a, (int)((GPIO->IN >> a) & 1u));
    } else if (strcmp(name, "sum") == 0) {
        if (sscanf(line, "%d %d %c", &a, &b, &extra) != 2) {
            snprintf(reply, size, "error: arguments\n");
            return;
        }
        snprintf(reply, size, "%d\n", a + b);
    } else {
        snprintf(reply, size, "error: command\n");
    }
}

int main(void)
{
    char line[LINE_SIZE], reply[40];
    size_t length = 0;

    board_init();
    for (;;) {
        if ((UART->STATUS & UART_RXNE) != 0) {
            char c = (char)UART->RXDATA;

            UART->STATUS &= ~UART_RXNE;
            if (c == '\n') {
                line[length] = '\0';
                length = 0;
                execute(line, reply, sizeof reply);
                uart_print(reply);
            } else if (length < LINE_SIZE - 1) {
                line[length] = c;
                length++;
            }
        }
        board_sleep();
    }
}
---tests
stdin: 2 uart set 3 1\n20 uart get 3\n40 uart sum -5 12\n70 uart set 3 0\n95 end
stdout:
    9 ms  P3 = 1
   11 ms  UART: ok
   28 ms  UART: 3=1
   50 ms  UART: 7
   77 ms  P3 = 0
   79 ms  UART: ok
   95 ms  end
===
stdin: 2 uart reboot\n40 uart set 16 1\n80 uart get\n120 uart get 5 x\n160 uart sum 1\n200 pin 5 1\n205 uart get 5\n230 end
stdout:
   22 ms  UART: error: command
   64 ms  UART: error: arguments
   99 ms  UART: error: arguments
  143 ms  UART: error: arguments
  181 ms  UART: error: arguments
  213 ms  UART: 5=1
  230 ms  end
---hint
`sscanf` с `%c` в конце ловит лишние слова. Отделите разбор (`execute`) от передачи ответа.
````
