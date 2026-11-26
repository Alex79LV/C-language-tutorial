---
id: file-errors
title: Ошибки и освобождение ресурсов
summary: errno, perror и strerror, ferror и clearerr, проверка fclose, сообщения в stderr, код завершения, несколько ресурсов в одной функции, очистка через goto, возврат кода ошибки.
sources: Прата, гл. 13 («The int feof(FILE *fp) and int ferror(FILE *fp) Functions»); King, гл. 22.3 («Detecting End-of-File and Error Conditions»), 24.2; Reek «Pointers on C», гл. 15; K&R, разд. 7.6; Preschern «Fluent C» (обработка ошибок)
---

## Что может сломаться

Программа с файлами зависит от внешнего мира: файл удалили, диск заполнился, флешку вынули. Хорошая программа не падает и не молчит: она **сообщает**, что случилось, и освобождает всё, что заняла.

## errno и perror

Многие функции библиотеки при ошибке записывают её номер в переменную `errno` из `<errno.h>`:

```c
#include <stdio.h>
#include <string.h>
#include <errno.h>

int main(void)
{
    FILE *f = fopen("missing.txt", "r");

    if (f == NULL) {
        int e = errno;                          /* save it at once */

        printf("%s\n", strerror(e));
        printf("%d\n", e == ENOENT);
        perror("missing.txt");                  /* goes to stderr */
        return 1;
    }
    fclose(f);
    return 0;
}
```

- `strerror(номер)` — текст ошибки;
- `perror("имя")` — печатает в `stderr`: `имя: текст ошибки`.

`errno` меняет любой следующий вызов библиотеки, поэтому его сохраняют **сразу**. При успехе его не обнуляют: сначала проверяют результат функции и только потом смотрят в `errno`.

## Ошибки чтения и записи

Открытие — не единственное место. `fputs` и `fprintf` вернут отрицательное число, `fputc` — `EOF`. Проверять каждый вызов неудобно, но поток **запоминает** ошибку, и её можно проверить один раз в конце:

```file data.txt
1 2 3
```

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("data.txt", "r");       /* only for reading */

    if (f == NULL) {
        return 1;
    }
    if (fputs("hello", f) == EOF) {
        printf("fputs failed\n");
    }
    printf("error: %d, end: %d\n", ferror(f) != 0, feof(f) != 0);
    clearerr(f);
    while (fgetc(f) != EOF) {
    }
    printf("error: %d, end: %d\n", ferror(f) != 0, feof(f) != 0);
    fclose(f);
    return 0;
}
```

`ferror` и `feof` возвращают «не ноль», а не обязательно 1.

Не забудьте и о **`fclose`**: последние данные записываются именно при закрытии, и диск может переполниться как раз в этот момент. Для файла, открытого на запись, проверяйте `fclose(f) == 0`.

## stderr и код завершения

Сообщения об ошибках — в `stderr`, результат — в `stdout`. Тогда при запуске `prog > result.txt` ошибки останутся на экране, а не в файле с результатом.

`main` возвращает 0 при успехе и не 0 при ошибке (`EXIT_SUCCESS` и `EXIT_FAILURE` из `<stdlib.h>`). Этот код видят другие программы: `make`, например, по нему останавливает сборку.

## Функция возвращает код ошибки

Функция, которая работает с файлом, **не печатает** сообщений. Она возвращает код, а что с ним делать, решает вызывающий:

```c
#include <stdio.h>

typedef enum { LOAD_OK, LOAD_NO_FILE, LOAD_BAD_DATA, LOAD_TOO_MANY } load_result_t;

static load_result_t load(const char *name, int *a, int max, int *count)
{
    FILE *f = fopen(name, "r");
    load_result_t result = LOAD_OK;
    int x, r;

    *count = 0;
    if (f == NULL) {
        return LOAD_NO_FILE;
    }
    while ((r = fscanf(f, "%d", &x)) == 1) {
        if (*count == max) {
            result = LOAD_TOO_MANY;
            break;
        }
        a[*count] = x;
        (*count)++;
    }
    if (r == 0 || ferror(f)) {
        result = LOAD_BAD_DATA;
    }
    fclose(f);                              /* closed on every path */
    return result;
}

