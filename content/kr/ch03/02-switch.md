---
id: kr-3-2
title: Инструкция switch
summary: Множественный выбор по целому значению, метки case, default и «проваливание» в следующую ветку. Раздел 3.4, упражнение 3-2.
sources: K&R 2nd ed., гл. 3.4; Керниган, Ритчи (2001), гл. 3.4; Expert C Programming (van der Linden), гл. 2 «It's not a bug, it's a language feature» — о break в switch
---

## 3.4. switch

`switch` выбирает ветку по совпадению целого выражения с одной из **константных** меток:

```c norun
switch (expression) {
case const-expr: statements
case const-expr: statements
default: statements
}
```

- Метки `case` — целые константы или константные выражения (символы тоже подходят: это целые числа). Повторяться они не могут.
- `default` выполняется, если не подошла ни одна метка. Его можно не писать, тогда при несовпадении ничего не происходит.
- Порядок меток любой.

Перепишем подсчёт цифр из главы 1 через `switch`:

```c debug stdin="K&R 2nd ed., 1988\n"
#include <stdio.h>

int main(void)
{
    int c, nwhite = 0, nother = 0;
    int ndigit[10] = {0};

    while ((c = getchar()) != EOF) {
        switch (c) {
        case '0': case '1': case '2': case '3': case '4':
        case '5': case '6': case '7': case '8': case '9':
            ndigit[c - '0']++;
            break;
        case ' ':
        case '\n':
        case '\t':
            nwhite++;
            break;
        default:
            nother++;
            break;
        }
    }
    printf("digits =");
    for (int i = 0; i < 10; i++)
        printf(" %d", ndigit[i]);
    printf(", white space = %d, other = %d\n", nwhite, nother);
    return 0;
}
```

### Проваливание

Метки `case` — это просто **точки входа**. Выполнение начинается с подходящей метки и идёт дальше, через все следующие ветки, пока не встретит `break` (или `return`). Поэтому несколько меток подряд (`case ' ': case '\n':`) делят одну ветку. И поэтому забытый `break` — классическая ошибка:

```c
#include <stdio.h>

int main(void)
{
    for (int level = 1; level <= 3; level++) {
        printf("level %d:", level);
        switch (level) {
        case 1:
            printf(" one");     /* no break: falls through! */
        case 2:
            printf(" two");
            break;
        case 3:
            printf(" three");
            break;
        }
        printf("\n");
    }
    return 0;
}
```

Для `level = 1` напечатается `one two`. Книга советует:

- ставить `break` в конце **каждой** ветки, даже последней — пригодится, когда добавят новую;
- если проваливание задумано, обязательно писать об этом комментарий.

> [!NOTE]
> В книге *Expert C Programming* (в библиотеке, «разное по си») приведена статистика: проваливание нужно примерно в 3% случаев, а в остальных 97% `break` обязателен. Поэтому в C23 добавили атрибут `[[fallthrough]];`, а gcc с флагом `-Wimplicit-fallthrough` предупреждает о каждом проваливании без такой пометки.

`switch` или `else-if`? `switch` подходит, когда сравнивается **одно** целое выражение с набором **констант**. Диапазоны (`x > 10`), строки и вещественные числа — только через `else-if`.

```quiz
? Что напечатает фрагмент при `n = 2`?
| switch (n) {
| case 1: printf("a");
| case 2: printf("b");
| case 3: printf("c"); break;
| default: printf("d");
| }
= bc
> Выполнение начинается с `case 2` и проваливается до первого `break`.

? Что из этого допустимо в качестве метки `case`?
+ `'x'`
+ `2 * 8 + 1`
- `n` (переменная)
- `"yes"`
> Метка — целое константное выражение. Символ — целая константа. Переменная и строка не подходят.

? Что произойдёт, если значение не совпало ни с одной меткой, а `default` нет?
- ошибка выполнения
+ ничего: `switch` просто пропускается
- выполнится первая ветка
> `default` необязателен.
```

## Упражнение 3-2

````task
id: kr-ex-3-2
title: Упражнение 3-2. escape и unescape
---
Напишите функцию `escape(s, t)`, которая копирует строку `t` в `s`, превращая невидимые символы в управляющие последовательности: перевод строки — в два символа `\n`, табуляцию — в `\t`. Используйте `switch`.

Затем напишите обратную функцию `unescape(s, t)`: она превращает последовательности `\n` и `\t` обратно в настоящие символы.

Программа читает **весь** ввод в строку, печатает результат `escape` и перевод строки, а затем результат `unescape`, применённого к полученной строке. Значит, после первой строки вывода должен повториться исходный ввод.

Ввод `a<TAB>b` (с переводом строки в конце) → вывод:

```text
a\tb\n
a	b
```
---starter
#include <stdio.h>

#define MAX 1000

void escape(char s[], const char t[])
{

}

void unescape(char s[], const char t[])
{

}

int main(void)
{
    char in[MAX], esc[2 * MAX], back[MAX];
    int c, n = 0;

    while (n < MAX - 1 && (c = getchar()) != EOF)
        in[n++] = c;
    in[n] = '\0';

    escape(esc, in);
    printf("%s\n", esc);
    unescape(back, esc);
    printf("%s", back);
    return 0;
}
---solution
#include <stdio.h>

#define MAX 1000

void escape(char s[], const char t[])
{
    int i, j;

    for (i = j = 0; t[i] != '\0'; i++) {
        switch (t[i]) {
        case '\n':
            s[j++] = '\\';
            s[j++] = 'n';
            break;
        case '\t':
            s[j++] = '\\';
            s[j++] = 't';
            break;
        default:
            s[j++] = t[i];
            break;
        }
    }
    s[j] = '\0';
}

void unescape(char s[], const char t[])
{
    int i, j;

    for (i = j = 0; t[i] != '\0'; i++) {
        if (t[i] == '\\') {
            switch (t[i + 1]) {
            case 'n':
                s[j++] = '\n';
                i++;
                break;
            case 't':
                s[j++] = '\t';
                i++;
                break;
            default:
                s[j++] = t[i];
                break;
            }
        } else
            s[j++] = t[i];
    }
    s[j] = '\0';
}

int main(void)
{
    char in[MAX], esc[2 * MAX], back[MAX];
    int c, n = 0;

    while (n < MAX - 1 && (c = getchar()) != EOF)
        in[n++] = c;
    in[n] = '\0';

    escape(esc, in);
    printf("%s\n", esc);
    unescape(back, esc);
    printf("%s", back);
    return 0;
}
---tests
stdin: a\tb
stdout:
a\tb\n
a	b
===
stdin: line one\nline\ttwo
stdout:
line one\nline\ttwo\n
line one
line	two
---hint
В `escape` два индекса: `i` по `t` и `j` по `s`. Для `'\n'` записывайте два символа: `s[j++] = '\\'; s[j++] = 'n';`.
---hint
В `unescape` встретив `'\\'`, посмотрите на следующий символ `t[i + 1]` через `switch`. Если это `n` или `t`, запишите один настоящий символ и пропустите лишний (`i++`).
````
