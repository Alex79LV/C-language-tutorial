---
id: kr-8-2
title: lseek. Как устроены fopen и getc
summary: Произвольный доступ к файлу через lseek. Своя маленькая стандартная библиотека: структура FILE, макрос getc, функции fopen и _fillbuf поверх системных вызовов. Разделы 8.4–8.5, упражнения 8-2…8-4.
sources: K&R 2nd ed., гл. 8.4–8.5; Керниган, Ритчи (2001), гл. 8.4–8.5; Plauger «The Standard C Library» — полная реализация stdio (в библиотеке)
---

## 8.4. Произвольный доступ — lseek

Ввод и вывод обычно **последовательны**: каждый `read` и `write` продолжает с того места, где остановился предыдущий. Но позицию в файле можно и поменять:

```c norun
long lseek(int fd, long offset, int origin);
```

Новая позиция вычисляется как `offset` относительно точки отсчёта `origin`: 0 — начало файла, 1 — текущая позиция, 2 — конец файла (константы `SEEK_SET`, `SEEK_CUR`, `SEEK_END`). Например, `lseek(fd, 0L, 2)` — перейти в конец, чтобы дописывать, а `lseek(fd, 0L, 0)` — вернуться в начало. Результат — новая позиция или −1 при ошибке. В стандартной библиотеке аналог называется `fseek`.

С `lseek` файл можно использовать почти как большой массив. Функция из книги читает `n` байтов с произвольного места файла:

```file records.txt
0001 Kernighan
0002 Ritchie..
0003 Thompson.
```

Все записи одной длины: 14 символов и перевод строки. Короткие имена дополнены точками.

```c
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>

#define RECLEN 15       /* every record is 14 characters plus '\n' */

/* get: read n bytes from position pos */
int get(int fd, long pos, char *buf, int n)
{
    if (lseek(fd, pos, 0) >= 0)     /* get to pos */
        return read(fd, buf, n);
    return -1;
}

int main(void)
{
    char buf[RECLEN + 1];
    int fd = open("records.txt", O_RDONLY, 0);

    if (fd == -1)
        return 1;
    for (int rec = 2; rec >= 0; rec--) {            /* read the records backwards */
        int n = get(fd, (long)rec * RECLEN, buf, RECLEN);
        buf[n] = '\0';
        printf("record %d: %s", rec, buf);
    }
    printf("file size: %ld\n", lseek(fd, 0L, 2));
    close(fd);
    return 0;
}
```

Это основа файлов с записями фиксированной длины: номер записи умножается на её длину, и получается смещение. В Windows такой код сработает, только если файл открыт в двоичном режиме. В текстовом режиме `\n` на диске занимает два байта, и смещения разъедутся.

## 8.5. Пример — реализация fopen и getc

Теперь соберём всё вместе и посмотрим, как могла бы быть устроена сама стандартная библиотека. Файлы в ней описываются **указателями на структуру**, а не дескрипторами. Структура хранит:

- указатель на буфер, чтобы читать файл большими порциями;
- счётчик символов, оставшихся в буфере;
- указатель на следующий символ в буфере;
- дескриптор файла;
- флаги режима: чтение или запись, признаки ошибки и конца файла.

Самое интересное — что `getc` может быть **макросом**, без вызова функции. Пока в буфере есть символы, она просто берёт следующий. Функцию `fillbuf`, которая читает новую порцию через `read`, она вызывает только при пустом буфере. Поэтому побайтовое чтение через `getc` почти так же быстро, как чтение большими блоками.

Наша учебная версия — `MY_FILE` и функции с приставкой `my_`, чтобы не путать их с настоящими. Буфер нарочно крошечный, 8 байт, чтобы в отладчике было видно, как он заполняется:

