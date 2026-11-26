---
id: kr-6-4
title: Хеш-таблица. typedef
summary: Таблица имён для препроцессора: хеш-функция, цепочки из связных списков, lookup и install. Затем typedef — как давать типам имена и зачем. Разделы 6.6–6.7, упражнения 6-5 и 6-6.
sources: K&R 2nd ed., гл. 6.6–6.7; Керниган, Ритчи (2001), гл. 6.6–6.7; «Mastering Algorithms with C», гл. 8 «Hash Tables»; Тондо, Гимпел «Книга ответов», упр. 6-5, 6-6
---

## 6.6. Поиск в таблице

Препроцессор и компилятор постоянно ищут имена: встретив `#define IN 1`, нужно запомнить пару «`IN` → `1`», а встретив `state = IN;` — быстро найти `IN` и подставить `1`. Книга показывает ядро такой таблицы — две функции:

- `install(s, t)` запоминает имя `s` и текст замены `t`;
- `lookup(s)` ищет `s` и возвращает указатель на запись или `NULL`.

Используется **хеш-таблица**. Имя превращается в небольшое число — **хеш** — и это число служит индексом в массиве указателей. Каждый элемент массива — начало **связного списка** записей, у которых совпал хеш. Если хеш-функция хорошая, списки получаются короткими, и поиск занимает почти постоянное время, сколько бы имён ни было в таблице.

```text
hashtab[0]  ──► NULL
hashtab[1]  ──► [name "IN"  | defn "1"] ──► [name "LIMIT" | defn "80"] ──► NULL
hashtab[2]  ──► NULL
   …
hashtab[100]──► [name "OUT" | defn "0"] ──► NULL
```

```c debug
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define HASHSIZE 101

struct nlist {              /* table entry: */
    struct nlist *next;     /* next entry in chain */
    char *name;             /* defined name */
    char *defn;             /* replacement text */
};

static struct nlist *hashtab[HASHSIZE];     /* pointer table, all NULL at start */

/* hash: form hash value for string s */
unsigned hash(const char *s)
{
    unsigned hashval;

    for (hashval = 0; *s != '\0'; s++)
        hashval = (unsigned char)*s + 31 * hashval;
    return hashval % HASHSIZE;
}

/* lookup: look for s in hashtab */
struct nlist *lookup(const char *s)
{
    for (struct nlist *np = hashtab[hash(s)]; np != NULL; np = np->next)
        if (strcmp(s, np->name) == 0)
            return np;          /* found */
    return NULL;                /* not found */
}

char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);
    if (p != NULL)
        strcpy(p, s);
    return p;
}

/* install: put (name, defn) in hashtab */
struct nlist *install(const char *name, const char *defn)
{
    struct nlist *np;

    if ((np = lookup(name)) == NULL) {      /* not found: new entry */
        np = malloc(sizeof *np);
        if (np == NULL || (np->name = str_dup(name)) == NULL)
            return NULL;
        unsigned hashval = hash(name);
        np->next = hashtab[hashval];        /* insert at the head of the chain */
        hashtab[hashval] = np;
    } else                                  /* already there: replace defn */
        free(np->defn);
    if ((np->defn = str_dup(defn)) == NULL)
        return NULL;
    return np;
}

int main(void)
{
    install("IN", "1");
    install("OUT", "0");
    install("MAXLINE", "1000");
    install("IN", "2");                     /* redefinition */

    const char *names[] = {"IN", "OUT", "MAXLINE", "UNKNOWN"};
    for (int i = 0; i < 4; i++) {
        struct nlist *np = lookup(names[i]);
        printf("%-8s hash %3u -> %s\n", names[i], hash(names[i]), np ? np->defn : "(undefined)");
    }
    return 0;
}
```

В **Debug** раскройте `hashtab`. Почти все 101 элемент равны `NULL`, и только три указывают на записи в куче. Каждая запись ведёт к строкам `name` и `defn`, тоже в куче.

Детали, которые стоит заметить:

