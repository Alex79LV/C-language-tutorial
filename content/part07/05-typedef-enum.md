---
id: typedef-enum
title: typedef и enum
summary: Новое имя типа через typedef, typedef и структуры, перечисления, значения констант, enum в switch, число элементов перечисления, автомат с состояниями.
sources: Прата, гл. 14 («Enumerated Types», «typedef: A Quick Look»); Кочан, гл. 14; Шилдт «Полный справочник по C», гл. 7; King, гл. 16.5; Barr Group, правило 5.1
---

## typedef

`typedef` даёт существующему типу новое имя. Пишется как объявление переменной, только на месте имени переменной стоит имя типа:

```c
#include <stdio.h>

typedef int cents_t;                    /* cents_t is another name for int */
typedef struct {
    int x;
    int y;
} point_t;                              /* the structure has no tag, only this name */

int main(void)
{
    cents_t price = 1999;
    point_t p = { 3, 4 };               /* no word "struct" */

    printf("%d.%02d\n", price / 100, price % 100);
    printf("%d %d\n", p.x, p.y);
    return 0;
}
```

Зачем это нужно:

- **короче**: `point_t` вместо `struct point`;
- **понятнее**: по типу `cents_t` видно, что в переменной центы;
- **гибче**: если понадобится `long`, меняется одна строка.

`typedef` не создаёт **нового** типа: `cents_t` и `int` можно смешивать, и компилятор не возразит.

Чем `typedef` отличается от `#define`? Он понимает типы. `typedef char *string_t; string_t a, b;` объявит два указателя, а `#define STRING char *` и `STRING a, b;` — указатель и `char`.

> [!NOTE]
> Barr Group (5.1) требует давать имена структурам и перечислениям через `typedef` и заканчивать имя на `_t`. В ядре Linux, наоборот, пишут `struct имя`, чтобы было видно, что это структура. Оба подхода распространены. Выберите один на проект. Дальше в этой части мы пользуемся `typedef`.

Если структура ссылается на саму себя, тег всё-таки нужен: имя из `typedef` внутри неё ещё не известно.

```c norun
typedef struct node {
    int value;
    struct node *next;          /* node_t is not defined yet here */
} node_t;
```

## enum

**Перечисление** даёт имена целым константам:

```c
#include <stdio.h>

enum color { RED, GREEN, BLUE };                /* 0, 1, 2 */
enum http { OK = 200, NOT_FOUND = 404, GONE = 410 };
enum mixed { A = 5, B, C = 1, D };              /* 5, 6, 1, 2 */

int main(void)
{
    enum color c = GREEN;

    printf("%d %d %d\n", c, NOT_FOUND, B);
    printf("%d\n", D);
    return 0;
}
```

Без явного значения константа на единицу больше предыдущей; первая по умолчанию 0. Константы `enum` — настоящие константы: ими можно задать размер массива и метку `case`.

Чем это лучше набора `#define`: связанные значения собраны вместе, нумеруются сами, а отладчик показывает имена.

## enum и switch

Перечисление и `switch` созданы друг для друга:

```c debug
#include <stdio.h>

typedef enum { LIGHT_RED, LIGHT_GREEN, LIGHT_YELLOW } light_t;

light_t next_light(light_t l)
{
    switch (l) {
    case LIGHT_RED:    return LIGHT_GREEN;
    case LIGHT_GREEN:  return LIGHT_YELLOW;
    case LIGHT_YELLOW: return LIGHT_RED;
    }
    return LIGHT_RED;                   /* an impossible value: the safe choice */
}

int main(void)
{
    static const char *const names[] = { "red", "green", "yellow" };
    light_t l = LIGHT_RED;

    for (int i = 0; i < 5; i++) {
        printf("%s ", names[l]);
        l = next_light(l);
    }
    printf("\n");
    return 0;
}
```

Если в `switch` нет `default`, gcc с `-Wall` предупредит о **пропущенной** константе перечисления. Это удобно: добавили состояние — компилятор покажет все места, где о нём забыли.

Имена констант видны во всей программе, поэтому им дают общую приставку: `LIGHT_RED`, а не `RED`.

## Число элементов

Последней константой часто ставят счётчик:

```c
#include <stdio.h>

typedef enum { DAY_MON, DAY_TUE, DAY_WED, DAY_THU, DAY_FRI, DAY_COUNT } day_t;

int main(void)
{
    static const char *const names[DAY_COUNT] = {
        [DAY_MON] = "Mon", [DAY_TUE] = "Tue", [DAY_WED] = "Wed",
        [DAY_THU] = "Thu", [DAY_FRI] = "Fri",
    };
    int hours[DAY_COUNT] = { 8, 8, 6, 8, 5 };

    for (int d = DAY_MON; d < DAY_COUNT; d++) {
        printf("%s %d\n", names[d], hours[d]);
    }
    return 0;
}
```

Нумерация идёт с нуля, поэтому `DAY_COUNT` как раз равна числу дней. Инициализация `[DAY_MON] = "Mon"` привязывает имя к константе: даже если порядок в `enum` изменится, таблица не перепутается.

> [!WARNING]
> `enum` в Си — просто целое. В переменную `light_t` можно записать 77, и компилятор промолчит. Поэтому значение, пришедшее снаружи, проверяют, прежде чем использовать как индекс.

```quiz
? Чему равна константа `B`?
| enum { A = 10, B, C };
= 11

? Что объявляет строка?
| typedef unsigned char byte_t;
+ новое имя типа `byte_t`
- переменную `byte_t`
- макрос

? Почему в связном списке пишут `struct node *next`, а не `node_t *next`?
+ имя `node_t` внутри структуры ещё не известно
- так быстрее
- `typedef` нельзя использовать с указателями

? Чему равно `DAY_COUNT`?
| enum { DAY_MON, DAY_TUE, DAY_WED, DAY_COUNT };
= 3

? Можно ли записать в переменную `enum` число, которого нет среди констант?
+ да, компилятор это не запрещает
- нет, ошибка компиляции
- нет, ошибка во время выполнения
```