```c debug args="records.txt"
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8           /* tiny on purpose */
#define MY_OPEN_MAX 20          /* max number of files open at once */

typedef struct my_iobuf {
    int cnt;        /* characters left in the buffer */
    char *ptr;      /* next character position */
    char *base;     /* location of the buffer */
    int flag;       /* mode of file access */
    int fd;         /* file descriptor */
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {         /* stdin, stdout, stderr */
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);

#define my_getc(p) (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))
#define my_feof(p) (((p)->flag & FL_EOF) != 0)

/* my_fopen: open file, return file pointer */
MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r' && *mode != 'w' && *mode != 'a')
        return NULL;
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;                      /* found a free slot */
    if (fp >= my_iob + MY_OPEN_MAX)     /* no free slots */
        return NULL;

    if (*mode == 'w')
        fd = creat(name, 0666);
    else if (*mode == 'a') {
        if ((fd = open(name, O_WRONLY, 0)) == -1)
            fd = creat(name, 0666);
        lseek(fd, 0L, 2);
    } else
        fd = open(name, O_RDONLY, 0);
    if (fd == -1)                       /* couldn't access name */
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = (*mode == 'r') ? FL_READ : FL_WRITE;
    return fp;
}

/* my_fillbuf: allocate and fill the input buffer, return the next character */
int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)               /* no buffer yet */
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;              /* can't get buffer */
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

int main(int argc, char *argv[])
{
    MY_FILE *fp;
    int c, refills = 0, chars = 0;

    if (argc < 2 || (fp = my_fopen(argv[1], "r")) == NULL)
        return 1;
    while (1) {
        if (fp->cnt <= 0)
            refills++;              /* the next my_getc will call my_fillbuf */
        if ((c = my_getc(fp)) == MY_EOF)
            break;
        putchar(c);
        chars++;
    }
    printf("%d characters, read() called %d times\n", chars, refills);
    return 0;
}
```

В отладчике раскройте `my_iob[3]` (первый свободный слот, его получил наш файл) и кучу. Видно, как `cnt` убывает от 7 до 0, `ptr` бежит по 8-байтовому буферу, а затем `my_fillbuf` вызывает `read` и заполняет буфер заново.

Разберём детали:

- **Массив `my_iob`** хранит все структуры `FILE`. Первые три слота заняты стандартными потоками: `stdin`, `stdout` и небуферизованный `stderr`. В настоящем `<stdio.h>` есть строки вида `#define stdin (&_iob[0])`.
- **Макрос `my_getc`** уменьшает счётчик и, если в буфере ещё что-то есть, возвращает символ. Приведение к `unsigned char` гарантирует, что все символы будут положительными и не совпадут с `EOF`.
- **`my_fopen`** находит свободный слот, открывает файл системным вызовом и настраивает поля. Буфер она не выделяет: это сделает первый `my_fillbuf`. Так программа, которая открыла файл, но ничего из него не прочитала, не тратит память.
- **`my_fillbuf`** проверяет флаги, при необходимости выделяет буфер и читает в него порцию через `read`. Счётчик здесь уменьшается сразу на 1, потому что первый символ функция сама возвращает.

> [!NOTE]
> Книга заканчивает раздел вопросом: как сделать вывод? Нужны `putc`, `flushbuf`, `fflush` и `fclose`. Это упражнение 8-3. Настоящая стандартная библиотека устроена так же, только аккуратнее и с большим числом проверок. В библиотеке есть книга П. Плоджера «The Standard C Library»: в ней полный исходный код стандартной библиотеки.

```quiz
? Что вернёт `lseek(fd, 0L, 2)`?
+ размер файла — позицию его конца
- 0
- 2
> Переход в конец файла возвращает новую позицию, то есть длину файла.

? Почему `getc` выгодно делать макросом?
+ в типичном случае это просто уменьшение счётчика и чтение из буфера, без вызова функции
- макросы безопаснее функций
- так требует стандарт
> Функция `fillbuf` вызывается редко: раз на порцию из `BUFSIZ` символов.

? Сколько раз будет вызван `read` при чтении файла из 20 байт буфером на 8 байт (с учётом вызова, обнаружившего конец)?
= 4
> Порции 8, 8, 4, затем вызов, вернувший 0.

? Зачем в `getc` приведение `(unsigned char) *(p)->ptr++`?
+ чтобы байт 255 не превратился в −1 и не совпал с EOF
- чтобы ускорить чтение
- чтобы перевести символ в нижний регистр
> Если `char` знаковый, байты больше 127 были бы отрицательными.
```

## Упражнения

````task
id: kr-ex-8-2
title: Упражнение 8-2. fopen с битовыми полями
---
Перепишите `my_fopen` и `my_fillbuf`, используя **битовые поля** вместо явных битовых операций. Замените `int flag` на структуру с однобитовыми полями и перепишите все проверки, макросы `my_feof` и `my_ferror` и начальные значения `my_iob`. Константы `FL_…` станут не нужны. Функцию `main` не меняйте.

