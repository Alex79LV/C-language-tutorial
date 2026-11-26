---
id: kr-6-3
title: Самоссылающиеся структуры. Двоичное дерево
summary: Подсчёт всех слов во вводе с помощью двоичного дерева: узел, который ссылается на узлы того же типа, рекурсивная вставка и обход, malloc для узлов и копий строк. Раздел 6.5, упражнения 6-2…6-4.
sources: K&R 2nd ed., гл. 6.5; Керниган, Ритчи (2001), гл. 6.5; «Mastering Algorithms with C» (справочники) — деревья поиска; «Data Structures Using C» (2014)
---

## 6.5. Самоссылающиеся структуры

Задача посложнее: подсчитать, сколько раз встречается **каждое** слово ввода. Список слов заранее не известен, поэтому ни заранее упорядоченная таблица, ни двоичный поиск не подходят. Линейный поиск по всем уже встреченным словам при каждом новом слове работает слишком медленно: время растёт как квадрат числа слов.

Решение — **двоичное дерево поиска**. В каждом **узле** хранятся:

- указатель на текст слова;
- счётчик повторений;
- указатель на левое поддерево — все слова, которые **меньше** этого;
- указатель на правое поддерево — все слова, которые **больше**.

```text
            now
          /     \
        is       the
       /  \     /   \
     for  men  of   time
     /           \
   all          party
```

Чтобы проверить, есть ли слово в дереве, начинаем с корня и сравниваем. Совпало — нашли. Меньше — идём влево, больше — вправо. Если в нужной стороне пусто, слова в дереве нет, и как раз здесь ему место.

Описание узла естественно получается **самоссылающимся**:

```c norun
struct tnode {              /* the tree node: */
    char *word;             /* points to the text */
    int count;              /* number of occurrences */
    struct tnode *left;     /* left child */
    struct tnode *right;    /* right child */
};
```

Структура не может содержать **саму себя** — она получилась бы бесконечной. Но может содержать **указатель** на структуру своего типа: `struct tnode *left` — это всего 4 байта адреса.

### Программа

```c debug stdin="now is the time for all good men\nto come to the aid of their party\n"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100

struct tnode {
    char *word;
    int count;
    struct tnode *left;
    struct tnode *right;
};

struct tnode *addtree(struct tnode *p, const char *w);
void treeprint(const struct tnode *p);
int getword(char *word, int lim);

/* word frequency count */
int main(void)
{
    struct tnode *root = NULL;
    char word[MAXWORD];

    while (getword(word, MAXWORD) != EOF)
        if (isalpha((unsigned char)word[0]))
            root = addtree(root, word);
    treeprint(root);
    return 0;
}

/* talloc: make a tnode */
struct tnode *talloc(void)
{
    return malloc(sizeof(struct tnode));
}

/* str_dup: make a duplicate of s */
char *str_dup(const char *s)
{
    char *p = malloc(strlen(s) + 1);    /* +1 for '\0' */
    if (p != NULL)
        strcpy(p, s);
    return p;
}

/* addtree: add a node with w, at or below p */
struct tnode *addtree(struct tnode *p, const char *w)
{
    int cond;

    if (p == NULL) {                    /* a new word has arrived */
        p = talloc();
        p->word = str_dup(w);
        p->count = 1;
        p->left = p->right = NULL;
    } else if ((cond = strcmp(w, p->word)) == 0)
        p->count++;                     /* repeated word */
    else if (cond < 0)                  /* less than: into left subtree */
        p->left = addtree(p->left, w);
    else                                /* greater than: into right subtree */
        p->right = addtree(p->right, w);
    return p;
}

/* treeprint: in-order print of tree p */
void treeprint(const struct tnode *p)
{
    if (p != NULL) {
        treeprint(p->left);
        printf("%4d %s\n", p->count, p->word);
        treeprint(p->right);
    }
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

/* getword: get next word or character from input */
int getword(char *word, int lim)
{
    int c;
    char *w = word;

    while (isspace(c = getch()))
        ;
    if (c != EOF)
        *w++ = c;
    if (!isalpha(c)) {
        *w = '\0';
        return c;
    }
    for ( ; --lim > 0; w++)
        if (!isalnum(*w = getch())) {
            ungetch(*w);
            break;
        }
    *w = '\0';
    return word[0];
}
```

