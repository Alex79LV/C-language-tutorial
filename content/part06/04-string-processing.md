---
id: string-processing
title: Обработка строк своими руками
summary: Преобразование регистра, разворот, удаление и замена символов на месте, обрезка пробелов, подсчёт слов, русские буквы в UTF-8.
sources: Прата, гл. 11 («The Do-It-Yourself Option», «The ctype.h Character Functions and Strings»); Кочан, гл. 10; King, гл. 13.6; K&R, гл. 1 и 3
---

Готовых функций не всегда хватает. Почти всё остальное пишется одним циклом до нулевого символа.

## Менять на месте

Функция получает массив и меняет его, как любой другой:

```c debug stdin="Hello"
#include <stdio.h>
#include <ctype.h>

void to_upper(char s[])
{
    for (int i = 0; s[i] != '\0'; i++) {
        s[i] = (char)toupper((unsigned char)s[i]);
    }
}

int main(void)
{
    char word[50];

    scanf("%49s", word);
    to_upper(word);
    printf("%s\n", word);
    return 0;
}
```

Приведение `(unsigned char)` нужно потому, что функции `ctype.h` определены только для значений от 0 до 255 и `EOF`. А `char` бывает знаковым, и символ с кодом больше 127 стал бы отрицательным.

### Разворот

```c debug
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    size_t n = strlen(s);

    for (size_t i = 0; i < n / 2; i++) {
        char temp = s[i];
        s[i] = s[n - 1 - i];
        s[n - 1 - i] = temp;
    }
}

int main(void)
{
    char s[] = "stressed";

    reverse(s);
    printf("%s\n", s);
    return 0;
}
```

Нулевой символ остаётся на месте: меняются только буквы.

## Удалить символы

Приём с двумя индексами из части 5: один **читает**, другой **пишет**. Пишущий никогда не обгоняет читающего, поэтому вторая строка не нужна. В конце обязательно ставим ноль:

```c debug stdin="(029) 123-45-67"
#include <stdio.h>
#include <string.h>
#include <ctype.h>

/* keep_digits: delete everything except the digits */
void keep_digits(char s[])
{
    int w = 0;

    for (int r = 0; s[r] != '\0'; r++) {
        if (isdigit((unsigned char)s[r])) {
            s[w++] = s[r];
        }
    }
    s[w] = '\0';
}

int main(void)
{
    char phone[50];

    fgets(phone, sizeof phone, stdin);
    keep_digits(phone);
    printf("%s\n", phone);
    return 0;
}
```

Забытая строка `s[w] = '\0'` — типичная ошибка: в конце останется хвост старой строки.

## Обрезать пробелы

Пробелы в начале — это сдвиг, в конце — ноль раньше времени:

```c debug stdin="   some text   "
#include <stdio.h>
#include <string.h>
#include <ctype.h>

void trim(char s[])
{
    size_t start = 0, end;

    while (isspace((unsigned char)s[start])) {
        start++;
    }
    end = strlen(s);
    while (end > start && isspace((unsigned char)s[end - 1])) {
        end--;
    }
    size_t w = 0;
    for (size_t r = start; r < end; r++) {
        s[w++] = s[r];
    }
    s[w] = '\0';
}

int main(void)
{
    char line[100];

    fgets(line, sizeof line, stdin);
    trim(line);
    printf("[%s]\n", line);
    return 0;
}
```

Условие `end > start` защищает строку из одних пробелов: иначе `end` ушёл бы за начало. А `end` беззнаковый, и «меньше нуля» он стать не может.

## Слова в строке

Слово начинается там, где **перед** непробельным символом стоит пробел или начало строки:

```c stdin="  to be   or not to be "
#include <stdio.h>
#include <ctype.h>
#include <stdbool.h>

int count_words(const char s[])
{
    int words = 0;
    bool inside = false;

    for (int i = 0; s[i] != '\0'; i++) {
        if (isspace((unsigned char)s[i])) {
            inside = false;
        } else if (!inside) {
            inside = true;
            words++;
        }
    }
    return words;
}

int main(void)
{
    char line[100];

    fgets(line, sizeof line, stdin);
    printf("%d words\n", count_words(line));
    return 0;
}
```

## Русские буквы

В кодировке UTF-8 русская буква занимает **два** байта, поэтому `strlen` вернёт вдвое больше, `toupper` её не изменит, а разворот строки разорвёт буквы пополам. Посчитать символы всё же просто: у всех байтов-продолжений два старших бита равны `10`.

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    /* "Privet" in Cyrillic, written as UTF-8 bytes */
    const char s[] = "\xD0\x9F\xD1\x80\xD0\xB8\xD0\xB2\xD0\xB5\xD1\x82";
    int letters = 0;

    for (int i = 0; s[i] != '\0'; i++) {
        if (((unsigned char)s[i] & 0xC0) != 0x80) {     /* not a continuation byte */
            letters++;
        }
    }
    printf("%zu bytes, %d letters\n", strlen(s), letters);
    return 0;
}
```

Как работает `& 0xC0`, объясняет трек [«Биты»](#/l/bits-1-3).

```quiz
? Зачем писать `toupper((unsigned char)s[i])`?
+ код символа больше 127 в знаковом `char` отрицательный, а `toupper` такие не принимает
- чтобы сэкономить память
- иначе не скомпилируется

