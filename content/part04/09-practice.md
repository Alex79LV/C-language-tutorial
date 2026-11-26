---
id: functions-practice
title: Практикум: программы из функций
summary: Разобранный пример — калькулятор с разбором выражения, типичные ошибки с функциями и задачи на всю часть 4.
sources: Кочан, гл. 8 (упражнения); Прата, гл. 9 (упражнения); King, гл. 9–10 (проекты); K&R, гл. 4
---

## Разобранный пример: калькулятор выражений

Программа вычисляет выражения вроде `2 + 3 * (4 - 1)` с приоритетом операций и скобками. Циклом это написать трудно, зато легко описать **правилами**:

- **выражение** — слагаемые через `+` и `-`;
- **слагаемое** — множители через `*` и `/`;
- **множитель** — число или выражение в скобках.

Каждое правило становится функцией. Множитель может содержать выражение, поэтому функции вызывают друг друга **по кругу** — это косвенная рекурсия. Без прототипа здесь не обойтись.

```c debug stdin="2 + 3 * (4 - 1)\n100 / 8 / 2\n(1 + 2) * (3 + 4) * 2\n"
#include <stdio.h>
#include <ctype.h>

double expression(void);

int next;                       /* the current character */

void advance(void)
{
    do {
        next = getchar();
    } while (next == ' ');
}

double number(void)
{
    double value = 0.0;

    while (isdigit(next)) {
        value = value * 10 + (next - '0');
        next = getchar();
    }
    if (next == ' ') {
        advance();
    }
    return value;
}

double factor(void)
{
    if (next == '(') {
        advance();              /* skip ( */
        double value = expression();
        advance();              /* skip ) */
        return value;
    }
    return number();
}

double term(void)
{
    double value = factor();

    while (next == '*' || next == '/') {
        int op = next;
        advance();
        double right = factor();
        value = op == '*' ? value * right : value / right;
    }
    return value;
}

double expression(void)
{
    double value = term();

    while (next == '+' || next == '-') {
        int op = next;
        advance();
        double right = term();
        value = op == '+' ? value + right : value - right;
    }
    return value;
}

int main(void)
{
    advance();
    while (next != EOF) {
        if (next != '\n') {
            printf("= %g\n", expression());
        }
        advance();
    }
    return 0;
}
```

Приоритет получился сам собой: `expression` не начнёт складывать, пока `term` не перемножит всё, что может. Глобальная `next` здесь оправдана: это текущее положение во вводе, одно на всю программу. Ошибки во вводе программа не проверяет.

## Типичные ошибки

- **Результат не использован**: `increase(n);` вместо `n = increase(n);`.
- **Печать вместо возврата**: функцию, которая печатает ответ, нельзя подставить в формулу.
- **`return` внутри цикла слишком рано**: функция заканчивается на первой итерации.
- **Забыт `return` на одном из путей** — поведение не определено.
- **Точка с запятой после заголовка определения**: `int f(int x);` — это прототип, а не начало функции.
- **Параметр объявлен заново**: `int f(int x) { int x; … }` — ошибка компиляции.

```quiz
? Что не так?
| int half(int n);
| {
|     return n / 2;
| }
+ лишняя точка с запятой после заголовка
- нет прототипа
- неверный тип результата

? Функции `a` и `b` вызывают друг друга. Что для этого нужно?
+ прототип хотя бы одной из них выше вызова
- глобальная переменная
- такое запрещено

? Что напечатает программа?
| int f(int x) { return x > 2 ? f(x - 2) : x; }
| int main(void) { printf("%d", f(9)); return 0; }
= 1
> 9 → 7 → 5 → 3 → 1.

? Какой вариант лучше для повторного использования?
+ `int max(int a, int b)`, возвращающая результат
- `void max(void)`, которая читает числа и печатает ответ
- оба одинаковы
```

## Задачи