## Практика

````task
id: direction-robot
title: Робот
---
Робот стоит в точке (0, 0) и смотрит на север. Команды: `L` — повернуть налево, `R` — направо, `F` — шаг вперёд. Остальные символы, кроме пробелов, — `bad command` (робот не двигается). Север — увеличение `y`, восток — увеличение `x`.

Напечатайте координаты и сторону света: `(1, -2) west`. Стороны — перечисление, смещения и имена — таблицы, индексированные им.
---starter
#include <stdio.h>

typedef enum { DIR_NORTH, DIR_EAST, DIR_SOUTH, DIR_WEST, DIR_COUNT } dir_t;

typedef struct {
    int x;
    int y;
    dir_t dir;
} robot_t;

int main(void)
{
    robot_t r = { 0, 0, DIR_NORTH };

    return 0;
}
---solution
#include <stdio.h>

typedef enum { DIR_NORTH, DIR_EAST, DIR_SOUTH, DIR_WEST, DIR_COUNT } dir_t;

typedef struct {
    int x;
    int y;
    dir_t dir;
} robot_t;

static const int step_x[DIR_COUNT] = { 0, 1, 0, -1 };
static const int step_y[DIR_COUNT] = { 1, 0, -1, 0 };
static const char *const names[DIR_COUNT] = { "north", "east", "south", "west" };

int main(void)
{
    robot_t r = { 0, 0, DIR_NORTH };
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        switch (cmd) {
        case 'L':
            r.dir = (dir_t)((r.dir + DIR_COUNT - 1) % DIR_COUNT);
            break;
        case 'R':
            r.dir = (dir_t)((r.dir + 1) % DIR_COUNT);
            break;
        case 'F':
            r.x += step_x[r.dir];
            r.y += step_y[r.dir];
            break;
        default:
            printf("bad command\n");
            break;
        }
    }
    printf("(%d, %d) %s\n", r.x, r.y, names[r.dir]);
    return 0;
}
---rules
require /\bDIR_COUNT\b[\s\S]*\bDIR_COUNT\b/ Таблицы описаны через `DIR_COUNT`.
---tests
stdin: FFRF
stdout:
(1, 2) east
===
stdin: L F F L F x R R R
stdout:
bad command
(-2, -1) east
===
stdin: 
stdout:
(0, 0) north
---hint
Поворот направо — `(dir + 1) % DIR_COUNT`, налево — `(dir + DIR_COUNT - 1) % DIR_COUNT`.
````

````task
id: log-levels
title: Журнал
---
Строки ввода начинаются с уровня — `DEBUG`, `INFO`, `WARN` или `ERROR` — и пробела, дальше текст. Первая строка — минимальный уровень для печати. Напечатайте строки этого уровня и выше в виде `[уровень] текст`, а в конце — сколько строк каждого уровня было всего: `DEBUG 1, INFO 0, WARN 2, ERROR 1`. Строки с неизвестным уровнем пропускаются.

Если уровень в первой строке неизвестен, считайте его `DEBUG`.
---starter
#include <stdio.h>
#include <string.h>

typedef enum { LEVEL_DEBUG, LEVEL_INFO, LEVEL_WARN, LEVEL_ERROR, LEVEL_COUNT } level_t;

int main(void)
{
    char line[200];

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef enum { LEVEL_DEBUG, LEVEL_INFO, LEVEL_WARN, LEVEL_ERROR, LEVEL_COUNT } level_t;

static const char *const names[LEVEL_COUNT] = { "DEBUG", "INFO", "WARN", "ERROR" };

/* the level whose name is the first word of the line, or LEVEL_COUNT */
level_t parse_level(const char *line)
{
    int l = 0;

    while (l < LEVEL_COUNT) {
        size_t n = strlen(names[l]);

        if (strncmp(line, names[l], n) == 0 && (line[n] == ' ' || line[n] == '\0')) {
            break;
        }
        l++;
    }
    return (level_t)l;
}

int main(void)
{
    char line[200];
    int counts[LEVEL_COUNT] = { 0 };
    level_t min = LEVEL_DEBUG;

    if (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        min = parse_level(line);
        if (min == LEVEL_COUNT) {
            min = LEVEL_DEBUG;
        }
    }
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

        level_t l = parse_level(line);
        if (l == LEVEL_COUNT) {
            continue;
        }
        counts[l]++;
        if (l >= min) {
            const char *text = line + strlen(names[l]);
            printf("[%s]%s\n", names[l], text);
        }
    }
    for (int l = 0; l < LEVEL_COUNT; l++) {
        printf("%s%s %d", (l > 0) ? ", " : "", names[l], counts[l]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: WARN\nDEBUG start\nWARN low battery\nERROR sensor lost\nINFO ok\nWARN hot
stdout:
[WARN] low battery
[ERROR] sensor lost
[WARN] hot
DEBUG 1, INFO 1, WARN 2, ERROR 1
===
stdin: ALL\nDEBUG a\nTRACE b\nINFORM c\nINFO d
stdout:
[DEBUG] a
[INFO] d
DEBUG 1, INFO 1, WARN 0, ERROR 0
---hint
Функция поиска уровня возвращает `LEVEL_COUNT`, если имя неизвестно. Сравнивайте уровни как числа: константы идут по возрастанию важности. `INFORM` не должно совпасть с `INFO`: проверьте символ после имени.
````
