---
id: kr-6-1
title: Основы структур. Структуры и функции
summary: Точки и прямоугольники: объявление структуры, доступ к полям, вложенные структуры, копирование, передача в функции и возврат из них, указатели на структуры и операция ->. Разделы 6.1–6.2.
sources: K&R 2nd ed., гл. 6.1–6.2; Керниган, Ритчи (2001), гл. 6.1–6.2; King «C Programming: A Modern Approach», гл. 16
---

**Структура** объединяет несколько переменных, возможно разных типов, под одним именем. В других языках похожее называют «записью» (*record*, Pascal) или классом без методов. Структуры помогают организовать сложные данные: группа связанных переменных обрабатывается как одно целое, а не как набор отдельных значений.

Типичный пример — запись о сотруднике: имя, адрес, номер, зарплата. Некоторые поля сами могут быть структурами: имя состоит из нескольких частей, адрес — тоже.

## 6.1. Основы структур

Начнём с графики. Точка — это пара координат `x` и `y`:

```c norun
struct point {
    int x;
    int y;
};
```

- `struct` начинает объявление структуры. `point` — **тег** структуры, имя этого вида структур. Дальше запись `struct point` можно использовать как сокращение для всего объявления.
- `x` и `y` — **поля** (*members*). Имена полей могут совпадать с именами обычных переменных и с полями других структур: путаницы не будет, потому что поле всегда пишется после имени структуры.
- Объявление `struct { … }` описывает **тип**, но не выделяет память. Память выделяет объявление переменной: `struct point pt;` или `struct point maxpt = {320, 200};`.

К полю обращаются через **операцию «точка»**: `pt.x`, `pt.y`.

```c debug
#include <stdio.h>
#include <math.h>

struct point {
    int x;
    int y;
};

struct rect {           /* structures can be nested */
    struct point pt1;
    struct point pt2;
};

int main(void)
{
    struct point pt = {3, 4};
    struct point origin = {0, 0};
    struct rect screen = {{0, 0}, {320, 200}};

    double dist = sqrt((double)pt.x * pt.x + (double)pt.y * pt.y);
    printf("(%d,%d) is %.1f from (%d,%d)\n", pt.x, pt.y, dist, origin.x, origin.y);
    printf("screen width %d\n", screen.pt2.x - screen.pt1.x);

    struct point copy = pt;     /* the whole structure is copied */
    copy.x = 100;
    printf("pt.x = %d, copy.x = %d\n", pt.x, copy.x);
    return 0;
}
```

Запустите **Debug**. Отладчик показывает структуру как раскрывающийся список полей. У `screen` поля `.pt1` и `.pt2` сами раскрываются до `.x` и `.y`. Сравните адреса: поля лежат в памяти подряд, `screen.pt2.x` смещено на 8 байт от начала `screen`.

`screen.pt1.x` читается слева направо: из `screen` взять поле `pt1`, а из него — `x`.

## 6.2. Структуры и функции

Со структурой разрешены только такие операции:

- **копирование и присваивание** как единого целого (в том числе передача в функцию и возврат из неё);
- взятие адреса `&`;
- доступ к полям.

Сравнивать структуры через `==` **нельзя**. Это делают поле за полем.

Книга показывает три способа передавать структуры в функции.

**1. Передавать поля по отдельности.** Функция `makepoint` собирает точку из двух координат и **возвращает** структуру:

```c norun
struct point makepoint(int x, int y)
{
    struct point temp;
    temp.x = x;
    temp.y = y;
    return temp;
}
```

Параметры и поля называются одинаково (`x`), и это не конфликт: `temp.x` — поле, `x` — параметр.

**2. Передавать структуру целиком (по значению).** Функция получает **копию**:

```c debug
#include <stdio.h>

struct point { int x, y; };
struct rect  { struct point pt1, pt2; };

#define min(a, b) ((a) < (b) ? (a) : (b))
#define max(a, b) ((a) > (b) ? (a) : (b))

struct point makepoint(int x, int y)
{
    struct point temp;
    temp.x = x;
    temp.y = y;
    return temp;
}

/* addpoint: add two points; p1 is a copy, so changing it is safe */
struct point addpoint(struct point p1, struct point p2)
{
    p1.x += p2.x;
    p1.y += p2.y;
    return p1;
}

/* ptinrect: return 1 if p is in r (left/bottom edges included), 0 if not */
int ptinrect(struct point p, struct rect r)
{
    return p.x >= r.pt1.x && p.x < r.pt2.x
        && p.y >= r.pt1.y && p.y < r.pt2.y;
}

/* canonrect: canonicalize coordinates of rectangle */
struct rect canonrect(struct rect r)
{
    struct rect temp;

    temp.pt1.x = min(r.pt1.x, r.pt2.x);
    temp.pt1.y = min(r.pt1.y, r.pt2.y);
    temp.pt2.x = max(r.pt1.x, r.pt2.x);
    temp.pt2.y = max(r.pt1.y, r.pt2.y);
    return temp;
}

int main(void)
{
    struct rect screen;
    struct point middle;

    screen.pt1 = makepoint(0, 0);
    screen.pt2 = makepoint(320, 200);
    middle = makepoint((screen.pt1.x + screen.pt2.x) / 2,
                       (screen.pt1.y + screen.pt2.y) / 2);
    struct point moved = addpoint(middle, makepoint(10, -5));
    struct rect raw = {{50, 80}, {10, 20}};     /* corners in the "wrong" order */
    struct rect r = canonrect(raw);

    printf("middle (%d,%d), moved (%d,%d)\n", middle.x, middle.y, moved.x, moved.y);
    printf("inside: %d %d\n", ptinrect(middle, screen), ptinrect(makepoint(320, 10), screen));
    printf("canon: (%d,%d)-(%d,%d)\n", r.pt1.x, r.pt1.y, r.pt2.x, r.pt2.y);
    return 0;
}
```

