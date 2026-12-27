---
id: string
title: <string.h>
group: Strings and characters
summary: Строки, оканчивающиеся нулём (`str…`), и блоки байтов (`mem…`): длина, копирование, сравнение, поиск.
---

Строка в Си — массив `char`, конец которого отмечен символом `'\0'`. Функции `str…` идут по символам до этого нуля, поэтому строка без `'\0'` уводит их за границу массива. Функции `mem…` работают с заданным числом байтов и на нули не смотрят: ими копируют и сравнивают любые данные.

Ни одна функция не проверяет размер приёмника: обеспечить место под результат вместе с `'\0'` должен вызывающий. Если области источника и приёмника перекрываются, поведение всех функций копирования, кроме `memmove`, не определено.

## strlen, strnlen — длина строки

```c norun
size_t strlen(const char *s);
size_t strnlen(const char *s, size_t maxlen);   /* POSIX, C23 */
```

`strlen` **возвращает** число символов до `'\0'`, сам ноль не считается. Каждый вызов проходит строку целиком, поэтому `for (i = 0; i < strlen(s); i++)` для длинных строк медленный: длину лучше вычислить один раз. `strnlen` смотрит не дальше `maxlen` символов — годится для буфера, в котором нуля может не оказаться. Её объявляют POSIX и C23; при `-std=c11` gcc из MinGW её не объявляет.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char word[20] = "hello";
    printf("strlen=%u sizeof=%u\n", (unsigned)strlen(word), (unsigned)sizeof word);
    printf("empty: %u\n", (unsigned)strlen(""));
    return 0;
}
```

## strcpy, strncpy — копирование строки

```c norun
char *strcpy(char *dest, const char *src);
char *strncpy(char *dest, const char *src, size_t n);
```

`strcpy` копирует `src` вместе с `'\0'` в `dest` и **возвращает** `dest`. Места в `dest` должно хватить на `strlen(src) + 1` символов.

`strncpy` копирует ровно `n` символов: короткую строку дополняет нулями до `n`, а длинную обрезает **без** `'\0'` в конце. Поэтому после неё ноль ставят вручную. Для безопасного копирования с обрезкой удобнее `snprintf(dest, size, "%s", src)`.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char a[16], b[6];
    strcpy(a, "copy me");
    printf("a=%s\n", a);

    strncpy(b, "truncated", sizeof b - 1);
    b[sizeof b - 1] = '\0';                /* strncpy did not add it */
    printf("b=%s\n", b);

    snprintf(b, sizeof b, "%s", "also truncated");
    printf("b=%s\n", b);
    return 0;
}
```

## strcat, strncat — дописать строку

```c norun
char *strcat(char *dest, const char *src);
char *strncat(char *dest, const char *src, size_t n);
```

Дописывают `src` в конец строки `dest`, затирая её `'\0'`, и ставят новый ноль. **Возвращают** `dest`. `strncat` берёт из `src` не больше `n` символов и **всегда** дописывает `'\0'`, поэтому места нужно `strlen(dest) + n + 1`. Обе каждый раз ищут конец `dest` с начала: склеивание в цикле многих кусков квадратично по времени.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char path[32] = "C:\\data";
    strcat(path, "\\");
    strcat(path, "report.txt");
    printf("%s\n", path);

    char s[10] = "abc";
    strncat(s, "defghijklmnop", sizeof s - strlen(s) - 1);   /* fill up the rest */
    printf("%s (%u chars)\n", s, (unsigned)strlen(s));
    return 0;
}
```

## strcmp, strncmp — сравнение строк

```c norun
int strcmp(const char *s1, const char *s2);
int strncmp(const char *s1, const char *s2, size_t n);
```

Сравнивают строки посимвольно (как `unsigned char`) до первого различия. **Возвращают** отрицательное число, если `s1` меньше, ноль, если строки равны, и положительное, если больше. Знак важен, величина — нет: сравнивайте с нулём, а не с `-1` и `1`. `strncmp` смотрит не больше `n` символов — так проверяют начало строки.

Строки нельзя сравнивать через `==`: так сравниваются адреса, а не содержимое.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    printf("%d\n", strcmp("apple", "apple") == 0);
    printf("%d\n", strcmp("apple", "apricot") < 0);
    printf("%d\n", strcmp("Zebra", "apple") < 0);      /* 'Z' (90) < 'a' (97) */
    printf("%d\n", strncmp("prefix_name", "prefix", 6) == 0);
    return 0;
}
```

## strcoll, strxfrm — сравнение по правилам языка

