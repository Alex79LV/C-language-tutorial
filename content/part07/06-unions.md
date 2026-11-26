---
id: unions
title: Объединения
summary: Поля в одной и той же памяти, размер объединения, правило «читаем то, что записали», структура с признаком типа, анонимные объединения, просмотр байтов числа.
sources: Прата, гл. 14 («Unions: A Quick Look», «Anonymous Unions»); Кочан, гл. 17 («Working with Unions»); King, гл. 16.4; K&R, разд. 6.8
---

## Одна память на всех

В структуре поля лежат друг за другом. В **объединении** (*union*) все поля лежат **в одном и том же месте**:

```c debug
#include <stdio.h>

union value {
    int i;
    char c;
    int a[3];
};

int main(void)
{
    union value v;

    v.i = 1000;
    printf("%d\n", v.i);
    v.c = 'A';                  /* overwrites part of v.i */
    printf("%c\n", v.c);
    printf("%d\n", (int)sizeof(union value));
    return 0;
}
```

Посмотрите в отладчике: адреса `v.i`, `v.c` и `v.a` одинаковы. Размер объединения — размер самого большого поля.

Отсюда главное правило: **читайте то поле, которое записали последним**. Объединение помнит байты, но не помнит, что они значили.

## Объединение с признаком

Запомнить, что сейчас лежит в объединении, должна сама программа. Для этого его кладут в структуру вместе с **признаком** — перечислением:

```c debug
#include <stdio.h>

typedef enum { VAL_INT, VAL_CHAR, VAL_TEXT } kind_t;

typedef struct {
    kind_t kind;                /* which member is valid now */
    union {
        int number;
        char letter;
        const char *text;
    } u;
} value_t;

void print_value(const value_t *v)
{
    switch (v->kind) {
    case VAL_INT:
        printf("int  %d\n", v->u.number);
        break;
    case VAL_CHAR:
        printf("char '%c'\n", v->u.letter);
        break;
    case VAL_TEXT:
        printf("text \"%s\"\n", v->u.text);
        break;
    }
}

int main(void)
{
    value_t list[3] = {
        { VAL_INT,  { .number = 42 } },
        { VAL_CHAR, { .letter = 'x' } },
        { VAL_TEXT, { .text = "hello" } },
    };

    for (int i = 0; i < 3; i++) {
        print_value(&list[i]);
    }
    return 0;
}
```

Массив хранит значения **разных** типов, а `switch` по признаку выбирает, как их понимать. Так устроены фигуры в графическом редакторе, сообщения между задачами, значения в интерпретаторах.

## Анонимное объединение

Промежуточное имя `u` только мешает. В C11 его можно опустить, и поля объединения станут полями самой структуры:

```c
#include <stdio.h>

typedef enum { SHAPE_CIRCLE, SHAPE_RECT } shape_kind_t;

typedef struct {
    shape_kind_t kind;
    union {
        int radius;                     /* SHAPE_CIRCLE */
        struct {
            int width;                  /* SHAPE_RECT */
            int height;
        };
    };
} shape_t;

int area(const shape_t *s)
{
    switch (s->kind) {
    case SHAPE_CIRCLE:
        return 314 * s->radius * s->radius / 100;
    case SHAPE_RECT:
        return s->width * s->height;
    }
    return 0;
}

int main(void)
{
    shape_t a = { .kind = SHAPE_CIRCLE, .radius = 10 };
    shape_t b = { .kind = SHAPE_RECT, .width = 6, .height = 7 };

    printf("%d %d\n", area(&a), area(&b));
    printf("%d bytes\n", (int)sizeof(shape_t));
    return 0;
}
```

## Байты числа

Чтение **другого** поля в Си допустимо и даёт те же байты, понятые иначе. Этим пользуются, чтобы посмотреть, как число лежит в памяти:

```c
#include <stdio.h>

union bytes {
    unsigned value;
    unsigned char b[4];
};

int main(void)
{
    union bytes u;

    u.value = 0x11223344u;
    for (int i = 0; i < 4; i++) {
        printf("%02X ", u.b[i]);
    }
    printf("\n");
    return 0;
}
```

Младший байт оказался первым: у процессоров x86 и ARM порядок байтов *little-endian*. Результат зависит от процессора, поэтому переносимый код собирает числа сдвигами (урок [Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3)).

> [!EMBEDDED]
> MISRA C не советует объединения (правило 19.2): забытый признак — и данные поняты неправильно, а порядок байтов у каждого процессора свой. Если объединение нужно, держите его внутри одного модуля вместе с признаком и меняйте только через функции.

```quiz
? Чему равен размер?
| union u { char c; int i; int a[5]; };   // int is 4 bytes
= 20

? Что хранит объединение в каждый момент?
+ одно из полей
- все поля сразу
- поля по очереди

? Зачем рядом с объединением признак `kind`?
+ чтобы знать, какое поле сейчас верно
- чтобы объединение занимало меньше места
- этого требует компилятор

? `union { int i; char c; } v; v.i = 5; v.c = 'A';` Что теперь в `v.i`?
+ испорченное значение: изменился один байт
- 5
- 0

? Чем удобно анонимное объединение?
+ к полям обращаются без промежуточного имени
- его нельзя испортить
- оно проверяет признак само
```

## Практика

````task
id: shapes-total
title: Фигуры
---
Строки ввода: `c R` — круг, `r W H` — прямоугольник, `t B H` — треугольник (основание и высота). Площадь круга — `314 * R * R / 100`, треугольника — `B * H / 2` (всё в целых числах).

