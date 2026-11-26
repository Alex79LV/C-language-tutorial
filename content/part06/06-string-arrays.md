---
id: string-arrays
title: Массивы строк
summary: Таблица символов и массив указателей, названия по номеру, поиск слова в списке, сортировка имён двумя способами, аргументы командной строки.
sources: Прата, гл. 11 («A String Example: Sorting Strings», «Command-Line Arguments»); Кочан, гл. 10–11; King, гл. 13.7; K&R, разд. 5.6–5.10
---

## Массив указателей

Если строки известны заранее и не меняются, удобнее всего массив указателей на литералы:

```c debug stdin="2 5 0"
#include <stdio.h>

int main(void)
{
    const char *days[] = {"Monday", "Tuesday", "Wednesday", "Thursday",
                          "Friday", "Saturday", "Sunday"};
    int count = sizeof days / sizeof days[0];
    int n;

    while (scanf("%d", &n) == 1) {
        if (n >= 1 && n <= count)
            printf("%s\n", days[n - 1]);
        else
            printf("no such day\n");
    }
    return 0;
}
```

Это заменяет `switch` на семь вариантов. `days[0]` — указатель на строку `"Monday"`, `days[0][3]` — её символ `'d'`.

## Таблица символов

Если строки читаются или меняются, нужна память под каждую. Её даёт **двумерный** массив `char`: первый индекс — номер строки, второй — символ.

```c debug stdin="Ken Dennis Brian"
#include <stdio.h>

#define MAX_NAMES 10
#define MAX_LEN   20

int main(void)
{
    char names[MAX_NAMES][MAX_LEN];
    int n = 0;

    while (n < MAX_NAMES && scanf("%19s", names[n]) == 1) {
        n++;
    }
    for (int i = n - 1; i >= 0; i--) {
        printf("%s ", names[i]);
    }
    printf("\n");
    return 0;
}
```

`names[n]` — строка целиком, то есть адрес её начала, поэтому в `scanf` знак `&` не нужен. Под каждую строку отведено 20 байт, даже если слово короткое.

| | `const char *a[]` | `char a[10][20]` |
|---|---|---|
| память | указатели, сами строки отдельно | 200 байт всегда |
| менять символы | нельзя (литералы) | можно |
| читать ввод | нельзя: нет памяти | можно |
| поменять строки местами | поменять указатели | копировать `strcpy` |

## Поиск слова в списке

```c stdin="green purple red"
#include <stdio.h>
#include <string.h>

/* find_word: index of the word in the list, or -1 */
int find_word(const char *list[], int n, const char *word)
{
    for (int i = 0; i < n; i++) {
        if (strcmp(list[i], word) == 0) {
            return i;
        }
    }
    return -1;
}

int main(void)
{
    const char *colors[] = {"red", "green", "blue"};
    char word[20];

    while (scanf("%19s", word) == 1) {
        printf("%s: %d\n", word, find_word(colors, 3, word));
    }
    return 0;
}
```

Так `switch` по строкам, которого в Си нет, заменяют поиском номера и обычным `switch` по нему.

## Сортировка

Для таблицы символов при обмене приходится копировать строки целиком:

```c debug stdin="pear apple fig banana"
#include <stdio.h>
#include <string.h>

#define MAX 10
#define LEN 20

void sort_names(char names[][LEN], int n)
{
    for (int i = 1; i < n; i++) {
        char key[LEN];
        int j = i;

        strcpy(key, names[i]);
        while (j > 0 && strcmp(names[j - 1], key) > 0) {
            strcpy(names[j], names[j - 1]);
            j--;
        }
        strcpy(names[j], key);
    }
}

int main(void)
{
    char names[MAX][LEN];
    int n = 0;

    while (n < MAX && scanf("%19s", names[n]) == 1)
        n++;
    sort_names(names, n);
    for (int i = 0; i < n; i++)
        printf("%s ", names[i]);
    printf("\n");
    return 0;
}
```

Быстрее сортировать **указатели**: сами строки остаются на месте, меняются только адреса. Исходный порядок при этом сохраняется в таблице:

```c debug stdin="pear apple fig banana"
#include <stdio.h>
#include <string.h>

#define MAX 10
#define LEN 20

void sort_pointers(const char *p[], int n)
{
    for (int i = 1; i < n; i++) {
        const char *key = p[i];
        int j = i;

        while (j > 0 && strcmp(p[j - 1], key) > 0) {
            p[j] = p[j - 1];            /* only addresses move */
            j--;
        }
        p[j] = key;
    }
}

int main(void)
{
    char names[MAX][LEN];
    const char *sorted[MAX];
    int n = 0;

    while (n < MAX && scanf("%19s", names[n]) == 1) {
        sorted[n] = names[n];
        n++;
    }
    sort_pointers(sorted, n);
    for (int i = 0; i < n; i++)
        printf("%-8s %s\n", names[i], sorted[i]);
    return 0;
}
```

В отладчике видно, как стрелки переставляются, а таблица не меняется.

## Аргументы командной строки

`main` может принимать параметры. `argc` — сколько слов в команде запуска, `argv` — массив указателей на эти слова. `argv[0]` — имя программы.

```c args="Ada Grace"
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc < 2) {
        printf("usage: hello name...\n");
        return 1;
    }
    for (int i = 1; i < argc; i++) {
        printf("Hello, %s!\n", argv[i]);
    }
    return 0;
}
```

