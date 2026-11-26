---
id: structs-practice
title: Практикум: структуры и память
summary: Как проектировать программу вокруг структур, разбор записной книжки, контрольный список по памяти. Пять задач — телефонная книга, матрица, комплексные числа, очередь к врачу и пул блоков.
sources: Прата, гл. 14 и 17 (упражнения); Кочан, гл. 9 (упражнения); King, гл. 16–17; Data Structures Using C
---

## С чего начать

1. **Найдите существительные** в условии: книга, студент, заказ. Это кандидаты в структуры.
2. **Опишите поля** и их границы: длина имени, допустимые значения.
3. **Найдите глаголы**: добавить, найти, удалить. Это функции, и первый параметр у них — указатель на структуру.
4. **Решите, где живут данные**: массив постоянного размера, растущий массив, список, дерево.
5. **Решите, кто освобождает память.**
6. Функции, которые считают, отделите от функций, которые печатают.

## Разбор: записная книжка

Задача: хранить заметки с важностью, добавлять, удалять по номеру, печатать важные.

```c stdin="+ 2 buy milk\n+ 5 call the bank\n+ 1 read a book\n?\n- 1\n+ 4 pay rent\n?\n"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct {
    char *text;                 /* owned: allocated with malloc */
    int priority;
} note_t;

typedef struct {
    note_t *notes;              /* owned: a growing array */
    int count;
    int capacity;
} book_t;

static char *copy_string(const char *s)
{
    char *p = malloc(strlen(s) + 1);

    if (p != NULL) {
        strcpy(p, s);
    }
    return p;
}

bool book_add(book_t *b, const char *text, int priority)
{
    if (b->count == b->capacity) {
        int capacity = (b->capacity == 0) ? 4 : b->capacity * 2;
        note_t *p = realloc(b->notes, capacity * sizeof *p);

        if (p == NULL) {
            return false;
        }
        b->notes = p;
        b->capacity = capacity;
    }

    note_t n = { copy_string(text), priority };
    if (n.text == NULL) {
        return false;
    }
    b->notes[b->count] = n;
    b->count++;
    return true;
}

bool book_remove(book_t *b, int index)
{
    if (index < 0 || index >= b->count) {
        return false;
    }
    free(b->notes[index].text);
    for (int i = index; i + 1 < b->count; i++) {
        b->notes[i] = b->notes[i + 1];
    }
    b->count--;
    return true;
}

void book_print(const book_t *b)
{
    for (int i = 0; i < b->count; i++) {
        printf("%d. [%d] %s\n", i + 1, b->notes[i].priority, b->notes[i].text);
    }
    printf("---\n");
}

void book_free(book_t *b)
{
    while (book_remove(b, b->count - 1)) {
    }
    free(b->notes);
    b->notes = NULL;
    b->capacity = 0;
}

int main(void)
{
    book_t book = { NULL, 0, 0 };
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        int number, used = 0;

        line[strcspn(line, "\n")] = '\0';
        if (sscanf(line, "+ %d %n", &number, &used) == 1 && used > 0) {
            book_add(&book, line + used, number);
        } else if (sscanf(line, "- %d", &number) == 1) {
            if (!book_remove(&book, number - 1)) {
                printf("no such note\n");
            }
        } else if (line[0] == '?') {
            book_print(&book);
        }
    }
    book_free(&book);
    return 0;
}
```

На что обратить внимание:

- у каждого указателя в комментарии написано, кто **владелец** памяти;
- `book_remove` сдвигает записи присваиванием структур — указатели на тексты переезжают вместе с ними, сами тексты не копируются;
- `book_free` пользуется `book_remove`, а не повторяет её;
- `main` только разбирает команды.

## Контрольный список по памяти

- Каждый `malloc`, `calloc`, `realloc` проверен на `NULL`?
- Размер записан через `sizeof *p`?
- Под строку выделено `strlen + 1`?
- Результат `realloc` попадает во временную переменную?
- На каждый блок приходится ровно один `free`?
- После `free` к блоку никто не обращается?
- Что будет при пустом списке? С одним элементом? При удалении первого и последнего?

