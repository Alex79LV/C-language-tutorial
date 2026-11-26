---
id: ptr-2-3
title: Строки и указатели
summary: Массив char и указатель на литерал, неизменяемость литералов, проход по строке указателем, идиомы strlen и strcpy, поиск слов парами указателей, переполнение буфера.
sources: Reek «Pointers on C», гл. 9 и 13.5; Mailund «Pointers in C Programming» (2021), гл. 7 «Strings» («Finding Words», «Buffer Overflow Errors») и гл. 8; K&R 2nd ed., гл. 5.5; Seacord «Effective C», 2nd ed., гл. 7
---

## Две разные вещи с одинаковым видом

```c norun
char arr[] = "hello";       /* an array of 6 chars, initialized with a copy */
const char *ptr = "hello";  /* a pointer to a string literal */
```

`arr` — **массив** из 6 байт (5 букв и `'\0'`). Строка скопирована в него, и его содержимое можно менять. `ptr` — **указатель** (4 байта) на строковый литерал, который лежит в отдельной области памяти, обычно только для чтения. Изменять литерал — неопределённое поведение. Учебная машина это ловит:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    char arr[] = "hello";
    char *ptr = "hello";    /* legal C, but the literal must not be modified */

    arr[0] = 'J';           /* fine */
    printf("%s\n", arr);
    ptr[0] = 'J';           /* undefined behavior: writing to a literal */
    printf("%s\n", ptr);
    return 0;
}
```

Поэтому указатели на литералы принято объявлять как `const char *`: тогда ошибку найдёт компилятор, а не пользователь.

## Проход по строке указателем

Строка заканчивается нулевым символом, поэтому её длина заранее неизвестна, и обрабатывают её «до нуля». С указателем это выглядит так:

```c debug
#include <stdio.h>

size_t my_strlen(const char *s)
{
    const char *p = s;

    while (*p != '\0')
        p++;
    return (size_t)(p - s);         /* the distance is the length */
}

void my_strcpy(char *dst, const char *src)
{
    while ((*dst++ = *src++) != '\0')
        ;                           /* copy including the terminating '\0' */
}

int main(void)
{
    char buf[20];

    my_strcpy(buf, "pointer");
    printf("%s has %zu characters\n", buf, my_strlen(buf));
    return 0;
}
```

`while ((*dst++ = *src++) != '\0')` — знаменитая идиома из K&R. Пройдите её в отладчике: присваивание копирует символ, оба указателя сдвигаются, а цикл останавливается сразу после того, как скопирован `'\0'`.

## Слова как пары указателей

Строку не обязательно копировать, чтобы работать с её частью. Кусок строки удобно описывать **парой указателей** `[begin, end)` — без выделения памяти и без изменения исходной строки. Mailund строит на этой идее итератор по словам:

```c stdin="  the quick  brown fox "
#include <stdio.h>
#include <ctype.h>

/* next_word: find the next word starting at s; store its bounds in *b and *e.
   Returns 0 when there are no more words. */
int next_word(const char *s, const char **b, const char **e)
{
    while (*s && isspace((unsigned char)*s))
        s++;
    if (*s == '\0')
        return 0;
    *b = s;
    while (*s && !isspace((unsigned char)*s))
        s++;
    *e = s;
    return 1;
}

int main(void)
{
    char line[200];
    const char *b, *e;
    int n = 0;

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    for (const char *s = line; next_word(s, &b, &e); s = e)
        printf("word %d: '%.*s' (%td chars)\n", ++n, (int)(e - b), b, e - b);
    return 0;
}
```

`%.*s` печатает не больше заданного числа символов: длину передают отдельным аргументом типа `int`. Это удобный способ напечатать кусок строки без `'\0'` на конце.

## Переполнение буфера

Функции вроде `strcpy`, `strcat`, `sprintf` и `gets` не знают размер буфера назначения. Если строка длиннее — они пишут дальше, по чужой памяти. Это **переполнение буфера**, источник огромного числа уязвимостей. `gets` из-за этого удалена из стандарта C11.

```c error="runtime"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char small[8];

    strcpy(small, "this is much longer than 8 bytes");
    printf("%s\n", small);
    return 0;
}
```

Правила безопасной работы:

- храните размер буфера рядом с буфером и передавайте его в функции;
- читайте строки через `fgets(buf, sizeof buf, stdin)`;
- формируйте строки через `snprintf(buf, sizeof buf, ...)`: она обрезает результат и всегда ставит `'\0'`;
- помните, что `strncpy` **не** ставит `'\0'`, если строка не поместилась.

```quiz
? `char a[] = "abc"; const char *p = "abc";` Что вернёт `sizeof a` и `sizeof p` на нашей платформе?
+ 4 и 4
- 3 и 3
- 4 и 3
> Массив — 3 буквы и `'\0'`; указатель — 4 байта. Совпадение случайно: для `"abcdef"` было бы 7 и 4.

