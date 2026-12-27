---
id: stdlib
title: <stdlib.h>
group: Memory and utilities
summary: Динамическая память, преобразование строк в числа, случайные числа, сортировка и поиск, завершение программы.
---

Заголовок общего назначения: в нём собрано всё, что не вошло в другие. Константы: `NULL`, `EXIT_SUCCESS`, `EXIT_FAILURE`, `RAND_MAX`, `MB_CUR_MAX`. Типы: `size_t`, `div_t`, `ldiv_t`, `lldiv_t`.

## malloc, calloc, realloc, free — динамическая память

```c norun
void *malloc(size_t size);
void *calloc(size_t count, size_t size);
void *realloc(void *ptr, size_t size);
void free(void *ptr);
```

`malloc` выделяет блок из `size` байтов с **неопределённым** содержимым. `calloc` выделяет `count * size` байтов и заполняет их нулями (и сам проверяет, не переполнилось ли произведение). Обе **возвращают** указатель на блок, выровненный для любого типа, или `NULL`, если памяти не хватило.

`realloc` меняет размер блока: сохраняет старое содержимое (сколько поместится) и **возвращает** указатель на блок нового размера — возможно, по другому адресу. При неудаче возвращает `NULL`, а **старый блок остаётся целым**, поэтому результат записывают во временную переменную. `realloc(NULL, n)` работает как `malloc(n)`. Размер `0` не передавайте: результат зависит от библиотеки, а в C23 `realloc(p, 0)` — неопределённое поведение; освобождайте блок через `free`.

`free` возвращает блок системе. `free(NULL)` ничего не делает. Освобождать можно только то, что вернули эти функции, и только один раз; после `free` указатель «висит», и обращаться через него нельзя.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t cap = 2, len = 0;
    int *a = malloc(cap * sizeof *a);
    if (a == NULL) return 1;

    for (int v = 10; v <= 60; v += 10) {
        if (len == cap) {                             /* grow twice */
            int *bigger = realloc(a, 2 * cap * sizeof *a);
            if (bigger == NULL) { free(a); return 1; }
            a = bigger;
            cap *= 2;
            printf("grown to %u\n", (unsigned)cap);
        }
        a[len++] = v;
    }
    for (size_t i = 0; i < len; i++) printf("%d ", a[i]);
    printf("\n");
    free(a);

    double *z = calloc(3, sizeof *z);
    if (z == NULL) return 1;
    printf("calloc: %g %g %g\n", z[0], z[1], z[2]);
    free(z);
    return 0;
}
```

> [!TIP]
> Пишите `malloc(n * sizeof *p)`, а не `malloc(n * sizeof(int))`: размер берётся от того, на что указывает `p`, и не разойдётся с ним при смене типа. Приводить результат `malloc` к типу в Си не нужно.

## aligned_alloc — память с заданным выравниванием

```c norun
void *aligned_alloc(size_t alignment, size_t size);    /* C11 */
```

Выделяет `size` байтов по адресу, кратному `alignment`. Нужна, когда выравнивания `malloc` мало: буферы для DMA, команды SIMD, строки кэша. `alignment` — степень двойки, которую поддерживает система, а `size` в C11 должен делиться на неё нацело (позже это требование сняли, но соблюдать его надёжнее). **Возвращает** указатель или `NULL`; освобождают блок обычной `free`.

В библиотеке Windows (в том числе в MinGW) `aligned_alloc` нет: там пользуются парой `_aligned_malloc` и `_aligned_free`. Нет её и в браузерной машине.

```c norun
float *v = aligned_alloc(32, 8 * sizeof *v);    /* 32 bytes for one AVX register */
if (v == NULL) return 1;
free(v);
```

## exit, EXIT_SUCCESS, EXIT_FAILURE — завершение программы

```c norun
_Noreturn void exit(int status);
#define EXIT_SUCCESS 0
#define EXIT_FAILURE 1
```

Завершает программу из любого места: вызывает функции, зарегистрированные [`atexit`](#/ref/stdlib/atexit), выталкивает буферы и закрывает все потоки, удаляет файлы `tmpfile` и передаёт `status` системе. `return n;` из `main` равносилен `exit(n)`. Переносимые коды — `0`, `EXIT_SUCCESS` и `EXIT_FAILURE`.

```c
#include <stdio.h>
#include <stdlib.h>

static int parse_or_die(const char *s) {
    char *end;
    long v = strtol(s, &end, 10);
    if (*end != '\0') {
        printf("bad number: %s\n", s);
        exit(EXIT_FAILURE);
    }
    return (int)v;
}

