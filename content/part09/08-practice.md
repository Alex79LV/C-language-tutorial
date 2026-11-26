---
id: files-practice
title: Практикум: файлы
summary: Порядок работы над программой с файлами, разбор модуля хранения, контрольный список. Четыре задачи — поиск по файлам, сравнение файлов, сжатие повторов и телефонная книга.
sources: Прата, гл. 13 (упражнения); Кочан, гл. 16; King, гл. 22 (проекты); K&R, гл. 7; Gookin «Tiny C Projects»
---

## Порядок работы

1. Решите, **что** хранить и в каком виде: текст (удобно человеку) или двоичный (постоянная длина записей, большой объём).
2. Напишите пример файла **руками** — по нему видно все особые случаи.
3. Отделите разбор от чтения: функция, которая получает **строку** или `FILE *`, проверяется без диска.
4. Сначала загрузка и сохранение, потом команды.
5. Проверьте плохие файлы: пустой, без последнего `\n`, с лишними полями, несуществующий.

## Разбор: модуль хранения

Модуль `notes` прячет файл от остальной программы. `main.c` не знает ни имени файла, ни его формата.

```c stdin="add buy milk\nadd call Anna\nadd pay rent\ndone 2\nlist\n"
//// main.c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "notes.h"

int main(void)
{
    char line[200];

    if (notes_load() != 0) {
        printf("new notebook\n");
    }
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if (strncmp(line, "add ", 4) == 0) {
            if (notes_add(line + 4) != 0) {
                printf("the notebook is full\n");
            }
        } else if (strncmp(line, "done ", 5) == 0) {
            if (notes_done(atoi(line + 5)) != 0) {
                printf("no such note\n");
            }
        } else if (strcmp(line, "list") == 0) {
            notes_print(stdout);
        }
    }
    if (notes_save() != 0) {
        perror("notes");
        return 1;
    }
    return 0;
}
//// notes.h
#ifndef NOTES_H
#define NOTES_H

#include <stdio.h>

/* All the functions return 0 on success. */
int notes_load(void);
int notes_save(void);
int notes_add(const char *text);
int notes_done(int number);         /* numbers start with 1 */
void notes_print(FILE *out);

#endif
//// notes.c
#include "notes.h"
#include <string.h>

#define FILE_NAME "notes.txt"
#define TEMP_NAME "notes.tmp"
#define MAX_NOTES 50
#define MAX_TEXT 100

typedef struct {
    char done;                      /* '+' or '-' */
    char text[MAX_TEXT];
} note_t;

static note_t notes[MAX_NOTES];
static int count = 0;

static int parse_note(const char *line, note_t *n)
{
    return sscanf(line, "%c %99[^\n]", &n->done, n->text) == 2 && (n->done == '+' || n->done == '-');
}

int notes_load(void)
{
    FILE *f = fopen(FILE_NAME, "r");
    char line[MAX_TEXT + 10];

    if (f == NULL) {
        return -1;
    }
    count = 0;
    while (count < MAX_NOTES && fgets(line, sizeof line, f) != NULL) {
        if (parse_note(line, &notes[count])) {
            count++;
        }
    }
    fclose(f);
    return 0;
}

int notes_save(void)
{
    FILE *f = fopen(TEMP_NAME, "w");

    if (f == NULL) {
        return -1;
    }
    notes_print(f);
    if (fclose(f) != 0) {
        remove(TEMP_NAME);
        return -1;
    }
    remove(FILE_NAME);              /* may be missing: that is fine */
    return rename(TEMP_NAME, FILE_NAME);
}

int notes_add(const char *text)
{
    if (count == MAX_NOTES) {
        return -1;
    }
    notes[count].done = '-';
    notes[count].text[0] = '\0';
    strncat(notes[count].text, text, MAX_TEXT - 1);
    count++;
    return 0;
}

int notes_done(int number)
{
    if (number < 1 || number > count) {
        return -1;
    }
    notes[number - 1].done = '+';
    return 0;
}

void notes_print(FILE *out)
{
    for (int i = 0; i < count; i++) {
        fprintf(out, "%c %s\n", notes[i].done, notes[i].text);
    }
}
```

Обратите внимание: `notes_print` печатает и на экран, и в файл — формат один, а сохранение идёт через временный файл.

## Контрольный список

- Результат каждого `fopen` проверен?
- Каждый открытый файл закрывается на любом пути, в том числе при ошибке?
- В условии цикла — результат чтения, а не `feof`?
- Переменная для `fgetc` имеет тип `int`?
- У файла, открытого на запись, проверен `fclose`?
- Двоичные файлы открыты с буквой `b`?
- Между чтением и записью одного потока есть `fseek`?
- Исходный файл нельзя потерять, если запись оборвётся?