В **Debug** удобно наблюдать за кучей. Каждый `malloc` — новый блок в разделе **Heap**: узлы по 16 байт и копии слов. При вызове `addtree` откройте кадры стека: рекурсия спускается по дереву ровно на столько уровней, на какой глубине окажется слово.

Разберём ключевые места:

- **`addtree` рекурсивна** и возвращает указатель на (возможно, новый) узел. Вызывающий записывает его в нужное поле: `p->left = addtree(p->left, w)`. Так новый узел «подвешивается» к дереву.
- **`treeprint` печатает в порядке возрастания**: сначала всё левое поддерево (меньшие слова), потом сам узел, потом правое. Такой обход называется *симметричным* (*in-order*).
- **`talloc` и `str_dup`.** Память под узлы и копии слов берётся у `malloc`. Почему копия? `word` в `main` — один буфер, и каждый `getword` его перезаписывает. Узел должен хранить **свою** копию слова. `malloc` возвращает `void *`, который автоматически приводится к нужному указателю. В Си приведение `(struct tnode *)` писать не нужно.
- **Проверка `malloc`.** Книга упрощает, но в реальной программе результат `malloc` нужно проверять на `NULL`. Память может закончиться.

> [!NOTE]
> В книге функция называется `strdup`. Долгое время она была только в POSIX, а в стандарт Си её добавили лишь в C23. С флагом `-std=c11` gcc может её не объявить, поэтому у нас `str_dup`.

> [!WARNING]
> Дерево получается сбалансированным, только если слова приходят в случайном порядке. Если они уже упорядочены (`a b c d …`), каждое новое слово уходит вправо, и дерево вырождается в список: поиск становится линейным. Сбалансированные деревья (AVL, красно-чёрные) решают эту проблему. Об этом — в «Mastering Algorithms with C» из библиотеки.

Программа нигде не освобождает память. Для короткой утилиты это допустимо: при завершении программы ОС заберёт всё сама. Правильная функция освобождения дерева — тоже рекурсивная: сначала поддеревья, затем строка, затем узел.

```quiz
? Почему поле `struct tnode *left` допустимо внутри `struct tnode`, а поле `struct tnode left` — нет?
+ указатель имеет фиксированный размер, а структура внутри самой себя была бы бесконечной
- это просто правило синтаксиса
- `left` — ключевое слово
> Указатель — всего лишь адрес, его размер известен независимо от размера структуры.

? В каком порядке `treeprint` печатает слова?
+ по возрастанию (алфавитному порядку `strcmp`)
- в порядке ввода
- по убыванию частоты
> Левое поддерево, узел, правое поддерево — симметричный обход.

? Зачем `addtree` делает копию слова через `str_dup`?
+ буфер `word` в `main` перезаписывается при каждом чтении, а узел должен хранить своё слово
- чтобы перевести слово в нижний регистр
- `strcmp` работает только с копиями
> Если сохранить сам указатель на буфер, все узлы будут показывать на последнее прочитанное слово.

? Во что превратится дерево, если вставлять слова уже по алфавиту?
- в сбалансированное дерево
+ в «список»: каждый узел имеет только правого потомка
- программа зациклится
> Поэтому на практике используют сбалансированные деревья или хеш-таблицы (следующий урок).
```

## Упражнения

````task
id: kr-ex-6-2
title: Упражнение 6-2. Похожие имена
---
Напишите программу, которая читает программу на Си и печатает в алфавитном порядке **группы** имён переменных, совпадающих в первых `n` символах, но различающихся дальше. По умолчанию `n` = 6. Его можно задать аргументом: `-3` значит `n` = 3.

Правила:

- имя — идентификатор (буквы, цифры, `_`, первый символ не цифра). Ключевые слова не считаются. Строки и комментарии пропускаются: готовые `getword` и `is_keyword` есть в заготовке;
- в группу попадают разные имена длиной не меньше `n`, у которых первые `n` символов совпадают. Группа из одного имени не печатается;
- каждая группа выводится одной строкой, имена через пробел по алфавиту (`strcmp`). Группы идут в алфавитном порядке.

Удобно сначала собрать все различные имена в дерево, а при обходе по порядку сравнивать соседей через `strncmp`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100

