---
id: kr-6-2
title: Массивы структур. Указатели на структуры
summary: Подсчёт ключевых слов Си: таблица-массив структур, её инициализация и размер через sizeof, функция getword, двоичный поиск. Затем та же программа на указателях и выравнивание полей. Разделы 6.3–6.4, упражнение 6-1.
sources: K&R 2nd ed., гл. 6.3–6.4; Керниган, Ритчи (2001), гл. 6.3–6.4; Тондо, Гимпел «Книга ответов», упр. 6-1
---

## 6.3. Массивы структур

Задача: подсчитать, сколько раз каждое ключевое слово Си встречается во входном тексте. Нужны два параллельных набора данных: слова и счётчики. Можно завести два массива, `char *keyword[]` и `int keycount[]`. Но раз данные связаны попарно, естественнее **массив структур**:

```c norun
struct key {
    char *word;
    int count;
} keytab[NKEYS];
```

Массив инициализируется списком пар. Внутренние скобки вокруг каждой пары можно опускать, если инициализаторы — простые значения и все они есть. Но со скобками понятнее:

```c norun
struct key keytab[] = {
    {"auto", 0}, {"break", 0}, {"case", 0}, /* ... */
};
```

Размер массива компилятор считает сам. Чтобы узнать число элементов, не считая их вручную, используют `sizeof`:

```c norun
#define NKEYS (sizeof keytab / sizeof keytab[0])
```

`sizeof` вычисляется при компиляции, поэтому `NKEYS` — константа. (В `#if` использовать `sizeof` нельзя: препроцессор не знает типов. А в `#define` можно: там это просто текст.)

Слова в таблице **упорядочены**, поэтому искать можно двоичным поиском. Слова из ввода выдаёт функция `getword`. Она возвращает следующее «слово» — идентификатор (буква, затем буквы и цифры) — или одиночный символ, если слова нет.

```c debug stdin="int main(void)\n{\n    int i = 0;\n    while (i < 10) {\n        if (i % 2)\n            continue;\n        i++;\n    }\n    return 0;\n}\n"
#include <stdio.h>
#include <ctype.h>
#include <string.h>

#define MAXWORD 100

struct key {
    char *word;
    int count;
} keytab[] = {
    {"auto", 0}, {"break", 0}, {"case", 0}, {"char", 0},
    {"const", 0}, {"continue", 0}, {"default", 0}, {"do", 0},
    {"double", 0}, {"else", 0}, {"enum", 0}, {"extern", 0},
    {"float", 0}, {"for", 0}, {"goto", 0}, {"if", 0},
    {"int", 0}, {"long", 0}, {"register", 0}, {"return", 0},
    {"short", 0}, {"signed", 0}, {"sizeof", 0}, {"static", 0},
    {"struct", 0}, {"switch", 0}, {"typedef", 0}, {"union", 0},
    {"unsigned", 0}, {"void", 0}, {"volatile", 0}, {"while", 0}
};

#define NKEYS (sizeof keytab / sizeof keytab[0])

int getword(char *word, int lim);
int binsearch(const char *word, struct key tab[], int n);

/* count C keywords */
int main(void)
{
    int n;
    char word[MAXWORD];

    while (getword(word, MAXWORD) != EOF)
        if (isalpha((unsigned char)word[0]))
            if ((n = binsearch(word, keytab, NKEYS)) >= 0)
                keytab[n].count++;
    for (n = 0; n < (int)NKEYS; n++)
        if (keytab[n].count > 0)
            printf("%4d %s\n", keytab[n].count, keytab[n].word);
    return 0;
}

/* binsearch: find word in tab[0]...tab[n-1] */
int binsearch(const char *word, struct key tab[], int n)
{
    int low = 0, high = n - 1;

    while (low <= high) {
        int mid = (low + high) / 2;
        int cond = strcmp(word, tab[mid].word);
        if (cond < 0)
            high = mid - 1;
        else if (cond > 0)
            low = mid + 1;
        else
            return mid;
    }
    return -1;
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

В отладчике раскройте `keytab` в разделе **Global & static**. Это массив из 32 структур, у каждой строка и счётчик. Посмотрите, как растут счётчики у `int`, `if`, `while`.

Обратите внимание на `getword`. Чтобы узнать, что слово кончилось, она читает **лишний** символ и возвращает его через `ungetch`, как `getop` в калькуляторе. Функции `isspace`, `isalpha` и `isalnum` из `<ctype.h>` не зависят от кодировки.

## 6.4. Указатели на структуры

Перепишем программу так, чтобы `binsearch` возвращала **указатель** на найденную структуру, а не индекс:

```c norun
struct key *binsearch(const char *word, struct key *tab, int n)
{
    struct key *low = &tab[0];
    struct key *high = &tab[n];         /* one past the end */
    struct key *mid;

