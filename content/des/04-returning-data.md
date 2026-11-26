---
id: des-1-4
title: Как вернуть данные
summary: Возвращаемое значение, выходные параметры, структура целиком, неизменяемые общие данные, буфер вызывающего и длина как у snprintf, функция сама выделяет память и вызывающий её освобождает, как выбрать.
sources: Preschern C. «Fluent C» (2022), гл. 4 («Returning Data from C Functions»: Return Value, Out-Parameters, Aggregate Instance, Immutable Instance, Caller-Owned Buffer, Callee Allocates)
---

## Шесть способов

Функция посчитала результат. Как отдать его вызывающему?

| Способ | Когда | Кто владеет памятью |
|---|---|---|
| возвращаемое значение | одно простое значение | никто: копия |
| выходные параметры | несколько значений или значение и код ошибки | вызывающий |
| структура целиком | несколько связанных значений | никто: копия |
| указатель на неизменяемые данные | большие общие данные, которые не меняются | вызываемый модуль |
| буфер вызывающего | данные переменной длины, предел известен | вызывающий |
| память выделяет вызываемый | размер известен только внутри | вызывающий после возврата |

## Значение и выходные параметры

Возвращаемое значение — самое понятное. Когда значений несколько, остальные отдают через указатели (*out-parameters*); обычно возвращаемым значением при этом становится код ошибки (прошлый урок):

```c norun
int div_mod(int a, int b, int *quotient, int *remainder);   /* 0 or -1 if b == 0 */
```

