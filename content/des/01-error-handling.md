---
id: des-1-1
title: Ошибки внутри функции
summary: Почему обработка ошибок захламляет код, разделение функции, сторожевые проверки в начале, «вернуться с победой или не вернуться», освобождение ресурсов через goto, запись об очистке, создание и уничтожение объекта отдельными функциями.
sources: Preschern C. «Fluent C» (2022), гл. 1 («Error Handling»: Function Split, Guard Clause, Samurai Principle, Goto Error Handling, Cleanup Record, Object-Based Error Handling)
---

## Где прячется сложность

Сам алгоритм занимает несколько строк, а вокруг него — проверки аргументов, открытие файлов, выделение памяти, освобождение при каждом выходе. В Си нет исключений и деструкторов, поэтому эта работа пишется руками, и именно в ней больше всего ошибок: забытый `fclose` на одном из путей, утечка памяти после второй неудачи, двойное освобождение.

В этом уроке — приёмы, которые делают такой код **читаемым**. Каждый решает одну проблему и создаёт свою; их применяют по очереди, пока код не станет простым.

## Разделить функцию

Первое средство — самое скучное: если функция делает три дела, сделайте из неё три функции. Отдельную часть легче назвать, проверить и использовать снова (*function split*).

```c
#include <stdio.h>
#include <string.h>
#include <ctype.h>

/* One job: is the character a vowel? */
static int is_vowel(char c)
{
    return strchr("aeiou", tolower((unsigned char)c)) != NULL;
}

/* One job: count vowels in a word. */
static int count_vowels(const char *word)
{
    int n = 0;

    for (; *word != '\0'; word++) {
        n += is_vowel(*word);
    }
    return n;
}

int main(void)
{
    const char *words[] = { "Interface", "rhythm", "queue" };

    for (int i = 0; i < 3; i++) {
        printf("%-10s %d\n", words[i], count_vowels(words[i]));
    }
    return 0;
}
```

## Сторожевые проверки

Проверки, без которых работать нельзя, ставят **в начало** и сразу выходят (*guard clause*). Основной код тогда не сидит внутри трёх `if`:

```c
#include <stdio.h>
#include <stddef.h>

typedef enum { AVG_OK, AVG_NULL, AVG_EMPTY } avg_status_t;

/* Average of n numbers, rounded toward zero. */
static avg_status_t average(const int a[], size_t n, int *result)
{
    if (a == NULL || result == NULL) {
        return AVG_NULL;                /* guard: nothing to work with */
    }
    if (n == 0) {
        return AVG_EMPTY;               /* guard: the average is not defined */
    }

    long sum = 0;                       /* the main path, not nested */

    for (size_t i = 0; i < n; i++) {
        sum += a[i];
    }
    *result = (int)(sum / (long)n);
    return AVG_OK;
}

int main(void)
{
    int a[] = { 4, 8, 15, 16, 23, 42 }, r = 0;

    printf("%d", (int)average(a, 6, &r));
    printf(" -> %d\n", r);
    printf("%d %d\n", (int)average(a, 0, &r), (int)average(NULL, 3, &r));
    return 0;
}
```

