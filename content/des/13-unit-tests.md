---
id: des-3-3
title: Модульные тесты
summary: Что такое модульный тест, маленький тестовый каркас на макросах, проверки с ожидаемым и полученным значением, структура «подготовить — выполнить — проверить», имена тестов, что проверять, цикл разработки через тесты «красный — зелёный — улучшить», тесты прошивки на компьютере.
sources: Grenning J. «Test Driven Development for Embedded C» (2011), гл. 1–3 («Test-Driven Development», «Test-Driving Tools and Conventions», «Starting a C Module»), прил. «Unity Quick Reference»; Preschern C. «Fluent C» (2022), гл. 12
---

## Зачем

Модульный тест — маленькая программа, которая вызывает функции **одного** модуля и сверяет результат с ожидаемым. Тестов много, они быстрые и запускаются после каждого изменения. Их польза:

- ошибка находится через секунды после того, как её сделали, а не на испытаниях через месяц;
- модуль можно смело переделывать: тесты скажут, если что-то сломалось;
- тест — точное описание того, что модуль обещает, которое не устаревает.

Для Си есть готовые каркасы — Unity, CppUTest, Check, cmocka. Устроены они просто, и маленький каркас можно написать самому.

## Каркас из трёх макросов

```c
#include <stdio.h>
#include <string.h>

/* ---- a tiny test framework */
static int tests_run, tests_failed, current_failed;
static const char *current_test;

#define CHECK_EQ_INT(expected, actual) do {                                          \
        long e_ = (long)(expected), a_ = (long)(actual);                              \
        if (e_ != a_) {                                                               \
            printf("FAIL %s: %s is %ld, expected %ld\n", current_test, #actual, a_, e_); \
            current_failed = 1;                                                       \
        }                                                                             \
    } while (0)

#define RUN_TEST(fn) do {                                                             \
        current_test = #fn;                                                           \
        current_failed = 0;                                                           \
        fn();                                                                         \
        tests_run++;                                                                  \
        tests_failed += current_failed;                                               \
    } while (0)

/* ---- the code under test (with a bug) */
static int clamp(int v, int lo, int hi)
{
    if (v < lo) {
        return lo;
    }
    if (v >= hi) {
        return hi - 1;                  /* the bug: hi is allowed */
    }
    return v;
}

/* ---- the tests */
static void test_value_inside_is_unchanged(void)
{
    CHECK_EQ_INT(5, clamp(5, 0, 10));
}

static void test_value_below_becomes_lo(void)
{
    CHECK_EQ_INT(0, clamp(-3, 0, 10));
}

static void test_value_above_becomes_hi(void)
{
    CHECK_EQ_INT(10, clamp(42, 0, 10));
}

static void test_hi_itself_is_allowed(void)
{
    CHECK_EQ_INT(10, clamp(10, 0, 10));
}

int main(void)
{
    RUN_TEST(test_value_inside_is_unchanged);
    RUN_TEST(test_value_below_becomes_lo);
    RUN_TEST(test_value_above_becomes_hi);
    RUN_TEST(test_hi_itself_is_allowed);
    printf("%d tests, %d failed\n", tests_run, tests_failed);
    return tests_failed != 0;
}
```

Что здесь важно:

