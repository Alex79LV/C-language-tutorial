---
id: random-access
title: Произвольный доступ
summary: Позиция в файле, fseek и ftell, размер файла, записи постоянной длины, изменение записи на месте (r+b), правило переключения между чтением и записью, fgetpos, что дальше конца файла.
sources: Прата, гл. 13 («Adventures in Random Access: fseek() and ftell()», «Random Access with Binary I/O»); King, гл. 22.7 («File Positioning»); Шилдт, гл. 9; K&R, разд. 8.4
---

## Позиция

У каждого потока есть позиция — номер байта, с которого начнётся следующее чтение или запись. Её можно узнать и изменить:

| Функция | Действие |
|---|---|
| `ftell(f)` | текущая позиция (`long`), -1 при ошибке |
| `fseek(f, n, SEEK_SET)` | на байт `n` от начала |
| `fseek(f, n, SEEK_CUR)` | на `n` байтов вперёд (или назад, если `n` < 0) |
| `fseek(f, n, SEEK_END)` | от конца: `fseek(f, -1, SEEK_END)` — последний байт |
| `rewind(f)` | в начало и снять признаки ошибки |

`fseek` возвращает 0 при успехе. Он же снимает признак конца файла.

```file letters.txt
ABCDEFGHIJ
```

```c debug
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("letters.txt", "rb");

    if (f == NULL) {
        return 1;
    }
    fseek(f, 3, SEEK_SET);
    printf("%c ", fgetc(f));            /* position 3 */
    fseek(f, 2, SEEK_CUR);              /* from 4 to 6 */
    printf("%c ", fgetc(f));
    fseek(f, -2, SEEK_END);             /* the last byte is the newline */
    printf("%c ", fgetc(f));
    printf("%ld\n", ftell(f));
    fclose(f);
    return 0;
}
```

Файлы для `fseek` открывайте **двоичными**. В текстовом потоке Windows позиции не совпадают с числом прочитанных символов, и стандарт разрешает только переход в начало, в конец и туда, где побывал `ftell`.

## Размер файла

```c
#include <stdio.h>

static long file_size(FILE *f)
{
    long old = ftell(f), size;

    if (old < 0 || fseek(f, 0, SEEK_END) != 0) {
        return -1;
    }
    size = ftell(f);
    fseek(f, old, SEEK_SET);            /* put everything back */
    return size;
}

int main(void)
{
    FILE *f = fopen("letters.txt", "rb");

    if (f == NULL) {
        return 1;
    }
    printf("%ld bytes\n", file_size(f));
    printf("%c\n", fgetc(f));
    fclose(f);
    return 0;
}
```

Зная размер, файл можно прочитать целиком: `malloc(size + 1)`, `fread`, нулевой символ в конце.

## Записи постоянной длины

Если все записи одного размера, запись номер `i` начинается с байта `i * размер`. Это массив, который живёт на диске:

```c
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[12];
    int score;
} record_t;

static int read_record(FILE *f, long i, record_t *r)
{
    return fseek(f, i * (long)sizeof *r, SEEK_SET) == 0 && fread(r, sizeof *r, 1, f) == 1;
}

int main(void)
{
    static const record_t all[] = { { "Anna", 10 }, { "Boris", 20 }, { "Clara", 30 } };
    record_t r;
    FILE *f = fopen("game.bin", "w+b");

    if (f == NULL) {
        return 1;
    }
    fwrite(all, sizeof all[0], 3, f);
    if (read_record(f, 2, &r)) {
        printf("%s %d\n", r.name, r.score);
    }
    if (read_record(f, 0, &r)) {
        printf("%s %d\n", r.name, r.score);
    }
    printf("%d\n", read_record(f, 7, &r));      /* no such record */
    fclose(f);
    return 0;
}
```

## Изменить на месте

Режим `"r+b"` разрешает и читать, и писать, не стирая файл. Чтобы изменить запись: прочитать её, **вернуться** на её начало и записать поверх.