```quiz
? С чего удобно начинать проектирование?
+ найти в условии существительные и описать структуры
- написать `main`
- выбрать имена переменных

? Что станет с текстами заметок при сдвиге записей присваиванием?
+ ничего: копируются только указатели
- они скопируются
- они освободятся

? Почему в `book_remove` сначала `free`, а потом сдвиг?
+ после сдвига адрес текста будет затёрт
- иначе `free` вернёт ошибку
- порядок не важен

? Что делает `free(NULL)`?
+ ничего
- останавливает программу
- освобождает всю память
```

## Задачи

````task
id: phone-book
title: Телефонная книга
---
Команды:

- `a имя номер` — добавить или заменить номер;
- `f имя` — найти: печатается номер или `not found`;
- `d имя` — удалить: `deleted` или `not found`;
- `l` — список по алфавиту: `имя номер`, или `empty`.

Имена и номера — слова до 19 символов. Число записей не ограничено: список или растущий массив, вся память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct entry {
    char name[20];
    char phone[20];
    struct entry *next;
} entry_t;

int main(void)
{
    entry_t *head = NULL;
    char cmd;

    while (scanf(" %c", &cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct entry {
    char name[20];
    char phone[20];
    struct entry *next;
} entry_t;

entry_t *find(entry_t *head, const char *name)
{
    while (head != NULL && strcmp(head->name, name) != 0) {
        head = head->next;
    }
    return head;
}

entry_t *add(entry_t *head, const char *name, const char *phone)
{
    entry_t *e = find(head, name);

    if (e != NULL) {
        strcpy(e->phone, phone);
        return head;
    }
    e = malloc(sizeof *e);
    if (e == NULL) {
        return head;
    }
    strcpy(e->name, name);
    strcpy(e->phone, phone);

    entry_t *prev = NULL, *cur = head;
    while (cur != NULL && strcmp(cur->name, name) < 0) {
        prev = cur;
        cur = cur->next;
    }
    e->next = cur;
    if (prev == NULL) {
        return e;
    }
    prev->next = e;
    return head;
}

entry_t *remove_entry(entry_t *head, entry_t *e)
{
    if (head == e) {
        head = e->next;
    } else {
        entry_t *p = head;

        while (p->next != e) {
            p = p->next;
        }
        p->next = e->next;
    }
    free(e);
    return head;
}

int main(void)
{
    entry_t *head = NULL;
    char cmd, name[20], phone[20];

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a' && scanf("%19s %19s", name, phone) == 2) {
            head = add(head, name, phone);
        } else if (cmd == 'f' && scanf("%19s", name) == 1) {
            entry_t *e = find(head, name);
            printf("%s\n", (e != NULL) ? e->phone : "not found");
        } else if (cmd == 'd' && scanf("%19s", name) == 1) {
            entry_t *e = find(head, name);

            if (e != NULL) {
                head = remove_entry(head, e);
                printf("deleted\n");
            } else {
                printf("not found\n");
            }
        } else if (cmd == 'l') {
            if (head == NULL) {
                printf("empty\n");
            }
            for (const entry_t *e = head; e != NULL; e = e->next) {
                printf("%s %s\n", e->name, e->phone);
            }
        }
    }
    while (head != NULL) {
        head = remove_entry(head, head);
    }
    return 0;
}
---rules
require /\bfree\s*\(/ Память освобождается.
---tests
stdin: a Boris 111\na Anna 222\nl\nf Boris\nf Viktor
stdout:
Anna 222
Boris 111
111
not found
===
stdin: l\na C 3\na A 1\na B 2\na A 100\nd A\nd A\nd C\nl\nd B\nl
stdout:
empty
deleted
not found
deleted
B 2
deleted
empty
---hint
Если держать список упорядоченным при вставке, печать по алфавиту — обычный обход.
````

````task
id: matrix-struct
title: Матрица в куче
---
Структура `matrix_t` хранит число строк, столбцов и указатель на **один** блок из `rows * cols` чисел. Элемент `(r, c)` — `data[r * cols + c]`. Напишите `matrix_create`, `matrix_free`, `matrix_multiply` (возвращает новую матрицу или `NULL`, если размеры не подходят).

Ввод: размеры и элементы двух матриц. Напечатайте произведение построчно (числа через пробел) или `cannot multiply`.
---starter
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int rows;
    int cols;
    int *data;
} matrix_t;

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int rows;
    int cols;
    int *data;
} matrix_t;

