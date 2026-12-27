---
id: stdio
title: <stdio.h>
group: Input and output
summary: Ввод и вывод: консоль, файлы, форматирование чисел и строк. Самый используемый заголовок библиотеки.
---

Все функции работают с **потоками** — объектами типа `FILE`. Три потока открыты до начала `main`: `stdin` (ввод, обычно клавиатура), `stdout` (вывод, экран) и `stderr` (сообщения об ошибках, тоже экран, но без буфера). Файл открывает `fopen`, закрывает `fclose`.

Потоки бывают текстовыми и двоичными. В текстовом потоке Windows превращает `\n` в пару байтов `\r\n` при записи и обратно при чтении; в двоичном (режим с буквой `b`) байты идут как есть.

Константы заголовка: `EOF` (отрицательное `int`, «конец файла или ошибка»), `BUFSIZ` (размер буфера по умолчанию), `FOPEN_MAX`, `FILENAME_MAX`, `SEEK_SET`, `SEEK_CUR`, `SEEK_END`. Типы: `FILE`, `fpos_t`, `size_t`.

## printf, fprintf, sprintf, snprintf — форматированный вывод

```c norun
int printf(const char *format, ...);
int fprintf(FILE *stream, const char *format, ...);
int sprintf(char *s, const char *format, ...);
int snprintf(char *s, size_t n, const char *format, ...);
```

