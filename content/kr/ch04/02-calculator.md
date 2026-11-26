---
id: kr-4-2
title: Внешние переменные. Калькулятор
summary: Калькулятор в обратной польской записи — первая большая программа книги. Стек на внешних переменных, getop, getch и ungetch. Раздел 4.3, упражнения 4-3…4-11.
sources: K&R 2nd ed., гл. 4.3; Керниган, Ритчи (2001), гл. 4.3; Тондо, Гимпел «Книга ответов», упр. 4-3…4-11
---

## 4.3. Внешние переменные

Внешние переменные определены вне всех функций и доступны многим функциям сразу. Они удобны, когда несколько функций работают с общими данными, а ни одна из них не вызывает другую. Передавать такие данные через длинные списки параметров неудобно.

Книга показывает это на **калькуляторе в обратной польской записи** (*reverse Polish notation*, RPN). Операция в ней записывается **после** операндов:

| Обычная запись | Обратная польская |
|---|---|
| `(1 - 2) * (4 + 5)` | `1 2 - 4 5 + *` |
| `3 + 4 * 5` | `3 4 5 * +` |

Скобки не нужны: порядок вычислений однозначен. Вычисляется всё с помощью **стека**:

- число кладётся (*push*) на вершину стека;
- операция снимает (*pop*) нужное число операндов, выполняет действие и кладёт результат обратно;
- в конце строки на вершине лежит ответ.

Так работали калькуляторы Hewlett-Packard, язык PostScript и виртуальная машина Java.

### Структура программы

```text
while (следующий оператор или операнд не конец файла)
    if (число)
        положить в стек
    else if (операция)
        снять операнды
        выполнить операцию
        положить результат
    else if (перевод строки)
        снять и напечатать вершину стека
    else
        ошибка
```

Стек нужен и `push`, и `pop`, но не `main`. Поэтому сам стек — **внешние** переменные рядом с `push` и `pop`, а `main` о нём ничего не знает. Наша версия программы:

```c debug stdin="1 2 - 4 5 + *\n3 4 5 * +\n10 4 /\n"
#include <stdio.h>
#include <stdlib.h>     /* for atof() */
#include <ctype.h>

#define MAXOP   100     /* max length of an operand or operator */
#define NUMBER  '0'     /* signal that a number was found */

int getop(char s[]);
void push(double f);
double pop(void);

/* reverse Polish calculator: one expression per line */
int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':                   /* order matters: left - right */
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

/* ---- the value stack ---- */
#define MAXVAL 100

int depth = 0;          /* number of values on the stack */
double stack[MAXVAL];

/* push: put f on top of the stack */
void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

/* pop: take the top value off the stack */
double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

/* ---- input with one-character lookahead ---- */
#define BUFSIZE 100

char buf[BUFSIZE];      /* pushed-back characters */
int bufp = 0;           /* next free position in buf */

int getch(void)         /* get a (possibly pushed-back) character */
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)     /* push a character back on input */
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

/* getop: read the next operator or numeric operand into s */
int getop(char s[])
{
    int c, i = 0;

    do                          /* skip blanks */
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {      /* an operator, newline or EOF */
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {                /* integer part */
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')                       /* fraction part */
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);     /* we read one character too far */
    return NUMBER;
}
```

Запустите программу кнопкой **Debug** и откройте внешние переменные (раздел **Global & static**). Видно, как числа ложатся в `stack`, а `depth` растёт и уменьшается. Кнопка **Step over** выполняет вызовы `getop` и `push` целиком, не заходя внутрь.

### Что здесь важно

**Порядок операндов.** Для `+` и `*` порядок не важен, поэтому `push(pop() + pop())` работает. Для `-` и `/` важен. А порядок, в котором вычисляются два вызова `pop()` в одном выражении, **не определён** (урок K2.4). Поэтому правый операнд сначала снимается в отдельную переменную.

**getch и ungetch.** Программа часто узнаёт, что прочитала достаточно, только прочитав **лишний** символ. Например, число `123` заканчивается, когда встречается пробел или `\n`. Этот лишний символ нужно «вернуть» во ввод, чтобы его прочитал следующий вызов. Пара функций `getch`/`ungetch` делает это через общий буфер `buf`. В стандартной библиотеке для этого есть `ungetc(c, stdin)`, но она гарантирует возврат только одного символа.