matrix_t *matrix_create(int rows, int cols)
{
    matrix_t *m = malloc(sizeof *m);

    if (m == NULL) {
        return NULL;
    }
    m->rows = rows;
    m->cols = cols;
    m->data = calloc((size_t)rows * cols, sizeof *m->data);
    if (m->data == NULL) {
        free(m);
        return NULL;
    }
    return m;
}

void matrix_free(matrix_t *m)
{
    if (m != NULL) {
        free(m->data);
        free(m);
    }
}

matrix_t *matrix_multiply(const matrix_t *a, const matrix_t *b)
{
    if (a->cols != b->rows) {
        return NULL;
    }

    matrix_t *m = matrix_create(a->rows, b->cols);
    if (m == NULL) {
        return NULL;
    }
    for (int r = 0; r < m->rows; r++) {
        for (int c = 0; c < m->cols; c++) {
            int sum = 0;

            for (int k = 0; k < a->cols; k++) {
                sum += a->data[r * a->cols + k] * b->data[k * b->cols + c];
            }
            m->data[r * m->cols + c] = sum;
        }
    }
    return m;
}

matrix_t *matrix_read(void)
{
    int rows, cols;

    if (scanf("%d %d", &rows, &cols) != 2 || rows < 1 || cols < 1) {
        return NULL;
    }

    matrix_t *m = matrix_create(rows, cols);
    for (int i = 0; m != NULL && i < rows * cols; i++) {
        if (scanf("%d", &m->data[i]) != 1) {
            m->data[i] = 0;
        }
    }
    return m;
}

