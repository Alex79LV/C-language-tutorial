---
id: modules-practice
title: Практикум: программа из модулей
summary: Как разбить программу на модули, разбор примера с тремя модулями, контрольный список. Четыре задачи — игральные кости, инвентарь, анализ строки и настройка сборки.
sources: Прата, гл. 12 и 16 (упражнения, примеры с несколькими файлами); Кочан, гл. 15; King, гл. 15 и 19
---

## Как делить

1. Выпишите, **что** программа делает: читает команды, хранит данные, считает, печатает.
2. Сгруппируйте то, что меняется вместе. Каждая группа — модуль.
3. Для каждого модуля напишите заголовок **до** реализации: какие функции нужны другим?
4. Проверьте стрелки «кто кого включает». Если два модуля включают друг друга, граница проведена неудачно.
5. `main.c` оставьте коротким: он связывает модули.

## Разбор: учёт расходов

Три модуля: `money` (суммы в центах), `ledger` (записи), `main` (команды).

```
main.c ---> ledger.h ---> money.h
   \_____________________/
```

```c stdin="add food 12.50\nadd bus 2.00\nadd food 7.05\nadd tea abc\ntotal\ntotal food\n"
//// main.c
#include <stdio.h>
#include <string.h>
#include "ledger.h"

int main(void)
{
    ledger l = { 0 };
    char line[100], cmd[10], name[20], text[20];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int n = sscanf(line, "%9s %19s %19s", cmd, name, text);

        if (n == 3 && strcmp(cmd, "add") == 0) {
            money_t m;

            if (!money_parse(text, &m)) {
                printf("bad amount: %s\n", text);
            } else if (!ledger_add(&l, name, m)) {
                printf("the ledger is full\n");
            }
        } else if (n >= 1 && strcmp(cmd, "total") == 0) {
            money_print(ledger_total(&l, (n == 2) ? name : NULL));
        }
    }
    return 0;
}
//// money.h
#ifndef MONEY_H
#define MONEY_H

#include <stdbool.h>

typedef long money_t;                       /* cents */

bool money_parse(const char *text, money_t *out);   /* "12.50", "7" */
void money_print(money_t m);

#endif
//// money.c
#include "money.h"
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

bool money_parse(const char *text, money_t *out)
{
    char *end;
    long whole = strtol(text, &end, 10);
    long cents = 0;

    if (end == text || whole < 0) {
        return false;
    }
    if (*end == '.') {
        if (!isdigit((unsigned char)end[1]) || !isdigit((unsigned char)end[2])) {
            return false;
        }
        cents = (end[1] - '0') * 10 + (end[2] - '0');
        end += 3;
    }
    if (*end != '\0') {
        return false;
    }
    *out = whole * 100 + cents;
    return true;
}

void money_print(money_t m)
{
    printf("%ld.%02ld\n", m / 100, m % 100);
}
//// ledger.h
#ifndef LEDGER_H
#define LEDGER_H

#include <stdbool.h>
#include <stddef.h>
#include "money.h"

#define LEDGER_SIZE 50

typedef struct {
    struct {
        char name[20];
        money_t amount;
    } items[LEDGER_SIZE];
    int count;
} ledger;

bool ledger_add(ledger *l, const char *name, money_t amount);   /* false: full */
money_t ledger_total(const ledger *l, const char *name);        /* NULL: everything */

#endif
//// ledger.c
#include "ledger.h"
#include <string.h>

bool ledger_add(ledger *l, const char *name, money_t amount)
{
    if (l->count == LEDGER_SIZE) {
        return false;
    }
    l->items[l->count].name[0] = '\0';
    strncat(l->items[l->count].name, name, sizeof l->items[0].name - 1);
    l->items[l->count].amount = amount;
    l->count++;
    return true;
}

money_t ledger_total(const ledger *l, const char *name)
{
    money_t sum = 0;

    for (int i = 0; i < l->count; i++) {
        if (name == NULL || strcmp(l->items[i].name, name) == 0) {
            sum += l->items[i].amount;
        }
    }
    return sum;
}
```

Что здесь хорошо: `money` ничего не знает о записях, `ledger` ничего не знает о командах и вводе. Любой модуль можно проверить отдельной маленькой программой.

