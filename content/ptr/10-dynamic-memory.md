---
id: ptr-3-4
title: Динамическая память и ошибки с указателями
summary: malloc, calloc, realloc и free, правильные идиомы (sizeof *p, временный указатель для realloc), динамический массив с удвоением ёмкости, владение памятью. Каталог ошибок — утечки, висячие указатели, повторное освобождение, ошибка на единицу — и как их ловить.
sources: Mailund «Pointers in C Programming» (2021), гл. 9 «Dynamic Memory Management» («Dynamic Arrays») и гл. 16; Reek «Pointers on C», гл. 11; Seacord «Effective C», 2nd ed., гл. 6; James «Deep C Dives», Dive 12 «Heap, The Third Memory Allocation»; K&R 2nd ed., гл. 7.8.5 и 8.7
---

## Четыре функции

| Функция | Что делает |
|---|---|
| `malloc(n)` | выделяет `n` байт, содержимое не определено |
| `calloc(count, size)` | выделяет `count * size` байт, заполненных нулями, и проверяет переполнение умножения |
| `realloc(p, n)` | меняет размер блока: расширяет на месте или переносит в новое место с копированием |
| `free(p)` | освобождает блок; `free(NULL)` ничего не делает |

Все функции выделения возвращают `NULL`, если памяти нет. Принятые идиомы:

```c norun
int *a = malloc(n * sizeof *a);     /* sizeof *a, not sizeof(int): stays correct if the type changes */
if (a == NULL) {
    /* handle the error */
}
...
free(a);
a = NULL;                           /* so a later mistake is a NULL dereference, not a dangling pointer */
```

## realloc и временный указатель

Если `realloc` не смогла выделить память, она возвращает `NULL`, но **старый блок остаётся** выделенным. Запись `p = realloc(p, n)` в этом случае теряет единственный указатель на старый блок — утечка. Правильно через временную переменную:

```c norun
int *tmp = realloc(a, new_cap * sizeof *a);
if (tmp == NULL) {
    free(a);            /* or keep using the old block */
    return -1;
}
a = tmp;
```

## Динамический массив

Самая полезная структура на основе `realloc` — массив, который растёт по мере добавления. Ёмкость **удваивается**, когда место кончается. Поэтому `realloc` вызывается редко, и добавление в среднем выполняется за постоянное время (Mailund, гл. 9):

```c debug stdin="5 8 13 21 34 55 89"
#include <stdio.h>
#include <stdlib.h>

struct vec {
    int *data;
    size_t len, cap;
};

/* vec_push: append x; returns 0 on success, -1 if out of memory */
int vec_push(struct vec *v, int x)
{
    if (v->len == v->cap) {
        size_t new_cap = v->cap ? 2 * v->cap : 2;
        int *tmp = realloc(v->data, new_cap * sizeof *tmp);
        if (tmp == NULL)
            return -1;
        v->data = tmp;
        v->cap = new_cap;
        printf("  grow to %zu\n", new_cap);
    }
    v->data[v->len++] = x;
    return 0;
}

void vec_free(struct vec *v)
{
    free(v->data);
    v->data = NULL;
    v->len = v->cap = 0;
}

int main(void)
{
    struct vec v = {NULL, 0, 0};
    int x;

    while (scanf("%d", &x) == 1)
        if (vec_push(&v, x) != 0)
            break;
    printf("len %zu, cap %zu:", v.len, v.cap);
    for (size_t i = 0; i < v.len; i++)
        printf(" %d", v.data[i]);
    printf("\n");
    vec_free(&v);
    return 0;
}
```

`realloc(NULL, n)` работает как `malloc(n)`, поэтому первый вызов не требует особого случая. Пройдите программу в отладчике: в разделе кучи видно, как блок переезжает при росте.

> [!WARNING]
> После `realloc` блок может оказаться по другому адресу. Все указатели **внутрь** старого блока становятся висячими. Храните индексы, а не указатели на элементы динамического массива.

## Владение

Для каждого блока из `malloc` должно быть ясно, **кто его освобождает**. Это называют владением (*ownership*). Обычные договорённости:

- функция, которая возвращает выделенную память (`strdup`, `make_range`), передаёт владение вызывающему, и это пишут в комментарии;
- пары функций «создать / уничтожить» (`vec_push` / `vec_free`, `fopen` / `fclose`);
- структура владеет памятью, на которую указывают её поля, и освобождает её в своей функции уничтожения.

## Каталог ошибок

