---
id: strings-practice
title: Практикум: программы со строками
summary: Накопление строки по символам, рисование текста, безопасный буфер, типичные ошибки и задачи на всю часть 6.
sources: Прата, гл. 11 (упражнения); Кочан, гл. 10 (упражнения); King, гл. 13 (проекты); Tiny C Projects; SEI CERT C (STR30–STR38)
---

## Строка по символам

Программа, которая принимает символы по одному, собирает строку сама. Главное — **не выйти за буфер** и не потерять нулевой символ:

```c debug stdin="short\nthis line is too long for the buffer\nok\n"
#include <stdio.h>
#include <stdbool.h>

#define SIZE 12

char buffer[SIZE];
int length = 0;
bool overflow = false;

/* add_char: accept one character; return true when a line is ready */
bool add_char(char c)
{
    if (c == '\n') {
        buffer[length] = '\0';
        length = 0;
        return true;
    }
    if (length < SIZE - 1) {
        buffer[length++] = c;
    } else {
        overflow = true;            /* the rest of the line is dropped */
    }
    return false;
}

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {
        if (add_char((char)c)) {
            printf("[%s]%s\n", buffer, overflow ? " (cut)" : "");
            overflow = false;
        }
    }
    return 0;
}
```

Функция помнит состояние между вызовами, поэтому её можно вызывать откуда угодно — хоть из обработчика прерывания. Строка собирается в одном месте, а разбирается в другом.

## Выравнивание текста

```c stdin="left\nhello world\nC\n"
#include <stdio.h>
#include <string.h>

#define WIDTH 21

void print_centered(const char *s, int width)
{
    int n = (int)strlen(s);
    int left = n < width ? (width - n) / 2 : 0;

    printf("|%*s%s%*s|\n", left, "", s, n < width ? width - n - left : 0, "");
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        print_centered(line, WIDTH);
    }
    return 0;
}
```

Звёздочка в `%*s` означает «ширина задана аргументом». Печать пустой строки в поле нужной ширины — простой способ получить столько-то пробелов.

## Типичные ошибки

- **Нет места для `'\0'`**: для слова из 8 букв нужен массив из 9.
- **`scanf("%s", …)` без ширины** — переполнение буфера.
- **Сравнение через `==`** вместо `strcmp`.
- **`'\n'` после `fgets`** не удалён, и сравнение строк не работает.
- **Изменение литерала** через `char *`.
- **`printf(s)`** вместо `printf("%s", s)`.
- **`strlen` в условии цикла** — медленно на длинных строках.
- **Возврат локального массива** из функции.
- **Забыт ноль** после сборки строки вручную.

```quiz
? Что не так?
| char name[5];
| strcpy(name, "Maria");
+ нет места для `'\0'`
- нужен `&name`
- всё верно

? Почему условие `strcmp(line, "quit") == 0` не срабатывает после `fgets`?
+ в строке остался `'\n'`
- `strcmp` сравнивает адреса
- нужно `line == "quit"`

? Что напечатает `printf("[%*s]", 4, "ab");`?
= [  ab]

? Чем опасно `printf(user_input)`?
+ символ `%` во вводе станет спецификатором
- строка не напечатается
- ничем
```

## Задачи

````task
id: anagrams
title: Анаграммы
---
Анаграммы — слова из одних и тех же букв: `listen` и `silent`. Прочитайте пары слов и напечатайте `anagrams` или `different`. Регистр не важен. Посчитайте буквы массивом счётчиков.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <ctype.h>

bool are_anagrams(const char *a, const char *b)
{
    return false;
}

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        printf("%s\n", are_anagrams(a, b) ? "anagrams" : "different");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <ctype.h>

#define LETTERS 26