**Почему стек и буфер внешние.** Если бы `stack` был локальной переменной `main`, его пришлось бы передавать в каждый `push` и `pop`. Внешние переменные позволяют скрыть стек от `main`. Скрыть его ещё и от остальных функций файла поможет `static` (урок K4.3).

```quiz
? Как записать `(2 + 3) * 4` в обратной польской записи?
+ `2 3 + 4 *`
- `2 + 3 4 *`
- `* + 2 3 4`
> Сначала операнды `2 3`, затем `+`, затем `4` и `*`.

? Что напечатает калькулятор для строки `8 2 /`?
= = 4
> Правый операнд 2 снимается первым, затем 8 / 2 = 4. Формат вывода — `= %.8g`.

? Почему нельзя написать `push(pop() - pop());`?
+ порядок вычисления двух вызовов `pop()` не определён, и операнды могут поменяться местами
- нельзя дважды вызывать функцию в одном выражении
- `push` не принимает выражения
> Для `+` и `*` это неважно, для `-` и `/` — критично.

? Зачем `getop` вызывает `ungetch(c)` после числа?
- чтобы удалить символ
+ символ, на котором закончилось число, принадлежит следующей лексеме, и его нужно вернуть во ввод
- чтобы напечатать символ
> Например, в `12\n` чтение числа останавливается на `\n`, и этот `\n` должен попасть в `main` как команда «напечатать результат».
```

## Упражнения: расширяем калькулятор

Во всех задачах ниже заготовка — программа из этого урока. Все команды разделяются пробелами. Результат каждой строки печатается как `= %.8g`.

````task
id: kr-ex-4-3
title: Упражнение 4-3. Остаток и отрицательные числа
---
Добавьте:

1. операцию `%` — остаток от деления. Для вещественных чисел используйте `fmod` из `<math.h>`. Деление на ноль сообщает `error: zero divisor`;
2. отрицательные числа: `-` перед цифрой или точкой — знак числа (`-4`, `-.5`), а отдельно стоящий `-` — вычитание.

`3 -4 -` → `= 7`, `10 3 %` → `= 1`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <math.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <math.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '%':
            right = pop();
            if (right != 0.0)
                push(fmod(pop(), right));
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (c == '-') {                 /* minus sign or operator? */
        int next = getch();
        if (isdigit(next) || next == '.') {
            s[i++] = '-';
            c = next;
        } else {
            if (next != EOF)
                ungetch(next);
            s[0] = '-';
            s[1] = '\0';
            return '-';
        }
    }
    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---tests
stdin: 3 -4 -\n10 3 %\n-7 2 %\n-.5 4 *\n5 2 -\n
stdout:
= 7
= 1
= -1
= -2
= 3
===
stdin: 7.5 2 %\n1 0 %
stdout:
= 1.5
error: zero divisor
= 1
---hint
Для `%` скопируйте ветку `/` и замените деление на `fmod(pop(), right)`.
---hint
В `getop`, встретив `-`, прочитайте следующий символ. Если это цифра или `.`, минус — часть числа: запишите его в `s` и продолжайте собирать цифры. Иначе верните символ во ввод через `ungetch` и сообщите об операции `'-'`.
````

````task
id: kr-ex-4-4
title: Упражнение 4-4. Команды для стека
---
Добавьте команды:

| Команда | Действие |
|---|---|
| `?` | напечатать вершину стека, не снимая её: `top: %.8g` |
| `d` | продублировать вершину |
| `s` | поменять местами два верхних элемента |
| `c` | очистить стек |

`3 4 s -` → `= 1` (стало `4 3 -`), `5 d *` → `= 25`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);
double top(void);
void clear(void);

