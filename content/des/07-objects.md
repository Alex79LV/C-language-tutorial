---
id: des-2-2
title: Объекты на Си
summary: Объект — данные и функции над ними, указатель на себя первым параметром, выделение и создание раздельно, инвариант объекта и где его проверять, const-методы, композиция — объект владеет частями, агрегация — только пользуется чужими, порядок уничтожения.
sources: Amini K. «Extreme C» (2019), гл. 6 («OOP and Encapsulation») и гл. 7 («Composition and Aggregation»); Schreiner A. «Object-Oriented Programming with ANSI-C» (1993), гл. 1 («Abstract Data Types»)
---

## Объект без классов

В Си нет классов, но объектный стиль в нём обычен — так написаны GTK, ядро Linux, многие драйверы. Объект — это:

- **данные** — структура, у каждого объекта своя;
- **поведение** — функции, которые первым параметром получают указатель на объект (в C++ это скрытый `this`);
- **граница** — с данными работают только эти функции.

Договор об именах: `тип_действие(тип_t *self, ...)` — `account_deposit(acc, 100)`. По имени видно, к какому «классу» относится функция.

## Выделить и создать — разные шаги

У Kamran Amini (Extreme C) создание разделено на два шага, и это полезно:

- **выделение** (`account_new`) — где лежит память: куча, стек, статический массив;
- **создание** (`account_init`) — привести память в правильное начальное состояние.

Так один и тот же `init` работает и для объекта в куче, и для объекта на стеке, и для поля внутри другого объекта. Зеркально — `account_destroy` освобождает то, чем объект владеет, а `account_free` — саму память.

## Инвариант

Инвариант — утверждение, которое верно для объекта **всегда** между вызовами его функций: «баланс не отрицателен», «`count` не больше `capacity`», «список истории содержит ровно `count` записей». Функции объекта:

- получают объект с выполненным инвариантом;
- могут временно его нарушить внутри;
- обязаны **восстановить** перед возвратом — в том числе при ошибке.

Поэтому проверку и отказ делают **до** изменения полей:

```c
#include <stdio.h>
#include <stdbool.h>

typedef struct {
    long balance;                       /* invariant: never negative */
    int operations;
} account_t;

static void account_init(account_t *self)
{
    self->balance = 0;
    self->operations = 0;
}

static bool account_withdraw(account_t *self, long amount)
{
    if (amount <= 0 || amount > self->balance) {
        return false;                   /* refuse before touching anything */
    }
    self->balance -= amount;
    self->operations++;
    return true;
}

static bool account_deposit(account_t *self, long amount)
{
    if (amount <= 0) {
        return false;
    }
    self->balance += amount;
    self->operations++;
    return true;
}

/* A const method: it promises not to change the object. */
static long account_balance(const account_t *self)
{
    return self->balance;
}

int main(void)
{
    account_t acc;

    account_init(&acc);                 /* the object lives on the stack */
    account_deposit(&acc, 500);
    printf("%d ", account_withdraw(&acc, 800));
    printf("%d ", account_withdraw(&acc, 300));
    printf("balance %ld after %d operations\n", account_balance(&acc), acc.operations);
    return 0;
}
```

`const account_t *self` у функций, которые только читают, — обещание вызывающему и проверка для компилятора.

## Композиция

Объект может **состоять** из других (*composition*): у автомобиля есть двигатель, у отчёта — буфер текста. Части создаются вместе с целым, принадлежат только ему и уничтожаются вместе с ним. Снаружи о частях могут вообще не знать.

## Агрегация

Объект может **пользоваться** чужими объектами, не владея ими (*aggregation*): у команды есть игроки, у плейлиста — песни из общей библиотеки. Части живут сами по себе: их создали раньше, они переживут контейнер, а один и тот же игрок может быть в двух командах. Контейнер хранит **указатели** и никогда их не освобождает.

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int cylinders;
} engine_t;

typedef struct {
    const char *name;
} driver_t;

typedef struct {
    engine_t *engine;                   /* composition: the car owns it */
    driver_t *driver;                   /* aggregation: only borrowed */
} car_t;

static int car_init(car_t *self, int cylinders)
{
    self->engine = malloc(sizeof *self->engine);
    self->driver = NULL;
    if (self->engine == NULL) {
        return -1;
    }
    self->engine->cylinders = cylinders;
    return 0;
}

static void car_destroy(car_t *self)
{
    free(self->engine);                 /* the part dies with the whole */
    self->engine = NULL;
    self->driver = NULL;                /* the driver is not ours: just forget him */
}