- **Хеш-функция** складывает коды символов, умножая промежуточный результат на 31, и берёт остаток от деления на размер таблицы. Тип `unsigned` гарантирует, что при переполнении значение просто «прокрутится», без неопределённого поведения. Размер таблицы — простое число (101): так значения распределяются равномернее.
- **Новая запись вставляется в начало цепочки.** Это проще всего: не нужно искать конец списка.
- **Повторное `install`** не создаёт новую запись, а заменяет текст. Старый текст освобождается через `free`.
- **`hashtab` — `static`.** Таблицу видят только функции этого файла: в большой программе это был бы модуль `table.c` с интерфейсом из `lookup`, `install` и (в упражнении 6-5) `undef`.

> [!TIP]
> Цикл `for (np = head; np != NULL; np = np->next)` — стандартная идиома обхода связного списка. Встречается так часто, что её стоит запомнить, как `for (i = 0; i < n; i++)` для массивов.

## 6.7. typedef

`typedef` создаёт **новое имя для типа**:

```c norun
typedef int Length;             /* Length is a synonym for int */
typedef char *String;           /* String is a synonym for char * */

Length len, maxlen;
Length *lengths[];
String p, lineptr[MAXLINES], alloc(int);
```

Имя типа стоит на месте имени переменной, как в обычном объявлении. Книга пишет такие имена с заглавной буквы, чтобы они выделялись. Самое интересное начинается со структурами и указателями на функции:

```c norun
typedef struct tnode *Treeptr;

typedef struct tnode {          /* the tree node: */
    char *word;
    int count;
    Treeptr left;
    Treeptr right;
} Treenode;

Treeptr talloc(void)
{
    return malloc(sizeof(Treenode));
}

typedef int (*PFI)(char *, char *);   /* PFI: pointer to function (of two char *) returning int */
PFI strcmp_ptr = strcmp;
```

Важно понимать, что **`typedef` не создаёт нового типа**. Он лишь даёт новое имя существующему, как `#define`. Но, в отличие от макроса, его понимает компилятор, а не препроцессор. Поэтому `typedef` справляется с тем, что текстовой заменой не сделать: например, с указателем на функцию.

Зачем это нужно? Книга называет две причины:

1. **Переносимость.** Машинно-зависимый тип прячут за `typedef`. При переносе программы на другую машину меняется только сам `typedef`. Стандартная библиотека полна таких имён: `size_t`, `ptrdiff_t`, `FILE`, `int32_t`, `uint8_t`.
2. **Документация.** Тип `Treeptr` понятнее, чем `struct tnode *`. А `Comparator` понятнее, чем `int (*)(const void *, const void *)`.

```c debug
#include <stdio.h>
#include <stdint.h>

typedef uint8_t Byte;                       /* exactly 8 bits */
typedef struct { int x, y; } Point;         /* anonymous struct + typedef */
typedef int (*BinaryOp)(int, int);

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

int main(void)
{
    Byte b = 200;
    Point p = {3, 4};
    BinaryOp ops[] = {add, mul};

    printf("%u %d %d %d\n", b, p.x + p.y, ops[0](6, 7), ops[1](6, 7));
    return 0;
}
```

> [!NOTE]
> Многие стандарты кодирования, в том числе ядро Linux, против `typedef` для обычных структур. Запись `struct point` прямо говорит, что это структура, а `Point` это скрывает. Для указателей на функции и машинно-зависимых типов `typedef` полезен почти всегда.

```quiz
? Что произойдёт при `install("IN", "5")`, если `IN` уже есть в таблице?
- появится вторая запись IN
+ старый текст замены освободится и заменится на "5"
- ошибка
> `install` сначала вызывает `lookup` и при успехе меняет только `defn`.

? Почему хеш-функция использует `unsigned`?
+ переполнение беззнакового типа определено: значение «прокручивается» по модулю
- `unsigned` быстрее
- остаток от деления работает только с `unsigned`
> Переполнение знакового `int` было бы неопределённым поведением.

? Создаёт ли `typedef int Length;` новый тип, несовместимый с int?
- да
+ нет, это лишь другое имя для `int`
> Переменные типа `Length` и `int` свободно смешиваются.

? Объявите тип `PFV`: указатель на функцию без параметров, ничего не возвращающую.
+ `typedef void (*PFV)(void);`
- `typedef void *PFV(void);`
- `typedef (void *)PFV(void);`
> Второй вариант объявляет функцию, возвращающую `void *`.
```

