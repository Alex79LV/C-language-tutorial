---
id: call-stack
title: Вызов изнутри: стек и передача по значению
summary: Что происходит в памяти при вызове, кадры стека, почему функция получает копии аргументов и не может изменить переменную вызывающего, порядок вычисления аргументов.
sources: Прата, гл. 9 («The Black-Box Viewpoint», «Altering Variables in the Calling Function»); Кочан, гл. 8 («Arguments and Local Variables»); King, гл. 9.3; James «Deep C Dives», Dive 8
---

## Кадр стека

При вызове функции для неё выделяется участок памяти — **кадр** (*stack frame*). В нём лежат параметры и локальные переменные. Когда функция заканчивается, кадр исчезает вместе со всем содержимым.

Кадры складываются **стопкой**, отсюда слово *стек*: последний вызванный лежит сверху и исчезает первым.

```c debug
#include <stdio.h>

int square(int x)
{
    int result = x * x;
    return result;
}

int sum_of_squares(int a, int b)
{
    int first = square(a);
    int second = square(b);
    return first + second;
}

int main(void)
{
    int total = sum_of_squares(3, 4);
    printf("%d\n", total);
    return 0;
}
```

Пройдите по шагам и следите за панелью памяти. Пока работает `square`, в стеке три кадра: `main`, `sum_of_squares` и `square`. Затем верхний исчезает, а при втором вызове `square` появляется **новый** кадр: значения первого вызова в нём не сохранились.

## Аргументы копируются

Параметр — самостоятельная переменная. При вызове в неё **копируется** значение аргумента. Это называют передачей **по значению**. Функция работает с копией и не может испортить переменные вызывающего:

```c debug
#include <stdio.h>

void add_ten(int n)
{
    n += 10;                            /* changes the copy */
    printf("inside:  n = %d\n", n);
}

int main(void)
{
    int n = 5;

    add_ten(n);
    printf("outside: n = %d\n", n);
    return 0;
}
```

В отладчике видно, что `n` в `main` и `n` в `add_ten` — **разные** переменные по разным адресам. Одинаковые имена ничего не значат.

У этого есть и приятная сторона: параметр можно спокойно менять, как обычную переменную. Функция ниже «разрушает» `n`, но у вызывающего число останется прежним:

```c
#include <stdio.h>

int digit_sum(int n)
{
    int sum = 0;

    while (n > 0) {
        sum += n % 10;
        n /= 10;
    }
    return sum;
}

int main(void)
{
    int number = 4728;

    printf("digit sum of %d", number);
    printf(" is %d\n", digit_sum(number));
    return 0;
}
```

### Как же изменить переменную?

Есть два способа:

