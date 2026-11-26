---
id: des-3-1
title: Файлы большого проекта
summary: Защита от повторного включения, самодостаточный заголовок и как его проверить, что включать в заголовок и что в .c, неполное объявление вместо include, каталог на модуль и общий каталог заголовков, самостоятельный компонент, копия чужого интерфейса, направление зависимостей.
sources: Preschern C. «Fluent C» (2022), гл. 8 («Organizing Files in Modular Programs»: Include Guard, Software-Module Directories, Global Include Directory, Self-Contained Component, API Copy); Amini K. «Extreme C» (2019), гл. 2 («From Source to Binary»)
---

## Пока файлов три

Основы — в уроках [Программа из нескольких файлов](#/l/separate-files) и [Модули](#/l/modules): заголовок с объявлениями, `.c` с определениями, `static` для внутреннего. Пока файлов три, этого хватает. Когда их сотни, появляются новые вопросы: кто кого включает, где лежат заголовки, как отдать модуль другой команде.

## Защита от повторного включения

Заголовок может попасть в один файл дважды: напрямую и через другой заголовок. Повторное определение типа — ошибка компиляции. Защита (*include guard*):

```c
//// main.c
#include <stdio.h>
#include "point.h"
#include "rect.h"                       /* includes point.h a second time */

int main(void)
{
    rect_t r = { { 1, 2 }, { 4, 6 } };

    printf("%d\n", rect_area(&r));
    return 0;
}
//// point.h
#ifndef POINT_H
#define POINT_H

typedef struct {
    int x, y;
} point_t;

#endif
//// rect.h
#ifndef RECT_H
#define RECT_H

#include "point.h"                      /* rect.h needs point_t: it includes it itself */

typedef struct {
    point_t min, max;
} rect_t;

int rect_area(const rect_t *r);

#endif
//// rect.c
#include "rect.h"

int rect_area(const rect_t *r)
{
    return (r->max.x - r->min.x) * (r->max.y - r->min.y);
}
```

Имя макроса должно быть уникальным во всём проекте: обычно оно повторяет путь к файлу (`NET_SOCKET_H`). Многие компиляторы понимают и `#pragma once`, но это не стандарт — MISRA и переносимый код используют `#ifndef`.

## Самодостаточный заголовок

Заголовок `rect.h` сам включает `point.h`: тому, кто включает `rect.h`, не надо помнить, что перед ним нужен `point.h`. Это правило **самодостаточности**: каждый заголовок компилируется сам по себе, в любом порядке включения.

Проверка простая: в `rect.c` первым включается `rect.h`. Если ему чего-то не хватает, компиляция `rect.c` упадёт сразу, а не через месяц у другого программиста.

Обратная сторона: в заголовок включают **только** то, что нужно самому заголовку. `<stdio.h>`, нужный лишь реализации, — в `.c`. Каждый лишний `#include` в заголовке тянется во все файлы, которые его включают, и замедляет сборку.

## Неполное объявление вместо include

Если заголовку нужен только **указатель** на чужой тип, включать чужой заголовок не обязательно — хватит неполного объявления:

```c norun
/* logger.h */
struct sink;                            /* enough for a pointer; the fields are not needed here */

void logger_attach(struct sink *s);
```

Так рвут лишние зависимости, а иногда и **циклические**: `a.h` включает `b.h`, `b.h` — `a.h`.

## Каталоги

Когда модулей десятки, каждый получает свой **каталог** (*software-module directories*): `net/`, `storage/`, `ui/`, в каждом `.h` и `.c`. Вызывающий пишет `#include "storage/settings.h"` — по пути видно, откуда заголовок.

Дальше разделяют **публичные** и **внутренние** заголовки. Публичные кладут в общий каталог (*global include directory*), например `include/`, и указывают его компилятору ключом `-I include`. Внутренние остаются рядом с `.c` и снаружи не видны: случайно воспользоваться ими нельзя.

```text
project/
  include/            public headers: what other modules may use
    storage/settings.h
    net/socket.h
  storage/            implementation and private headers
    settings.c
    flash_layout.h
  net/
    socket.c
```

## Самостоятельный компонент

Набор модулей, который делает одно дело и может уйти в другой проект целиком (*self-contained component*): каталог со своим `include/`, исходниками, тестами и файлом сборки. Компонент не включает заголовков остального проекта — зависимости только **внутрь** него. Так устроены хорошие библиотеки: FreeRTOS, lwIP, FatFs.

Если двум компонентам нужно общаться, а зависеть друг от друга им нельзя, один получает **копию** интерфейса другого (*API copy*): у себя хранит заголовок с нужными объявлениями, а реализацию подставляют при сборке. Цена — копию надо обновлять вслед за оригиналом.

## Направление зависимостей

Главное правило — зависимости идут в одну сторону: приложение → службы → драйверы → регистры (урок [Драйверы и HAL](#/l/drivers-hal)). Нижний слой не включает заголовков верхнего. Если нижнему нужно позвать верхний — обратный вызов (урок [Обратные вызовы](#/l/des-2-5)), а не `#include`.

```quiz
? Зачем нужна защита от повторного включения?
+ чтобы заголовок, попавший дважды, не дал повторных определений
- чтобы ускорить программу
- чтобы скрыть поля структуры

? Как проверить, что заголовок самодостаточен?
+ включить его первым в его же .c файле
- включить его последним
- собрать программу без него

? Заголовку нужен только указатель на struct sink. Что написать?
+ неполное объявление struct sink;
- #include "sink.h"
- ничего, указатель можно объявить без типа

? Драйверу нужно сообщить приложению о событии. Как, не нарушая направления зависимостей?
+ обратный вызов, который приложение передаёт драйверу
- включить заголовок приложения в драйвер
- глобальная переменная приложения
```

## Упражнения

````task
id: des-ex-3-1
title: Упражнение D3-1. Разделить на модули
---
Программа уже разделена на `main.c` и модуль статистики `stats`. Напишите модуль **кольцевого буфера** `ring.h` и `ring.c`:

- `ring_t` — экземпляр вызывающего (структура видна, `main` держит её на стеке), ёмкость 4;
- `void ring_init(ring_t *r)`, `void ring_put(ring_t *r, int v)` (полный буфер затирает самое старое), `int ring_count(const ring_t *r)`, `int ring_get(const ring_t *r, int i)` (`i`-е от самого старого).

`stats.h` включает `ring.h`, и `main.c` включает оба — нужна защита от повторного включения. `ring.c` начинается с `#include "ring.h"`.
---starter
//// main.c
#include <stdio.h>
#include "ring.h"
#include "stats.h"

int main(void)
{
    ring_t r;
    int v;

    ring_init(&r);
    while (scanf("%d", &v) == 1) {
        ring_put(&r, v);
        printf("%d values, mean %d, max %d\n", ring_count(&r), stats_mean(&r), stats_max(&r));
    }
    return 0;
}
//// stats.h
#ifndef STATS_H
#define STATS_H

#include "ring.h"

int stats_mean(const ring_t *r);        /* 0 if empty */
int stats_max(const ring_t *r);         /* 0 if empty */

#endif
//// stats.c
#include "stats.h"

int stats_mean(const ring_t *r)
{
    long sum = 0;
    int n = ring_count(r);

    for (int i = 0; i < n; i++) {
        sum += ring_get(r, i);
    }
    return (n > 0) ? (int)(sum / n) : 0;
}

int stats_max(const ring_t *r)
{
    int n = ring_count(r), best = 0;

    for (int i = 0; i < n; i++) {
        if (i == 0 || ring_get(r, i) > best) {
            best = ring_get(r, i);
        }
    }
    return best;
}
//// ring.h

//// ring.c
#include "ring.h"

---solution
//// main.c
#include <stdio.h>
#include "ring.h"
#include "stats.h"

int main(void)
{
    ring_t r;
    int v;

    ring_init(&r);
    while (scanf("%d", &v) == 1) {
        ring_put(&r, v);
        printf("%d values, mean %d, max %d\n", ring_count(&r), stats_mean(&r), stats_max(&r));
    }
    return 0;
}
//// stats.h
#ifndef STATS_H
#define STATS_H

#include "ring.h"

int stats_mean(const ring_t *r);        /* 0 if empty */
int stats_max(const ring_t *r);         /* 0 if empty */

#endif
//// stats.c
#include "stats.h"

int stats_mean(const ring_t *r)
{
    long sum = 0;
    int n = ring_count(r);

    for (int i = 0; i < n; i++) {
        sum += ring_get(r, i);
    }
    return (n > 0) ? (int)(sum / n) : 0;
}

int stats_max(const ring_t *r)
{
    int n = ring_count(r), best = 0;

    for (int i = 0; i < n; i++) {
        if (i == 0 || ring_get(r, i) > best) {
            best = ring_get(r, i);
        }
    }
    return best;
}
//// ring.h
#ifndef RING_H
#define RING_H

#define RING_SIZE 4

/* A caller-owned ring of the last RING_SIZE values. */
typedef struct {
    int values[RING_SIZE];
    int start;                          /* the oldest value */
    int count;
} ring_t;

void ring_init(ring_t *r);
void ring_put(ring_t *r, int v);        /* a full ring loses its oldest value */
int ring_count(const ring_t *r);
int ring_get(const ring_t *r, int i);   /* i = 0 is the oldest; i must be < ring_count */

#endif
//// ring.c
#include "ring.h"

void ring_init(ring_t *r)
{
    r->start = 0;
    r->count = 0;
}

void ring_put(ring_t *r, int v)
{
    if (r->count < RING_SIZE) {
        r->values[(r->start + r->count) % RING_SIZE] = v;
        r->count++;
    } else {
        r->values[r->start] = v;        /* overwrite the oldest */
        r->start = (r->start + 1) % RING_SIZE;
    }
}

int ring_count(const ring_t *r)
{
    return r->count;
}

int ring_get(const ring_t *r, int i)
{
    return r->values[(r->start + i) % RING_SIZE];
}
---rules
require /#ifndef\s+RING_H/ Защитите ring.h от повторного включения (#ifndef RING_H).
---tests
stdin: 5 9 1 7 3 10
stdout:
1 values, mean 5, max 5
2 values, mean 7, max 9
3 values, mean 5, max 9
4 values, mean 5, max 9
4 values, mean 5, max 9
4 values, mean 5, max 10
===
stdin: -4
stdout:
1 values, mean -4, max -4
---hint
В `ring.h` — защита, структура и объявления; в `ring.c` — определения. Самое старое значение — по индексу `start`, новое пишется в `(start + count) % 4`.
````

````task
id: des-ex-3-2
title: Упражнение D3-2. Самодостаточный заголовок
---
`main.c` включает `packet.h` **первым**, до стандартных заголовков, и пользуется из него типами `uint8_t`, `size_t` и `bool`. Напишите `packet.h` (самодостаточный, с защитой) и `packet.c`:

- `size_t packet_encode(const uint8_t *data, size_t len, uint8_t *out, size_t out_size)` — кадр: `0x7E`, длина, данные, контрольная сумма (сумма байтов данных по модулю 256). Вернуть длину кадра или 0, если не помещается.
- `bool packet_check(const uint8_t *frame, size_t len)` — верный ли кадр: начало `0x7E`, длина совпадает, сумма сходится.
---starter
//// main.c
#include "packet.h"                     /* first: it must compile on its own */
#include <stdio.h>

int main(void)
{
    uint8_t data[16], frame[24];
    unsigned b;
    size_t n = 0;

    while (n < sizeof data && scanf("%x", &b) == 1) {
        data[n++] = (uint8_t)b;
    }
    size_t len = packet_encode(data, n, frame, sizeof frame);

    for (size_t i = 0; i < len; i++) {
        printf("%02X ", (unsigned)frame[i]);
    }
    printf("\nvalid: %d\n", packet_check(frame, len));
    if (len > 2) {
        frame[2] ^= 0x01u;
        printf("damaged valid: %d\n", packet_check(frame, len));
    }
    printf("small buffer: %u\n", (unsigned)packet_encode(data, n, frame, 3));
    return 0;
}
//// packet.h

//// packet.c
#include "packet.h"

---solution
//// main.c
#include "packet.h"                     /* first: it must compile on its own */
#include <stdio.h>

int main(void)
{
    uint8_t data[16], frame[24];
    unsigned b;
    size_t n = 0;

    while (n < sizeof data && scanf("%x", &b) == 1) {
        data[n++] = (uint8_t)b;
    }
    size_t len = packet_encode(data, n, frame, sizeof frame);

    for (size_t i = 0; i < len; i++) {
        printf("%02X ", (unsigned)frame[i]);
    }
    printf("\nvalid: %d\n", packet_check(frame, len));
    if (len > 2) {
        frame[2] ^= 0x01u;
        printf("damaged valid: %d\n", packet_check(frame, len));
    }
    printf("small buffer: %u\n", (unsigned)packet_encode(data, n, frame, 3));
    return 0;
}
//// packet.h
#ifndef PACKET_H
#define PACKET_H

#include <stdint.h>                     /* uint8_t */
#include <stddef.h>                     /* size_t */
#include <stdbool.h>                    /* bool */

#define PACKET_START 0x7Eu

/* Frame: start, length, data, sum of data mod 256. Returns the frame length or 0 if out is too small. */
size_t packet_encode(const uint8_t *data, size_t len, uint8_t *out, size_t out_size);
bool packet_check(const uint8_t *frame, size_t len);

#endif
//// packet.c
#include "packet.h"

static uint8_t packet_sum(const uint8_t *data, size_t len)
{
    unsigned sum = 0;

    for (size_t i = 0; i < len; i++) {
        sum += data[i];
    }
    return (uint8_t)(sum & 0xFFu);
}

size_t packet_encode(const uint8_t *data, size_t len, uint8_t *out, size_t out_size)
{
    if (len > 255 || out_size < len + 3) {
        return 0;
    }
    out[0] = PACKET_START;
    out[1] = (uint8_t)len;
    for (size_t i = 0; i < len; i++) {
        out[2 + i] = data[i];
    }
    out[2 + len] = packet_sum(data, len);
    return len + 3;
}

bool packet_check(const uint8_t *frame, size_t len)
{
    return len >= 3 && frame[0] == PACKET_START && frame[1] == len - 3 &&
           frame[len - 1] == packet_sum(frame + 2, len - 3);
}
---rules
require /#ifndef\s+PACKET_H/ Защитите packet.h от повторного включения.
---tests
stdin: 01 02 03
stdout:
7E 03 01 02 03 06
valid: 1
damaged valid: 0
small buffer: 0
===
stdin: FF FF 10
stdout:
7E 03 FF FF 10 0E
valid: 1
damaged valid: 0
small buffer: 0
---hint
Заголовок, включённый первым, не может рассчитывать на чужие `#include`: `uint8_t` из `<stdint.h>`, `size_t` из `<stddef.h>`, `bool` из `<stdbool.h>` он включает сам.
````