## Упражнения

````task
id: kr-ex-6-5
title: Упражнение 6-5. undef
---
Напишите функцию `undef(name)`, которая **удаляет** имя и его определение из таблицы. Не забудьте освободить память и правильно перецепить список: удаляемая запись может стоять в начале, в середине или в конце цепочки.

Проверочная программа выполняет команды:

| Команда | Действие |
|---|---|
| `def NAME VALUE` | `install` |
| `undef NAME` | `undef` |
| `get NAME` | печатает `NAME = VALUE` или `NAME undefined` |

Таблица здесь крошечная (`HASHSIZE 3`), чтобы в одной цепочке оказывалось много имён.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define HASHSIZE 3

struct nlist {
    struct nlist *next;
    char *name;
    char *defn;
};

static struct nlist *hashtab[HASHSIZE];

unsigned hash(const char *s)
{
    unsigned hashval;

    for (hashval = 0; *s != '\0'; s++)
        hashval = (unsigned char)*s + 31 * hashval;
    return hashval % HASHSIZE;
}

struct nlist *lookup(const char *s)
{
    for (struct nlist *np = hashtab[hash(s)]; np != NULL; np = np->next)
        if (strcmp(s, np->name) == 0)
            return np;
    return NULL;
}

char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);
    if (p != NULL)
        strcpy(p, s);
    return p;
}

struct nlist *install(const char *name, const char *defn)
{
    struct nlist *np;

    if ((np = lookup(name)) == NULL) {
        np = malloc(sizeof *np);
        if (np == NULL || (np->name = str_dup(name)) == NULL)
            return NULL;
        unsigned hashval = hash(name);
        np->next = hashtab[hashval];
        hashtab[hashval] = np;
    } else
        free(np->defn);
    if ((np->defn = str_dup(defn)) == NULL)
        return NULL;
    return np;
}

/* undef: remove name and its definition from the table */
void undef(const char *name)
{

}