````task
id: twin-primes
title: Простые близнецы
---
Простые близнецы — пары простых чисел с разностью 2: (3, 5), (5, 7), (11, 13). Прочитайте `limit` и напечатайте все пары, где **большее** число не превышает `limit`, а затем их количество. Напишите и используйте функцию `is_prime`.
---starter
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int limit;
    scanf("%d", &limit);

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

bool is_prime(int n)
{
    if (n < 2) {
        return false;
    }
    for (int d = 2; d <= n / d; d++) {
        if (n % d == 0) {
            return false;
        }
    }
    return true;
}

int main(void)
{
    int limit, count = 0;
    scanf("%d", &limit);
    for (int p = 2; p + 2 <= limit; p++) {
        if (is_prime(p) && is_prime(p + 2)) {
            printf("(%d, %d)\n", p, p + 2);
            count++;
        }
    }
    printf("%d pairs\n", count);
    return 0;
}
---rules
require /\bis_prime\s*\(/ Есть функция `is_prime`.
---tests
stdin: 20
stdout:
(3, 5)
(5, 7)
(11, 13)
(17, 19)
4 pairs
===
stdin: 4
stdout:
0 pairs
===
stdin: 5
stdout:
(3, 5)
1 pairs
---hint
Переберите меньшее число пары и проверьте функцией оба.
````

````task
id: roman-numerals
title: Римские числа
---
Напишите функцию `print_roman(int n)`, которая печатает число от 1 до 3999 римскими цифрами: M — 1000, D — 500, C — 100, L — 50, X — 10, V — 5, I — 1. Вычитание записывается как CM (900), CD (400), XC (90), XL (40), IX (9), IV (4).

Удобно сначала написать вспомогательную функцию, которая печатает **один разряд** по трём буквам: для единиц это I, V, X, для десятков — X, L, C, для сотен — C, D, M.
---starter
#include <stdio.h>

void print_digit(int digit, char one, char five, char ten)
{

}

void print_roman(int n)
{

}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        print_roman(n);
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

void repeat(char c, int count)
{
    for (int i = 0; i < count; i++) {
        putchar(c);
    }
}

void print_digit(int digit, char one, char five, char ten)
{
    if (digit == 9) {
        printf("%c%c", one, ten);
    } else if (digit >= 5) {
        putchar(five);
        repeat(one, digit - 5);
    } else if (digit == 4) {
        printf("%c%c", one, five);
    } else {
        repeat(one, digit);
    }
}

void print_roman(int n)
{
    repeat('M', n / 1000);
    print_digit(n / 100 % 10, 'C', 'D', 'M');
    print_digit(n / 10 % 10, 'X', 'L', 'C');
    print_digit(n % 10, 'I', 'V', 'X');
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        print_roman(n);
        printf("\n");
    }
    return 0;
}
---tests
stdin: 1 4 9 14 2024
stdout:
I
IV
IX
XIV
MMXXIV
===
stdin: 3999 1990 444 58 1000 500
stdout:
MMMCMXCIX
MCMXC
CDXLIV
LVIII
M
D
---hint
Цифры 0–3 — повторение «единицы», 4 — «единица» и «пятёрка», 5–8 — «пятёрка» и повторение, 9 — «единица» и «десятка».
````

````task
id: number-words
title: Число словами
---
Напишите программу, которая печатает число от 0 до 999 английскими словами: 342 — `three hundred forty-two`, 17 — `seventeen`, 100 — `one hundred`, 0 — `zero`. Между десятками и единицами — дефис.

Разделите работу на функции: для чисел меньше 20, для десятков и для сотен.
---starter
#include <stdio.h>

void print_number(int n)
{

}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        print_number(n);
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

