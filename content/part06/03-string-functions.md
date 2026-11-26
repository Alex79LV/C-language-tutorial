---
id: string-functions
title: Функции string.h
summary: Длина, копирование, склеивание, сравнение и поиск. Проверка места перед копированием, ловушка strncpy, безопасная сборка строки через snprintf.
sources: Прата, гл. 11 («String Functions»); Кочан, гл. 10; King, гл. 13.5; Seacord «Effective C», гл. 7; C Standard Library Tutorial
---

## Основной набор

| Функция | Что делает |
|---|---|
| `strlen(s)` | длина без нулевого символа |
| `strcpy(dst, src)` | копирует `src` в `dst` вместе с нулём |
| `strcat(dst, src)` | приписывает `src` в конец `dst` |
| `strcmp(a, b)` | сравнивает: 0 — равны |
| `strchr(s, c)` | указатель на первый символ `c` или `NULL` |
| `strrchr(s, c)` | то же для последнего |
| `strstr(s, sub)` | указатель на первое вхождение подстроки или `NULL` |

Тип результата `strlen` — `size_t`, беззнаковое целое; печатают его через `%zu`.

```c debug
#include <stdio.h>
#include <string.h>

int main(void)
{
    char city[20] = "New";

    printf("%zu\n", strlen(city));
    strcat(city, " York");
    printf("%s, %zu\n", city, strlen(city));
    strcpy(city, "Riga");
    printf("%s, %zu\n", city, strlen(city));
    return 0;
}
```

`strlen` каждый раз **проходит строку** до нуля. Поэтому `for (i = 0; i < strlen(s); i++)` на длинной строке работает медленно: длину лучше сохранить в переменной.

## Хватит ли места

`strcpy` и `strcat` **не проверяют** размер. Отвечаете за это вы:

```c error="runtime"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char name[8];

    strcpy(name, "Alexander");          /* needs 10 bytes */
    printf("%s\n", name);
    return 0;
}
```

Проверка перед копированием — `strlen(src) < sizeof dst`. Знак строгий: нужно место и для нуля.

### snprintf — безопасная сборка

`snprintf(dst, размер, формат, …)` печатает в строку, **никогда** не выходит за размер и всегда ставит `'\0'`. Она заменяет и `strcpy`, и `strcat`:

```c
#include <stdio.h>

int main(void)
{
    char full[16];
    int needed = snprintf(full, sizeof full, "%s %s", "Dennis", "Ritchie");

    printf("[%s] %d\n", full, needed);

    needed = snprintf(full, sizeof full, "%s %s", "Bjarne", "Stroustrup");
    printf("[%s] %d%s\n", full, needed, needed >= (int)sizeof full ? " (cut off)" : "");
    return 0;
}
```

Возвращает она длину, которая **понадобилась бы**. Если это число не меньше размера массива, строка обрезана.

### Ловушка strncpy

Кажется, что `strncpy(dst, src, n)` — безопасная `strcpy`. Но если `src` не короче `n`, нулевого символа она **не поставит**, и получится не строка. Пользоваться ею можно только так:

```c norun
strncpy(dst, src, sizeof dst - 1);
dst[sizeof dst - 1] = '\0';
```

Проще взять `snprintf(dst, sizeof dst, "%s", src)`.

## Сравнение

`strcmp(a, b)` сравнивает строки посимвольно, как в словаре. Результат **отрицательный**, если `a` раньше `b`, **ноль** при равенстве, **положительный**, если позже:

```c stdin="apple banana\npear pear\nzoo Zoo\n"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char a[50], b[50];

    while (scanf("%49s %49s", a, b) == 2) {
        int order = strcmp(a, b);

        if (order == 0)
            printf("%s = %s\n", a, b);
        else if (order < 0)
            printf("%s before %s\n", a, b);
        else
            printf("%s after %s\n", a, b);
    }
    return 0;
}
```