1. **Вернуть новое значение** и присвоить его: `n = add_ten(n);`. Почти всегда этого достаточно.
2. **Передать адрес** переменной. Так поступает `scanf`: именно поэтому ей нужен `&`. Как писать такие функции, рассказывают часть 5 и урок [«Передача по ссылке и const»](#/l/ptr-1-3) трека об указателях.

```c debug
#include <stdio.h>

int add_ten(int n)
{
    return n + 10;
}

int main(void)
{
    int n = 5;

    n = add_ten(n);
    printf("n = %d\n", n);
    return 0;
}
```

Частая ошибка — вызвать функцию и **забыть** про результат: строка `add_ten(n);` сама по себе ничего не изменит.

## Порядок вычисления аргументов

Все аргументы вычисляются до входа в функцию, но **в каком порядке** — не определено. Поэтому вызов, где аргументы влияют друг на друга, даёт разные результаты на разных компиляторах:

```c norun
int i = 1;
printf("%d %d\n", i++, i++);            /* undefined behavior */
printf("%d %d\n", read(), read());      /* which call is first? */
```

Если порядок важен, вычислите значения заранее, в отдельных инструкциях.

## Размер стека ограничен

Стек занимает заранее отведённую область памяти: в Windows обычно 1–2 МБ, в Linux 8 МБ. Слишком глубокие вложенные вызовы и огромные локальные переменные её переполняют. Это **переполнение стека** (*stack overflow*), и программа аварийно завершается. К нему мы вернёмся в уроке о рекурсии.

> [!EMBEDDED]
> У микроконтроллера может быть всего 2 КБ памяти, и стек делит её с глобальными переменными. Защиты часто нет: переполнившийся стек просто **затирает** переменные. Поэтому для встраиваемых программ глубину вызовов оценивают заранее.

```quiz
? Что напечатает программа?
| void f(int x) { x = 100; }
| int main(void)
| {
|     int x = 1;
|     f(x);
|     printf("%d", x);
|     return 0;
| }
+ 1
- 100

? Что происходит с локальными переменными функции после её завершения?
+ они исчезают
- сохраняются до следующего вызова
- становятся глобальными

? `main` вызвала `a`, `a` вызвала `b`. Сколько кадров в стеке, пока работает `b`?
= 3

? Почему `scanf` нужен `&`?
+ чтобы функция могла изменить переменную вызывающего по её адресу
- таков синтаксис форматов
- чтобы ускорить ввод

? В каком порядке вычисляются аргументы вызова?
+ порядок не определён
- слева направо
- справа налево
```

## Практика

````task
id: trace-calls
title: Результаты не теряются
---
Функции `twice` и `inc` правильны, но `main` теряет их результаты. Сначала скажите, не запуская, что напечатает заготовка для ввода 5. Затем исправьте `main`, чтобы она печатала на отдельных строках значения трёх выражений для прочитанного `n`:

1. `twice(inc(n))`
2. `inc(twice(n))`
3. `twice(twice(inc(n)))`
---starter
#include <stdio.h>

int twice(int x)
{
    x = 2 * x;
    return x;
}

int inc(int x)
{
    x = x + 1;
    return x;
}

int main(void)
{
    int n;

    scanf("%d", &n);
    inc(n);
    twice(n);
    printf("%d\n", n);
    return 0;
}
---solution
#include <stdio.h>

int twice(int x)
{
    x = 2 * x;
    return x;
}

int inc(int x)
{
    x = x + 1;
    return x;
}

int main(void)
{
    int n;

    scanf("%d", &n);
    printf("%d\n", twice(inc(n)));
    printf("%d\n", inc(twice(n)));
    printf("%d\n", twice(twice(inc(n))));
    return 0;
}
---tests
stdin: 5
stdout:
12
11
24
===
stdin: 0
stdout:
2
1
4
===
stdin: -3
stdout:
-4
-5
-8
---hint
Вызовы `inc(n);` и `twice(n);` без использования результата не меняют `n`: функции получают копию.
````

````task
id: bank-account
title: Счёт в банке
---
Программа хранит баланс в `main`. Функции не могут изменить его напрямую, поэтому они **возвращают новый баланс**. Напишите:

- `deposit(balance, amount)` — вернуть баланс после пополнения. Если `amount` не положительна, баланс не меняется;
- `withdraw(balance, amount)` — вернуть баланс после снятия. Если `amount` не положительна или денег не хватает, баланс не меняется.

Команды: `d 100` — пополнить, `w 50` — снять. После каждой печатается баланс.
---starter
#include <stdio.h>

int deposit(int balance, int amount)
{
    return balance;
}

int withdraw(int balance, int amount)
{
    return balance;
}

int main(void)
{
    int balance = 0, amount;
    char command;

    while (scanf(" %c %d", &command, &amount) == 2) {
        if (command == 'd') {
            deposit(balance, amount);
        } else if (command == 'w') {
            withdraw(balance, amount);
        }
        printf("balance: %d\n", balance);
    }
    return 0;
}
---solution
#include <stdio.h>

int deposit(int balance, int amount)
{
    if (amount > 0) {
        balance += amount;
    }
    return balance;
}

int withdraw(int balance, int amount)
{
    if (amount > 0 && amount <= balance) {
        balance -= amount;
    }
    return balance;
}

int main(void)
{
    int balance = 0, amount;
    char command;

    while (scanf(" %c %d", &command, &amount) == 2) {
        if (command == 'd') {
            balance = deposit(balance, amount);
        } else if (command == 'w') {
            balance = withdraw(balance, amount);
        }
        printf("balance: %d\n", balance);
    }
    return 0;
}
---tests
stdin: d 100\nw 30\nw 80\nd -5\nw 70
stdout:
balance: 100
balance: 70
balance: 70
balance: 70
balance: 0
===
stdin: w 1\nd 10\nw -5\nw 0
stdout:
balance: 0
balance: 10
balance: 10
balance: 10
---hint
В `main` тоже нужно кое-что исправить: результат функций сейчас никуда не записывается.
````
