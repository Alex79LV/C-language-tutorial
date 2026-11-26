---
id: file-writing
title: Запись текстового файла
summary: fputc, fputs и fprintf, дозапись в журнал, буфер и fflush, зачем нужен fclose, копирование файла, обработка файла через временный, remove и rename.
sources: Прата, гл. 13 («The fprintf() and fscanf() Functions», «The fclose() Function», «The int fflush() Function»); Кочан, гл. 16 («The fclose Function», «Renaming and Removing Files»); King, гл. 22.2, 22.4–22.5; Reek «Pointers on C», гл. 15
---

## Чем писать

| Функция | Пишет | Добавляет `\n` |
|---|---|---|
| `fputc(c, f)` | один символ | нет |
| `fputs(s, f)` | строку | **нет** (в отличие от `puts`) |
| `fprintf(f, …)` | по формату | нет |

## Копирование

Самая короткая полезная программа с двумя файлами:

```file note.txt
Buy milk.
Call Anna.
```

```c
#include <stdio.h>

int main(void)
{
    FILE *in = fopen("note.txt", "r");
    FILE *out;
    int c, n = 0;

    if (in == NULL) {
        return 1;
    }
    out = fopen("copy.txt", "w");
    if (out == NULL) {
        fclose(in);                     /* do not forget the first one */
        return 1;
    }
    while ((c = fgetc(in)) != EOF) {
        fputc(c, out);
        n++;
    }
    fclose(in);
    fclose(out);
    printf("%d bytes copied\n", n);
    return 0;
}
```

Второй `fopen` — только после успеха первого. Иначе программа с ошибкой в имени исходного файла создала бы пустую копию или стёрла бы старую.

## Дозапись

Режим `"a"` всегда пишет в конец. Так ведут журналы:

```file app.log
08:00 started
```

```c
#include <stdio.h>

static int log_line(const char *text)
{
    FILE *f = fopen("app.log", "a");

    if (f == NULL) {
        return -1;
    }
    fprintf(f, "%s\n", text);
    return fclose(f);
}

int main(void)
{
    log_line("08:05 low battery");
    log_line("08:07 stopped");
    return 0;
}
```

Файл открывается и закрывается на каждой записи. Это медленнее, зато после сбоя в журнале останется всё, что успели записать.

## Буфер

Диск медленный, поэтому `fputc` не пишет туда сразу. Байты копятся в **буфере** в памяти и попадают в файл, когда:

- буфер заполнился;
- вызвана `fflush(f)` или `fclose(f)`;
- программа **нормально** завершилась.

```c debug
#include <stdio.h>

static long size_of(const char *name)
{
    FILE *f = fopen(name, "r");
    long n = 0;

    if (f == NULL) {
        return -1;
    }
    while (fgetc(f) != EOF) {
        n++;
    }
    fclose(f);
    return n;
}

int main(void)
{
    FILE *f = fopen("out.txt", "w");

    if (f == NULL) {
        return 1;
    }
    fputs("hello", f);
    printf("%ld\n", size_of("out.txt"));    /* still in the buffer */
    fflush(f);
    printf("%ld\n", size_of("out.txt"));
    fclose(f);
    return 0;
}
```

В отладчике в разделе **Open files** видно, сколько байтов ждёт в буфере. Учебная машина предупреждает, если файл открыт снова, а данные ещё не записаны.

Если программа аварийно завершится, содержимое буфера **пропадёт**:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("lost.txt", "w");
    int zero = 0;

    if (f == NULL) {
        return 1;
    }
    fputs("important data\n", f);
    printf("%d\n", 1 / zero);           /* crash: the buffer is lost */
    fclose(f);
    return 0;
}
```

Файл создан, но он пуст.

> [!WARNING]
> Забытый `fclose` — это не только потерянные данные. Число одновременно открытых файлов ограничено (`FOPEN_MAX`), а в Windows открытый файл нельзя удалить и переименовать.

## Изменить файл

Вставить строку в середину текстового файла нельзя: остальное не сдвинется. Делают так:

1. читают исходный файл и пишут изменённый текст во **временный**;
2. закрывают оба;
3. удаляют исходный (`remove`) и переименовывают временный (`rename`).

```file todo.txt
buy milk
call Anna
pay rent
```

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    FILE *in = fopen("todo.txt", "r");
    FILE *out;
    char line[100];

    if (in == NULL) {
        return 1;
    }
    out = fopen("todo.tmp", "w");
    if (out == NULL) {
        fclose(in);
        return 1;
    }
    while (fgets(line, sizeof line, in) != NULL) {
        if (strstr(line, "Anna") == NULL) {         /* keep the other lines */
            fputs(line, out);
        }
    }
    fclose(in);
    if (fclose(out) != 0) {                         /* could not write everything */
        remove("todo.tmp");
        return 1;
    }
    if (remove("todo.txt") != 0 || rename("todo.tmp", "todo.txt") != 0) {
        perror("todo.txt");
        return 1;
    }
    printf("updated\n");
    return 0;
}
```

Исходный файл цел, пока новый не записан полностью. `rename` в Windows не заменяет существующий файл, поэтому сначала `remove`.