- Рассчитывать можно только на **знак**: −1 и 1 не обещаны.
- `if (strcmp(a, b))` читается как «если равны», а означает «если **не** равны». Пишите `strcmp(a, b) == 0`.
- Сравниваются коды символов, поэтому все заглавные буквы идут раньше строчных.

`strncmp(a, b, n)` сравнивает не больше `n` символов. Так проверяют **начало**: `strncmp(s, "http", 4) == 0`.

## Поиск

Функции поиска возвращают **указатель** внутрь строки. Если найти не удалось — `NULL`. Индекс — разность указателей:

```c debug stdin="user@example.com"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char email[100];

    scanf("%99s", email);
    char *at = strchr(email, '@');

    if (at == NULL) {
        printf("no @\n");
        return 0;
    }
    printf("@ at index %d\n", (int)(at - email));
    printf("domain: %s\n", at + 1);             /* the tail is a string too */
    *at = '\0';                                 /* cut the string in two */
    printf("user: %s\n", email);
    return 0;
}
```

«Хвост» строки — тоже строка: у них общий нулевой символ. Поэтому `at + 1` можно печатать, измерять и сравнивать.

Все вхождения подстроки ищут, продолжая с найденного места:

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    const char *text = "the cat sat on the mat with the hat";
    int count = 0;

    for (const char *p = strstr(text, "the"); p != NULL; p = strstr(p + 1, "the")) {
        printf("found at %d\n", (int)(p - text));
        count++;
    }
    printf("%d times\n", count);
    return 0;
}
```

> [!WARNING]
> Из всех функций `<string.h>` нельзя передавать `NULL` и массив без нулевого символа. А в `strcpy`, `strcat` и `snprintf` области источника и результата **не должны пересекаться**: `strcpy(s, s + 1)` — неопределённое поведение. Для пересекающихся областей есть `memmove`.

```quiz
? Чему равно `strlen("abc\0def")`?
= 3

? Что вернёт `strcmp("cat", "car")`?
+ положительное число
- ноль
- отрицательное число

? Как проверить, что строка `s` начинается с `"GET "`?
+ `strncmp(s, "GET ", 4) == 0`
- `s == "GET "`
- `strcmp(s, "GET ") == 0`

? Когда `strcpy(dst, src)` безопасна?
+ когда `strlen(src) < sizeof dst`
- когда `strlen(src) <= sizeof dst`
- всегда

? Что вернёт `strchr("hello", 'z')`?
+ `NULL`
- 0-й символ
- -1

