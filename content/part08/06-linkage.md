---
id: linkage
title: Связывание: extern и static
summary: Внешнее и внутреннее связывание, static у функций и переменных файла, extern, глобальная переменная в нескольких файлах, const в заголовке, почему глобальных переменных избегают, сводная таблица.
sources: Прата, гл. 12 («Scope», «Linkage», «Static Variables with External Linkage», «Static Variables with Internal Linkage», «Multiple Files»); Кочан, гл. 15 («External Variables», «Static Versus Extern Variables and Functions»); King, гл. 15.2 и 18.2; K&R, разд. 4.4–4.6; Barr Group, правило 1.8
---

## Кто видит имя

У имени, объявленного вне функций, есть **связывание** (*linkage*) — видно ли оно из других файлов:

- **внешнее** — одно на всю программу. Так по умолчанию у функций и глобальных переменных;
- **внутреннее** — своё у каждого файла. Его даёт слово `static`.

## static: только для этого файла

```c
//// main.c
#include <stdio.h>

int area(int w, int h);
int volume(int w, int h, int d);

static int check(int x)         /* this file's own check() */
{
    return x > 0;
}

int main(void)
{
    printf("%d %d %d\n", area(2, 3), volume(2, 3, 4), check(-5));
    return 0;
}
//// shapes.c
static int check(int x)         /* another function with the same name */
{
    return (x < 0) ? 0 : x;
}

int area(int w, int h)
{
    return check(w) * check(h);
}

int volume(int w, int h, int d)
{
    return area(w, h) * check(d);
}
```

Две функции `check` не мешают друг другу: каждая видна только в своём файле. Без `static` компоновщик сообщил бы `multiple definition of 'check'`.