/* print_small: numbers from 0 to 19 */
void print_small(int n)
{
    switch (n) {
    case 0: printf("zero"); break;
    case 1: printf("one"); break;
    case 2: printf("two"); break;
    case 3: printf("three"); break;
    case 4: printf("four"); break;
    case 5: printf("five"); break;
    case 6: printf("six"); break;
    case 7: printf("seven"); break;
    case 8: printf("eight"); break;
    case 9: printf("nine"); break;
    case 10: printf("ten"); break;
    case 11: printf("eleven"); break;
    case 12: printf("twelve"); break;
    case 13: printf("thirteen"); break;
    case 14: printf("fourteen"); break;
    case 15: printf("fifteen"); break;
    case 16: printf("sixteen"); break;
    case 17: printf("seventeen"); break;
    case 18: printf("eighteen"); break;
    case 19: printf("nineteen"); break;
    default: break;
    }
}

/* print_tens: the word for 20, 30, ..., 90 */
void print_tens(int tens)
{
    switch (tens) {
    case 2: printf("twenty"); break;
    case 3: printf("thirty"); break;
    case 4: printf("forty"); break;
    case 5: printf("fifty"); break;
    case 6: printf("sixty"); break;
    case 7: printf("seventy"); break;
    case 8: printf("eighty"); break;
    case 9: printf("ninety"); break;
    default: break;
    }
}

/* print_below_100: numbers from 0 to 99 */
void print_below_100(int n)
{
    if (n < 20) {
        print_small(n);
        return;
    }
    print_tens(n / 10);
    if (n % 10 != 0) {
        putchar('-');
        print_small(n % 10);
    }
}

void print_number(int n)
{
    if (n < 100) {
        print_below_100(n);
        return;
    }
    print_small(n / 100);
    printf(" hundred");
    if (n % 100 != 0) {
        putchar(' ');
        print_below_100(n % 100);
    }
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        print_number(n);
        printf("\n");
    }
    return 0;
}
---tests
stdin: 342 17 100 0
stdout:
three hundred forty-two
seventeen
one hundred
zero
===
stdin: 20 99 805 610 999 11 30
stdout:
twenty
ninety-nine
eight hundred five
six hundred ten
nine hundred ninety-nine
eleven
thirty
---hint
Число от 20 до 99 — слово для десятков и, если единицы не ноль, дефис и слово для единиц.
---hint
Число от 100 — слово для сотен, `hundred` и, если остаток не ноль, пробел и число меньше 100.
````

````task
id: secret-game
title: Компьютер угадывает
---
Теперь число загадывает человек, а угадывает программа — **делением пополам**. Прочитайте верхнюю границу `n` и загаданное число `secret` (от 1 до `n`). Программа держит границы `low` и `high`, называет середину `(low + high) / 2` и по ответу сужает границы.

Напишите функцию `int answer(int guess, int secret)`: −1, если догадка меньше загаданного, 1 — если больше, 0 — если равна. И функцию `int guess_number(int n, int secret)`, которая печатает каждую догадку на отдельной строке и возвращает их количество.
---starter
#include <stdio.h>

int answer(int guess, int secret)
{
    return 0;
}

int guess_number(int n, int secret)
{
    return 0;
}

int main(void)
{
    int n, secret;

    while (scanf("%d %d", &n, &secret) == 2) {
        printf("found in %d\n", guess_number(n, secret));
    }
    return 0;
}
---solution
#include <stdio.h>

int answer(int guess, int secret)
{
    if (guess < secret) {
        return -1;
    }
    return guess > secret;
}

int guess_number(int n, int secret)
{
    int low = 1, high = n, tries = 0;

    for (;;) {
        int guess = (low + high) / 2;
        int reply = answer(guess, secret);

        tries++;
        printf("%d\n", guess);
        if (reply == 0) {
            return tries;
        }
        if (reply < 0) {
            low = guess + 1;
        } else {
            high = guess - 1;
        }
    }
}

int main(void)
{
    int n, secret;

    while (scanf("%d %d", &n, &secret) == 2) {
        printf("found in %d\n", guess_number(n, secret));
    }
    return 0;
}
---tests
stdin: 100 42
stdout:
50
25
37
43
40
41
42
found in 7
===
stdin: 10 10 1 1
stdout:
5
8
9
10
found in 4
1
found in 1
---hint
Если догадка мала, загаданное число не меньше `guess + 1`. Если велика — не больше `guess - 1`.
````

