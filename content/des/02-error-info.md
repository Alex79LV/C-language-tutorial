---
id: des-1-2
title: Как сообщить об ошибке
summary: Код состояния как возвращаемое значение, перечисление кодов и таблица их имён, какие ошибки нужны вызывающему, особые возвращаемые значения, errno, разные каналы для вызывающего и для разработчика, журнал ошибок.
sources: Preschern C. «Fluent C» (2022), гл. 2 («Returning Error Information»: Return Status Codes, Return Relevant Errors, Special Return Values, Log Errors); Seacord R. «Effective C», 2nd ed. (2025), гл. 9 (обработка ошибок)
---

## Три способа

У функции Си один канал наружу — возвращаемое значение, плюс параметры-указатели. Ошибку передают так:

| Способ | Пример | Хорошо | Плохо |
|---|---|---|---|
| код состояния | `status = cfg_load(&cfg)` | видно все исходы | результат — через указатель |
| особое значение | `fopen` → `NULL`, `getchar` → `EOF` | вызывать просто | одно значение на все беды |
| глобальная переменная | `errno` | не мешает результату | легко прочитать старое значение |

## Коды состояния

Перечисление делает исходы явными, а `switch` без `default` даёт предупреждение компилятора, если забыли какой-то случай (`-Wall` включает `-Wswitch`):

```c
#include <stdio.h>
#include <ctype.h>

typedef enum {
    DATE_OK,
    DATE_FORMAT,                        /* not dd.mm */
    DATE_DAY,                           /* the day does not exist */
    DATE_MONTH
} date_status_t;

static date_status_t parse_date(const char *s, int *day, int *month)
{
    static const int days[12] = { 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 };
    int d, m;

    if (!isdigit((unsigned char)s[0]) || !isdigit((unsigned char)s[1]) || s[2] != '.' ||
        !isdigit((unsigned char)s[3]) || !isdigit((unsigned char)s[4]) || s[5] != '\0') {
        return DATE_FORMAT;
    }
    d = (s[0] - '0') * 10 + (s[1] - '0');
    m = (s[3] - '0') * 10 + (s[4] - '0');
    if (m < 1 || m > 12) {
        return DATE_MONTH;
    }
    if (d < 1 || d > days[m - 1]) {
        return DATE_DAY;
    }
    *day = d;
    *month = m;
    return DATE_OK;
}

int main(void)
{
    const char *inputs[] = { "08.03", "31.04", "1.5", "12.13" };
    int d = 0, m = 0;

    for (int i = 0; i < 4; i++) {
        switch (parse_date(inputs[i], &d, &m)) {
        case DATE_OK:     printf("%s: day %d of month %d\n", inputs[i], d, m); break;
        case DATE_FORMAT: printf("%s: write it as dd.mm\n", inputs[i]); break;
        case DATE_DAY:    printf("%s: no such day\n", inputs[i]); break;
        case DATE_MONTH:  printf("%s: no such month\n", inputs[i]); break;
        }
    }
    return 0;
}
```

Договор, который соблюдают все функции модуля: при ошибке выходные параметры **не меняются** (или явно сказано, что в них). Иначе вызывающий не знает, можно ли верить `*day`.

## Имена кодов