    while (low < high) {
        mid = low + (high - low) / 2;
        int cond = strcmp(word, mid->word);
        if (cond < 0)
            high = mid;
        else if (cond > 0)
            low = mid + 1;
        else
            return mid;
    }
    return NULL;
}
```

Два важных момента:

1. **Середину нельзя вычислить как `(low + high) / 2`**: складывать указатели запрещено. Зато вычитать можно: `high - low` — число элементов. Поэтому `mid = low + (high - low) / 2`. Заодно исчезла и ошибка переполнения из урока K3.1.
2. **`high` указывает за конец массива**: `&tab[n]`. Брать такой адрес законно, хотя разыменовывать его нельзя (раздел 5.4). Поэтому границы поиска полуоткрытые, `[low, high)`.

В `main` цикл печати тоже можно записать с указателями:

```c norun
for (struct key *p = keytab; p < keytab + NKEYS; p++)
    if (p->count > 0)
        printf("%4d %s\n", p->count, p->word);
```

`p++` сдвигает указатель на **следующую структуру**: компилятор прибавляет `sizeof(struct key)`, сколько бы байт ни занимала структура.

### Размер структуры — не сумма размеров полей

Поля выравниваются в памяти, и между ними могут остаться «дыры». Поэтому размер структуры может оказаться больше суммы размеров её полей:

```c
#include <stdio.h>

struct a { char c; int i; };            /* 1 + 4, but... */
struct b { char c1; char c2; int i; };
struct c { int i; char c; };            /* padding at the end too */
struct key { char *word; int count; };

int main(void)
{
    printf("%zu %zu %zu %zu\n", sizeof(struct a), sizeof(struct b), sizeof(struct c), sizeof(struct key));
    return 0;
}
```

`int` должен лежать по адресу, кратному 4. Поэтому после `char c` в `struct a` три байта пустуют. Пройдите программу в **Debug** с включённым флажком **bytes**, объявив переменную `struct a x = {'A', 1};`: адрес поля `x.i` на 4 больше адреса `x`. Отсюда правило книги: **никогда не считайте размер структуры вручную, используйте `sizeof`**.

> [!EMBEDDED]
> Выравнивание важно для протоколов и файлов: структура в памяти содержит «дыры», поэтому её нельзя просто отправить байтами по UART и ожидать, что другая сторона поймёт. Бывают компиляторные расширения вроде `__attribute__((packed))`, но они непереносимы, а на некоторых процессорах доступ к невыровненным данным медленный или вовсе вызывает исключение. Надёжнее собирать посылку по байтам вручную.

```quiz
? Чему равно `sizeof keytab / sizeof keytab[0]` для массива из 32 структур?
= 32
> Размер всего массива, делённый на размер одного элемента, — число элементов.

? Почему в версии с указателями нельзя написать `mid = (low + high) / 2`?
+ складывать указатели запрещено
- деление указателей возвращает double
- это медленнее
> Разность указателей — целое число элементов. Поэтому `mid = low + (high - low) / 2`.

? На сколько байт сдвигается `p++`, если `p` — указатель на `struct key` (у нас 8 байт)?
= 8
> Адресная арифметика работает в элементах, а не в байтах.

? Какой размер у `struct { char c; int i; }` на нашей платформе?
- 5
+ 8
- 4
> После `char` идут три байта выравнивания, чтобы `int` лежал по адресу, кратному 4.
```

## Упражнение 6-1

````task
id: kr-ex-6-1
title: Упражнение 6-1. Улучшенная getword
---
Наша `getword` не учитывает знаки подчёркивания, строковые константы, комментарии и строки препроцессора. Исправьте её:

- идентификатор может начинаться с `_` и содержать `_`: `int_value` — одно слово, а не ключевое слово `int`;
- строковые `"…"` и символьные `'…'` константы пропускаются целиком (внутри может быть `\"`);
- комментарии `/* … */` и `// …` пропускаются;
- строки, которые начинаются с `#` (после пробелов), пропускаются до конца строки.

Программа подсчёта ключевых слов в заготовке уже готова, меняется только `getword`.
---starter
#include <stdio.h>
#include <ctype.h>
#include <string.h>

#define MAXWORD 100

struct key {
    char *word;
    int count;
} keytab[] = {
    {"auto", 0}, {"break", 0}, {"case", 0}, {"char", 0},
    {"const", 0}, {"continue", 0}, {"default", 0}, {"do", 0},
    {"double", 0}, {"else", 0}, {"enum", 0}, {"extern", 0},
    {"float", 0}, {"for", 0}, {"goto", 0}, {"if", 0},
    {"int", 0}, {"long", 0}, {"register", 0}, {"return", 0},
    {"short", 0}, {"signed", 0}, {"sizeof", 0}, {"static", 0},
    {"struct", 0}, {"switch", 0}, {"typedef", 0}, {"union", 0},
    {"unsigned", 0}, {"void", 0}, {"volatile", 0}, {"while", 0}
};

#define NKEYS (sizeof keytab / sizeof keytab[0])

int getword(char *word, int lim);

int binsearch(const char *word, struct key tab[], int n)
{
    int low = 0, high = n - 1;

    while (low <= high) {
        int mid = (low + high) / 2;
        int cond = strcmp(word, tab[mid].word);
        if (cond < 0)
            high = mid - 1;
        else if (cond > 0)
            low = mid + 1;
        else
            return mid;
    }
    return -1;
}

