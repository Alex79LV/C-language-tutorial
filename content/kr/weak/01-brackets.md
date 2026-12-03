---
id: kr-weak-1
title: Как искать слабое место. Проверка скобок
summary: Готовое решение работает на обычном вводе, но ломается на краю. Где искать край: пустой ввод, конец ввода посреди конструкции, порядок вместо количества, побочные эффекты, переполнение, состояние до первого вызова. Разбор решения упражнения 1-24 — счётчики скобок и пропуск строк и комментариев.
sources: K&R 2nd ed., гл. 1.10, упр. 1-24; Керниган, Ритчи (2001), гл. 1.10; Тондо, Гимпел «The C Answer Book», 2nd ed., упр. 1-24 (с. 40–42)
---

У упражнений K&R есть опубликованные решения — книга Тондо и Гимпела «The C Answer Book». Решения в ней короткие, понятные и на обычном вводе работают. Но «работает на примере» и «работает всегда» — разные вещи. В этой части мы берём пять таких решений, ищем ввод, на котором они ломаются, и исправляем их.

Код книги здесь не приводится: каждое решение пересказано своим кодом, с той же идеей и с тем же слабым местом. Сами упражнения вы уже решали в треке — ссылки на них стоят в каждом уроке.

## Где искать слабое место

Программист проверяет то, о чём думал, когда писал. Ошибки прячутся там, о чём он не думал. Список мест, которые стоит проверять у любой функции:

| Что проверить | Пример вопроса |
|---|---|
| Пустой ввод, ноль элементов | что делает поиск в массиве из 0 элементов? |
| Один элемент, предельное значение | `INT_MAX`, `n == 1`, строка ровно в размер буфера |
| Ввод кончился посреди конструкции | файл оборвался внутри строки или комментария |
| Порядок, а не только количество | две открытые скобки и две закрытые — всегда ли это правильно? |
| Аргумент с побочным эффектом | `f(a[i++])`, если `f` — макрос |
| Переполнение в арифметике | `n * size`, `low + high` |
| Состояние до первого вызова | функцию вызвали раньше, чем инициализацию |

Найденный ввод — это **контрпример**. Он полезнее любого рассуждения: его можно запустить, показать автору и превратить в тест, чтобы ошибка не вернулась.

```quiz
? Решение прошло все примеры из условия. Что это доказывает?
- что решение правильное
+ только то, что на этих примерах оно даёт верный ответ
- что слабых мест в нём не больше одного
> Примеры из условия — обычный ввод. Слабые места обычно на краю: пустой ввод, предельные значения, оборванный ввод.
? Какой ввод в первую очередь стоит дать функции поиска в массиве?
- массив из 1000 случайных чисел
+ пустой массив и массив из одного элемента
- массив, где искомое число стоит в середине
> На случайном массиве ошибка на краю почти никогда не проявится.
```

## Упражнение 1-24: что предлагает книга

Условие (своими словами): проверить программу на Си на простейшие ошибки — непарные круглые, квадратные и фигурные скобки, с учётом кавычек, escape-последовательностей и комментариев.

Решение в книге устроено так:

