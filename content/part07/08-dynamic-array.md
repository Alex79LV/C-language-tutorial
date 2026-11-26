---
id: dynamic-array
title: Растущий массив
summary: realloc и почему результат нельзя сразу присваивать, массив с длиной и ёмкостью, удвоение, чтение ввода неизвестной длины, массив строк в куче, освобождение по частям.
sources: Прата, гл. 12 («Allocated Memory»); King, гл. 17.3; Reek «Pointers on C», гл. 11; Mailund «Pointers in C Programming» (2021), гл. 9 («Dynamic Arrays»); Кочан, гл. 17
---

## realloc

`realloc(p, n)` меняет размер блока. Если рядом есть место, блок расширяется; если нет — данные **переезжают**, и адрес меняется.

```c debug
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *a = malloc(2 * sizeof *a);

    if (a == NULL) {
        return 1;
    }
    a[0] = 10;
    a[1] = 20;

    int *bigger = realloc(a, 4 * sizeof *a);
    if (bigger == NULL) {               /* a is still valid here */
        free(a);
        return 1;
    }
    a = bigger;
    a[2] = 30;
    a[3] = 40;
    printf("%d %d %d %d\n", a[0], a[1], a[2], a[3]);
    free(a);
    return 0;
}
```

> [!WARNING]
> Не пишите `a = realloc(a, …)`. Если памяти не хватит, `realloc` вернёт `NULL`, **старый блок останется живым**, а вы потеряете его адрес: утечка. Результат кладут в отдельную переменную, проверяют и только потом присваивают.

Ещё два полезных факта: `realloc(NULL, n)` работает как `malloc(n)`, а указатели **внутрь** старого блока после переезда недействительны.

## Длина и ёмкость

Увеличивать массив на один элемент при каждом добавлении расточительно: в худшем случае каждый раз копируются все данные. Поэтому выделяют с запасом и помнят два числа:

- **длина** (`count`) — сколько элементов занято;
- **ёмкость** (`capacity`) — сколько помещается.

Когда место кончилось, ёмкость **удваивают**:

```c debug
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct {
    int *data;
    int count;
    int capacity;
} vector_t;

void vector_init(vector_t *v)
{
    v->data = NULL;
    v->count = 0;
    v->capacity = 0;
}

bool vector_push(vector_t *v, int value)
{
    if (v->count == v->capacity) {
        int capacity = (v->capacity == 0) ? 2 : v->capacity * 2;
        int *data = realloc(v->data, capacity * sizeof *data);

        if (data == NULL) {
            return false;               /* the old data are intact */
        }
        v->data = data;
        v->capacity = capacity;
        printf("(capacity %d) ", capacity);
    }
    v->data[v->count] = value;
    v->count++;
    return true;
}

void vector_free(vector_t *v)
{
    free(v->data);
    vector_init(v);                     /* safe to use again */
}

int main(void)
{
    vector_t v;

    vector_init(&v);
    for (int i = 1; i <= 6; i++) {
        vector_push(&v, i * 11);
    }
    printf("\n");
    for (int i = 0; i < v.count; i++) {
        printf("%d ", v.data[i]);
    }
    printf("\n");
    vector_free(&v);
    return 0;
}
```

На миллион добавлений придётся около двадцати перевыделений. В среднем каждое добавление стоит постоянное время — приём стоит запомнить.

Остальная программа пользуется функциями `vector_…` и не знает, как устроена память внутри.

## Строка неизвестной длины

Тем же способом читают строку, длина которой заранее не известна:

```c stdin="a rather long line of text\nsecond"
#include <stdio.h>
#include <stdlib.h>

/* Reads a line without the newline. The caller must free the result. NULL: end of input or no memory. */
char *read_line(void)
{
    int count = 0, capacity = 8;
    char *s = malloc(capacity);
    int c;

    if (s == NULL) {
        return NULL;
    }
    while ((c = getchar()) != EOF && c != '\n') {
        if (count + 1 == capacity) {            /* keep room for the zero */
            char *bigger = realloc(s, capacity * 2);

            if (bigger == NULL) {
                free(s);
                return NULL;
            }
            s = bigger;
            capacity *= 2;
        }
        s[count] = (char)c;
        count++;
    }
    if (c == EOF && count == 0) {
        free(s);
        return NULL;
    }
    s[count] = '\0';
    return s;
}

int main(void)
{
    char *line;

    while ((line = read_line()) != NULL) {
        printf("[%s]\n", line);
        free(line);
    }
    return 0;
}
```

## Массив строк

Массив строк в куче — это блок **указателей** и отдельный блок на каждую строку. Освобождать нужно в обратном порядке: сначала строки, потом массив.

```c norun
for (int i = 0; i < count; i++) {
    free(lines[i]);             /* each string */
}
free(lines);                    /* then the array of pointers */
```

Если сначала освободить массив, адреса строк пропадут: обращение `lines[i]` станет ошибкой, а строки — утечкой.

> [!TIP]
> Правило проверки: сколько `malloc` и `calloc` вернули не `NULL`, столько же должно быть `free`. На ПК это проверяют инструментами: `valgrind` в Linux, `-fsanitize=address` в gcc и clang.