```c norun
int strcoll(const char *s1, const char *s2);
size_t strxfrm(char *dest, const char *src, size_t n);
```

`strcoll` сравнивает строки по правилам текущей локали (категория `LC_COLLATE`, см. [`setlocale`](#/ref/locale/setlocale)), а не по кодам символов. В локали `"C"` она совпадает со `strcmp`. `strxfrm` превращает строку так, что `strcmp` от результатов даёт тот же ответ, что `strcoll` от исходных, — полезно, когда одну строку сравнивают много раз. **Возвращает** длину результата.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char key[32];
    printf("strcoll: %d\n", strcoll("abc", "abd") < 0);
    size_t n = strxfrm(key, "abc", sizeof key);
    printf("strxfrm length: %u\n", (unsigned)n);
    return 0;
}
```

## strchr, strrchr — поиск символа

```c norun
char *strchr(const char *s, int c);
char *strrchr(const char *s, int c);
```

`strchr` **возвращает** указатель на первое вхождение символа `c` в строку, `strrchr` — на последнее; `NULL`, если символа нет. Символ `'\0'` тоже можно искать: результат — конец строки. Разность указателей даёт номер позиции.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *path = "dir/sub/file.tar.gz";
    const char *slash = strrchr(path, '/');
    const char *dot = strchr(slash, '.');
    printf("file name: %s\n", slash + 1);
    printf("extension: %s\n", dot);
    printf("first '/' at %d\n", (int)(strchr(path, '/') - path));
    printf("has '#': %s\n", strchr(path, '#') ? "yes" : "no");
    return 0;
}
```

## strstr — поиск подстроки

```c norun
char *strstr(const char *haystack, const char *needle);
```

**Возвращает** указатель на первое вхождение строки `needle` в `haystack` или `NULL`. Пустая `needle` находится в начале.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *text = "the cat sat on the mat";
    int count = 0;
    for (const char *p = text; (p = strstr(p, "at")) != NULL; p++)
        count++;
    printf("\"at\" occurs %d times\n", count);
    printf("from \"on\": %s\n", strstr(text, "on"));
    return 0;
}
```

## strspn, strcspn, strpbrk — поиск по набору символов

```c norun
size_t strspn(const char *s, const char *accept);
size_t strcspn(const char *s, const char *reject);
char *strpbrk(const char *s, const char *accept);
```

`strspn` **возвращает** длину начального куска `s`, состоящего только из символов набора `accept`; `strcspn` — длину начального куска, в котором символов набора `reject` **нет**. `strpbrk` **возвращает** указатель на первый символ `s`, входящий в набор, или `NULL`. Классический приём: `s[strcspn(s, "\n")] = '\0'` отрезает перевод строки, оставленный `fgets`.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char line[] = "12345abc\n";
    printf("digits at start: %u\n", (unsigned)strspn(line, "0123456789"));
    line[strcspn(line, "\n")] = '\0';
    printf("line: [%s]\n", line);
    const char *expr = "width*height+2";
    printf("first operator: %s\n", strpbrk(expr, "+-*/"));
    return 0;
}
```

## strtok — разбиение на слова

```c norun
char *strtok(char *s, const char *delim);
```

Делит строку на части, разделённые любыми символами из `delim`. Первый вызов получает строку, следующие — `NULL` и продолжают с того места, где остановились. **Возвращает** очередную часть или `NULL`, когда частей больше нет.

`strtok` **портит строку**: на место разделителей пишет `'\0'`. Строковый литерал ей передавать нельзя. Позицию она хранит в скрытой статической переменной, поэтому разбирать две строки вперемешку не получится; для этого в POSIX есть `strtok_r`. Пустые части между соседними разделителями пропускаются.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char csv[] = "red, green,,blue";
    int n = 0;
    for (char *tok = strtok(csv, ", "); tok != NULL; tok = strtok(NULL, ", "))
        printf("%d: %s\n", ++n, tok);
    return 0;
}
```

## memset — заполнить память

```c norun
void *memset(void *s, int c, size_t n);
```

Записывает байт `c` (как `unsigned char`) в `n` байтов, начиная с `s`. **Возвращает** `s`. Заполняет **байты**, а не элементы: `memset(a, 1, sizeof a)` для массива `int` даёт элементы `0x01010101`, а не единицы. Надёжно работают значения `0` и для `char` — любые.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    int a[4];
    char line[11];
    memset(a, 0, sizeof a);
    memset(line, '-', 10);
    line[10] = '\0';
    printf("%d %d %d %d\n", a[0], a[1], a[2], a[3]);
    printf("%s\n", line);
    memset(a, 1, sizeof a);
    printf("0x%08x\n", (unsigned)a[0]);      /* bytes, not ints */
    return 0;
}
```