Выходной параметр по имени и типу не отличить от входного указателя, поэтому договоры: `const` у входных указателей (урок [Указатели в параметрах](#/l/pointer-params)), выходные — **последними**, в комментарии сказано, что в них при ошибке.

## Структура целиком

Если значения связаны, их удобнее собрать в структуру и вернуть **копией** (*aggregate instance*). Копирование небольших структур дёшево, а владеть нечем:

```c
#include <stdio.h>

typedef struct {
    int min, max;
    long sum;
    int count;
} stats_t;

static stats_t stats_of(const int a[], int n)
{
    stats_t s = { 0, 0, 0, n };

    for (int i = 0; i < n; i++) {
        if (i == 0 || a[i] < s.min) {
            s.min = a[i];
        }
        if (i == 0 || a[i] > s.max) {
            s.max = a[i];
        }
        s.sum += a[i];
    }
    return s;                           /* copied out: no pointers, no ownership */
}

int main(void)
{
    int a[] = { 7, -2, 15, 4 };
    stats_t s = stats_of(a, 4);

    printf("min %d, max %d, sum %ld of %d\n", s.min, s.max, s.sum, s.count);
    return 0;
}
```

Большие структуры (килобайты) копировать дорого и опасно для стека — тогда их передают указателем.

## Неизменяемые данные

Таблица на тысячу строк, которую никто не меняет, не копируется. Модуль хранит её у себя и отдаёт **указатель на const** (*immutable instance*):

```c norun
const font_t *font_get(font_id_t id);   /* points into the module's own table; never free it */
```

Вызывающему не надо ничего освобождать, а компилятор не даст изменить данные. Это работает, только пока данные действительно не меняются: если модуль их обновляет, указатель у вызывающего может смотреть на половину старых и половину новых значений.

## Буфер вызывающего

Строку переменной длины удобно писать в буфер, который дал вызывающий (*caller-owned buffer*). Память его, на стеке или где угодно; функция лишь не должна выйти за размер. Образец — `snprintf`: пишет не больше `size − 1` символов, всегда ставит `'\0'` и возвращает длину, которая **нужна** для полного результата. Так вызывающий узнаёт, что буфер мал:

```c
#include <stdio.h>
#include <string.h>

/* Writes "name=value" into buf. Returns the length of the whole text, like snprintf. */
static size_t make_pair(char *buf, size_t size, const char *name, int value)
{
    int n = snprintf(buf, size, "%s=%d", name, value);

    return (n < 0) ? 0 : (size_t)n;
}

int main(void)
{
    char small[8], big[32];
    size_t need = make_pair(small, sizeof small, "timeout", 1500);

    printf("[%s] needs %u, has %u\n", small, (unsigned)(need + 1), (unsigned)sizeof small);
    if (need >= sizeof small) {
        make_pair(big, sizeof big, "timeout", 1500);
        printf("[%s]\n", big);
    }
    return 0;
}
```

Плохой образец — `strcpy` и `gets`: они не знают размера буфера.

## Память выделяет функция

Когда размер результата заранее неизвестен и предела нет, функция выделяет память **сама** и отдаёт её вызывающему (*callee allocates*). Владение переходит наружу, и это обязательно указывают в имени или комментарии. Если результат сложный (массив строк), модуль даёт и функцию освобождения: вызывающий не должен знать, сколько там было `malloc`.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Returns a new string with the text repeated n times. The caller frees it. NULL on failure. */
static char *repeat(const char *text, int n)
{
    size_t len = strlen(text);
    char *s = (n > 0) ? malloc(len * (size_t)n + 1) : NULL;

    if (s != NULL) {
        for (int i = 0; i < n; i++) {
            memcpy(s + len * (size_t)i, text, len);
        }
        s[len * (size_t)n] = '\0';
    }
    return s;
}

int main(void)
{
    char *s = repeat("ab", 3);

    if (s != NULL) {
        printf("%s\n", s);
        free(s);                        /* our job now */
    }
    return 0;
}
```

Цена: у вызывающего появилась обязанность, о которой легко забыть, и каждый вызов идёт в кучу.

## Как выбрать

1. Одно значение — **возвращаемое значение**.
2. Несколько связанных небольших — **структура**.
3. Значение и код ошибки — **выходной параметр** и код.
4. Текст или массив, у которого есть разумный предел, — **буфер вызывающего**.
5. Нет предела — **выделяет функция**, и рядом функция освобождения.

```quiz
? Что возвращает snprintf, если буфер мал?
+ длину, которая нужна для полного текста, без '\0'
- число записанных символов
- -1

? Кто освобождает память, если функция вернула указатель на const-таблицу модуля?
+ никто, это данные модуля
- вызывающий
- первый, кто закончил работу

? Функция возвращает массив строк, выделенный внутри. Что ещё должен дать модуль?
+ функцию, которая освобождает весь результат
- глобальную переменную с размером
- ничего, хватит free

? Почему выходные параметры ставят последними?
+ так договор виден сразу: входные первыми, результаты в конце
- иначе не скомпилируется
- так быстрее
```

## Упражнения

````task
id: des-ex-1-7
title: Упражнение D1-7. Длительность в буфер
---
Напишите `size_t format_duration(char *buf, size_t size, unsigned long seconds)` по правилам `snprintf`:

- меньше суток — `ЧЧ:ММ:СС`, иначе `Nd ЧЧ:ММ:СС` (`90061` → `1d 01:01:01`);
- записать не больше `size − 1` символов и `'\0'`; при `size == 0` не писать ничего (буфер может быть `NULL`);
- вернуть длину **полного** текста.

Ввод: пары `секунды размер_буфера` (размер до 32). Вывод печатает `main`.
---starter
#include <stdio.h>

size_t format_duration(char *buf, size_t size, unsigned long seconds)
{
    return 0;
}

int main(void)
{
    unsigned long seconds;
    unsigned size;
    char buf[32];

    while (scanf("%lu %u", &seconds, &size) == 2 && size <= sizeof buf) {
        buf[0] = '#';
        buf[1] = '\0';
        size_t need = format_duration(size == 0 ? NULL : buf, size, seconds);

        printf("%lu in %u: need %u, got [%s]%s\n", seconds, size, (unsigned)need, size == 0 ? "" : buf,
               need >= size ? " cut" : "");
    }
    return 0;
}
---solution
#include <stdio.h>

size_t format_duration(char *buf, size_t size, unsigned long seconds)
{
    unsigned long days = seconds / 86400u, rest = seconds % 86400u;
    unsigned long h = rest / 3600u, m = (rest / 60u) % 60u, s = rest % 60u;
    int n;

    if (days > 0u) {
        n = snprintf(buf, size, "%lud %02lu:%02lu:%02lu", days, h, m, s);
    } else {
        n = snprintf(buf, size, "%02lu:%02lu:%02lu", h, m, s);
    }
    return (n < 0) ? 0u : (size_t)n;
}

int main(void)
{
    unsigned long seconds;
    unsigned size;
    char buf[32];

    while (scanf("%lu %u", &seconds, &size) == 2 && size <= sizeof buf) {
        buf[0] = '#';
        buf[1] = '\0';
        size_t need = format_duration(size == 0 ? NULL : buf, size, seconds);

        printf("%lu in %u: need %u, got [%s]%s\n", seconds, size, (unsigned)need, size == 0 ? "" : buf,
               need >= size ? " cut" : "");
    }
    return 0;
}
---tests
stdin: 3725 32 90061 32 90061 6 59 1 1000000 0
stdout:
3725 in 32: need 8, got [01:02:05]
90061 in 32: need 11, got [1d 01:01:01]
90061 in 6: need 11, got [1d 01] cut
59 in 1: need 8, got [] cut
1000000 in 0: need 12, got [] cut
---hint
`snprintf` уже делает всё нужное: обрезает, ставит `'\0'`, при `size == 0` ничего не пишет и возвращает полную длину.
````

````task
id: des-ex-1-8
title: Упражнение D1-8. Разбить строку
---
Напишите две функции:

- `char **split(const char *s, char sep, size_t *count)` — разбить строку по разделителю на части (пустые части тоже считаются: `"a,,b"` — три части). Вернуть новый массив новых строк, в `*count` — их число. При нехватке памяти вернуть `NULL`, ничего не оставив выделенным.
- `void split_free(char **parts, size_t count)` — освободить всё; `NULL` допустим.

Ввод — строки; для каждой печатаются части в скобках.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char **split(const char *s, char sep, size_t *count)
{
    *count = 0;
    return NULL;
}

void split_free(char **parts, size_t count)
{
}

int main(void)
{
    char line[128];

    while (fgets(line, sizeof line, stdin) != NULL) {
        size_t n = 0;

        line[strcspn(line, "\n")] = '\0';
        char **parts = split(line, ',', &n);

        if (parts == NULL) {
            printf("no memory\n");
            continue;
        }
        printf("%u:", (unsigned)n);
        for (size_t i = 0; i < n; i++) {
            printf(" [%s]", parts[i]);
        }
        printf("\n");
        split_free(parts, n);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void split_free(char **parts, size_t count)
{
    if (parts != NULL) {
        for (size_t i = 0; i < count; i++) {
            free(parts[i]);
        }
        free(parts);
    }
}

char **split(const char *s, char sep, size_t *count)
{
    size_t n = 1;

    for (const char *p = s; *p != '\0'; p++) {
        n += (*p == sep);
    }
    char **parts = calloc(n, sizeof *parts);    /* zeros: split_free can clean up a half-built result */

    if (parts == NULL) {
        return NULL;
    }
    const char *start = s;

    for (size_t i = 0; i < n; i++) {
        const char *end = strchr(start, sep);
        size_t len = (end != NULL) ? (size_t)(end - start) : strlen(start);

        parts[i] = malloc(len + 1);
        if (parts[i] == NULL) {
            split_free(parts, i);
            return NULL;
        }
        memcpy(parts[i], start, len);
        parts[i][len] = '\0';
        start += len + 1;
    }
    *count = n;
    return parts;
}

int main(void)
{
    char line[128];

    while (fgets(line, sizeof line, stdin) != NULL) {
        size_t n = 0;

        line[strcspn(line, "\n")] = '\0';
        char **parts = split(line, ',', &n);

        if (parts == NULL) {
            printf("no memory\n");
            continue;
        }
        printf("%u:", (unsigned)n);
        for (size_t i = 0; i < n; i++) {
            printf(" [%s]", parts[i]);
        }
        printf("\n");
        split_free(parts, n);
    }
    return 0;
}
---tests
stdin: a,b,c\nred,,blue\n\none\n,x,
stdout:
3: [a] [b] [c]
3: [red] [] [blue]
1: []
1: [one]
3: [] [x] []
---hint
Сначала посчитайте разделители: частей на одну больше. Потом для каждой части найдите её конец (`strchr` или конец строки) и скопируйте. Если очередной `malloc` не удался — освободите уже скопированные части и сам массив.
````