Печатают аргументы по строке формата: обычные символы выводятся как есть, а каждая **спецификация** `%…` берёт следующий аргумент и превращает его в текст (подробно — в статье [формат printf](#/ref/stdio/printf-format)). `printf` пишет в `stdout`, `fprintf` — в указанный поток, `sprintf` и `snprintf` — в массив символов и дописывают `'\0'`.

**Возвращают** число выведенных символов (без `'\0'`) или отрицательное число при ошибке. `snprintf` записывает не больше `n - 1` символов и `'\0'`, но возвращает длину, которая получилась бы без ограничения, — так можно узнать, хватило ли буфера.

```c
#include <stdio.h>

int main(void) {
    char buf[8];
    int n = printf("%s has %d items\n", "cart", 3);
    printf("printf returned %d\n", n);

    int need = snprintf(buf, sizeof buf, "%d-%d", 12345, 678);
    printf("buf=\"%s\" need=%d fits=%s\n", buf, need, need < (int)sizeof buf ? "yes" : "no");

    fprintf(stderr, "this goes to stderr\n");
    return 0;
}
```

> [!WARNING]
> `sprintf` не знает размера массива и пишет за его конец, если текст длиннее. Пишите `snprintf`. Строку от пользователя никогда не передавайте как формат: `printf(s)` выполнит спецификации `%` внутри неё. Правильно — `printf("%s", s)`. Особенно опасна спецификация `%n`: она ничего не печатает, а **записывает** число уже выведенных символов по адресу из аргумента.

## Формат printf — спецификации %d, %s, %f и другие {#printf-format}

Спецификация устроена так: `%[флаги][ширина][.точность][размер]преобразование`.

| Преобразование | Аргумент | Вывод |
|---|---|---|
| `d`, `i` | `int` | десятичное со знаком |
| `u`, `o`, `x`, `X` | `unsigned` | десятичное, восьмеричное, шестнадцатеричное |
| `c` | `int` | один символ |
| `s` | `char *` | строка до `'\0'` |
| `f`, `F` | `double` | `123.456000` |
| `e`, `E` | `double` | `1.234560e+02` |
| `g`, `G` | `double` | короче из `f` и `e`, без лишних нулей |
| `a`, `A` | `double` | шестнадцатеричная запись (C99) |
| `p` | `void *` | адрес |
| `%` | — | знак `%` |

**Флаги:** `-` прижать влево; `+` всегда печатать знак; пробел — пробел вместо `+`; `0` дополнять нулями; `#` альтернативная форма (`0x` для `x`, точка всегда для `f`).
**Ширина** — наименьшее число символов; `*` берёт её из аргумента. **Точность**: для `f` и `e` — цифры после точки, для `g` — значащие цифры, для `s` — наибольшая длина, для целых — наименьшее число цифр.
**Размер:** `hh` (`char`), `h` (`short`), `l` (`long`), `ll` (`long long`), `z` (`size_t`), `j` (`intmax_t`), `t` (`ptrdiff_t`), `L` (`long double`).

```c
#include <stdio.h>

int main(void) {
    printf("[%5d] [%-5d] [%05d] [%+d]\n", 42, 42, 42, 42);
    printf("[%x] [%X] [%#x] [%o]\n", 255, 255, 255, 8);
    printf("[%.2f] [%8.3f] [%e] [%g] [%g]\n", 3.14159, 2.5, 1234.5, 0.0001, 100000000.0);
    printf("[%s] [%.3s] [%10s] [%-10s]\n", "text", "abcdef", "right", "left");
    printf("[%*d] [%.*f]\n", 6, 7, 1, 2.25);
    printf("[%c%c] [%%] [%ld]\n", 'O', 'K', 123456789L);
    return 0;
}
```

> [!NOTE]
> Тип аргумента должен совпадать со спецификацией: `printf("%d", 2.5)` или `%f` для `int` — неопределённое поведение, `gcc -Wall` об этом предупреждает. `float` при передаче в `printf` сам превращается в `double`, поэтому для обоих пишут `%f`. А вот в `scanf` `%f` — это `float *`, а `%lf` — `double *`.
>
> `%zu` для `size_t` есть в C99, но gcc из MinGW, на котором проверяется учебник, предупреждает о нём. В примерах учебника размер печатается как `%u` с приведением `(unsigned)`.

## vprintf, vfprintf, vsprintf, vsnprintf — вывод со списком va_list

```c norun
int vprintf(const char *format, va_list ap);
int vfprintf(FILE *stream, const char *format, va_list ap);
int vsprintf(char *s, const char *format, va_list ap);
int vsnprintf(char *s, size_t n, const char *format, va_list ap);
```

То же, что `printf` и его родственники, но аргументы приходят не списком через запятую, а в виде `va_list` из [`<stdarg.h>`](#/ref/stdarg). Нужны, чтобы написать свою функцию с переменным числом аргументов, которая передаёт их дальше в форматирование: журнал, сообщение об ошибке.

```c
#include <stdarg.h>
#include <stdio.h>

/* Prints "[level] message" using printf-style arguments. */
static void log_msg(const char *level, const char *fmt, ...) {
    va_list ap;
    printf("[%s] ", level);
    va_start(ap, fmt);
    vprintf(fmt, ap);
    va_end(ap);
    printf("\n");
}

int main(void) {
    log_msg("info", "started, %d workers", 4);
    log_msg("warn", "disk %s is %.1f%% full", "C:", 93.5);
    return 0;
}
```

## scanf, fscanf, sscanf — форматированный ввод

```c norun
int scanf(const char *format, ...);
int fscanf(FILE *stream, const char *format, ...);
int sscanf(const char *s, const char *format, ...);
```

Читают текст и по спецификациям формата записывают значения **по адресам** аргументов: `scanf("%d", &x)`. `scanf` читает из `stdin`, `fscanf` — из потока, `sscanf` — из строки.

**Возвращают** число успешно заполненных переменных. Если ввод кончился раньше первого преобразования — `EOF`. Проверка результата обязательна: при `0` переменная не изменилась, а неподходящие символы остались во вводе.

Спецификации те же, что в `printf`, с отличиями: `%d` ждёт `int *`, `%f` — `float *`, `%lf` — `double *`, `%s` читает слово до пробела в массив `char`, `%c` читает один символ **без** пропуска пробелов, `%[abc]` — набор символов, `%[^\n]` — всё до конца строки, `*` (`%*d`) — прочитать и не сохранять. Пробел в формате пропускает любые пробельные символы, включая переводы строки.

```c stdin="12 3.5 apple\n2026-11-26\n"
#include <stdio.h>

int main(void) {
    int n, y, m, d;
    double price;
    char word[16];

    int got = scanf("%d %lf %15s", &n, &price, word);
    printf("got %d: n=%d price=%.2f word=%s\n", got, n, price, word);

    if (scanf("%d-%d-%d", &y, &m, &d) == 3)
        printf("date: %02d.%02d.%d\n", d, m, y);

    got = sscanf("x=10 y=oops", "x=%d y=%d", &n, &m);
    printf("sscanf got %d, n=%d\n", got, n);
    return 0;
}
```

> [!WARNING]
> `%s` без ширины пишет за конец массива, если слово длиннее. Всегда указывайте ширину на единицу меньше размера: `char w[16]` — `%15s`. Надёжнее читать строку целиком через [`fgets`](#/ref/stdio/fgets) и разбирать её `sscanf` или [`strtol`](#/ref/stdlib/strtol).

## vscanf, vfscanf, vsscanf — ввод со списком va_list

```c norun
int vscanf(const char *format, va_list ap);                    /* C99 */
int vfscanf(FILE *stream, const char *format, va_list ap);
int vsscanf(const char *s, const char *format, va_list ap);
```

То же, что `scanf`, `fscanf` и `sscanf`, но адреса переменных приходят в виде `va_list` из [`<stdarg.h>`](#/ref/stdarg). Нужны для своей функции чтения поверх `scanf`, например с проверкой числа полей. **Возвращают** то же, что `scanf`. В браузерной машине учебника их нет.

```c norun
#include <stdarg.h>
#include <stdio.h>

/* Like sscanf, but reports whether all the expected fields were read. */
static int parse_exact(const char *s, int fields, const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    int got = vsscanf(s, fmt, ap);
    va_end(ap);
    return got == fields;
}

int main(void) {
    int x, y;
    printf("%d\n", parse_exact("10;20", 2, "%d;%d", &x, &y));
    printf("%d\n", parse_exact("10;", 2, "%d;%d", &x, &y));
    return 0;
}
```

## putchar, putc, fputc — вывод одного символа

```c norun
int putchar(int c);
int putc(int c, FILE *stream);
int fputc(int c, FILE *stream);
```

Выводят символ `c` (преобразованный в `unsigned char`). `putchar(c)` — то же, что `putc(c, stdout)`. `putc` может быть макросом и вычислять аргумент `stream` дважды, `fputc` — всегда функция. **Возвращают** выведенный символ или `EOF` при ошибке.

```c
#include <stdio.h>

int main(void) {
    for (char c = 'a'; c <= 'e'; c++)
        putchar(c);
    putchar('\n');
    fputc('!', stdout);
    putc('\n', stdout);
    return 0;
}
```

## getchar, getc, fgetc — чтение одного символа

```c norun
int getchar(void);
int getc(FILE *stream);
int fgetc(FILE *stream);
```

Читают следующий символ как `unsigned char`, превращённый в `int`, или возвращают `EOF`, если ввод кончился или случилась ошибка. `getchar()` — то же, что `getc(stdin)`.

Результат храните в `int`, а не в `char`: иначе `EOF` (обычно `-1`) не отличить от символа с кодом 255, а при беззнаковом `char` цикл никогда не кончится.

```c stdin="Hello, World 42\n"
#include <ctype.h>
#include <stdio.h>

int main(void) {
    int c, letters = 0, digits = 0, lines = 0;
    while ((c = getchar()) != EOF) {
        if (isalpha(c)) letters++;
        else if (isdigit(c)) digits++;
        else if (c == '\n') lines++;
    }
    printf("letters=%d digits=%d lines=%d\n", letters, digits, lines);
    return 0;
}
```

## ungetc — вернуть символ во ввод

```c norun
int ungetc(int c, FILE *stream);
```

Кладёт символ `c` обратно в поток: следующее чтение вернёт его первым. Гарантированно возвращается **один** символ; `ungetc(EOF, …)` ничего не делает. **Возвращает** `c` или `EOF` при неудаче. Удобно, когда нужно «подсмотреть» следующий символ: прочитали цифру — вернули и прочитали всё число через `scanf`.

```c stdin="  123abc"
#include <ctype.h>
#include <stdio.h>

int main(void) {
    int c;
    while ((c = getchar()) == ' ')
        ;                           /* skip spaces */
    if (isdigit(c)) {
        int value;
        ungetc(c, stdin);           /* give the digit back to scanf */
        scanf("%d", &value);
        printf("number %d, next char '%c'\n", value, getchar());
    }
    return 0;
}
```

## puts, fputs — вывод строки

```c norun
int puts(const char *s);
int fputs(const char *s, FILE *stream);
```

`puts` выводит строку в `stdout` **и добавляет** `'\n'`. `fputs` выводит строку в поток **без** перевода строки. Обе **возвращают** неотрицательное число при успехе и `EOF` при ошибке. Это быстрее и безопаснее `printf`, когда форматировать нечего.

```c
#include <stdio.h>

int main(void) {
    puts("first line");
    fputs("no newline, ", stdout);
    fputs("so this continues it\n", stdout);
    return 0;
}
```

## fgets, gets — чтение строки {#fgets}

```c norun
char *fgets(char *s, int n, FILE *stream);
```

Читает символы в массив `s`, пока не прочитает `'\n'`, не кончится ввод или не наберётся `n - 1` символов; дописывает `'\0'`. **Перевод строки остаётся в массиве**, если поместился. **Возвращает** `s` или `NULL`, если ничего не прочитано (конец ввода) или случилась ошибка.

Если строка длиннее буфера, остаток прочитает следующий вызов. Признак «строка поместилась целиком» — в конце есть `'\n'`.

`gets` (чтение строки без размера буфера) удалена из языка в C11: её нельзя использовать безопасно.

```c stdin="short\na rather long line of text\n"
#include <stdio.h>
#include <string.h>

int main(void) {
    char line[12];
    while (fgets(line, sizeof line, stdin) != NULL) {
        size_t len = strlen(line);
        int whole = len > 0 && line[len - 1] == '\n';
        line[strcspn(line, "\n")] = '\0';      /* cut the newline off */
        printf("[%s]%s\n", line, whole ? "" : " (continues)");
    }
    return 0;
}
```

## fopen, fclose — открыть и закрыть файл

```c norun
FILE *fopen(const char *filename, const char *mode);
int fclose(FILE *stream);
```

`fopen` открывает файл и **возвращает** указатель на поток или `NULL`, если открыть не удалось (нет файла, нет прав). Причину сообщит [`perror`](#/ref/stdio/perror). `fclose` дописывает буфер, закрывает файл и **возвращает** `0` или `EOF` при ошибке.

| Режим | Что делает | Нет файла | Файл есть |
|---|---|---|---|
| `"r"` | чтение | ошибка | читается с начала |
| `"w"` | запись | создаётся | **стирается** |
| `"a"` | дозапись в конец | создаётся | пишется в конец |
| `"r+"` | чтение и запись | ошибка | с начала |
| `"w+"` | чтение и запись | создаётся | стирается |
| `"a+"` | чтение и дозапись | создаётся | запись в конец |

Буква `b` (`"rb"`, `"wb"`) открывает двоичный поток. C11 добавил `x` (`"wx"`): ошибка, если файл уже существует.

```c
#include <stdio.h>

int main(void) {
    FILE *f = fopen("notes.txt", "w");
    if (f == NULL) {
        perror("notes.txt");
        return 1;
    }
    fprintf(f, "line %d\n", 1);
    fprintf(f, "line %d\n", 2);
    fclose(f);

    f = fopen("notes.txt", "r");
    if (f == NULL) { perror("notes.txt"); return 1; }
    char buf[32];
    while (fgets(buf, sizeof buf, f))
        printf("read: %s", buf);
    fclose(f);

    if (fopen("no-such-file.txt", "r") == NULL)
        printf("no-such-file.txt: cannot open\n");
    remove("notes.txt");
    return 0;
}
```

> [!TIP]
> В потоке, открытом с `+`, при смене направления нужен промежуточный вызов, иначе поведение не определено. После записи перед чтением — `fflush`, `fseek`, `fsetpos` или `rewind`; после чтения перед записью — `fseek`, `fsetpos` или `rewind` (`fflush` здесь не годится).

## freopen — открыть другой файл в том же потоке

```c norun
FILE *freopen(const char *filename, const char *mode, FILE *stream);
```

Закрывает файл, связанный с потоком `stream`, и открывает на его месте `filename`. **Возвращает** `stream` или `NULL` при ошибке (старый файл к этому моменту уже закрыт). Обычное применение — направить `stdout` или `stderr` в файл, не меняя вызовов `printf`. Вернуть консоль обратно переносимо нельзя. В браузерной машине учебника этой функции нет.

```c norun
#include <stdio.h>

int main(void) {
    if (freopen("log.txt", "w", stdout) == NULL) {
        perror("log.txt");
        return 1;
    }
    printf("this line goes to log.txt\n");
    return 0;
}
```

## fflush — вытолкнуть буфер

```c norun
int fflush(FILE *stream);
```

Записывает накопленные в буфере потока данные в файл или на экран. `fflush(NULL)` делает это для всех потоков вывода. **Возвращает** `0` или `EOF` при ошибке. Нужна, когда вывод должен появиться сразу: приглашение к вводу без `'\n'`, запись перед долгими вычислениями или перед аварийным завершением.

`fflush(stdin)` в стандарте не определён: в Windows он очищает ввод, в других системах — нет. Не полагайтесь на него.

```c stdin="Ann\n"
#include <stdio.h>

int main(void) {
    char name[20];
    printf("Your name: ");
    fflush(stdout);                 /* show the prompt before waiting for input */
    if (scanf("%19s", name) == 1)
        printf("Hello, %s!\n", name);
    return 0;
}
```

## feof, ferror, clearerr — состояние потока

```c norun
int feof(FILE *stream);
int ferror(FILE *stream);
void clearerr(FILE *stream);
```

У каждого потока есть два флага. **Конец файла** ставится, когда чтение упёрлось в конец; `feof` возвращает не ноль, если он поднят. **Ошибка** ставится при сбое чтения или записи; её проверяет `ferror`. `clearerr` сбрасывает оба.

Частая ошибка — цикл `while (!feof(f))`: флаг поднимается только **после** неудачного чтения, поэтому последняя строка обрабатывается дважды. Проверяйте результат самой функции чтения, а `feof` и `ferror` спрашивайте потом, чтобы узнать причину остановки.

```c stdin="10 20 30"
#include <stdio.h>

int main(void) {
    int x, sum = 0;
    while (scanf("%d", &x) == 1)
        sum += x;
    printf("sum=%d\n", sum);
    if (feof(stdin)) printf("stopped: end of input\n");
    else if (ferror(stdin)) printf("stopped: read error\n");
    else printf("stopped: not a number\n");
    return 0;
}
```

## perror — сообщение об ошибке по errno

```c norun
void perror(const char *s);
```

Печатает в `stderr` строку `s`, двоеточие и текст ошибки, записанной в [`errno`](#/ref/errno/errno) последней неудачной функцией: `data.txt: No such file or directory`. Вызывайте сразу после сбоя, пока `errno` не перезаписала другая функция. Текст той же ошибки в виде строки даёт [`strerror`](#/ref/string/strerror).

```c
#include <errno.h>
#include <stdio.h>

int main(void) {
    FILE *f = fopen("missing.txt", "r");
    if (f == NULL) {
        perror("missing.txt");                 /* to stderr */
        printf("errno is ENOENT: %s\n", errno == ENOENT ? "yes" : "no");
    }
    return 0;
}
```

## fread, fwrite — двоичный ввод и вывод

```c norun
size_t fread(void *ptr, size_t size, size_t count, FILE *stream);
size_t fwrite(const void *ptr, size_t size, size_t count, FILE *stream);
```

Копируют `count` элементов по `size` байтов между памятью и потоком без всякого преобразования. **Возвращают** число **целых элементов**, которые удалось прочитать или записать: меньше `count` означает конец файла или ошибку.

Так сохраняют массивы и структуры. Файл получится непереносимым: порядок байтов, размеры типов и выравнивание полей зависят от компилятора и процессора.

```c
#include <stdio.h>

struct point { int x, y; };

int main(void) {
    struct point out[3] = { {1, 2}, {3, 4}, {5, 6} }, in[5];
    FILE *f = fopen("points.bin", "wb");
    if (!f) { perror("points.bin"); return 1; }
    size_t w = fwrite(out, sizeof out[0], 3, f);
    fclose(f);

    f = fopen("points.bin", "rb");
    if (!f) { perror("points.bin"); return 1; }
    size_t r = fread(in, sizeof in[0], 5, f);   /* ask for 5, only 3 are there */
    fclose(f);
    printf("wrote %u, read %u\n", (unsigned)w, (unsigned)r);
    for (size_t i = 0; i < r; i++)
        printf("(%d, %d)\n", in[i].x, in[i].y);
    remove("points.bin");
    return 0;
}
```

## fseek, ftell, rewind — позиция в файле

```c norun
int fseek(FILE *stream, long offset, int whence);
long ftell(FILE *stream);
void rewind(FILE *stream);
```

`fseek` переносит позицию чтения и записи: на `offset` байтов от начала (`SEEK_SET`), от текущего места (`SEEK_CUR`) или от конца (`SEEK_END`). **Возвращает** `0` или не ноль при ошибке. `ftell` **возвращает** текущую позицию или `-1L`. `rewind(f)` — это `fseek(f, 0, SEEK_SET)` плюс сброс флага ошибки.

Для двоичных потоков позиция — это номер байта. Для текстовых стандарт гарантирует только переход на `0` или на значение, ранее полученное от `ftell`.

```c
#include <stdio.h>

int main(void) {
    FILE *f = fopen("abc.bin", "w+b");
    if (!f) { perror("abc.bin"); return 1; }
    fputs("ABCDEFGHIJ", f);

    fseek(f, 0, SEEK_END);
    printf("size: %ld bytes\n", ftell(f));

    fseek(f, 3, SEEK_SET);
    printf("at 3: %c\n", fgetc(f));
    fseek(f, -2, SEEK_END);
    printf("2 from end: %c\n", fgetc(f));

    rewind(f);
    int first = fgetc(f);        /* separate statements: argument order is unspecified */
    printf("after rewind: %c, position %ld\n", first, ftell(f));
    fclose(f);
    remove("abc.bin");
    return 0;
}
```

## fgetpos, fsetpos — запомнить позицию

```c norun
int fgetpos(FILE *stream, fpos_t *pos);
int fsetpos(FILE *stream, const fpos_t *pos);
```

То же, что `ftell` и `fseek(…, SEEK_SET)`, но позиция хранится в непрозрачном типе `fpos_t`, поэтому работает и для файлов больше, чем помещается в `long`. Обе **возвращают** `0` при успехе.

```c
#include <stdio.h>

int main(void) {
    FILE *f = fopen("pos.txt", "w+");
    if (!f) { perror("pos.txt"); return 1; }
    fputs("first\nsecond\n", f);
    rewind(f);

    char line[16];
    fgets(line, sizeof line, f);
    fpos_t mark;
    fgetpos(f, &mark);                 /* remember the start of line 2 */
    fgets(line, sizeof line, f);
    printf("read: %s", line);
    fsetpos(f, &mark);                 /* go back */
    fgets(line, sizeof line, f);
    printf("again: %s", line);
    fclose(f);
    remove("pos.txt");
    return 0;
}
```

## setvbuf, setbuf — режим буферизации

```c norun
int setvbuf(FILE *stream, char *buf, int mode, size_t size);
void setbuf(FILE *stream, char *buf);
```

Задают буфер потока. Вызывать нужно сразу после открытия, до первого чтения или записи. Режимы: `_IOFBF` — полная буферизация (данные уходят, когда буфер заполнен), `_IOLBF` — построчная (на каждом `'\n'`), `_IONBF` — без буфера. Если `buf` равен `NULL`, буфер выделит библиотека. `setvbuf` **возвращает** `0` при успехе. `setbuf(f, NULL)` выключает буфер, `setbuf(f, buf)` с массивом из `BUFSIZ` байтов включает полную буферизацию.

```c
#include <stdio.h>

int main(void) {
    setvbuf(stdout, NULL, _IONBF, 0);  /* every character goes out at once */
    printf("unbuffered ");
    printf("output\n");
    return 0;
}
```

## remove, rename — удалить и переименовать файл

```c norun
int remove(const char *filename);
int rename(const char *old, const char *new);
```

`remove` удаляет файл, `rename` меняет его имя (или переносит в другую папку того же диска). Обе **возвращают** `0` при успехе и не ноль при ошибке. Если файл с новым именем уже существует, поведение `rename` зависит от системы: в Windows это ошибка, в Linux старый файл заменяется.

```c
#include <stdio.h>

int main(void) {
    FILE *f = fopen("draft.txt", "w");
    if (!f) { perror("draft.txt"); return 1; }
    fputs("text\n", f);
    fclose(f);

    printf("rename: %d\n", rename("draft.txt", "final.txt"));
    printf("open draft: %s\n", fopen("draft.txt", "r") ? "ok" : "NULL");
    printf("remove final: %d\n", remove("final.txt"));
    printf("remove again: %s\n", remove("final.txt") == 0 ? "0" : "error");
    return 0;
}
```

## tmpfile, tmpnam — временные файлы

```c norun
FILE *tmpfile(void);
char *tmpnam(char *s);
```

`tmpfile` создаёт и открывает в режиме `"wb+"` временный файл, который удалится сам при закрытии или завершении программы. **Возвращает** поток или `NULL`. `tmpnam` придумывает имя, которого сейчас нет, но между получением имени и открытием файла его может занять другая программа, поэтому `tmpfile` надёжнее. Массив для `tmpnam` — не короче `L_tmpnam`; разных имён она выдаст не меньше `TMP_MAX`.

```c
#include <stdio.h>

int main(void) {
    FILE *t = tmpfile();
    if (!t) { perror("tmpfile"); return 1; }
    for (int i = 1; i <= 3; i++)
        fprintf(t, "%d ", i * i);
    rewind(t);
    int x, sum = 0;
    while (fscanf(t, "%d", &x) == 1)
        sum += x;
    printf("sum of squares: %d\n", sum);
    fclose(t);                          /* the file disappears */
    return 0;
}
```

## stdin, stdout, stderr, EOF — стандартные потоки и конец файла {#streams}

```c norun
extern FILE *stdin, *stdout, *stderr;
#define EOF (-1)          /* some negative int */
```

`stdin`, `stdout` и `stderr` — потоки, открытые до начала `main`. Их можно передавать в любую функцию, принимающую `FILE *`. Вывод в `stderr` не буферизуется и не смешивается с перенаправленным выводом программы: `prog > out.txt` уводит в файл только `stdout`, а сообщения об ошибках остаются на экране.

`EOF` — отрицательная константа типа `int`, которую функции чтения возвращают в конце ввода или при ошибке. В консоли Windows конец ввода — Ctrl+Z и Enter, в Linux — Ctrl+D.

```c
#include <stdio.h>

int main(void) {
    fprintf(stdout, "normal output\n");
    fprintf(stderr, "error output\n");
    printf("EOF = %d\n", EOF);
    return 0;
}
```
