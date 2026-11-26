---
id: state-machines
title: Конечные автоматы
summary: Состояния, события и переходы, автомат на switch, светофор, подавление дребезга автоматом, таблица переходов, действия при входе, что проверять в автомате.
sources: «Design Patterns for Embedded Systems in C», гл. 3.6 («Debouncing Pattern»), 5.2–5.5; MISRA C:2012, правила 16.x; Barr Group, правила 8.2–8.3
---

## Зачем

Прибор почти всегда находится в одном из немногих **состояний**: «ждёт», «греет», «авария». Что делать дальше, зависит от состояния и от **события**. Если записывать это отдельными флагами, их сочетаний становится слишком много и часть из них бессмысленна. **Конечный автомат** (*state machine*) запрещает лишнее: состояние всегда **одно**.

## Светофор

```c stdin="150 end\n"
#include "board.h"

enum { PIN_RED = 1, PIN_YELLOW = 2, PIN_GREEN = 3 };

typedef enum { RED, RED_YELLOW, GREEN, YELLOW } state_t;

static void show(unsigned red, unsigned yellow, unsigned green)
{
    GPIO->OUT = (red << PIN_RED) | (yellow << PIN_YELLOW) | (green << PIN_GREEN);
}

int main(void)
{
    state_t state = RED;
    uint32_t now = 0, entered = 0;

    board_init();
    GPIO->DIR = (1u << PIN_RED) | (1u << PIN_YELLOW) | (1u << PIN_GREEN);
    for (;;) {
        uint32_t in_state = now - entered;
        state_t next = state;

        switch (state) {
        case RED:
            show(1, 0, 0);
            if (in_state >= 40) {
                next = RED_YELLOW;
            }
            break;
        case RED_YELLOW:
            show(1, 1, 0);
            if (in_state >= 10) {
                next = GREEN;
            }
            break;
        case GREEN:
            show(0, 0, 1);
            if (in_state >= 30) {
                next = YELLOW;
            }
            break;
        case YELLOW:
            show(0, 1, 0);
            if (in_state >= 10) {
                next = RED;
            }
            break;
        default:
            next = RED;                 /* must not happen */
            break;
        }
        if (next != state) {
            state = next;
            entered = now;
            continue;                   /* show the new state at once */
        }
        board_sleep();
        now++;
    }
}
```

Приёмы, которые видны в этом коде:

- состояния названы в `enum`;
- переход — через переменную `next`: видно, что состояние меняется в одном месте;
- время в состоянии отсчитывается от момента входа;
- `default` возвращает автомат в безопасное состояние.

## Дребезг — тоже автомат

Кнопка «отпущена», «нажата» и между ними — «проверяем». Новое состояние принимается, только если вход не менялся 5 мс:

```c stdin="10 pin 0 1\n11 pin 0 0\n12 pin 0 1\n13 pin 0 0\n14 pin 0 1\n40 pin 0 0\n41 pin 0 1\n42 pin 0 0\n70 end\n"
#include "board.h"

#define STABLE_MS 5u

typedef struct {
    bool stable;                /* the accepted level */
    bool last;                  /* the last level seen */
    uint32_t since;             /* when it was seen first */
} debounce_t;

/* Returns true when the accepted level has just changed. */
static bool debounce_update(debounce_t *d, bool level, uint32_t now)
{
    if (level != d->last) {
        d->last = level;
        d->since = now;         /* it moves: start again */
        return false;
    }
    if (level != d->stable && now - d->since >= STABLE_MS) {
        d->stable = level;
        return true;
    }
    return false;
}

int main(void)
{
    debounce_t key = { 0 };
    uint32_t now = 0;

    board_init();
    GPIO->DIR = 1u << 4;
    for (;;) {
        if (debounce_update(&key, (GPIO->IN & 1u) != 0, now) && key.stable) {
            GPIO->OUT ^= 1u << 4;           /* one press - one change */
        }
        board_sleep();
        now++;
    }
}
```

На диаграмме вход прыгает, а выход меняется один раз. Функция не обращается к регистрам, поэтому годится для любого числа кнопок и легко проверяется.

## Таблица переходов

Если событий и состояний много, вместо `switch` пишут **таблицу**: «в состоянии S по событию E перейти в N и выполнить A».

