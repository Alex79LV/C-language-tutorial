---
id: kr-5-3
title: Символьные указатели и функции
summary: Строковые константы и указатели на них, массив против указателя, четыре версии strcpy вплоть до while (*s++ = *t++), strcmp, идиомы стека *p++ и *--p. Раздел 5.5, упражнения 5-3…5-6.
sources: K&R 2nd ed., гл. 5.5; Керниган, Ритчи (2001), гл. 5.5; Seacord «Effective C» (2025), гл. 7 «Characters and Strings» — о безопасных строковых функциях
---

## 5.5. Символьные указатели и функции

Строковая константа `"I am a string"` — массив символов с `'\0'` в конце. Когда она встречается в программе, используется **указатель** на её первый символ. Поэтому

```c norun
printf("hello, world\n");
```

передаёт в `printf` указатель на начало строки. И поэтому указателю можно присвоить строковую константу: `char *pmessage = "now is the time";`. Это **не копирование** строки: копируется только указатель. В Си нет операций, которые работают со строкой как с единым целым.

### Массив или указатель

Два очень похожих объявления на самом деле устроены по-разному:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    char amessage[] = "now is the time";    /* an array */
    char *pmessage = "now is the time";     /* a pointer to a string constant */

    amessage[0] = 'N';      /* fine: we change our own array */
    printf("%s\n", amessage);
    pmessage[0] = 'N';      /* undefined behavior: string constants are read-only */
    printf("%s\n", pmessage);
    return 0;
}
```

- `amessage` — **массив** ровно такого размера, чтобы вместить строку и `'\0'`. Отдельные символы можно менять, но `amessage` всегда относится к одному и тому же месту памяти.
- `pmessage` — **указатель**, инициализированный адресом строковой константы. Его можно перенаправить на что-то другое. А вот изменять саму константу — неопределённое поведение. Учебная машина останавливает программу на `pmessage[0] = 'N'`. Настоящая программа под Linux и Windows обычно падает: константы лежат в памяти только для чтения.

Запустите пример в **Debug**: `amessage` — массив в кадре `main`, а `pmessage` указывает на «строковый литерал» в статической памяти.

> [!TIP]
> Объявляйте указатели на строковые константы как `const char *pmessage = "…";`. Тогда попытку изменить константу поймает уже компилятор.

### strcpy в четырёх версиях

`strcpy(s, t)` копирует строку `t` в `s`. Запись `s = t` скопировала бы указатель, а не символы. Версия с массивом:

```c norun
/* strcpy: copy t to s; array subscript version */
void strcpy(char *s, char *t)
{
    int i = 0;
    while ((s[i] = t[i]) != '\0')
        i++;
}
```

Версия с указателями. `s` и `t` — локальные копии указателей, поэтому их можно сдвигать:

```c norun
/* strcpy: copy t to s; pointer version */
void strcpy(char *s, char *t)
{
    while ((*s = *t) != '\0') {
        s++;
        t++;
    }
}
```

Опытный программист на Си свернёт сдвиг в условие:

```c norun
while ((*s++ = *t++) != '\0')
    ;
```

`*t++` берёт символ, на который указывает `t`, а затем сдвигает `t`. Значение `*t` извлекается **до** увеличения. И наконец, сравнение с `'\0'` избыточно: условие и так ложно, когда скопирован ноль.

```c debug
#include <stdio.h>

/* copy t to s; the idiom from K&R */
void str_copy(char *s, const char *t)
{
    while ((*s++ = *t++))
        ;
}

int main(void)
{
    char buf[16];
    str_copy(buf, "pointers");
    printf("%s\n", buf);
    return 0;
}
```

Войдите в `str_copy` и следите за стрелками: `s → buf[0], buf[1], …` и `t → строковый литерал + 1, + 2, …`. Книга признаёт, что поначалу эта запись выглядит загадочно. Но она так часто встречается в программах на Си, что её стоит выучить. Двойные скобки вокруг присваивания говорят компилятору: «я знаю, что здесь `=`, а не `==`».

### strcmp

`strcmp(s, t)` возвращает отрицательное число, ноль или положительное, если `s` лексикографически меньше, равна или больше `t`. Значение — разность первых несовпавших символов:

```c
#include <stdio.h>