int main(void)
{
    char cmd[16], name[64], value[64];

    while (scanf("%15s %63s", cmd, name) == 2) {
        if (strcmp(cmd, "def") == 0 && scanf("%63s", value) == 1)
            install(name, value);
        else if (strcmp(cmd, "undef") == 0)
            undef(name);
        else if (strcmp(cmd, "get") == 0) {
            struct nlist *np = lookup(name);
            if (np)
                printf("%s = %s\n", name, np->defn);
            else
                printf("%s undefined\n", name);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define HASHSIZE 3

struct nlist {
    struct nlist *next;
    char *name;
    char *defn;
};

static struct nlist *hashtab[HASHSIZE];

unsigned hash(const char *s)
{
    unsigned hashval;

    for (hashval = 0; *s != '\0'; s++)
        hashval = (unsigned char)*s + 31 * hashval;
    return hashval % HASHSIZE;
}

struct nlist *lookup(const char *s)
{
    for (struct nlist *np = hashtab[hash(s)]; np != NULL; np = np->next)
        if (strcmp(s, np->name) == 0)
            return np;
    return NULL;
}

char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);
    if (p != NULL)
        strcpy(p, s);
    return p;
}

struct nlist *install(const char *name, const char *defn)
{
    struct nlist *np;

    if ((np = lookup(name)) == NULL) {
        np = malloc(sizeof *np);
        if (np == NULL || (np->name = str_dup(name)) == NULL)
            return NULL;
        unsigned hashval = hash(name);
        np->next = hashtab[hashval];
        hashtab[hashval] = np;
    } else
        free(np->defn);
    if ((np->defn = str_dup(defn)) == NULL)
        return NULL;
    return np;
}

/* undef: remove name and its definition from the table */
void undef(const char *name)
{
    struct nlist **link = &hashtab[hash(name)];     /* the pointer that leads to np */

    for (struct nlist *np = *link; np != NULL; link = &np->next, np = np->next)
        if (strcmp(name, np->name) == 0) {
            *link = np->next;       /* unlink */
            free(np->name);
            free(np->defn);
            free(np);
            return;
        }
}

int main(void)
{
    char cmd[16], name[64], value[64];

    while (scanf("%15s %63s", cmd, name) == 2) {
        if (strcmp(cmd, "def") == 0 && scanf("%63s", value) == 1)
            install(name, value);
        else if (strcmp(cmd, "undef") == 0)
            undef(name);
        else if (strcmp(cmd, "get") == 0) {
            struct nlist *np = lookup(name);
            if (np)
                printf("%s = %s\n", name, np->defn);
            else
                printf("%s undefined\n", name);
        }
    }
    return 0;
}
---tests
stdin: def A 1\ndef B 2\ndef C 3\ndef D 4\ndef E 5\ndef F 6\nundef A\nget A\nget D\nundef F\nget F\nget C\nundef C\nget C\nget B\nget E\nundef ZZZ\ndef A 7\nget A
stdout:
A undefined
D = 4
F undefined
C = 3
C undefined
B = 2
E = 5
A = 7
---hint
Чтобы удалить элемент из односвязного списка, нужно изменить указатель, который **ведёт к нему**: либо `hashtab[h]` (если элемент первый), либо поле `next` предыдущего элемента.
---hint
Изящный приём — указатель на указатель: `struct nlist **link`. Он показывает на «ссылку, которая ведёт к текущему элементу», и тогда первый элемент не нужно обрабатывать отдельно: `*link = np->next;`.
````

````task
id: kr-ex-6-6
title: Упражнение 6-6. Простой #define
---
Напишите простую версию обработчика `#define` для программ на Си (без параметров у макросов). Используйте `install` и `lookup` из этого урока.

Правила:

- строка вида `#define ИМЯ ТЕКСТ` (возможно, с пробелами перед `#`) запоминает определение и **не печатается**. Текст замены — остаток строки без ведущих и хвостовых пробелов;
- в остальном тексте каждый идентификатор (буквы, цифры, `_`, первый символ не цифра), для которого есть определение, заменяется на текст замены. Подставленный текст повторно не проверяется;
- всё остальное копируется без изменений. Строковые константы `"…"` копируются как есть, замены внутри них не делаются.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define HASHSIZE 101
#define MAXLINE 1000

struct nlist {
    struct nlist *next;
    char *name;
    char *defn;
};

static struct nlist *hashtab[HASHSIZE];

unsigned hash(const char *s)
{
    unsigned hashval;

    for (hashval = 0; *s != '\0'; s++)
        hashval = (unsigned char)*s + 31 * hashval;
    return hashval % HASHSIZE;
}

struct nlist *lookup(const char *s)
{
    for (struct nlist *np = hashtab[hash(s)]; np != NULL; np = np->next)
        if (strcmp(s, np->name) == 0)
            return np;
    return NULL;
}

char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);
    if (p != NULL)
        strcpy(p, s);
    return p;
}

struct nlist *install(const char *name, const char *defn)
{
    struct nlist *np;

    if ((np = lookup(name)) == NULL) {
        np = malloc(sizeof *np);
        if (np == NULL || (np->name = str_dup(name)) == NULL)
            return NULL;
        unsigned hashval = hash(name);
        np->next = hashtab[hashval];
        hashtab[hashval] = np;
    } else
        free(np->defn);
    if ((np->defn = str_dup(defn)) == NULL)
        return NULL;
    return np;
}

