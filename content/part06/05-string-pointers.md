---
id: string-pointers
title: Строки и указатели
summary: Массив символов и указатель на литерал, почему литералы нельзя менять, const char *, обход строки указателем, строка как результат функции.
sources: Прата, гл. 11 («Pointers and Strings»); Кочан, гл. 11 («Pointers to Character Strings», «Constant Character Strings and Pointers»); King, гл. 13.1–13.2; K&R, разд. 5.5
---

## Два способа

```c debug
#include <stdio.h>

int main(void)
{
    char array[] = "hello";             /* an array with a copy of the text */
    const char *pointer = "hello";      /* a pointer to the literal itself */

    array[0] = 'J';                     /* fine: it is our own array */
    pointer = "goodbye";                /* fine: the pointer may move */
    printf("%s %s\n", array, pointer);
    printf("%d %d\n", (int)sizeof array, (int)sizeof pointer);
    return 0;
}
```

| | `char a[] = "hello"` | `const char *p = "hello"` |
|---|---|---|
| что это | массив из 6 байт | указатель, 4 байта |
| менять символы | можно | **нельзя** |
| присвоить другую строку | нельзя, только `strcpy` | можно: `p = "…"` |
| `sizeof` | 6 | 4 |

Строковый литерал живёт всё время работы программы в области, которую менять нельзя:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    char *s = "hello";

    s[0] = 'J';                 /* writing to a literal */
    printf("%s\n", s);
    return 0;
}
```

Поэтому указатели на литералы объявляют **`const char *`**: тогда ошибку найдёт компилятор, а не пользователь. Нужно менять текст — берите массив.

### Присваивание указателя не копирует строку

```c debug
#include <stdio.h>
#include <string.h>

int main(void)
{
    char a[20] = "first";
    char *p = a;                /* no copy: p points into a */
    char b[20];

    strcpy(b, a);               /* a real copy */
    a[0] = 'F';
    printf("a=%s p=%s b=%s\n", a, p, b);
    return 0;
}
```

## const char * в параметрах

Функция, которая только читает строку, объявляет параметр `const char *s`. Тогда ей можно передать и массив, и литерал. Записи `const char *s` и `const char s[]` в параметрах равнозначны.

```c
#include <stdio.h>
#include <ctype.h>

int count_upper(const char *s)
{
    int n = 0;

    for (const char *p = s; *p != '\0'; p++) {
        if (isupper((unsigned char)*p)) {
            n++;
        }
    }
    return n;
}

int main(void)
{
    char text[] = "Hello World";

    printf("%d %d\n", count_upper(text), count_upper("ABC"));
    return 0;
}
```

## Обход указателем

Вместо индекса можно двигать указатель. Условие `*p != '\0'` часто сокращают до `*p`:

```c debug
#include <stdio.h>

size_t my_strlen(const char *s)
{
    const char *p = s;

    while (*p) {
        p++;
    }
    return (size_t)(p - s);
}

void my_strcpy(char *dst, const char *src)
{
    while ((*dst++ = *src++) != '\0') {
        ;                       /* the '\0' is copied too */
    }
}

int main(void)
{
    char copy[20];

    my_strcpy(copy, "pointer");
    printf("%s %zu\n", copy, my_strlen(copy));
    return 0;
}
```

Вторую функцию полезно пройти по шагам: это знаменитая запись из книги Кернигана и Ритчи. Подробнее — урок [«Строки и указатели»](#/l/ptr-2-3) трека об указателях.

## Строка как результат

Вернуть локальный массив нельзя: он исчезнет вместе с функцией. Зато можно вернуть:

- указатель на **литерал** — он живёт всегда;
- указатель **внутрь строки**, которую передал вызывающий;
- результат через **массив вызывающего**, с размером — как `snprintf`.

```c stdin="3 7 12"
#include <stdio.h>

const char *month_name(int month)
{
    switch (month) {
    case 1: return "January";
    case 3: return "March";
    case 7: return "July";
    default: return "unknown";
    }
}

/* skip_spaces: pointer to the first character that is not a blank */
const char *skip_spaces(const char *s)
{
    while (*s == ' ') {
        s++;
    }
    return s;
}