int main(void) {
    printf("%d\n", parse_or_die("42"));
    printf("%d\n", parse_or_die("4x2"));
    printf("never printed\n");
    return 0;
}
```

## atexit — функции при завершении

```c norun
int atexit(void (*func)(void));
```

Регистрирует функцию, которую вызовут при нормальном завершении — через `exit` или возврат из `main`. Функции вызываются в порядке, **обратном** регистрации. Гарантируется не меньше 32 регистраций. **Возвращает** `0` при успехе. При `abort`, `_Exit` и аварийном завершении такие функции не вызываются.

```c
#include <stdio.h>
#include <stdlib.h>

static void close_log(void) { printf("log closed\n"); }
static void save_state(void) { printf("state saved\n"); }

int main(void) {
    atexit(close_log);
    atexit(save_state);       /* runs first */
    printf("working\n");
    return 0;
}
```

## abort, _Exit — аварийное завершение

```c norun
_Noreturn void abort(void);
_Noreturn void _Exit(int status);    /* C99 */
```

`abort` немедленно завершает программу сигналом `SIGABRT` (его можно перехватить, см. [`signal`](#/ref/signal/signal)): функции `atexit` не вызываются, буферы могут не вытолкнуться. Так поступает [`assert`](#/ref/assert/assert) при нарушении условия. `_Exit` завершает программу с кодом `status`, тоже без `atexit` и, возможно, без выталкивания буферов — для дочерних процессов и выхода из обработчика сигнала.

```c norun
if (heap_is_corrupted())
    abort();             /* no cleanup: the state cannot be trusted */
```

## quick_exit, at_quick_exit — быстрое завершение

```c norun
_Noreturn void quick_exit(int status);      /* C11 */
int at_quick_exit(void (*func)(void));      /* C11 */
```

Среднее между `exit` и `_Exit`: `quick_exit` вызывает только функции, зарегистрированные через `at_quick_exit` (в обратном порядке), и завершает программу. Функции `atexit` не вызываются, буферы потоков могут не вытолкнуться. Применяют, когда полное завершение может зависнуть, например из-за ещё работающих потоков. В MinGW 6.3 и в браузерной машине этих функций нет.

```c norun
static void save_mark(void) { /* the minimum that must be saved */ }

at_quick_exit(save_mark);
quick_exit(EXIT_FAILURE);      /* calls save_mark, skips atexit functions */
```

## abs, labs, llabs — модуль целого

```c norun
int abs(int n);
long labs(long n);
long long llabs(long long n);
```

**Возвращают** модуль числа. Модуль самого отрицательного значения (`abs(INT_MIN)`) не помещается в тип — это неопределённое поведение. Для `double` есть `fabs` из [`<math.h>`](#/ref/math/fabs).

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("%d %d %ld\n", abs(-7), abs(7), labs(-100000L));
    return 0;
}
```

## div, ldiv, lldiv — частное и остаток сразу

```c norun
div_t div(int numer, int denom);           /* struct { int quot, rem; } */
ldiv_t ldiv(long numer, long denom);
lldiv_t lldiv(long long numer, long long denom);
```

**Возвращают** структуру с частным `quot` и остатком `rem` одного деления. Частное округляется к нулю, знак остатка совпадает со знаком делимого — так же, как у операций `/` и `%` начиная с C99.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    div_t r = div(17, 5);
    printf("17 = 5*%d + %d\n", r.quot, r.rem);
    r = div(-17, 5);
    printf("-17 = 5*%d + %d\n", r.quot, r.rem);
    int seconds = 3725;
    div_t hm = div(seconds / 60, 60);
    printf("%d:%02d:%02d\n", hm.quot, hm.rem, seconds % 60);
    return 0;
}
```

## atoi, atol, atoll, atof — строка в число без проверки

```c norun
int atoi(const char *s);
long atol(const char *s);
long long atoll(const char *s);
double atof(const char *s);
```

Пропускают пробелы и переводят начало строки в число. Ошибок не сообщают: для `"abc"` вернут `0`, для `"12abc"` — `12`, а при переполнении поведение не определено. Годятся для заведомо правильных данных; во всех остальных случаях берите [`strtol`](#/ref/stdlib/strtol) и [`strtod`](#/ref/stdlib/strtod).

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("%d %d %d\n", atoi("  42"), atoi("12abc"), atoi("abc"));
    printf("%g\n", atof("3.5e2"));
    return 0;
}
```

## strtol, strtoul, strtoll, strtoull — строка в целое с проверкой

```c norun
long strtol(const char *s, char **endptr, int base);
unsigned long strtoul(const char *s, char **endptr, int base);
long long strtoll(const char *s, char **endptr, int base);
unsigned long long strtoull(const char *s, char **endptr, int base);
```