int main(void)
{
    char line[MAXLINE];

    while (fgets(line, sizeof line, stdin) != NULL) {
        /* process one line */
        fputs(line, stdout);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define HASHSIZE 101
#define MAXLINE 1000

struct nlist {
    struct nlist *next;
    char *name;
    char *defn;
};

static struct nlist *hashtab[HASHSIZE];

unsigned hash(const char *s)
{
    unsigned hashval;

    for (hashval = 0; *s != '\0'; s++)
        hashval = (unsigned char)*s + 31 * hashval;
    return hashval % HASHSIZE;
}

struct nlist *lookup(const char *s)
{
    for (struct nlist *np = hashtab[hash(s)]; np != NULL; np = np->next)
        if (strcmp(s, np->name) == 0)
            return np;
    return NULL;
}

char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);
    if (p != NULL)
        strcpy(p, s);
    return p;
}

struct nlist *install(const char *name, const char *defn)
{
    struct nlist *np;

    if ((np = lookup(name)) == NULL) {
        np = malloc(sizeof *np);
        if (np == NULL || (np->name = str_dup(name)) == NULL)
            return NULL;
        unsigned hashval = hash(name);
        np->next = hashtab[hashval];
        hashtab[hashval] = np;
    } else
        free(np->defn);
    if ((np->defn = str_dup(defn)) == NULL)
        return NULL;
    return np;
}

static int is_ident_start(int c) { return isalpha(c) || c == '_'; }
static int is_ident_char(int c) { return isalnum(c) || c == '_'; }

/* try_define: if line is "#define NAME TEXT", install it and return 1 */
int try_define(char *line)
{
    char *p = line, name[MAXLINE];
    int n = 0;

    while (*p == ' ' || *p == '\t')
        p++;
    if (strncmp(p, "#define", 7) != 0 || !isspace((unsigned char)p[7]))
        return 0;
    p += 7;
    while (*p == ' ' || *p == '\t')
        p++;
    while (is_ident_char((unsigned char)*p))
        name[n++] = *p++;
    name[n] = '\0';
    while (*p == ' ' || *p == '\t')
        p++;
    char *end = p + strlen(p);
    while (end > p && isspace((unsigned char)end[-1]))
        end--;
    *end = '\0';
    if (n > 0)
        install(name, p);
    return 1;
}

int main(void)
{
    char line[MAXLINE], word[MAXLINE];

    while (fgets(line, sizeof line, stdin) != NULL) {
        if (try_define(line))
            continue;
        for (char *p = line; *p != '\0'; ) {
            if (*p == '"') {                        /* copy a string constant */
                putchar(*p++);
                while (*p != '\0' && *p != '"') {
                    if (*p == '\\' && p[1] != '\0')
                        putchar(*p++);
                    putchar(*p++);
                }
                if (*p == '"')
                    putchar(*p++);
            } else if (is_ident_start((unsigned char)*p)) {
                int n = 0;
                while (is_ident_char((unsigned char)*p))
                    word[n++] = *p++;
                word[n] = '\0';
                struct nlist *np = lookup(word);
                fputs(np ? np->defn : word, stdout);
            } else if (isdigit((unsigned char)*p)) {  /* a number like 2x is not an identifier */
                while (is_ident_char((unsigned char)*p))
                    putchar(*p++);
            } else
                putchar(*p++);
        }
    }
    return 0;
}
---tests
stdin: #define MAXLINE 1000\n#define IN 1\n   #define OUT   0  \nchar line[MAXLINE];\nstate = IN; next = OUT;\nputs("IN is not replaced here");\nint INSIDE = MAXLINE2 + 2IN;
stdout:
char line[1000];
state = 1; next = 0;
puts("IN is not replaced here");
int INSIDE = MAXLINE2 + 2IN;
---hint
Каждую строку проверьте: не директива ли это. Пропустите пробелы, сравните начало с `"#define"`, затем выделите имя и текст.
---hint
Остальные строки разбирайте посимвольно: идентификатор накапливайте в буфер и после его окончания ищите в таблице. Числа вроде `2x` идентификаторами не считаются.
````