/* str_cmp: return <0 if s<t, 0 if s==t, >0 if s>t */
int str_cmp(const char *s, const char *t)
{
    for ( ; *s == *t; s++, t++)
        if (*s == '\0')
            return 0;
    return (unsigned char)*s - (unsigned char)*t;
}

int main(void)
{
    printf("%d %d %d\n", str_cmp("abc", "abd") < 0, str_cmp("same", "same"), str_cmp("b", "a") > 0);
    return 0;
}
```

Приведение к `unsigned char` (в книге его нет) нужно, чтобы байты больше 127, например буквы в UTF-8, сравнивались как положительные числа. Стандартная `strcmp` делает именно так.

### Идиомы стека

Сочетания `*` с `++` и `--` встречаются и в других местах. Например, стек на указателе:

```c norun
*p++ = val;     /* push val onto stack */
val = *--p;     /* pop top of stack into val */
```

Это стандартные идиомы: «записать и сдвинуться» и «сдвинуться назад и прочитать».

Стандартные функции для строк объявлены в `<string.h>`: `strcpy`, `strcat`, `strcmp`, `strlen`, `strchr`, `strstr` и другие. Их ограниченные по длине варианты `strncpy`, `strncat`, `strncmp` — тема упражнения 5-5.

> [!WARNING]
> `strcpy` и `strcat` не знают размера массива-получателя и с готовностью пишут за его конец. Это самая частая уязвимость в программах на Си (*buffer overflow*). Seacord в «Effective C» советует всегда знать размер буфера и использовать `snprintf` или функции, которые принимают размер.

```quiz
? Что делает `char *p = "text"; char *q = p;`?
- копирует строку в новую память
+ копирует только адрес: `p` и `q` указывают на одни и те же символы
- ошибка компиляции
> В Си присваивание указателей не копирует данные.

? Можно ли изменить символ в `char a[] = "abc";` и в `char *p = "abc";`?
+ в `a` — можно, в `p` — нельзя (неопределённое поведение)
- в обоих можно
- в обоих нельзя
> `a` — собственный массив, инициализированный копией строки. `p` указывает на константу.

? Что напечатает этот код?
| char s[] = "hello";
| char *p = s;
| printf("%c", *p++);
| printf("%c", *p);
= he
> `*p++` возвращает `*p` (h), а затем сдвигает указатель. Следующий `*p` — e.

