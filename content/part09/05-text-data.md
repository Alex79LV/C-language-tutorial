---
id: text-data
title: Данные в текстовых файлах
summary: Форматы «запись в строке», CSV и «ключ = значение», разбор строки с номером для сообщений об ошибках, загрузка и сохранение массива структур, поле с пробелами, проверка после сохранения.
sources: Прата, гл. 13 и 14; King, гл. 22.3, 22.5; Кочан, гл. 16; Gookin «Tiny C Projects» (идея настроек в файле)
---

## Запись в строке

Самый удобный для человека формат: одна запись — одна строка, поля разделены. Такой файл можно открыть в редакторе, поправить и сравнить.

Схема чтения всегда одна: **`fgets` → разобрать строку → проверить → сохранить или сообщить об ошибке с номером строки**.

```file parts.txt
bolt 120 15
nut 300 8

washer many 2
screw 75 11
```

```c
#include <stdio.h>

typedef struct {
    char name[20];
    int count;
    int price;
} part_t;

/* 1 = a record, 0 = an empty line, -1 = a bad line */
static int parse_part(const char *line, part_t *p)
{
    char extra;
    int n = sscanf(line, "%19s %d %d %c", p->name, &p->count, &p->price, &extra);

    if (n == EOF) {
        return 0;
    }
    return (n == 3) ? 1 : -1;
}

int main(void)
{
    FILE *f = fopen("parts.txt", "r");
    char line[100];
    part_t p;
    int number = 0, total = 0;

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        int r = parse_part(line, &p);

        number++;
        if (r == 1) {
            total += p.count * p.price;
        } else if (r == -1) {
            printf("line %d: bad record\n", number);
        }
    }
    fclose(f);
    printf("total %d\n", total);
    return 0;
}
```

Последний `%c` ловит лишнее в конце строки: если он прочитан, результат равен 4, а не 3. Одна испорченная строка не мешает прочитать остальные.

## CSV

В CSV поля разделены запятыми, поэтому внутри поля можно писать пробелы:

```file books.csv
The C Programming Language,1988,272
C Primer Plus,2013,1080
Programming in C,2004,
```

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_FIELDS 4

/* Splits the line in place; empty fields are kept. */
static int split(char *line, char *fields[], int max)
{
    int n = 0;

    line[strcspn(line, "\n")] = '\0';
    while (n < max) {
        char *comma = strchr(line, ',');

        fields[n] = line;
        n++;
        if (comma == NULL) {
            break;
        }
        *comma = '\0';
        line = comma + 1;
    }
    return n;
}

int main(void)
{
    FILE *f = fopen("books.csv", "r");
    char line[200], *fields[MAX_FIELDS];

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        int n = split(line, fields, MAX_FIELDS);

        printf("%d fields: %-28s %d pages '%s'\n", n, fields[0], atoi(fields[2]), fields[2]);
    }
    fclose(f);
    return 0;
}
```

`strtok` здесь не годится: он считает две запятые подряд **одним** разделителем и теряет пустые поля.

Настоящий CSV сложнее: поле в кавычках может содержать запятые, кавычки и даже переводы строк. Если файл пришёл из другой программы, проверьте, как она его пишет.

## Ключ = значение

Так хранят настройки. Порядок строк любой, лишние ключи можно пропустить, а `#` начинает комментарий:

```file settings.ini
# display
width = 80
title = My program
color=green
```

```c
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static char *trim(char *s)
{
    size_t n;

    while (isspace((unsigned char)*s)) {
        s++;
    }
    n = strlen(s);
    while (n > 0 && isspace((unsigned char)s[n - 1])) {
        n--;
    }
    s[n] = '\0';
    return s;
}

int main(void)
{
    FILE *f = fopen("settings.ini", "r");
    char line[100];

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        char *key = trim(line), *eq = strchr(key, '=');

        if (*key == '\0' || *key == '#') {
            continue;
        }
        if (eq == NULL) {
            printf("bad line: %s\n", key);
            continue;
        }
        *eq = '\0';
        printf("[%s] -> [%s]\n", trim(key), trim(eq + 1));
    }
    fclose(f);
    return 0;
}
```

## Загрузить и сохранить

Функция сохранения — зеркало функции загрузки: что одна пишет, другая должна прочитать. Проверка простая: сохранить, загрузить и сравнить.