Слово `static` у функции и у переменной вне функций означает «**только для этого файла**». У переменной **внутри** функции оно означает другое: «живёт всю программу» (урок [Область видимости и время жизни](#/l/scope-lifetime)).

> [!TIP]
> Делайте `static` всё, что не нужно другим файлам. Имя не столкнётся с чужим, компилятор предупредит о неиспользуемой функции и охотнее её встроит. Barr Group (1.8) этого требует.

## extern: переменная из другого файла

Переменную **определяют** в одном `.c`, а в заголовке **объявляют** со словом `extern`:

```c
//// main.c
#include <stdio.h>
#include "settings.h"

int main(void)
{
    printf("%d %s\n", max_users, app_name);
    max_users = 50;
    show_limit();
    return 0;
}
//// settings.h
#ifndef SETTINGS_H
#define SETTINGS_H

extern int max_users;               /* declarations: no memory */
extern const char *const app_name;

void show_limit(void);

#endif
//// settings.c
#include <stdio.h>
#include "settings.h"

int max_users = 10;                 /* definitions: memory is here */
const char *const app_name = "demo";

void show_limit(void)
{
    printf("limit: %d\n", max_users);
}
```

`extern int max_users;` говорит: «такая переменная есть, память для неё выделена в другом месте». Если забыть `extern`, получится второе определение:

```c error="compile"
//// main.c
int count = 1;

int main(void)
{
    return count;
}
//// other.c
int count = 2;                      /* the same name in another file */

int next(void)
{
    return ++count;
}
```

Если же забыть само определение, будет `undefined reference`.

> [!WARNING]
> Объявлять чужую переменную прямо в `.c` — `extern int max_users;` — плохая привычка. Если тип в определении изменится, компилятор не заметит расхождения. Объявление должно стоять в заголовке, который включает и файл с определением.

## Константы в заголовках

Обычное `#define` или `enum` в заголовке проблем не создаёт: памяти они не занимают. `static const` тоже допустимо: у каждого файла будет **своя копия**.

```c norun
/* units.h */
enum { MM_PER_INCH = 25 };                  /* fine */
static const double PI = 3.14159265;        /* a copy in every file: fine for small things */
extern const char *const unit_names[];      /* one table, defined in units.c */
```

## Глобальные переменные

Общая переменная кажется удобной, но у неё много недостатков:

- изменить её может любая функция любого файла — найти виновного трудно;
- функции нельзя проверить по отдельности;
- второй экземпляр («ещё один датчик») сделать нельзя.

Порядок предпочтения такой: параметр и возвращаемое значение → структура, адрес которой передают функциям → `static` переменная одного файла с функциями доступа → `extern` переменная.

Третий вариант выглядит так:

```c
//// main.c
#include <stdio.h>
#include "counter.h"

int main(void)
{
    counter_add(5);
    counter_add(-20);               /* refused */
    counter_add(3);
    printf("%d\n", counter_get());
    return 0;
}
//// counter.h
#ifndef COUNTER_H
#define COUNTER_H

void counter_add(int n);            /* negative values are ignored */
int counter_get(void);

#endif
//// counter.c
#include "counter.h"

static int total = 0;               /* nobody else can touch it */

void counter_add(int n)
{
    if (n > 0) {
        total += n;
    }
}

int counter_get(void)
{
    return total;
}
```

Правило «счётчик не уменьшается» невозможно нарушить: переменная `total` снаружи не видна.

## Сводка

| Где и как | Видно | Живёт |
|---|---|---|
| `int x;` внутри функции | в блоке | пока выполняется блок |
| `static int x;` внутри функции | в блоке | всю программу |
| `static int x;` вне функций | в файле | всю программу |
| `int x;` вне функций | во всех файлах (через `extern`) | всю программу |
| `static int f(void)` | в файле | — |
| `int f(void)` | во всех файлах | — |

> [!EMBEDDED]
> Переменную, общую для главного цикла и обработчика прерывания, тоже прячут в одном файле: `static volatile`, а наружу отдают функцию, которая читает её в критической секции. См. [Общие данные и критические секции](#/l/emb-2-4).

```quiz
? Что делает `static` у функции?
+ функция видна только в своём файле
- функция вызывается один раз
- функция живёт дольше

? Где должно быть определение `int max_users = 10;`?
+ в одном файле `.c`
- в заголовке
- в каждом файле `.c`

? Что означает `extern int x;` в заголовке?
+ переменная определена где-то в другом месте
- переменная внешняя, её нельзя менять
- создаётся новая переменная

? В двух файлах есть `static int count = 0;`. Сколько переменных `count` в программе?
= 2

? Что лучше всего защищает счётчик от чужих изменений?
+ `static` в файле и функции доступа
- `extern` в заголовке
- комментарий «не менять»
```

## Практика

````task
id: hide-details
title: Спрятать лишнее
---
Программа не собирается: в двух файлах есть одноимённые вспомогательные функции и переменные. Сделайте видимым снаружи **только** то, что объявлено в заголовках. Имён не меняйте.
---starter
//// main.c
#include <stdio.h>
#include "sensor.h"
#include "display.h"

int main(void)
{
    int raw;

    while (scanf("%d", &raw) == 1) {
        sensor_put(raw);
        display_show(sensor_average());
    }
    display_show(display_count());
    return 0;
}
//// sensor.h
#ifndef SENSOR_H
#define SENSOR_H

void sensor_put(int raw);
int sensor_average(void);

#endif
//// sensor.c
#include "sensor.h"

int count = 0;
int sum = 0;

int limit(int x)
{
    return x < 0 ? 0 : x > 1023 ? 1023 : x;
}

void sensor_put(int raw)
{
    sum += limit(raw);
    count++;
}

int sensor_average(void)
{
    return (count == 0) ? 0 : sum / count;
}
//// display.h
#ifndef DISPLAY_H
#define DISPLAY_H

void display_show(int value);
int display_count(void);

#endif
//// display.c
#include <stdio.h>
#include "display.h"

int count = 0;

int limit(int x)
{
    return x > 999 ? 999 : x;
}

void display_show(int value)
{
    printf("%3d\n", limit(value));
    count++;
}

int display_count(void)
{
    return count;
}
---solution
//// main.c
#include <stdio.h>
#include "sensor.h"
#include "display.h"

int main(void)
{
    int raw;

    while (scanf("%d", &raw) == 1) {
        sensor_put(raw);
        display_show(sensor_average());
    }
    display_show(display_count());
    return 0;
}
//// sensor.h
#ifndef SENSOR_H
#define SENSOR_H

void sensor_put(int raw);
int sensor_average(void);

#endif
//// sensor.c
#include "sensor.h"

static int count = 0;
static int sum = 0;

static int limit(int x)
{
    return x < 0 ? 0 : x > 1023 ? 1023 : x;
}

void sensor_put(int raw)
{
    sum += limit(raw);
    count++;
}

int sensor_average(void)
{
    return (count == 0) ? 0 : sum / count;
}
//// display.h
#ifndef DISPLAY_H
#define DISPLAY_H

void display_show(int value);
int display_count(void);

#endif
//// display.c
#include <stdio.h>
#include "display.h"

static int count = 0;

static int limit(int x)
{
    return x > 999 ? 999 : x;
}

void display_show(int value)
{
    printf("%3d\n", limit(value));
    count++;
}

int display_count(void)
{
    return count;
}
---rules
require /static\s+int\s+sum\b/ Переменная `sum` тоже скрыта.
require /static\s+int\s+count\b[\s\S]*static\s+int\s+count\b/ Обе переменные `count` скрыты.
require /static\s+int\s+limit\b[\s\S]*static\s+int\s+limit\b/ Обе функции `limit` скрыты.
---tests
stdin: 100 200\n2000
stdout:
100
150
441
  3
===
stdin: -5 1023
stdout:
  0
511
  2
---hint
Слово `static` перед каждым именем, которого нет в заголовке.
````

````task
id: extern-settings
title: Общие настройки
---
Доведите программу до рабочего состояния. Переменные `volume` (начальное значение 5) и `muted` (0) определены в `settings.c` и объявлены в `settings.h`. Функции в `settings.c`: `settings_louder()` — увеличивает громкость до 10 и снимает `muted`; `settings_quieter()` — уменьшает до 0; `settings_mute()` — переключает `muted`.

`main.c` не меняйте.
---starter
//// main.c
#include <stdio.h>
#include "settings.h"

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+') {
            settings_louder();
        } else if (cmd == '-') {
            settings_quieter();
        } else if (cmd == 'm') {
            settings_mute();
        }
        printf("%d%s\n", volume, muted ? " muted" : "");
    }
    return 0;
}
//// settings.h

