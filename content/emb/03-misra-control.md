---
id: emb-1-3
title: MISRA. Выражения и управление
summary: Порядок вычисления и побочные эффекты, присваивание в условии, условия, которые всегда истинны, правильный for, скобки и последний else, switch без проваливания, goto, break, continue и один выход из функции. Сравнение Barr Group, MISRA C:2004 и MISRA C:2012.
sources: IAR «C-STAT Static Analysis Guide» — MISRA C:2012 Rules 12.1, 12.3, 13.2–13.5, 14.2–14.4, 15.1–15.7, 16.1–16.6; IAR «MISRA C:2004 Reference Guide» — Rules 12.2, 13.1, 14.4–14.10, 15.1–15.5; Barr Group, правила 1.3, 1.4, 1.7, 6.2, 8.2–8.6
---

## Один эффект на выражение

Правило 13.2: значение выражения не должно зависеть от порядка вычисления. Компилятор вправе вычислять операнды в любом порядке, поэтому такие строки запрещены:

```c norun
a[i] = i++;                     /* undefined behavior */
x = read_adc() + read_adc();    /* which reading comes first? */
send(next_id(), next_id());     /* order of arguments is not specified */
```

Решение всегда одно: разнести по строкам.

```c norun
first = read_adc();
second = read_adc();
x = first + second;
```

Родственные правила:

- **13.3** (рекомендация): в выражении с `++` или `--` нет других побочных эффектов. `i++;` отдельной строкой — можно, `buf[head++] = c;` — лучше разделить.
- **13.4** (рекомендация): результат присваивания не используется. Нельзя `if (x = f())` и `a = b = 0`.
- **13.5**: справа от `&&` и `||` нет побочных эффектов, потому что правая часть может не вычислиться.
- **12.3** (рекомендация): операция «запятая» не используется.

Последствия 13.5 легко не заметить:

```c
#include <stdio.h>
#include <stdbool.h>

static int calls = 0;

static bool self_test(void)
{
    calls++;
    return true;
}

int main(void)
{
    bool cold_start = false;

    if (cold_start && self_test()) {        /* the test is silently skipped */
        printf("cold start\n");
    }
    printf("tests run: %d\n", calls);

    bool passed = self_test();              /* always runs */
    if (cold_start && passed) {
        printf("cold start\n");
    }
    printf("tests run: %d\n", calls);
    return 0;
}
```

Нарушает ли первая запись замысел автора — по коду не понять. Вторая однозначна.

## Условие, которое всегда истинно

Правило 14.3: управляющее выражение не должно быть постоянным. Исключение — намеренно бесконечный цикл. Классический случай — обратный счёт беззнаковым:

```c debug
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    int shown = 0;

    for (uint8_t i = 3u; i >= 0u; i--) {    /* always true */
        printf("%u ", (unsigned)i);
        shown++;
        if (shown == 6) {
            break;                          /* emergency exit */
        }
    }
    printf("...\n");

    for (uint8_t n = 4u; n > 0u; n--) {     /* correct countdown: 3, 2, 1, 0 */
        uint8_t i = (uint8_t)(n - 1u);
        printf("%u ", (unsigned)i);
    }
    printf("\n");
    return 0;
}
```

После 0 беззнаковое число становится 255, и цикл не кончается.

**14.2** требует «правильного» `for`: первая часть задаёт счётчик, вторая сравнивает, третья меняет его. В теле счётчик не меняют.

## Скобки и последний else

**15.6**: тело `if`, `else`, `for`, `while` и `do` всегда в фигурных скобках. Barr Group (1.3) требует того же. Без скобок легко дописать вторую строку «внутрь» условия, которая на самом деле снаружи:

```c
#include <stdio.h>

int main(void)
{
    int pressure = 50;

    if (pressure > 100)
        printf("opening the valve\n");
        printf("alarm!\n");                 /* not inside the if */
    return 0;
}
```

**15.7**: цепочка `if … else if` заканчивается веткой `else`. Если делать в ней нечего, пишут комментарий. Это защита от случая, о котором не подумали, — как `default` в `switch`.

## switch

- **16.1, 16.2**: обычная форма, метки `case` не прячутся во вложенных блоках.
- **16.3**: каждая группа меток заканчивается `break`. Проваливаться нельзя. Несколько меток подряд (`case 1: case 2:`) — можно.
- **16.4, 16.5**: `default` есть всегда и стоит первым или последним.
- **16.6**: веток не меньше двух, иначе хватит `if`.