Книга предлагает ещё сравнить объём кода и скорость. Заметьте: проверка трёх флагов одной маской превращается в цепочку условий, а сбросить все флаги одним присваиванием уже нельзя.
---file data.txt
first line
second line
---starter
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 6

typedef struct my_iobuf {
    int cnt;        /* characters left in the buffer */
    char *ptr;      /* next character position */
    char *base;     /* location of the buffer */
    int flag;       /* mode of file access */
    int fd;         /* file descriptor */
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {         /* stdin, stdout, stderr */
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);

#define my_getc(p)   (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))
#define my_feof(p)   (((p)->flag & FL_EOF) != 0)
#define my_ferror(p) (((p)->flag & FL_ERR) != 0)

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r' && *mode != 'w' && *mode != 'a')
        return NULL;
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;                      /* found a free slot */
    if (fp >= my_iob + MY_OPEN_MAX)     /* no free slots */
        return NULL;

    if (*mode == 'w')
        fd = creat(name, 0666);
    else if (*mode == 'a') {
        if ((fd = open(name, O_WRONLY, 0)) == -1)
            fd = creat(name, 0666);
        lseek(fd, 0L, 2);
    } else
        fd = open(name, O_RDONLY, 0);
    if (fd == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = (*mode == 'r') ? FL_READ : FL_WRITE;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

/* copy a file and show the state of the stream */
int main(int argc, char *argv[])
{
    MY_FILE *fp, *w;
    int c, chars = 0;

    if (argc < 2)
        return 1;
    if ((fp = my_fopen(argv[1], "r")) == NULL) {
        printf("can't open %s\n", argv[1]);
        return 0;
    }
    printf("eof %d err %d\n", my_feof(fp), my_ferror(fp));
    while ((c = my_getc(fp)) != MY_EOF) {
        putchar(c);
        chars++;
    }
    printf("%d characters, eof %d err %d\n", chars, my_feof(fp), my_ferror(fp));
    printf("read again: %d\n", my_getc(fp));

    w = my_fopen("out.txt", "w");
    printf("different slots: %d\n", w != NULL && w != fp);
    printf("read from a write stream: %d\n", my_getc(w));
    printf("bad mode: %d\n", my_fopen(argv[1], "x") == NULL);
    printf("one more slot: %d\n", my_fopen(argv[1], "r") != NULL);
    printf("no free slot: %d\n", my_fopen(argv[1], "r") == NULL);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 6

struct my_flags {
    unsigned is_read  : 1;
    unsigned is_write : 1;
    unsigned is_unbuf : 1;
    unsigned is_eof   : 1;
    unsigned is_err   : 1;
};

typedef struct my_iobuf {
    int cnt;                /* characters left in the buffer */
    char *ptr;              /* next character position */
    char *base;             /* location of the buffer */
    struct my_flags flag;   /* mode of file access */
    int fd;                 /* file descriptor */
} MY_FILE;

MY_FILE my_iob[MY_OPEN_MAX] = {         /* stdin, stdout, stderr */
    { 0, NULL, NULL, { 1, 0, 0, 0, 0 }, 0 },
    { 0, NULL, NULL, { 0, 1, 0, 0, 0 }, 1 },
    { 0, NULL, NULL, { 0, 1, 1, 0, 0 }, 2 }
};

int my_fillbuf(MY_FILE *fp);

#define my_getc(p)   (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))
#define my_feof(p)   ((p)->flag.is_eof != 0)
#define my_ferror(p) ((p)->flag.is_err != 0)

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r' && *mode != 'w' && *mode != 'a')
        return NULL;
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if (!fp->flag.is_read && !fp->flag.is_write)
            break;                      /* found a free slot */
    if (fp >= my_iob + MY_OPEN_MAX)     /* no free slots */
        return NULL;

    if (*mode == 'w')
        fd = creat(name, 0666);
    else if (*mode == 'a') {
        if ((fd = open(name, O_WRONLY, 0)) == -1)
            fd = creat(name, 0666);
        lseek(fd, 0L, 2);
    } else
        fd = open(name, O_RDONLY, 0);
    if (fd == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag.is_read = (*mode == 'r');
    fp->flag.is_write = (*mode != 'r');
    fp->flag.is_unbuf = 0;
    fp->flag.is_eof = 0;
    fp->flag.is_err = 0;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if (!fp->flag.is_read || fp->flag.is_eof || fp->flag.is_err)
        return MY_EOF;
    bufsize = fp->flag.is_unbuf ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag.is_eof = 1;
        else
            fp->flag.is_err = 1;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

/* copy a file and show the state of the stream */
int main(int argc, char *argv[])
{
    MY_FILE *fp, *w;
    int c, chars = 0;

    if (argc < 2)
        return 1;
    if ((fp = my_fopen(argv[1], "r")) == NULL) {
        printf("can't open %s\n", argv[1]);
        return 0;
    }
    printf("eof %d err %d\n", my_feof(fp), my_ferror(fp));
    while ((c = my_getc(fp)) != MY_EOF) {
        putchar(c);
        chars++;
    }
    printf("%d characters, eof %d err %d\n", chars, my_feof(fp), my_ferror(fp));
    printf("read again: %d\n", my_getc(fp));

    w = my_fopen("out.txt", "w");
    printf("different slots: %d\n", w != NULL && w != fp);
    printf("read from a write stream: %d\n", my_getc(w));
    printf("bad mode: %d\n", my_fopen(argv[1], "x") == NULL);
    printf("one more slot: %d\n", my_fopen(argv[1], "r") != NULL);
    printf("no free slot: %d\n", my_fopen(argv[1], "r") == NULL);
    return 0;
}
---rules
require /\b(unsigned|int)\s+\w+\s*:\s*1\b/ Флаги описаны однобитовыми полями структуры.
forbid /\bFL_\w+/ Масок `FL_…` в программе быть не должно.
forbid /\bflag\s*(&(?!&)|\|(?!\|))/ К полю `flag` не применяются битовые операции `&` и `|`.
---tests
args: data.txt
stdout:
eof 0 err 0
first line
second line
23 characters, eof 1 err 0
read again: -1
different slots: 1
read from a write stream: -1
bad mode: 1
one more slot: 1
no free slot: 1
===
args: missing.txt
stdout:
can't open missing.txt
---hint
Например: `struct my_flags { unsigned is_read : 1; unsigned is_write : 1; … };` и поле `struct my_flags flag;` в `MY_FILE`.
---hint
Начальное значение вложенной структуры пишется в своих фигурных скобках: `{ 0, NULL, NULL, { 1, 0, 0, 0, 0 }, 0 }`.
---hint
Слот мог использоваться раньше, поэтому `my_fopen` должна задать **каждое** поле флагов.
````

````task
id: kr-ex-8-3
title: Упражнение 8-3. putc, flushbuf, fflush, fclose
---
Допишите в нашу библиотеку вывод: функции `my_flushbuf(c, fp)`, `my_fflush(fp)` и `my_fclose(fp)`. Макрос `my_putc` уже есть: он кладёт символ в буфер, а когда буфер полон (или его ещё нет), вызывает `my_flushbuf`.

- `my_flushbuf(c, fp)`: для потока, не открытого на запись, вернуть `MY_EOF`. Если буфера нет, выделить его (`MY_BUFSIZ` байт или 1 байт для `FL_UNBUF`). Если в буфере что-то есть, записать это через `write`. Затем положить `c` в буфер и вернуть `c` как `unsigned char`. Для небуферизованного потока символ записывается сразу.
- `my_fflush(fp)`: записать содержимое буфера потока, открытого на запись. Вернуть 0 или `MY_EOF` при ошибке.
- `my_fclose(fp)`: сбросить буфер, освободить его, закрыть дескриптор и пометить слот свободным (`flag = 0`).

Проверочная программа пишет текст в файл через `my_putc` (буфер 8 байт), проверяет `my_fflush`, закрывает файл и читает его обратно.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 20

typedef struct my_iobuf {
    int cnt;
    char *ptr;
    char *base;
    int flag;
    int fd;
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);
int my_flushbuf(int c, MY_FILE *fp);

#define my_getc(p) (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))
#define my_putc(x, p) (--(p)->cnt >= 0 ? (unsigned char) (*(p)->ptr++ = (char)(x)) : my_flushbuf((x), p))

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r' && *mode != 'w' && *mode != 'a')
        return NULL;
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;
    if (fp >= my_iob + MY_OPEN_MAX)
        return NULL;
    if (*mode == 'w')
        fd = creat(name, 0666);
    else if (*mode == 'a') {
        if ((fd = open(name, O_WRONLY, 0)) == -1)
            fd = creat(name, 0666);
        lseek(fd, 0L, 2);
    } else
        fd = open(name, O_RDONLY, 0);
    if (fd == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = (*mode == 'r') ? FL_READ : FL_WRITE;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

int my_flushbuf(int c, MY_FILE *fp)
{

}

int my_fflush(MY_FILE *fp)
{

}

int my_fclose(MY_FILE *fp)
{

}

/* file_size: how many bytes are really on "disk" right now */
long file_size(const char *name)
{
    int fd = open(name, O_RDONLY, 0);
    long size = fd == -1 ? -1 : lseek(fd, 0L, 2);
    if (fd != -1)
        close(fd);
    return size;
}

int main(void)
{
    const char *text = "Buffered output is written in blocks.\n";
    MY_FILE *out = my_fopen("out.txt", "w");
    int c;

    for (const char *p = text; *p; p++)
        my_putc(*p, out);
    printf("before fflush: %ld bytes on disk\n", file_size("out.txt"));
    my_fflush(out);
    printf("after fflush: %ld bytes on disk\n", file_size("out.txt"));
    my_putc('!', out);
    my_putc('\n', out);
    printf("fclose: %d\n", my_fclose(out));
    printf("slot free again: %d\n", my_fopen("out.txt", "r") == out);

    MY_FILE *in = out;
    while ((c = my_getc(in)) != MY_EOF)
        putchar(c);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 20

typedef struct my_iobuf {
    int cnt;
    char *ptr;
    char *base;
    int flag;
    int fd;
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);
int my_flushbuf(int c, MY_FILE *fp);

#define my_getc(p) (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))
#define my_putc(x, p) (--(p)->cnt >= 0 ? (unsigned char) (*(p)->ptr++ = (char)(x)) : my_flushbuf((x), p))

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r' && *mode != 'w' && *mode != 'a')
        return NULL;
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;
    if (fp >= my_iob + MY_OPEN_MAX)
        return NULL;
    if (*mode == 'w')
        fd = creat(name, 0666);
    else if (*mode == 'a') {
        if ((fd = open(name, O_WRONLY, 0)) == -1)
            fd = creat(name, 0666);
        lseek(fd, 0L, 2);
    } else
        fd = open(name, O_RDONLY, 0);
    if (fd == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = (*mode == 'r') ? FL_READ : FL_WRITE;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

/* my_flushbuf: write out the buffer, then store c; return c or MY_EOF */
int my_flushbuf(int c, MY_FILE *fp)
{
    int bufsize;
    unsigned char uc = (unsigned char) c;

    if ((fp->flag & (FL_WRITE | FL_ERR)) != FL_WRITE)
        return MY_EOF;
    if (fp->flag & FL_UNBUF) {                  /* unbuffered: write at once */
        fp->cnt = 0;
        if (write(fp->fd, &uc, 1) != 1) {
            fp->flag |= FL_ERR;
            return MY_EOF;
        }
        return uc;
    }
    bufsize = MY_BUFSIZ;
    if (fp->base == NULL) {                     /* no buffer yet */
        if ((fp->base = malloc(bufsize)) == NULL) {
            fp->flag |= FL_ERR;
            return MY_EOF;
        }
    } else {                                    /* buffer is full: write it */
        int n = (int)(fp->ptr - fp->base);
        if (write(fp->fd, fp->base, n) != n) {
            fp->flag |= FL_ERR;
            return MY_EOF;
        }
    }
    fp->ptr = fp->base;
    *fp->ptr++ = (char) uc;
    fp->cnt = bufsize - 1;
    return uc;
}

/* my_fflush: write out any buffered output */
int my_fflush(MY_FILE *fp)
{
    if ((fp->flag & FL_WRITE) == 0 || fp->base == NULL)
        return 0;
    int n = (int)(fp->ptr - fp->base);
    if (n > 0 && write(fp->fd, fp->base, n) != n) {
        fp->flag |= FL_ERR;
        return MY_EOF;
    }
    fp->ptr = fp->base;
    fp->cnt = MY_BUFSIZ;
    return 0;
}

/* my_fclose: flush, free the buffer, close the file */
int my_fclose(MY_FILE *fp)
{
    int r = my_fflush(fp);

    free(fp->base);
    if (close(fp->fd) == -1)
        r = MY_EOF;
    fp->base = fp->ptr = NULL;
    fp->cnt = 0;
    fp->flag = 0;
    return r;
}

/* file_size: how many bytes are really on "disk" right now */
long file_size(const char *name)
{
    int fd = open(name, O_RDONLY, 0);
    long size = fd == -1 ? -1 : lseek(fd, 0L, 2);
    if (fd != -1)
        close(fd);
    return size;
}

int main(void)
{
    const char *text = "Buffered output is written in blocks.\n";
    MY_FILE *out = my_fopen("out.txt", "w");
    int c;

    for (const char *p = text; *p; p++)
        my_putc(*p, out);
    printf("before fflush: %ld bytes on disk\n", file_size("out.txt"));
    my_fflush(out);
    printf("after fflush: %ld bytes on disk\n", file_size("out.txt"));
    my_putc('!', out);
    my_putc('\n', out);
    printf("fclose: %d\n", my_fclose(out));
    printf("slot free again: %d\n", my_fopen("out.txt", "r") == out);

    MY_FILE *in = out;
    while ((c = my_getc(in)) != MY_EOF)
        putchar(c);
    return 0;
}
---tests
stdout:
before fflush: 32 bytes on disk
after fflush: 38 bytes on disk
fclose: 0
slot free again: 1
Buffered output is written in blocks.
!
---hint
Число символов в буфере — `fp->ptr - fp->base`. Когда буфер полон, `my_putc` уже уменьшила `cnt` до −1 и вызвала `my_flushbuf`. Поэтому после записи буфера нужно положить туда `c` и выставить `cnt = MY_BUFSIZ - 1`.
---hint
Первый вызов `my_flushbuf` для нового потока (`base == NULL`) ничего не пишет: он только выделяет буфер.
````

````task
id: kr-ex-8-4
title: Упражнение 8-4. fseek
---
Напишите `my_fseek(fp, offset, origin)` для нашей библиотеки. Это аналог `fseek` из стандартной библиотеки, `origin` — `SEEK_SET`, `SEEK_CUR` или `SEEK_END`. Возвращайте 0 при успехе и −1 при ошибке.

Главная тонкость — **буфер**:

- в потоке на чтение часть символов уже прочитана из файла в буфер, но ещё не выдана программе. Позиция дескриптора опережает позицию программы на `fp->cnt` символов. Учтите это для `SEEK_CUR` и сбросьте буфер (`cnt = 0`). Признак конца файла тоже нужно снять;
- в потоке на запись сначала запишите содержимое буфера.

Проверочная программа читает файл `digits.txt` (`0123456789` и перевод строки) с переходами.
---file digits.txt
0123456789
---starter
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 20

typedef struct my_iobuf {
    int cnt;
    char *ptr;
    char *base;
    int flag;
    int fd;
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);

#define my_getc(p) (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r')
        return NULL;                /* this version can only read */
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;
    if (fp >= my_iob + MY_OPEN_MAX || (fd = open(name, O_RDONLY, 0)) == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = FL_READ;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

int my_fseek(MY_FILE *fp, long offset, int origin)
{

}

int main(void)
{
    MY_FILE *fp = my_fopen("digits.txt", "r");

    printf("%c", my_getc(fp));
    printf("%c", my_getc(fp));
    printf("%c\n", my_getc(fp));                    /* 012 */
    my_fseek(fp, 2L, SEEK_CUR);
    printf("after +2: %c\n", my_getc(fp));          /* 5 */
    my_fseek(fp, -3L, SEEK_END);
    printf("3 from the end: %c\n", my_getc(fp));    /* 8 */
    while (my_getc(fp) != MY_EOF)
        ;
    printf("at EOF: %d\n", (fp->flag & FL_EOF) != 0);
    my_fseek(fp, 0L, SEEK_SET);
    printf("rewind: %c, EOF flag %d\n", my_getc(fp), (fp->flag & FL_EOF) != 0);
    printf("bad origin: %d\n", my_fseek(fp, 0L, 7));
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>

#define MY_EOF      (-1)
#define MY_BUFSIZ   8
#define MY_OPEN_MAX 20

typedef struct my_iobuf {
    int cnt;
    char *ptr;
    char *base;
    int flag;
    int fd;
} MY_FILE;

enum { FL_READ = 01, FL_WRITE = 02, FL_UNBUF = 04, FL_EOF = 010, FL_ERR = 020 };

MY_FILE my_iob[MY_OPEN_MAX] = {
    { 0, NULL, NULL, FL_READ, 0 },
    { 0, NULL, NULL, FL_WRITE, 1 },
    { 0, NULL, NULL, FL_WRITE | FL_UNBUF, 2 }
};

int my_fillbuf(MY_FILE *fp);

#define my_getc(p) (--(p)->cnt >= 0 ? (unsigned char) *(p)->ptr++ : my_fillbuf(p))

MY_FILE *my_fopen(const char *name, const char *mode)
{
    MY_FILE *fp;
    int fd;

    if (*mode != 'r')
        return NULL;                /* this version can only read */
    for (fp = my_iob; fp < my_iob + MY_OPEN_MAX; fp++)
        if ((fp->flag & (FL_READ | FL_WRITE)) == 0)
            break;
    if (fp >= my_iob + MY_OPEN_MAX || (fd = open(name, O_RDONLY, 0)) == -1)
        return NULL;
    fp->fd = fd;
    fp->cnt = 0;
    fp->base = NULL;
    fp->flag = FL_READ;
    return fp;
}

int my_fillbuf(MY_FILE *fp)
{
    int bufsize;

    if ((fp->flag & (FL_READ | FL_EOF | FL_ERR)) != FL_READ)
        return MY_EOF;
    bufsize = (fp->flag & FL_UNBUF) ? 1 : MY_BUFSIZ;
    if (fp->base == NULL)
        if ((fp->base = malloc(bufsize)) == NULL)
            return MY_EOF;
    fp->ptr = fp->base;
    fp->cnt = read(fp->fd, fp->ptr, bufsize);
    if (--fp->cnt < 0) {
        if (fp->cnt == -1)
            fp->flag |= FL_EOF;
        else
            fp->flag |= FL_ERR;
        fp->cnt = 0;
        return MY_EOF;
    }
    return (unsigned char) *fp->ptr++;
}

/* my_fseek: set the file position; 0 on success, -1 on error */
int my_fseek(MY_FILE *fp, long offset, int origin)
{
    if (origin != SEEK_SET && origin != SEEK_CUR && origin != SEEK_END)
        return -1;
    if (fp->flag & FL_READ) {
        if (origin == SEEK_CUR)
            offset -= fp->cnt;      /* these characters were read ahead */
        fp->cnt = 0;                /* discard the buffer */
        fp->ptr = fp->base;
    } else if ((fp->flag & FL_WRITE) && fp->base != NULL) {
        int n = (int)(fp->ptr - fp->base);
        if (n > 0 && write(fp->fd, fp->base, n) != n)
            return -1;
        fp->ptr = fp->base;
        fp->cnt = MY_BUFSIZ;
    }
    if (lseek(fp->fd, offset, origin) < 0)
        return -1;
    fp->flag &= ~(FL_EOF | FL_ERR);
    return 0;
}

int main(void)
{
    MY_FILE *fp = my_fopen("digits.txt", "r");

    printf("%c", my_getc(fp));
    printf("%c", my_getc(fp));
    printf("%c\n", my_getc(fp));                    /* 012 */
    my_fseek(fp, 2L, SEEK_CUR);
    printf("after +2: %c\n", my_getc(fp));          /* 5 */
    my_fseek(fp, -3L, SEEK_END);
    printf("3 from the end: %c\n", my_getc(fp));    /* 8 */
    while (my_getc(fp) != MY_EOF)
        ;
    printf("at EOF: %d\n", (fp->flag & FL_EOF) != 0);
    my_fseek(fp, 0L, SEEK_SET);
    printf("rewind: %c, EOF flag %d\n", my_getc(fp), (fp->flag & FL_EOF) != 0);
    printf("bad origin: %d\n", my_fseek(fp, 0L, 7));
    return 0;
}
---tests
stdout:
012
after +2: 5
3 from the end: 8
at EOF: 1
rewind: 0, EOF flag 0
bad origin: -1
---hint
После первых трёх `my_getc` дескриптор уже прочитал 8 символов, а программа получила 3. Значит, «текущая позиция» программы — позиция дескриптора минус `fp->cnt`. Для `SEEK_CUR` вычтите `cnt` из `offset`.
---hint
Не забудьте снять `FL_EOF`, иначе после перехода `my_fillbuf` сразу вернёт `MY_EOF`.
````