int main(void)
{
    static const char *const text[] = { "ok", "no file", "bad data", "too many numbers" };
    int a[10], n;
    load_result_t r;

    r = load("data.txt", a, 10, &n);
    printf("%s, %d numbers\n", text[r], n);
    r = load("data.txt", a, 2, &n);
    printf("%s, %d numbers\n", text[r], n);
    r = load("nothing.txt", a, 10, &n);
    printf("%s, %d numbers\n", text[r], n);
    return 0;
}
```

## Несколько ресурсов

Когда ресурсов два и больше (файл, ещё файл, память), веток становится много, и в какой-нибудь из них забудут `fclose` или `free`. В Си для этого есть приём — **очистка в одном месте**:

```c
#include <stdio.h>
#include <stdlib.h>

static int reverse_bytes(const char *from, const char *to)
{
    FILE *in = NULL, *out = NULL;
    char *buf = NULL;
    size_t n;
    int result = -1;                        /* pessimistic */

    in = fopen(from, "r");
    if (in == NULL) {
        goto cleanup;
    }
    buf = malloc(1000);
    if (buf == NULL) {
        goto cleanup;
    }
    n = fread(buf, 1, 1000, in);
    if (ferror(in)) {
        goto cleanup;
    }
    out = fopen(to, "w");
    if (out == NULL) {
        goto cleanup;
    }
    while (n > 0) {
        n--;
        fputc(buf[n], out);
    }
    result = ferror(out) ? -1 : 0;

cleanup:
    if (out != NULL && fclose(out) != 0) {
        result = -1;
    }
    free(buf);                              /* free(NULL) is fine */
    if (in != NULL) {
        fclose(in);
    }
    return result;
}

int main(void)
{
    printf("%d\n", reverse_bytes("data.txt", "rev.txt"));
    printf("%d\n", reverse_bytes("nothing.txt", "rev2.txt"));
    return 0;
}
```

Указатели начинаются с `NULL`, очистка проверяет каждый. Это один из немногих случаев, когда `goto` считается хорошим стилем; схема — на карте [goto for cleanup](#/flow/goto).

> [!EMBEDDED]
> MISRA C:2012 не запрещает `goto` совсем: правило 15.2 разрешает переход только **вперёд**, а 15.3 — в тот же или внешний блок. Очистка в конце функции обоим правилам удовлетворяет; само применение `goto` — рекомендательное правило 15.1.

```quiz
? Куда печатает `perror`?
+ в `stderr`
- в `stdout`
- в файл

? Когда смотреть в `errno`?
+ сразу после того, как функция сообщила об ошибке
- перед вызовом функции
- в конце программы

? Почему проверяют результат `fclose` у файла на запись?
+ при закрытии записываются последние данные, и это может не получиться
- иначе файл не закроется
- `fclose` возвращает размер файла

? Что значит код завершения 0?
+ успех
- ошибка
- программа ничего не напечатала

