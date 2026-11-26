---
id: file-reading
title: Чтение текстового файла
summary: Три способа чтения — по символам (fgetc), по строкам (fgets), по значениям (fscanf), конец файла и EOF, почему feof в условии цикла — ошибка, rewind, чтение чисел до конца файла.
sources: Прата, гл. 13 («The getc() and putc() Functions», «End-of-File», «The fgets() and fputs() Functions»); Кочан, гл. 16 («The getc and putc Functions», «The fgets and fputs Functions»); King, гл. 22.4–22.5; K&R, разд. 7.5–7.7
---

```file poem.txt
A grey cat waits by the door,
a mouse looks out of the wall.

The cat counts one, two, four,
and the mouse is not there at all.
```

## По символам

`fgetc(f)` (или `getc(f)`) возвращает код символа или `EOF`, если файл кончился:

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("poem.txt", "r");
    int c, chars = 0, lines = 0;

    if (f == NULL) {
        return 1;
    }
    while ((c = fgetc(f)) != EOF) {
        chars++;
        if (c == '\n') {
            lines++;
        }
    }
    fclose(f);
    printf("%d characters, %d lines\n", chars, lines);
    return 0;
}
```

Переменная `c` — **`int`**, а не `char`. Символ имеет код от 0 до 255, а `EOF` равен -1 и среди символов не встречается. В `char` символ с кодом 255 совпал бы с `EOF`, и чтение оборвалось бы раньше времени.

## По строкам

`fgets(line, sizeof line, f)` читает строку вместе с `\n`. В конце файла возвращает `NULL`:

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    FILE *f = fopen("poem.txt", "r");
    char line[100];
    int n = 0;

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        line[strcspn(line, "\n")] = '\0';       /* drop the newline */
        n++;
        if (strstr(line, "mouse") != NULL) {
            printf("%d: %s\n", n, line);
        }
    }
    fclose(f);
    return 0;
}
```

Если строка длиннее массива, `fgets` вернёт её **часть** без `\n`, а следующий вызов — продолжение. Узнать об этом можно, проверив, есть ли в строке `\n`.

Строки — основной способ: даже в испорченном файле программа не собьётся и продолжит со следующей строки.

## По значениям

`fscanf(f, …)` работает как `scanf`. Удобно, когда файл точно правильный:

```file data.txt
10 20 30
40 x 50
```

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("data.txt", "r");
    int x, r;

    if (f == NULL) {
        return 1;
    }
    while ((r = fscanf(f, "%d", &x)) == 1) {
        printf("%d ", x);
    }
    printf("\n%s\n", (r == EOF) ? "end of file" : "not a number");
    fclose(f);
    return 0;
}
```

`fscanf` возвращает число прочитанных значений, `EOF` — если файл кончился, 0 — если в файле оказалось не число. Условие `!= EOF` вместо `== 1` привело бы на символе `x` к **бесконечному циклу**: он так и останется непрочитанным.

## feof в условии цикла

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("data.txt", "r");
    char line[20] = "";
    int n = 0;

    if (f == NULL) {
        return 1;
    }
    while (!feof(f)) {                      /* wrong */
        fgets(line, sizeof line, f);
        n++;
        printf("%d: %s", n, line);
    }
    fclose(f);
    return 0;
}
```

Последняя строка напечатана **дважды**. `feof` не предсказывает будущее: он сообщает, что предыдущее чтение **уже упёрлось** в конец файла. После чтения последней строки он ещё ложен.

Правило: в условии цикла — **результат самого чтения**. `feof` нужен после цикла, чтобы отличить конец файла от ошибки:

```c norun
while (fgets(line, sizeof line, f) != NULL) {
    /* ... */
}
if (ferror(f)) {
    fprintf(stderr, "read error\n");
}
```

## Прочитать ещё раз

`rewind(f)` возвращает позицию в начало файла и снимает признак конца:

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("poem.txt", "r");
    char line[100];
    int n = 0, longest = 0;

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        n++;
    }
    rewind(f);
    for (int i = 0; i < n && fgets(line, sizeof line, f) != NULL; i++) {
        int len = 0;

        while (line[len] != '\0' && line[len] != '\n') {
            len++;
        }
        if (len > longest) {
            longest = len;
        }
    }
    fclose(f);
    printf("%d lines, the longest has %d characters\n", n, longest);
    return 0;
}
```

> [!TIP]
> Не знаете, сколько в файле строк? Не считайте заранее — используйте растущий массив из части 7. Файл может измениться между двумя проходами, а поток `stdin` второй раз прочитать нельзя.

```quiz
? Какого типа должна быть переменная для результата `fgetc`?
= int

