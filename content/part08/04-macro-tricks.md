---
id: macro-tricks
title: Операции # и ##, assert, списки-макросы
summary: Превращение аргумента в строку, склейка имён, макросы с переменным числом аргументов, assert и NDEBUG, _Generic, список X-macro для enum и таблицы имён.
sources: Прата, гл. 16 («Creating Strings from Macro Arguments: The # Operator», «Preprocessor Glue: The ## Operator», «Variadic Macros», «Generic Selection», «The assert Library»); King, гл. 14.3 и 24.1; K&R, разд. 4.11.2
---

## # — в строку

Операция `#` перед параметром превращает **текст** аргумента в строку:

```c
#include <stdio.h>

#define SHOW(expr) printf("%s = %d\n", #expr, (expr))

int main(void)
{
    int a = 7, b = 3;

    SHOW(a + b);
    SHOW(a * (b - 1));
    SHOW(a / b);
    return 0;
}
```

Удобно для отладки: выражение и его значение печатаются вместе и не могут разойтись.

## ## — склейка

Операция `##` соединяет два слова в одно:

```c
#include <stdio.h>

#define MAKE_COUNTER(name)                      \
    static int name##_count = 0;                \
    static int next_##name(void)                \
    {                                           \
        name##_count++;                         \
        return name##_count;                    \
    }

MAKE_COUNTER(packet)
MAKE_COUNTER(error)

int main(void)
{
    next_packet();
    next_packet();
    printf("%d %d\n", next_packet(), next_error());
    return 0;
}
```

Макрос породил две переменные и две функции. Так пишут «шаблоны» — похожий код для разных типов или имён. Злоупотреблять не стоит: в отладчик такой код не заглянуть, а поиском имя `next_packet` не найти.

## Переменное число аргументов

`...` в параметрах и `__VA_ARGS__` в теле:

```c
#include <stdio.h>

#define LOG(...) (printf("[log] "), printf(__VA_ARGS__))

int main(void)
{
    LOG("started\n");
    LOG("%d of %d\n", 3, 10);
    return 0;
}
```

## assert

`assert(условие)` из `<assert.h>` проверяет то, что **обязано** быть верным. Если условие ложно, программа печатает текст условия, файл, строку и останавливается:

```c error="runtime"
#include <stdio.h>
#include <assert.h>

int average(const int *a, int n)
{
    int sum = 0;

    assert(n > 0);              /* the caller must guarantee this */
    for (int i = 0; i < n; i++) {
        sum += a[i];
    }
    return sum / n;
}

int main(void)
{
    int data[3] = { 1, 2, 3 };

    printf("%d\n", average(data, 3));
    printf("%d\n", average(data, 0));
    return 0;
}
```

Если перед `#include <assert.h>` определён макрос `NDEBUG` (обычно ключом `-DNDEBUG`), все проверки исчезают. Отсюда два правила:

- условие в `assert` не должно ничего **делать**: `assert(read_file() == 0)` в готовой программе не прочитает файл;
- ошибки пользователя и устройств проверяют обычным `if`. `assert` — для ошибок **программиста**.

## Список X-macro

Перечисление и таблица имён к нему должны совпадать. Чтобы не править два места, список пишут один раз:

```c
#include <stdio.h>

#define COLOR_LIST(X)   \
    X(RED,   0xFF0000)  \
    X(GREEN, 0x00FF00)  \
    X(BLUE,  0x0000FF)

#define AS_ENUM(name, rgb)   COLOR_##name,
#define AS_NAME(name, rgb)   #name,
#define AS_VALUE(name, rgb)  rgb,

enum { COLOR_LIST(AS_ENUM) COLOR_COUNT };
static const char *const color_names[] = { COLOR_LIST(AS_NAME) };
static const int color_values[] = { COLOR_LIST(AS_VALUE) };

int main(void)
{
    for (int c = 0; c < COLOR_COUNT; c++) {
        printf("%d %-5s %06X\n", c, color_names[c], color_values[c]);
    }
    printf("%d\n", COLOR_BLUE);
    return 0;
}
```

`COLOR_LIST(AS_ENUM)` раскрывается в `COLOR_RED, COLOR_GREEN, COLOR_BLUE,`, а `COLOR_LIST(AS_NAME)` — в `"RED", "GREEN", "BLUE",`. Добавили строку в список — обновилось всё.

## _Generic

В C11 выражение может зависеть от **типа** аргумента:

```c
#include <stdio.h>

#define TYPE_NAME(x) _Generic((x),  \
    int: "int",                     \
    double: "double",               \
    char *: "string",               \
    default: "other")

int main(void)
{
    char text[] = "abc";

    printf("%s %s %s %s\n", TYPE_NAME(5), TYPE_NAME(2.5), TYPE_NAME(text), TYPE_NAME(5L));
    printf("%s\n", text);
    return 0;
}
```

Выбор делает компилятор, во время выполнения ничего не вычисляется.

> [!WARNING]
> `#` и `##` работают с текстом **до** раскрытия макросов: `SHOW(MAX)` напечатает `MAX`, а не `100`. Чтобы сначала раскрыть, нужен макрос-посредник: `#define STR(x) #x` и `#define XSTR(x) STR(x)`.

```quiz
? Что напечатает программа?
| #define STR(x) #x
| printf("%s", STR(a+b));
= a+b

? Чем станет `PIN(3)`, если `#define PIN(n) pin_##n`?
= pin_3

? Что делает `assert(p != NULL)` при определённом `NDEBUG`?
+ ничего
- печатает предупреждение
- останавливает программу

? Что нельзя писать внутри `assert`?
+ выражения с побочными эффектами
- сравнения
- имена переменных

? Зачем нужен список X-macro?
+ чтобы enum и таблицы к нему строились из одного списка
- чтобы программа работала быстрее
- чтобы скрыть имена
```

## Практика

````task
id: show-macro
title: Печать выражений
---
Напишите макросы:

- `SHOW_INT(e)` — печатает `текст выражения = значение`;
- `CHECK(e)` — печатает `ok: текст` или `FAIL: текст` и увеличивает счётчик `failures`, если условие ложно. Аргумент вычисляется **один раз**, макрос ведёт себя как одна инструкция.

Тело `main` не меняйте.
---starter
#include <stdio.h>

static int failures = 0;

#define SHOW_INT(e)
#define CHECK(e)

int main(void)
{
    int a, b;

    if (scanf("%d %d", &a, &b) == 2) {
        SHOW_INT(a + b);
        SHOW_INT(a * 2 - b);
        CHECK(a < b);
        CHECK(a + b > 0);
        if (a == b)
            CHECK(a != 0);
        else
            CHECK(a++ < 100);
        SHOW_INT(a);
        SHOW_INT(failures);
    }
    return 0;
}
---solution
#include <stdio.h>

static int failures = 0;

#define SHOW_INT(e) printf("%s = %d\n", #e, (e))
#define CHECK(e)                        \
    do {                                \
        if (e) {                        \
            printf("ok: %s\n", #e);     \
        } else {                        \
            printf("FAIL: %s\n", #e);   \
            failures++;                 \
        }                               \
    } while (0)

int main(void)
{
    int a, b;

    if (scanf("%d %d", &a, &b) == 2) {
        SHOW_INT(a + b);
        SHOW_INT(a * 2 - b);
        CHECK(a < b);
        CHECK(a + b > 0);
        if (a == b)
            CHECK(a != 0);
        else
            CHECK(a++ < 100);
        SHOW_INT(a);
        SHOW_INT(failures);
    }
    return 0;
}
---tests
stdin: 2 5
stdout:
a + b = 7
a * 2 - b = -1
ok: a < b
ok: a + b > 0
ok: a++ < 100
a = 3
failures = 0
===
stdin: 0 0
stdout:
a + b = 0
a * 2 - b = 0
FAIL: a < b
FAIL: a + b > 0
FAIL: a != 0
a = 0
failures = 3
---hint
Текст выражения даёт `#e`. Чтобы аргумент вычислялся один раз, используйте `e` только в условии `if`.
````

````task
id: error-list
title: Список ошибок
---
Опишите список ошибок один раз — макросом `ERROR_LIST(X)`: `OK` (0, «success»), `TIMEOUT` (1, «no answer»), `CHECKSUM` (2, «bad checksum»), `OVERFLOW` (3, «buffer is full»). Из него постройте перечисление `ERR_OK`, `ERR_TIMEOUT`, …, `ERR_COUNT` и две таблицы: имён и описаний.

Программа читает номера и печатает `ERR_имя: описание` или `unknown error N`.
---starter
#include <stdio.h>

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

#define ERROR_LIST(X)                   \
    X(OK,       "success")              \
    X(TIMEOUT,  "no answer")            \
    X(CHECKSUM, "bad checksum")         \
    X(OVERFLOW, "buffer is full")

#define AS_ENUM(name, text) ERR_##name,
#define AS_NAME(name, text) "ERR_" #name,
#define AS_TEXT(name, text) text,

enum { ERROR_LIST(AS_ENUM) ERR_COUNT };
static const char *const names[] = { ERROR_LIST(AS_NAME) };
static const char *const texts[] = { ERROR_LIST(AS_TEXT) };

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        if (n >= 0 && n < ERR_COUNT) {
            printf("%s: %s\n", names[n], texts[n]);
        } else {
            printf("unknown error %d\n", n);
        }
    }
    return 0;
}
---rules
require /#define\s+ERROR_LIST\s*\(/ Список описан макросом `ERROR_LIST`.
require /\bERR_##/ Имена перечисления получены склейкой `##`.
require /\bERR_COUNT\b/ Есть константа `ERR_COUNT`.
---tests
stdin: 0 2 3 1 4 -1
stdout:
ERR_OK: success
ERR_CHECKSUM: bad checksum
ERR_OVERFLOW: buffer is full
ERR_TIMEOUT: no answer
unknown error 4
unknown error -1
---hint
Соседние строковые литералы склеиваются сами: `"ERR_" #name` даёт `"ERR_OK"`.
````