```quiz
? Зачем сохранять через временный файл?
+ если запись оборвётся, старый файл останется цел
- так быстрее
- иначе не сработает `fclose`

? Почему функция печати принимает `FILE *`?
+ она годится и для экрана, и для файла
- иначе `printf` не работает
- чтобы открыть файл внутри

? Какие файлы обязательно проверить?
+ пустой
+ несуществующий
+ с испорченной строкой
- только правильный

? Где лучше проверять правильность строки файла?
+ в отдельной функции разбора
- в `main`
- нигде: файл всегда правильный
```

## Задачи

````task
id: grep-files
title: Поиск по файлам
---
Программа `образец файл…` печатает строки, в которых встречается образец (без учёта регистра латинских букв): `файл:номер: строка`. Если файл не открылся — `файл: cannot open`, работа продолжается. В конце — `N matches`. Строки короче 200 символов.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(int argc, char *argv[])
{
    if (argc < 2) {
        return 1;
    }

    return 0;
}
---file main.txt
Open the file.
Read a line,
close the FILE.
---file todo.txt
profile the program
nothing here
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static int starts_with(const char *s, const char *p)
{
    while (*p != '\0') {
        if (tolower((unsigned char)*s) != tolower((unsigned char)*p)) {
            return 0;
        }
        s++;
        p++;
    }
    return 1;
}

static int contains(const char *s, const char *p)
{
    do {
        if (starts_with(s, p)) {
            return 1;
        }
    } while (*s++ != '\0');
    return 0;
}

static int search(FILE *f, const char *name, const char *pattern)
{
    char line[200];
    int number = 0, found = 0;

    while (fgets(line, sizeof line, f) != NULL) {
        number++;
        line[strcspn(line, "\n")] = '\0';
        if (contains(line, pattern)) {
            printf("%s:%d: %s\n", name, number, line);
            found++;
        }
    }
    return found;
}

int main(int argc, char *argv[])
{
    int found = 0;

    if (argc < 2) {
        return 1;
    }
    for (int i = 2; i < argc; i++) {
        FILE *f = fopen(argv[i], "r");

        if (f == NULL) {
            printf("%s: cannot open\n", argv[i]);
            continue;
        }
        found += search(f, argv[i], argv[1]);
        fclose(f);
    }
    printf("%d matches\n", found);
    return 0;
}
---tests
args: file main.txt todo.txt
stdout:
main.txt:1: Open the file.
main.txt:3: close the FILE.
todo.txt:1: profile the program
3 matches
===
args: LINE none.txt main.txt
stdout:
none.txt: cannot open
main.txt:2: Read a line,
1 matches
===
args: xyz todo.txt
stdout:
0 matches
---hint
`starts_with` сравнивает без учёта регистра с текущего места, `contains` пробует все места строки.
````

````task
id: compare-files
title: Сравнить файлы
---
Программа сравнивает два файла побайтно. Печатает: `same, N bytes`; `differ at byte K: XX YY` (номер с нуля и значения байтов двумя шестнадцатеричными цифрами); `first is longer by N` или `second is longer by N`, если один файл — начало другого; `cannot open ИМЯ`. Все открытые файлы закрываются.
---starter
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc != 3) {
        return 1;
    }

    return 0;
}
---file a.txt
hello
world
---file b.txt
hello
World
---file c.txt
hello
---file empty.txt
---solution
#include <stdio.h>

static void compare(FILE *a, FILE *b)
{
    long n = 0, extra = 0;
    int x, y;

    for (;;) {
        x = fgetc(a);
        y = fgetc(b);
        if (x != y || x == EOF) {
            break;
        }
        n++;
    }
    if (x == y) {
        printf("same, %ld bytes\n", n);
        return;
    }
    if (x != EOF && y != EOF) {
        printf("differ at byte %ld: %02X %02X\n", n, x, y);
        return;
    }
    do {
        extra++;
    } while (fgetc((x == EOF) ? b : a) != EOF);
    printf("%s is longer by %ld\n", (x == EOF) ? "second" : "first", extra);
}