Для журнала и отладки нужны имена кодов. Чтобы список кодов и список имён не разошлись, их делают из **одного** макроса-списка (урок [Операции # и ##](#/l/macro-tricks)):

```c
#include <stdio.h>

#define NET_ERRORS(X) \
    X(NET_OK)         \
    X(NET_NO_LINK)    \
    X(NET_TIMEOUT)    \
    X(NET_REFUSED)

#define AS_ENUM(name) name,
#define AS_TEXT(name) #name,

typedef enum { NET_ERRORS(AS_ENUM) NET_COUNT } net_status_t;

static const char *net_name(net_status_t s)
{
    static const char *const names[] = { NET_ERRORS(AS_TEXT) };

    return ((unsigned)s < NET_COUNT) ? names[s] : "NET_?";
}

int main(void)
{
    for (int s = 0; s <= NET_COUNT; s++) {
        printf("%d %s\n", s, net_name((net_status_t)s));
    }
    return 0;
}
```

Добавили код в список — имя появилось само.

## Только нужные ошибки

Хочется вернуть вызывающему всё, что известно: «шина занята», «нет подтверждения», «ошибка CRC в блоке 3»… Но каждый код — это ветка в **чужом** коде, которую надо написать и проверить. Правило (*return relevant errors*): возвращать различие, только если вызывающий **поступит по-разному**. Если на «нет файла» и «нет прав» он в любом случае скажет пользователю «не удалось открыть настройки», ему нужен один код.

Подробности при этом не теряются — они идут **разработчику** другим каналом.

## Особые значения

Если функция естественно возвращает результат, ошибку можно закодировать значением, которое результатом быть не может: `-1` для индекса, `NULL` для указателя, `EOF` для символа (*special return values*). Так устроена большая часть стандартной библиотеки.

```c norun
int index_of(const int a[], int n, int value);    /* -1: not found */
char *find_user(const char *name);                /* NULL: no such user */
```

Опасность — особое значение, совпадающее с настоящим. Классика — `getchar` в переменную `char`: символ 0xFF превращается в `-1` и неотличим от `EOF`. Другой пример — `atoi`: она возвращает 0 и для `"0"`, и для `"abc"`, поэтому для проверки ввода её не используют (урок [Числа из строк](#/l/string-numbers)).

## errno

Стандартная библиотека сообщает подробности через глобальную `errno`. Правила работы с ней:

1. Перед вызовом **обнулить**: функция может не трогать `errno` при успехе.
2. Смотреть **сразу** после вызова: следующий вызов (даже `printf`) может её изменить.
3. Смотреть, только если функция сама сообщила об ошибке особым значением.

```c
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(void)
{
    const char *inputs[] = { "123", "99999999999999999999", "12abc" };

    for (int i = 0; i < 3; i++) {
        char *end;

        errno = 0;
        long v = strtol(inputs[i], &end, 10);

        if (errno == ERANGE) {
            printf("%s: out of range\n", inputs[i]);
        } else if (*end != '\0') {
            printf("%s: junk after the number\n", inputs[i]);
        } else {
            printf("%s: %ld\n", inputs[i], v);
        }
    }
    return 0;
}
```

В своих модулях `errno` не подражают: глобальное состояние плохо сочетается с прерываниями и потоками, а вызывающий о нём забывает.

## Журнал

Разработчику нужно знать, **где** и **почему** случилась ошибка; вызывающему — **что делать**. Поэтому подробности пишут в журнал (*log errors*), а наверх идёт короткий код:

```c
#include <stdio.h>

typedef enum { STORE_OK, STORE_FAILED } store_status_t;

/* The developer's channel: in a device this goes to a ring buffer or a serial port. */
#define LOG_ERROR(...) (fprintf(stderr, "%s: ", __func__), fprintf(stderr, __VA_ARGS__), fputc('\n', stderr))

static int flash_write(int address)
{
    return (address % 7 == 0) ? -3 : 0;      /* -3: verify failed */
}

static store_status_t store_value(int address)
{
    int rc = flash_write(address);

    if (rc != 0) {
        LOG_ERROR("flash_write(%d) returned %d", address, rc);
        return STORE_FAILED;                 /* the caller only needs this */
    }
    return STORE_OK;
}

int main(void)
{
    for (int a = 12; a <= 14; a++) {
        printf("address %d: %s\n", a, store_value(a) == STORE_OK ? "saved" : "not saved");
    }
    return 0;
}
```

Сообщение журнала уходит в `stderr` — его видно в окне вывода, но он не смешивается с результатами программы.

```quiz
? Когда вызывающему стоит возвращать два разных кода вместо одного?
+ когда он поступит в этих случаях по-разному
- всегда, чем подробнее, тем лучше
- никогда, хватит одного кода

? Почему `getchar` нельзя сохранять в `char`?
+ символ 0xFF станет неотличим от EOF
- getchar возвращает строку
- char слишком велик

? Когда нужно обнулять errno?
+ перед вызовом функции
- после вызова
- никогда

? Зачем список кодов и список их имён делают из одного макроса?
+ чтобы они не разошлись при добавлении кода
- так быстрее работает программа
- иначе enum не скомпилируется
```

## Упражнения

````task
id: des-ex-1-3
title: Упражнение D1-3. Номер порта
---
Напишите `port_status_t parse_port(const char *s, int *port)`:

- пустая строка — `PORT_EMPTY`;
- есть что-то, кроме цифр, — `PORT_NOT_NUMBER`;
- число вне 1…65535 (в том числе очень длинное) — `PORT_RANGE`;
- иначе записать число в `*port` и вернуть `PORT_OK`.

При ошибке `*port` не менять. Имена кодов печатает готовая `port_name`, коды и имена сделаны из одного списка. Ввод — строки (возможно, пустые).
---starter
#include <stdio.h>
#include <string.h>

#define PORT_STATUSES(X) X(PORT_OK) X(PORT_EMPTY) X(PORT_NOT_NUMBER) X(PORT_RANGE)
#define AS_ENUM(n) n,
#define AS_TEXT(n) #n,

typedef enum { PORT_STATUSES(AS_ENUM) } port_status_t;

static const char *port_name(port_status_t s)
{
    static const char *const names[] = { PORT_STATUSES(AS_TEXT) };

    return names[s];
}

port_status_t parse_port(const char *s, int *port)
{
    return PORT_EMPTY;
}

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int port = -1;

        line[strcspn(line, "\n")] = '\0';
        port_status_t s = parse_port(line, &port);

        printf("[%s] %s %d\n", line, port_name(s), port);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define PORT_STATUSES(X) X(PORT_OK) X(PORT_EMPTY) X(PORT_NOT_NUMBER) X(PORT_RANGE)
#define AS_ENUM(n) n,
#define AS_TEXT(n) #n,

typedef enum { PORT_STATUSES(AS_ENUM) } port_status_t;

static const char *port_name(port_status_t s)
{
    static const char *const names[] = { PORT_STATUSES(AS_TEXT) };

    return names[s];
}

port_status_t parse_port(const char *s, int *port)
{
    long value = 0;

    if (s[0] == '\0') {
        return PORT_EMPTY;
    }
    for (const char *p = s; *p != '\0'; p++) {
        if (*p < '0' || *p > '9') {
            return PORT_NOT_NUMBER;
        }
    }
    for (const char *p = s; *p != '\0'; p++) {
        value = value * 10 + (*p - '0');
        if (value > 65535) {
            return PORT_RANGE;          /* stop before it can overflow */
        }
    }
    if (value < 1) {
        return PORT_RANGE;
    }
    *port = (int)value;
    return PORT_OK;
}

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int port = -1;

        line[strcspn(line, "\n")] = '\0';
        port_status_t s = parse_port(line, &port);

        printf("[%s] %s %d\n", line, port_name(s), port);
    }
    return 0;
}
---tests
stdin: 8080\n\n80a\n0\n65535\n65536\n123456789012345678901234567890
stdout:
[8080] PORT_OK 8080
[] PORT_EMPTY -1
[80a] PORT_NOT_NUMBER -1
[0] PORT_RANGE -1
[65535] PORT_OK 65535
[65536] PORT_RANGE -1
[123456789012345678901234567890] PORT_RANGE -1
===
stdin: -1\n00022
stdout:
[-1] PORT_NOT_NUMBER -1
[00022] PORT_OK 22
---hint
Сначала проверьте, что все символы — цифры, потом считайте значение и выходите, как только оно превысило 65535: длинное число не успеет переполнить `long`.
````

````task
id: des-ex-1-4
title: Упражнение D1-4. Нужные ошибки и журнал
---
Нижний уровень `storage_read(id, &value)` возвращает много кодов: `ST_OK`, `ST_BUSY`, `ST_TIMEOUT`, `ST_NOT_FOUND`, `ST_CRC`, `ST_PROTECTED` (ответы берутся из ввода).

Напишите `settings_status_t settings_get(int id, int *value)` — вызывающему нужно лишь три исхода:

- `ST_OK` — `SET_OK`, значение из хранилища;
- `ST_BUSY` или `ST_TIMEOUT` — `SET_RETRY`, значение не трогать;
- остальное — `SET_DEFAULT`, значение 100 (настройка по умолчанию).

Каждый исход, кроме `ST_OK`, записать в журнал: `log_error(id, code)` (функция готова).

Ввод: пары `номер_настройки код [значение]` — значение есть только у кода `OK`.
---starter
#include <stdio.h>
#include <string.h>

typedef enum { ST_OK, ST_BUSY, ST_TIMEOUT, ST_NOT_FOUND, ST_CRC, ST_PROTECTED } storage_status_t;
typedef enum { SET_OK, SET_RETRY, SET_DEFAULT } settings_status_t;

static const char *const st_names[] = { "OK", "BUSY", "TIMEOUT", "NOT_FOUND", "CRC", "PROTECTED" };

/* The fake storage: the answer comes from the input. */
static storage_status_t storage_read(int id, int *value)
{
    char word[16];
    storage_status_t s = ST_TIMEOUT;

    (void)id;
    if (scanf("%15s", word) == 1) {
        for (int i = 0; i < 6; i++) {
            if (strcmp(word, st_names[i]) == 0) {
                s = (storage_status_t)i;
            }
        }
        if (s == ST_OK && scanf("%d", value) != 1) {
            s = ST_TIMEOUT;
        }
    }
    return s;
}

/* The developer's channel. */
static void log_error(int id, storage_status_t code)
{
    printf("  log: setting %d: %s\n", id, st_names[code]);
}

settings_status_t settings_get(int id, int *value)
{
    return SET_DEFAULT;
}

int main(void)
{
    static const char *const names[] = { "ok", "retry", "default" };
    int id;

    while (scanf("%d", &id) == 1) {
        int value = -1;
        settings_status_t s = settings_get(id, &value);

        printf("setting %d: %s %d\n", id, names[s], value);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef enum { ST_OK, ST_BUSY, ST_TIMEOUT, ST_NOT_FOUND, ST_CRC, ST_PROTECTED } storage_status_t;
typedef enum { SET_OK, SET_RETRY, SET_DEFAULT } settings_status_t;

static const char *const st_names[] = { "OK", "BUSY", "TIMEOUT", "NOT_FOUND", "CRC", "PROTECTED" };

/* The fake storage: the answer comes from the input. */
static storage_status_t storage_read(int id, int *value)
{
    char word[16];
    storage_status_t s = ST_TIMEOUT;

    (void)id;
    if (scanf("%15s", word) == 1) {
        for (int i = 0; i < 6; i++) {
            if (strcmp(word, st_names[i]) == 0) {
                s = (storage_status_t)i;
            }
        }
        if (s == ST_OK && scanf("%d", value) != 1) {
            s = ST_TIMEOUT;
        }
    }
    return s;
}

/* The developer's channel. */
static void log_error(int id, storage_status_t code)
{
    printf("  log: setting %d: %s\n", id, st_names[code]);
}

#define DEFAULT_VALUE 100

settings_status_t settings_get(int id, int *value)
{
    int v = 0;
    settings_status_t result;
    storage_status_t s = storage_read(id, &v);

    switch (s) {
    case ST_OK:
        *value = v;
        result = SET_OK;
        break;
    case ST_BUSY:
    case ST_TIMEOUT:
        result = SET_RETRY;             /* the caller may try again later */
        break;
    case ST_NOT_FOUND:
    case ST_CRC:
    case ST_PROTECTED:
    default:
        *value = DEFAULT_VALUE;
        result = SET_DEFAULT;
        break;
    }
    if (s != ST_OK) {
        log_error(id, s);               /* details go to the developer, not to the caller */
    }
    return result;
}

int main(void)
{
    static const char *const names[] = { "ok", "retry", "default" };
    int id;

    while (scanf("%d", &id) == 1) {
        int value = -1;
        settings_status_t s = settings_get(id, &value);

        printf("setting %d: %s %d\n", id, names[s], value);
    }
    return 0;
}
---tests
stdin: 1 OK 42\n2 BUSY\n3 CRC\n4 TIMEOUT\n5 NOT_FOUND\n6 PROTECTED\n7 OK 0
stdout:
setting 1: ok 42
  log: setting 2: BUSY
setting 2: retry -1
  log: setting 3: CRC
setting 3: default 100
  log: setting 4: TIMEOUT
setting 4: retry -1
  log: setting 5: NOT_FOUND
setting 5: default 100
  log: setting 6: PROTECTED
setting 6: default 100
setting 7: ok 0
---hint
`switch` по коду нижнего уровня: несколько `case` подряд дают один исход. Журнал — отдельной проверкой после него.
````