? Что забыли в функции удаления символов?
| for (int r = 0; s[r]; r++)
|     if (s[r] != ' ')
|         s[w++] = s[r];
+ `s[w] = '\0'` в конце
- увеличить `r`
- `return`

? Почему один и тот же массив можно читать и писать в цикле удаления?
+ пишущий индекс не обгоняет читающий
- массив копируется
- символы удаляются с конца

? Сколько байт занимает русское слово из 4 букв в UTF-8 вместе с нулём?
= 9
```

## Практика

````task
id: remove-duplicates
title: Убрать повторы
---
Напишите функцию `void squeeze(char s[])`, которая из каждой серии **одинаковых подряд идущих** символов оставляет один: `bookkeeper` → `bokeper`. Меняйте строку на месте. Программа читает строки до конца ввода.
---starter
#include <stdio.h>
#include <string.h>

void squeeze(char s[])
{

}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        squeeze(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void squeeze(char s[])
{
    int w = 0;

    for (int r = 0; s[r] != '\0'; r++) {
        if (w == 0 || s[r] != s[w - 1]) {
            s[w++] = s[r];
        }
    }
    s[w] = '\0';
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        squeeze(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---tests
stdin: bookkeeper\naaa\nabc\n\n
stdout:
[bokeper]
[a]
[abc]
[]
===
stdin: a  b   c\n1122112\n
stdout:
[a b c]
[1212]
---hint
Записывайте символ, только если он отличается от последнего **записанного**.
````

````task
id: reverse-words
title: Слова задом наперёд
---
Напишите функцию `void reverse_words(char s[])`, которая переставляет слова строки в обратном порядке: `one two three` → `three two one`. Слова разделены **одним** пробелом, лишних пробелов нет.

Изящное решение: развернуть всю строку, а затем развернуть каждое слово отдельно. Для этого пригодится функция, разворачивающая **кусок** строки.
---starter
#include <stdio.h>
#include <string.h>

/* reverse_part: reverse s[from..to-1] */
void reverse_part(char s[], int from, int to)
{

}

void reverse_words(char s[])
{

}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        reverse_words(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/* reverse_part: reverse s[from..to-1] */
void reverse_part(char s[], int from, int to)
{
    for (to--; from < to; from++, to--) {
        char temp = s[from];
        s[from] = s[to];
        s[to] = temp;
    }
}

void reverse_words(char s[])
{
    int n = (int)strlen(s), start = 0;

    reverse_part(s, 0, n);
    for (int i = 0; i <= n; i++) {
        if (s[i] == ' ' || s[i] == '\0') {
            reverse_part(s, start, i);
            start = i + 1;
        }
    }
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        reverse_words(line);
        printf("[%s]\n", line);
    }
    return 0;
}
---tests
stdin: one two three\nhello\nto be or not\n
stdout:
[three two one]
[hello]
[not or be to]
===
stdin: a b\n\nabc de f\n
stdout:
[b a]
[]
[f de abc]
---hint
После разворота всей строки слова стоят в нужном порядке, но каждое написано наоборот. Конец слова — пробел или `'\0'`.
````

````task
id: run-length
title: Сжатие повторов
---
Напишите функцию `void compress(const char s[], char dst[])`: каждая серия одинаковых букв заменяется буквой и числом повторов, если оно больше 1: `aaabccd` → `a3bc2d`. И обратную `void expand(const char s[], char dst[])`. Исходные строки состоят только из букв. Программа печатает сжатую строку и проверяет, что обратное преобразование даёт исходную.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

void compress(const char s[], char dst[])
{
    dst[0] = '\0';
}

void expand(const char s[], char dst[])
{
    dst[0] = '\0';
}

int main(void)
{
    char word[100], packed[200], unpacked[200];

    while (scanf("%99s", word) == 1) {
        compress(word, packed);
        expand(packed, unpacked);
        printf("%s %s\n", packed, strcmp(word, unpacked) == 0 ? "ok" : "broken");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

void compress(const char s[], char dst[])
{
    int w = 0;

    for (int i = 0; s[i] != '\0'; ) {
        int run = 1;

        while (s[i + run] == s[i]) {
            run++;
        }
        dst[w++] = s[i];
        if (run > 1) {
            w += sprintf(dst + w, "%d", run);
        }
        i += run;
    }
    dst[w] = '\0';
}

void expand(const char s[], char dst[])
{
    int w = 0;

    for (int i = 0; s[i] != '\0'; ) {
        char c = s[i++];
        int run = 0;

        while (isdigit((unsigned char)s[i])) {
            run = run * 10 + (s[i++] - '0');
        }
        if (run == 0) {
            run = 1;
        }
        while (run-- > 0) {
            dst[w++] = c;
        }
    }
    dst[w] = '\0';
}

int main(void)
{
    char word[100], packed[200], unpacked[200];

    while (scanf("%99s", word) == 1) {
        compress(word, packed);
        expand(packed, unpacked);
        printf("%s %s\n", packed, strcmp(word, unpacked) == 0 ? "ok" : "broken");
    }
    return 0;
}
---tests
stdin: aaabccd abc zzzzzzzzzzzz
stdout:
a3bc2d ok
abc ok
z12 ok
===
stdin: a aabbaa
stdout:
a ok
a2b2a2 ok
---hint
Число можно напечатать прямо в строку: `sprintf(dst + w, "%d", run)`. Функция возвращает, сколько символов записала.
---hint
При раскрытии повторов число может состоять из нескольких цифр.
````