int main(void)
{
    int type;
    double right, a, b;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '?':
            printf("top: %.8g\n", top());
            break;
        case 'd':
            a = top();
            push(a);
            break;
        case 's':
            a = pop();
            b = pop();
            push(a);
            push(b);
            break;
        case 'c':
            clear();
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

double top(void)
{
    if (depth > 0)
        return stack[depth - 1];
    printf("error: stack empty\n");
    return 0.0;
}

void clear(void)
{
    depth = 0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---tests
stdin: 3 4 s -\n5 d *\n1 2 c 7\n9 ?\n
stdout:
= 1
= 25
= 7
top: 9
= 9
---hint
Добавьте рядом с `push`/`pop` функции `top()` (вернуть `stack[depth - 1]`, не уменьшая `depth`) и `clear()` (`depth = 0`). Внешние переменные стека видны им напрямую.
---hint
Обмен: снять два значения в переменные `a` и `b` и положить обратно в обратном порядке.
````

````task
id: kr-ex-4-5
title: Упражнение 4-5. sin, exp, pow
---
Добавьте функции из `<math.h>`: `sin` (снимает одно число), `exp` (одно число) и `pow` (два числа: `x y pow` = xʸ). Имена функций записываются строчными латинскими буквами. Неизвестное имя — `error: unknown command <имя>`.

Для этого `getop` должна уметь читать **слова**: последовательность строчных букв. Верните для слова особый код, например `#define NAME 'n'`, а само слово — в `s`.

`2 10 pow` → `= 1024`, `0 sin` → `= 0`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <string.h>
#include <math.h>

#define MAXOP   100
#define NUMBER  '0'
#define NAME    'n'     /* signal that a name was found */

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <string.h>
#include <math.h>

#define MAXOP   100
#define NUMBER  '0'
#define NAME    'n'     /* signal that a name was found */

int getop(char s[]);
void push(double f);
double pop(void);
void mathfunc(const char s[]);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case NAME:
            mathfunc(s);
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

/* mathfunc: apply the library function named s */
void mathfunc(const char s[])
{
    double y;

    if (strcmp(s, "sin") == 0)
        push(sin(pop()));
    else if (strcmp(s, "exp") == 0)
        push(exp(pop()));
    else if (strcmp(s, "pow") == 0) {
        y = pop();
        push(pow(pop(), y));
    } else
        printf("error: unknown command %s\n", s);
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (islower(c)) {               /* a name */
        while (islower(c)) {
            s[i++] = (char)c;
            c = getch();
        }
        s[i] = '\0';
        if (c != EOF)
            ungetch(c);
        return NAME;
    }
    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---tests
stdin: 2 10 pow\n0 sin\n1 exp\n2 0.5 pow 2 pow\n1 cos\n
stdout:
= 1024
= 0
= 2.7182818
= 2
error: unknown command cos
= 1
---hint
В `getop`, если первый непробельный символ — строчная буква, собирайте буквы в `s`, верните лишний символ через `ungetch` и верните `NAME`.
---hint
В `main` для `NAME` сравните `s` со строками `"sin"`, `"exp"`, `"pow"` с помощью `strcmp` (равны, если результат 0). Для `pow` правый операнд, как и у `-`, снимается первым.
````

````task
id: kr-ex-4-6
title: Упражнение 4-6. Переменные
---
Добавьте 26 переменных с именами `A`…`Z` (изначально равны 0) и запоминание последнего напечатанного результата.

| Запись | Действие |
|---|---|
| `A`…`Z` | положить значение переменной в стек |
| `=` | присваивание: в `3 A =` снимает значение, положенное `A`, затем снимает `3`, записывает его в `A` и кладёт в стек |
| `v` | положить последнее напечатанное значение |

```text
3 A =
A A *
v 2 *
B 1 +
```

вывод:

```text
= 3
= 9
= 18
= 1
```
---starter
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>

#define MAXOP   100
#define NUMBER  '0'

int getop(char s[]);
void push(double f);
double pop(void);

int main(void)
{
    int type, var = 0;          /* last variable seen */
    double right, last = 0.0;   /* last printed value */
    double vars[26] = {0};
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '=':
            pop();                  /* the value pushed by the variable */
            if (var >= 'A' && var <= 'Z') {
                vars[var - 'A'] = pop();
                push(vars[var - 'A']);
            } else
                printf("error: no variable name\n");
            break;
        case 'v':
            push(last);
            break;
        case '\n':
            last = pop();
            printf("= %.8g\n", last);
            break;
        default:
            if (type >= 'A' && type <= 'Z') {
                push(vars[type - 'A']);
                var = type;
            } else
                printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100
int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100
char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---tests
stdin: 3 A =\nA A *\nv 2 *\nB 1 +\n
stdout:
= 3
= 9
= 18
= 1
===
stdin: 2.5 X =\n10 Y =\nX Y * v +\n
stdout:
= 2.5
= 10
= 35
---hint
Заведите в `main` массив `double vars[26]`, переменную `var` для последней встреченной буквы и `last` для последнего результата.
---hint
Заглавная буква придёт из `getop` как обычный символ — в ветку `default`. Там проверьте `type >= 'A' && type <= 'Z'`.
````

## Упражнения: getch и ungetch

````task
id: kr-ex-4-7
title: Упражнение 4-7. ungets
---
Напишите функцию `ungets(s)`, которая возвращает во ввод **целую строку**, так что следующие вызовы `getch` прочитают её символы по порядку. Подумайте: должна ли `ungets` знать про `buf` и `bufp` или ей достаточно вызывать `ungetch`?

Проверочная программа возвращает во ввод строку `"one two\n"`, а потом копирует весь ввод через `getch`.

Ввод `rest` → вывод:

```text
one two
rest
```
---starter
#include <stdio.h>
#include <string.h>

#define BUFSIZE 100

char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

/* ungets: push back an entire string */
void ungets(const char s[])
{

}

int main(void)
{
    int c;

    ungets("one two\n");
    while ((c = getch()) != EOF)
        putchar(c);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define BUFSIZE 100

char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

/* ungets: push back an entire string; the last character goes first */
void ungets(const char s[])
{
    int len = (int)strlen(s);

    while (len > 0)
        ungetch(s[--len]);
}

int main(void)
{
    int c;

    ungets("one two\n");
    while ((c = getch()) != EOF)
        putchar(c);
    return 0;
}
---tests
stdin: rest
stdout:
one two
rest
===
stdin: a\nb
stdout:
one two
a
b
---hint
Буфер работает как стек: последний возвращённый символ читается первым. Значит, строку нужно возвращать с **конца**.
---hint
`ungets` достаточно вызывать `ungetch`. Тогда она не зависит от устройства буфера и не дублирует проверку переполнения.
````

````task
id: kr-ex-4-8
title: Упражнение 4-8. Возврат одного символа
---
Пусть во ввод никогда не возвращается больше одного символа. Перепишите `getch` и `ungetch` без массива: хватит одной переменной. Как отметить, что в ней сейчас ничего нет?

Проверочная программа печатает каждый прочитанный символ, а после `x` возвращает во ввод `y`.

Ввод `axbx` → вывод `axybxy`.
---starter
#include <stdio.h>

/* rewrite with a single variable instead of an array */
int getch(void)
{

}

void ungetch(int c)
{

}

int main(void)
{
    int c;

    while ((c = getch()) != EOF) {
        putchar(c);
        if (c == 'x')
            ungetch('y');
    }
    return 0;
}
---solution
#include <stdio.h>

#define EMPTY (-2)          /* no character is pushed back (not EOF, not a char) */

int saved = EMPTY;

int getch(void)
{
    int c;

    if (saved != EMPTY) {
        c = saved;
        saved = EMPTY;
        return c;
    }
    return getchar();
}

void ungetch(int c)
{
    if (saved != EMPTY)
        printf("ungetch: too many characters\n");
    else
        saved = c;
}

int main(void)
{
    int c;

    while ((c = getch()) != EOF) {
        putchar(c);
        if (c == 'x')
            ungetch('y');
    }
    return 0;
}
---tests
stdin: axbx
stdout:
axybxy
===
stdin: xx
stdout:
xyxy
---hint
Одна переменная `int saved` и специальное значение «пусто», которое не совпадает ни с символом, ни с `EOF`. Например, −2.
````

### Упражнение 4-9

> Наши `getch` и `ungetch` неправильно обрабатывают возвращённый `EOF`. Решите, как они должны себя вести, и исправьте их.

Буфер `buf` имеет тип `char`, а `EOF` — это −1. Если `char` беззнаковый (так на ARM), записанный в буфер `EOF` превратится в 255 и перестанет быть `EOF`. Если знаковый (как у нас), беда случится с обычным байтом 255: после возврата во ввод он прочитается как −1, то есть как `EOF`. В обоих случаях `char` не может различить «символ 255» и «конец файла». Это та же причина, по которой результат `getchar()` хранят в `int`.

````task
id: kr-ex-4-9
title: Упражнение 4-9. Возврат EOF
---
Проверочная программа возвращает во ввод байт с кодом 255, затем `EOF`. Следующие два вызова `getch` должны вернуть сначала `EOF`, потом 255. Исправьте `getch`/`ungetch`, чтобы программа напечатала:

```text
EOF
255
```

Затем она копирует обычный ввод.
---starter
#include <stdio.h>

#define BUFSIZE 100

char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int main(void)
{
    int c;

    ungetch(255);
    ungetch(EOF);
    for (int k = 0; k < 2; k++) {
        c = getch();
        if (c == EOF)
            printf("EOF\n");
        else
            printf("%d\n", c);
    }
    while ((c = getch()) != EOF)
        putchar(c);
    return 0;
}
---solution
#include <stdio.h>

#define BUFSIZE 100

int buf[BUFSIZE];       /* int, not char: holds every character and EOF */
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
    else
        printf("ungetch: too many characters\n");
}

int main(void)
{
    int c;

    ungetch(255);
    ungetch(EOF);
    for (int k = 0; k < 2; k++) {
        c = getch();
        if (c == EOF)
            printf("EOF\n");
        else
            printf("%d\n", c);
    }
    while ((c = getch()) != EOF)
        putchar(c);
    return 0;
}
---tests
stdin: tail
stdout:
EOF
255
tail
---hint
Запустите заготовку и посмотрите, что печатается вместо 255. Какого типа массив `buf`?
````

### Упражнения 4-10 и 4-11. Другие способы ввода

Внешне эти версии калькулятора работают так же, как исходная. Поэтому, кроме тестов, проверяется сам код: в задачах есть требования, какими средствами пользоваться.

````task
id: kr-ex-4-10
title: Упражнение 4-10. Калькулятор со вводом по строкам
---
Перепишите `getop` так, чтобы она читала сразу целую строку функцией `get_line` и разбирала её по индексу. «Вернуть символ» тогда значит просто не сдвигать индекс, поэтому `getch` и `ungetch` больше не нужны — удалите их. Функции `main`, `push` и `pop` не меняйте: вывод калькулятора должен остаться прежним.
---starter
#include <stdio.h>
#include <stdlib.h>     /* for atof() */
#include <ctype.h>

#define MAXOP   100     /* max length of an operand or operator */
#define NUMBER  '0'     /* signal that a number was found */

int getop(char s[]);
void push(double f);
double pop(void);

/* reverse Polish calculator: one expression per line */
int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100

char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>     /* for atof() */
#include <ctype.h>

#define MAXOP   100     /* max length of an operand or operator */
#define NUMBER  '0'     /* signal that a number was found */

int getop(char s[]);
void push(double f);
double pop(void);

/* reverse Polish calculator: one expression per line */
int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define MAXLINE 1000

char line[MAXLINE];     /* current input line */
int li = 0;             /* next character to look at */

/* get_line: read a line into s, return its length (0 at end of input) */
int get_line(char s[], int lim)
{
    int c = 0, i = 0;

    while (i < lim - 1 && (c = getchar()) != EOF && c != '\n')
        s[i++] = (char)c;
    if (c == '\n')
        s[i++] = (char)c;
    s[i] = '\0';
    return i;
}

/* getop: get the next operator or numeric operand from the current line */
int getop(char s[])
{
    int c, i = 0;

    if (line[li] == '\0') {             /* the line is used up */
        if (get_line(line, MAXLINE) == 0)
            return EOF;
        li = 0;
    }
    while (line[li] == ' ' || line[li] == '\t')
        ++li;
    c = line[li];
    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        if (c != '\0')
            ++li;
        return (c == '\0') ? EOF : c;
    }
    while (isdigit((unsigned char)line[li]))
        s[i++] = line[li++];
    if (line[li] == '.')
        do
            s[i++] = line[li++];
        while (isdigit((unsigned char)line[li]));
    s[i] = '\0';
    return NUMBER;                      /* li already points past the number */
}
---rules
forbid /\bgetch\b/ Функции `getch` в программе быть не должно.
forbid /\bungetch\b|\bungetc\b/ Возвращать символы во ввод (`ungetch`, `ungetc`) не нужно.
require /\bget_line\s*\(|\bfgets\s*\(/ Ввод читается целыми строками: `get_line` (или `fgets`).
---tests
stdin: 1 2 - 4 5 + *\n3 4 5 * +\n10 4 /
stdout:
= -9
= 23
= 2.5
===
stdin: 1.5 .25+\n12 3-4*\n7 0/
stdout:
= 1.75
= 36
error: zero divisor
= 7
===
stdin: 2 2 ?\n+
stdout:
error: unknown command ?
= 2
error: stack empty
= 2
---hint
Нужны две внешние переменные: массив `line` с текущей строкой и индекс `li` следующего символа. Когда строка разобрана до `'\0'`, читайте новую.
---hint
Число закончилось на символе `line[li]`. Не увеличивайте `li` — и следующий вызов `getop` начнёт именно с него.
````

````task
id: kr-ex-4-11
title: Упражнение 4-11. getop без ungetch
---
Измените `getop` так, чтобы она обходилась без `ungetch`: лишний прочитанный символ запоминайте во **внутренней статической** переменной и используйте при следующем вызове. `static` внутри функции сохраняет значение переменной между вызовами; подробно о нём — в следующем уроке. Буфер и обе функции `getch`/`ungetch` станут не нужны: читайте символы прямо через `getchar`.
---starter
#include <stdio.h>
#include <stdlib.h>     /* for atof() */
#include <ctype.h>

#define MAXOP   100     /* max length of an operand or operator */
#define NUMBER  '0'     /* signal that a number was found */

int getop(char s[]);
void push(double f);
double pop(void);

/* reverse Polish calculator: one expression per line */
int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

#define BUFSIZE 100

char buf[BUFSIZE];
int bufp = 0;

int getch(void)
{
    return (bufp > 0) ? buf[--bufp] : getchar();
}

void ungetch(int c)
{
    if (bufp < BUFSIZE)
        buf[bufp++] = c;
}

int getop(char s[])
{
    int c, i = 0;

    do
        c = getch();
    while (c == ' ' || c == '\t');

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getch();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getch();
        } while (isdigit(c));
    s[i] = '\0';
    if (c != EOF)
        ungetch(c);
    return NUMBER;
}
---solution
#include <stdio.h>
#include <stdlib.h>     /* for atof() */
#include <ctype.h>

#define MAXOP   100     /* max length of an operand or operator */
#define NUMBER  '0'     /* signal that a number was found */

int getop(char s[]);
void push(double f);
double pop(void);

/* reverse Polish calculator: one expression per line */
int main(void)
{
    int type;
    double right;
    char s[MAXOP];

    while ((type = getop(s)) != EOF) {
        switch (type) {
        case NUMBER:
            push(atof(s));
            break;
        case '+':
            push(pop() + pop());
            break;
        case '*':
            push(pop() * pop());
            break;
        case '-':
            right = pop();
            push(pop() - right);
            break;
        case '/':
            right = pop();
            if (right != 0.0)
                push(pop() / right);
            else
                printf("error: zero divisor\n");
            break;
        case '\n':
            printf("= %.8g\n", pop());
            break;
        default:
            printf("error: unknown command %s\n", s);
            break;
        }
    }
    return 0;
}

#define MAXVAL 100

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

/* getop: get the next operator or numeric operand */
int getop(char s[])
{
    static int last = 0;        /* the character read too far; 0 if none */
    int c, i = 0;

    c = (last != 0) ? last : getchar();
    last = 0;
    while (c == ' ' || c == '\t')
        c = getchar();

    if (!isdigit(c) && c != '.') {
        s[0] = (char)c;
        s[1] = '\0';
        return c;
    }
    while (isdigit(c)) {
        s[i++] = (char)c;
        c = getchar();
    }
    if (c == '.')
        do {
            s[i++] = (char)c;
            c = getchar();
        } while (isdigit(c));
    s[i] = '\0';
    last = c;                   /* keep it for the next call */
    return NUMBER;
}
---rules
forbid /\bungetch\b|\bungetc\b/ Возвращать символы во ввод (`ungetch`, `ungetc`) нельзя.
require /\bstatic\s+int\s+\w+/ Лишний символ хранится в статической переменной `static int`.
---tests
stdin: 1 2 - 4 5 + *\n3 4 5 * +\n10 4 /
stdout:
= -9
= 23
= 2.5
===
stdin: 1.5 .25+\n12 3-4*\n7 0/
stdout:
= 1.75
= 36
error: zero divisor
= 7
===
stdin: 2 2 ?\n+
stdout:
error: unknown command ?
= 2
error: stack empty
= 2
---hint
`static int last = 0;` — инициализация выполняется один раз. В начале вызова: если `last` не 0, возьмите символ оттуда и обнулите `last`, иначе вызовите `getchar`.
---hint
Запомненный символ может оказаться пробелом, поэтому пробелы нужно пропускать **после** того, как он взят.
````