## memcpy, memmove — копирование байтов

```c norun
void *memcpy(void *dest, const void *src, size_t n);
void *memmove(void *dest, const void *src, size_t n);
```

Копируют `n` байтов из `src` в `dest` и **возвращают** `dest`. `memcpy` требует, чтобы области не перекрывались; `memmove` работает правильно и при перекрытии (как будто копирует через промежуточный буфер). Так копируют массивы, структуры, сдвигают элементы массива.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    int src[5] = {1, 2, 3, 4, 5}, dst[5];
    memcpy(dst, src, sizeof src);
    printf("%d %d %d %d %d\n", dst[0], dst[1], dst[2], dst[3], dst[4]);

    /* Insert 0 at index 1: shift the tail right, the regions overlap. */
    memmove(&dst[2], &dst[1], 3 * sizeof dst[0]);
    dst[1] = 0;
    printf("%d %d %d %d %d\n", dst[0], dst[1], dst[2], dst[3], dst[4]);
    return 0;
}
```

## memcmp — сравнение байтов

```c norun
int memcmp(const void *s1, const void *s2, size_t n);
```

Сравнивает `n` байтов как `unsigned char`. **Возвращает** то же, что `strcmp`: меньше нуля, ноль или больше нуля. Структуры через `memcmp` сравнивать ненадёжно: между полями бывают байты выравнивания с произвольным содержимым.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned char a[] = {1, 2, 3, 4}, b[] = {1, 2, 9, 4};
    printf("first 2 equal: %d\n", memcmp(a, b, 2) == 0);
    printf("a < b: %d\n", memcmp(a, b, 4) < 0);
    return 0;
}
```

## memchr — поиск байта

```c norun
void *memchr(const void *s, int c, size_t n);
```

Ищет байт `c` среди первых `n` байтов. **Возвращает** указатель на него или `NULL`. В отличие от `strchr` не останавливается на `'\0'`.

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char data[] = {'a', 0, 'b', 'c', 0, 'x'};
    char *p = memchr(data, 'x', sizeof data);
    printf("x at index %d\n", p ? (int)(p - data) : -1);
    return 0;
}
```

## strerror — текст ошибки

```c norun
char *strerror(int errnum);
```

**Возвращает** строку с описанием кода ошибки, например `strerror(ENOENT)` — `"No such file or directory"`. Обычно ей передают [`errno`](#/ref/errno/errno) после неудачного вызова. Строку изменять нельзя, следующий вызов может её перезаписать. Тексты зависят от библиотеки: в Windows и Linux они разные.

```c
#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    FILE *f = fopen("absent.txt", "r");
    if (f == NULL) {
        int err = errno;                    /* save it before other calls */
        printf("cannot open: error %s\n", err == ENOENT ? "ENOENT" : "other");
        fprintf(stderr, "absent.txt: %s\n", strerror(err));
    }
    return 0;
}
```

## strdup, strndup, memccpy — копия в куче и копирование до символа

```c norun
char *strdup(const char *s);                                 /* POSIX, C23 */
char *strndup(const char *s, size_t n);                      /* POSIX, C23 */
void *memccpy(void *dest, const void *src, int c, size_t n); /* POSIX, C23 */
```

`strdup` выделяет `malloc` память ровно под копию строки, копирует её и **возвращает** указатель (или `NULL`, если памяти нет). Освободить копию нужно `free`. `strndup` копирует не больше `n` символов и всегда ставит `'\0'`; в Windows её нет. `memccpy` копирует байты, пока не скопирует символ `c` или не наберёт `n` байтов, и **возвращает** указатель на байт после `c` в `dest` или `NULL`, если `c` не встретился. `strdup` и `memccpy` давно есть в POSIX и Windows, в стандарт все три вошли в C23; при `-std=c11` gcc может их не объявить, поэтому в переносимом коде пишут свою версию.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Portable strdup: a copy of s in the heap, or NULL. */
static char *dup_string(const char *s) {
    size_t n = strlen(s) + 1;
    char *p = malloc(n);
    return p ? memcpy(p, s, n) : NULL;
}

int main(void) {
    char *copy = dup_string("heap copy");
    if (!copy) return 1;
    copy[0] = 'H';
    printf("%s\n", copy);
    free(copy);
    return 0;
}
```