int main(void)
{
    driver_t anna = { "Anna" };
    car_t car;

    if (car_init(&car, 4) != 0) {
        return 1;
    }
    car.driver = &anna;
    printf("%s drives a %d-cylinder car\n", car.driver->name, car.engine->cylinders);
    car_destroy(&car);
    printf("%s is still here\n", anna.name);
    return 0;
}
```

Как отличить, если не знаешь: спросите «может ли часть жить без целого?» Нет — композиция, целое создаёт и уничтожает. Да — агрегация, целое только хранит ссылку.

> [!WARNING]
> При агрегации контейнер может пережить того, на кого ссылается: игрока удалили, а указатель в команде остался. Либо удаляют сначала из всех контейнеров, либо используют счётчик ссылок (урок [Время жизни и владение](#/l/des-1-5)).

```quiz
? Зачем разделять выделение и создание объекта?
+ один init работает для объекта в куче, на стеке и внутри другого объекта
- так быстрее
- иначе нельзя вызвать free

? Когда функция объекта должна проверять входные данные?
+ до изменения полей, чтобы при отказе инвариант остался верным
- после изменения
- только в отладочной сборке

? Плейлист хранит песни из общей библиотеки. Что это?
+ агрегация: плейлист не освобождает песни
- композиция: плейлист освобождает песни
- наследование