? Какой знак у `strcmp("apple", "apricot")`?
+ отрицательный
- ноль
- положительный
> Первое различие — третий символ: 'p' < 'r'.
```

## Упражнения

````task
id: kr-ex-5-3
title: Упражнение 5-3. strcat на указателях
---
Напишите версию `strcat(s, t)` с указателями: она приписывает `t` в конец `s`.

Программа читает пары строк и печатает результат склеивания.
---starter
#include <stdio.h>
#include <string.h>

void str_cat(char *s, const char *t)
{

}

int main(void)
{
    char s[200], t[100];

    while (fgets(s, 100, stdin) && fgets(t, sizeof t, stdin)) {
        s[strcspn(s, "\n")] = '\0';
        t[strcspn(t, "\n")] = '\0';
        str_cat(s, t);
        printf("%s\n", s);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void str_cat(char *s, const char *t)
{
    while (*s)          /* find end of s */
        s++;
    while ((*s++ = *t++))
        ;
}

int main(void)
{
    char s[200], t[100];

    while (fgets(s, 100, stdin) && fgets(t, sizeof t, stdin)) {
        s[strcspn(s, "\n")] = '\0';
        t[strcspn(t, "\n")] = '\0';
        str_cat(s, t);
        printf("%s\n", s);
    }
    return 0;
}
---tests
stdin: Kernighan \n& Ritchie\nempty tail\n\n\nempty head
stdout:
Kernighan & Ritchie
empty tail
empty head
---hint
Сначала сдвиньте `s` до символа `'\0'`, затем копируйте, как в `strcpy`: `while ((*s++ = *t++)) ;`.
````

````task
id: kr-ex-5-4
title: Упражнение 5-4. strend
---
Напишите функцию `strend(s, t)`, которая возвращает 1, если строка `t` встречается в **конце** строки `s`, и 0 в противном случае. Используйте указатели.

Программа читает пары строк (`s`, затем `t`) и печатает результат.
---starter
#include <stdio.h>
#include <string.h>

int strend(const char *s, const char *t)
{

}

int main(void)
{
    char s[100], t[100];

    while (fgets(s, sizeof s, stdin) && fgets(t, sizeof t, stdin)) {
        s[strcspn(s, "\n")] = '\0';
        t[strcspn(t, "\n")] = '\0';
        printf("%d\n", strend(s, t));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int strend(const char *s, const char *t)
{
    const char *ps = s, *pt = t;

    while (*ps)
        ps++;
    while (*pt)
        pt++;
    if (pt - t > ps - s)            /* t is longer than s */
        return 0;
    while (pt > t)                  /* compare backwards */
        if (*--ps != *--pt)
            return 0;
    return 1;
}

int main(void)
{
    char s[100], t[100];

    while (fgets(s, sizeof s, stdin) && fgets(t, sizeof t, stdin)) {
        s[strcspn(s, "\n")] = '\0';
        t[strcspn(t, "\n")] = '\0';
        printf("%d\n", strend(s, t));
    }
    return 0;
}
---tests
stdin: pointers\ners\npointers\npoint\nab\nlonger than ab\nsame\nsame\nanything\n\n
stdout:
1
0
0
1
1
---hint
Дойдите указателями до концов обеих строк и сравнивайте символы, двигаясь назад, пока не закончится `t`. Не забудьте случай, когда `t` длиннее `s`.
---hint
Пустая строка `t` есть в конце любой строки.
````

````task
id: kr-ex-5-5
title: Упражнение 5-5. strncpy, strncat, strncmp
---
Напишите свои версии библиотечных функций, которые обрабатывают **не больше `n` символов**:

- `my_strncpy(s, t, n)` копирует не больше `n` символов `t` в `s`. Если `t` короче `n`, дополняет `s` символами `'\0'` до `n`. **Как и стандартная**, не дописывает `'\0'`, если `t` не короче `n`;
- `my_strncat(s, t, n)` приписывает к `s` не больше `n` символов `t` и **всегда** завершает результат `'\0'`;
- `my_strncmp(s, t, n)` сравнивает не больше `n` первых символов.

Проверочная программа вызывает все три функции на парах строк и числах `n`.
---starter
#include <stdio.h>
#include <string.h>

char *my_strncpy(char *s, const char *t, size_t n)
{

}

char *my_strncat(char *s, const char *t, size_t n)
{

}

int my_strncmp(const char *s, const char *t, size_t n)
{

}

int main(void)
{
    char a[64], b[64];
    int n;

    while (scanf("%63s %63s %d", a, b, &n) == 3) {
        char buf[128];

        memset(buf, '#', sizeof buf);
        my_strncpy(buf, b, (size_t)n);
        buf[n] = '\0';          /* so that we can print it */
        printf("ncpy: [%s]\n", buf);

        strcpy(buf, a);
        my_strncat(buf, b, (size_t)n);
        printf("ncat: [%s]\n", buf);

        int r = my_strncmp(a, b, (size_t)n);
        printf("ncmp: %d\n", r < 0 ? -1 : r > 0 ? 1 : 0);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

char *my_strncpy(char *s, const char *t, size_t n)
{
    char *start = s;

    while (n > 0 && *t) {
        *s++ = *t++;
        n--;
    }
    while (n > 0) {         /* pad with zeros */
        *s++ = '\0';
        n--;
    }
    return start;
}

char *my_strncat(char *s, const char *t, size_t n)
{
    char *start = s;

    while (*s)
        s++;
    while (n > 0 && *t) {
        *s++ = *t++;
        n--;
    }
    *s = '\0';
    return start;
}

int my_strncmp(const char *s, const char *t, size_t n)
{
    for ( ; n > 0; s++, t++, n--) {
        if (*s != *t)
            return (unsigned char)*s - (unsigned char)*t;
        if (*s == '\0')
            return 0;
    }
    return 0;
}

int main(void)
{
    char a[64], b[64];
    int n;

    while (scanf("%63s %63s %d", a, b, &n) == 3) {
        char buf[128];

        memset(buf, '#', sizeof buf);
        my_strncpy(buf, b, (size_t)n);
        buf[n] = '\0';          /* so that we can print it */
        printf("ncpy: [%s]\n", buf);

        strcpy(buf, a);
        my_strncat(buf, b, (size_t)n);
        printf("ncat: [%s]\n", buf);

        int r = my_strncmp(a, b, (size_t)n);
        printf("ncmp: %d\n", r < 0 ? -1 : r > 0 ? 1 : 0);
    }
    return 0;
}
---tests
stdin: hello help 3\nabc abcdef 10\nzeta alpha 1\nsame same 4
stdout:
ncpy: [hel]
ncat: [hellohel]
ncmp: 0
ncpy: [abcdef]
ncat: [abcabcdef]
ncmp: -1
ncpy: [a]
ncat: [zetaa]
ncmp: 1
ncpy: [same]
ncat: [samesame]
ncmp: 0
---hint
Все три функции — циклы со счётчиком `n`, который уменьшается на каждом символе. Остановка — когда `n` дошёл до нуля или кончилась строка.
---hint
Проверочная программа печатает `buf` после `my_strncpy` до позиции `n`. Если вы не дополнили строку нулями, там будут видны символы `#`, а при печати через `%s` вывод оборвётся на первом `'\0'`.
````