- `#actual` превращает выражение в строку (урок [Операции # и ##](#/l/macro-tricks)): в сообщении видно, **что** проверялось;
- значения вычисляются **один раз** в локальные переменные — проверка не вызывает функцию дважды;
- `do { … } while (0)` делает макрос одной инструкцией, его можно ставить после `if`;
- проверка не останавливает тест, но тест отмечается проваленным; код завершения ненулевой, если провален хоть один — так тесты встраивают в сборку.

## Как устроен хороший тест

Каждый тест — три части (*arrange, act, assert*):

1. **Подготовить**: создать объект, задать начальное состояние.
2. **Выполнить**: одно действие, которое проверяется.
3. **Проверить**: результат и состояние.

```c norun
static void test_full_ring_loses_the_oldest(void)
{
    ring_t r;                           /* arrange */
    ring_init(&r);
    for (int i = 1; i <= 4; i++) {
        ring_put(&r, i);
    }

    ring_put(&r, 5);                    /* act */

    CHECK_EQ_INT(4, ring_count(&r));    /* assert */
    CHECK_EQ_INT(2, ring_get(&r, 0));
}
```

Правила:

- один тест — **одно поведение**; имя говорит, какое: `test_full_ring_loses_the_oldest`, а не `test_ring_3`;
- тесты **независимы**: каждый готовит своё состояние и не рассчитывает на порядок запуска;
- тест не печатает ничего, пока всё хорошо, — внимание достаётся только провалам;
- проверяют **поведение** через интерфейс модуля, а не его внутренние поля: иначе любая переделка ломает тесты.

## Что проверять

- обычный случай;
- **границы**: пусто, один элемент, ровно полный, на единицу больше (урок [Испытания](#/l/emb-3-6));
- ошибки: каждый код ошибки, который модуль обещает вернуть;
- то, что уже ломалось: найденная ошибка сначала превращается в тест, который падает, и только потом исправляется.

## Сначала тест

Разработка через тесты (*test-driven development*, TDD) переворачивает порядок. Короткий цикл в несколько минут:

1. **Красный**: написать маленький тест на поведение, которого ещё нет. Убедиться, что он **падает** — значит, тест действительно что-то проверяет.
2. **Зелёный**: написать самый простой код, с которым тест проходит. Даже если он пока наивный.
3. **Улучшить**: убрать повторы, дать хорошие имена — тесты охраняют от поломок.

Что даёт такой порядок: у каждой строки модуля есть причина — тест; интерфейс сразу проектируется удобным для вызова, потому что первым его вызывает тест; модуль получается проверяемым — без глобального состояния и зависимостей от железа.

## Прошивка на компьютере

Код прошивки тоже тестируют на компьютере, а не на плате: там тесты идут за секунды, их легко отлаживать. Для этого логику отделяют от регистров (урок [Драйверы и HAL](#/l/drivers-hal)), а то, что трогает железо, подменяют **двойниками** — это тема следующего урока. На плате остаются только испытания взаимодействия с настоящим оборудованием.

```quiz
? Зачем в CHECK_EQ_INT значения кладут в локальные переменные?
+ чтобы проверяемое выражение вычислялось один раз
- так быстрее печать
- иначе макрос не скомпилируется

? Что делают на «красном» шаге TDD?
+ пишут тест на новое поведение и убеждаются, что он падает
- исправляют все предупреждения
- пишут код модуля целиком

? Найдена ошибка в модуле. Что делают сначала по правилам TDD?
+ пишут тест, который её показывает и падает
- исправляют и запускают программу
- удаляют старые тесты

? Почему тест проверяет поведение через интерфейс, а не поля структуры?
+ иначе любая переделка внутри сломает тесты
- поля нельзя читать в тестах
- так тест короче
```

## Упражнения

````task
id: des-ex-3-5
title: Упражнение D3-5. Свой каркас
---
Допишите тестовый каркас — три макроса и итог:

- `CHECK(cond)` — если условие ложно: `  FAIL имя_теста: текст_условия`;
- `CHECK_EQ_STR(expected, actual)` — строки (`NULL` допустим с обеих сторон, равны два `NULL`): `  FAIL имя_теста: текст_actual is "…", expected "…"` (`NULL` печатать как `NULL` без кавычек);
- `RUN_TEST(fn)` — выполнить, считать тесты и проваленные (тест провален, если провалилась хоть одна проверка);
- в конце `main` печатает итог: `N tests, M failed`.

Проверяемая функция `skip_spaces` и тесты готовы; одна проверка в тестах намеренно неверна.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static int tests_run, tests_failed, current_failed;
static const char *current_test;

#define CHECK(cond) ((void)0)
#define CHECK_EQ_STR(expected, actual) ((void)0)
#define RUN_TEST(fn) ((void)0)

/* ---- the code under test */
static const char *skip_spaces(const char *s)
{
    if (s == NULL) {
        return NULL;
    }
    while (isspace((unsigned char)*s)) {
        s++;
    }
    return s;
}

/* ---- the tests */
static void test_no_spaces(void)        { CHECK_EQ_STR("abc", skip_spaces("abc")); }
static void test_leading_spaces(void)   { CHECK_EQ_STR("abc ", skip_spaces("  \tabc ")); }
static void test_only_spaces(void)      { CHECK_EQ_STR("", skip_spaces("   ")); CHECK(*skip_spaces("   ") == '\0'); }
static void test_null(void)             { CHECK_EQ_STR(NULL, skip_spaces(NULL)); }
static void test_wrong_on_purpose(void) { CHECK_EQ_STR("x", skip_spaces(" y")); CHECK(skip_spaces(NULL) != NULL); }

int main(void)
{
    RUN_TEST(test_no_spaces);
    RUN_TEST(test_leading_spaces);
    RUN_TEST(test_only_spaces);
    RUN_TEST(test_null);
    RUN_TEST(test_wrong_on_purpose);
    printf("%d tests, %d failed\n", tests_run, tests_failed);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static int tests_run, tests_failed, current_failed;
static const char *current_test;

#define CHECK(cond) do {                                                     \
        if (!(cond)) {                                                       \
            printf("  FAIL %s: %s\n", current_test, #cond);                  \
            current_failed = 1;                                              \
        }                                                                    \
    } while (0)

/* Prints a string in quotes, or NULL without them. */
static void print_str(const char *s)
{
    if (s == NULL) {
        printf("NULL");
    } else {
        printf("\"%s\"", s);
    }
}

#define CHECK_EQ_STR(expected, actual) do {                                  \
        const char *e_ = (expected), *a_ = (actual);                         \
        if (!((e_ == NULL && a_ == NULL) ||                                  \
              (e_ != NULL && a_ != NULL && strcmp(e_, a_) == 0))) {          \
            printf("  FAIL %s: %s is ", current_test, #actual);              \
            print_str(a_);                                                   \
            printf(", expected ");                                           \
            print_str(e_);                                                   \
            printf("\n");                                                    \
            current_failed = 1;                                              \
        }                                                                    \
    } while (0)

#define RUN_TEST(fn) do {                                                    \
        current_test = #fn;                                                  \
        current_failed = 0;                                                  \
        fn();                                                                \
        tests_run++;                                                         \
        tests_failed += current_failed;                                      \
    } while (0)

/* ---- the code under test */
static const char *skip_spaces(const char *s)
{
    if (s == NULL) {
        return NULL;
    }
    while (isspace((unsigned char)*s)) {
        s++;
    }
    return s;
}

/* ---- the tests */
static void test_no_spaces(void)        { CHECK_EQ_STR("abc", skip_spaces("abc")); }
static void test_leading_spaces(void)   { CHECK_EQ_STR("abc ", skip_spaces("  \tabc ")); }
static void test_only_spaces(void)      { CHECK_EQ_STR("", skip_spaces("   ")); CHECK(*skip_spaces("   ") == '\0'); }
static void test_null(void)             { CHECK_EQ_STR(NULL, skip_spaces(NULL)); }
static void test_wrong_on_purpose(void) { CHECK_EQ_STR("x", skip_spaces(" y")); CHECK(skip_spaces(NULL) != NULL); }

int main(void)
{
    RUN_TEST(test_no_spaces);
    RUN_TEST(test_leading_spaces);
    RUN_TEST(test_only_spaces);
    RUN_TEST(test_null);
    RUN_TEST(test_wrong_on_purpose);
    printf("%d tests, %d failed\n", tests_run, tests_failed);
    return 0;
}
---tests
stdin: 
stdout:
  FAIL test_wrong_on_purpose: skip_spaces(" y") is "y", expected "x"
  FAIL test_wrong_on_purpose: skip_spaces(NULL) != NULL
5 tests, 1 failed
---hint
Каждый макрос — `do { … } while (0)`. Имя теста и текст условия даёт операция `#`. Для печати строки или `NULL` удобна маленькая вспомогательная функция.
````

````task
id: des-ex-3-6
title: Упражнение D3-6. Код по готовым тестам
---
Тесты написаны раньше модуля — как в TDD. Напишите модуль **множества маленьких чисел** (0…63) на двух 32-битных словах — так он работает на любом процессоре и без `long long`:

- `void set_clear(set_t *s)`, `bool set_add(set_t *s, int v)` (`false`, если `v` вне 0…63), `bool set_has(const set_t *s, int v)` (`false` вне диапазона), `void set_remove(set_t *s, int v)`, `int set_count(const set_t *s)`, `int set_min(const set_t *s)` (−1 для пустого).

Тесты в `main` не меняйте; когда всё готово, они печатают только итог.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t word[2];
} set_t;

void set_clear(set_t *s) { (void)s; }
bool set_add(set_t *s, int v) { (void)s; (void)v; return false; }
bool set_has(const set_t *s, int v) { (void)s; (void)v; return false; }
void set_remove(set_t *s, int v) { (void)s; (void)v; }
int set_count(const set_t *s) { (void)s; return 0; }
int set_min(const set_t *s) { (void)s; return 0; }

/* ---- the tests: do not change */
static int run, failed, cur;
static const char *name;
#define CHECK(c) do { if (!(c)) { printf("  FAIL %s: %s\n", name, #c); cur = 1; } } while (0)
#define RUN(t) do { name = #t; cur = 0; t(); run++; failed += cur; } while (0)

static void test_new_set_is_empty(void) { set_t s; set_clear(&s); CHECK(set_count(&s) == 0); CHECK(set_min(&s) == -1); CHECK(!set_has(&s, 0)); }
static void test_add_and_has(void) { set_t s; set_clear(&s); CHECK(set_add(&s, 5)); CHECK(set_has(&s, 5)); CHECK(!set_has(&s, 4)); }
static void test_both_words(void) { set_t s; set_clear(&s); set_add(&s, 31); set_add(&s, 32); set_add(&s, 63); CHECK(set_has(&s, 31)); CHECK(set_has(&s, 32)); CHECK(set_has(&s, 63)); CHECK(set_count(&s) == 3); }
static void test_add_twice_counts_once(void) { set_t s; set_clear(&s); set_add(&s, 7); set_add(&s, 7); CHECK(set_count(&s) == 1); }
static void test_out_of_range(void) { set_t s; set_clear(&s); CHECK(!set_add(&s, 64)); CHECK(!set_add(&s, -1)); CHECK(!set_has(&s, 64)); CHECK(!set_has(&s, -1)); CHECK(set_count(&s) == 0); }
static void test_remove(void) { set_t s; set_clear(&s); set_add(&s, 40); set_add(&s, 2); set_remove(&s, 40); set_remove(&s, 41); CHECK(!set_has(&s, 40)); CHECK(set_count(&s) == 1); }
static void test_min(void) { set_t s; set_clear(&s); set_add(&s, 50); set_add(&s, 33); CHECK(set_min(&s) == 33); set_add(&s, 0); CHECK(set_min(&s) == 0); }

int main(void)
{
    RUN(test_new_set_is_empty);
    RUN(test_add_and_has);
    RUN(test_both_words);
    RUN(test_add_twice_counts_once);
    RUN(test_out_of_range);
    RUN(test_remove);
    RUN(test_min);
    printf("%d tests, %d failed\n", run, failed);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint32_t word[2];
} set_t;

/* The word and the bit of value v; v must be in 0..63. */
#define WORD(v) ((v) / 32)
#define BIT(v)  (1u << ((v) % 32))

void set_clear(set_t *s)
{
    s->word[0] = 0u;
    s->word[1] = 0u;
}

bool set_add(set_t *s, int v)
{
    if (v < 0 || v > 63) {
        return false;
    }
    s->word[WORD(v)] |= BIT(v);
    return true;
}

bool set_has(const set_t *s, int v)
{
    return v >= 0 && v <= 63 && (s->word[WORD(v)] & BIT(v)) != 0u;
}

void set_remove(set_t *s, int v)
{
    if (v >= 0 && v <= 63) {
        s->word[WORD(v)] &= ~BIT(v);
    }
}

int set_count(const set_t *s)
{
    int n = 0;

    for (int w = 0; w < 2; w++) {
        for (uint32_t x = s->word[w]; x != 0u; x &= x - 1u) {
            n++;                        /* x & (x - 1) clears the lowest set bit */
        }
    }
    return n;
}

int set_min(const set_t *s)
{
    for (int v = 0; v < 64; v++) {
        if (set_has(s, v)) {
            return v;
        }
    }
    return -1;
}

/* ---- the tests: do not change */
static int run, failed, cur;
static const char *name;
#define CHECK(c) do { if (!(c)) { printf("  FAIL %s: %s\n", name, #c); cur = 1; } } while (0)
#define RUN(t) do { name = #t; cur = 0; t(); run++; failed += cur; } while (0)

static void test_new_set_is_empty(void) { set_t s; set_clear(&s); CHECK(set_count(&s) == 0); CHECK(set_min(&s) == -1); CHECK(!set_has(&s, 0)); }
static void test_add_and_has(void) { set_t s; set_clear(&s); CHECK(set_add(&s, 5)); CHECK(set_has(&s, 5)); CHECK(!set_has(&s, 4)); }
static void test_both_words(void) { set_t s; set_clear(&s); set_add(&s, 31); set_add(&s, 32); set_add(&s, 63); CHECK(set_has(&s, 31)); CHECK(set_has(&s, 32)); CHECK(set_has(&s, 63)); CHECK(set_count(&s) == 3); }
static void test_add_twice_counts_once(void) { set_t s; set_clear(&s); set_add(&s, 7); set_add(&s, 7); CHECK(set_count(&s) == 1); }
static void test_out_of_range(void) { set_t s; set_clear(&s); CHECK(!set_add(&s, 64)); CHECK(!set_add(&s, -1)); CHECK(!set_has(&s, 64)); CHECK(!set_has(&s, -1)); CHECK(set_count(&s) == 0); }
static void test_remove(void) { set_t s; set_clear(&s); set_add(&s, 40); set_add(&s, 2); set_remove(&s, 40); set_remove(&s, 41); CHECK(!set_has(&s, 40)); CHECK(set_count(&s) == 1); }
static void test_min(void) { set_t s; set_clear(&s); set_add(&s, 50); set_add(&s, 33); CHECK(set_min(&s) == 33); set_add(&s, 0); CHECK(set_min(&s) == 0); }

int main(void)
{
    RUN(test_new_set_is_empty);
    RUN(test_add_and_has);
    RUN(test_both_words);
    RUN(test_add_twice_counts_once);
    RUN(test_out_of_range);
    RUN(test_remove);
    RUN(test_min);
    printf("%d tests, %d failed\n", run, failed);
    return 0;
}
---tests
stdin: 
stdout:
7 tests, 0 failed
---hint
Число `v` живёт в слове `v / 32`, бит `v % 32`. Сначала добейтесь, чтобы прошёл первый тест, потом следующий — как в цикле TDD.
````
