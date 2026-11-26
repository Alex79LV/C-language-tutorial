---
id: flexible-arrays
title: Массивы переменной длины и гибкий массив
summary: Массив с длиной из переменной, его опасности, параметр-матрица любого размера, двумерный массив в динамической памяти одним блоком, гибкий массив в конце структуры, выделение и копирование.
sources: Прата, гл. 10 («Variable-Length Arrays»), 14 («Flexible Array Members»); King, гл. 8.3, 12.5, 17.9; Сикорд, гл. 6 («Структуры с гибкими массивами», «Другие виды динамически выделяемой памяти»)
---

## Длина из переменной

В C99 длина локального массива может быть известна только при выполнении. Такой массив называют **VLA** (*variable-length array*):

```c debug stdin="5"
#include <stdio.h>

int main(void)
{
    int n;

    if (scanf("%d", &n) != 1 || n < 1 || n > 100) {
        return 1;
    }
    int squares[n];                     /* the length is not a constant */

    for (int i = 0; i < n; i++) {
        squares[i] = i * i;
    }
    printf("%d bytes, last %d\n", (int)sizeof squares, squares[n - 1]);
    return 0;
}
```

Длина «переменная» только в момент создания: потом изменить её нельзя. `sizeof` такого массива вычисляется при выполнении.

## Почему VLA не любят

VLA живёт в **стеке**, а стек маленький: обычно 1–8 МБ на компьютере и единицы килобайт на микроконтроллере. Если `n` придёт извне и окажется огромным, программа аварийно завершится, и **проверить** это нельзя: `NULL` никто не вернёт.

Кроме того, VLA нельзя инициализировать списком, нельзя сделать `static` или глобальным, а компиляторы C11 вправе их не поддерживать.

Практика такая: для данных неизвестного размера — `malloc`, для маленьких — массив постоянной длины. MISRA C:2012 (правило 18.8) и Barr Group VLA запрещают.

## Где VLA полезны: параметры

А вот **тип** с переменной длиной очень удобен: функция принимает матрицу любого размера.

```c
#include <stdio.h>

static int trace(int rows, int cols, int m[rows][cols])
{
    int sum = 0;

    for (int i = 0; i < rows && i < cols; i++) {
        sum += m[i][i];
    }
    return sum;
}

int main(void)
{
    int a[2][3] = { { 1, 2, 3 }, { 4, 5, 6 } };
    int b[3][3] = { { 1, 0, 0 }, { 0, 1, 0 }, { 0, 0, 1 } };

    printf("%d %d\n", trace(2, 3, a), trace(3, 3, b));
    return 0;
}
```

Массив здесь не создаётся: `m` — указатель, а `cols` нужна компилятору, чтобы найти строку. Размеры в списке параметров должны стоять **раньше** матрицы.

То же с указателем: двумерный массив в динамической памяти **одним** блоком.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int rows = 3, cols = 4;
    int (*m)[cols] = malloc((size_t)rows * sizeof *m);      /* one block */

    if (m == NULL) {
        return 1;
    }
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
            m[r][c] = r * 10 + c;
        }
    }
    printf("%d %d\n", m[2][3], (int)sizeof *m);
    free(m);                                                /* one free */
    return 0;
}
```

`m` — указатель на строку из `cols` элементов. Один `malloc`, один `free`, все данные подряд, обычная запись `m[r][c]`.

## Гибкий массив

Часто нужна структура, за которой сразу лежат данные неизвестной длины: сообщение, строка с длиной, пакет. Последним членом структуры можно объявить массив **без размера**:

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    size_t length;
    char text[];                /* flexible array member */
} message_t;

static message_t *message_create(const char *text)
{
    size_t n = strlen(text);
    message_t *m = malloc(sizeof *m + n + 1);       /* the struct and the data */

    if (m != NULL) {
        m->length = n;
        memcpy(m->text, text, n + 1);
    }
    return m;
}

int main(void)
{
    message_t *m = message_create("flexible");

    if (m == NULL) {
        return 1;
    }
    printf("%d '%s' %d\n", (int)m->length, m->text, (int)sizeof(message_t));
    free(m);
    return 0;
}
```

Сравните с полем-указателем `char *text`:

| | Гибкий массив | Указатель |
|---|---|---|
| вызовов `malloc` и `free` | один | два |
| данные | сразу за структурой | где-то в другом месте |
| увеличить | `realloc` всей структуры | `realloc` только данных |
| массив таких структур | нельзя | можно |

Правила: гибкий массив — **последний** член, перед ним есть хотя бы один другой; `sizeof` его не учитывает; присваивание структур его **не копирует**:

```c norun
*a = *b;                /* copies length only, not text */
memcpy(a, b, sizeof *b + b->length + 1);        /* this copies everything */
```

> [!EMBEDDED]
> Гибкий массив — точная картина пакета: заголовок и данные переменной длины в одном буфере. Динамической памяти при этом может не быть: структуру накладывают на статический буфер. MISRA C:2012 (18.7) гибкие массивы запрещает, потому что `sizeof` и копирование ведут себя неожиданно; отступления оформляют.

```quiz
? Где живёт VLA?
+ в стеке
- в куче
- в области глобальных данных

? Можно ли узнать, что для VLA не хватило памяти?
+ нет
- да, будет `NULL`
- да, через `errno`

? Где объявить `cols` в `f(…, int m[rows][cols])`?
+ раньше `m`
- позже `m`
- глобально

? Что даёт `sizeof` структуры с гибким массивом?
+ размер без массива
- размер вместе с данными
- ошибку компиляции

? Что копирует `*a = *b` для структуры с гибким массивом?
+ только обычные поля
- всё
- ничего
```