Прочитайте до 20 фигур в массив структур с признаком и объединением, затем напечатайте площадь каждой, а в конце — `total N`. Неизвестная буква: остаток строки пропускается, печатается `unknown shape` (сразу при чтении).
---starter
#include <stdio.h>

typedef enum { SHAPE_CIRCLE, SHAPE_RECT, SHAPE_TRIANGLE } kind_t;

typedef struct {
    kind_t kind;
    union {
        int radius;
        struct {
            int a;
            int b;
        };
    };
} shape_t;

int area(const shape_t *s)
{
    return 0;
}

int main(void)
{
    shape_t shapes[20];
    int n = 0;

    return 0;
}
---solution
#include <stdio.h>

typedef enum { SHAPE_CIRCLE, SHAPE_RECT, SHAPE_TRIANGLE } kind_t;

typedef struct {
    kind_t kind;
    union {
        int radius;
        struct {
            int a;
            int b;
        };
    };
} shape_t;

int area(const shape_t *s)
{
    switch (s->kind) {
    case SHAPE_CIRCLE:
        return 314 * s->radius * s->radius / 100;
    case SHAPE_RECT:
        return s->a * s->b;
    case SHAPE_TRIANGLE:
        return s->a * s->b / 2;
    }
    return 0;
}

int main(void)
{
    shape_t shapes[20];
    int n = 0, total = 0;
    char letter;

    while (n < 20 && scanf(" %c", &letter) == 1) {
        shape_t s;
        int ok = 0;

        if (letter == 'c') {
            s.kind = SHAPE_CIRCLE;
            ok = scanf("%d", &s.radius) == 1;
        } else if (letter == 'r' || letter == 't') {
            s.kind = (letter == 'r') ? SHAPE_RECT : SHAPE_TRIANGLE;
            ok = scanf("%d %d", &s.a, &s.b) == 2;
        } else {
            int c;

            printf("unknown shape\n");
            while ((c = getchar()) != '\n' && c != EOF) {
            }
        }
        if (ok) {
            shapes[n] = s;
            n++;
        }
    }
    for (int i = 0; i < n; i++) {
        int a = area(&shapes[i]);

        printf("%d\n", a);
        total += a;
    }
    printf("total %d\n", total);
    return 0;
}
---rules
require /\bunion\b/ В программе есть объединение.
require /\bswitch\s*\(\s*\w+\s*->\s*kind\s*\)/ Площадь выбирается через `switch` по признаку.
---tests
stdin: c 10\nr 3 4\nt 5 4
stdout:
314
12
10
total 336
===
stdin: x 1 2 3\nr 2 2\nz\nt 3 3
stdout:
unknown shape
unknown shape
4
4
total 8
---hint
Прочитайте букву через `" %c"`, по ней заполните признак и нужные поля. Остаток строки пропускает цикл с `getchar`.
````

````task
id: token-list
title: Числа и слова
---
В строке ввода вперемешку числа и слова. Для каждого элемента создайте структуру с признаком `TOKEN_NUMBER` или `TOKEN_WORD`. Число — это необязательный знак и только цифры.

Напечатайте `numbers: сумма` и `words: ` с самым длинным словом (первым из таких) или `none`. Слова короче 20 символов, элементов до 50.
---starter
#include <stdio.h>
#include <string.h>

typedef enum { TOKEN_NUMBER, TOKEN_WORD } kind_t;

typedef struct {
    kind_t kind;
    union {
        int number;
        char word[20];
    };
} token_t;

int main(void)
{
    token_t tokens[50];

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>

typedef enum { TOKEN_NUMBER, TOKEN_WORD } kind_t;

typedef struct {
    kind_t kind;
    union {
        int number;
        char word[20];
    };
} token_t;

int is_number(const char *s)
{
    if (*s == '-' || *s == '+') {
        s++;
    }
    if (*s == '\0') {
        return 0;
    }
    while (*s != '\0') {
        if (!isdigit((unsigned char)*s)) {
            return 0;
        }
        s++;
    }
    return 1;
}

int main(void)
{
    token_t tokens[50];
    int n = 0, sum = 0;
    const char *longest = NULL;
    char text[20];

    while (n < 50 && scanf("%19s", text) == 1) {
        if (is_number(text)) {
            tokens[n].kind = TOKEN_NUMBER;
            tokens[n].number = atoi(text);
        } else {
            tokens[n].kind = TOKEN_WORD;
            strcpy(tokens[n].word, text);
        }
        n++;
    }
    for (int i = 0; i < n; i++) {
        if (tokens[i].kind == TOKEN_NUMBER) {
            sum += tokens[i].number;
        } else if (longest == NULL || strlen(tokens[i].word) > strlen(longest)) {
            longest = tokens[i].word;
        }
    }
    printf("numbers: %d\n", sum);
    printf("words: %s\n", (longest != NULL) ? longest : "none");
    return 0;
}
---rules
require /\bunion\b/ В программе есть объединение.
---tests
stdin: 10 apples and -3 pears 7
stdout:
numbers: 14
words: apples
===
stdin: 1 2 +3
stdout:
numbers: 6
words: none
===
stdin: a - b2 12c 5
stdout:
numbers: 5
words: 12c
---hint
Сначала прочитайте элемент в обычный массив `text`, решите, число ли это, и только потом заполняйте структуру.
````