```c
#include <stdio.h>

typedef struct {
    char name[12];
    int score;
} record_t;

static int add_score(const char *file, long i, int points)
{
    FILE *f = fopen(file, "r+b");
    long pos = i * (long)sizeof(record_t);
    record_t r;
    int ok = 0;

    if (f == NULL) {
        return 0;
    }
    if (fseek(f, pos, SEEK_SET) == 0 && fread(&r, sizeof r, 1, f) == 1) {
        r.score += points;
        ok = fseek(f, pos, SEEK_SET) == 0           /* back to the start of the record */
             && fwrite(&r, sizeof r, 1, f) == 1;
    }
    if (fclose(f) != 0) {
        ok = 0;
    }
    return ok;
}

int main(void)
{
    static const record_t all[] = { { "Anna", 10 }, { "Boris", 20 } };
    record_t r;
    FILE *f = fopen("game.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    fwrite(all, sizeof all[0], 2, f);
    fclose(f);

    printf("%d\n", add_score("game.bin", 1, 5));
    printf("%d\n", add_score("game.bin", 9, 5));

    f = fopen("game.bin", "rb");
    if (f == NULL) {
        return 1;
    }
    while (fread(&r, sizeof r, 1, f) == 1) {
        printf("%s %d\n", r.name, r.score);
    }
    fclose(f);
    return 0;
}
```

> [!WARNING]
> Между чтением и записью одного потока **обязателен** `fseek`, `rewind` или (после записи) `fflush`. Без этого поведение не определено. Второй `fseek` в примере нужен по двум причинам сразу: вернуть позицию и переключить направление. Учебная машина предупреждает, если его забыть.

Изменить на месте можно только то, что занимает **столько же** байтов. Удалить запись из середины нельзя: обычно её помечают как удалённую, а потом переписывают файл без таких записей.

## За концом файла

Перейти дальше конца разрешено. Если там писать, промежуток заполнится нулями:

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("hole.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    fputc('A', f);
    fseek(f, 6, SEEK_SET);
    fputc('B', f);
    fclose(f);
    return 0;
}
```

А перейти **перед** началом нельзя: `fseek` вернёт ненулевое значение.

## fgetpos и fsetpos

`ftell` возвращает `long`, и файл больше 2 ГБ в него может не поместиться. Пара `fgetpos(f, &pos)` и `fsetpos(f, &pos)` хранит позицию в типе `fpos_t`. С ним нельзя считать — только запомнить место и вернуться.

> [!EMBEDDED]
> Память EEPROM и флеш устроена похоже на такой файл: записи постоянной длины по адресу `i * размер`. Отличие у флеша: перед записью нужно стереть целую страницу, поэтому «изменить на месте» превращается в «прочитать страницу, изменить, стереть, записать».

```quiz
? Что делает `fseek(f, -1, SEEK_END)`?
+ переходит на последний байт
- удаляет последний байт
- переходит в начало

? С какого байта начинается запись номер 5 (счёт с нуля) при размере записи 16?
= 80

? Какой режим позволяет изменить запись в существующем двоичном файле?
+ `"r+b"`
- `"w+b"`
- `"ab"`
> `"w+b"` сотрёт содержимое, `"ab"` пишет только в конец.

? Что нужно сделать между чтением и записью одного потока?
+ вызвать `fseek` или `rewind`
- ничего
- вызвать `feof`