```c
#include <stdio.h>

typedef enum { CMD_STOP, CMD_LEFT, CMD_RIGHT } command_t;

static int speed_for(command_t cmd)
{
    int speed;

    switch (cmd) {
    case CMD_LEFT:
        speed = -50;
        break;
    case CMD_RIGHT:
        speed = 50;
        break;
    case CMD_STOP:
        speed = 0;
        break;
    default:                    /* corrupted value: the safe choice */
        speed = 0;
        break;
    }
    return speed;
}

int main(void)
{
    printf("%d %d %d\n", speed_for(CMD_LEFT), speed_for(CMD_RIGHT), speed_for((command_t)77));
    return 0;
}
```

`default` нужен, даже если перечислены все значения `enum`. Переменная может оказаться испорченной: помехой, ошибкой указателя, неверными данными из линии связи.

## Выходы: return, break, goto, continue

Здесь стандарты расходятся, и это хороший повод не считать ни один из них истиной в последней инстанции:

| Что | Barr Group | MISRA C:2004 | MISRA C:2012 |
|---|---|---|---|
| `goto` | лучше избегать, только вперёд (1.7) | запрещён (14.4) | не советуется (15.1); если есть — только вперёд и наружу (15.2, 15.3) |
| `continue` | лучше избегать (1.7) | запрещён (14.5) | такого правила нет |
| второй `break` в цикле | — | запрещён (14.6) | не советуется (15.4) |
| один `return`, в конце | предпочтительно (6.2) | обязательно (14.7) | рекомендация (15.5) |
| скобки у тел | обязательно (1.3) | обязательно (14.8, 14.9) | обязательно (15.6) |
| `else` в конце цепочки | обязательно (8.2) | обязательно (14.10) | обязательно (15.7) |
| `default` в `switch` | обязательно (8.3) | обязательно, последним (15.3) | обязательно, первым или последним (16.4, 16.5) |
| проваливание `case` | с комментарием (8.3) | запрещено (15.2) | запрещено (16.3) |
| присваивание в условии | запрещено (8.2) | запрещено (13.1) | не советуется (13.4) |

Со временем MISRA смягчилась: `goto` и лишние `return` из запретов стали рекомендациями. Причина — практика: ранний выход при ошибке часто понятнее глубоко вложенных `if`.

Функция с одним выходом обычно строится вокруг переменной результата:

```c norun
static status_t sensor_read(uint16_t *out)
{
    status_t status = STATUS_OK;

    if (out == NULL) {
        status = STATUS_BAD_ARGUMENT;
    } else if (!sensor_ready()) {
        status = STATUS_NOT_READY;
    } else {
        *out = sensor_value();
    }
    return status;
}
```

> [!EMBEDDED]
> Один выход полезен, когда в конце нужно обязательно что-то вернуть на место: разрешить прерывания, отпустить шину, снять блокировку. С несколькими `return` об этом легко забыть в одной из веток.

```quiz
? Что не так с `while (n = next())`? Выберите правило.
+ 13.4: используется результат присваивания
- 15.6: нет скобок
- 16.4: нет `default`

? Сколько раз вызовется `g()`, если `f()` вернула 0?
| if (f() && g()) { ... }
= 0

? Почему `default` нужен, даже если перечислены все значения `enum`?
+ переменная может содержать значение, которого нет в `enum`
- без него программа не скомпилируется
- так быстрее

? Как MISRA C:2012 относится к `continue`?
+ отдельного запрета нет
- запрещает, как и 2004
- разрешает только в `for`

? Чем кончится цикл?
| for (uint8_t i = 5u; i >= 0u; i--) { }
+ ничем: он бесконечный
- выполнится 5 раз
- выполнится 6 раз
```

## Упражнения

````task
id: emb-ex-1-5
title: Упражнение E1-5. Один выход
---
Функция `zone` определяет режим по температуре. Перепишите её по правилам:

- один `return` в конце функции (15.5);
- у всех тел есть фигурные скобки (15.6);
- цепочка заканчивается веткой `else` (15.7).

Поведение не меняется. В программе остаётся два `return`: в `zone` и в `main`.
---starter
#include <stdio.h>

static const char *zone(int t)
{
    if (t < -40) return "sensor error";
    if (t < 0) return "heating";
    if (t <= 25) return "normal";
    if (t <= 60) return "cooling";
    return "shutdown";
}

int main(void)
{
    int t;

    while (scanf("%d", &t) == 1) {
        printf("%d: %s\n", t, zone(t));
    }
    return 0;
}
---solution
#include <stdio.h>

static const char *zone(int t)
{
    const char *name;

    if (t < -40) {
        name = "sensor error";
    } else if (t < 0) {
        name = "heating";
    } else if (t <= 25) {
        name = "normal";
    } else if (t <= 60) {
        name = "cooling";
    } else {
        name = "shutdown";
    }
    return name;
}