//// settings.c

---solution
//// main.c
#include <stdio.h>
#include "settings.h"

int main(void)
{
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == '+') {
            settings_louder();
        } else if (cmd == '-') {
            settings_quieter();
        } else if (cmd == 'm') {
            settings_mute();
        }
        printf("%d%s\n", volume, muted ? " muted" : "");
    }
    return 0;
}
//// settings.h
#ifndef SETTINGS_H
#define SETTINGS_H

extern int volume;
extern int muted;

void settings_louder(void);
void settings_quieter(void);
void settings_mute(void);

#endif
//// settings.c
#include "settings.h"

int volume = 5;
int muted = 0;

void settings_louder(void)
{
    if (volume < 10) {
        volume++;
    }
    muted = 0;
}

void settings_quieter(void)
{
    if (volume > 0) {
        volume--;
    }
}

void settings_mute(void)
{
    muted = !muted;
}
---rules
require /extern\s+int\s+volume\s*;/ В заголовке `volume` объявлена через `extern`.
require /\bint\s+volume\s*=\s*5\s*;/ Определение `volume` — в `settings.c`.
---tests
stdin: + + m + - m -
stdout:
6
7
7 muted
8
7
7 muted
6 muted
===
stdin: ++++++++ -
stdout:
6
7
8
9
10
10
10
10
9
---hint
В заголовке — две строки `extern` и три прототипа. Определения с начальными значениями — в `settings.c`.
````
