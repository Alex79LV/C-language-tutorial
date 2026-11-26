---
id: kr-8-1
title: Дескрипторы файлов. Низкоуровневый ввод-вывод
summary: Что лежит под stdio: дескрипторы файлов, системные вызовы read и write, getchar без буфера и с буфером, open, creat, close, unlink и программа cp. Почему нельзя смешивать printf и write. Разделы 8.1–8.3, упражнение 8-1.
sources: K&R 2nd ed., гл. 8.1–8.3; Керниган, Ритчи (2001), гл. 8.1–8.3; Jones «Mastering System Programming with C» (2024); А. Богатырев «Язык Си в системе UNIX» — в библиотеке
---

Последняя глава книги показывает, **как стандартная библиотека устроена изнутри** в UNIX. Под `fopen`, `getc` и `printf` лежат **системные вызовы** — функции, которые выполняет ядро операционной системы. Сегодня этот интерфейс называется **POSIX**: его поддерживают Linux, macOS, BSD, а частично и Windows. Если вы будете писать системные программы, драйверы или прошивки с ОС реального времени, эти вызовы встретятся вам постоянно.

> [!NOTE]
> **Как это работает в учебнике.** Учебная машина реализует нужные вызовы (`read`, `write`, `open`, `creat`, `close`, `lseek`, `unlink`, `stat`, `opendir`/`readdir`) поверх файлов урока. В MinGW gcc под Windows эти функции тоже есть. Сервер учебника переводит ввод-вывод в **двоичный режим**, как в UNIX. Обычно Windows при записи превращает `\n` в два байта `\r\n`, и смещения в файле перестают совпадать с числом прочитанных байтов.

## 8.1. Дескрипторы файлов

В UNIX весь ввод и вывод — это чтение и запись **файлов**: все периферийные устройства, даже клавиатура и экран, выглядят как файлы в файловой системе. Чтобы работать с файлом, его **открывают**. Система проверяет права и возвращает маленькое неотрицательное целое — **дескриптор файла**. Дальше вся работа с файлом идёт через этот номер, а не через имя. Структура `FILE` из стандартной библиотеки — обёртка над дескриптором.

При запуске каждой программы командный процессор открывает три дескриптора:

| Дескриптор | Поток | Обычно |
|---|---|---|
| 0 | стандартный ввод | клавиатура |
| 1 | стандартный вывод | экран |
| 2 | стандартный вывод ошибок | экран |

Перенаправление `prog <infile >outfile` меняет то, что стоит за дескрипторами 0 и 1, ещё до запуска программы. Сама программа ничего об этом не знает.

## 8.2. Низкоуровневый ввод-вывод — read и write

Ввод и вывод выполняются двумя системными вызовами:

```c norun
int n_read = read(int fd, char *buf, int n);
int n_written = write(int fd, char *buf, int n);
```

Оба получают дескриптор, буфер и число байтов, а возвращают число **действительно** переданных байтов. Для `read` оно может оказаться меньше `n`: в файле осталось меньше, или с терминала пришла одна строка. 0 означает конец файла, −1 — ошибку. Для `write` результат, отличный от `n`, означает ошибку.

Выводит ли вызов один байт или тысячу, решает программа. Но системный вызов дорог: это переход в ядро. Поэтому выгоднее передавать данные большими порциями, например `BUFSIZ` байт — этот размер определён в `<stdio.h>`.

Простейшая программа копирования ввода в вывод, на этот раз без `<stdio.h>`-функций чтения и записи:

```c stdin="read and write\nwork with bytes,\nnot with lines.\n"
#include <stdio.h>      /* only for BUFSIZ */
#include <unistd.h>

int main(void)          /* copy input to output */
{
    char buf[BUFSIZ];
    int n;

    while ((n = read(0, buf, BUFSIZ)) > 0)
        write(1, buf, n);
    return 0;
}
```

Если размер файла не кратен `BUFSIZ`, последний `read` вернёт меньше, и `write` запишет ровно столько. Следующий `read` вернёт 0.