int main(int argc, char *argv[])
{
    FILE *f[2] = { NULL, NULL };
    int result = 1;

    if (argc != 3) {
        return 1;
    }
    for (int i = 0; i < 2; i++) {
        f[i] = fopen(argv[i + 1], "rb");
        if (f[i] == NULL) {
            printf("cannot open %s\n", argv[i + 1]);
            goto cleanup;
        }
    }
    compare(f[0], f[1]);
    result = 0;

cleanup:
    for (int i = 0; i < 2; i++) {
        if (f[i] != NULL) {
            fclose(f[i]);
        }
    }
    return result;
}
---rules
require /\bfclose\s*\(/ Файлы закрываются.
---tests
args: a.txt a.txt
stdout:
same, 12 bytes
===
args: a.txt b.txt
stdout:
differ at byte 6: 77 57
===
args: a.txt c.txt
stdout:
first is longer by 6
===
args: empty.txt c.txt
stdout:
second is longer by 6
===
args: a.txt zzz.txt
stdout:
cannot open zzz.txt
---hint
Читайте по байту из обоих файлов, пока байты равны и это не `EOF`. Дальше возможны четыре случая.
````

````task
id: rle-files
title: Сжатие повторов
---
Программа `c вход выход` сжимает файл: каждая серия одинаковых байтов записывается парой «длина (1…255), байт». `d вход выход` распаковывает. На экран — `размер -> размер`. При распаковке файл с нечётным числом байтов или нулевой длиной — `bad file`. Если файл не открылся — `cannot open`.

В файлах для распаковки длины — коды печатных символов: `0-` означает 48 чёрточек.
---starter
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc != 4) {
        return 1;
    }

    return 0;
}
---file dashes.txt
------------------------------------------------
---file packed.txt
0-1=
---file even.txt
0-1
---solution
#include <stdio.h>

static long size_of(FILE *f)
{
    fseek(f, 0, SEEK_END);
    return ftell(f);
}

static void pack(FILE *in, FILE *out)
{
    int c = fgetc(in);

    while (c != EOF) {
        int n = 1, next;

        while ((next = fgetc(in)) == c && n < 255) {
            n++;
        }
        fputc(n, out);
        fputc(c, out);
        c = next;
    }
}

static int unpack(FILE *in, FILE *out)
{
    int n, c;

    while ((n = fgetc(in)) != EOF) {
        c = fgetc(in);
        if (c == EOF || n == 0) {
            return 0;
        }
        for (int i = 0; i < n; i++) {
            fputc(c, out);
        }
    }
    return 1;
}

int main(int argc, char *argv[])
{
    FILE *in, *out;
    int ok = 1;

    if (argc != 4) {
        return 1;
    }
    in = fopen(argv[2], "rb");
    if (in == NULL) {
        printf("cannot open\n");
        return 1;
    }
    out = fopen(argv[3], "wb");
    if (out == NULL) {
        printf("cannot open\n");
        fclose(in);
        return 1;
    }
    if (argv[1][0] == 'c') {
        pack(in, out);
    } else {
        ok = unpack(in, out);
    }
    if (ok) {
        printf("%ld -> %ld\n", size_of(in), size_of(out));
    } else {
        printf("bad file\n");
    }
    fclose(in);
    fclose(out);
    return ok ? 0 : 1;
}
---rules
require /\bfclose\s*\([\s\S]*\bfclose\s*\(/ Оба файла закрываются.
---tests
args: c dashes.txt out.bin
stdout:
49 -> 4
===
args: d packed.txt out.txt
stdout:
bad file
===
args: d even.txt out.txt
stdout:
4 -> 97
outfile: out.txt
------------------------------------------------
===
args: c none.txt out.txt
stdout:
cannot open
---hint
При упаковке запоминайте следующий символ, который прервал серию: с него начнётся новая. Серия не длиннее 255.
````

````task
id: phone-book-file
title: Телефонная книга
---
Напишите модуль `book` (`book.h`, `book.c`): записи «имя, телефон» в файле `book.txt`, по строке `имя телефон`. Функции:

- `int book_load(void)` — загрузить, вернуть число записей (0, если файла нет);
- `int book_set(const char *name, const char *phone)` — добавить или изменить; 0 — успех, -1 — нет места;
- `int book_remove(const char *name)` — удалить; 0 или -1;
- `const char *book_find(const char *name)` — телефон или `NULL`;
- `int book_save(void)` — сохранить по алфавиту; 0 или -1.

До 100 записей, имена и телефоны до 19 символов. Состояние скрыто. `main.c` не меняйте.
---starter
//// main.c
#include <stdio.h>
#include <string.h>
#include "book.h"

int main(void)
{
    char cmd[10], name[20], phone[20];

    printf("%d records\n", book_load());
    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "set") == 0 && scanf("%19s %19s", name, phone) == 2) {
            if (book_set(name, phone) != 0) {
                printf("full\n");
            }
        } else if (strcmp(cmd, "del") == 0 && scanf("%19s", name) == 1) {
            printf("%s\n", book_remove(name) == 0 ? "removed" : "not found");
        } else if (strcmp(cmd, "find") == 0 && scanf("%19s", name) == 1) {
            const char *p = book_find(name);

            printf("%s\n", (p != NULL) ? p : "not found");
        }
    }
    if (book_save() != 0) {
        printf("cannot save\n");
        return 1;
    }
    return 0;
}
//// book.h