Правило «один выход из функции» (урок [Управление по MISRA](#/l/emb-1-3)) с этим спорит. В прошивках по стандартам безопасности его соблюдают; в остальном коде ранний выход из проверок обычно читается лучше. Важно одно: выбрать стиль на весь проект.

## Победить или не вернуться

Вернули код ошибки — но вызывающий может его не проверить, и программа пойдёт дальше с мусором. Если ошибка означает **ошибку программиста** (нарушен договор функции: `NULL` там, где его быть не может, индекс за границей), то продолжать бессмысленно. «Принцип самурая»: функция либо выполняет работу, либо останавливает программу.

```c norun
#include <assert.h>
#include <stdlib.h>

void stack_push(stack_t *s, int value)
{
    assert(s != NULL);                  /* a bug in the caller: stop right here */
    if (s->count == STACK_SIZE) {
        fprintf(stderr, "stack overflow\n");
        abort();                        /* also a bug: the stack was sized wrongly */
    }
    s->items[s->count++] = value;
}
```

Плюсы: ошибку видно сразу и в том месте, где она случилась, а не через полчаса далеко отсюда. Минусы: аварийная остановка годится не везде. Библиотека не вправе завершать чужую программу, а прибор не вправе «упасть» — у него безопасное состояние и перезапуск (урок [Отказы](#/l/emb-3-1)). Поэтому различают:

- **ошибку программиста** — `assert`, остановка;
- **ожидаемую ошибку среды** — нет файла, кончилась память, пришли плохие данные. Её возвращают вызывающему, он решает (следующий урок).

## Освобождение через goto

Функция берёт несколько ресурсов по очереди. Если третий не дался, надо освободить первые два, если второй — первый. С вложенными `if` код съезжает вправо, с повторением очистки в каждой ветке — легко ошибиться. Классический приём (так написано ядро Linux): одна точка очистки в конце, `goto` к нужной её ступени (*goto error handling*).

```c
#include <stdio.h>
#include <stdlib.h>

/* Pretends that the n-th acquisition fails. */
static int fail_at;

static void *get(int step, const char *what)
{
    void *p = NULL;

    if (step != fail_at) {
        p = malloc(16);
        printf("  got %s\n", what);
    } else {
        printf("  no %s\n", what);
    }
    return p;
}

static int work(void)
{
    int status = -1;
    void *a = get(1, "buffer");

    if (a == NULL) {
        goto out;
    }
    void *b = get(2, "table");

    if (b == NULL) {
        goto free_a;
    }
    void *c = get(3, "index");

    if (c == NULL) {
        goto free_b;
    }
    printf("  working\n");
    status = 0;
    free(c);
    printf("  freed index\n");
free_b:
    free(b);
    printf("  freed table\n");
free_a:
    free(a);
    printf("  freed buffer\n");
out:
    return status;
}

int main(void)
{
    for (fail_at = 4; fail_at >= 2; fail_at--) {
        printf("fail at %d:\n", fail_at);
        printf("status %d\n", work());
    }
    return 0;
}
```

Ступени очистки идут в порядке, **обратном** захвату. `goto` здесь прыгает только вперёд и только вниз к очистке — это единственное его применение, которое принимают почти все стандарты кода (MISRA C:2012, правило 15.1, всё равно советует обходиться без него).

## Запись об очистке

Если ресурсов много и одни зависят от других, вместо цепочки меток можно **помнить**, что уже получено, и в конце освобождать только это (*cleanup record*). Удобнее всего, когда «не получено» имеет естественное значение: `NULL` у указателя, `-1` у дескриптора. `free(NULL)` по стандарту ничего не делает, а для `fclose` нужна проверка:

```c norun
FILE *in = NULL, *out = NULL;
char *buffer = NULL;
int status = -1;

if ((in = fopen(src, "rb")) != NULL &&
    (out = fopen(dst, "wb")) != NULL &&
    (buffer = malloc(BUFFER_SIZE)) != NULL) {
    status = copy(in, out, buffer);
}
free(buffer);                           /* free(NULL) is fine */
if (out != NULL) { fclose(out); }
if (in != NULL)  { fclose(in); }
return status;
```

## Объект с созданием и уничтожением

Самое сильное средство — вынести захват и освобождение в **отдельные функции**, как конструктор и деструктор: `parser_create` получает всё, что нужно, или ничего; `parser_destroy` освобождает всё. Код, который пользуется объектом, ошибками захвата вообще не занят:

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char *text;                         /* a copy of the input */
    size_t *starts;                     /* where each word begins */
    size_t words;
} parser_t;

/* Gets everything or nothing: on failure nothing is left allocated. */
static parser_t *parser_create(const char *text)
{
    parser_t *p = calloc(1, sizeof *p);

    if (p != NULL) {
        size_t len = strlen(text);

        p->text = malloc(len + 1);
        p->starts = malloc((len / 2 + 1) * sizeof p->starts[0]);
        if (p->text == NULL || p->starts == NULL) {
            free(p->text);
            free(p->starts);
            free(p);
            p = NULL;
        } else {
            memcpy(p->text, text, len + 1);
        }
    }
    return p;
}

static void parser_destroy(parser_t *p)
{
    if (p != NULL) {
        free(p->text);
        free(p->starts);
        free(p);
    }
}

static void parser_split(parser_t *p)
{
    int inside = 0;

    for (size_t i = 0; p->text[i] != '\0'; i++) {
        if (p->text[i] == ' ') {
            p->text[i] = '\0';
            inside = 0;
        } else if (!inside) {
            p->starts[p->words++] = i;
            inside = 1;
        }
    }
}

int main(void)
{
    parser_t *p = parser_create("one  two three");

    if (p == NULL) {
        return 1;
    }
    parser_split(p);
    for (size_t i = 0; i < p->words; i++) {
        printf("[%s]", p->text + p->starts[i]);
    }
    printf("\n");
    parser_destroy(p);
    return 0;
}
```

`parser_destroy(NULL)` безопасен, как `free(NULL)`: вызывающему не нужна лишняя проверка. Слов в строке длины `len` не больше `len / 2 + 1` — этого хватает для массива начал.

Связка «создать — пользоваться — уничтожить» — основа следующих уроков: из неё вырастают владение, непрозрачные типы и объекты.

```quiz
? Что делает сторожевая проверка?
+ проверяет обязательные условия в начале и сразу выходит, если они не выполнены
- повторяет вызов при ошибке
- записывает ошибку в журнал

? Функция получила `NULL`, хотя по договору он недопустим. Что подходит лучше?
+ assert: это ошибка программиста
- вернуть код ошибки и надеяться на проверку
- молча ничего не делать

? В каком порядке идут метки очистки после goto?
+ обратном порядку захвата ресурсов
- в порядке захвата
- в любом

? Что делает `free(NULL)`?
+ ничего
- падает
- освобождает последний выделенный блок
```

## Упражнения

````task
id: des-ex-1-1
title: Упражнение D1-1. Очистка через goto
---
Функция `int load(int fail)` по очереди получает три ресурса: `open_file`, `alloc_buffer`, `lock_device`. Каждый «получатель» печатает, что получил, и возвращает 1 — или, если его номер равен `fail`, печатает отказ и возвращает 0. Освобождают их `close_file`, `free_buffer`, `unlock_device`.

Если все три получены — напечатать `  work` и освободить всё, вернуть 0. Если какой-то не получен — освободить **только** полученные, в обратном порядке, вернуть номер неудачного шага. Используйте `goto` к меткам очистки.
---starter
#include <stdio.h>

static int open_file(int fail)     { if (fail == 1) { printf("  no file\n"); return 0; } printf("  file\n"); return 1; }
static int alloc_buffer(int fail)  { if (fail == 2) { printf("  no buffer\n"); return 0; } printf("  buffer\n"); return 1; }
static int lock_device(int fail)   { if (fail == 3) { printf("  no device\n"); return 0; } printf("  device\n"); return 1; }
static void close_file(void)       { printf("  close file\n"); }
static void free_buffer(void)      { printf("  free buffer\n"); }
static void unlock_device(void)    { printf("  unlock device\n"); }

int load(int fail)
{
    return 0;
}

int main(void)
{
    int fail;

    while (scanf("%d", &fail) == 1) {
        printf("fail %d:\n", fail);
        printf("result %d\n", load(fail));
    }
    return 0;
}
---solution
#include <stdio.h>

static int open_file(int fail)     { if (fail == 1) { printf("  no file\n"); return 0; } printf("  file\n"); return 1; }
static int alloc_buffer(int fail)  { if (fail == 2) { printf("  no buffer\n"); return 0; } printf("  buffer\n"); return 1; }
static int lock_device(int fail)   { if (fail == 3) { printf("  no device\n"); return 0; } printf("  device\n"); return 1; }
static void close_file(void)       { printf("  close file\n"); }
static void free_buffer(void)      { printf("  free buffer\n"); }
static void unlock_device(void)    { printf("  unlock device\n"); }

int load(int fail)
{
    int result = 0;

    if (!open_file(fail)) {
        result = 1;
        goto out;
    }
    if (!alloc_buffer(fail)) {
        result = 2;
        goto close;
    }
    if (!lock_device(fail)) {
        result = 3;
        goto release;
    }
    printf("  work\n");
    unlock_device();
release:
    free_buffer();
close:
    close_file();
out:
    return result;
}

int main(void)
{
    int fail;

    while (scanf("%d", &fail) == 1) {
        printf("fail %d:\n", fail);
        printf("result %d\n", load(fail));
    }
    return 0;
}
---rules
require /\bgoto\b/ Используйте goto к меткам очистки.
---tests
stdin: 0 3
stdout:
fail 0:
  file
  buffer
  device
  work
  unlock device
  free buffer
  close file
result 0
fail 3:
  file
  buffer
  no device
  free buffer
  close file
result 3
===
stdin: 2 1
stdout:
fail 2:
  file
  no buffer
  close file
result 2
fail 1:
  no file
result 1
---hint
Метки очистки идут в конце функции в порядке, обратном захвату: сначала `unlock_device`, потом `free_buffer`, потом `close_file`. Неудачный шаг прыгает на метку, с которой начинается освобождение уже полученного.
````

````task
id: des-ex-1-2
title: Упражнение D1-2. Создать и уничтожить
---
Напишите объект «таблица счётчиков слов» с двумя функциями:

- `counter_t *counter_create(size_t capacity)` — выделить структуру и массив на `capacity` слов (каждое до 15 букв). Если `capacity` равно 0 или память не выделилась, вернуть `NULL`, ничего не оставив выделенным.
- `void counter_destroy(counter_t *c)` — освободить всё; `NULL` допустим.

Функции `counter_add` и `main` готовы. Ввод: ёмкость, затем слова; вывод — слова с числом повторов в порядке первого появления, а лишние новые слова отбрасываются с сообщением `full`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char word[16];
    int count;
} entry_t;

typedef struct {
    entry_t *items;
    size_t used, capacity;
} counter_t;

counter_t *counter_create(size_t capacity)
{
    return NULL;
}

void counter_destroy(counter_t *c)
{
}

/* Returns 0 if the table is full and the word is new. */
static int counter_add(counter_t *c, const char *word)
{
    for (size_t i = 0; i < c->used; i++) {
        if (strcmp(c->items[i].word, word) == 0) {
            c->items[i].count++;
            return 1;
        }
    }
    if (c->used == c->capacity) {
        return 0;
    }
    strncpy(c->items[c->used].word, word, 15);
    c->items[c->used].word[15] = '\0';
    c->items[c->used].count = 1;
    c->used++;
    return 1;
}

int main(void)
{
    unsigned capacity;
    char word[16];

    if (scanf("%u", &capacity) != 1) {
        return 1;
    }
    counter_t *c = counter_create(capacity);

    if (c == NULL) {
        printf("no table\n");
        counter_destroy(c);
        return 0;
    }
    while (scanf("%15s", word) == 1) {
        if (!counter_add(c, word)) {
            printf("full: %s\n", word);
        }
    }
    for (size_t i = 0; i < c->used; i++) {
        printf("%s %d\n", c->items[i].word, c->items[i].count);
    }
    counter_destroy(c);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char word[16];
    int count;
} entry_t;

typedef struct {
    entry_t *items;
    size_t used, capacity;
} counter_t;

counter_t *counter_create(size_t capacity)
{
    counter_t *c = NULL;

    if (capacity > 0) {
        c = malloc(sizeof *c);
        if (c != NULL) {
            c->items = malloc(capacity * sizeof c->items[0]);
            if (c->items == NULL) {
                free(c);                /* everything or nothing */
                c = NULL;
            } else {
                c->used = 0;
                c->capacity = capacity;
            }
        }
    }
    return c;
}

void counter_destroy(counter_t *c)
{
    if (c != NULL) {
        free(c->items);
        free(c);
    }
}

/* Returns 0 if the table is full and the word is new. */
static int counter_add(counter_t *c, const char *word)
{
    for (size_t i = 0; i < c->used; i++) {
        if (strcmp(c->items[i].word, word) == 0) {
            c->items[i].count++;
            return 1;
        }
    }
    if (c->used == c->capacity) {
        return 0;
    }
    strncpy(c->items[c->used].word, word, 15);
    c->items[c->used].word[15] = '\0';
    c->items[c->used].count = 1;
    c->used++;
    return 1;
}

int main(void)
{
    unsigned capacity;
    char word[16];

    if (scanf("%u", &capacity) != 1) {
        return 1;
    }
    counter_t *c = counter_create(capacity);

    if (c == NULL) {
        printf("no table\n");
        counter_destroy(c);
        return 0;
    }
    while (scanf("%15s", word) == 1) {
        if (!counter_add(c, word)) {
            printf("full: %s\n", word);
        }
    }
    for (size_t i = 0; i < c->used; i++) {
        printf("%s %d\n", c->items[i].word, c->items[i].count);
    }
    counter_destroy(c);
    return 0;
}
---tests
stdin: 3 to be or not to be
stdout:
full: not
to 2
be 2
or 1
===
stdin: 0 a b
stdout:
no table
===
stdin: 5 x x x
stdout:
x 3
---hint
Если структура выделилась, а массив нет, освободите структуру перед возвратом `NULL`. В `counter_destroy` сначала массив, потом структуру.
````