static const char *keywords[] = {
    "auto", "break", "case", "char", "const", "continue", "default", "do",
    "double", "else", "enum", "extern", "float", "for", "goto", "if",
    "int", "long", "register", "return", "short", "signed", "sizeof", "static",
    "struct", "switch", "typedef", "union", "unsigned", "void", "volatile", "while"
};

int is_keyword(const char *w)
{
    for (size_t i = 0; i < sizeof keywords / sizeof keywords[0]; i++)
        if (strcmp(w, keywords[i]) == 0)
            return 1;
    return 0;
}

/* getword: next identifier, or a single other character; skips strings and comments */
int getword(char *word, int lim)
{
    int c;
    char *w = word;

    for (;;) {
        while (isspace(c = getchar()))
            ;
        if (c == '"' || c == '\'') {
            int q = c;
            while ((c = getchar()) != EOF && c != q)
                if (c == '\\')
                    getchar();
            continue;
        }
        if (c == '/') {
            int d = getchar();
            if (d == '*') {
                int prev = 0;
                while ((c = getchar()) != EOF && !(prev == '*' && c == '/'))
                    prev = c;
                continue;
            }
            ungetc(d, stdin);
        }
        break;
    }
    if (c != EOF)
        *w++ = c;
    if (!isalpha(c) && c != '_') {
        *w = '\0';
        return c;
    }
    while (--lim > 1 && ((c = getchar()) == '_' || isalnum(c)))
        *w++ = c;
    if (c != EOF && !(c == '_' || isalnum(c)))
        ungetc(c, stdin);
    *w = '\0';
    return word[0];
}