? Что окажется в промежутке, если перейти за конец и записать байт?
+ нули
- мусор из памяти
- пробелы
```

## Практика

````task
id: tail-file
title: Последние строки
---
Программа `имя n` печатает последние `n` строк файла. Найдите начало нужной строки, двигаясь **от конца** файла назад через `fseek`, а не читая файл целиком. Если строк меньше — печатается весь файл. Последняя строка заканчивается символом `\n`. Если файл не открылся — `cannot open`.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[])
{
    if (argc != 3) {
        return 1;
    }

    return 0;
}
---file log.txt
one
two
three

five
---file single.txt
only line
---file empty.txt
---solution
#include <stdio.h>
#include <stdlib.h>

/* The position where the last n lines begin. */
static long find_tail(FILE *f, long n)
{
    long pos;

    fseek(f, 0, SEEK_END);
    pos = ftell(f);
    if (n <= 0) {
        return pos;
    }
    while (pos > 0) {
        fseek(f, pos - 1, SEEK_SET);
        if (fgetc(f) == '\n') {
            if (n == 0) {
                break;
            }
            n--;
        }
        pos--;
    }
    return pos;
}

int main(int argc, char *argv[])
{
    FILE *f;
    int c;

    if (argc != 3) {
        return 1;
    }
    f = fopen(argv[1], "rb");
    if (f == NULL) {
        printf("cannot open\n");
        return 1;
    }
    fseek(f, find_tail(f, strtol(argv[2], NULL, 10)), SEEK_SET);
    while ((c = fgetc(f)) != EOF) {
        putchar(c);
    }
    fclose(f);
    return 0;
}
---rules
require /\bSEEK_END\b/ Поиск начинается с конца файла.
---tests
args: log.txt 1
stdout:
five
===
args: log.txt 4
stdout:
two
three

five
===
args: log.txt 100
stdout:
one
two
three

five
===
args: single.txt 1
stdout:
only line
===
args: empty.txt 5
stdout:

===
args: none.txt 5
stdout:
cannot open
---hint
Идите назад по одному байту и считайте `\n`. Первый встреченный `\n` завершает последнюю строку, поэтому начало `n` последних строк — сразу после `\n` номер `n + 1` от конца.
````

````task
id: record-store
title: Хранилище записей
---
Файл `store.bin` состоит из записей по 16 байтов: имя (12 байтов, дополнено нулями) и количество (4 байта). Программа читает команды:

- `add имя n` — добавить запись в конец;
- `set i n` — изменить количество в записи `i` (с нуля), или `no record`;
- `get i` — напечатать `имя количество`, или `no record`;
- `size` — число записей (по размеру файла).

Файл создаётся заново при запуске (`"w+b"`) и остаётся открытым. Записи в памяти не хранятся. Имя до 11 символов.
---starter
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[12];
    int count;
} record_t;

int main(void)
{
    FILE *f = fopen("store.bin", "w+b");
    char cmd[10];

    if (f == NULL) {
        return 1;
    }
    while (scanf("%9s", cmd) == 1) {

    }
    fclose(f);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[12];
    int count;
} record_t;

static long count_records(FILE *f)
{
    fseek(f, 0, SEEK_END);
    return ftell(f) / (long)sizeof(record_t);
}

static int read_record(FILE *f, long i, record_t *r)
{
    return i >= 0 && fseek(f, i * (long)sizeof *r, SEEK_SET) == 0 && fread(r, sizeof *r, 1, f) == 1;
}

static int write_record(FILE *f, long i, const record_t *r)
{
    return fseek(f, i * (long)sizeof *r, SEEK_SET) == 0 && fwrite(r, sizeof *r, 1, f) == 1;
}

int main(void)
{
    FILE *f = fopen("store.bin", "w+b");
    char cmd[10];

    if (f == NULL) {
        return 1;
    }
    while (scanf("%9s", cmd) == 1) {
        record_t r;
        long i;
        int n;

        memset(&r, 0, sizeof r);
        if (strcmp(cmd, "add") == 0 && scanf("%11s %d", r.name, &r.count) == 2) {
            write_record(f, count_records(f), &r);
        } else if (strcmp(cmd, "set") == 0 && scanf("%ld %d", &i, &n) == 2) {
            if (read_record(f, i, &r)) {
                r.count = n;
                write_record(f, i, &r);
            } else {
                printf("no record\n");
            }
        } else if (strcmp(cmd, "get") == 0 && scanf("%ld", &i) == 1) {
            if (read_record(f, i, &r)) {
                printf("%s %d\n", r.name, r.count);
            } else {
                printf("no record\n");
            }
        } else if (strcmp(cmd, "size") == 0) {
            printf("%ld\n", count_records(f));
        }
    }
    fclose(f);
    return 0;
}
---rules
require /\bfseek\s*\(/ Записи находятся через `fseek`.
forbid /\brecord_t\s+\w+\s*\[/ Массива записей в памяти нет.
---tests
stdin: size add bolt 10 add nut 20 add screw 30 size get 1 set 1 25 get 1 get 0 get 2
stdout:
0
3
nut 20
nut 25
bolt 10
screw 30
===
stdin: get 0 add a 1 get 1 set 5 5 get -1 set 0 7 add b 2 get 0 get 1 size
stdout:
no record
no record
no record
no record
a 7
b 2
2
---hint
Сделайте `read_record` и `write_record` с `fseek` внутри: тогда правило «между чтением и записью — `fseek`» выполнится само.
````