- три счётчика — для `()`, `[]` и `{}`. Открывающая скобка увеличивает свой счётчик, закрывающая уменьшает. Если счётчик стал отрицательным — ошибка; если в конце он не ноль — тоже ошибка;
- встретив кавычку, программа вызывает функцию, которая читает символы до такой же кавычки (пропуская символ после `\`). Встретив `/*`, вызывает функцию, которая читает до `*/`.

Авторы честно пишут, что решение «не в полной общности». Посмотрим, что именно оно пропускает.

## Слабое место 1: счётчики не видят порядок

Три счётчика проверяют, что каждой скобки поровну. Но правильная расстановка — это ещё и **порядок**: последняя открытая скобка должна закрыться первой. Модель того же подхода:

```c
#include <stdio.h>

/* counters_ok: the "three counters" idea; 1 means "looks balanced" */
int counters_ok(const char *s)
{
    int paren = 0, brack = 0, brace = 0;

    for (; *s != '\0'; s++) {
        if (*s == '(') paren++;
        else if (*s == ')') paren--;
        else if (*s == '[') brack++;
        else if (*s == ']') brack--;
        else if (*s == '{') brace++;
        else if (*s == '}') brace--;
        if (paren < 0 || brack < 0 || brace < 0)
            return 0;
    }
    return paren == 0 && brack == 0 && brace == 0;
}

int main(void)
{
    printf("%d\n", counters_ok("f(a[1])"));
    printf("%d\n", counters_ok("f(a[1)]"));
    printf("%d\n", counters_ok(")("));
    return 0;
}
```

Вторая строка неправильная — `)` закрывает `[`, — но счётчики её пропускают: каждой скобки поровну, и ни один счётчик не ушёл в минус. Третью строку проверка «счётчик стал отрицательным» ловит.

Правильный инструмент — **стек**: открывающая скобка кладётся в стек, закрывающая снимает верхнюю и сравнивается с ней. Так проверка сделана в нашем решении [упражнения 1-24](#/l/kr-1-5).

## Слабое место 2: ввод кончился внутри строки

Функция пропуска строки в книге устроена как цикл «читать, пока не встретится та же кавычка». Своими словами:

```c norun
void skip_quote(int q)
{
    int c;

    while ((c = getchar()) != q)
        if (c == '\\')
            getchar();          /* skip the escaped character */
}
```

Если файл оборвался внутри строки (`printf("hello` — и всё), `getchar` возвращает `EOF`. `EOF` не равен кавычке, цикл продолжается, `getchar` снова возвращает `EOF` — и так бесконечно. Программа, которая должна была найти ошибку, зависает. То же с комментарием: цикл «до `*/`» никогда не кончится, если файл оборвался внутри `/* …`.

> [!TIP]
> Любой цикл вида `while ((c = getchar()) != X)` должен отдельно проверять `EOF`. Это одно из самых частых слабых мест в программах, которые читают ввод.

Учебная машина в браузере останавливает такую программу с сообщением `time limit exceeded`. Настоящая программа будет крутиться, пока её не прервут.

```quiz
? Строка `{[}]`. Что скажет проверка тремя счётчиками?
+ что скобки в порядке
- что фигурные скобки не сбалансированы
- что квадратные скобки не сбалансированы
> Каждой скобки по одной открытой и одной закрытой, ни один счётчик не ушёл в минус. Ошибку видит только стек.
? Почему цикл `while ((c = getchar()) != '"')` зависает на оборванной строке?
- `getchar` ждёт, пока пользователь нажмёт Enter
+ после конца ввода `getchar` каждый раз возвращает `EOF`, а `EOF` не равен кавычке
- `EOF` равен нулю, и цикл не может его обработать
> `EOF` — отрицательное число (обычно −1). Цикл, который ждёт определённый символ, должен проверять и его.
```

## Задачи

````task
id: kr-weak-ex-1
title: Контрпример для трёх счётчиков
---
В программе две проверки скобок: `counters_ok` — как в книге, тремя счётчиками, и `stack_ok` — стеком. Найдите строку из скобок, которую счётчики считают правильной, а стек — нет, и запишите её в `probe`.

Сами функции не меняйте: правится только строка `probe`. Программа печатает ответ обеих проверок и строку `weak spot found`, если ваш контрпример работает.
---starter
#include <stdio.h>

int counters_ok(const char *s)
{
    int paren = 0, brack = 0, brace = 0;

    for (; *s != '\0'; s++) {
        if (*s == '(') paren++;
        else if (*s == ')') paren--;
        else if (*s == '[') brack++;
        else if (*s == ']') brack--;
        else if (*s == '{') brace++;
        else if (*s == '}') brace--;
        if (paren < 0 || brack < 0 || brace < 0)
            return 0;
    }
    return paren == 0 && brack == 0 && brace == 0;
}

int stack_ok(const char *s)
{
    char stack[100];
    int top = 0;

    for (; *s != '\0'; s++) {
        if (*s == '(' || *s == '[' || *s == '{') {
            if (top == 100)
                return 0;
            stack[top++] = *s;
        } else if (*s == ')' || *s == ']' || *s == '}') {
            char want = *s == ')' ? '(' : *s == ']' ? '[' : '{';
            if (top == 0 || stack[top - 1] != want)
                return 0;
            top--;
        }
    }
    return top == 0;
}

int main(void)
{
    const char *probe = "(a[1])";       /* put your counterexample here */

    printf("counters: %s\n", counters_ok(probe) ? "ok" : "error");
    printf("stack:    %s\n", stack_ok(probe) ? "ok" : "error");
    if (counters_ok(probe) && !stack_ok(probe))
        printf("weak spot found\n");
    else
        printf("not yet\n");
    return 0;
}
---solution
#include <stdio.h>

int counters_ok(const char *s)
{
    int paren = 0, brack = 0, brace = 0;

    for (; *s != '\0'; s++) {
        if (*s == '(') paren++;
        else if (*s == ')') paren--;
        else if (*s == '[') brack++;
        else if (*s == ']') brack--;
        else if (*s == '{') brace++;
        else if (*s == '}') brace--;
        if (paren < 0 || brack < 0 || brace < 0)
            return 0;
    }
    return paren == 0 && brack == 0 && brace == 0;
}

int stack_ok(const char *s)
{
    char stack[100];
    int top = 0;

    for (; *s != '\0'; s++) {
        if (*s == '(' || *s == '[' || *s == '{') {
            if (top == 100)
                return 0;
            stack[top++] = *s;
        } else if (*s == ')' || *s == ']' || *s == '}') {
            char want = *s == ')' ? '(' : *s == ']' ? '[' : '{';
            if (top == 0 || stack[top - 1] != want)
                return 0;
            top--;
        }
    }
    return top == 0;
}

int main(void)
{
    const char *probe = "([)]";         /* put your counterexample here */

    printf("counters: %s\n", counters_ok(probe) ? "ok" : "error");
    printf("stack:    %s\n", stack_ok(probe) ? "ok" : "error");
    if (counters_ok(probe) && !stack_ok(probe))
        printf("weak spot found\n");
    else
        printf("not yet\n");
    return 0;
}
---tests
stdout:
counters: ok
stack:    error
weak spot found
---hint
Счётчикам важно только количество. Возьмите по одной скобке двух видов и закройте их не в том порядке, в каком открыли.
````

````task
id: kr-weak-ex-2
title: Строка и комментарий до конца ввода
---
Программа проверяет скобки стеком и пропускает строки, символьные константы и комментарии `/* */`. Функции пропуска написаны как в книге: `skip_quote` читает до закрывающей кавычки, `skip_comment` — до `*/`. Если ввод обрывается внутри строки или комментария, программа зависает.

Исправьте `skip_quote` и `skip_comment`: каждая возвращает 1, если нашла конец, и 0, если ввод кончился раньше. Тогда программа напечатает:

- `unterminated string`, `unterminated character constant` или `unterminated comment` — ввод кончился внутри них;
- иначе `ok` или `unbalanced` — по скобкам.

`\` внутри кавычек экранирует следующий символ, и `\` прямо перед концом ввода — тоже оборванная строка.
---starter
#include <stdio.h>

#define MAXDEPTH 100

static char open[MAXDEPTH];     /* brackets that are still open */
static int depth = 0;
static int bad = 0;             /* 1 after a wrong bracket */

/* bracket: push an opening bracket, check a closing one */
static void bracket(int c)
{
    if (c == '(' || c == '[' || c == '{') {
        if (depth < MAXDEPTH)
            open[depth++] = (char)c;
        else
            bad = 1;
    } else if (c == ')' || c == ']' || c == '}') {
        int want = c == ')' ? '(' : c == ']' ? '[' : '{';
        if (depth == 0 || open[depth - 1] != want)
            bad = 1;
        else
            depth--;
    }
}

/* skip_quote: skip a string or character constant opened by q */
static int skip_quote(int q)
{
    int c;

    while ((c = getchar()) != q)
        if (c == '\\')
            getchar();
    return 1;
}

/* skip_comment: skip the rest of a comment after the opening slash-star */
static int skip_comment(void)
{
    int prev = 0, c;

    while ((c = getchar()) != '/' || prev != '*')
        prev = c;
    return 1;
}

int main(void)
{
    int c, next;

    while ((c = getchar()) != EOF) {
        if (c == '"' || c == '\'') {
            if (!skip_quote(c)) {
                printf("unterminated %s\n", c == '"' ? "string" : "character constant");
                return 0;
            }
        } else if (c == '/') {
            next = getchar();
            if (next == '*') {
                if (!skip_comment()) {
                    printf("unterminated comment\n");
                    return 0;
                }
            } else if (next != EOF)
                ungetc(next, stdin);
        } else
            bracket(c);
    }
    printf("%s\n", bad || depth > 0 ? "unbalanced" : "ok");
    return 0;
}
---solution
#include <stdio.h>

#define MAXDEPTH 100

static char open[MAXDEPTH];     /* brackets that are still open */
static int depth = 0;
static int bad = 0;             /* 1 after a wrong bracket */

/* bracket: push an opening bracket, check a closing one */
static void bracket(int c)
{
    if (c == '(' || c == '[' || c == '{') {
        if (depth < MAXDEPTH)
            open[depth++] = (char)c;
        else
            bad = 1;
    } else if (c == ')' || c == ']' || c == '}') {
        int want = c == ')' ? '(' : c == ']' ? '[' : '{';
        if (depth == 0 || open[depth - 1] != want)
            bad = 1;
        else
            depth--;
    }
}

/* skip_quote: skip a string or character constant opened by q;
   0 if the input ends first */
static int skip_quote(int q)
{
    int c;

    while ((c = getchar()) != q) {
        if (c == EOF)
            return 0;
        if (c == '\\' && getchar() == EOF)
            return 0;
    }
    return 1;
}

/* skip_comment: skip the rest of a comment after the opening slash-star;
   0 if the input ends first */
static int skip_comment(void)
{
    int prev = 0, c;

    while ((c = getchar()) != EOF) {
        if (prev == '*' && c == '/')
            return 1;
        prev = c;
    }
    return 0;
}

int main(void)
{
    int c, next;

    while ((c = getchar()) != EOF) {
        if (c == '"' || c == '\'') {
            if (!skip_quote(c)) {
                printf("unterminated %s\n", c == '"' ? "string" : "character constant");
                return 0;
            }
        } else if (c == '/') {
            next = getchar();
            if (next == '*') {
                if (!skip_comment()) {
                    printf("unterminated comment\n");
                    return 0;
                }
            } else if (next != EOF)
                ungetc(next, stdin);
        } else
            bracket(c);
    }
    printf("%s\n", bad || depth > 0 ? "unbalanced" : "ok");
    return 0;
}
---tests
stdin: int main(void) { printf("(%d]", a[0]); }
stdout:
ok
===
stdin: char *s = "abc;\nint x = (1);
stdout:
unterminated string
===
stdin: x = 1; /* see (a\nmore text
stdout:
unterminated comment
===
stdin: c = '(
stdout:
unterminated character constant
===
stdin: x = '\''; y = (1;
stdout:
unbalanced
===
stdin: s = "a\
stdout:
unterminated string
===
stdin: a = b / c; /**/ f(x[2]) /* } */
stdout:
ok
===
stdout:
ok
---hint
В обеих функциях цикл должен кончаться не только на «своём» символе, но и на `EOF`. Удобно сначала прочитать символ, проверить `EOF`, а потом всё остальное.
---hint
После `\` вызывается ещё один `getchar()` — его результат тоже может быть `EOF`.
````