? Почему `char *s = "abc"; s[0] = 'x';` ошибочно?
+ строковые литералы нельзя изменять
- `s` не инициализирован
- нужно писать `*s = 'x'`

? Как вычислить длину строки, если `p` указывает на её `'\0'`, а `s` на начало?
+ `p - s`
- `s - p`
- `p - s + 1`

? Что напечатает `printf("%.*s", 3, "abcdef");`?
= abc
```

## Упражнения

````task
id: ptr-ex-2-5
title: Упражнение P2-5. Своя strstr
---
Напишите `const char *find(const char *hay, const char *needle)`. Она возвращает указатель на первое вхождение `needle` в `hay` или `NULL`. Пустая `needle` находится в начале `hay`. Используйте только указатели, без индексов и без функций из `<string.h>`.

Программа читает две строки (`fgets`, `'\n'` удаляется) и печатает позицию вхождения и остаток строки, начиная с него, или `not found`.
---starter
#include <stdio.h>
#include <string.h>

const char *find(const char *hay, const char *needle)
{

}

int main(void)
{
    char hay[200], needle[200];

    fgets(hay, sizeof hay, stdin);
    fgets(needle, sizeof needle, stdin);
    hay[strcspn(hay, "\n")] = '\0';
    needle[strcspn(needle, "\n")] = '\0';

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

const char *find(const char *hay, const char *needle)
{
    for (; ; hay++) {
        const char *h = hay, *n = needle;
        while (*n && *h == *n) {
            h++;
            n++;
        }
        if (*n == '\0')
            return hay;
        if (*hay == '\0')
            return NULL;
    }
}

int main(void)
{
    char hay[200], needle[200];
    const char *p;

    fgets(hay, sizeof hay, stdin);
    fgets(needle, sizeof needle, stdin);
    hay[strcspn(hay, "\n")] = '\0';
    needle[strcspn(needle, "\n")] = '\0';
    p = find(hay, needle);
    if (p)
        printf("at %td: %s\n", p - hay, p);
    else
        printf("not found\n");
    return 0;
}
---tests
stdin: hello, world\nwor
stdout:
at 7: world
===
stdin: abababc\nabc
stdout:
at 4: abc
===
stdin: abc\nabcd
stdout:
not found
===
stdin: abc\n\n
stdout:
at 0: abc
---hint
Для каждой позиции `hay` сравнивайте символы двумя временными указателями. Если дошли до конца `needle` — нашли. Если дошли до конца `hay`, а `needle` не кончилась, искать дальше бессмысленно.
````

````task
id: ptr-ex-2-6
title: Упражнение P2-6. Сжатие пробелов на месте
---
Напишите `void squeeze_spaces(char *s)`, которая на месте убирает пробелы в начале и в конце строки и заменяет каждую серию пробелов внутри одним пробелом. Используйте два указателя: «читающий» и «пишущий». Дополнительный буфер не нужен.

Программа читает строки до конца ввода и печатает каждую в квадратных скобках.
---starter
#include <stdio.h>
#include <string.h>

void squeeze_spaces(char *s)
{

}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        squeeze_spaces(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void squeeze_spaces(char *s)
{
    const char *r = s;      /* reads */
    char *w = s;            /* writes; never ahead of r */

    while (*r == ' ')
        r++;
    while (*r) {
        if (*r == ' ') {
            while (*r == ' ')
                r++;
            if (*r)
                *w++ = ' ';
        } else
            *w++ = *r++;
    }
    *w = '\0';
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        squeeze_spaces(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---tests
stdin:   too   many    spaces  \nok\n   \na b
stdout:
[too many spaces]
[ok]
[]
[a b]
---hint
Пишущий указатель никогда не обгоняет читающий, поэтому писать в ту же строку безопасно. Серию пробелов пропустите целиком, а один пробел запишите, только если после серии строка продолжается.
````
