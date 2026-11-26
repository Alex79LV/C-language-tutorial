---
id: kr-8-3
title: Пример — содержимое каталогов
summary: Программа fsize: размеры файлов и обход каталогов. Структура stat, макросы S_ISDIR и S_ISREG, интерфейс opendir, readdir, closedir и то, как книга строит его поверх системных вызовов. Раздел 8.6, упражнение 8-5.
sources: K&R 2nd ed., гл. 8.6; Керниган, Ритчи (2001), гл. 8.6; Jones «Mastering System Programming with C» (2024), гл. о файловых системах; Vostokov «Memory Thinking for C & C++ Linux Diagnostics»
---

## 8.6. Пример — просмотр каталогов

Иногда нужна информация **о** файле, а не его содержимое. Так работает команда `ls`: она печатает имена файлов каталога, а по желанию — размеры, права, даты. Книга пишет похожую программу `fsize`. Это вариант `ls`, который печатает размер каждого файла из аргументов, а если аргумент — каталог, обходит и его.

В UNIX **каталог** — это файл, содержащий список имён файлов и номеров их **индексных узлов** (*inode*). Сведения о файле — размер, права, время изменения, тип — хранятся в индексном узле, и получить их можно системным вызовом `stat`:

```c norun
#include <sys/stat.h>

struct stat stbuf;
int stat(char *name, struct stat *stbuf);

stat(name, &stbuf);     /* fills stbuf with information about the file name */
```

Самые полезные поля `struct stat` — `st_mode` (тип и права) и `st_size` (размер в байтах). Тип проверяют маской `S_IFMT` или макросами `S_ISDIR(mode)` и `S_ISREG(mode)`.

### Интерфейс каталогов

Формат каталогов на диске зависит от системы: V7 UNIX, BSD, NTFS и FAT устроены по-разному. Поэтому книга сначала пишет **переносимый интерфейс** из трёх функций, а потом реализует его для одной конкретной системы:

- `DIR *opendir(char *dirname)` открывает каталог;
- `struct dirent *readdir(DIR *dfd)` возвращает следующий элемент: имя и номер узла. В конце возвращает `NULL`;
- `closedir(DIR *dfd)` закрывает каталог.

Программа `fsize` использует только этот интерфейс. Чтобы перенести её на другую систему, достаточно переписать три функции, а не саму программу. Это пример **разделения интерфейса и реализации**, которое проходит через всю главу. Позже именно этот интерфейс вошёл в стандарт POSIX как `<dirent.h>`, и сегодня свою реализацию писать не нужно.

> [!NOTE]
> В книге `opendir` для V7 UNIX открывает каталог как обычный файл и читает его записи фиксированной длины через `read`. В современных системах так нельзя: каталог читается специальными вызовами (`getdents` в Linux, `FindFirstFile` в Windows), а `<dirent.h>` их прячет. Учебная машина эмулирует один каталог — текущий, где лежат файлы урока.

### Программа fsize

```file small.txt
tiny
```

```file big.txt
This file is a little bigger than the other one.
It has two lines.
```

```c args="small.txt . missing.txt"
#include <stdio.h>
#include <string.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <dirent.h>

void fsize(const char *name);
void dirwalk(const char *dir, void (*fcn)(const char *));

/* print file sizes */
int main(int argc, char *argv[])
{
    if (argc == 1)          /* default: current directory */
        fsize(".");
    else
        while (--argc > 0)
            fsize(*++argv);
    return 0;
}

/* fsize: print the size of file "name" */
void fsize(const char *name)
{
    struct stat stbuf;

    if (stat(name, &stbuf) == -1) {
        fprintf(stderr, "fsize: can't access %s\n", name);
        return;
    }
    if (S_ISDIR(stbuf.st_mode))
        dirwalk(name, fsize);
    else
        printf("%8ld %s\n", (long)stbuf.st_size, name);
}

/* dirwalk: apply fcn to all files in dir */
void dirwalk(const char *dir, void (*fcn)(const char *))
{
    char name[300];
    struct dirent *dp;
    DIR *dfd;

    if ((dfd = opendir(dir)) == NULL) {
        fprintf(stderr, "dirwalk: can't open %s\n", dir);
        return;
    }
    while ((dp = readdir(dfd)) != NULL) {
        if (strcmp(dp->d_name, ".") == 0 || strcmp(dp->d_name, "..") == 0)
            continue;       /* skip self and parent */
        if (strlen(dir) + strlen(dp->d_name) + 2 > sizeof name) {
            fprintf(stderr, "dirwalk: name %s/%s too long\n", dir, dp->d_name);
            continue;
        }
        sprintf(name, "%s/%s", dir, dp->d_name);
        (*fcn)(name);
    }
    closedir(dfd);
}
```