## Контрольный список

- У каждого `.c` (кроме `main.c`) есть заголовок с защитой?
- `.c` включает свой заголовок **первым**?
- Всё, чего нет в заголовке, — `static`?
- В заголовках нет определений переменных и обычных функций?
- У имён есть приставка модуля?
- Нет кругов в `#include`?
- В заголовке написано, кто освобождает память?

```quiz
? Что такое «круг» в `#include`?
+ два заголовка включают друг друга
- файл включён дважды
- файл включает `stdio.h`

? Почему `.c` включает свой заголовок первым?
+ так проверяется, что заголовок самодостаточен
- иначе он не подключится
- так быстрее

? Что должно остаться в `main.c`?
+ короткий код, который связывает модули
- все структуры
- все функции печати

? Модуль `money` включает `ledger.h`, а `ledger.h` включает `money.h`. Это хорошо?
+ нет: модули зависят друг от друга
- да
```

## Задачи

````task
id: dice-module
title: Игральные кости
---
Есть `main.c` и `dice.h`. Напишите `dice.c`: генератор случайных чисел `state = (state * 1103 + 12345) % 65536` (состояние скрыто, начальное значение 1), бросок — `state / 8 % sides + 1` после обновления состояния.

- `void dice_seed(unsigned seed)` — задать состояние;
- `int dice_roll(int sides)` — бросок; если граней меньше 2, возвращает 0 и состояние не меняет;
- `int dice_sum(int count, int sides)` — сумма нескольких бросков.
---starter
//// main.c
#include <stdio.h>
#include "dice.h"

int main(void)
{
    unsigned seed;
    int count, sides;

    while (scanf("%u %d %d", &seed, &count, &sides) == 3) {
        dice_seed(seed);
        for (int i = 0; i < 5; i++) {
            printf("%d ", dice_roll(sides));
        }
        printf("sum %d\n", dice_sum(count, sides));
    }
    return 0;
}
//// dice.h
#ifndef DICE_H
#define DICE_H

void dice_seed(unsigned seed);
int dice_roll(int sides);
int dice_sum(int count, int sides);

#endif
//// dice.c
#include "dice.h"

---solution
//// main.c
#include <stdio.h>
#include "dice.h"

int main(void)
{
    unsigned seed;
    int count, sides;

    while (scanf("%u %d %d", &seed, &count, &sides) == 3) {
        dice_seed(seed);
        for (int i = 0; i < 5; i++) {
            printf("%d ", dice_roll(sides));
        }
        printf("sum %d\n", dice_sum(count, sides));
    }
    return 0;
}
//// dice.h
#ifndef DICE_H
#define DICE_H

void dice_seed(unsigned seed);
int dice_roll(int sides);
int dice_sum(int count, int sides);

#endif
//// dice.c
#include "dice.h"

static unsigned state = 1;

void dice_seed(unsigned seed)
{
    state = seed;
}

int dice_roll(int sides)
{
    if (sides < 2) {
        return 0;
    }
    state = (state * 1103u + 12345u) % 65536u;
    return (int)(state / 8u % (unsigned)sides) + 1;
}

int dice_sum(int count, int sides)
{
    int sum = 0;

    for (int i = 0; i < count; i++) {
        sum += dice_roll(sides);
    }
    return sum;
}
---rules
require /\bstatic\s+unsigned\b/ Состояние генератора скрыто (`static`).
---tests
stdin: 1 3 6\n42 2 20
stdout:
2 5 6 3 4 sum 6
14 4 20 14 10 sum 20
===
stdin: 7 5 1\n1 0 6
stdout:
0 0 0 0 0 sum 0
2 5 6 3 4 sum 0
---hint
`dice_sum` пользуется `dice_roll`. Состояние — одна `static`-переменная файла.
````

````task
id: inventory-modules
title: Инвентарь
---
Напишите модуль `inventory` с непрозрачным типом (заголовок и реализацию):

- `inventory *inventory_create(void);`
- `void inventory_destroy(inventory *inv);`
- `void inventory_change(inventory *inv, const char *name, int delta);` — добавить или убрать; количество не опускается ниже нуля, предмет с нулём исчезает;
- `int inventory_count(const inventory *inv, const char *name);`
- `void inventory_print(const inventory *inv);` — по алфавиту `имя количество`, или `nothing`.

Имена до 19 символов, предметов сколько угодно. `main.c` не меняйте.
---starter
//// main.c
#include <stdio.h>
#include <string.h>
#include "inventory.h"

int main(void)
{
    inventory *inv = inventory_create();
    char cmd[10], name[20];
    int n;

    if (inv == NULL) {
        return 1;
    }
    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "print") == 0) {
            inventory_print(inv);
        } else if (strcmp(cmd, "count") == 0 && scanf("%19s", name) == 1) {
            printf("%s: %d\n", name, inventory_count(inv, name));
        } else if (strcmp(cmd, "change") == 0 && scanf("%19s %d", name, &n) == 2) {
            inventory_change(inv, name, n);
        }
    }
    inventory_destroy(inv);
    return 0;
}
//// inventory.h

//// inventory.c

---solution
//// main.c
#include <stdio.h>
#include <string.h>
#include "inventory.h"

int main(void)
{
    inventory *inv = inventory_create();
    char cmd[10], name[20];
    int n;

    if (inv == NULL) {
        return 1;
    }
    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "print") == 0) {
            inventory_print(inv);
        } else if (strcmp(cmd, "count") == 0 && scanf("%19s", name) == 1) {
            printf("%s: %d\n", name, inventory_count(inv, name));
        } else if (strcmp(cmd, "change") == 0 && scanf("%19s %d", name, &n) == 2) {
            inventory_change(inv, name, n);
        }
    }
    inventory_destroy(inv);
    return 0;
}
//// inventory.h
#ifndef INVENTORY_H
#define INVENTORY_H

typedef struct inventory inventory;

inventory *inventory_create(void);          /* free with inventory_destroy; NULL: no memory */
void inventory_destroy(inventory *inv);
void inventory_change(inventory *inv, const char *name, int delta);
int inventory_count(const inventory *inv, const char *name);
void inventory_print(const inventory *inv);

#endif
//// inventory.c
#include "inventory.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct item {
    char name[20];
    int count;
    struct item *next;
} item_t;

struct inventory {
    item_t *head;               /* sorted by name */
};

inventory *inventory_create(void)
{
    return calloc(1, sizeof(inventory));
}

void inventory_destroy(inventory *inv)
{
    while (inv->head != NULL) {
        item_t *next = inv->head->next;

        free(inv->head);
        inv->head = next;
    }
    free(inv);
}

void inventory_change(inventory *inv, const char *name, int delta)
{
    item_t *prev = NULL, *cur = inv->head;

    while (cur != NULL && strcmp(cur->name, name) < 0) {
        prev = cur;
        cur = cur->next;
    }
    if (cur == NULL || strcmp(cur->name, name) != 0) {
        item_t *n;

        if (delta <= 0) {
            return;
        }
        n = malloc(sizeof *n);
        if (n == NULL) {
            return;
        }
        n->name[0] = '\0';
        strncat(n->name, name, sizeof n->name - 1);
        n->count = delta;
        n->next = cur;
        if (prev == NULL) {
            inv->head = n;
        } else {
            prev->next = n;
        }
        return;
    }
    cur->count += delta;
    if (cur->count <= 0) {
        if (prev == NULL) {
            inv->head = cur->next;
        } else {
            prev->next = cur->next;
        }
        free(cur);
    }
}

int inventory_count(const inventory *inv, const char *name)
{
    for (const item_t *p = inv->head; p != NULL; p = p->next) {
        if (strcmp(p->name, name) == 0) {
            return p->count;
        }
    }
    return 0;
}

void inventory_print(const inventory *inv)
{
    if (inv->head == NULL) {
        printf("nothing\n");
    }
    for (const item_t *p = inv->head; p != NULL; p = p->next) {
        printf("%s %d\n", p->name, p->count);
    }
}
---rules
require /typedef\s+struct\s+inventory\s+inventory\s*;/ В заголовке непрозрачный тип `inventory`.
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У заголовка есть защита.
require /\bfree\s*\(/ Память освобождается.
---tests
stdin: change sword 1 change arrow 20 change arrow -5 print count arrow count shield
stdout:
arrow 15
sword 1
arrow: 15
shield: 0
===
stdin: print change a -3 change b 2 change b -5 print change c 1 change a 1 print
stdout:
nothing
nothing
a 1
c 1
---hint
Упорядоченный связный список из части 7 подходит целиком. В заголовке — только `typedef struct inventory inventory;` и прототипы.
````

````task
id: parser-modules
title: Лексер и калькулятор
---
Разделите работу: модуль `lexer` читает из строки элементы (`TOKEN_NUMBER`, `TOKEN_OP`, `TOKEN_END`, `TOKEN_BAD`), модуль `calc` считает выражение **слева направо без приоритетов**: `2 + 3 * 4` = 20. Числа неотрицательные, операции `+ - * /`, пробелы необязательны.

`main.c`, `lexer.h` и `calc.h` готовы. Напишите `lexer.c` и `calc.c`. `calc_eval` возвращает `false` при ошибке (непонятный символ, деление на ноль, пропущенное число или операция).
---starter
//// main.c
#include <stdio.h>
#include <string.h>
#include "calc.h"

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int result;

        line[strcspn(line, "\n")] = '\0';
        if (calc_eval(line, &result)) {
            printf("%d\n", result);
        } else {
            printf("error\n");
        }
    }
    return 0;
}
//// lexer.h
#ifndef LEXER_H
#define LEXER_H

typedef enum { TOKEN_NUMBER, TOKEN_OP, TOKEN_END, TOKEN_BAD } token_kind_t;

typedef struct {
    token_kind_t kind;
    int number;             /* TOKEN_NUMBER */
    char op;                /* TOKEN_OP */
} token_t;

/* Reads one token and moves *text past it. */
token_t lexer_next(const char **text);

#endif
//// lexer.c
#include "lexer.h"

//// calc.h
#ifndef CALC_H
#define CALC_H

#include <stdbool.h>

bool calc_eval(const char *text, int *result);

#endif
//// calc.c
#include "calc.h"
#include "lexer.h"

---solution
//// main.c
#include <stdio.h>
#include <string.h>
#include "calc.h"

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int result;

        line[strcspn(line, "\n")] = '\0';
        if (calc_eval(line, &result)) {
            printf("%d\n", result);
        } else {
            printf("error\n");
        }
    }
    return 0;
}
//// lexer.h
#ifndef LEXER_H
#define LEXER_H

typedef enum { TOKEN_NUMBER, TOKEN_OP, TOKEN_END, TOKEN_BAD } token_kind_t;

typedef struct {
    token_kind_t kind;
    int number;             /* TOKEN_NUMBER */
    char op;                /* TOKEN_OP */
} token_t;

/* Reads one token and moves *text past it. */
token_t lexer_next(const char **text);

#endif
//// lexer.c
#include "lexer.h"
#include <ctype.h>
#include <string.h>

token_t lexer_next(const char **text)
{
    token_t t = { TOKEN_BAD, 0, '\0' };
    const char *s = *text;

    while (isspace((unsigned char)*s)) {
        s++;
    }
    if (*s == '\0') {
        t.kind = TOKEN_END;
    } else if (isdigit((unsigned char)*s)) {
        t.kind = TOKEN_NUMBER;
        while (isdigit((unsigned char)*s)) {
            t.number = t.number * 10 + (*s - '0');
            s++;
        }
    } else if (strchr("+-*/", *s) != NULL) {
        t.kind = TOKEN_OP;
        t.op = *s;
        s++;
    } else {
        s++;
    }
    *text = s;
    return t;
}
//// calc.h
#ifndef CALC_H
#define CALC_H

#include <stdbool.h>

bool calc_eval(const char *text, int *result);

#endif
//// calc.c
#include "calc.h"
#include "lexer.h"

static bool apply(int *value, char op, int n)
{
    switch (op) {
    case '+':
        *value += n;
        return true;
    case '-':
        *value -= n;
        return true;
    case '*':
        *value *= n;
        return true;
    default:
        if (n == 0) {
            return false;
        }
        *value /= n;
        return true;
    }
}

bool calc_eval(const char *text, int *result)
{
    token_t t = lexer_next(&text);
    int value = t.number;

    if (t.kind != TOKEN_NUMBER) {
        return false;
    }
    for (;;) {
        token_t op = lexer_next(&text);

        if (op.kind == TOKEN_END) {
            break;
        }
        t = lexer_next(&text);
        if (op.kind != TOKEN_OP || t.kind != TOKEN_NUMBER || !apply(&value, op.op, t.number)) {
            return false;
        }
    }
    *result = value;
    return true;
}
---rules
require /token_t\s+lexer_next\s*\(\s*const\s+char\s*\*\*\s*\w+\s*\)\s*\{/ Функция `lexer_next` определена.
require /bool\s+calc_eval\s*\([^;{]*\)\s*\{/ Функция `calc_eval` определена.
---tests
stdin: 2 + 3 * 4\n100/7-4
stdout:
20
10
===
stdin: 5\n7 +\n* 3\n4 / 0\n2 2\n1 & 2\n12 - 20
stdout:
5
error
error
error
error
error
-8
---hint
`lexer_next` получает адрес указателя, чтобы передвинуть его: в конце `*text = s`. `calc_eval` читает число, потом пары «операция, число», пока не `TOKEN_END`.
````

````task
id: feature-config
title: Настройка сборки
---
Прибор собирается в двух вариантах. В `config.h` задано `BOARD` (1 или 2). Напишите `board.h`, который по нему выбирает: для 1 — `BOARD_NAME "mini"`, `LED_COUNT 2`, без экрана; для 2 — `BOARD_NAME "pro"`, `LED_COUNT 8` и макрос `HAS_DISPLAY`. Для другого значения — `#error`. Кроме того, если `LED_COUNT` больше 16, тоже `#error`.