````task
id: calculator-errors
title: Калькулятор с проверкой ошибок
---
Доработайте калькулятор из разобранного примера: вместо неправильного ответа для строки с ошибкой печатается `error`. Ошибки — деление на ноль, нет числа или скобки там, где они ожидаются, незакрытая скобка, лишние символы в конце выражения. После ошибки остаток строки пропускается, следующие строки вычисляются как обычно. Пустые строки пропускаются.

Подсказка к устройству: заведите глобальный флаг `failed` и поднимайте его в месте ошибки.
---starter
#include <stdio.h>
#include <ctype.h>

double expression(void);

int next;

void advance(void)
{
    do {
        next = getchar();
    } while (next == ' ');
}

double number(void)
{
    double value = 0.0;

    while (isdigit(next)) {
        value = value * 10 + (next - '0');
        next = getchar();
    }
    if (next == ' ') {
        advance();
    }
    return value;
}

double factor(void)
{
    if (next == '(') {
        advance();
        double value = expression();
        advance();
        return value;
    }
    return number();
}

double term(void)
{
    double value = factor();

    while (next == '*' || next == '/') {
        int op = next;
        advance();
        double right = factor();
        value = op == '*' ? value * right : value / right;
    }
    return value;
}

double expression(void)
{
    double value = term();

    while (next == '+' || next == '-') {
        int op = next;
        advance();
        double right = term();
        value = op == '+' ? value + right : value - right;
    }
    return value;
}

int main(void)
{
    advance();
    while (next != EOF) {
        if (next != '\n') {
            printf("= %g\n", expression());
        }
        advance();
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>
#include <stdbool.h>

double expression(void);

int next;
bool failed;

void advance(void)
{
    do {
        next = getchar();
    } while (next == ' ');
}

double number(void)
{
    double value = 0.0;

    if (!isdigit(next)) {
        failed = true;
        return 0.0;
    }
    while (isdigit(next)) {
        value = value * 10 + (next - '0');
        next = getchar();
    }
    if (next == ' ') {
        advance();
    }
    return value;
}

double factor(void)
{
    if (next == '(') {
        advance();
        double value = expression();
        if (next == ')') {
            advance();
        } else {
            failed = true;
        }
        return value;
    }
    return number();
}

double term(void)
{
    double value = factor();

    while (!failed && (next == '*' || next == '/')) {
        int op = next;
        advance();
        double right = factor();
        if (op == '*') {
            value *= right;
        } else if (right != 0.0) {
            value /= right;
        } else {
            failed = true;
        }
    }
    return value;
}

double expression(void)
{
    double value = term();

    while (!failed && (next == '+' || next == '-')) {
        int op = next;
        advance();
        double right = term();
        value = op == '+' ? value + right : value - right;
    }
    return value;
}

int main(void)
{
    advance();
    while (next != EOF) {
        if (next != '\n') {
            failed = false;
            double value = expression();
            if (failed || (next != '\n' && next != EOF)) {
                printf("error\n");
                while (next != '\n' && next != EOF) {
                    next = getchar();
                }
            } else {
                printf("= %g\n", value);
            }
        }
        if (next != EOF) {
            advance();
        }
    }
    return 0;
}
---tests
stdin: 2 + 3 * (4 - 1)\n5 / 0\n7 - 2\n
stdout:
= 11
error
= 5
===
stdin: (1 + 2\n2 +\n\n* 3\n4 4\n8 / (3 - 1)\n1 + 2)\n
stdout:
error
error
error
error
= 4
error
===
stdin: 10 / (5 - 5) + 1\n(((7)))\n()\n3 x 4\n2 * (3 + (4 - 1)) / 4\n
stdout:
error
= 7
error
error
= 3
---hint
После ошибки не вызывайте `advance`: иначе `'\n'` будет съеден, и пропадёт следующая строка.
---hint
Проверки нужны в четырёх местах: число без цифр, закрывающая скобка, деление и конец выражения в `main`.
````