int main(int argc, char *argv[])
{
    int n = 6;
    char word[MAXWORD];

    if (argc > 1 && argv[1][0] == '-')
        n = atoi(argv[1] + 1);

    while (getword(word, MAXWORD) != EOF)
        if ((isalpha((unsigned char)word[0]) || word[0] == '_') && !is_keyword(word)) {
            /* store the word */
        }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100

static const char *keywords[] = {
    "auto", "break", "case", "char", "const", "continue", "default", "do",
    "double", "else", "enum", "extern", "float", "for", "goto", "if",
    "int", "long", "register", "return", "short", "signed", "sizeof", "static",
    "struct", "switch", "typedef", "union", "unsigned", "void", "volatile", "while"
};

int is_keyword(const char *w)
{
    for (size_t i = 0; i < sizeof keywords / sizeof keywords[0]; i++)
        if (strcmp(w, keywords[i]) == 0)
            return 1;
    return 0;
}

/* getword: next identifier, or a single other character; skips strings and comments */
int getword(char *word, int lim)
{
    int c;
    char *w = word;

    for (;;) {
        while (isspace(c = getchar()))
            ;
        if (c == '"' || c == '\'') {
            int q = c;
            while ((c = getchar()) != EOF && c != q)
                if (c == '\\')
                    getchar();
            continue;
        }
        if (c == '/') {
            int d = getchar();
            if (d == '*') {
                int prev = 0;
                while ((c = getchar()) != EOF && !(prev == '*' && c == '/'))
                    prev = c;
                continue;
            }
            ungetc(d, stdin);
        }
        break;
    }
    if (c != EOF)
        *w++ = c;
    if (!isalpha(c) && c != '_') {
        *w = '\0';
        return c;
    }
    while (--lim > 1 && ((c = getchar()) == '_' || isalnum(c)))
        *w++ = c;
    if (c != EOF && !(c == '_' || isalnum(c)))
        ungetc(c, stdin);
    *w = '\0';
    return word[0];
}

struct tnode {
    char *word;
    struct tnode *left, *right;
};

struct tnode *addtree(struct tnode *p, const char *w)
{
    int cond;

    if (p == NULL) {
        p = malloc(sizeof *p);
        p->word = malloc(strlen(w) + 1);
        strcpy(p->word, w);
        p->left = p->right = NULL;
    } else if ((cond = strcmp(w, p->word)) < 0)
        p->left = addtree(p->left, w);
    else if (cond > 0)
        p->right = addtree(p->right, w);
    return p;
}

static const char *prev = NULL;     /* previous word in sorted order */
static int in_group = 0;
static int n = 6;

/* visit words in order; consecutive words with equal first n chars form a group */
void groups(const struct tnode *p)
{
    if (p == NULL)
        return;
    groups(p->left);
    int same = prev != NULL && (int)strlen(prev) >= n && (int)strlen(p->word) >= n &&
               strncmp(prev, p->word, n) == 0;
    if (same) {
        if (!in_group)
            printf("%s", prev);
        printf(" %s", p->word);
        in_group = 1;
    } else if (in_group) {
        printf("\n");
        in_group = 0;
    }
    prev = p->word;
    groups(p->right);
}

int main(int argc, char *argv[])
{
    struct tnode *root = NULL;
    char word[MAXWORD];

    if (argc > 1 && argv[1][0] == '-')
        n = atoi(argv[1] + 1);

    while (getword(word, MAXWORD) != EOF)
        if ((isalpha((unsigned char)word[0]) || word[0] == '_') && !is_keyword(word))
            root = addtree(root, word);
    groups(root);
    if (in_group)
        printf("\n");
    return 0;
}
---tests
stdin: int counter_a, counter_b, count; double total1, total2, tot;\n/* counter_zz in comment */ char *s = "counter_q";\nint countdown = counter_a + total1;
stdout:
counter_a counter_b
===
args: -3
stdin: int abc1, abc2, abd, xy, xyz1, xyz2, q;
stdout:
abc1 abc2
xyz1 xyz2
---hint
Соберите **различные** имена в двоичное дерево (повтор просто не вставляйте). При симметричном обходе имена идут по алфавиту, и имена одной группы оказываются рядом.
---hint
Сравнивайте каждое имя с предыдущим: `strncmp(prev, cur, n) == 0` при длине обоих не меньше `n` означает «та же группа». Первое имя группы печатается, когда группа начинается.
````

````task
id: kr-ex-6-3
title: Упражнение 6-3. Перекрёстные ссылки
---
Напишите программу **перекрёстных ссылок**: для каждого слова ввода напечатать номера строк, где оно встречается. «Шумовые» слова (`the`, `and` и т. п.) не учитывать.

Правила:

- слово — последовательность латинских букв, регистр не различается (печатайте в нижнем регистре);
- шумовые слова: `a`, `an`, `and`, `in`, `is`, `of`, `on`, `or`, `the`, `to`;
- слова печатаются по алфавиту в формате `слово: n1 n2 …`. Каждый номер строки — один раз, даже если слово встречается в строке несколько раз. Номера по возрастанию.

Для списка номеров удобна вторая самоссылающаяся структура — связный список: `struct lnode { int line; struct lnode *next; }`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100

static const char *noise[] = {"a", "an", "and", "in", "is", "of", "on", "or", "the", "to"};

int is_noise(const char *w)
{
    for (size_t i = 0; i < sizeof noise / sizeof noise[0]; i++)
        if (strcmp(w, noise[i]) == 0)
            return 1;
    return 0;
}

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100

static const char *noise[] = {"a", "an", "and", "in", "is", "of", "on", "or", "the", "to"};

int is_noise(const char *w)
{
    for (size_t i = 0; i < sizeof noise / sizeof noise[0]; i++)
        if (strcmp(w, noise[i]) == 0)
            return 1;
    return 0;
}

struct lnode {              /* list of line numbers */
    int line;
    struct lnode *next;
};

struct tnode {
    char *word;
    struct lnode *first, *last;
    struct tnode *left, *right;
};

struct tnode *addtree(struct tnode *p, const char *w, int line)
{
    int cond;

    if (p == NULL) {
        p = malloc(sizeof *p);
        p->word = malloc(strlen(w) + 1);
        strcpy(p->word, w);
        p->first = p->last = NULL;
        p->left = p->right = NULL;
        cond = 0;
    } else
        cond = strcmp(w, p->word);
    if (cond == 0) {
        if (p->last == NULL || p->last->line != line) {   /* each line once */
            struct lnode *ln = malloc(sizeof *ln);
            ln->line = line;
            ln->next = NULL;
            if (p->last)
                p->last->next = ln;
            else
                p->first = ln;
            p->last = ln;
        }
    } else if (cond < 0)
        p->left = addtree(p->left, w, line);
    else
        p->right = addtree(p->right, w, line);
    return p;
}

void treeprint(const struct tnode *p)
{
    if (p == NULL)
        return;
    treeprint(p->left);
    printf("%s:", p->word);
    for (const struct lnode *ln = p->first; ln != NULL; ln = ln->next)
        printf(" %d", ln->line);
    printf("\n");
    treeprint(p->right);
}

int main(void)
{
    struct tnode *root = NULL;
    char word[MAXWORD];
    int c, len = 0, line = 1;

    while ((c = getchar()) != EOF) {
        if (isalpha(c)) {
            if (len < MAXWORD - 1)
                word[len++] = (char)tolower(c);
            continue;
        }
        if (len > 0) {
            word[len] = '\0';
            if (!is_noise(word))
                root = addtree(root, word, line);
            len = 0;
        }
        if (c == '\n')
            line++;
    }
    if (len > 0) {
        word[len] = '\0';
        if (!is_noise(word))
            root = addtree(root, word, line);
    }
    treeprint(root);
    return 0;
}
---tests
stdin: The quick brown fox\njumps over the lazy dog.\nThe dog sleeps; the fox runs.\nA fox, a FOX!
stdout:
brown: 1
dog: 2 3
fox: 1 3 4
jumps: 2
lazy: 2
over: 2
quick: 1
runs: 3
sleeps: 3
---hint
Читайте символы по одному и сами собирайте слова из букв: так легко считать строки по `'\n'`.
---hint
В узле дерева храните указатели на первый и последний элементы списка номеров. Новый номер добавляйте в конец, только если он отличается от последнего.
````

````task
id: kr-ex-6-4
title: Упражнение 6-4. Слова по частоте
---
Напишите программу, которая печатает **различные** слова ввода, отсортированные по **убыванию** частоты. Перед словом печатается число повторений: формат `%4d %s`.

Правила: слово — последовательность латинских букв, регистр не различается (печатайте в нижнем регистре). Слова с одинаковой частотой — по алфавиту.

План: подсчитать слова деревом, как в разделе 6.5, затем собрать указатели на все узлы в массив и отсортировать его (например, `qsort` из `<stdlib.h>`) по нужному правилу.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100
#define MAXNODES 1000

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define MAXWORD 100
#define MAXNODES 1000

struct tnode {
    char *word;
    int count;
    struct tnode *left, *right;
};

struct tnode *nodes[MAXNODES];
int nnodes = 0;

struct tnode *addtree(struct tnode *p, const char *w)
{
    int cond;

    if (p == NULL) {
        p = malloc(sizeof *p);
        p->word = malloc(strlen(w) + 1);
        strcpy(p->word, w);
        p->count = 1;
        p->left = p->right = NULL;
        if (nnodes < MAXNODES)
            nodes[nnodes++] = p;        /* remember every node for sorting */
    } else if ((cond = strcmp(w, p->word)) == 0)
        p->count++;
    else if (cond < 0)
        p->left = addtree(p->left, w);
    else
        p->right = addtree(p->right, w);
    return p;
}

/* by_frequency: more frequent first, then alphabetical */
int by_frequency(const void *a, const void *b)
{
    const struct tnode *x = *(struct tnode *const *)a;
    const struct tnode *y = *(struct tnode *const *)b;

    if (x->count != y->count)
        return y->count - x->count;
    return strcmp(x->word, y->word);
}

int main(void)
{
    struct tnode *root = NULL;
    char word[MAXWORD];
    int c, len = 0;

    while ((c = getchar()) != EOF) {
        if (isalpha(c)) {
            if (len < MAXWORD - 1)
                word[len++] = (char)tolower(c);
            continue;
        }
        if (len > 0) {
            word[len] = '\0';
            root = addtree(root, word);
            len = 0;
        }
    }
    if (len > 0) {
        word[len] = '\0';
        root = addtree(root, word);
    }
    qsort(nodes, nnodes, sizeof nodes[0], by_frequency);
    for (int i = 0; i < nnodes; i++)
        printf("%4d %s\n", nodes[i]->count, nodes[i]->word);
    return 0;
}
---tests
stdin: the cat and the hat\nThe cat sat. A hat!
stdout:
   3 the
   2 cat
   2 hat
   1 a
   1 and
   1 sat
===
stdin: b a c b a b
stdout:
   3 b
   2 a
   1 c
---hint
В `qsort` функции сравнения передаются **адреса элементов** массива. Элементы — указатели на узлы, значит в функцию придут `struct tnode **` (как `const void *`).
---hint
Равную частоту разбивайте по алфавиту через `strcmp`, иначе порядок будет зависеть от алгоритма сортировки.
````