? Что означает `const` у параметра self?
+ функция не меняет объект
- объект нельзя уничтожить
- объект лежит в постоянной памяти
```

## Упражнения

````task
id: des-ex-2-3
title: Упражнение D2-3. Склад с инвариантом
---
Объект «склад» хранит до 5 позиций: имя и количество. Инвариант: количества положительны, имена разные, позиции занимают начало массива без дыр.

- `void store_init(store_t *self)`;
- `store_status_t store_put(store_t *self, const char *name, int qty)` — `qty` ≤ 0 — `STORE_BAD`; есть такая позиция — добавить; нет — новая позиция, а если места нет — `STORE_FULL`;
- `store_status_t store_take(store_t *self, const char *name, int qty)` — `qty` ≤ 0 — `STORE_BAD`; нет позиции — `STORE_MISSING`; не хватает — `STORE_SHORT` (ничего не менять); стало 0 — позицию удалить, сдвинув остальные.

Ввод: `put имя число`, `take имя число`. После каждой команды `main` печатает результат и склад.
---starter
#include <stdio.h>
#include <string.h>

#define ITEMS 5

typedef enum { STORE_OK, STORE_BAD, STORE_FULL, STORE_MISSING, STORE_SHORT } store_status_t;

typedef struct {
    char name[ITEMS][16];
    int qty[ITEMS];
    int count;
} store_t;

void store_init(store_t *self)
{
}

store_status_t store_put(store_t *self, const char *name, int qty)
{
    return STORE_BAD;
}

store_status_t store_take(store_t *self, const char *name, int qty)
{
    return STORE_BAD;
}

static void store_print(const store_t *self)
{
    for (int i = 0; i < self->count; i++) {
        printf(" %s:%d", self->name[i], self->qty[i]);
    }
    printf("\n");
}

int main(void)
{
    static const char *const names[] = { "ok", "bad", "full", "missing", "short" };
    store_t s;
    char cmd[8], name[16];
    int qty;

    store_init(&s);
    while (scanf("%7s %15s %d", cmd, name, &qty) == 3) {
        store_status_t r = (strcmp(cmd, "put") == 0) ? store_put(&s, name, qty) : store_take(&s, name, qty);

        printf("%s %s %d: %-7s|", cmd, name, qty, names[r]);
        store_print(&s);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define ITEMS 5

typedef enum { STORE_OK, STORE_BAD, STORE_FULL, STORE_MISSING, STORE_SHORT } store_status_t;

typedef struct {
    char name[ITEMS][16];
    int qty[ITEMS];
    int count;
} store_t;

void store_init(store_t *self)
{
    self->count = 0;
}

static int store_find(const store_t *self, const char *name)
{
    for (int i = 0; i < self->count; i++) {
        if (strcmp(self->name[i], name) == 0) {
            return i;
        }
    }
    return -1;
}

store_status_t store_put(store_t *self, const char *name, int qty)
{
    if (qty <= 0) {
        return STORE_BAD;
    }
    int i = store_find(self, name);

    if (i >= 0) {
        self->qty[i] += qty;
        return STORE_OK;
    }
    if (self->count == ITEMS) {
        return STORE_FULL;
    }
    strncpy(self->name[self->count], name, 15);
    self->name[self->count][15] = '\0';
    self->qty[self->count] = qty;
    self->count++;
    return STORE_OK;
}

store_status_t store_take(store_t *self, const char *name, int qty)
{
    if (qty <= 0) {
        return STORE_BAD;
    }
    int i = store_find(self, name);

    if (i < 0) {
        return STORE_MISSING;
    }
    if (self->qty[i] < qty) {
        return STORE_SHORT;             /* refuse before changing anything */
    }
    self->qty[i] -= qty;
    if (self->qty[i] == 0) {
        for (int k = i; k + 1 < self->count; k++) {
            strcpy(self->name[k], self->name[k + 1]);
            self->qty[k] = self->qty[k + 1];
        }
        self->count--;
    }
    return STORE_OK;
}

static void store_print(const store_t *self)
{
    for (int i = 0; i < self->count; i++) {
        printf(" %s:%d", self->name[i], self->qty[i]);
    }
    printf("\n");
}

int main(void)
{
    static const char *const names[] = { "ok", "bad", "full", "missing", "short" };
    store_t s;
    char cmd[8], name[16];
    int qty;

    store_init(&s);
    while (scanf("%7s %15s %d", cmd, name, &qty) == 3) {
        store_status_t r = (strcmp(cmd, "put") == 0) ? store_put(&s, name, qty) : store_take(&s, name, qty);

        printf("%s %s %d: %-7s|", cmd, name, qty, names[r]);
        store_print(&s);
    }
    return 0;
}
---tests
stdin: put bolt 10 put nut 5 put bolt 3 take nut 6 take nut 5 take screw 1 put x 0 take bolt -1
stdout:
put bolt 10: ok     | bolt:10
put nut 5: ok     | bolt:10 nut:5
put bolt 3: ok     | bolt:13 nut:5
take nut 6: short  | bolt:13 nut:5
take nut 5: ok     | bolt:13
take screw 1: missing| bolt:13
put x 0: bad    | bolt:13
take bolt -1: bad    | bolt:13
===
stdin: put a 1 put b 1 put c 1 put d 1 put e 1 put f 1 take c 1 put f 2
stdout:
put a 1: ok     | a:1
put b 1: ok     | a:1 b:1
put c 1: ok     | a:1 b:1 c:1
put d 1: ok     | a:1 b:1 c:1 d:1
put e 1: ok     | a:1 b:1 c:1 d:1 e:1
put f 1: full   | a:1 b:1 c:1 d:1 e:1
take c 1: ok     | a:1 b:1 d:1 e:1
put f 2: ok     | a:1 b:1 d:1 e:1 f:2
---hint
Вспомогательная `store_find` возвращает номер позиции или −1. Все проверки — до изменения полей; при удалении сдвиньте хвост массива на одну позицию.
````

````task
id: des-ex-2-4
title: Упражнение D2-4. Владеет или пользуется
---
Библиотека **владеет** книгами (создаёт их в куче и освобождает), читатель **пользуется** взятыми книгами (хранит до 3 указателей). Счётчик `live_books` показывает, сколько книг сейчас в памяти.

- `book_t *library_add(library_t *lib, const char *title)` — создать книгу, хранить в библиотеке (до 8);
- `bool reader_borrow(reader_t *r, book_t *b)` — взять (не больше 3, одну книгу дважды нельзя, книга, которую взял кто-то, недоступна: поле `holder`);
- `void reader_return_all(reader_t *r)` — вернуть всё;
- `void library_destroy(library_t *lib)` — освободить все книги.

Читатели книги **не освобождают**. Ввод: `add название`, `take читатель номер_книги` (читателей два: 0 и 1), `back читатель`. В конце программа возвращает всё, уничтожает библиотеку и печатает счётчик.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct reader reader_t;

typedef struct {
    char title[24];
    reader_t *holder;                   /* NULL: on the shelf */
} book_t;

typedef struct {
    book_t *books[8];                   /* owned */
    int count;
} library_t;

struct reader {
    const char *name;
    book_t *borrowed[3];                /* not owned */
    int count;
};

static int live_books;

book_t *library_add(library_t *lib, const char *title)
{
    return NULL;
}

bool reader_borrow(reader_t *r, book_t *b)
{
    return false;
}

void reader_return_all(reader_t *r)
{
}

void library_destroy(library_t *lib)
{
}

static void reader_print(const reader_t *r)
{
    printf("  %s:", r->name);
    for (int i = 0; i < r->count; i++) {
        printf(" [%s]", r->borrowed[i]->title);
    }
    printf("\n");
}

int main(void)
{
    library_t lib = { { NULL }, 0 };
    reader_t readers[2] = { { "Ann", { NULL }, 0 }, { "Bob", { NULL }, 0 } };
    char cmd[8], title[24];
    int who, k;

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "add") == 0 && scanf("%23s", title) == 1) {
            printf("add %s: %s\n", title, library_add(&lib, title) != NULL ? "ok" : "no");
        } else if (strcmp(cmd, "take") == 0 && scanf("%d %d", &who, &k) == 2 && who >= 0 && who < 2) {
            bool ok = k >= 0 && k < lib.count && reader_borrow(&readers[who], lib.books[k]);

            printf("take %d %d: %s\n", who, k, ok ? "ok" : "no");
        } else if (strcmp(cmd, "back") == 0 && scanf("%d", &who) == 1 && who >= 0 && who < 2) {
            reader_return_all(&readers[who]);
            printf("back %d\n", who);
        }
    }
    reader_print(&readers[0]);
    reader_print(&readers[1]);
    reader_return_all(&readers[0]);
    reader_return_all(&readers[1]);
    printf("books in memory: %d\n", live_books);
    library_destroy(&lib);
    printf("after destroy: %d\n", live_books);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct reader reader_t;

typedef struct {
    char title[24];
    reader_t *holder;                   /* NULL: on the shelf */
} book_t;

typedef struct {
    book_t *books[8];                   /* owned */
    int count;
} library_t;

struct reader {
    const char *name;
    book_t *borrowed[3];                /* not owned */
    int count;
};

static int live_books;

book_t *library_add(library_t *lib, const char *title)
{
    book_t *b = NULL;

    if (lib->count < 8) {
        b = malloc(sizeof *b);
        if (b != NULL) {
            strncpy(b->title, title, sizeof b->title - 1);
            b->title[sizeof b->title - 1] = '\0';
            b->holder = NULL;
            lib->books[lib->count++] = b;
            live_books++;
        }
    }
    return b;
}

bool reader_borrow(reader_t *r, book_t *b)
{
    if (r->count == 3 || b->holder != NULL) {
        return false;                   /* also covers taking the same book twice */
    }
    b->holder = r;
    r->borrowed[r->count++] = b;
    return true;
}

void reader_return_all(reader_t *r)
{
    for (int i = 0; i < r->count; i++) {
        r->borrowed[i]->holder = NULL;  /* back on the shelf, not freed */
        r->borrowed[i] = NULL;
    }
    r->count = 0;
}

void library_destroy(library_t *lib)
{
    for (int i = 0; i < lib->count; i++) {
        free(lib->books[i]);
        lib->books[i] = NULL;
        live_books--;
    }
    lib->count = 0;
}

static void reader_print(const reader_t *r)
{
    printf("  %s:", r->name);
    for (int i = 0; i < r->count; i++) {
        printf(" [%s]", r->borrowed[i]->title);
    }
    printf("\n");
}

int main(void)
{
    library_t lib = { { NULL }, 0 };
    reader_t readers[2] = { { "Ann", { NULL }, 0 }, { "Bob", { NULL }, 0 } };
    char cmd[8], title[24];
    int who, k;

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "add") == 0 && scanf("%23s", title) == 1) {
            printf("add %s: %s\n", title, library_add(&lib, title) != NULL ? "ok" : "no");
        } else if (strcmp(cmd, "take") == 0 && scanf("%d %d", &who, &k) == 2 && who >= 0 && who < 2) {
            bool ok = k >= 0 && k < lib.count && reader_borrow(&readers[who], lib.books[k]);

            printf("take %d %d: %s\n", who, k, ok ? "ok" : "no");
        } else if (strcmp(cmd, "back") == 0 && scanf("%d", &who) == 1 && who >= 0 && who < 2) {
            reader_return_all(&readers[who]);
            printf("back %d\n", who);
        }
    }
    reader_print(&readers[0]);
    reader_print(&readers[1]);
    reader_return_all(&readers[0]);
    reader_return_all(&readers[1]);
    printf("books in memory: %d\n", live_books);
    library_destroy(&lib);
    printf("after destroy: %d\n", live_books);
    return 0;
}
---tests
stdin: add Dune add Emma add Ulysses add Odyssey take 0 0 take 1 0 take 0 0 take 1 1 take 0 2 take 0 3 back 1 take 0 1 take 1 3
stdout:
add Dune: ok
add Emma: ok
add Ulysses: ok
add Odyssey: ok
take 0 0: ok
take 1 0: no
take 0 0: no
take 1 1: ok
take 0 2: ok
take 0 3: ok
back 1
take 0 1: no
take 1 3: no
  Ann: [Dune] [Ulysses] [Odyssey]
  Bob:
books in memory: 4
after destroy: 0
===
stdin: add A take 0 5 back 0 take 1 0
stdout:
add A: ok
take 0 5: no
back 0
take 1 0: ok
  Ann:
  Bob: [A]
books in memory: 1
after destroy: 0
---hint
Поле `holder` у книги решает две проверки сразу: книга у кого-то другого и та же книга дважды. Возврат только обнуляет `holder` и указатели читателя — книги освобождает одна `library_destroy`.
````
