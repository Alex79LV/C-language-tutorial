---
id: kr-7-4
title: Работа с файлами. Обработка ошибок
summary: FILE, fopen и fclose, getc и putc, программа cat. Стандартные потоки stdin, stdout и stderr, сообщения об ошибках, exit и коды возврата, ferror и feof. Разделы 7.5–7.6, упражнения 7-6…7-8.
sources: K&R 2nd ed., гл. 7.5–7.6 и прил. B1.1; Керниган, Ритчи (2001), гл. 7.5–7.6; Seacord «Effective C», гл. 8 «Input/Output»; основной курс, часть 9 «Файлы» (в разработке)
---

## 7.5. Доступ к файлам

До сих пор программы читали стандартный ввод и писали в стандартный вывод. Теперь научимся открывать файлы по имени. Пример из книги — программа `cat`, которая выводит содержимое файлов, перечисленных в аргументах:

```text
cat x.c y.c
```

### Файлы для примеров

В этом уроке у программ есть два файла. Карточки ниже можно редактировать, и все примеры урока увидят изменения. Для gcc файлы создаются в рабочей папке программы перед запуском.

```file poem.txt
Mary had a little lamb,
its fleece was white as snow;
```

```file notes.txt
Files are opened with fopen,
read with getc or fgets,
and closed with fclose.
```

### FILE, fopen и fclose

Прежде чем читать файл или писать в него, его нужно **открыть** библиотечной функцией `fopen`. Она связывает внешнее имя файла с внутренней структурой, где хранятся адрес буфера, текущая позиция, признаки ошибки и конца файла. Программе не нужно знать подробности. Она получает **указатель на `FILE`** и передаёт его всем остальным функциям:

```c norun
FILE *fp;
FILE *fopen(const char *name, const char *mode);

fp = fopen(name, mode);
```

`FILE` — имя типа, как `int`, определённое через `typedef` в `<stdio.h>`. Режим `mode`:

| Режим | Смысл |
|---|---|
| `"r"` | чтение; файл должен существовать |
| `"w"` | запись; файл создаётся заново, старое содержимое теряется |
| `"a"` | дозапись в конец |
| `"r+"`, `"w+"`, `"a+"` | чтение и запись |
| `…b` | двоичный режим, например `"rb"` (важно в Windows) |

Если открыть файл не удалось (его нет, нет прав доступа), `fopen` возвращает **`NULL`**. Это нужно проверять всегда.

Читать и писать по символу позволяют `getc(fp)` и `putc(c, fp)` — аналоги `getchar` и `putchar` для конкретного файла. При запуске программы автоматически открыты три потока: `stdin`, `stdout` и `stderr`. Поэтому `getchar()` — это просто `getc(stdin)`, а `putchar(c)` — `putc(c, stdout)`.

### Программа cat

```c args="poem.txt notes.txt"
#include <stdio.h>

/* filecopy: copy file ifp to file ofp */
void filecopy(FILE *ifp, FILE *ofp)
{
    int c;

    while ((c = getc(ifp)) != EOF)
        putc(c, ofp);
}

/* cat: concatenate files, version 1 */
int main(int argc, char *argv[])
{
    FILE *fp;

    if (argc == 1)              /* no args; copy standard input */
        filecopy(stdin, stdout);
    else
        while (--argc > 0)
            if ((fp = fopen(*++argv, "r")) == NULL) {
                printf("cat: can't open %s\n", *argv);
                return 1;
            } else {
                filecopy(fp, stdout);
                fclose(fp);
            }
    return 0;
}
```

Попробуйте: поменяйте аргументы на `notes.txt poem.txt`, добавьте несуществующий `missing.txt`, уберите аргументы совсем. Тогда программа прочитает поле **Input**.

`fclose(fp)` разрывает связь с файлом и освобождает `FILE`. Число одновременно открытых файлов ограничено, поэтому ненужные файлы закрывают. Для файла, открытого на запись, `fclose` ещё и **сбрасывает буфер**: без него последние данные могут не попасть на диск. При нормальном завершении программы все файлы закрываются автоматически.