? Чем опасна `strncpy`?
+ может не поставить `'\0'`
- пишет за границы массива
- не копирует пробелы
```

## Практика

````task
id: file-extension
title: Имя и расширение
---
Прочитайте имена файлов (слова) и для каждого напечатайте имя без расширения и само расширение — то, что после **последней** точки: `archive.tar.gz` → `archive.tar | gz`. Если точки нет или она первая в имени, расширения нет: `README | (none)`.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char name[100];

    while (scanf("%99s", name) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char name[100];

    while (scanf("%99s", name) == 1) {
        char *dot = strrchr(name, '.');

        if (dot == NULL || dot == name) {
            printf("%s | (none)\n", name);
        } else {
            *dot = '\0';
            printf("%s | %s\n", name, dot + 1);
        }
    }
    return 0;
}
---tests
stdin: main.c archive.tar.gz README .gitignore
stdout:
main | c
archive.tar | gz
README | (none)
.gitignore | (none)
===
stdin: a.b x.
stdout:
a | b
x |
---hint
Последнюю точку находит `strrchr`. Записав на её место `'\0'`, вы разделите строку на две.
````

````task
id: build-path
title: Собрать путь
---
Напишите `bool make_path(char *dst, size_t size, const char *dir, const char *file)`. Она записывает в `dst` путь `dir/file` и возвращает `true`, а если он **не помещается** в `size` байт — возвращает `false`. Если `dir` уже кончается на `/`, вторую косую черту добавлять не нужно.

Программа использует буфер в 16 байт.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <string.h>

bool make_path(char *dst, size_t size, const char *dir, const char *file)
{
    return false;
}

int main(void)
{
    char path[16], dir[50], file[50];

    while (scanf("%49s %49s", dir, file) == 2) {
        if (make_path(path, sizeof path, dir, file)) {
            printf("%s\n", path);
        } else {
            printf("too long\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <string.h>

bool make_path(char *dst, size_t size, const char *dir, const char *file)
{
    size_t n = strlen(dir);
    const char *slash = (n > 0 && dir[n - 1] == '/') ? "" : "/";
    int needed = snprintf(dst, size, "%s%s%s", dir, slash, file);

    return needed >= 0 && (size_t)needed < size;
}

int main(void)
{
    char path[16], dir[50], file[50];

    while (scanf("%49s %49s", dir, file) == 2) {
        if (make_path(path, sizeof path, dir, file)) {
            printf("%s\n", path);
        } else {
            printf("too long\n");
        }
    }
    return 0;
}
---tests
stdin: src main.c src/ main.c
stdout:
src/main.c
src/main.c
===
stdin: abcdefgh ijklmn abcdefgh ijklmno /home note.txt
stdout:
abcdefgh/ijklmn
too long
/home/note.txt
===
stdin: / a
stdout:
/a
---hint
`snprintf` возвращает нужную длину. Путь поместился, если она **меньше** размера.
````

````task
id: replace-word
title: Заменить слово
---
Напишите функцию `int replace_all(const char *text, const char *from, const char *to, char *dst, size_t size)`: она записывает в `dst` текст, где все вхождения `from` заменены на `to`, и возвращает их количество. Если результат не помещается, возвращает −1. Строка `from` не пуста.

Программа читает `from`, `to` и затем строки текста.
---starter
#include <stdio.h>
#include <string.h>

int replace_all(const char *text, const char *from, const char *to, char *dst, size_t size)
{
    return 0;
}

int main(void)
{
    char from[20], to[20], line[200], result[60];

    if (scanf("%19s %19s ", from, to) != 2) {
        return 1;
    }
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        int n = replace_all(line, from, to, result, sizeof result);
        if (n >= 0) {
            printf("%d: %s\n", n, result);
        } else {
            printf("too long\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int replace_all(const char *text, const char *from, const char *to, char *dst, size_t size)
{
    size_t from_len = strlen(from), to_len = strlen(to), used = 0;
    int count = 0;

    while (*text != '\0') {
        if (strncmp(text, from, from_len) == 0) {
            if (used + to_len >= size) {
                return -1;
            }
            strcpy(dst + used, to);
            used += to_len;
            text += from_len;
            count++;
        } else {
            if (used + 1 >= size) {
                return -1;
            }
            dst[used++] = *text++;
        }
    }
    dst[used] = '\0';
    return count;
}

int main(void)
{
    char from[20], to[20], line[200], result[60];

    if (scanf("%19s %19s ", from, to) != 2) {
        return 1;
    }
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        int n = replace_all(line, from, to, result, sizeof result);
        if (n >= 0) {
            printf("%d: %s\n", n, result);
        } else {
            printf("too long\n");
        }
    }
    return 0;
}
---tests
stdin: cat dog\nthe cat and the cat\nno pets here\nconcatenate\n
stdout:
2: the dog and the dog
0: no pets here
1: condogenate
===
stdin: a bbbb\naaa\naaaaaaaaaaaaaaaaaaaa\n
stdout:
3: bbbbbbbbbbbb
too long
===
stdin: aa a\naaaaa\n
stdout:
2: aaa
---hint
Идите по тексту. Если с текущего места начинается `from` (проверяет `strncmp`), допишите `to` и пропустите `from`, иначе скопируйте один символ.
---hint
Перед каждой записью проверяйте, что останется место для `'\0'`.
````