Пропускают пробелы, читают необязательный знак и цифры в системе счисления `base` (от 2 до 36). При `base == 0` основание определяется по записи: `0x…` — 16, `0…` — 8, иначе 10. В `*endptr` записывается адрес первого непрочитанного символа (если `endptr` не `NULL`).

**Возвращают** число. Если цифр нет — `0`, а `*endptr` равен `s`. При переполнении — `LONG_MAX` или `LONG_MIN` (`ULONG_MAX` …) и `errno == ERANGE`. Полная проверка выглядит так:

```c
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

/* Parses a whole string as a decimal long. Returns 1 on success. */
static int parse_long(const char *s, long *out) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (end == s) return 0;              /* no digits */
    if (*end != '\0') return 0;          /* garbage after the number */
    if (errno == ERANGE) return 0;       /* out of range */
    *out = v;
    return 1;
}

int main(void) {
    const char *tests[] = {"123", "-45", "12ab", "", "99999999999999999999"};
    for (int i = 0; i < 5; i++) {
        long v;
        if (parse_long(tests[i], &v)) printf("\"%s\" -> %ld\n", tests[i], v);
        else printf("\"%s\" -> error\n", tests[i]);
    }
    printf("hex %ld, octal %ld, binary %ld\n", strtol("0x1F", NULL, 0), strtol("017", NULL, 0), strtol("1011", NULL, 2));
    return 0;
}
```

`strtoul` принимает и знак минус: `strtoul("-1", …)` даёт `ULONG_MAX`. Если отрицательные числа недопустимы, проверяйте первый символ сами.

## strtod, strtof, strtold — строка в число с плавающей точкой {#strtod}

```c norun
double strtod(const char *s, char **endptr);
float strtof(const char *s, char **endptr);
long double strtold(const char *s, char **endptr);
```

То же, что `strtol`, для чисел с плавающей точкой. Понимают запись `1.5`, `-2e10`, `.5`, шестнадцатеричную `0x1.8p3`, а также `inf` и `nan`. При переполнении **возвращают** `±HUGE_VAL` и ставят `errno = ERANGE`. Разделитель дробной части зависит от локали (`LC_NUMERIC`).

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *s = "3.75 kg";
    char *end;
    double v = strtod(s, &end);
    printf("value %.2f, rest \"%s\"\n", v, end);

    /* Read all numbers from one string. */
    const char *list = "1.5 2.25 -4e-1";
    double sum = 0;
    for (const char *p = list; ; p = end) {
        double x = strtod(p, &end);
        if (end == p) break;
        sum += x;
    }
    printf("sum %.2f\n", sum);
    return 0;
}
```

## rand, srand, RAND_MAX — псевдослучайные числа

```c norun
int rand(void);
void srand(unsigned seed);
#define RAND_MAX 32767     /* at least; glibc uses 2147483647 */
```

`rand` **возвращает** очередное псевдослучайное число от `0` до `RAND_MAX`. Последовательность определяется начальным значением: `srand(seed)` его задаёт, без вызова `srand` программа ведёт себя так, будто вызвала `srand(1)`, и каждый запуск выдаёт одно и то же. Обычно пишут `srand((unsigned)time(NULL))` один раз в начале программы.

Число от `0` до `n - 1` получают как `rand() % n` — с небольшим перекосом в пользу малых значений, для игр и учебных задач этого достаточно. Сами числа у разных библиотек разные. Для криптографии `rand` не годится.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int counts[6] = {0};
    srand(2026);
    for (int i = 0; i < 6000; i++)
        counts[rand() % 6]++;              /* a die: 0..5 */
    int ok = 1;
    for (int i = 0; i < 6; i++)
        if (counts[i] < 800 || counts[i] > 1200) ok = 0;
    printf("each face about 1000 times: %s\n", ok ? "yes" : "no");

    srand(7);
    int a = rand();
    srand(7);
    printf("same seed, same number: %s\n", rand() == a ? "yes" : "no");
    return 0;
}
```

## qsort — сортировка массива

```c norun
void qsort(void *base, size_t count, size_t size,
           int (*compar)(const void *, const void *));
```

Сортирует массив из `count` элементов по `size` байтов. Порядок задаёт функция сравнения: она получает указатели на два элемента и **возвращает** отрицательное число, ноль или положительное — как `strcmp`. Сортировка **неустойчивая**: равные элементы могут поменяться местами. Алгоритм стандарт не задаёт.