Войдите в `addpoint`: у `p1` и `p2` свои адреса в кадре функции. Это копии, и изменение `p1` не трогает `middle`. Прямоугольник в книге задан соглашением: `pt1` — левый нижний угол, `pt2` — правый верхний. `canonrect` приводит любой прямоугольник к этому виду.

> [!NOTE]
> В C99 вместо переменной `raw` можно написать **составной литерал** — безымянную структуру прямо в выражении: `canonrect((struct rect){ {50, 80}, {10, 20} })`.

**3. Передавать указатель на структуру.** Если структура большая, копировать её при каждом вызове дорого. Эффективнее передать адрес:

```c norun
struct point origin, *pp;

pp = &origin;
printf("origin is (%d,%d)\n", (*pp).x, (*pp).y);
```

Скобки в `(*pp).x` обязательны: «точка» связывает сильнее, чем `*`. Запись `*pp.x` означает `*(pp.x)`, а это ошибка, ведь `pp` не структура. Указатели на структуры используются так часто, что для них есть сокращение — операция **`->`**:

```c
#include <stdio.h>

struct point { int x, y; };
struct rect  { struct point pt1, pt2; };

/* move: shift the rectangle in place; the caller's structure changes */
void move(struct rect *rp, int dx, int dy)
{
    rp->pt1.x += dx;
    rp->pt1.y += dy;
    rp->pt2.x += dx;
    rp->pt2.y += dy;
}

int main(void)
{
    struct rect r = {{0, 0}, {10, 5}};
    struct rect *rp = &r;

    move(&r, 3, 4);
    printf("%d %d %d %d\n", r.pt1.x, (*rp).pt1.y, rp->pt2.x, (r.pt2).y);
    return 0;
}
```

Все четыре записи в `printf` — законные способы добраться до полей. `p->поле` означает `(*p).поле`.

### Приоритеты

`.` и `->` вместе с `()` и `[]` стоят на вершине таблицы приоритетов и связывают сильнее всего. Для структуры

```c norun
struct {
    int len;
    char *str;
} *p;
```

| Выражение | Смысл |
|---|---|
| `++p->len` | увеличить `len`, а не `p`: это `++(p->len)` |
| `(++p)->len` | сначала сдвинуть `p`, потом взять `len` |
| `p++->len` | взять `len`, потом сдвинуть `p` |
| `*p->str` | первый символ строки `str` |
| `*p->str++` | первый символ, потом сдвинуть `str` |
| `(*p->str)++` | увеличить первый символ строки |
| `*p++->str` | первый символ строки, потом сдвинуть `p` |

> [!EMBEDDED]
> Структуры с указателем `->` — повседневный инструмент встраиваемого программиста. Регистры периферии описывают структурой, а указатель на неё ставят на адрес устройства: `#define GPIOA ((GPIO_TypeDef *)0x40020000)`. После этого `GPIOA->ODR |= 1u << 5;` записывает прямо в регистр. Так устроены библиотеки CMSIS для микроконтроллеров ARM.

```quiz
? Что из этого законно для двух переменных `struct point a, b;`?
+ `a = b;`
- `if (a == b)`
+ `struct point c = a;`
- `a + b`
> Структуры можно копировать и присваивать целиком, но нельзя сравнивать и складывать.

? Чем `p->x` отличается от `(*p).x`?
- `->` разыменовывает дважды
+ ничем: `->` — сокращённая запись
- `(*p).x` работает только для массивов
> `p->x` — это ровно `(*p).x`.

? Что увеличивает `++p->len`?
+ поле `len`
- указатель `p`
- и то и другое
> `->` связывает сильнее, чем `++`: `++(p->len)`.

? Изменится ли `middle` после вызова `addpoint(middle, d)`, если `addpoint` меняет свой первый параметр?
- да
+ нет: функция работает с копией
> Структуры передаются по значению, как обычные переменные.
```
