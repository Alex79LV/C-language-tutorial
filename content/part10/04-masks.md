---
id: bit-masks
title: Маски и флаги
summary: Установить, сбросить, переключить и проверить бит, маска из нескольких битов, все или хотя бы один, набор флагов в enum, флаги как параметр функции, множество чисел в одном слове, макросы для битов.
sources: Прата, гл. 15 («Usage: Masks», «Turning Bits On», «Turning Bits Off», «Toggling Bits», «Checking the Value of a Bit»); King, гл. 20.1 («Using the Bitwise Operators to Access Bits»); K&R, разд. 6.9; Barr Group, правила 5.3 и 6.3
---

## Четыре действия

Маска для бита `n` — `1u << n`. С ней можно сделать четыре вещи:

| Действие | Запись | Почему |
|---|---|---|
| установить | `x \|= 1u << n` | ИЛИ с единицей даёт 1 |
| сбросить | `x &= ~(1u << n)` | И с нулём даёт 0 |
| переключить | `x ^= 1u << n` | XOR с единицей меняет бит |
| проверить | `(x >> n) & 1u` или `(x & (1u << n)) != 0` | остаётся только нужный бит |

Остальные биты не меняются — для этого маска и нужна.

```c debug
#include <stdio.h>

static void show(const char *what, unsigned x)
{
    printf("%-8s", what);
    for (int n = 7; n >= 0; n--) {
        putchar(((x >> n) & 1u) ? '1' : '0');
    }
    putchar('\n');
}

int main(void)
{
    unsigned x = 0;

    x |= 1u << 2;
    show("set 2", x);
    x |= 1u << 5;
    show("set 5", x);
    x ^= 1u << 0;
    show("flip 0", x);
    x &= ~(1u << 2);
    show("clear 2", x);
    printf("bit 5: %u, bit 2: %u\n", (x >> 5) & 1u, (x >> 2) & 1u);
    return 0;
}
```

Попробуйте сами: `a` — значение, `b` — маска. `&` с маской из нулей и единиц гасит, `|` зажигает, `^` переключает.

```bits width="8" a="0x36" b="0x0F" op="& | ^"
```

## Маска из нескольких битов

Маски объединяют через `|`:

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 0x5A;
    unsigned mask = (1u << 1) | (1u << 3) | (1u << 6);

    printf("%02X\n", mask);
    printf("any: %d\n", (x & mask) != 0);
    printf("all: %d\n", (x & mask) == mask);
    printf("cleared: %02X\n", x & ~mask);
    return 0;
}
```

«Хотя бы один» — `(x & mask) != 0`, «все» — `(x & mask) == mask`. Их часто путают.

## Флаги

Несколько признаков «да/нет» удобно держать в одном числе. Имена масок дают в `enum`:

```c
#include <stdio.h>

enum {
    FILE_READ   = 1u << 0,
    FILE_WRITE  = 1u << 1,
    FILE_HIDDEN = 1u << 2,
    FILE_LOCKED = 1u << 3
};

static void describe(unsigned flags)
{
    printf("%c%c%c%c\n",
           (flags & FILE_READ)   ? 'r' : '-',
           (flags & FILE_WRITE)  ? 'w' : '-',
           (flags & FILE_HIDDEN) ? 'h' : '-',
           (flags & FILE_LOCKED) ? 'l' : '-');
}

int main(void)
{
    unsigned flags = FILE_READ | FILE_WRITE;

    describe(flags);
    flags |= FILE_LOCKED;
    flags &= ~(unsigned)FILE_WRITE;
    describe(flags);
    if ((flags & (FILE_WRITE | FILE_LOCKED)) == FILE_LOCKED) {
        printf("locked and read-only\n");
    }
    return 0;
}
```

Функция с таким параметром получает сразу все настройки, и порядок не важен: `describe(FILE_WRITE | FILE_READ)`. Вы видели это в библиотеках: `open(name, O_RDWR | O_CREAT)`.

Значения флагов — степени двойки. Обычные 1, 2, **3** здесь были бы ошибкой: 3 — это первый и второй флаги вместе.

## Множество в одном числе

32 бита — это множество чисел от 0 до 31. Бит `n` установлен — число `n` в множестве есть.

| Множества | Биты |
|---|---|
| добавить `n` | `s \|= 1u << n` |
| убрать `n` | `s &= ~(1u << n)` |
| есть ли `n` | `(s >> n) & 1u` |
| объединение | `a \| b` |
| пересечение | `a & b` |
| разность | `a & ~b` |
| пусто? | `s == 0` |

```c
#include <stdio.h>