int main(void)
{
    int n;
    char word[MAXWORD];

    while (getword(word, MAXWORD) != EOF)
        if (isalpha((unsigned char)word[0]) || word[0] == '_')
            if ((n = binsearch(word, keytab, NKEYS)) >= 0)
                keytab[n].count++;
    for (n = 0; n < (int)NKEYS; n++)
        if (keytab[n].count > 0)
            printf("%4d %s\n", keytab[n].count, keytab[n].word);
    return 0;
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

/* getword: improve me */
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
---solution
#include <stdio.h>
#include <ctype.h>
#include <string.h>

#define MAXWORD 100

struct key {
    char *word;
    int count;
} keytab[] = {
    {"auto", 0}, {"break", 0}, {"case", 0}, {"char", 0},
    {"const", 0}, {"continue", 0}, {"default", 0}, {"do", 0},
    {"double", 0}, {"else", 0}, {"enum", 0}, {"extern", 0},
    {"float", 0}, {"for", 0}, {"goto", 0}, {"if", 0},
    {"int", 0}, {"long", 0}, {"register", 0}, {"return", 0},
    {"short", 0}, {"signed", 0}, {"sizeof", 0}, {"static", 0},
    {"struct", 0}, {"switch", 0}, {"typedef", 0}, {"union", 0},
    {"unsigned", 0}, {"void", 0}, {"volatile", 0}, {"while", 0}
};

#define NKEYS (sizeof keytab / sizeof keytab[0])

int getword(char *word, int lim);

int binsearch(const char *word, struct key tab[], int n)
{
    int low = 0, high = n - 1;

    while (low <= high) {
        int mid = (low + high) / 2;
        int cond = strcmp(word, tab[mid].word);
        if (cond < 0)
            high = mid - 1;
        else if (cond > 0)
            low = mid + 1;
        else
            return mid;
    }
    return -1;
}

int main(void)
{
    int n;
    char word[MAXWORD];

    while (getword(word, MAXWORD) != EOF)
        if (isalpha((unsigned char)word[0]) || word[0] == '_')
            if ((n = binsearch(word, keytab, NKEYS)) >= 0)
                keytab[n].count++;
    for (n = 0; n < (int)NKEYS; n++)
        if (keytab[n].count > 0)
            printf("%4d %s\n", keytab[n].count, keytab[n].word);
    return 0;
}

#define BUFSIZE 100
int buf[BUFSIZE], bufp = 0;
int getch(void) { return bufp > 0 ? buf[--bufp] : getchar(); }
void ungetch(int c) { if (bufp < BUFSIZE) buf[bufp++] = c; }

static int at_line_start = 1;   /* only blanks seen since the last newline */

/* skip_quoted: skip a string or character constant that started with q */
static void skip_quoted(int q)
{
    int c;

    while ((c = getch()) != EOF && c != q)
        if (c == '\\')
            getch();            /* skip the escaped character */
}

/* getword: get next word or character from input */
int getword(char *word, int lim)
{
    int c, d;
    char *w = word;

    for (;;) {
        c = getch();
        if (c == '\n') {
            at_line_start = 1;
            continue;
        }
        if (isspace(c))
            continue;
        if (c == '#' && at_line_start) {        /* preprocessor line */
            while ((c = getch()) != EOF && c != '\n')
                ;
            continue;
        }
        at_line_start = 0;
        if (c == '"' || c == '\'') {
            skip_quoted(c);
            continue;
        }
        if (c == '/') {
            d = getch();
            if (d == '*') {                     /* block comment */
                int prev = 0;
                while ((c = getch()) != EOF && !(prev == '*' && c == '/'))
                    prev = c;
                continue;
            }
            if (d == '/') {                     /* line comment */
                while ((c = getch()) != EOF && c != '\n')
                    ;
                at_line_start = 1;
                continue;
            }
            ungetch(d);
        }
        break;
    }
    if (c != EOF)
        *w++ = c;
    if (!isalpha(c) && c != '_') {
        *w = '\0';
        return c;
    }
    for ( ; --lim > 0; w++)
        if (!isalnum(*w = getch()) && *w != '_') {
            ungetch(*w);
            break;
        }
    *w = '\0';
    return word[0];
}
---tests
stdin: int int_value = 1;\nchar *s = "while if for";\n/* return return */\n// do do do\n#define else 1\n  #include <stdio.h>\nreturn sizeof(int);
stdout:
   1 char
   2 int
   1 return
   1 sizeof
===
stdin: char c = '"'; if (c == '\'') return;\nconst char *t = "a \" while \" b"; static int x_; double _y;
stdout:
   2 char
   1 const
   1 double
   1 if
   1 int
   1 return
   1 static
---hint
Вынесите пропуск констант в отдельную функцию: после открывающей кавычки читайте символы до такой же кавычки, а после `\` пропускайте следующий символ без проверки.
---hint
Чтобы распознать строку препроцессора, запоминайте, были ли на текущей строке символы, кроме пробелов. Достаточно статической переменной `at_line_start`.
````