```c
#include <stdio.h>

typedef enum { LOCKED, UNLOCKED, STATE_COUNT } state_t;
typedef enum { COIN, PUSH, EVENT_COUNT } event_t;

typedef struct {
    state_t next;
    const char *action;
} transition_t;

/* A turnstile: pay, then pass. */
static const transition_t table[STATE_COUNT][EVENT_COUNT] = {
    [LOCKED]   = { [COIN] = { UNLOCKED, "unlock" },    [PUSH] = { LOCKED, "alarm" } },
    [UNLOCKED] = { [COIN] = { UNLOCKED, "thank you" }, [PUSH] = { LOCKED, "lock" } }
};

int main(void)
{
    static const event_t events[] = { PUSH, COIN, COIN, PUSH, PUSH };
    state_t state = LOCKED;

    for (size_t i = 0; i < sizeof events / sizeof events[0]; i++) {
        const transition_t *t = &table[state][events[i]];

        printf("%s\n", t->action);
        state = t->next;
    }
    return 0;
}
```

Таблицу удобно сверять с описанием прибора: каждая клетка — одно решение, и пропущенных не бывает. Действие обычно задают указателем на функцию.

## Что проверить

- У каждого состояния есть выход?
- Что будет при событии, которого «не может быть»?
- Есть ли предел времени у состояний, где ждут ответа?
- Куда автомат попадёт после перезапуска?