? Что делает `free(NULL)`?
+ ничего
- аварийно завершает программу
- освобождает всю память
```

## Практика

````task
id: load-numbers
title: Загрузка с кодом ошибки
---
Напишите функцию `int load(const char *name, int *a, int max)`. Она читает из файла целые числа и возвращает их количество или код ошибки: `ERR_OPEN` (-1) — файл не открылся, `ERR_DATA` (-2) — встретилось не число, `ERR_SIZE` (-3) — чисел больше `max`. Файл закрывается всегда. `main` готов.
---starter
#include <stdio.h>

#define MAX 5
#define ERR_OPEN (-1)
#define ERR_DATA (-2)
#define ERR_SIZE (-3)

int load(const char *name, int *a, int max)
{
    return 0;
}

int main(int argc, char *argv[])
{
    int a[MAX];

    for (int i = 1; i < argc; i++) {
        int n = load(argv[i], a, MAX);

        printf("%s: %d", argv[i], n);
        for (int j = 0; j < n; j++) {
            printf(" [%d]", a[j]);
        }
        printf("\n");
    }
    return 0;
}
---file three.txt
1 -2
3
---file five.txt
1 2 3 4 5
---file six.txt
1 2 3 4 5 6
---file bad.txt
1 two 3
---file empty.txt
---solution
#include <stdio.h>

#define MAX 5
#define ERR_OPEN (-1)
#define ERR_DATA (-2)
#define ERR_SIZE (-3)

int load(const char *name, int *a, int max)
{
    FILE *f = fopen(name, "r");
    int n = 0, x, r;

    if (f == NULL) {
        return ERR_OPEN;
    }
    while ((r = fscanf(f, "%d", &x)) == 1) {
        if (n == max) {
            n = ERR_SIZE;
            break;
        }
        a[n] = x;
        n++;
    }
    if (r == 0) {
        n = ERR_DATA;
    }
    fclose(f);
    return n;
}

int main(int argc, char *argv[])
{
    int a[MAX];

    for (int i = 1; i < argc; i++) {
        int n = load(argv[i], a, MAX);

        printf("%s: %d", argv[i], n);
        for (int j = 0; j < n; j++) {
            printf(" [%d]", a[j]);
        }
        printf("\n");
    }
    return 0;
}
---rules
require /\bfclose\s*\(/ Файл закрывается.
---tests
args: three.txt five.txt six.txt
stdout:
three.txt: 3 [1] [-2] [3]
five.txt: 5 [1] [2] [3] [4] [5]
six.txt: -3
===
args: bad.txt none.txt empty.txt
stdout:
bad.txt: -2
none.txt: -1
empty.txt: 0
---hint
Сохраните результат `fscanf`: 1 — число, 0 — не число, `EOF` — конец файла.
````

````task
id: merge-files
title: Слияние двух файлов
---
Два файла содержат целые числа по возрастанию. Программа `a b out` сливает их в третий файл, тоже по возрастанию, по одному числу в строке. На экран — `N numbers`. Если какой-то файл не открылся, печатается `cannot open ИМЯ`; все открытые файлы должны быть закрыты. Массивы не нужны: в памяти держите по одному числу из каждого файла.
---starter
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc != 4) {
        return 1;
    }

    return 0;
}
---file odd.txt
1 3 5 7
---file even.txt
2 4 4 10 12
---file empty.txt
---solution
#include <stdio.h>

static int merge(FILE *a, FILE *b, FILE *out)
{
    int x, y, n = 0;
    int has_x = fscanf(a, "%d", &x) == 1;
    int has_y = fscanf(b, "%d", &y) == 1;

    while (has_x || has_y) {
        if (has_x && (!has_y || x <= y)) {
            fprintf(out, "%d\n", x);
            has_x = fscanf(a, "%d", &x) == 1;
        } else {
            fprintf(out, "%d\n", y);
            has_y = fscanf(b, "%d", &y) == 1;
        }
        n++;
    }
    return n;
}

int main(int argc, char *argv[])
{
    static const char *const modes[] = { "r", "r", "w" };
    FILE *f[3] = { NULL, NULL, NULL };
    int result = 1;

    if (argc != 4) {
        return 1;
    }
    for (int i = 0; i < 3; i++) {
        f[i] = fopen(argv[i + 1], modes[i]);
        if (f[i] == NULL) {
            printf("cannot open %s\n", argv[i + 1]);
            goto cleanup;
        }
    }
    printf("%d numbers\n", merge(f[0], f[1], f[2]));
    result = 0;

cleanup:
    for (int i = 0; i < 3; i++) {
        if (f[i] != NULL) {
            fclose(f[i]);
        }
    }
    return result;
}
---rules
require /\bfclose\s*\(/ Файлы закрываются.
---tests
args: odd.txt even.txt out.txt
stdout:
9 numbers
outfile: out.txt
1
2
3
4
4
5
7
10
12
===
args: empty.txt odd.txt out.txt
stdout:
4 numbers
outfile: out.txt
1
3
5
7
===
args: odd.txt none.txt out.txt
stdout:
cannot open none.txt
---hint
Храните признаки «число есть»: пока есть хоть одно, пишите меньшее и читайте следующее из того же файла.
````