## Практика

````task
id: matrix-transpose
title: Транспонирование матрицы
---
Напишите функцию `void transpose(int rows, int cols, const int a[rows][cols], int b[cols][rows])`. Программа читает размеры (от 1 до 50) и матрицу, выделяет **обе** матрицы одним блоком каждая (`int (*a)[cols] = malloc(…)`) и печатает результат, числа через пробел.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int rows, cols;

    if (scanf("%d %d", &rows, &cols) != 2) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

static void transpose(int rows, int cols, int a[rows][cols], int b[cols][rows])
{
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
            b[c][r] = a[r][c];
        }
    }
}

int main(void)
{
    int rows, cols;

    if (scanf("%d %d", &rows, &cols) != 2 || rows < 1 || cols < 1 || rows > 50 || cols > 50) {
        return 1;
    }
    int (*a)[cols] = malloc((size_t)rows * sizeof *a);
    int (*b)[rows] = malloc((size_t)cols * sizeof *b);

    if (a == NULL || b == NULL) {
        free(a);
        free(b);
        return 1;
    }
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
            if (scanf("%d", &a[r][c]) != 1) {
                a[r][c] = 0;
            }
        }
    }
    transpose(rows, cols, a, b);
    for (int r = 0; r < cols; r++) {
        for (int c = 0; c < rows; c++) {
            printf("%d%c", b[r][c], (c == rows - 1) ? '\n' : ' ');
        }
    }
    free(a);
    free(b);
    return 0;
}
---rules
require /\(\s*\*\s*\w+\s*\)\s*\[\s*\w+\s*\]\s*=\s*malloc/ Матрица выделена одним блоком через указатель на строку.
require /\bfree\s*\([\s\S]*\bfree\s*\(/ Обе матрицы освобождаются.
---tests
stdin: 2 3\n1 2 3\n4 5 6
stdout:
1 4
2 5
3 6
===
stdin: 1 4\n7 8 9 10
stdout:
7
8
9
10
===
stdin: 3 1 5 6 7
stdout:
5 6 7
---hint
`int (*a)[cols] = malloc(rows * sizeof *a)`: элемент — целая строка. Результат имеет размер `cols` на `rows`.
````

````task
id: text-vector
title: Буфер в одном блоке
---
Структура `buffer_t` содержит `length`, `capacity` и гибкий массив символов. Напишите:

- `buffer_t *buffer_create(size_t capacity)` — пустой буфер (строка `""`), `NULL` при нехватке памяти;
- `buffer_t *buffer_append(buffer_t *b, const char *s)` — дописать строку; если не хватает места, увеличить ёмкость вдвое (сколько потребуется раз) через `realloc` и вернуть **новый** адрес; при неудаче — `NULL`, старый буфер остаётся.

`main` не меняйте.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    size_t length;              /* without the final '\0' */
    size_t capacity;            /* how many characters fit, without '\0' */
    char data[];
} buffer_t;

buffer_t *buffer_create(size_t capacity)
{
    return NULL;
}

buffer_t *buffer_append(buffer_t *b, const char *s)
{
    return NULL;
}

int main(void)
{
    char word[50];
    buffer_t *b = buffer_create(4);

    if (b == NULL) {
        return 1;
    }
    while (scanf("%49s", word) == 1) {
        buffer_t *bigger = buffer_append(b, word);

        if (bigger == NULL) {
            break;
        }
        b = bigger;
        printf("%d/%d %s\n", (int)b->length, (int)b->capacity, b->data);
    }
    free(b);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    size_t length;              /* without the final '\0' */
    size_t capacity;            /* how many characters fit, without '\0' */
    char data[];
} buffer_t;

buffer_t *buffer_create(size_t capacity)
{
    buffer_t *b = malloc(sizeof *b + capacity + 1);

    if (b != NULL) {
        b->length = 0;
        b->capacity = capacity;
        b->data[0] = '\0';
    }
    return b;
}

buffer_t *buffer_append(buffer_t *b, const char *s)
{
    size_t n = strlen(s);
    size_t capacity = b->capacity;

    while (b->length + n > capacity) {
        capacity *= 2;
    }
    if (capacity != b->capacity) {
        buffer_t *bigger = realloc(b, sizeof *b + capacity + 1);

        if (bigger == NULL) {
            return NULL;
        }
        b = bigger;
        b->capacity = capacity;
    }
    memcpy(b->data + b->length, s, n + 1);
    b->length += n;
    return b;
}

int main(void)
{
    char word[50];
    buffer_t *b = buffer_create(4);

    if (b == NULL) {
        return 1;
    }
    while (scanf("%49s", word) == 1) {
        buffer_t *bigger = buffer_append(b, word);

        if (bigger == NULL) {
            break;
        }
        b = bigger;
        printf("%d/%d %s\n", (int)b->length, (int)b->capacity, b->data);
    }
    free(b);
    return 0;
}
---rules
require /char\s+data\s*\[\s*\]/ Данные лежат в гибком массиве.
require /\brealloc\s*\(/ Буфер растёт через `realloc`.
---tests
stdin: ab cd e fghijklmnopq
stdout:
2/4 ab
4/4 abcd
5/8 abcde
17/32 abcdefghijklmnopq
===
stdin: abcdefghi
stdout:
9/16 abcdefghi
---hint
Размер блока — `sizeof *b + capacity + 1`. Пока `length + n` больше ёмкости, удваивайте её, потом один раз `realloc`.
````