bool are_anagrams(const char *a, const char *b)
{
    int count[LETTERS] = {0};

    for (; *a != '\0'; a++) {
        if (isalpha((unsigned char)*a)) {
            count[tolower((unsigned char)*a) - 'a']++;
        }
    }
    for (; *b != '\0'; b++) {
        if (isalpha((unsigned char)*b)) {
            count[tolower((unsigned char)*b) - 'a']--;
        }
    }
    for (int i = 0; i < LETTERS; i++) {
        if (count[i] != 0) {
            return false;
        }
    }
    return true;
}

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        printf("%s\n", are_anagrams(a, b) ? "anagrams" : "different");
    }
    return 0;
}
---tests
stdin: listen Silent abc abd aab abb
stdout:
anagrams
different
different
===
stdin: a a ab abc Tea eAt
stdout:
anagrams
different
anagrams
---hint
Буквы первого слова увеличивают счётчики, второго — уменьшают. У анаграмм в конце одни нули.
````

````task
id: password-check
title: Надёжность пароля
---
Прочитайте строки с паролями и для каждого напечатайте `strong` или все найденные недостатки через `, ` в таком порядке: `short` (меньше 8 символов), `no upper` (нет заглавной буквы), `no lower` (нет строчной), `no digit` (нет цифры), `has space` (есть пробел).
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

/* report: print the text with a comma before it if it is not the first */
int report(int problems, const char *text)
{
    printf("%s%s", problems > 0 ? ", " : "", text);
    return problems + 1;
}

void check(const char *s)
{
    int upper = 0, lower = 0, digits = 0, spaces = 0, problems = 0;

    for (int i = 0; s[i] != '\0'; i++) {
        unsigned char c = (unsigned char)s[i];

        if (isupper(c)) {
            upper++;
        } else if (islower(c)) {
            lower++;
        } else if (isdigit(c)) {
            digits++;
        } else if (c == ' ') {
            spaces++;
        }
    }
    if (strlen(s) < 8) {
        problems = report(problems, "short");
    }
    if (upper == 0) {
        problems = report(problems, "no upper");
    }
    if (lower == 0) {
        problems = report(problems, "no lower");
    }
    if (digits == 0) {
        problems = report(problems, "no digit");
    }
    if (spaces > 0) {
        problems = report(problems, "has space");
    }
    printf("%s\n", problems == 0 ? "strong" : "");
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        check(line);
    }
    return 0;
}
---tests
stdin: Passw0rd\nabc\nABCDEFGH1\nMy Pass 12\n
stdout:
strong
short, no upper, no digit
no lower
has space
===
stdin: 12345678\n\naB3\n
stdout:
no upper, no lower
short, no upper, no lower, no digit
short
---hint
Посчитайте символы каждого вида за один проход, потом проверьте условия по порядку.
````

````task
id: morse-code
title: Азбука Морзе
---
Прочитайте строки текста и напечатайте их азбукой Морзе: буквы разделяются пробелом, слова — ` / `. Регистр не важен, символы кроме букв и пробелов пропускаются. Коды букв даны в массиве. Лишних пробелов в тексте и в начале строки нет.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static const char *codes[26] = {
    ".-", "-...", "-.-.", "-..", ".", "..-.", "--.", "....", "..", ".---", "-.-", ".-..", "--",
    "-.", "---", ".--.", "--.-", ".-.", "...", "-", "..-", "...-", ".--", "-..-", "-.--", "--.."
};

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static const char *codes[26] = {
    ".-", "-...", "-.-.", "-..", ".", "..-.", "--.", "....", "..", ".---", "-.-", ".-..", "--",
    "-.", "---", ".--.", "--.-", ".-.", "...", "-", "..-", "...-", ".--", "-..-", "-.--", "--.."
};

void print_morse(const char *s)
{
    int printed = 0;                    /* something is already on the line */

    for (; *s != '\0'; s++) {
        const char *code = NULL;

        if (isalpha((unsigned char)*s)) {
            code = codes[tolower((unsigned char)*s) - 'a'];
        } else if (*s == ' ') {
            code = "/";
        }
        if (code != NULL) {
            printf("%s%s", printed ? " " : "", code);
            printed = 1;
        }
    }
    printf("\n");
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        print_morse(line);
    }
    return 0;
}
---tests
stdin: SOS\nhello world\n
stdout:
... --- ...
.... . .-.. .-.. --- / .-- --- .-. .-.. -..
===
stdin: E!\na b\n
stdout:
.
.- / -...
---hint
Номер буквы — `tolower(c) - 'a'`. Пробел печатайте **перед** каждым кодом, кроме первого.
````

