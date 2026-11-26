---
id: char-loops
title: Обработка текста по символам
summary: Цикл while ((c = getchar()) != EOF), почему c имеет тип int, функции из ctype.h, подсчёт строк и слов, преобразование текста на лету.
sources: Прата, гл. 7 (getchar и putchar, ctype.h, программа подсчёта слов) и 8; Кочан, гл. 10; King, гл. 7.3; K&R, разд. 1.5
---

## Символ за символом

`getchar()` читает один символ, `putchar(c)` печатает. Вместе с циклом этого хватает, чтобы обработать текст любой длины:

```c debug stdin="Hi!\nBye.\n"
#include <stdio.h>

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {
        putchar(c);
    }
    return 0;
}
```

Разберём условие. Сначала выполняется присваивание `c = getchar()`, и его значение — прочитанный символ — сравнивается с `EOF`. **Скобки обязательны**: `!=` сильнее `=`, и без них в `c` попал бы результат сравнения, 0 или 1.

### Почему int, а не char

`EOF` (*end of file*) — особое значение «символов больше нет», обычно −1. Чтобы отличить его от любого из 256 символов, нужен тип шире `char`. Поэтому `getchar` возвращает `int`, и переменная должна быть `int`.

## ctype.h: какой это символ

Заголовок `<ctype.h>` содержит готовые проверки. Они возвращают ноль или не ноль:

| Функция | Истина для |
|---|---|
| `isalpha(c)` | букв |
| `isdigit(c)` | цифр |
| `isalnum(c)` | букв и цифр |
| `isspace(c)` | пробела, табуляции, перевода строки |
| `isupper(c)`, `islower(c)` | заглавных, строчных букв |
| `ispunct(c)` | знаков препинания |

`toupper(c)` и `tolower(c)` возвращают букву в другом регистре, а остальные символы — без изменений.

```c stdin="Room 101, floor 3!\n"
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c, letters = 0, digits = 0, spaces = 0, others = 0;

    while ((c = getchar()) != EOF) {
        if (isalpha(c))
            letters++;
        else if (isdigit(c))
            digits++;
        else if (isspace(c))
            spaces++;
        else
            others++;
    }
    printf("letters %d, digits %d, spaces %d, others %d\n", letters, digits, spaces, others);
    return 0;
}
```

Функции `ctype.h` в обычных условиях понимают только латиницу: русские буквы в UTF-8 занимают по два байта, и каждый байт для них — «не буква».

## Преобразование на лету

```c stdin="Hello, World 2024\n"
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {
        putchar(toupper(c));
    }
    return 0;
}
```

Программы, которые читают текст и печатают его изменённым, называют **фильтрами**. Из таких маленьких программ состоят командные строки UNIX.

## Запомнить состояние: подсчёт слов

Слово — последовательность символов без пробелов. Программа должна помнить, находится ли она **внутри слова**: новое слово начинается, когда после пробела встретился не пробел.

```c debug stdin="one  two\nthree\n"
#include <stdio.h>
#include <ctype.h>
#include <stdbool.h>

int main(void)
{
    int c, chars = 0, words = 0, lines = 0;
    bool in_word = false;

    while ((c = getchar()) != EOF) {
        chars++;
        if (c == '\n')
            lines++;
        if (isspace(c)) {
            in_word = false;
        } else if (!in_word) {
            in_word = true;             /* a word begins here */
            words++;
        }
    }
    printf("%d lines, %d words, %d characters\n", lines, words, chars);
    return 0;
}
```

Переменная `in_word` — **состояние** программы. Одного символа недостаточно, чтобы принять решение: нужно знать, что было раньше. Это простейший **конечный автомат**.

> [!EMBEDDED]
> Так же разбирают данные, приходящие по UART: символы поступают по одному, а программа помнит состояние — ждёт начала сообщения, читает длину, читает данные, проверяет сумму.

## Строка за строкой

Чтобы обработать одну строку, условие дополняют проверкой `'\n'`:

```c stdin="12345 plus 678\nsecond line\n"
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c, sum = 0;

    while ((c = getchar()) != '\n' && c != EOF) {
        if (isdigit(c)) {
            sum += c - '0';             /* the character '7' becomes the number 7 */
        }
    }
    printf("sum of digits in the first line: %d\n", sum);
    return 0;
}
```