Аргументы в учебнике задаются в панели **Input**. Все они — строки: число из `argv[1]` нужно преобразовать, об этом следующий урок. Подробный разбор — в [треке K&R](#/l/kr-5-5).

```quiz
? Что такое `names[2]` в `char names[10][20]`?
+ строка — массив из 20 символов
- символ
- указатель на 10 строк

? Сколько байт занимает `char t[5][16]`?
= 80

? Почему в `scanf("%19s", names[i])` нет `&`?
+ `names[i]` — массив, его имя уже адрес
- забыли
- `%s` не требует адреса

? Что быстрее переставлять при сортировке длинных строк?
+ указатели на них
- сами строки
- одинаково

? Чему равно `argc` при запуске `prog a b`?
= 3
```

## Практика

````task
id: number-to-month
title: Дата словами
---
Прочитайте даты в виде `день месяц год` и напечатайте `5 March 2024`. Названия месяцев храните в массиве строк. Для несуществующего месяца напечатайте `bad month`.
---starter
#include <stdio.h>

int main(void)
{
    int day, month, year;

    while (scanf("%d %d %d", &day, &month, &year) == 3) {

    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    const char *months[] = {"January", "February", "March", "April", "May", "June", "July",
                            "August", "September", "October", "November", "December"};
    int day, month, year;

    while (scanf("%d %d %d", &day, &month, &year) == 3) {
        if (month >= 1 && month <= 12) {
            printf("%d %s %d\n", day, months[month - 1], year);
        } else {
            printf("bad month\n");
        }
    }
    return 0;
}
---rules
forbid /\bswitch\b/ `switch` не используется.
require /\*\s*\w+\s*\[|\w+\s*\[[^\]]*\]\s*\[/ Названия хранятся в массиве строк.
---tests
stdin: 5 3 2024 1 1 2000 31 12 1999
stdout:
5 March 2024
1 January 2000
31 December 1999
===
stdin: 1 13 2024 10 0 1 7 8 2010
stdout:
bad month
bad month
7 August 2010
---hint
Названию месяца `m` соответствует индекс `m - 1`.
````

````task
id: unique-words
title: Разные слова
---
Прочитайте слова до конца ввода (не больше 50 слов до 19 букв) и напечатайте **различные** слова в алфавитном порядке с количеством повторов: `apple 2`. Регистр различается.
---starter
#include <stdio.h>
#include <string.h>

#define MAX 50
#define LEN 20

int main(void)
{
    char words[MAX][LEN];
    int count[MAX];
    int n = 0;
    char word[LEN];

    while (scanf("%19s", word) == 1) {

    }
    for (int i = 0; i < n; i++) {
        printf("%s %d\n", words[i], count[i]);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX 50
#define LEN 20

int main(void)
{
    char words[MAX][LEN];
    int count[MAX];
    int n = 0;
    char word[LEN];

    while (scanf("%19s", word) == 1) {
        int place = 0;

        while (place < n && strcmp(words[place], word) < 0) {
            place++;
        }
        if (place < n && strcmp(words[place], word) == 0) {
            count[place]++;
        } else if (n < MAX) {
            for (int i = n; i > place; i--) {       /* make room, keep the order */
                strcpy(words[i], words[i - 1]);
                count[i] = count[i - 1];
            }
            strcpy(words[place], word);
            count[place] = 1;
            n++;
        }
    }
    for (int i = 0; i < n; i++) {
        printf("%s %d\n", words[i], count[i]);
    }
    return 0;
}
---tests
stdin: the cat and the dog and the bird
stdout:
and 2
bird 1
cat 1
dog 1
the 3
===
stdin: b a B b
stdout:
B 1
a 1
b 2
===
stdin:
stdout:

---hint
Держите список упорядоченным: найдите место слова, и если его ещё нет — сдвиньте остальные и вставьте. Вместе со словами сдвигаются счётчики.
````

````task
id: args-sum
title: Калькулятор из командной строки
---
Программа получает операцию и слова аргументами: `join a b c` печатает слова через дефис (`a-b-c`), `longest a bb c` — самое длинное слово (первое из равных), `count a b` — их количество. Без операции или слов печатается `usage: prog command word...`, при неизвестной операции — `unknown command: xyz`.
---starter
#include <stdio.h>
#include <string.h>

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(int argc, char *argv[])
{
    if (argc < 3) {
        printf("usage: prog command word...\n");
        return 1;
    }
    if (strcmp(argv[1], "join") == 0) {
        for (int i = 2; i < argc; i++) {
            printf("%s%s", argv[i], i < argc - 1 ? "-" : "\n");
        }
    } else if (strcmp(argv[1], "longest") == 0) {
        int best = 2;

        for (int i = 3; i < argc; i++) {
            if (strlen(argv[i]) > strlen(argv[best])) {
                best = i;
            }
        }
        printf("%s\n", argv[best]);
    } else if (strcmp(argv[1], "count") == 0) {
        printf("%d\n", argc - 2);
    } else {
        printf("unknown command: %s\n", argv[1]);
        return 1;
    }
    return 0;
}
---tests
args: join red green blue
stdout:
red-green-blue
===
args: longest a ccc bbb dd
stdout:
ccc
===
args: count x y
stdout:
2
===
args: join
stdout:
usage: prog command word...
===
args: reverse a
stdout:
unknown command: reverse
===
stdout:
usage: prog command word...
---hint
Команда — `argv[1]`, слова начинаются с `argv[2]`. Сравнивайте строки через `strcmp`.
````