Писать сравнение через вычитание (`return a - b;`) опасно: разность может переполнить `int`. Надёжная запись — `(a > b) - (a < b)`.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct person { const char *name; int age; };

static int by_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

static int by_age_then_name(const void *a, const void *b) {
    const struct person *p = a, *q = b;
    if (p->age != q->age) return (p->age > q->age) - (p->age < q->age);
    return strcmp(p->name, q->name);
}

int main(void) {
    int v[] = {42, -7, 15, 0, 99, -7};
    size_t n = sizeof v / sizeof v[0];
    qsort(v, n, sizeof v[0], by_int);
    for (size_t i = 0; i < n; i++) printf("%d ", v[i]);
    printf("\n");

    struct person ps[] = {{"Olga", 30}, {"Ivan", 25}, {"Anna", 30}};
    qsort(ps, 3, sizeof ps[0], by_age_then_name);
    for (int i = 0; i < 3; i++) printf("%s %d\n", ps[i].name, ps[i].age);
    return 0;
}
```

## bsearch — двоичный поиск

```c norun
void *bsearch(const void *key, const void *base, size_t count, size_t size,
              int (*compar)(const void *key, const void *elem));
```

Ищет `key` в массиве, **отсортированном** тем же порядком, что задаёт `compar`. **Возвращает** указатель на найденный элемент или `NULL`. Если равных элементов несколько, найден может быть любой. Первый аргумент функции сравнения — всегда ключ, поэтому ключ может быть другого типа, чем элементы.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct entry { const char *word; int code; };

/* The key is a string, the element is a struct entry. */
static int cmp_key(const void *key, const void *elem) {
    return strcmp(key, ((const struct entry *)elem)->word);
}

int main(void) {
    static const struct entry table[] = {     /* sorted by word */
        {"break", 1}, {"case", 2}, {"for", 3}, {"if", 4}, {"while", 5},
    };
    const char *look[] = {"for", "goto", "while"};
    for (int i = 0; i < 3; i++) {
        const struct entry *e = bsearch(look[i], table, 5, sizeof table[0], cmp_key);
        printf("%s: %d\n", look[i], e ? e->code : -1);
    }
    return 0;
}
```

## getenv — переменная окружения

```c norun
char *getenv(const char *name);
```

**Возвращает** значение переменной окружения или `NULL`, если её нет. Строку изменять нельзя, следующий вызов может её перезаписать. Набор переменных зависит от системы: `PATH` есть почти везде, `HOME` — в Linux, `USERPROFILE` — в Windows. У браузерной машины окружения нет, и `getenv` в ней всегда возвращает `NULL`; запустите пример через gcc, чтобы увидеть `PATH`.

```c addr
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *path = getenv("PATH");
    printf("PATH is %s\n", path ? "set" : "not set");
    const char *v = getenv("SURELY_NOT_DEFINED_42");
    printf("SURELY_NOT_DEFINED_42: %s\n", v ? v : "(null)");
    return 0;
}
```

## system — выполнить команду

```c norun
int system(const char *command);
```

Передаёт строку командному процессору системы (`cmd.exe` в Windows, `sh` в Linux) и ждёт завершения. **Возвращает** значение, зависящее от системы, обычно код завершения команды. `system(NULL)` проверяет, есть ли командный процессор вообще. Команды не переносимы, а строка, собранная из ввода пользователя, позволяет выполнить что угодно, поэтому в серьёзных программах `system` избегают. Браузерная машина учебника команды не выполняет.

```c norun
int rc = system("dir");          /* Windows; "ls" in Linux */
```

## mblen, mbtowc, wctomb, mbstowcs, wcstombs — многобайтовые символы

```c norun
int mblen(const char *s, size_t n);
int mbtowc(wchar_t *pwc, const char *s, size_t n);
int wctomb(char *s, wchar_t wc);
size_t mbstowcs(wchar_t *dest, const char *src, size_t n);
size_t wcstombs(char *dest, const wchar_t *src, size_t n);
```

Переводят между многобайтовой записью символов (например, UTF-8, где русская буква занимает 2 байта) и широкими символами `wchar_t` (см. [`<wchar.h>`](#/ref/wchar)). Как понимать байты, задаёт категория `LC_CTYPE` локали; в локали `"C"` один байт — один символ. `mblen` **возвращает** длину символа в байтах, `mbstowcs` — число полученных широких символов или `(size_t)-1` при неверной последовательности. `MB_CUR_MAX` — наибольшая длина символа в текущей локали.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    wchar_t w[16];
    size_t n = mbstowcs(w, "hello", 16);
    printf("%u wide chars, first is '%c'\n", (unsigned)n, (char)w[0]);
    return 0;
}
```
