---
id: strings-intro
title: Что такое строка
summary: Строка как массив char с нулевым символом в конце, строковые литералы, размер и длина, печать и обход по символам, почему строки нельзя присваивать и сравнивать знаками = и ==.
sources: Прата, гл. 11 («Representing Strings»); Кочан, гл. 10; Шилдт «Полный справочник по C», гл. 4; King, гл. 13.1–13.4
---

## Массив символов с нулём на конце

Отдельного типа «строка» в Си нет. **Строка** — это массив `char`, в котором после последнего символа стоит **нулевой символ** `'\0'`. Он обозначает конец:

```c debug
#include <stdio.h>

int main(void)
{
    char word[] = "Hello";

    printf("%s\n", word);
    printf("first '%c', last '%c', code after it %d\n", word[0], word[4], word[5]);
    printf("%d bytes\n", (int)sizeof word);
    return 0;
}
```

В слове пять букв, а массив занимает **шесть** байт: шестой — `'\0'`. Посмотрите на него в отладчике. Код нулевого символа — 0. Не путайте его с цифрой `'0'`, код которой 48.

Зачем нужен ноль? Функции вроде `printf` получают только адрес начала строки и печатают символы, **пока не встретят `'\0'`**. Длина строки нигде больше не хранится.

## Создание строк

```c
#include <stdio.h>

int main(void)
{
    char a[] = "cat";                       /* 4 bytes, the compiler counts */
    char b[10] = "cat";                     /* 10 bytes, the rest are zeros */
    char c[] = {'c', 'a', 't', '\0'};       /* the same, letter by letter */
    char empty[] = "";                      /* 1 byte: only '\0' */

    printf("%s %s %s [%s]\n", a, b, c, empty);
    printf("%d %d %d\n", (int)sizeof a, (int)sizeof b, (int)sizeof empty);
    return 0;
}
```

Под строку из `n` символов нужно **n + 1** байт. Забытое место для нуля — самая частая ошибка со строками.

Массив символов **без** нуля — не строка. Печатать его через `%s` нельзя: функция не найдёт конца.

```c error="runtime"
#include <stdio.h>

int main(void)
{
    char letters[3] = {'a', 'b', 'c'};      /* no '\0' */

    printf("%s\n", letters);
    return 0;
}
```

### 'a' и "a"

`'a'` — один символ, число 97. `"a"` — строка из двух байт: `'a'` и `'\0'`. Это разные типы, и перепутать их нельзя.

Соседние литералы склеиваются: `"one " "two"` — то же, что `"one two"`. Так длинную строку разбивают на несколько строчек программы.

## Обход строки

Длина заранее неизвестна, поэтому идут **до нулевого символа**:

```c debug
#include <stdio.h>

int main(void)
{
    char s[] = "pointer";
    int length = 0;

    for (int i = 0; s[i] != '\0'; i++) {
        length++;
    }
    printf("\"%s\" has %d characters\n", s, length);

    for (int i = length - 1; i >= 0; i--) {     /* backwards */
        putchar(s[i]);
    }
    putchar('\n');
    return 0;
}
```

Условие часто сокращают до `s[i]`: нулевой символ — ложь, любой другой — истина.

Строку можно менять посимвольно и даже **укоротить**, записав ноль в середину:

```c debug
#include <stdio.h>

int main(void)
{
    char s[] = "Hello, world";

    s[0] = 'J';
    printf("%s\n", s);
    s[5] = '\0';                    /* the string ends here now */
    printf("%s\n", s);
    printf("the array is still %d bytes\n", (int)sizeof s);
    return 0;
}
```

## Что со строками делать нельзя

Строка — массив, поэтому для неё не работают привычные знаки:

| Неправильно | Почему | Правильно |
|---|---|---|
| `b = a;` | массив нельзя присвоить | `strcpy(b, a)` |
| `a == b` | сравниваются **адреса**, а не буквы | `strcmp(a, b) == 0` |
| `a + b` | складывать адреса нельзя | `strcat(a, b)` |

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    char a[] = "yes", b[] = "yes";

    printf("a == b:  %d\n", a == b);                    /* different arrays */
    printf("strcmp:  %d\n", strcmp(a, b) == 0);
    return 0;
}
```

Функции `strcpy`, `strcmp` и другие — из `<string.h>`. Им посвящён урок 6.3.

## Печать

- `printf("%s", s)` — строка; `%20s` — в поле шириной 20, `%-20s` — с выравниванием влево, `%.3s` — не больше трёх символов;
- `puts(s)` — строка и перевод строки;
- `putchar(c)` — один символ.

```c
#include <stdio.h>