````task
id: hangman
title: Виселица
---
Первое слово ввода — загаданное (строчные латинские буквы), затем идут буквы-догадки. После каждой догадки напечатайте слово, где неотгаданные буквы заменены `_`, и число оставшихся ошибок: `_a__a 6`. Сначала ошибок можно сделать 6. Повторная буква не считается ни ошибкой, ни удачей — печатается `repeated`. Игра кончается словом `won` или `lost: banana`; если буквы кончились раньше — `unfinished`.
---starter
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

#define MAX_ERRORS 6

int main(void)
{
    char word[50], c;

    if (scanf("%49s", word) != 1) {
        return 1;
    }
    while (scanf(" %c", &c) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

#define MAX_ERRORS 6

/* open_letter: show every c of the word in shown; return true if there is one */
bool open_letter(const char *word, char *shown, char c)
{
    bool found = false;

    for (int i = 0; word[i] != '\0'; i++) {
        if (word[i] == c) {
            shown[i] = c;
            found = true;
        }
    }
    return found;
}

int main(void)
{
    char word[50], shown[50], c;
    bool used[26] = {false};
    int errors_left = MAX_ERRORS;

    if (scanf("%49s", word) != 1) {
        return 1;
    }
    size_t n = strlen(word);
    for (size_t i = 0; i < n; i++) {
        shown[i] = '_';
    }
    shown[n] = '\0';

    while (scanf(" %c", &c) == 1) {
        if (c < 'a' || c > 'z') {
            continue;
        }
        if (used[c - 'a']) {
            printf("repeated\n");
            continue;
        }
        used[c - 'a'] = true;
        if (!open_letter(word, shown, c)) {
            errors_left--;
        }
        printf("%s %d\n", shown, errors_left);
        if (strcmp(word, shown) == 0) {
            printf("won\n");
            return 0;
        }
        if (errors_left == 0) {
            printf("lost: %s\n", word);
            return 0;
        }
    }
    printf("unfinished\n");
    return 0;
}
---tests
stdin: banana a x n a b
stdout:
_a_a_a 6
_a_a_a 5
_anana 5
repeated
banana 5
won
===
stdin: cat q w e r y u i
stdout:
___ 5
___ 4
___ 3
___ 2
___ 1
___ 0
lost: cat
===
stdin: hi h
stdout:
h_ 6
unfinished
---hint
Заведите вторую строку той же длины из подчёркиваний. Удачная догадка открывает в ней **все** вхождения буквы.
---hint
Выигрыш — когда обе строки равны. Использованные буквы запоминайте в массиве из 26 флагов.
````

````task
id: text-formatter
title: Текст по ширине
---
Прочитайте ширину `w` и затем слова до конца ввода. Напечатайте текст, перенося слова так, чтобы строка была **не длиннее** `w`. Слова разделяются одним пробелом, пробелов в конце строк нет. Слово длиннее `w` занимает отдельную строку целиком. Слова не длиннее 49 символов.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[50];
    int width;

    if (scanf("%d", &width) != 1) {
        return 1;
    }
    while (scanf("%49s", word) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[50];
    int width, used = 0;                /* characters on the current line */

    if (scanf("%d", &width) != 1) {
        return 1;
    }
    while (scanf("%49s", word) == 1) {
        int n = (int)strlen(word);

        if (used == 0) {
            printf("%s", word);
            used = n;
        } else if (used + 1 + n <= width) {
            printf(" %s", word);
            used += 1 + n;
        } else {
            printf("\n%s", word);
            used = n;
        }
    }
    if (used > 0) {
        printf("\n");
    }
    return 0;
}
---tests
stdin: 10\nthe quick brown fox jumps over
stdout:
the quick
brown fox
jumps over
===
stdin: 5\na bb ccc extraordinary dd e
stdout:
a bb
ccc
extraordinary
dd e
===
stdin: 20\none   two\nthree
stdout:
one two three
---hint
Храните, сколько символов уже на строке. Слово помещается, если `used + 1 + n <= width`.
````