Ниже типичные ошибки с динамической памятью. Учебная машина ловит их во время выполнения. Настоящий процессор этого не делает: ошибка проявится позже, в другом месте, или не проявится вовсе.

**Использование после освобождения** (*use after free*):

```c error="runtime"
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *p = malloc(sizeof *p);
    *p = 42;
    free(p);
    printf("%d\n", *p);         /* p is dangling */
    return 0;
}
```

**Повторное освобождение** (*double free*) — портит структуры распределителя (вспомните список свободных блоков из K&R 8.7):

```c error="runtime"
#include <stdlib.h>

int main(void)
{
    char *s = malloc(10);
    char *alias = s;
    free(s);
    free(alias);                /* the same block again */
    return 0;
}
```

**Ошибка на единицу** при выделении строки — забыли место под `'\0'`:

```c error="runtime"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    const char *src = "pointer";
    char *copy = malloc(strlen(src));       /* should be strlen(src) + 1 */
    strcpy(copy, src);
    printf("%s\n", copy);
    free(copy);
    return 0;
}
```

**Утечка** (*memory leak*) — память больше не нужна, но не освобождена, и указатель на неё потерян. Программа работает, но расходует всё больше памяти. Для долгоживущих программ и микроконтроллеров это фатально.

**Освобождение не того** — `free` для указателя, который не получен от `malloc`: адрес локальной переменной, литерала или середины блока.

> [!TIP]
> На настоящих системах такие ошибки ищут инструменты: `-fsanitize=address` в gcc и clang (AddressSanitizer), Valgrind в Linux, Dr. Memory в Windows. Включайте санитайзер при отладке — он находит ошибки в момент их совершения.

> [!EMBEDDED]
> Многие стандарты для встраиваемых систем (MISRA C, правило 21.3; Barr Group) запрещают динамическую память после инициализации: фрагментация и непредсказуемое время выделения недопустимы там, где программа должна работать годами. Вместо неё используют статические массивы и пулы блоков фиксированного размера.

```quiz
? Чем опасна строка `p = realloc(p, n);`?
+ при неудаче старый блок теряется, получается утечка
- `realloc` не умеет уменьшать блок
- она всегда копирует данные

? Сколько байт нужно выделить для копии строки `s`?
+ `strlen(s) + 1`
- `strlen(s)`
- `sizeof s`

? Что делает `free(NULL)`?
+ ничего, это допустимо
- аварийно завершает программу
- освобождает всю память

? Почему ёмкость динамического массива удваивают, а не увеличивают на 1?
+ так `realloc` вызывается редко, и добавление в среднем выполняется за постоянное время
- так требует `realloc`
- чтобы память была выровнена
```

## Упражнения

````task
id: ptr-ex-3-7
title: Упражнение P3-7. Склеивание строк
---
Напишите `char *join(const char **parts, size_t n, const char *sep)`. Она возвращает новую строку из `malloc`, в которой `n` строк из массива `parts` разделены строкой `sep`. Владение результатом переходит к вызывающему. Выделяйте ровно столько байт, сколько нужно. При `n == 0` верните пустую строку (тоже из `malloc`).

Программа читает слова до конца ввода (по одному `scanf("%63s")`), хранит их в массиве и печатает результат `join` с разделителями `", "`, `"-"` и `""` в квадратных скобках, а также длину первой строки.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char *join(const char **parts, size_t n, const char *sep)
{

}