//// book.c

---file book.txt
Clara 333-33
Anna 111-11
---solution
//// main.c
#include <stdio.h>
#include <string.h>
#include "book.h"

int main(void)
{
    char cmd[10], name[20], phone[20];

    printf("%d records\n", book_load());
    while (scanf("%9s", cmd) == 1) {
        if (strcmp(cmd, "set") == 0 && scanf("%19s %19s", name, phone) == 2) {
            if (book_set(name, phone) != 0) {
                printf("full\n");
            }
        } else if (strcmp(cmd, "del") == 0 && scanf("%19s", name) == 1) {
            printf("%s\n", book_remove(name) == 0 ? "removed" : "not found");
        } else if (strcmp(cmd, "find") == 0 && scanf("%19s", name) == 1) {
            const char *p = book_find(name);

            printf("%s\n", (p != NULL) ? p : "not found");
        }
    }
    if (book_save() != 0) {
        printf("cannot save\n");
        return 1;
    }
    return 0;
}
//// book.h
#ifndef BOOK_H
#define BOOK_H

int book_load(void);
int book_set(const char *name, const char *phone);
int book_remove(const char *name);
const char *book_find(const char *name);        /* NULL: no such name */
int book_save(void);

#endif
//// book.c
#include "book.h"
#include <stdio.h>
#include <string.h>

#define FILE_NAME "book.txt"
#define MAX_RECORDS 100

typedef struct {
    char name[20];
    char phone[20];
} record_t;

static record_t records[MAX_RECORDS];           /* sorted by name */
static int count = 0;

static void copy_text(char *to, const char *from, size_t size)
{
    to[0] = '\0';
    strncat(to, from, size - 1);
}

/* The index of the name or the place where it should be. */
static int find_place(const char *name)
{
    int i = 0;

    while (i < count && strcmp(records[i].name, name) < 0) {
        i++;
    }
    return i;
}

static int is_here(int i, const char *name)
{
    return i < count && strcmp(records[i].name, name) == 0;
}

int book_load(void)
{
    FILE *f = fopen(FILE_NAME, "r");
    char line[100], name[20], phone[20];

    count = 0;
    if (f == NULL) {
        return 0;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        if (sscanf(line, "%19s %19s", name, phone) == 2) {
            book_set(name, phone);
        }
    }
    fclose(f);
    return count;
}

int book_set(const char *name, const char *phone)
{
    int i = find_place(name);

    if (!is_here(i, name)) {
        if (count == MAX_RECORDS) {
            return -1;
        }
        memmove(&records[i + 1], &records[i], (size_t)(count - i) * sizeof records[0]);
        copy_text(records[i].name, name, sizeof records[i].name);
        count++;
    }
    copy_text(records[i].phone, phone, sizeof records[i].phone);
    return 0;
}

int book_remove(const char *name)
{
    int i = find_place(name);

    if (!is_here(i, name)) {
        return -1;
    }
    memmove(&records[i], &records[i + 1], (size_t)(count - i - 1) * sizeof records[0]);
    count--;
    return 0;
}

const char *book_find(const char *name)
{
    int i = find_place(name);

    return is_here(i, name) ? records[i].phone : NULL;
}

int book_save(void)
{
    FILE *f = fopen(FILE_NAME, "w");

    if (f == NULL) {
        return -1;
    }
    for (int i = 0; i < count; i++) {
        fprintf(f, "%s %s\n", records[i].name, records[i].phone);
    }
    return (fclose(f) == 0) ? 0 : -1;
}
---rules
require /#ifndef\s+\w+\s+#define\s+\w+|#pragma\s+once/ У заголовка есть защита.
require /\bstatic\b/ Состояние скрыто (`static`).
---tests
stdin: find Anna set Boris 222-22 set Anna 999-99 find Anna find Denis
stdout:
2 records
111-11
999-99
not found
outfile: book.txt
Anna 999-99
Boris 222-22
Clara 333-33
===
stdin: del Clara del Clara set Zed 0 set Abe 1
stdout:
2 records
removed
not found
outfile: book.txt
Abe 1
Anna 111-11
Zed 0
---hint
Держите массив упорядоченным: функция `find_place` находит место имени, вставка и удаление сдвигают хвост через `memmove`.
````