```quiz
? Почему нельзя писать `p = realloc(p, n)`?
+ при нехватке памяти адрес старого блока потеряется
- `realloc` не возвращает значение
- блок всегда переезжает

? Ёмкость удваивается, начиная с 2. Какой она станет после 9 добавлений?
= 16

? Что делает `realloc(NULL, 100)`?
+ то же, что `malloc(100)`
- ошибка
- освобождает память

? В каком порядке освобождать массив строк?
+ строки, потом массив указателей
- массив указателей, потом строки
- порядок не важен

? Указатель `p` показывал на элемент массива. Массив увеличили через `realloc`. Можно ли пользоваться `p`?
+ нет, блок мог переехать
- да, элементы не меняются
```

## Практика

````task
id: median-unknown
title: Медиана
---
Прочитайте целые числа до конца ввода (их количество не известно), отсортируйте и напечатайте `count N, median M`. Медиана — средний элемент; при чётном количестве — среднее двух средних с одним знаком после запятой. Формат медианы всегда с одним знаком: `3.0`. Для пустого ввода — `no data`.

Массив растёт через `realloc`.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *a = NULL;
    int count = 0, capacity = 0, x;

    while (scanf("%d", &x) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *a = NULL;
    int count = 0, capacity = 0, x;

    while (scanf("%d", &x) == 1) {
        if (count == capacity) {
            int bigger = (capacity == 0) ? 4 : capacity * 2;
            int *p = realloc(a, bigger * sizeof *p);

            if (p == NULL) {
                free(a);
                printf("out of memory\n");
                return 1;
            }
            a = p;
            capacity = bigger;
        }
        a[count] = x;
        count++;
    }
    if (count == 0) {
        printf("no data\n");
        return 0;
    }
    for (int i = 1; i < count; i++) {
        int v = a[i], j = i;

        while (j > 0 && a[j - 1] > v) {
            a[j] = a[j - 1];
            j--;
        }
        a[j] = v;
    }

    double median = (count % 2 == 1) ? a[count / 2] : (a[count / 2 - 1] + a[count / 2]) / 2.0;
    printf("count %d, median %.1f\n", count, median);
    free(a);
    return 0;
}
---rules
require /\brealloc\s*\(/ Массив растёт через `realloc`.
forbid /\b(\w+)\s*=\s*realloc\s*\(\s*\1\b/ Результат `realloc` сначала проверяют: `p = realloc(p, …)` теряет старый блок.
require /\bfree\s*\(/ Память освобождается.
---tests
stdin: 5 1 3
stdout:
count 3, median 3.0
===
stdin: 4 1 3 2
stdout:
count 4, median 2.5
===
stdin:
stdout:
no data
===
stdin: 9 8 7 6 5 4 3 2 1 0 -1
stdout:
count 11, median 4.0
---hint
Начальные значения `NULL`, 0, 0 подходят: `realloc(NULL, …)` выделит первый блок.
````

````task
id: sort-lines
title: Слова по алфавиту
---
Прочитайте слова до конца ввода (каждое до 99 символов, количество не известно). Сохраните каждое в своём блоке кучи, адреса — в растущем массиве указателей. Отсортируйте **указатели** и напечатайте слова по алфавиту, каждое с новой строки; повторы печатаются один раз со счётчиком: `word x3`.

Вся память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char **words = NULL;
    int count = 0, capacity = 0;
    char text[100];

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char **words = NULL;
    int count = 0, capacity = 0;
    char text[100];

    while (scanf("%99s", text) == 1) {
        if (count == capacity) {
            int bigger = (capacity == 0) ? 4 : capacity * 2;
            char **p = realloc(words, bigger * sizeof *p);

            if (p == NULL) {
                break;
            }
            words = p;
            capacity = bigger;
        }
        words[count] = malloc(strlen(text) + 1);
        if (words[count] == NULL) {
            break;
        }
        strcpy(words[count], text);
        count++;
    }
    for (int i = 1; i < count; i++) {
        char *w = words[i];
        int j = i;

        while (j > 0 && strcmp(words[j - 1], w) > 0) {
            words[j] = words[j - 1];
            j--;
        }
        words[j] = w;
    }
    for (int i = 0; i < count;) {
        int n = 1;

        while (i + n < count && strcmp(words[i], words[i + n]) == 0) {
            n++;
        }
        if (n == 1) {
            printf("%s\n", words[i]);
        } else {
            printf("%s x%d\n", words[i], n);
        }
        i += n;
    }
    for (int i = 0; i < count; i++) {
        free(words[i]);
    }
    free(words);
    return 0;
}
---rules
require /\bmalloc\s*\(\s*strlen/ Под каждое слово выделяется свой блок по длине.
require /\bfree\s*\([\s\S]*\bfree\s*\(/ Освобождаются и слова, и массив указателей.
---tests
stdin: pear apple fig
stdout:
apple
fig
pear
===
stdin: to be or not to be to
stdout:
be x2
not
or
to x3
===
stdin:
stdout:

---hint
Тип массива — `char **`: указатель на первый из указателей. Одинаковые слова после сортировки стоят рядом.
````
