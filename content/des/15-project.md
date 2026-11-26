---
id: des-3-5
title: Проект целиком
summary: Как приёмы трека складываются в модуль — журнал от одной функции до уровней, получателей и буфера, порядок решений при проектировании модуля, сводная таблица приёмов. Три итоговые задачи — журнал, учётные записи и модуль по готовым тестам.
sources: Preschern C. «Fluent C» (2022), гл. 10 («Implementing Logging Functionality») и гл. 11 («Building a User Management System»); Grenning J. «Test Driven Development for Embedded C» (2011), гл. 11 («SOLID, Flexible, and Testable Designs»)
---

## Журнал шаг за шагом

Книга «Fluent C» заканчивается двумя историями, в которых модуль вырастает из нескольких строк, а на каждом шаге применяется один приём. Пройдём похожий путь для журнала.

1. **Одна функция.** `log_write(const char *text)` печатает строку. Модуль без состояния — проще не бывает.
2. **Уровни.** Не всё надо печатать всегда: появляется уровень сообщения и порог. Одна функция с параметром-уровнем (*function control*) лучше, чем `log_debug`, `log_info`, `log_error` — уровней может стать больше. Порог — глобальное состояние модуля: журнал в программе один.
3. **Формат.** Вызывающему удобно писать как в `printf`: функция с переменным числом аргументов (урок [Переменное число аргументов](#/l/varargs)) форматирует в **свой буфер** фиксированного размера через `vsnprintf` — без кучи и без переполнения.
4. **Куда писать.** Сегодня в консоль, завтра ещё и в файл, на плате — в UART. Модуль хранит список **получателей** — пар «функция и контекст» (*dynamic interface*, урок [Гибкий интерфейс](#/l/des-2-1)), у каждого свой порог.
5. **Ошибки самого журнала.** Журнал не должен ронять программу: длинное сообщение обрезается, полный список получателей — отказ в подписке. Возвращать коды ошибок из `log_write` бессмысленно: вызывающий ничего с ними не сделает (*return relevant errors*).
6. **Тесты.** Получатель-шпион в тесте записывает, что пришло, — и весь модуль проверяется без консоли.

```c
#include <stdio.h>
#include <stdarg.h>

typedef enum { LOG_DEBUG, LOG_INFO, LOG_WARN, LOG_ERROR } log_level_t;

static const char *const level_names[] = { "DEBUG", "INFO", "WARN", "ERROR" };
static log_level_t threshold = LOG_INFO;

static void log_set_level(log_level_t level)
{
    threshold = level;
}

static void log_write(log_level_t level, const char *tag, const char *fmt, ...)
{
    char text[40];                      /* a fixed buffer: long messages are cut, never overflow */
    va_list args;

    if (level < threshold) {
        return;
    }
    va_start(args, fmt);
    vsnprintf(text, sizeof text, fmt, args);
    va_end(args);
    printf("[%-5s] %s: %s\n", level_names[level], tag, text);
}

int main(void)
{
    log_write(LOG_DEBUG, "adc", "raw %d", 512);         /* below the threshold */
    log_write(LOG_INFO, "net", "connected to %s:%d", "10.0.0.7", 502);
    log_set_level(LOG_DEBUG);
    log_write(LOG_DEBUG, "adc", "raw %d", 513);
    log_write(LOG_ERROR, "flash", "verify failed at 0x%04X, retry %d of %d, giving up", 0x1F00, 3, 3);
    return 0;
}
```

Последнее сообщение не поместилось в 40 символов и обрезано — это решение, а не ошибка: журнал не имеет права выйти за буфер.

## Порядок решений

Когда проектируете модуль, полезно пройти вопросы по порядку — каждый из них был уроком этого трека:

1. **Что модуль обещает?** Заголовок с договором, минимум публичного (урок [Гибкий интерфейс](#/l/des-2-1)).
2. **Есть ли состояние, и сколько экземпляров?** Без состояния, одно на программу или экземпляры у вызывающего (урок [Время жизни и владение](#/l/des-1-5)).
3. **Где лежит память и кто её освобождает?** Стек, статическая, куча, пул; у каждого блока — владелец (урок [Где держать данные](#/l/des-1-3)).
4. **Как вернуть результат?** Значение, структура, буфер вызывающего (урок [Как вернуть данные](#/l/des-1-4)).
5. **Какие ошибки нужны вызывающему, а какие — журналу?** (уроки [Ошибки внутри функции](#/l/des-1-1) и [Как сообщить об ошибке](#/l/des-1-2)).
6. **Как пройти по элементам?** Курсор или обратный вызов (урок [Итераторы](#/l/des-2-4)).
7. **От кого модуль зависит и как подменить соседей в тесте?** (уроки [Варианты без #ifdef](#/l/des-3-2) и [Двойники](#/l/des-3-4)).

## Все приёмы трека

| Задача | Приём |
|---|---|
| функция длинная и делает много | разделить; сторожевые проверки в начале |
| несколько ресурсов в функции | очистка через `goto`; запись об очистке; создать/уничтожить |
| ошибка программиста | `assert`, остановка |
| ожидаемая ошибка | код состояния; только нужные вызывающему коды; подробности — в журнал |
| данные функции | сначала стек; статическая память для постоянного; куча с назначенным владельцем |
| много одинаковых блоков | пул |
| несколько результатов | структура или выходные параметры |
| текст переменной длины | буфер вызывающего с длиной как у `snprintf` |
| состояние модуля | экземпляр вызывающего; общий экземпляр со счётчиком ссылок |
| скрыть устройство | ручка (непрозрачный тип) |
| вызывать чужой код | указатель на функцию с контекстом |
| разные виды одного | таблица функций (полиморфизм) |
| обход контейнера | курсор; обратный вызов с остановкой |
| много потребителей события | наблюдатель |
| платформы и варианты | стандартная функция; примитив; слой абстракции; файл на вариант |
| уверенность в модуле | модульные тесты; двойники соседей |

Ни один приём не бесплатен: каждый решает одну проблему и приносит свои. Хороший код — не тот, где применены все приёмы, а тот, где каждый применён **по делу**.

```quiz
? Почему журнал форматирует сообщение в буфер фиксированного размера?
+ чтобы не зависеть от кучи и никогда не выйти за буфер
- так быстрее печать
- vsnprintf не умеет иначе

? Почему log_write не возвращает код ошибки?
+ вызывающий всё равно ничего не сделает с ошибкой журнала
- функции с ... не могут возвращать значение
- так требует стандарт

? Как проверить модуль журнала без консоли?
+ подключить получателя-шпиона, который запоминает сообщения
- перенаправить stdout в файл
- никак
```

## Итоговые задачи

````task
id: des-ex-3-9
title: Упражнение D3-9. Журнал с получателями
---
Напишите модуль журнала:

- `void log_set_level(int level)` — общий порог (уровни 0 DEBUG, 1 INFO, 2 WARN, 3 ERROR; в начале — 1);
- `bool log_attach(log_sink_fn fn, void *ctx, int min_level)` — до 3 получателей, у каждого свой порог; `false`, если места нет;
- `void log_write(int level, const char *tag, const char *fmt, ...)` — если уровень ниже общего порога, ничего; иначе сформировать строку `LEVEL tag: текст` в буфере на **32** байта (длинное обрезается) и отдать каждому получателю, чей порог не выше уровня.

Получатели и сценарий — в `main`; ввод: `level N` или `msg уровень тег слово число`.
---starter
#include <stdio.h>
#include <stdarg.h>
#include <stdbool.h>
#include <string.h>

typedef void (*log_sink_fn)(void *ctx, const char *line);

void log_set_level(int level) { (void)level; }
bool log_attach(log_sink_fn fn, void *ctx, int min_level) { (void)fn; (void)ctx; (void)min_level; return false; }
void log_write(int level, const char *tag, const char *fmt, ...) { (void)level; (void)tag; (void)fmt; }

/* ---- the scenario */
static void console(void *ctx, const char *line)
{
    printf("%s| %s\n", (const char *)ctx, line);
}

static void count_lines(void *ctx, const char *line)
{
    (void)line;
    ++*(int *)ctx;
}

int main(void)
{
    int errors = 0, n, level;
    char cmd[8], tag[16], word[64];

    /* One call per statement: the order of evaluating function arguments is unspecified. */
    bool a1 = log_attach(console, "con", 0);
    bool a2 = log_attach(console, "uart", 2);
    bool a3 = log_attach(count_lines, &errors, 3);
    bool a4 = log_attach(console, "extra", 0);

    printf("attach: %d %d %d %d\n", a1, a2, a3, a4);
    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "level") == 0 && scanf("%d", &level) == 1) {
            log_set_level(level);
        } else if (scanf("%d %15s %63s %d", &level, tag, word, &n) == 4) {
            log_write(level, tag, "%s %d", word, n);
        }
    }
    printf("errors counted: %d\n", errors);
    return 0;
}
---solution
#include <stdio.h>
#include <stdarg.h>
#include <stdbool.h>
#include <string.h>

typedef void (*log_sink_fn)(void *ctx, const char *line);

#define MAX_SINKS 3
#define LINE_SIZE 32

static const char *const level_names[] = { "DEBUG", "INFO", "WARN", "ERROR" };

static int threshold = 1;
static log_sink_fn sink_fn[MAX_SINKS];
static void *sink_ctx[MAX_SINKS];
static int sink_level[MAX_SINKS];
static int sinks;

void log_set_level(int level)
{
    threshold = level;
}

bool log_attach(log_sink_fn fn, void *ctx, int min_level)
{
    if (sinks == MAX_SINKS || fn == NULL) {
        return false;
    }
    sink_fn[sinks] = fn;
    sink_ctx[sinks] = ctx;
    sink_level[sinks] = min_level;
    sinks++;
    return true;
}

void log_write(int level, const char *tag, const char *fmt, ...)
{
    char line[LINE_SIZE];
    va_list args;
    int used;

    if (level < threshold || level < 0 || level > 3) {
        return;
    }
    used = snprintf(line, sizeof line, "%s %s: ", level_names[level], tag);
    if (used >= 0 && used < (int)sizeof line) {
        va_start(args, fmt);
        vsnprintf(line + used, sizeof line - (size_t)used, fmt, args);    /* cut, never overflow */
        va_end(args);
    }
    for (int i = 0; i < sinks; i++) {
        if (level >= sink_level[i]) {
            sink_fn[i](sink_ctx[i], line);
        }
    }
}

/* ---- the scenario */
static void console(void *ctx, const char *line)
{
    printf("%s| %s\n", (const char *)ctx, line);
}

static void count_lines(void *ctx, const char *line)
{
    (void)line;
    ++*(int *)ctx;
}

int main(void)
{
    int errors = 0, n, level;
    char cmd[8], tag[16], word[64];

    /* One call per statement: the order of evaluating function arguments is unspecified. */
    bool a1 = log_attach(console, "con", 0);
    bool a2 = log_attach(console, "uart", 2);
    bool a3 = log_attach(count_lines, &errors, 3);
    bool a4 = log_attach(console, "extra", 0);

    printf("attach: %d %d %d %d\n", a1, a2, a3, a4);
    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "level") == 0 && scanf("%d", &level) == 1) {
            log_set_level(level);
        } else if (scanf("%d %15s %63s %d", &level, tag, word, &n) == 4) {
            log_write(level, tag, "%s %d", word, n);
        }
    }
    printf("errors counted: %d\n", errors);
    return 0;
}
---tests
stdin: msg 0 adc raw 512\nmsg 1 net up 1\nmsg 2 pump dry 3\nmsg 3 flash verify_failed_at_block 7\nlevel 0\nmsg 0 adc raw 513\nlevel 3\nmsg 2 pump dry 4\nmsg 3 net down 2
stdout:
attach: 1 1 1 0
con| INFO net: up 1
con| WARN pump: dry 3
uart| WARN pump: dry 3
con| ERROR flash: verify_failed_at_b
uart| ERROR flash: verify_failed_at_b
con| DEBUG adc: raw 513
con| ERROR net: down 2
uart| ERROR net: down 2
errors counted: 2
---hint
Сначала напечатайте в буфер `LEVEL tag: `, потом допишите текст с `vsnprintf` в остаток буфера. Аргументы функции с `...` достаются через `va_list`, `va_start` и `va_end`.
````

````task
id: des-ex-3-10
title: Упражнение D3-10. Учётные записи
---
Модуль хранит до 5 пользователей **в алфавитном порядке**. Напишите:

- `user_status_t users_add(const char *name, bool admin)` — имя: 3…12 символов, латинские буквы и цифры, первая — буква; иначе `USER_BAD_NAME`. Такое имя есть — `USER_EXISTS`; мест нет — `USER_FULL`;
- `user_status_t users_remove(const char *name)` — `USER_NOT_FOUND`, если нет;
- `const user_t *users_find(const char *name)` — указатель или `NULL`;
- `void users_for_each(user_fn fn, void *ctx)` — по алфавиту, пока `fn` возвращает `true`.

Команды и печать — в `main`.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include <stdbool.h>

typedef enum { USER_OK, USER_BAD_NAME, USER_EXISTS, USER_FULL, USER_NOT_FOUND } user_status_t;

typedef struct {
    char name[13];
    bool admin;
} user_t;

typedef bool (*user_fn)(void *ctx, const user_t *u);

user_status_t users_add(const char *name, bool admin) { (void)name; (void)admin; return USER_FULL; }
user_status_t users_remove(const char *name) { (void)name; return USER_NOT_FOUND; }
const user_t *users_find(const char *name) { (void)name; return NULL; }
void users_for_each(user_fn fn, void *ctx) { (void)fn; (void)ctx; }

/* ---- the program */
static bool print_user(void *ctx, const user_t *u)
{
    (void)ctx;
    printf(" %s%s", u->name, u->admin ? "*" : "");
    return true;
}

static bool first_admin(void *ctx, const user_t *u)
{
    if (u->admin) {
        *(const user_t **)ctx = u;
        return false;                   /* found: stop */
    }
    return true;
}

int main(void)
{
    static const char *const names[] = { "ok", "bad name", "exists", "full", "not found" };
    char cmd[8], name[64];
    int admin;

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "add") == 0 && scanf("%63s %d", name, &admin) == 2) {
            printf("add %s: %s\n", name, names[users_add(name, admin != 0)]);
        } else if (strcmp(cmd, "del") == 0 && scanf("%63s", name) == 1) {
            printf("del %s: %s\n", name, names[users_remove(name)]);
        } else if (strcmp(cmd, "find") == 0 && scanf("%63s", name) == 1) {
            const user_t *u = users_find(name);

            printf("find %s: %s\n", name, u == NULL ? "no" : (u->admin ? "admin" : "user"));
        } else if (strcmp(cmd, "list") == 0) {
            const user_t *a = NULL;

            printf("list:");
            users_for_each(print_user, NULL);
            users_for_each(first_admin, &a);
            printf(" | first admin: %s\n", a == NULL ? "-" : a->name);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include <stdbool.h>

typedef enum { USER_OK, USER_BAD_NAME, USER_EXISTS, USER_FULL, USER_NOT_FOUND } user_status_t;

typedef struct {
    char name[13];
    bool admin;
} user_t;

typedef bool (*user_fn)(void *ctx, const user_t *u);

#define MAX_USERS 5

static user_t users[MAX_USERS];         /* sorted by name, no holes */
static int count;

static bool name_ok(const char *name)
{
    size_t len = strlen(name);

    if (len < 3 || len > 12 || !isalpha((unsigned char)name[0])) {
        return false;
    }
    for (size_t i = 0; i < len; i++) {
        if (!isalnum((unsigned char)name[i])) {
            return false;
        }
    }
    return true;
}

/* The index of the user or -1. */
static int index_of(const char *name)
{
    for (int i = 0; i < count; i++) {
        if (strcmp(users[i].name, name) == 0) {
            return i;
        }
    }
    return -1;
}

user_status_t users_add(const char *name, bool admin)
{
    if (!name_ok(name)) {
        return USER_BAD_NAME;
    }
    if (index_of(name) >= 0) {
        return USER_EXISTS;
    }
    if (count == MAX_USERS) {
        return USER_FULL;
    }
    int at = count;

    while (at > 0 && strcmp(users[at - 1].name, name) > 0) {
        users[at] = users[at - 1];      /* shift to keep the order */
        at--;
    }
    strcpy(users[at].name, name);
    users[at].admin = admin;
    count++;
    return USER_OK;
}

user_status_t users_remove(const char *name)
{
    int i = index_of(name);

    if (i < 0) {
        return USER_NOT_FOUND;
    }
    for (; i + 1 < count; i++) {
        users[i] = users[i + 1];
    }
    count--;
    return USER_OK;
}

const user_t *users_find(const char *name)
{
    int i = index_of(name);

    return (i < 0) ? NULL : &users[i];
}

void users_for_each(user_fn fn, void *ctx)
{
    for (int i = 0; i < count && fn(ctx, &users[i]); i++) {
        /* fn does the work */
    }
}

/* ---- the program */
static bool print_user(void *ctx, const user_t *u)
{
    (void)ctx;
    printf(" %s%s", u->name, u->admin ? "*" : "");
    return true;
}

static bool first_admin(void *ctx, const user_t *u)
{
    if (u->admin) {
        *(const user_t **)ctx = u;
        return false;                   /* found: stop */
    }
    return true;
}

int main(void)
{
    static const char *const names[] = { "ok", "bad name", "exists", "full", "not found" };
    char cmd[8], name[64];
    int admin;

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "add") == 0 && scanf("%63s %d", name, &admin) == 2) {
            printf("add %s: %s\n", name, names[users_add(name, admin != 0)]);
        } else if (strcmp(cmd, "del") == 0 && scanf("%63s", name) == 1) {
            printf("del %s: %s\n", name, names[users_remove(name)]);
        } else if (strcmp(cmd, "find") == 0 && scanf("%63s", name) == 1) {
            const user_t *u = users_find(name);

            printf("find %s: %s\n", name, u == NULL ? "no" : (u->admin ? "admin" : "user"));
        } else if (strcmp(cmd, "list") == 0) {
            const user_t *a = NULL;

            printf("list:");
            users_for_each(print_user, NULL);
            users_for_each(first_admin, &a);
            printf(" | first admin: %s\n", a == NULL ? "-" : a->name);
        }
    }
    return 0;
}
---tests
stdin: add maria 0 add bob 1 add al 0 add 7up 0 add zed_1 0 add carl 1 add bob 0 list find carl find dan add dan 0 add eve 0 add fred 0 list del bob del bob list
stdout:
add maria: ok
add bob: ok
add al: bad name
add 7up: bad name
add zed_1: bad name
add carl: ok
add bob: exists
list: bob* carl* maria | first admin: bob
find carl: admin
find dan: no
add dan: ok
add eve: ok
add fred: full
list: bob* carl* dan eve maria | first admin: bob
del bob: ok
del bob: not found
list: carl* dan eve maria | first admin: carl
---hint
Держите массив упорядоченным при вставке: сдвигайте вправо всех, кто больше нового имени, — как в сортировке вставками. Обход с обратным вызовом останавливается, когда функция вернула `false`.
````

````task
id: des-ex-3-11
title: Упражнение D3-11. Модуль по готовым тестам
---
Тесты написаны раньше модуля. Напишите хранилище настроек «ключ — число», экземпляр вызывающего на 4 ключа:

- ключ — от 1 до 15 символов, только строчные латинские буквы и `_`;
- `store_init`, `store_set` (новое или замена; `STORE_BAD_KEY`, `STORE_FULL`), `store_get` (`STORE_NO_KEY`, значение при этом не меняется), `store_remove` (`STORE_NO_KEY`), `store_count`;
- `store_each(s, fn, ctx)` — обойти в порядке **добавления** (замена значения порядок не меняет, удаление сдвигает остальных).

Тесты в `main` не меняйте; когда всё готово, они печатают только итог.
---starter
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

typedef enum { STORE_OK, STORE_BAD_KEY, STORE_FULL, STORE_NO_KEY } store_status_t;

typedef struct {
    int dummy;                          /* replace with your fields */
} store_t;

typedef void (*store_fn)(void *ctx, const char *key, int value);

void store_init(store_t *s) { (void)s; }
store_status_t store_set(store_t *s, const char *key, int value) { (void)s; (void)key; (void)value; return STORE_FULL; }
store_status_t store_get(const store_t *s, const char *key, int *value) { (void)s; (void)key; (void)value; return STORE_NO_KEY; }
store_status_t store_remove(store_t *s, const char *key) { (void)s; (void)key; return STORE_NO_KEY; }
int store_count(const store_t *s) { (void)s; return 0; }
void store_each(const store_t *s, store_fn fn, void *ctx) { (void)s; (void)fn; (void)ctx; }

/* ---- the tests: do not change */
static int run, failed, cur;
static const char *name;
#define CHECK(c) do { if (!(c)) { printf("  FAIL %s: %s\n", name, #c); cur = 1; } } while (0)
#define RUN(t) do { name = #t; cur = 0; t(); run++; failed += cur; } while (0)

static void join(void *ctx, const char *key, int value)
{
    char *out = ctx;

    sprintf(out + strlen(out), "%s=%d;", key, value);
}

static void test_empty(void) { store_t s; int v = 7; store_init(&s); CHECK(store_count(&s) == 0); CHECK(store_get(&s, "a", &v) == STORE_NO_KEY); CHECK(v == 7); }
static void test_set_get(void) { store_t s; int v = 0; store_init(&s); CHECK(store_set(&s, "speed", 40) == STORE_OK); CHECK(store_get(&s, "speed", &v) == STORE_OK); CHECK(v == 40); }
static void test_replace_keeps_count(void) { store_t s; int v = 0; store_init(&s); store_set(&s, "speed", 40); CHECK(store_set(&s, "speed", 55) == STORE_OK); CHECK(store_count(&s) == 1); store_get(&s, "speed", &v); CHECK(v == 55); }
static void test_bad_keys(void) { store_t s; store_init(&s); CHECK(store_set(&s, "", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "Speed", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "max-temp", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "a_very_long_key_x", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "max_temp", 1) == STORE_OK); CHECK(store_count(&s) == 1); }
static void test_full(void) { store_t s; store_init(&s); store_set(&s, "a", 1); store_set(&s, "b", 2); store_set(&s, "c", 3); store_set(&s, "d", 4); CHECK(store_set(&s, "e", 5) == STORE_FULL); CHECK(store_set(&s, "a", 9) == STORE_OK); }
static void test_remove(void) { store_t s; int v = 0; store_init(&s); store_set(&s, "a", 1); store_set(&s, "b", 2); CHECK(store_remove(&s, "a") == STORE_OK); CHECK(store_remove(&s, "a") == STORE_NO_KEY); CHECK(store_count(&s) == 1); CHECK(store_get(&s, "b", &v) == STORE_OK && v == 2); }
static void test_each_in_order(void) { store_t s; char out[64] = ""; store_init(&s); store_set(&s, "z", 1); store_set(&s, "m", 2); store_set(&s, "a", 3); store_set(&s, "z", 4); store_remove(&s, "m"); store_each(&s, join, out); CHECK(strcmp(out, "z=4;a=3;") == 0); }
static void test_two_stores(void) { store_t a, b; int v = 0; store_init(&a); store_init(&b); store_set(&a, "k", 1); CHECK(store_get(&b, "k", &v) == STORE_NO_KEY); }

int main(void)
{
    RUN(test_empty);
    RUN(test_set_get);
    RUN(test_replace_keeps_count);
    RUN(test_bad_keys);
    RUN(test_full);
    RUN(test_remove);
    RUN(test_each_in_order);
    RUN(test_two_stores);
    printf("%d tests, %d failed\n", run, failed);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

typedef enum { STORE_OK, STORE_BAD_KEY, STORE_FULL, STORE_NO_KEY } store_status_t;

#define STORE_KEYS 4
#define KEY_MAX    15

typedef struct {
    char key[STORE_KEYS][KEY_MAX + 1];  /* in the order of adding, no holes */
    int value[STORE_KEYS];
    int count;
} store_t;

typedef void (*store_fn)(void *ctx, const char *key, int value);

static bool key_ok(const char *key)
{
    size_t len = strlen(key);

    if (len < 1 || len > KEY_MAX) {
        return false;
    }
    for (size_t i = 0; i < len; i++) {
        if (!((key[i] >= 'a' && key[i] <= 'z') || key[i] == '_')) {
            return false;
        }
    }
    return true;
}

static int store_find(const store_t *s, const char *key)
{
    for (int i = 0; i < s->count; i++) {
        if (strcmp(s->key[i], key) == 0) {
            return i;
        }
    }
    return -1;
}

void store_init(store_t *s)
{
    s->count = 0;
}

store_status_t store_set(store_t *s, const char *key, int value)
{
    if (!key_ok(key)) {
        return STORE_BAD_KEY;
    }
    int i = store_find(s, key);

    if (i < 0) {
        if (s->count == STORE_KEYS) {
            return STORE_FULL;
        }
        i = s->count++;
        strcpy(s->key[i], key);
    }
    s->value[i] = value;
    return STORE_OK;
}

store_status_t store_get(const store_t *s, const char *key, int *value)
{
    int i = store_find(s, key);

    if (i < 0) {
        return STORE_NO_KEY;
    }
    *value = s->value[i];
    return STORE_OK;
}

store_status_t store_remove(store_t *s, const char *key)
{
    int i = store_find(s, key);

    if (i < 0) {
        return STORE_NO_KEY;
    }
    for (; i + 1 < s->count; i++) {
        strcpy(s->key[i], s->key[i + 1]);
        s->value[i] = s->value[i + 1];
    }
    s->count--;
    return STORE_OK;
}

int store_count(const store_t *s)
{
    return s->count;
}

void store_each(const store_t *s, store_fn fn, void *ctx)
{
    for (int i = 0; i < s->count; i++) {
        fn(ctx, s->key[i], s->value[i]);
    }
}

/* ---- the tests: do not change */
static int run, failed, cur;
static const char *name;
#define CHECK(c) do { if (!(c)) { printf("  FAIL %s: %s\n", name, #c); cur = 1; } } while (0)
#define RUN(t) do { name = #t; cur = 0; t(); run++; failed += cur; } while (0)

static void join(void *ctx, const char *key, int value)
{
    char *out = ctx;

    sprintf(out + strlen(out), "%s=%d;", key, value);
}

static void test_empty(void) { store_t s; int v = 7; store_init(&s); CHECK(store_count(&s) == 0); CHECK(store_get(&s, "a", &v) == STORE_NO_KEY); CHECK(v == 7); }
static void test_set_get(void) { store_t s; int v = 0; store_init(&s); CHECK(store_set(&s, "speed", 40) == STORE_OK); CHECK(store_get(&s, "speed", &v) == STORE_OK); CHECK(v == 40); }
static void test_replace_keeps_count(void) { store_t s; int v = 0; store_init(&s); store_set(&s, "speed", 40); CHECK(store_set(&s, "speed", 55) == STORE_OK); CHECK(store_count(&s) == 1); store_get(&s, "speed", &v); CHECK(v == 55); }
static void test_bad_keys(void) { store_t s; store_init(&s); CHECK(store_set(&s, "", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "Speed", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "max-temp", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "a_very_long_key_x", 1) == STORE_BAD_KEY); CHECK(store_set(&s, "max_temp", 1) == STORE_OK); CHECK(store_count(&s) == 1); }
static void test_full(void) { store_t s; store_init(&s); store_set(&s, "a", 1); store_set(&s, "b", 2); store_set(&s, "c", 3); store_set(&s, "d", 4); CHECK(store_set(&s, "e", 5) == STORE_FULL); CHECK(store_set(&s, "a", 9) == STORE_OK); }
static void test_remove(void) { store_t s; int v = 0; store_init(&s); store_set(&s, "a", 1); store_set(&s, "b", 2); CHECK(store_remove(&s, "a") == STORE_OK); CHECK(store_remove(&s, "a") == STORE_NO_KEY); CHECK(store_count(&s) == 1); CHECK(store_get(&s, "b", &v) == STORE_OK && v == 2); }
static void test_each_in_order(void) { store_t s; char out[64] = ""; store_init(&s); store_set(&s, "z", 1); store_set(&s, "m", 2); store_set(&s, "a", 3); store_set(&s, "z", 4); store_remove(&s, "m"); store_each(&s, join, out); CHECK(strcmp(out, "z=4;a=3;") == 0); }
static void test_two_stores(void) { store_t a, b; int v = 0; store_init(&a); store_init(&b); store_set(&a, "k", 1); CHECK(store_get(&b, "k", &v) == STORE_NO_KEY); }

int main(void)
{
    RUN(test_empty);
    RUN(test_set_get);
    RUN(test_replace_keeps_count);
    RUN(test_bad_keys);
    RUN(test_full);
    RUN(test_remove);
    RUN(test_each_in_order);
    RUN(test_two_stores);
    printf("%d tests, %d failed\n", run, failed);
    return 0;
}
---rules
forbid /(^|\n)static\s+store_t\b/ Хранилище — экземпляр вызывающего, а не глобальная переменная.
---tests
stdin: 
stdout:
8 tests, 0 failed
---hint
Структура: массив ключей, массив значений и число записей, без дыр. Порядок добавления сохраняется сам, если новые записи идут в конец, а удаление сдвигает хвост.
````