На `read` легко построить `getchar`. Небуферизованная версия читает по одному символу:

```c norun
/* getchar: unbuffered single character input */
int getchar(void)
{
    char c;
    return (read(0, &c, 1) == 1) ? (unsigned char) c : EOF;
}
```

Буферизованная читает порциями и раздаёт символы из буфера. Так `getchar` из библиотеки и работает:

```c stdin="buffered\ninput\n"
#include <stdio.h>
#include <unistd.h>

/* my_getchar: simple buffered version */
int my_getchar(void)
{
    static char buf[BUFSIZ];
    static char *bufp = buf;
    static int n = 0;

    if (n == 0) {               /* buffer is empty */
        n = read(0, buf, sizeof buf);
        bufp = buf;
    }
    return (--n >= 0) ? (unsigned char) *bufp++ : EOF;
}

int main(void)
{
    int c, count = 0;

    while ((c = my_getchar()) != EOF) {
        putchar(c == '\n' ? '|' : c);
        count++;
    }
    printf("\n%d characters\n", count);
    return 0;
}
```

Приведение к `unsigned char` в обеих версиях нужно, чтобы байт 255 не превратился в −1, то есть в `EOF` (упражнение 4-9).

> [!WARNING]
> **Не смешивайте `printf` и `write` на одном дескрипторе.** `printf` копит вывод в буфере `FILE` и отдаёт его системе позже: когда буфер заполнится, при `fflush` или при выходе из программы. Когда вывод идёт не на экран, а в файл или канал, буфер заполняется целиком. `write` пишет сразу. Поэтому `printf("A\n"); write(1, "B\n", 2);` в файле может дать `B`, а потом `A`. Учебная машина буфер не эмулирует и выводит всё сразу, а gcc при запуске через учебник покажет перестановку. Если смешивать всё-таки нужно, вызывайте `fflush(stdout)` перед `write`.

## 8.3. open, creat, close, unlink

Если файл не открыт заранее, его открывают вызовом `open`. Он похож на `fopen`, но возвращает дескриптор (`int`), а не `FILE *`. При ошибке результат равен −1.

```c norun
#include <fcntl.h>

int fd;
int open(char *name, int flags, int perms);

fd = open(name, O_RDONLY, 0);
```

Флаги из `<fcntl.h>`: `O_RDONLY` (только чтение), `O_WRONLY` (только запись), `O_RDWR` (чтение и запись). Их можно сочетать через `|` с `O_CREAT` (создать, если нет), `O_TRUNC` (обрезать до нуля), `O_APPEND` (писать в конец). `perms` — права доступа для нового файла. В UNIX это восьмеричное число вида `0644`: 9 битов «чтение-запись-выполнение» для владельца, группы и остальных.

Создать файл или обрезать существующий до нуля позволяет `creat(name, perms)`. Это то же, что `open(name, O_WRONLY | O_CREAT | O_TRUNC, perms)`. `close(fd)` освобождает дескриптор: число одновременно открытых файлов ограничено. `unlink(name)` удаляет файл. Это аналог `remove` из стандартной библиотеки.

Теперь можно написать упрощённую `cp`: копирование одного файла в другой. Она создаёт выходной файл, а не дописывает в существующий:

```file from.txt
Low-level I/O copies bytes,
not lines and not characters.
```