Проверка `EOF` нужна и здесь: последняя строка может кончиться без `'\n'`.

```quiz
? Какого типа должна быть переменная `c` в `c = getchar()`?
+ `int`
- `char`
- `unsigned char`
> Иначе `EOF` нельзя отличить от обычного символа.

? Зачем скобки в `(c = getchar()) != EOF`?
+ без них сначала выполнится сравнение, и в `c` попадёт 0 или 1
- для красоты
- иначе `getchar` не вызовется

? Чему равно `'8' - '0'`?
= 8

? Что вернёт `toupper('5')`?
+ `'5'`
- 0
- ошибку

? Сколько слов насчитает программа из урока в тексте `a, b c`?
= 3
> `a,` — тоже слово: запятая не пробел.
```

## Практика

````task
id: count-vowels
title: Гласные
---
Посчитайте в тексте гласные (`a e i o u` в любом регистре) и остальные буквы. Напечатайте `vowels 3, consonants 5`.
---starter
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c;

    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c, vowels = 0, consonants = 0;

    while ((c = getchar()) != EOF) {
        if (isalpha(c)) {
            switch (tolower(c)) {
            case 'a': case 'e': case 'i': case 'o': case 'u':
                vowels++;
                break;
            default:
                consonants++;
                break;
            }
        }
    }
    printf("vowels %d, consonants %d\n", vowels, consonants);
    return 0;
}
---tests
stdin: Hello, World!
stdout:
vowels 3, consonants 7
===
stdin: AEIOU xyz 123\nup
stdout:
vowels 6, consonants 4
===
stdin: 42 !!!
stdout:
vowels 0, consonants 0
---hint
Приведите букву к строчной через `tolower` — тогда вариантов вдвое меньше. Для выбора удобен `switch`.
````

````task
id: caesar
title: Шифр Цезаря
---
Первое число во вводе — сдвиг (от 0 до 25), затем с новой строки идёт текст. Замените каждую латинскую букву на букву, стоящую в алфавите на `shift` позиций дальше; после `z` снова идёт `a`. Регистр сохраняется, остальные символы не меняются. Для сдвига 3 `xyz Abc!` превращается в `abc Def!`.
---starter
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int shift, c;

    scanf("%d", &shift);
    while ((c = getchar()) != '\n' && c != EOF) {
        ;       /* skip the rest of the first line */
    }

    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int shift, c;

    scanf("%d", &shift);
    while ((c = getchar()) != '\n' && c != EOF) {
        ;       /* skip the rest of the first line */
    }
    while ((c = getchar()) != EOF) {
        if (islower(c)) {
            c = (c - 'a' + shift) % 26 + 'a';
        } else if (isupper(c)) {
            c = (c - 'A' + shift) % 26 + 'A';
        }
        putchar(c);
    }
    return 0;
}
---tests
stdin: 3\nxyz Abc!
stdout:
abc Def!
===
stdin: 13\nUryyb, Jbeyq\nvg jbexf
stdout:
Hello, World
it works
===
stdin: 0\nsame 123
stdout:
same 123
===
stdin: 25\nBa
stdout:
Az
---hint
Номер буквы в алфавите — `c - 'a'` (от 0 до 25). Чтобы после `z` начать сначала, возьмите остаток от деления на 26.
````

````task
id: capitalize-words
title: Каждое Слово С Большой Буквы
---
Напечатайте текст, в котором первая буква каждого слова заглавная, а остальные строчные. Слова разделены пробельными символами, сами они не меняются.
---starter
#include <stdio.h>
#include <ctype.h>
#include <stdbool.h>

int main(void)
{
    int c;

    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>
#include <stdbool.h>

int main(void)
{
    int c;
    bool in_word = false;

    while ((c = getchar()) != EOF) {
        if (isspace(c)) {
            in_word = false;
            putchar(c);
        } else if (in_word) {
            putchar(tolower(c));
        } else {
            in_word = true;
            putchar(toupper(c));
        }
    }
    return 0;
}
---tests
stdin: hello wORLD\nthe c   LANGUAGE
stdout:
Hello World
The C   Language
===
stdin: 3d model x2
stdout:
3d Model X2
---hint
Заведите состояние `in_word`, как в подсчёте слов. Заглавной делается буква, на которой слово начинается.
````