int main(void)
{
    int t;

    while (scanf("%d", &t) == 1) {
        printf("%d: %s\n", t, zone(t));
    }
    return 0;
}
---rules
forbid /\breturn\b[\s\S]*\breturn\b[\s\S]*\breturn\b/ В программе только два `return`: в конце `zone` и в конце `main` (правило 15.5).
require /\belse\s*\{/ Цепочка заканчивается веткой `else { … }` (правило 15.7).
forbid /\belse\s+(?!if\b)\w/ У каждой ветки `else` есть фигурные скобки (правило 15.6).
---tests
stdin: -50 -41 -40 -1 0
stdout:
-50: sensor error
-41: sensor error
-40: heating
-1: heating
0: normal
===
stdin: 25 26 60 61 1000
stdout:
25: normal
26: cooling
60: cooling
61: shutdown
1000: shutdown
---hint
Заведите переменную `const char *name`, присвойте ей значение в каждой ветке и верните её в конце.
````

````task
id: emb-ex-1-6
title: Упражнение E1-6. Автомат двери
---
Дверь лифта понимает команды: `o` — открыть, `c` — закрыть, `s` — стоп. Состояния: `closed`, `opening`, `open`, `closing`. Переходы:

| Состояние | `o` | `c` | `s` |
|---|---|---|---|
| closed | opening | — | — |
| opening | — | closing | open |
| open | — | closing | — |
| closing | opening | — | closed |

Прочерк — состояние не меняется. Любой другой символ, кроме пробелов и перевода строки, печатает `bad command` и ничего не меняет. После каждой верной команды печатается состояние. Начало — `closed`.

Напишите функцию `next_state`. Внутри — `switch` с `default`, без проваливания и без `goto`.
---starter
#include <stdio.h>

typedef enum { DOOR_CLOSED, DOOR_OPENING, DOOR_OPEN, DOOR_CLOSING } door_t;

static door_t next_state(door_t state, char cmd)
{
    door_t next = state;

    return next;
}

int main(void)
{
    static const char *const names[] = { "closed", "opening", "open", "closing" };
    door_t state = DOOR_CLOSED;
    int c;

    while ((c = getchar()) != EOF) {
        if (c == 'o' || c == 'c' || c == 's') {
            state = next_state(state, (char)c);
            printf("%s\n", names[state]);
        } else if (c != ' ' && c != '\n') {
            printf("bad command\n");
        } else {
            /* white space: nothing to do */
        }
    }
    return 0;
}
---solution
#include <stdio.h>

typedef enum { DOOR_CLOSED, DOOR_OPENING, DOOR_OPEN, DOOR_CLOSING } door_t;

static door_t next_state(door_t state, char cmd)
{
    door_t next = state;

    switch (state) {
    case DOOR_CLOSED:
        if (cmd == 'o') {
            next = DOOR_OPENING;
        }
        break;
    case DOOR_OPENING:
        if (cmd == 'c') {
            next = DOOR_CLOSING;
        } else if (cmd == 's') {
            next = DOOR_OPEN;
        } else {
            /* keep the state */
        }
        break;
    case DOOR_OPEN:
        if (cmd == 'c') {
            next = DOOR_CLOSING;
        }
        break;
    case DOOR_CLOSING:
        if (cmd == 'o') {
            next = DOOR_OPENING;
        } else if (cmd == 's') {
            next = DOOR_CLOSED;
        } else {
            /* keep the state */
        }
        break;
    default:
        next = DOOR_CLOSED;     /* corrupted state: the safe choice */
        break;
    }
    return next;
}

int main(void)
{
    static const char *const names[] = { "closed", "opening", "open", "closing" };
    door_t state = DOOR_CLOSED;
    int c;

    while ((c = getchar()) != EOF) {
        if (c == 'o' || c == 'c' || c == 's') {
            state = next_state(state, (char)c);
            printf("%s\n", names[state]);
        } else if (c != ' ' && c != '\n') {
            printf("bad command\n");
        } else {
            /* white space: nothing to do */
        }
    }
    return 0;
}
---rules
require /\bswitch\s*\(/ Переходы описаны через `switch`.
require /\bdefault\s*:/ В `switch` есть `default` (правило 16.4).
forbid /\bgoto\b/ `goto` не нужен (правило 15.1).
---tests
stdin: o s c s
stdout:
opening
open
closing
closed
===
stdin: c s o o x c o s o
stdout:
closed
closed
opening
opening
bad command
closing
opening
open
open
---hint
Начните с `next = state` и меняйте `next` только там, где в таблице стоит новое состояние. Внутри каждого `case` хватит одного-двух `if`.
````