Сейчас выбрана плата 2. `main.c` и `config.h` не меняйте; в `board.h` должны быть обе ветки.
---starter
//// main.c
#include <stdio.h>
#include "board.h"

int main(void)
{
    int n;

    printf("%s, %d leds\n", BOARD_NAME, LED_COUNT);
#ifdef HAS_DISPLAY
    printf("display: yes\n");
#else
    printf("display: no\n");
#endif
    while (scanf("%d", &n) == 1) {
        printf("%d: %s\n", n, (n >= 0 && n < LED_COUNT) ? "on" : "no such led");
    }
    return 0;
}
//// config.h
#ifndef CONFIG_H
#define CONFIG_H

#define BOARD 2

#endif
//// board.h

---solution
//// main.c
#include <stdio.h>
#include "board.h"

int main(void)
{
    int n;

    printf("%s, %d leds\n", BOARD_NAME, LED_COUNT);
#ifdef HAS_DISPLAY
    printf("display: yes\n");
#else
    printf("display: no\n");
#endif
    while (scanf("%d", &n) == 1) {
        printf("%d: %s\n", n, (n >= 0 && n < LED_COUNT) ? "on" : "no such led");
    }
    return 0;
}
//// config.h
#ifndef CONFIG_H
#define CONFIG_H

#define BOARD 2

#endif
//// board.h
#ifndef BOARD_H
#define BOARD_H

#include "config.h"

#if BOARD == 1
#define BOARD_NAME "mini"
#define LED_COUNT 2
#elif BOARD == 2
#define BOARD_NAME "pro"
#define LED_COUNT 8
#define HAS_DISPLAY
#else
#error unknown BOARD
#endif

#if LED_COUNT > 16
#error too many leds
#endif

#endif
---rules
require /#\s*if\s+BOARD\s*==\s*1/ Есть ветка для платы 1.
require /#\s*error[\s\S]*#\s*error/ Есть оба `#error`.
require /LED_COUNT\s+2\b/ Для платы 1 задано `LED_COUNT 2`.
require /#ifndef\s+\w+\s+#define\s+\w+[\s\S]*#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У `board.h` есть защита.
---tests
stdin: 0 7 8
stdout:
pro, 8 leds
display: yes
0: on
7: on
8: no such led
===
stdin: -1
stdout:
pro, 8 leds
display: yes
-1: no such led
---hint
`board.h` включает `config.h`, а дальше — `#if BOARD == 1 … #elif BOARD == 2 … #else #error … #endif`.
````