int main(void)
{
    int m;

    while (scanf("%d", &m) == 1) {
        printf("%s\n", month_name(m));
    }
    printf("[%s]\n", skip_spaces("   text"));
    return 0;
}
```

А так нельзя:

```c norun
char *broken(void)
{
    char s[20] = "text";
    return s;                   /* the array dies here */
}
```

> [!EMBEDDED]
> Строковые литералы и `const`-массивы лежат во флеш-памяти, а `char s[] = "…"` занимает ещё и ОЗУ: текст копируется туда при запуске. Когда ОЗУ два килобайта, сообщения всегда объявляют `const char *` или `static const char []`.

```quiz
? Что можно изменить в `const char *p = "abc";`?
+ сам указатель `p`
- символы строки
- ничего

? Чему равен `sizeof s` для `char s[] = "abc";`?
= 4

? Что напечатает программа?
| char a[] = "one";
| char *p = a;
| p[0] = 'O';
| printf("%s", a);
= One

? Почему нельзя вернуть из функции локальный массив?
+ он исчезает после завершения функции
- массивы нельзя передавать
- нужно писать `return &s`

? Сколько символов насчитает `my_strlen("")`?
= 0
```

## Практика

````task
id: skip-prefix
title: После приставки
---
Напишите `const char *after_prefix(const char *s, const char *prefix)`. Если `s` начинается с `prefix`, функция возвращает указатель на символ **сразу после** приставки, иначе `NULL`. Обходите строки указателями, функции `<string.h>` не используйте.
---starter
#include <stdio.h>

const char *after_prefix(const char *s, const char *prefix)
{
    return NULL;
}

int main(void)
{
    char s[100], prefix[100];

    while (scanf("%99s %99s", s, prefix) == 2) {
        const char *rest = after_prefix(s, prefix);

        if (rest != NULL) {
            printf("[%s]\n", rest);
        } else {
            printf("no\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>

const char *after_prefix(const char *s, const char *prefix)
{
    while (*prefix != '\0') {
        if (*s != *prefix) {
            return NULL;
        }
        s++;
        prefix++;
    }
    return s;
}

int main(void)
{
    char s[100], prefix[100];

    while (scanf("%99s %99s", s, prefix) == 2) {
        const char *rest = after_prefix(s, prefix);

        if (rest != NULL) {
            printf("[%s]\n", rest);
        } else {
            printf("no\n");
        }
    }
    return 0;
}
---rules
forbid /#include\s*<string\.h>/ Заголовок `<string.h>` не нужен.
---tests
stdin: hello he unhappy un abc abc abc abcd
stdout:
[llo]
[happy]
[]
no
===
stdin: cat dog aab ab
stdout:
no
no
---hint
Идите по обеим строкам, пока не кончится приставка. Если символы различаются — `NULL`.
````

````task
id: own-strcmp
title: Своя strcmp
---
Напишите `int compare(const char *a, const char *b)`, которая ведёт себя как `strcmp`, но **не различает регистр** латинских букв. Программа печатает `<`, `=` или `>`.
---starter
#include <stdio.h>
#include <ctype.h>

int compare(const char *a, const char *b)
{
    return 0;
}

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        int order = compare(a, b);

        printf("%s %c %s\n", a, order < 0 ? '<' : order > 0 ? '>' : '=', b);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

int compare(const char *a, const char *b)
{
    while (*a != '\0' && tolower((unsigned char)*a) == tolower((unsigned char)*b)) {
        a++;
        b++;
    }
    return tolower((unsigned char)*a) - tolower((unsigned char)*b);
}

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        int order = compare(a, b);

        printf("%s %c %s\n", a, order < 0 ? '<' : order > 0 ? '>' : '=', b);
    }
    return 0;
}
---tests
stdin: Apple apple apple Banana zoo Ant car cart Cart car
stdout:
Apple = apple
apple < Banana
zoo > Ant
car < cart
Cart > car
===
stdin: a A B a a1 A2
stdout:
a = A
B > a
a1 < A2
---hint
Идите вперёд, пока символы равны и строка не кончилась. Результат — разность первых различных символов; у более короткой строки это `'\0'`.
````