````task
id: kr-ex-5-6
title: Упражнение 5-6. Указатели вместо индексов
---
Перепишите с указателями вместо индексов три функции из прошлых глав: `get_line` (раздел 1.9), `atoi` (2.7) и `reverse` (3.5). Поведение должно остаться прежним.

Проверочная программа читает строки через `get_line`, печатает каждую задом наперёд, а для строк, которые начинаются с цифры, ещё и значение `atoi`.

Проверка смотрит только на результат. Используете ли вы указатели, решаете вы сами.
---starter
#include <stdio.h>
#include <ctype.h>

#define MAXLINE 100

/* get_line: read a line into s (with '\n'), return length */
int get_line(char *s, int lim)
{

}

/* atoi_p: convert s to integer */
int atoi_p(const char *s)
{

}

/* reverse: reverse s in place */
void reverse(char *s)
{

}

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) > 0) {
        if (line[len - 1] == '\n')
            line[len - 1] = '\0';
        if (isdigit((unsigned char)line[0]))
            printf("atoi: %d\n", atoi_p(line));
        reverse(line);
        printf("%s\n", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

#define MAXLINE 100

/* get_line: read a line into s (with '\n'), return length */
int get_line(char *s, int lim)
{
    char *p = s;
    int c;

    while (--lim > 0 && (c = getchar()) != EOF && c != '\n')
        *p++ = c;
    if (c == '\n')
        *p++ = c;
    *p = '\0';
    return (int)(p - s);
}

/* atoi_p: convert s to integer */
int atoi_p(const char *s)
{
    int n = 0, sign;

    while (isspace((unsigned char)*s))
        s++;
    sign = (*s == '-') ? -1 : 1;
    if (*s == '+' || *s == '-')
        s++;
    while (isdigit((unsigned char)*s))
        n = 10 * n + (*s++ - '0');
    return sign * n;
}

/* reverse: reverse s in place */
void reverse(char *s)
{
    char *t = s;

    while (*t)
        t++;
    for (t--; s < t; s++, t--) {
        char c = *s;
        *s = *t;
        *t = c;
    }
}

int main(void)
{
    char line[MAXLINE];
    int len;

    while ((len = get_line(line, MAXLINE)) > 0) {
        if (line[len - 1] == '\n')
            line[len - 1] = '\0';
        if (isdigit((unsigned char)line[0]))
            printf("atoi: %d\n", atoi_p(line));
        reverse(line);
        printf("%s\n", line);
    }
    return 0;
}
---tests
stdin: pointers\n1988 K&R\nx\n42
stdout:
sretniop
atoi: 1988
R&K 8891
x
atoi: 42
24
---hint
Типичная схема: заведите второй указатель `p = s`, двигайте его по строке, а длину получите как разность `p - s`.
````