int main(void)
{
    char words[20][64];
    const char *ptrs[20];
    size_t n = 0;

    while (n < 20 && scanf("%63s", words[n]) == 1) {
        ptrs[n] = words[n];
        n++;
    }
    const char *seps[] = {", ", "-", ""};
    for (int i = 0; i < 3; i++) {
        char *s = join(ptrs, n, seps[i]);
        if (s == NULL)
            return 1;
        if (i == 0)
            printf("length %zu\n", strlen(s));
        printf("[%s]\n", s);
        free(s);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* join: the caller owns the returned string and must free it */
char *join(const char **parts, size_t n, const char *sep)
{
    size_t seplen = strlen(sep), total = 1;     /* 1 for '\0' */
    char *result, *p;

    for (size_t i = 0; i < n; i++)
        total += strlen(parts[i]) + (i > 0 ? seplen : 0);
    if ((result = malloc(total)) == NULL)
        return NULL;
    p = result;
    for (size_t i = 0; i < n; i++) {
        if (i > 0) {
            memcpy(p, sep, seplen);
            p += seplen;
        }
        size_t len = strlen(parts[i]);
        memcpy(p, parts[i], len);
        p += len;
    }
    *p = '\0';
    return result;
}

int main(void)
{
    char words[20][64];
    const char *ptrs[20];
    size_t n = 0;

    while (n < 20 && scanf("%63s", words[n]) == 1) {
        ptrs[n] = words[n];
        n++;
    }
    const char *seps[] = {", ", "-", ""};
    for (int i = 0; i < 3; i++) {
        char *s = join(ptrs, n, seps[i]);
        if (s == NULL)
            return 1;
        if (i == 0)
            printf("length %zu\n", strlen(s));
        printf("[%s]\n", s);
        free(s);
    }
    return 0;
}
---tests
stdin: red green blue
stdout:
length 16
[red, green, blue]
[red-green-blue]
[redgreenblue]
===
stdin: solo
stdout:
length 4
[solo]
[solo]
[solo]
===
stdin:
stdout:
length 0
[]
[]
[]
---hint
Два прохода: сначала сложите длины всех частей, разделителей (их `n - 1`) и `1` для `'\0'`; потом выделите память и копируйте с движущимся указателем `p`.
````

````task
id: ptr-ex-3-8
title: Упражнение P3-8. Разбиение строки
---
Напишите функцию

```c
char **split(const char *s, char delim, size_t *count);
```

Она делит строку по символу `delim` и возвращает **массив указателей на копии** частей (каждая — отдельная строка из `malloc`), а в `*count` записывает число частей. Пустые части между соседними разделителями сохраняются. Массив растёт удвоением через `realloc`. Также напишите `void free_split(char **parts, size_t count)`, которая освобождает всё.

Программа читает разделитель (первый символ первой строки) и строки до конца ввода. Для каждой строки печатает число частей и сами части в `<>`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char **split(const char *s, char delim, size_t *count)
{

}

void free_split(char **parts, size_t count)
{

}

int main(void)
{
    char line[200];
    char delim;

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    delim = line[0];
    while (fgets(line, sizeof line, stdin)) {
        size_t n;
        line[strcspn(line, "\n")] = '\0';
        char **parts = split(line, delim, &n);
        if (parts == NULL)
            return 1;
        printf("%zu:", n);
        for (size_t i = 0; i < n; i++)
            printf(" <%s>", parts[i]);
        printf("\n");
        free_split(parts, n);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void free_split(char **parts, size_t count)
{
    if (parts == NULL)
        return;
    for (size_t i = 0; i < count; i++)
        free(parts[i]);
    free(parts);
}

char **split(const char *s, char delim, size_t *count)
{
    char **parts = NULL;
    size_t n = 0, cap = 0;

    for (;;) {
        const char *end = strchr(s, delim);
        size_t len = end ? (size_t)(end - s) : strlen(s);
        char *piece;

        if (n == cap) {
            size_t new_cap = cap ? 2 * cap : 4;
            char **tmp = realloc(parts, new_cap * sizeof *tmp);
            if (tmp == NULL) {
                free_split(parts, n);
                return NULL;
            }
            parts = tmp;
            cap = new_cap;
        }
        if ((piece = malloc(len + 1)) == NULL) {
            free_split(parts, n);
            return NULL;
        }
        memcpy(piece, s, len);
        piece[len] = '\0';
        parts[n++] = piece;
        if (end == NULL)
            break;
        s = end + 1;
    }
    *count = n;
    return parts;
}

int main(void)
{
    char line[200];
    char delim;

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    delim = line[0];
    while (fgets(line, sizeof line, stdin)) {
        size_t n;
        line[strcspn(line, "\n")] = '\0';
        char **parts = split(line, delim, &n);
        if (parts == NULL)
            return 1;
        printf("%zu:", n);
        for (size_t i = 0; i < n; i++)
            printf(" <%s>", parts[i]);
        printf("\n");
        free_split(parts, n);
    }
    return 0;
}
---tests
stdin: ,\na,b,c\nname,,age,\nsingle\n
stdout:
3: <a> <b> <c>
4: <name> <> <age> <>
1: <single>
===
stdin: :\nusr:local:bin:x:y:z
stdout:
6: <usr> <local> <bin> <x> <y> <z>
---hint
Цикл: найдите следующий разделитель `strchr(s, delim)`. Длина части — расстояние до него или до конца строки. Скопируйте часть в новый блок `len + 1` байт, добавьте указатель в массив и перейдите за разделитель.
---hint
При любой ошибке выделения освободите всё, что уже выделено, и верните `NULL`: у вызывающего не должно остаться наполовину построенного результата.
````