static unsigned letters(const char *s)
{
    unsigned set = 0;

    for (; *s != '\0'; s++) {
        if (*s >= 'a' && *s <= 'z') {
            set |= 1u << (*s - 'a');
        }
    }
    return set;
}

static void print_set(unsigned set)
{
    for (int n = 0; n < 26; n++) {
        if ((set >> n) & 1u) {
            putchar('a' + n);
        }
    }
    putchar('\n');
}

int main(void)
{
    unsigned a = letters("banana"), b = letters("bread");

    print_set(a | b);
    print_set(a & b);
    print_set(a & ~b);
    return 0;
}
```

Ни массивов, ни вложенных циклов: пересечение — **одна** операция процессора.

## Макросы

```c
#include <stdio.h>

#define BIT(n)            (1u << (n))
#define SET_BIT(x, n)     ((x) |= BIT(n))
#define CLEAR_BIT(x, n)   ((x) &= ~BIT(n))
#define TEST_BIT(x, n)    (((x) & BIT(n)) != 0)

int main(void)
{
    unsigned x = 0;

    SET_BIT(x, 3);
    SET_BIT(x, 4);
    CLEAR_BIT(x, 3);
    printf("%X %d %d\n", x, TEST_BIT(x, 4), TEST_BIT(x, 3));
    return 0;
}
```

Все правила скобок из урока [Макросы с параметрами](#/l/function-macros) здесь особенно важны.

> [!EMBEDDED]
> В заголовках микроконтроллеров маски уже готовы: `TIM_CR1_CEN`, `PORTB5`. Действия `REG |= MASK` и `REG &= ~MASK` — чтение, изменение и запись; если между ними сработает прерывание, которое меняет тот же регистр, его изменение потеряется. Подробнее — [Маски](#/l/bits-1-3), [Флаги и множества](#/l/bits-2-2), [Регистры](#/l/bits-3-1).

```quiz
? Как сбросить бит `n`?
+ `x &= ~(1u << n)`
- `x |= ~(1u << n)`
- `x ^= 1u << n`
- `x &= 1u << n`

? Чему равна маска для битов 0 и 3?
= 9

? Как проверить, что установлены **все** биты маски `m`?
+ `(x & m) == m`
- `(x & m) != 0`
- `x == m`

? Какое значение выбрать для четвёртого флага, если первые три — 1, 2, 4?
= 8