int main(void)
{
    char s[] = "keyboard";

    printf("[%12s]\n[%-12s]\n[%.3s]\n", s, s, s);
    puts(s);
    return 0;
}
```

Никогда не пишите `printf(s)`: если в строке окажется `%`, функция примет его за спецификатор. Правильно `printf("%s", s)`.

```quiz
? Сколько байт нужно для строки `"C language"`?
= 11

? Чем отличается `'x'` от `"x"`?
+ первое — символ, второе — строка из двух байт
- ничем
- первое — строка

? Чему равен размер `char s[] = "ab\n";`?
= 4
> `a`, `b`, перевод строки и нулевой символ.

? Что напечатает программа?
| char s[] = "program";
| s[3] = '\0';
| printf("%s", s);
= pro

? Почему `if (a == b)` не сравнивает строки?
+ сравниваются адреса массивов
- нужно писать `a = b`
- сравниваются только первые символы

? Какой символ обозначает конец строки?
+ `'\0'`
- `'0'`
- `'\n'`
```

## Практика

````task
id: char-counts
title: Посчитать символ
---
Напишите функцию `int count_char(const char s[], char c)` — сколько раз символ встречается в строке, и `int length(const char s[])` — длину строки. Функции из `<string.h>` не используйте.
---starter
#include <stdio.h>

int length(const char s[])
{
    return 0;
}

int count_char(const char s[], char c)
{
    return 0;
}

int main(void)
{
    char word[100], c;

    while (scanf("%99s %c", word, &c) == 2) {
        printf("%s: length %d, '%c' x %d\n", word, length(word), c, count_char(word, c));
    }
    return 0;
}
---solution
#include <stdio.h>

int length(const char s[])
{
    int n = 0;

    while (s[n] != '\0') {
        n++;
    }
    return n;
}

int count_char(const char s[], char c)
{
    int count = 0;

    for (int i = 0; s[i] != '\0'; i++) {
        if (s[i] == c) {
            count++;
        }
    }
    return count;
}

int main(void)
{
    char word[100], c;

    while (scanf("%99s %c", word, &c) == 2) {
        printf("%s: length %d, '%c' x %d\n", word, length(word), c, count_char(word, c));
    }
    return 0;
}
---rules
forbid /\bstrlen\s*\(/ Функция `strlen` не используется.
---tests
stdin: banana a hello z x x
stdout:
banana: length 6, 'a' x 3
hello: length 5, 'z' x 0
x: length 1, 'x' x 1
===
stdin: mississippi s
stdout:
mississippi: length 11, 's' x 4
---hint
Идите по индексам, пока `s[i] != '\0'`.
````

````task
id: word-palindrome
title: Слово-палиндром
---
Напишите функцию `bool is_palindrome(const char s[])` — читается ли слово одинаково в обе стороны. Регистр букв не важен: `Level` — палиндром. Программа читает слова и печатает `yes` или `no`.
---starter
#include <stdio.h>
#include <stdbool.h>
#include <ctype.h>

bool is_palindrome(const char s[])
{
    return false;
}

int main(void)
{
    char word[100];

    while (scanf("%99s", word) == 1) {
        printf("%s\n", is_palindrome(word) ? "yes" : "no");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>
#include <ctype.h>

bool is_palindrome(const char s[])
{
    int last = 0;

    while (s[last] != '\0') {
        last++;
    }
    last--;
    for (int i = 0; i < last; i++, last--) {
        if (tolower((unsigned char)s[i]) != tolower((unsigned char)s[last])) {
            return false;
        }
    }
    return true;
}

int main(void)
{
    char word[100];

    while (scanf("%99s", word) == 1) {
        printf("%s\n", is_palindrome(word) ? "yes" : "no");
    }
    return 0;
}
---tests
stdin: Level radar hello a Abba ab
stdout:
yes
yes
no
yes
yes
no
===
stdin: 12321 AbCdC
stdout:
yes
no
---hint
Сравнивайте первый символ с последним, второй с предпоследним — до середины. Последний индекс равен длине минус один.
````