Обратите внимание:

- **`fsize` и `dirwalk` взаимно рекурсивны.** `fsize` для каталога вызывает `dirwalk`, а та для каждого элемента снова вызывает `fsize`. Если в каталоге есть подкаталоги, обход пойдёт вглубь. Записи `.` (сам каталог) и `..` (родитель) нужно пропускать, иначе рекурсия никогда не закончится.
- **`dirwalk` принимает указатель на функцию** (раздел 5.11). Она ничего не знает про размеры файлов: просто применяет `fcn` к каждому имени. Ту же `dirwalk` можно использовать для удаления, поиска или подсчёта файлов.
- Перед `sprintf` проверяется длина имени. Никакого переполнения буфера: урок раздела 7.2 усвоен.
- Типы вроде `ino_t`, `off_t`, `mode_t` из `<sys/types.h>` — это `typedef`, которые прячут машинно-зависимые размеры (раздел 6.7).

```quiz
? Что хранит каталог в UNIX?
+ имена файлов и номера их индексных узлов
- содержимое файлов
- размеры и права файлов
> Размеры, права и даты лежат в индексном узле, который читается через `stat`.

? Зачем `dirwalk` пропускает `.` и `..`?
+ иначе `fsize` снова вызовет `dirwalk` для того же (или родительского) каталога, и рекурсия станет бесконечной
- такие имена недопустимы
- `stat` для них не работает
> `.` — сам каталог, `..` — родительский.

? Что нужно изменить, чтобы перенести `fsize` на систему с другим форматом каталогов?
+ только реализацию `opendir`, `readdir` и `closedir`
- всю программу
- только `main`
> В этом и смысл переносимого интерфейса.

? Как проверить, что `st` описывает каталог?
+ `S_ISDIR(st.st_mode)`
- `st.st_size == 0`
- `st.st_mode == 'd'`
> Тип файла закодирован в старших битах `st_mode`, маска `S_IFMT`.
```

## Упражнение 8-5

````task
id: kr-ex-8-5
title: Упражнение 8-5. Больше сведений о файлах
---
Измените `fsize`, чтобы она печатала и другие сведения из `struct stat`. Для каждого аргумента печатается одна строка:

- для файла: `file      <размер> <имя>` — слово `file`, размер в поле шириной 8;
- для каталога: `dir       <число элементов> entries, <суммарный размер> bytes <имя>` — число элементов и суммарный размер файлов в каталоге, без `.` и `..`;
- если `stat` не удался: `missing   <имя>`.

Формат строк точно такой: тип в поле шириной 10 (`%-10s`), затем числа.
---file a.txt
abc
---file b.txt
hello, world
---starter
#include <stdio.h>
#include <string.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <dirent.h>

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <dirent.h>

void describe(const char *name)
{
    struct stat st;

    if (stat(name, &st) == -1) {
        printf("%-10s%s\n", "missing", name);
        return;
    }
    if (!S_ISDIR(st.st_mode)) {
        printf("%-10s%8ld %s\n", "file", (long)st.st_size, name);
        return;
    }
    DIR *d = opendir(name);
    struct dirent *e;
    long total = 0;
    int count = 0;
    char path[300];

    if (d == NULL) {
        printf("%-10s%s\n", "missing", name);
        return;
    }
    while ((e = readdir(d)) != NULL) {
        if (strcmp(e->d_name, ".") == 0 || strcmp(e->d_name, "..") == 0)
            continue;
        sprintf(path, "%s/%s", name, e->d_name);
        struct stat fs;
        if (stat(path, &fs) == 0 && !S_ISDIR(fs.st_mode))
            total += fs.st_size;
        count++;
    }
    closedir(d);
    printf("%-10s%d entries, %ld bytes %s\n", "dir", count, total, name);
}

int main(int argc, char *argv[])
{
    for (int i = 1; i < argc; i++)
        describe(argv[i]);
    return 0;
}
---tests
args: a.txt b.txt . nope.txt
stdout:
file             4 a.txt
file            13 b.txt
dir       2 entries, 17 bytes .
missing   nope.txt
---hint
Для каталога пройдите его через `opendir`/`readdir`, пропуская `.` и `..`. Для каждого элемента соберите путь `каталог/имя` и вызовите `stat`, чтобы узнать размер.
````