```c
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[20];
    int year;
} person_t;

static int save(const char *file, const person_t *p, int n)
{
    FILE *f = fopen(file, "w");

    if (f == NULL) {
        return -1;
    }
    for (int i = 0; i < n; i++) {
        fprintf(f, "%d,%s\n", p[i].year, p[i].name);    /* the name goes last */
    }
    return fclose(f);
}

static int load(const char *file, person_t *p, int max)
{
    FILE *f = fopen(file, "r");
    char line[100];
    int n = 0;

    if (f == NULL) {
        return -1;
    }
    while (n < max && fgets(line, sizeof line, f) != NULL) {
        if (sscanf(line, "%d,%19[^\n]", &p[n].year, p[n].name) == 2) {
            n++;
        }
    }
    fclose(f);
    return n;
}

int main(void)
{
    person_t a[2] = { { "Ada Lovelace", 1815 }, { "Alan Turing", 1912 } };
    person_t b[2];
    int n;

    if (save("people.txt", a, 2) != 0) {
        return 1;
    }
    n = load("people.txt", b, 2);
    printf("%d records\n", n);
    for (int i = 0; i < n; i++) {
        printf("%s %s\n", b[i].name, strcmp(a[i].name, b[i].name) == 0 ? "same" : "different");
    }
    return 0;
}
```

Имя с пробелом стоит **последним**, и `%19[^\n]` читает всё до конца строки.

> [!WARNING]
> Вещественное число, записанное через `%f`, теряет знаки: `%f` печатает только шесть. Чтобы `double` прочитался точно таким же, пишите его через `%.17g`.

> [!TIP]
> В первой строке файла полезно записать версию формата: `parts 1`. Когда поля изменятся, новая программа отличит старый файл от нового.

```quiz
? Почему строку сначала читают `fgets`, а не сразу `fscanf`?
+ ошибка в одной строке не мешает читать следующие
- `fscanf` не умеет читать из файла
- `fgets` умеет пропускать комментарии

? Что вернёт `sscanf("bolt 5", "%19s %d %d", …)`?
= 2

? Чем плох `strtok` для CSV?
+ он пропускает пустые поля
- он не работает с запятыми
- он медленный

? Какой формат сохранит `double` без потерь?
+ `%.17g`
- `%f`
- `%.2f`

? Где удобнее разместить поле, в котором бывают пробелы?
+ последним в строке
- первым
- всё равно
```

## Практика

````task
id: read-settings
title: Настройки
---
Прочитайте из файла (имя — аргумент) настройки: `width` (целое от 20 до 200, по умолчанию 80), `tabs` (`on`/`off`, по умолчанию `off`), `name` (строка до 30 символов, по умолчанию `noname`). Строки вида `ключ = значение`, пробелы вокруг не важны, пустые строки и строки с `#` пропускаются.

Об ошибках печатайте `line N: …`: `no '='`, `unknown key`, `bad value` — и продолжайте. В конце напечатайте `width=80 tabs=off name=noname`. Если файл не открылся, печатаются значения по умолчанию.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

typedef struct {
    int width;
    int tabs;
    char name[31];
} settings_t;

int main(int argc, char *argv[])
{
    settings_t s = { 80, 0, "noname" };

    if (argc != 2) {
        return 1;
    }

    printf("width=%d tabs=%s name=%s\n", s.width, s.tabs ? "on" : "off", s.name);
    return 0;
}
---file good.ini
# editor
width = 120

  tabs=on
name =  My file
---file bad.ini
width = 500
height = 10
tabs = maybe
just text
width = 40x
name = last
width=20
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

typedef struct {
    int width;
    int tabs;
    char name[31];
} settings_t;

static char *trim(char *s)
{
    size_t n;

    while (isspace((unsigned char)*s)) {
        s++;
    }
    n = strlen(s);
    while (n > 0 && isspace((unsigned char)s[n - 1])) {
        n--;
    }
    s[n] = '\0';
    return s;
}

/* Returns NULL or the text of the error. */
static const char *apply(settings_t *s, const char *key, const char *value)
{
    if (strcmp(key, "width") == 0) {
        char *end;
        long w = strtol(value, &end, 10);

        if (end == value || *end != '\0' || w < 20 || w > 200) {
            return "bad value";
        }
        s->width = (int)w;
    } else if (strcmp(key, "tabs") == 0) {
        if (strcmp(value, "on") != 0 && strcmp(value, "off") != 0) {
            return "bad value";
        }
        s->tabs = (strcmp(value, "on") == 0);
    } else if (strcmp(key, "name") == 0) {
        s->name[0] = '\0';
        strncat(s->name, value, sizeof s->name - 1);
    } else {
        return "unknown key";
    }
    return NULL;
}

static void load(FILE *f, settings_t *s)
{
    char line[200];
    int number = 0;

    while (fgets(line, sizeof line, f) != NULL) {
        char *key = trim(line), *eq = strchr(key, '=');
        const char *error;

        number++;
        if (*key == '\0' || *key == '#') {
            continue;
        }
        if (eq == NULL) {
            error = "no '='";
        } else {
            *eq = '\0';
            error = apply(s, trim(key), trim(eq + 1));
        }
        if (error != NULL) {
            printf("line %d: %s\n", number, error);
        }
    }
}