> [!EMBEDDED]
> Переход в безопасное состояние в `default` — не формальность: переменную в ОЗУ может испортить помеха или ошибка в другом месте. MISRA C:2012 (16.4) требует `default` в каждом `switch`. Пример автомата по этим правилам — задача [E1-6](#/l/emb-1-3).

```quiz
? Сколько состояний у автомата в один момент?
= 1

? Зачем переменная `next`?
+ состояние меняется в одном месте, после `switch`
- чтобы автомат работал быстрее
- для отладчика

? Что делать в `default`?
+ перейти в безопасное состояние
- ничего
- завершить `main`

? Когда принимается новое состояние кнопки в подавлении дребезга?
+ если уровень не менялся заданное время
- сразу
- после второго нажатия

? Чем удобна таблица переходов?
+ видно все сочетания состояний и событий
- она занимает меньше ОЗУ, чем `switch`
- в ней не нужны имена
```

## Практика

````task
id: code-lock
title: Кодовый замок
---
Две кнопки: вход 0 — цифра 0, вход 1 — цифра 1 (событие — нажатие, дребезга нет). Код: `1 0 0 1`. После верной последовательности вывод 8 (замок) включается на 30 мс. Неверная цифра сбрасывает набор, причём если эта цифра `1`, она считается началом нового набора. Во время открытого замка нажатия не учитываются. Если между цифрами прошло больше 40 мс, набор сбрасывается (следующая цифра — начало нового).

Сделайте автомат: состояния — сколько цифр набрано и «открыто».
---starter
#include "board.h"

int main(void)
{
    board_init();
    GPIO->DIR |= 1u << 8;
    for (;;) {
        board_sleep();
    }
}
---solution
#include "board.h"

#define LOCK     (1u << 8)
#define OPEN_MS  30u
#define PAUSE_MS 40u
#define LENGTH   4u

typedef enum { ENTERING, OPEN } state_t;

static const unsigned code[LENGTH] = { 1, 0, 0, 1 };

/* How many digits are entered after one more digit. */
static unsigned next_count(unsigned count, unsigned digit)
{
    if (digit == code[count]) {
        return count + 1;
    }
    return (digit == code[0]) ? 1 : 0;
}

int main(void)
{
    state_t state = ENTERING;
    unsigned count = 0;
    uint32_t now = 0, since = 0, previous = 0;

    board_init();
    GPIO->DIR |= LOCK;
    for (;;) {
        uint32_t in = GPIO->IN & 3u;
        uint32_t pressed = in & ~previous;

        switch (state) {
        case ENTERING:
            if (pressed != 0) {
                if (now - since > PAUSE_MS) {
                    count = 0;
                }
                since = now;
                count = next_count(count, (pressed & 2u) ? 1 : 0);
                if (count == LENGTH) {
                    state = OPEN;
                    GPIO->OUT |= LOCK;
                }
            }
            break;
        case OPEN:
        default:
            if (now - since >= OPEN_MS) {
                state = ENTERING;
                count = 0;
                GPIO->OUT &= ~LOCK;
            }
            break;
        }
        previous = in;
        board_sleep();
        now++;
    }
}
---rules
require /\benum\b/ Состояния названы в `enum`.
require /\bswitch\s*\(/ Автомат построен на `switch`.
---tests
stdin: 5 pin 1 1\n6 pin 1 0\n10 pin 0 1\n11 pin 0 0\n15 pin 0 1\n16 pin 0 0\n20 pin 1 1\n21 pin 1 0\n80 end
stdout:
    0 ms  P8 = 0
   20 ms  P8 = 1
   50 ms  P8 = 0
   80 ms  end
===
stdin: 5 pin 1 1\n6 pin 1 0\n10 pin 1 1\n11 pin 1 0\n15 pin 0 1\n16 pin 0 0\n20 pin 0 1\n21 pin 0 0\n25 pin 1 1\n26 pin 1 0\n100 end
stdout:
    0 ms  P8 = 0
   25 ms  P8 = 1
   55 ms  P8 = 0
  100 ms  end
===
stdin: 5 pin 1 1\n6 pin 1 0\n10 pin 0 1\n11 pin 0 0\n60 pin 0 1\n61 pin 0 0\n65 pin 1 1\n66 pin 1 0\n90 end
stdout:
    0 ms  P8 = 0
   90 ms  end
---hint
Функция «сколько набрано после ещё одной цифры» отделяет правила кода от времени. Паузу проверяйте в момент нажатия.
````

````task
id: pedestrian-light
title: Переход по кнопке
---
Светофор для машин: зелёный — вывод 0, жёлтый — 1, красный — 2; для пешеходов: красный — 3, зелёный — 4. Обычно машинам зелёный, пешеходам красный. После нажатия кнопки (вход 8):

1. зелёный машинам горит, пока с его начала не пройдёт 20 мс (если уже прошло — сразу дальше);
2. машинам жёлтый 10 мс (пешеходам красный);
3. машинам красный, пешеходам зелёный 30 мс;
4. машинам жёлтый, пешеходам красный 5 мс, затем снова зелёный машинам.

Нажатия во время пунктов 2–4 не запоминаются. Каждому состоянию соответствует маска выводов — храните их в таблице.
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

#define CAR_GREEN  (1u << 0)
#define CAR_YELLOW (1u << 1)
#define CAR_RED    (1u << 2)
#define MAN_RED    (1u << 3)
#define MAN_GREEN  (1u << 4)
#define BUTTON     (1u << 8)

typedef enum { CARS, STOPPING, WALK, STARTING, STATE_COUNT } state_t;

typedef struct {
    uint32_t lights;
    uint32_t min_ms;
    state_t next;
} state_info_t;

static const state_info_t info[STATE_COUNT] = {
    [CARS]     = { CAR_GREEN | MAN_RED,  20, STOPPING },
    [STOPPING] = { CAR_YELLOW | MAN_RED, 10, WALK },
    [WALK]     = { CAR_RED | MAN_GREEN,  30, STARTING },
    [STARTING] = { CAR_YELLOW | MAN_RED, 5,  CARS }
};

int main(void)
{
    state_t state = CARS;
    bool request = false;
    uint32_t now = 0, entered = 0, previous = 0;

    board_init();
    GPIO->DIR = CAR_GREEN | CAR_YELLOW | CAR_RED | MAN_RED | MAN_GREEN;
    GPIO->OUT = info[state].lights;
    for (;;) {
        uint32_t in = GPIO->IN & BUTTON;

        if (state == CARS && (in & ~previous) != 0) {
            request = true;
        }
        if (now - entered >= info[state].min_ms && (state != CARS || request)) {
            state = info[state].next;
            entered = now;
            request = false;
            GPIO->OUT = info[state].lights;
        }
        previous = in;
        board_sleep();
        now++;
    }
}
---rules
require /\w+\s*\[\s*STATE_COUNT\s*\]|\[\s*\w+\s*\]\s*=\s*\{/ Состояния описаны таблицей.
---tests
stdin: 5 pin 8 1\n7 pin 8 0\n40 pin 8 1\n42 pin 8 0\n100 end
stdout:
    0 ms  P0 = 1
    0 ms  P1 = 0
    0 ms  P2 = 0
    0 ms  P3 = 1
    0 ms  P4 = 0
   20 ms  P0 = 0
   20 ms  P1 = 1
   30 ms  P1 = 0
   30 ms  P2 = 1
   30 ms  P3 = 0
   30 ms  P4 = 1
   60 ms  P1 = 1
   60 ms  P2 = 0
   60 ms  P3 = 1
   60 ms  P4 = 0
   65 ms  P0 = 1
   65 ms  P1 = 0
  100 ms  end
===
stdin: 33 pin 8 1\n34 pin 8 0\n70 end
stdout:
    0 ms  P0 = 1
    0 ms  P1 = 0
    0 ms  P2 = 0
    0 ms  P3 = 1
    0 ms  P4 = 0
   33 ms  P0 = 0
   33 ms  P1 = 1
   43 ms  P1 = 0
   43 ms  P2 = 1
   43 ms  P3 = 0
   43 ms  P4 = 1
   70 ms  end
---hint
У всех состояний есть маска, наименьшее время и следующее состояние. Отличие одно: из зелёного выходят только по запросу.
````