## 7.6. Обработка ошибок — stderr и exit

У первой версии `cat` есть недостаток. Сообщение об ошибке печатается в **стандартный вывод**. Если вывод перенаправлен в файл или в другую программу (`cat a b >out`), сообщение затеряется среди данных. Для ошибок есть отдельный поток — **`stderr`**. Он обычно идёт на экран, даже когда `stdout` перенаправлен.

```c args="poem.txt missing.txt notes.txt"
#include <stdio.h>
#include <stdlib.h>

void filecopy(FILE *ifp, FILE *ofp)
{
    int c;

    while ((c = getc(ifp)) != EOF)
        putc(c, ofp);
}

/* cat: concatenate files, version 2 */
int main(int argc, char *argv[])
{
    FILE *fp;
    char *prog = argv[0];       /* program name for errors */

    if (argc == 1)
        filecopy(stdin, stdout);
    else
        while (--argc > 0)
            if ((fp = fopen(*++argv, "r")) == NULL) {
                fprintf(stderr, "%s: can't open %s\n", prog, *argv);
                exit(1);
            } else {
                filecopy(fp, stdout);
                fclose(fp);
            }
    if (ferror(stdout)) {
        fprintf(stderr, "%s: error writing stdout\n", prog);
        exit(2);
    }
    exit(0);
}
```

Строки из `stderr` учебник выделяет красным. Обратите внимание на код возврата: 1.

- `fprintf(stream, …)` — это `printf`, который пишет в заданный поток.
- В сообщение подставляется `argv[0]`: когда программа работает в конвейере вместе с другими, видно, **какая** из них пожаловалась.
- `exit(status)` завершает программу из любой функции, а не только из `main`. Перед завершением она закрывает все открытые файлы и сбрасывает буферы. Значение `status` получает вызвавший процесс: 0 означает успех, ненулевое значение — ошибку. Внутри `main` `return expr` равносилен `exit(expr)`. Для переносимости есть константы `EXIT_SUCCESS` и `EXIT_FAILURE` из `<stdlib.h>`.
- `ferror(fp)` возвращает ненулевое значение, если в потоке произошла ошибка. Например, закончилось место на диске. `feof(fp)` сообщает, что достигнут конец файла.

> [!WARNING]
> Классическая ошибка — цикл `while (!feof(fp)) { fgets(line, n, fp); … }`. Признак конца файла становится истинным только **после** неудачной попытки чтения. Поэтому последняя строка обработается дважды или с мусором. Правильно проверять результат самой функции чтения: `while (fgets(line, n, fp) != NULL)`.

> [!EMBEDDED]
> На микроконтроллере обычно нет файловой системы, а `stdout` не связан с экраном. Библиотеки newlib и avr-libc позволяют перенаправить `stdout` в UART, переопределив низкоуровневые функции (`_write` или `fdevopen`). Тогда `printf` начинает писать в последовательный порт. А для данных используют флеш-память, EEPROM или FatFs для SD-карты с тем же интерфейсом `f_open`/`f_read`.

```quiz
? Что вернёт `fopen("missing.txt", "r")`, если файла нет?
- пустой файл
+ `NULL`
- `EOF`
> Результат `fopen` нужно проверять каждый раз.

? Почему сообщения об ошибках пишут в `stderr`, а не в `stdout`?
+ чтобы они не смешивались с данными, когда вывод перенаправлен в файл или конвейер
- `stdout` не умеет выводить текст ошибок
- так быстрее
> `stderr` обычно остаётся на экране, даже если `stdout` перенаправлен.

? Что делает `exit(2)` в функции, вызванной из `main`?
- выходит из этой функции в `main`
+ завершает всю программу с кодом 2, закрыв файлы
- ничего, если `main` не вернула значение
> `exit` работает из любой точки программы.

? Чем опасен цикл `while (!feof(fp))`?
+ признак конца файла появляется только после неудачного чтения, поэтому последняя итерация обработает несуществующие данные
- `feof` нельзя вызывать в цикле
- он закрывает файл
> Проверяйте результат функции чтения: `getc(fp) != EOF`, `fgets(...) != NULL`.
```