? Что вернёт `fgets` в конце файла?
+ `NULL`
- `EOF`
- пустую строку
- 0 символов

? Когда `feof(f)` становится истинным?
+ после неудачной попытки прочитать за концом
- сразу после чтения последнего символа
- при открытии пустого файла

? Что вернёт `fscanf(f, "%d", &x)`, если в файле буква?
= 0

? Чем опасно условие `while (fscanf(f, "%d", &x) != EOF)`?
+ на не-числе цикл станет бесконечным
- последнее число потеряется
- ничем
```

## Практика

````task
id: wc-file
title: Счётчик строк, слов и символов
---
Напишите программу: для каждого файла из аргументов напечатать число строк, слов и символов и имя файла (`%d %d %d %s`). Если файл не открылся — `ИМЯ: cannot open`, работа продолжается. Если файлов больше одного, в конце — строка с суммами и словом `total`.

Строки считаются по символам `\n`, слова разделены пробельными символами.
---starter
#include <stdio.h>
#include <ctype.h>

int main(int argc, char *argv[])
{

    return 0;
}
---file a.txt
one two three
four
---file b.txt
   spaces   around

the end
---file empty.txt
---solution
#include <stdio.h>
#include <ctype.h>

typedef struct {
    int lines;
    int words;
    int chars;
} counts_t;

static counts_t count(FILE *f)
{
    counts_t n = { 0, 0, 0 };
    int c, inside = 0;

    while ((c = fgetc(f)) != EOF) {
        n.chars++;
        if (c == '\n') {
            n.lines++;
        }
        if (isspace(c)) {
            inside = 0;
        } else if (!inside) {
            inside = 1;
            n.words++;
        }
    }
    return n;
}

int main(int argc, char *argv[])
{
    counts_t total = { 0, 0, 0 };

    for (int i = 1; i < argc; i++) {
        FILE *f = fopen(argv[i], "r");
        counts_t n;

        if (f == NULL) {
            printf("%s: cannot open\n", argv[i]);
            continue;
        }
        n = count(f);
        fclose(f);
        printf("%d %d %d %s\n", n.lines, n.words, n.chars, argv[i]);
        total.lines += n.lines;
        total.words += n.words;
        total.chars += n.chars;
    }
    if (argc > 2) {
        printf("%d %d %d total\n", total.lines, total.words, total.chars);
    }
    return 0;
}
---tests
args: a.txt
stdout:
2 4 19 a.txt
===
args: a.txt b.txt empty.txt
stdout:
2 4 19 a.txt
3 4 28 b.txt
0 0 0 empty.txt
5 8 47 total
===
args: none.txt a.txt
stdout:
none.txt: cannot open
2 4 19 a.txt
2 4 19 total
---hint
Функция `count(FILE *f)` считает один файл и возвращает структуру, `main` складывает.
````

````task
id: sum-columns
title: Суммы по строкам
---
В каждой строке файла (имя — в аргументе) — целые числа через пробел, сколько угодно, строка короче 200 символов. Для каждой строки напечатайте её номер и сумму: `1: 60`. Если в строке есть не-число, напечатайте `2: error` и переходите к следующей. Пустая строка — сумма 0.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[])
{
    if (argc != 2) {
        return 1;
    }

    return 0;
}
---file numbers.txt
10 20 30
5 x 7

-4 -6   1000
12abc
---file one.txt
42
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

/* Returns 1 and stores the sum, or returns 0 if the line is not valid. */
static int sum_line(const char *s, long *sum)
{
    *sum = 0;
    for (;;) {
        char *end;
        long x;

        while (isspace((unsigned char)*s)) {
            s++;
        }
        if (*s == '\0') {
            return 1;
        }
        x = strtol(s, &end, 10);
        if (end == s || (*end != '\0' && !isspace((unsigned char)*end))) {
            return 0;
        }
        *sum += x;
        s = end;
    }
}

int main(int argc, char *argv[])
{
    char line[200];
    int n = 0;
    FILE *f;

    if (argc != 2) {
        return 1;
    }
    f = fopen(argv[1], "r");
    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        long sum;

        n++;
        if (sum_line(line, &sum)) {
            printf("%d: %ld\n", n, sum);
        } else {
            printf("%d: error\n", n);
        }
    }
    fclose(f);
    return 0;
}
---rules
forbid /\bfeof\s*\(/ Цикл не использует `feof`.
---tests
args: numbers.txt
stdout:
1: 60
2: error
3: 0
4: 990
5: error
===
args: one.txt
stdout:
1: 42
---hint
Строку читает `fgets`, числа в ней — `strtol` с `end`: после числа должен стоять пробельный символ или конец строки.
````