```c args="from.txt to.txt"
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <fcntl.h>
#include <unistd.h>

#define PERMS 0666      /* RW for owner, group, others */

void error(const char *fmt, ...);

/* cp: copy f1 to f2 */
int main(int argc, char *argv[])
{
    int f1, f2, n;
    char buf[BUFSIZ];

    if (argc != 3)
        error("Usage: cp from to");
    if ((f1 = open(argv[1], O_RDONLY, 0)) == -1)
        error("cp: can't open %s", argv[1]);
    if ((f2 = creat(argv[2], PERMS)) == -1)
        error("cp: can't create %s, mode %03o", argv[2], PERMS);
    while ((n = read(f1, buf, BUFSIZ)) > 0)
        if (write(f2, buf, n) != n)
            error("cp: write error on file %s", argv[2]);
    close(f1);
    close(f2);

    /* show the result: read the copy back */
    if ((f2 = open(argv[2], O_RDONLY, 0)) == -1)
        error("cp: can't reopen %s", argv[2]);
    while ((n = read(f2, buf, BUFSIZ)) > 0)
        write(1, buf, n);
    close(f2);
    return 0;
}

/* error: print an error message and die */
void error(const char *fmt, ...)
{
    va_list args;

    va_start(args, fmt);
    fprintf(stderr, "error: ");
    vfprintf(stderr, fmt, args);
    fprintf(stderr, "\n");
    va_end(args);
    exit(1);
}
```

Поменяйте аргументы на `missing.txt to.txt` и посмотрите на сообщение об ошибке. Функция `error` — та самая обёртка с `vfprintf` из урока K7.2.

```quiz
? Какой дескриптор у стандартного вывода ошибок?
= 2
> 0 — стандартный ввод, 1 — стандартный вывод, 2 — ошибки.

? Что вернёт `read(fd, buf, 100)`, если до конца файла осталось 30 байт?
+ 30
- 100
- 0
- −1
> `read` возвращает число действительно прочитанных байтов. 0 будет при следующем вызове.

? Что сделает `creat("out.txt", 0644)`, если файл уже существует?
+ обрежет его до нулевой длины и откроет на запись
- вернёт −1
- откроет на дозапись
> `creat` — это `open` с флагами `O_WRONLY | O_CREAT | O_TRUNC`.

? Почему `printf("A\n"); write(1, "B\n", 2);` может вывести в файл сначала B?
+ `printf` копит вывод в буфере, а `write` пишет сразу
- `write` всегда быстрее
- дескриптор 1 — это не стандартный вывод
> Перед `write` на тот же дескриптор вызывайте `fflush(stdout)`.
```

## Упражнение 8-1

````task
id: kr-ex-8-1
title: Упражнение 8-1. cat на системных вызовах
---
Перепишите программу `cat` из главы 7, используя `read`, `write`, `open` и `close` вместо их аналогов из стандартной библиотеки. (Книга предлагает ещё и сравнить скорость двух версий. Попробуйте это с настоящим gcc на большом файле.)

- Без аргументов — копировать стандартный ввод (дескриптор 0).
- Иначе выводить по очереди все файлы из аргументов.
- Если файл не открывается, напечатайте в `stderr` сообщение `cat: can't open <имя>` и завершите программу с кодом 1.

Для вывода используйте только `write`.
---file one.txt
first file
---file two.txt
second file,
two lines
---starter
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

/* copy_fd: copy everything from descriptor in to descriptor out */
void copy_fd(int in, int out)
{
    char buf[BUFSIZ];
    int n;

    while ((n = read(in, buf, BUFSIZ)) > 0)
        write(out, buf, n);
}

int main(int argc, char *argv[])
{
    if (argc == 1)
        copy_fd(0, 1);
    for (int i = 1; i < argc; i++) {
        int fd = open(argv[i], O_RDONLY, 0);
        if (fd == -1) {
            fprintf(stderr, "cat: can't open %s\n", argv[i]);
            exit(1);
        }
        copy_fd(fd, 1);
        close(fd);
    }
    return 0;
}
---tests
args: one.txt two.txt
stdout:
first file
second file,
two lines
===
args: two.txt
stdout:
second file,
two lines
===
stdin: from the keyboard\nline two
stdout:
from the keyboard
line two
===
args: one.txt nothing.txt two.txt
stdout:
first file
---hint
Вынесите копирование в функцию `copy_fd(int in, int out)` с циклом `while ((n = read(in, buf, BUFSIZ)) > 0) write(out, buf, n);`. Тогда стандартный ввод — просто дескриптор 0.
````