? Как найти элементы, которые есть в `a`, но не в `b`?
+ `a & ~b`
- `a ^ b`
- `a - b`
```

## Практика

````task
id: lamp-panel
title: Панель ламп
---
На панели 16 ламп, номера 0–15, сначала все выключены. Команды: `on n`, `off n`, `flip n`, `all` (включить все), `none`, `invert`, `show`. `show` печатает 16 символов от лампы 15 к лампе 0 (`*` и `.`) и через пробел число включённых. Номер вне диапазона — `bad number`. Состояние — одно беззнаковое число, массивов нет.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char cmd[10];

    while (scanf("%9s", cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define LAMPS 16
#define ALL ((1u << LAMPS) - 1u)

static void show(unsigned lamps)
{
    int count = 0;

    for (int n = LAMPS - 1; n >= 0; n--) {
        int on = (lamps >> n) & 1u;

        putchar(on ? '*' : '.');
        count += on;
    }
    printf(" %d\n", count);
}

int main(void)
{
    unsigned lamps = 0;
    char cmd[10];

    while (scanf("%9s", cmd) == 1) {
        int n;

        if (strcmp(cmd, "all") == 0) {
            lamps = ALL;
        } else if (strcmp(cmd, "none") == 0) {
            lamps = 0;
        } else if (strcmp(cmd, "invert") == 0) {
            lamps ^= ALL;
        } else if (strcmp(cmd, "show") == 0) {
            show(lamps);
        } else if (scanf("%d", &n) == 1) {
            if (n < 0 || n >= LAMPS) {
                printf("bad number\n");
            } else if (strcmp(cmd, "on") == 0) {
                lamps |= 1u << n;
            } else if (strcmp(cmd, "off") == 0) {
                lamps &= ~(1u << n);
            } else if (strcmp(cmd, "flip") == 0) {
                lamps ^= 1u << n;
            }
        }
    }
    return 0;
}
---rules
require /<</ Используются сдвиги.
forbid /\bint\s+\w+\s*\[|\bunsigned\s+\w+\s*\[/ Массива ламп нет.
---tests
stdin: on 0 on 15 flip 3 show flip 3 off 0 show
stdout:
*...........*..* 3
*............... 1
===
stdin: all off 8 show invert show none show on 16 on -1
stdout:
*******.******** 15
.......*........ 1
................ 0
bad number
bad number
---hint
Инвертировать нужно только 16 младших битов: `lamps ^= 0xFFFF`.
````

````task
id: common-days
title: Общие свободные дни
---
Каждая строка — имя и свободные дни через пробел: `Anna Mon Wed Fri`. Дни — `Mon Tue Wed Thu Fri Sat Sun`, неизвестные слова пропускаются. Напечатайте дни, когда свободны **все**, дни, когда свободен **хотя бы один**, и дни, когда не свободен никто, в порядке недели: `all: …`, `any: …`, `nobody: …`. Пустой список печатается как `-`. Строки короче 100 символов; хотя бы одна строка есть.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define DAYS 7
#define WEEK ((1u << DAYS) - 1u)

static const char *const names[DAYS] = { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" };

static unsigned parse_days(char *line)
{
    unsigned days = 0;

    strtok(line, " \n");                            /* the name */
    for (char *w = strtok(NULL, " \n"); w != NULL; w = strtok(NULL, " \n")) {
        for (int n = 0; n < DAYS; n++) {
            if (strcmp(w, names[n]) == 0) {
                days |= 1u << n;
            }
        }
    }
    return days;
}

static void print_days(const char *title, unsigned days)
{
    printf("%s:", title);
    if (days == 0) {
        printf(" -");
    }
    for (int n = 0; n < DAYS; n++) {
        if ((days >> n) & 1u) {
            printf(" %s", names[n]);
        }
    }
    printf("\n");
}

int main(void)
{
    unsigned all = WEEK, any = 0;
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        unsigned days = parse_days(line);

        all &= days;
        any |= days;
    }
    print_days("all", all);
    print_days("any", any);
    print_days("nobody", WEEK & ~any);
    return 0;
}
---rules
require /&=/ Пересечение считается операцией `&=`.
require /\|=/ Объединение считается операцией `|=`.
---tests
stdin: Anna Mon Wed Fri\nBoris Wed Fri Sat\nClara Fri Wed
stdout:
all: Wed Fri
any: Mon Wed Fri Sat
nobody: Tue Thu Sun
===
stdin: Anna Mon\nBoris Tue Someday
stdout:
all: -
any: Mon Tue
nobody: Wed Thu Fri Sat Sun
===
stdin: Zed Sun Sat Fri Thu Wed Tue Mon
stdout:
all: Mon Tue Wed Thu Fri Sat Sun
any: Mon Tue Wed Thu Fri Sat Sun
nobody: -
---hint
Множество «все» начинается с полной недели и уменьшается через `&=`, множество «хотя бы один» — с нуля и растёт через `|=`.
````