int main(int argc, char *argv[])
{
    settings_t s = { 80, 0, "noname" };
    FILE *f;

    if (argc != 2) {
        return 1;
    }
    f = fopen(argv[1], "r");
    if (f != NULL) {
        load(f, &s);
        fclose(f);
    }
    printf("width=%d tabs=%s name=%s\n", s.width, s.tabs ? "on" : "off", s.name);
    return 0;
}
---tests
args: good.ini
stdout:
width=120 tabs=on name=My file
===
args: bad.ini
stdout:
line 1: bad value
line 2: unknown key
line 3: bad value
line 4: no '='
line 5: bad value
width=20 tabs=off name=last
===
args: none.ini
stdout:
width=80 tabs=off name=noname
---hint
Функция `apply` получает ключ и значение и возвращает `NULL` или текст ошибки; номер строки знает цикл чтения.
````

````task
id: csv-report
title: Отчёт по CSV
---
В файле `sales.csv` строки `дата,товар,количество,цена`. Название товара может содержать пробелы. Посчитайте по каждому товару количество и сумму и запишите в `report.txt` в порядке первого появления: `товар: количество шт., сумма` в виде `apple pie: 3 pcs, 450`. На экран — `N goods, total S, M bad lines`. Плохая строка: не 4 поля, или количество либо цена — не целое неотрицательное число. Товаров не больше 20, названия до 29 символов, строка короче 100.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_GOODS 20

typedef struct {
    char name[30];
    long count;
    long sum;
} good_t;

int main(void)
{

    return 0;
}
---file sales.csv
2024-01-05,apple pie,2,150
2024-01-05,tea,3,40
2024-01-06,apple pie,1,150
bad line
2024-01-06,tea,,40
2024-01-07,hot dog,4,-1
2024-01-07,hot dog,1,99
2024-01-08,tea,2,45,extra
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_GOODS 20
#define FIELDS 4

typedef struct {
    char name[30];
    long count;
    long sum;
} good_t;

/* Returns the number of fields; more than max means "too many". */
static int split(char *line, char *fields[], int max)
{
    int n = 0;

    line[strcspn(line, "\n")] = '\0';
    for (;;) {
        char *comma = strchr(line, ',');

        if (n < max) {
            fields[n] = line;
        }
        n++;
        if (comma == NULL) {
            return n;
        }
        *comma = '\0';
        line = comma + 1;
    }
}

static int parse_number(const char *s, long *x)
{
    char *end;

    *x = strtol(s, &end, 10);
    return end != s && *end == '\0' && *x >= 0;
}

static good_t *find_good(good_t *goods, int *n, const char *name)
{
    for (int i = 0; i < *n; i++) {
        if (strcmp(goods[i].name, name) == 0) {
            return &goods[i];
        }
    }
    if (*n == MAX_GOODS) {
        return NULL;
    }
    goods[*n].name[0] = '\0';
    strncat(goods[*n].name, name, sizeof goods[0].name - 1);
    goods[*n].count = 0;
    goods[*n].sum = 0;
    (*n)++;
    return &goods[*n - 1];
}

int main(void)
{
    good_t goods[MAX_GOODS];
    int n = 0, bad = 0;
    long total = 0;
    char line[100], *fields[FIELDS];
    FILE *f = fopen("sales.csv", "r"), *out;

    if (f == NULL) {
        return 1;
    }
    while (fgets(line, sizeof line, f) != NULL) {
        long count, price;
        good_t *g = NULL;

        if (split(line, fields, FIELDS) == FIELDS && parse_number(fields[2], &count) && parse_number(fields[3], &price)) {
            g = find_good(goods, &n, fields[1]);
        }
        if (g == NULL) {
            bad++;
            continue;
        }
        g->count += count;
        g->sum += count * price;
        total += count * price;
    }
    fclose(f);
    out = fopen("report.txt", "w");
    if (out == NULL) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        fprintf(out, "%s: %ld pcs, %ld\n", goods[i].name, goods[i].count, goods[i].sum);
    }
    fclose(out);
    printf("%d goods, total %ld, %d bad lines\n", n, total, bad);
    return 0;
}
---rules
require /\bfclose\s*\([\s\S]*\bfclose\s*\(/ Оба файла закрываются.
---tests
stdout:
3 goods, total 669, 4 bad lines
outfile: report.txt
apple pie: 3 pcs, 450
tea: 3 pcs, 120
hot dog: 1 pcs, 99
---hint
Разделите строку сами через `strchr`: нужно знать точное число полей, в том числе пустых. Искать товар удобно отдельной функцией, которая при необходимости его добавляет.
````