int main(void)
{
    matrix_t *a = matrix_read();
    matrix_t *b = matrix_read();
    matrix_t *p = (a != NULL && b != NULL) ? matrix_multiply(a, b) : NULL;

    if (p == NULL) {
        printf("cannot multiply\n");
    } else {
        for (int i = 0; i < p->rows * p->cols; i++) {
            printf("%d%c", p->data[i], ((i + 1) % p->cols == 0) ? '\n' : ' ');
        }
    }
    matrix_free(a);
    matrix_free(b);
    matrix_free(p);
    return 0;
}
---rules
require /\bfree\s*\([\s\S]*\bfree\s*\(/ Освобождаются и данные, и структура.
---tests
stdin: 2 2\n1 2\n3 4\n2 2\n5 6\n7 8
stdout:
19 22
43 50
===
stdin: 1 3\n1 2 3\n3 1\n4 5 6
stdout:
32
===
stdin: 2 3\n1 2 3 4 5 6\n2 2\n1 0 0 1
stdout:
cannot multiply
---hint
Память — два блока: структура и её данные. Освобождать сначала данные.
````

````task
id: complex-numbers
title: Комплексные числа
---
Комплексное число — пара целых: действительная и мнимая части. В строке ввода `a b операция c d`, где операция — `+`, `-` или `*`; это числа `a+bi` и `c+di`. Напишите функции, которые получают и возвращают структуры по значению. Напечатайте результат: `3+4i`, `3-4i`, `3` (мнимая часть ноль), `4i` (действительная ноль), `0`. Мнимая единица печатается как `i`, `-i`.

Выбор операции — таблица структур «символ, указатель на функцию» или `switch`.
---starter
#include <stdio.h>

typedef struct {
    int re;
    int im;
} complex_t;

int main(void)
{
    complex_t a, b;
    char op;

    while (scanf("%d %d %c %d %d", &a.re, &a.im, &op, &b.re, &b.im) == 5) {

    }
    return 0;
}
---solution
#include <stdio.h>

typedef struct {
    int re;
    int im;
} complex_t;

complex_t add(complex_t a, complex_t b)
{
    return (complex_t){ a.re + b.re, a.im + b.im };
}

complex_t sub(complex_t a, complex_t b)
{
    return (complex_t){ a.re - b.re, a.im - b.im };
}

complex_t mul(complex_t a, complex_t b)
{
    return (complex_t){ a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re };
}

void print_complex(complex_t z)
{
    if (z.im == 0) {
        printf("%d\n", z.re);
        return;
    }
    if (z.re != 0) {
        printf("%d%s", z.re, (z.im > 0) ? "+" : "");
    }
    if (z.im == -1) {
        printf("-");
    } else if (z.im != 1) {
        printf("%d", z.im);
    }
    printf("i\n");
}

int main(void)
{
    complex_t a, b;
    char op;

    while (scanf("%d %d %c %d %d", &a.re, &a.im, &op, &b.re, &b.im) == 5) {
        switch (op) {
        case '+':
            print_complex(add(a, b));
            break;
        case '-':
            print_complex(sub(a, b));
            break;
        case '*':
            print_complex(mul(a, b));
            break;
        default:
            printf("bad operation\n");
            break;
        }
    }
    return 0;
}
---tests
stdin: 1 2 + 2 2\n1 2 - 1 2\n1 2 * 3 4
stdout:
3+4i
0
-5+10i
===
stdin: 0 1 * 0 1\n5 1 - 5 2\n2 3 * 2 -3\n1 0 + 0 1\n0 0 - 0 4
stdout:
-1
-i
13
1+i
-4i
---hint
`(a + bi)(c + di) = (ac − bd) + (ad + bc)i`. В печати отдельно разберите нулевую мнимую часть и единицы.
````

````task
id: clinic-queue
title: Очередь к врачу
---
Команды: `+ имя` — пациент встал в очередь; `! имя` — срочный пациент: он встаёт **после всех срочных, но перед обычными**; `>` — врач принимает первого (печатается имя или `nobody`); `?` — печатается очередь через пробел или `empty`.

Очередь — связный список с признаком срочности. Имена до 19 символов, память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct patient {
    char name[20];
    bool urgent;
    struct patient *next;
} patient_t;

int main(void)
{
    patient_t *head = NULL;

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

typedef struct patient {
    char name[20];
    bool urgent;
    struct patient *next;
} patient_t;

patient_t *enqueue(patient_t *head, const char *name, bool urgent)
{
    patient_t *n = malloc(sizeof *n);
    patient_t *prev = NULL, *cur = head;

    if (n == NULL) {
        return head;
    }
    strcpy(n->name, name);
    n->urgent = urgent;
    while (cur != NULL && (!urgent || cur->urgent)) {
        prev = cur;
        cur = cur->next;
    }
    n->next = cur;
    if (prev == NULL) {
        return n;
    }
    prev->next = n;
    return head;
}

patient_t *dequeue(patient_t *head)
{
    patient_t *next = head->next;

    free(head);
    return next;
}

int main(void)
{
    patient_t *head = NULL;
    char cmd, name[20];

    while (scanf(" %c", &cmd) == 1) {
        if ((cmd == '+' || cmd == '!') && scanf("%19s", name) == 1) {
            head = enqueue(head, name, cmd == '!');
        } else if (cmd == '>') {
            if (head == NULL) {
                printf("nobody\n");
            } else {
                printf("%s\n", head->name);
                head = dequeue(head);
            }
        } else if (cmd == '?') {
            if (head == NULL) {
                printf("empty\n");
            }
            for (const patient_t *p = head; p != NULL; p = p->next) {
                printf("%s%c", p->name, (p->next != NULL) ? ' ' : '\n');
            }
        }
    }
    while (head != NULL) {
        head = dequeue(head);
    }
    return 0;
}
---rules
require /\bfree\s*\(/ Память освобождается.
---tests
stdin: + A\n+ B\n! C\n+ D\n! E\n?\n>\n>\n>\n?
stdout:
C E A B D
C
E
A
B D
===
stdin: >\n?\n! X\n>\n>\n+ Y\n! Z\n?
stdout:
nobody
empty
X
nobody
Z Y
---hint
Обычный пациент проходит мимо всех, срочный — только мимо срочных. Дальше — вставка между `prev` и `cur`.
````

````task
id: block-pool
title: Пул без malloc
---
Во встраиваемых программах узлы берут из статического массива. Реализуйте список чисел, где память — массив из 8 узлов, а свободные узлы связаны в **список свободных**. Функции `node_t *node_alloc(void)` (или `NULL`) и `void node_free(node_t *n)`.

Команды: `a N` — добавить число в конец списка (`ok` или `full`), `d N` — удалить первое такое число (`ok` или `none`), `p` — напечатать список (или `empty`), `f` — число свободных узлов.

`malloc` и `free` не используются.
---starter
#include <stdio.h>

#define POOL_SIZE 8

typedef struct node {
    int value;
    struct node *next;
} node_t;

static node_t pool[POOL_SIZE];
static node_t *free_nodes;

void pool_init(void)
{

}

int main(void)
{
    node_t *head = NULL;

    pool_init();
    return 0;
}
---solution
#include <stdio.h>

#define POOL_SIZE 8

typedef struct node {
    int value;
    struct node *next;
} node_t;

static node_t pool[POOL_SIZE];
static node_t *free_nodes;

void pool_init(void)
{
    free_nodes = NULL;
    for (int i = 0; i < POOL_SIZE; i++) {
        pool[i].next = free_nodes;
        free_nodes = &pool[i];
    }
}

node_t *node_alloc(void)
{
    node_t *n = free_nodes;

    if (n != NULL) {
        free_nodes = n->next;
    }
    return n;
}

void node_free(node_t *n)
{
    n->next = free_nodes;
    free_nodes = n;
}

int count_free(void)
{
    int count = 0;

    for (const node_t *p = free_nodes; p != NULL; p = p->next) {
        count++;
    }
    return count;
}

node_t *append(node_t *head, node_t *n)
{
    n->next = NULL;
    if (head == NULL) {
        return n;
    }

    node_t *p = head;
    while (p->next != NULL) {
        p = p->next;
    }
    p->next = n;
    return head;
}

int main(void)
{
    node_t *head = NULL;
    char cmd;
    int value;

    pool_init();
    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'a' && scanf("%d", &value) == 1) {
            node_t *n = node_alloc();

            if (n == NULL) {
                printf("full\n");
            } else {
                n->value = value;
                head = append(head, n);
                printf("ok\n");
            }
        } else if (cmd == 'd' && scanf("%d", &value) == 1) {
            node_t *prev = NULL, *cur = head;

            while (cur != NULL && cur->value != value) {
                prev = cur;
                cur = cur->next;
            }
            if (cur == NULL) {
                printf("none\n");
            } else {
                if (prev == NULL) {
                    head = cur->next;
                } else {
                    prev->next = cur->next;
                }
                node_free(cur);
                printf("ok\n");
            }
        } else if (cmd == 'p') {
            if (head == NULL) {
                printf("empty\n");
            }
            for (const node_t *p = head; p != NULL; p = p->next) {
                printf("%d%c", p->value, (p->next != NULL) ? ' ' : '\n');
            }
        } else if (cmd == 'f') {
            printf("%d\n", count_free());
        }
    }
    return 0;
}
---rules
forbid /\b(malloc|calloc|realloc|free)\s*\(/ Функции `malloc` и `free` не используются: узлы берутся из пула.
---tests
stdin: f a 5 a 6 a 7 p f d 6 p f d 9
stdout:
8
ok
ok
ok
5 6 7
5
ok
5 7
6
none
===
stdin: p a 1 a 2 a 3 a 4 a 5 a 6 a 7 a 8 a 9 f d 1 a 10 d 10 d 8 p f
stdout:
empty
ok
ok
ok
ok
ok
ok
ok
ok
full
0
ok
ok
ok
ok
2 3 4 5 6 7
2
---hint
Свободные узлы — обычный список: `node_alloc` снимает узел с головы, `node_free` возвращает туда же.
````