## Упражнения

````task
id: kr-ex-7-6
title: Упражнение 7-6. Сравнение файлов
---
Напишите программу, которая сравнивает два файла, имена которых заданы аргументами, и печатает **первую** строку, где они различаются.

Формат вывода:

```text
line 2:
< its fleece was white as snow;
> its fleece was white as milk;
```

Если один файл закончился раньше, вместо его строки печатается `<EOF>`: `< <EOF>`. Если файлы совпадают, напечатайте `files are identical`. Если файл не открывается, напечатайте в `stderr` сообщение и завершите программу с кодом 2.
---file a.txt
Mary had a little lamb,
its fleece was white as snow;
and everywhere that Mary went
---file b.txt
Mary had a little lamb,
its fleece was white as milk;
and everywhere that Mary went
---file c.txt
Mary had a little lamb,
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXLINE 1000

int main(int argc, char *argv[])
{
    if (argc != 3) {
        fprintf(stderr, "usage: compare file1 file2\n");
        return 2;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXLINE 1000

FILE *open_or_die(const char *name)
{
    FILE *fp = fopen(name, "r");
    if (fp == NULL) {
        fprintf(stderr, "compare: can't open %s\n", name);
        exit(2);
    }
    return fp;
}

int main(int argc, char *argv[])
{
    if (argc != 3) {
        fprintf(stderr, "usage: compare file1 file2\n");
        return 2;
    }
    FILE *f1 = open_or_die(argv[1]), *f2 = open_or_die(argv[2]);
    char l1[MAXLINE], l2[MAXLINE];
    int line = 0;

    for (;;) {
        char *r1 = fgets(l1, sizeof l1, f1);
        char *r2 = fgets(l2, sizeof l2, f2);
        line++;
        if (r1 == NULL && r2 == NULL) {
            printf("files are identical\n");
            break;
        }
        if (r1 == NULL || r2 == NULL || strcmp(l1, l2) != 0) {
            printf("line %d:\n", line);
            printf("< %s", r1 ? l1 : "<EOF>\n");
            printf("> %s", r2 ? l2 : "<EOF>\n");
            break;
        }
    }
    fclose(f1);
    fclose(f2);
    return 0;
}
---tests
args: a.txt b.txt
stdout:
line 2:
< its fleece was white as snow;
> its fleece was white as milk;
===
args: a.txt a.txt
stdout:
files are identical
===
args: c.txt a.txt
stdout:
line 2:
< <EOF>
> its fleece was white as snow;
---hint
Читайте оба файла по строке через `fgets` одновременно. Остановка — когда хотя бы один вызов вернул `NULL` или строки не совпали.
````

````task
id: kr-ex-7-7
title: Упражнение 7-7. find по файлам
---
Измените программу поиска по образцу из главы 5 (`find pattern`): пусть она читает **файлы**, имена которых заданы после образца, а если файлов нет — стандартный ввод.

- Первый аргумент — образец, дальше — имена файлов.
- Если файлов несколько, перед каждой найденной строкой печатается имя файла и двоеточие: `notes.txt:read with getc or fgets,`. Если файл один или читается стандартный ввод, имя не печатается.
- Файл, который не открывается, даёт сообщение в `stderr` (`find: can't open …`), но поиск в остальных продолжается.
---file poem.txt
Mary had a little lamb,
its fleece was white as snow;
and everywhere that Mary went
the lamb was sure to go.
---file notes.txt
Files are opened with fopen,
read with getc or fgets,
and closed with fclose.
---starter
#include <stdio.h>
#include <string.h>

#define MAXLINE 1000

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAXLINE 1000

/* find_in: print the lines of fp that contain pattern */
int find_in(FILE *fp, const char *pattern, const char *name)
{
    char line[MAXLINE];
    int found = 0;

    while (fgets(line, sizeof line, fp) != NULL)
        if (strstr(line, pattern) != NULL) {
            if (name != NULL)
                printf("%s:", name);
            printf("%s", line);
            found++;
        }
    return found;
}

int main(int argc, char *argv[])
{
    int found = 0;

    if (argc < 2) {
        fprintf(stderr, "usage: find pattern [file ...]\n");
        return 2;
    }
    const char *pattern = argv[1];
    if (argc == 2)
        found = find_in(stdin, pattern, NULL);
    for (int i = 2; i < argc; i++) {
        FILE *fp = fopen(argv[i], "r");
        if (fp == NULL) {
            fprintf(stderr, "find: can't open %s\n", argv[i]);
            continue;
        }
        found += find_in(fp, pattern, argc > 3 ? argv[i] : NULL);
        fclose(fp);
    }
    return found > 0 ? 0 : 1;
}
---tests
args: with poem.txt notes.txt
stdout:
notes.txt:Files are opened with fopen,
notes.txt:read with getc or fgets,
notes.txt:and closed with fclose.
===
args: lamb poem.txt
stdout:
Mary had a little lamb,
the lamb was sure to go.
===
args: a missing.txt poem.txt
stdout:
poem.txt:Mary had a little lamb,
poem.txt:its fleece was white as snow;
poem.txt:and everywhere that Mary went
poem.txt:the lamb was sure to go.
===
args: x
stdin: no match\nfix this\nexit
stdout:
fix this
exit
---hint
Вынесите поиск в функцию `find_in(FILE *fp, pattern, name)`. Тогда стандартный ввод — это просто `find_in(stdin, pattern, NULL)`.
---hint
Имя печатается, только если файлов больше одного: `argc > 3`.
````

````task
id: kr-ex-7-8
title: Упражнение 7-8. Печать файлов постранично
---
Напишите программу, которая печатает набор файлов, начиная каждый с новой **страницы**. У каждой страницы есть заголовок с именем файла и номером страницы. Номера страниц сквозные для каждого файла.

Для проверки страница короткая — `PAGELEN` = 5 строк текста. Формат:

- заголовок страницы: `=== имя (page N) ===`;
- затем до 5 строк файла;
- после каждой страницы пустая строка;
- пустой файл даёт одну страницу с заголовком и без строк.
---file short.txt
one
two
three
---file long.txt
1
2
3
4
5
6
7
---file empty.txt
---starter
#include <stdio.h>

#define PAGELEN 5
#define MAXLINE 1000

int main(int argc, char *argv[])
{

    return 0;
}
---solution
#include <stdio.h>

#define PAGELEN 5
#define MAXLINE 1000

void print_file(FILE *fp, const char *name)
{
    char line[MAXLINE];
    int page = 0, lines = PAGELEN;      /* force a header before the first line */

    while (fgets(line, sizeof line, fp) != NULL) {
        if (lines == PAGELEN) {
            if (page > 0)
                printf("\n");
            printf("=== %s (page %d) ===\n", name, ++page);
            lines = 0;
        }
        printf("%s", line);
        lines++;
    }
    if (page == 0)
        printf("=== %s (page 1) ===\n", name);
    printf("\n");
}

int main(int argc, char *argv[])
{
    for (int i = 1; i < argc; i++) {
        FILE *fp = fopen(argv[i], "r");
        if (fp == NULL) {
            fprintf(stderr, "pr: can't open %s\n", argv[i]);
            continue;
        }
        print_file(fp, argv[i]);
        fclose(fp);
    }
    return 0;
}
---tests
args: short.txt long.txt
stdout:
=== short.txt (page 1) ===
one
two
three

=== long.txt (page 1) ===
1
2
3
4
5

=== long.txt (page 2) ===
6
7
===
args: empty.txt short.txt
stdout:
=== empty.txt (page 1) ===

=== short.txt (page 1) ===
one
two
three
---hint
Считайте строки на текущей странице. Перед строкой, которая не помещается на страницу, печатайте пустую строку и новый заголовок.
````