> [!EMBEDDED]
> У флеш-памяти и SD-карт число записей ограничено, а питание может пропасть в любой момент. Поэтому настройки хранят в двух копиях с номером и контрольной суммой и пишут их по очереди: если одна запись оборвётся, останется другая.

```quiz
? Какая функция добавляет `\n` сама?
+ `puts`
- `fputs`
- `fprintf`
- `fputc`

? Где находятся данные сразу после `fputs(s, f)`?
+ чаще всего в буфере в памяти
- уже на диске
- в `stdout`

? Что записывает буфер в файл, не закрывая его?
+ `fflush`
- `rewind` перед открытием
- `feof`

? Куда пишет поток, открытый в режиме `"a"`?
+ всегда в конец файла
- в начало файла
- туда, где остановилось чтение

? Как удалить строку из середины текстового файла?
+ переписать остальные во временный файл и переименовать его
- `fseek` и `fputs("")`
- `remove` строки
```

## Практика

````task
id: number-lines
title: Пронумеровать строки
---
Программа с двумя аргументами копирует первый файл во второй и нумерует строки: `  1: текст` (номер шириной 3). Если первый файл не открылся, печатает `cannot open ИМЯ`, и второй файл **не создаётся**. В конце — число строк: `N lines`. Строки могут быть длиннее любого разумного массива: читайте по символам.
---starter
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc != 3) {
        return 1;
    }

    return 0;
}
---file song.txt
first line

the last line
---file short.txt
x
---solution
#include <stdio.h>

int main(int argc, char *argv[])
{
    FILE *in, *out;
    int c, n = 0, start = 1;

    if (argc != 3) {
        return 1;
    }
    in = fopen(argv[1], "r");
    if (in == NULL) {
        printf("cannot open %s\n", argv[1]);
        return 1;
    }
    out = fopen(argv[2], "w");
    if (out == NULL) {
        printf("cannot open %s\n", argv[2]);
        fclose(in);
        return 1;
    }
    while ((c = fgetc(in)) != EOF) {
        if (start) {
            n++;
            fprintf(out, "%3d: ", n);
        }
        fputc(c, out);
        start = (c == '\n');
    }
    fclose(in);
    fclose(out);
    printf("%d lines\n", n);
    return 0;
}
---rules
require /\bfclose\s*\([\s\S]*\bfclose\s*\(/ Закрываются оба файла.
---tests
args: song.txt out.txt
stdout:
3 lines
outfile: out.txt
  1: first line
  2: 
  3: the last line
===
args: short.txt s2.txt
stdout:
1 lines
outfile: s2.txt
  1: x
===
args: none.txt out.txt
stdout:
cannot open none.txt
---hint
Номер печатается перед первым символом строки: признак `start` устанавливается после `\n`.
````

````task
id: replace-in-file
title: Замена в файле
---
Программа заменяет в файле `text.txt` слово на другое: слова — аргументы. Слово — последовательность букв, замена только **целых** слов. Результат должен оказаться в том же файле `text.txt` (через временный `text.tmp`, который в конце не остаётся). На экран: `N replaced`. Слова не длиннее 30 букв.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(int argc, char *argv[])
{
    if (argc != 3) {
        return 1;
    }

    return 0;
}
---file text.txt
The cat sat on the catalog.
A cat, a black cat!
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAX_WORD 100

static void put_word(const char *word, const char *from, const char *to, FILE *out, int *count)
{
    if (strcmp(word, from) == 0) {
        fputs(to, out);
        (*count)++;
    } else {
        fputs(word, out);
    }
}

int main(int argc, char *argv[])
{
    FILE *in, *out;
    char word[MAX_WORD];
    int c, n = 0, count = 0;

    if (argc != 3) {
        return 1;
    }
    in = fopen("text.txt", "r");
    if (in == NULL) {
        return 1;
    }
    out = fopen("text.tmp", "w");
    if (out == NULL) {
        fclose(in);
        return 1;
    }
    do {
        c = fgetc(in);
        if (c != EOF && isalpha(c) && n < MAX_WORD - 1) {
            word[n] = (char)c;
            n++;
        } else {
            word[n] = '\0';
            put_word(word, argv[1], argv[2], out, &count);
            n = 0;
            if (c != EOF) {
                fputc(c, out);
            }
        }
    } while (c != EOF);
    fclose(in);
    if (fclose(out) != 0 || remove("text.txt") != 0 || rename("text.tmp", "text.txt") != 0) {
        perror("text.txt");
        return 1;
    }
    printf("%d replaced\n", count);
    return 0;
}
---rules
require /\brename\s*\(/ Временный файл переименовывается.
require /\bremove\s*\(/ Старый файл удаляется.
---tests
args: cat dog
stdout:
3 replaced
outfile: text.txt
The dog sat on the catalog.
A dog, a black dog!
===
args: The A
stdout:
1 replaced
outfile: text.txt
A cat sat on the catalog.
A cat, a black cat!
---hint
Собирайте буквы в массив; встретив не букву, сравните слово, запишите его или замену и затем сам символ.
````
