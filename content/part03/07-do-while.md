---
id: do-while-loop
title: Цикл do-while. Какой цикл выбрать
summary: Цикл с проверкой после тела, повтор ввода до правильного значения, меню, очистка строки ввода. Как выбрать между while, for и do-while.
sources: Прата, гл. 6 («An Exit-Condition Loop: do while», «Which Loop?»); Кочан, гл. 5; King, гл. 6.2
---

## Сначала сделать, потом проверить

`while` и `for` проверяют условие до тела, и оно может не выполниться ни разу. `do-while` проверяет **после**, поэтому тело выполняется хотя бы один раз:

```c debug stdin="4830"
#include <stdio.h>

int main(void)
{
    int n, digits = 0;

    scanf("%d", &n);
    do {
        digits++;
        n /= 10;
    } while (n != 0);
    printf("%d digit(s)\n", digits);
    return 0;
}
```

Введите `0`: ответ `1 digit(s)` правильный. Цикл `while (n != 0)` насчитал бы ноль цифр.

После `while (условие)` здесь **обязательна** точка с запятой. Порядок выполнения показывает [блок-схема](#/flow/do-while).

## Повтор ввода

Самое частое применение — спрашивать, пока не получим правильное значение:

```c stdin="0 12 5"
#include <stdio.h>

int main(void)
{
    int n;

    do {
        printf("Enter a number from 1 to 9: ");
        if (scanf("%d", &n) != 1)
            return 1;                   /* no more numbers: leave the program */
    } while (n < 1 || n > 9);
    printf("\nThank you, %d\n", n);
    return 0;
}
```

Условие говорит, когда **повторять**, то есть когда ввод плохой. Проверка результата `scanf` обязательна: если данные кончатся или встретится буква, `n` не изменится, и цикл стал бы бесконечным.

### Если введена буква

При ошибке `scanf` оставляет неподходящие символы во вводе, и следующая попытка споткнётся о них же. Остаток строки нужно пропустить:

```c stdin="abc\n7\n"
#include <stdio.h>

int main(void)
{
    int n, ok, c;

    do {
        ok = scanf("%d", &n) == 1;
        if (!ok) {
            printf("That is not a number\n");
            do {
                c = getchar();
            } while (c != '\n' && c != EOF);    /* skip the rest of the line */
            if (c == EOF)
                return 1;
        }
    } while (!ok);
    printf("n = %d\n", n);
    return 0;
}
```

`getchar` читает один символ и возвращает `EOF`, когда ввод закончился. Подробнее — в уроке о символах.

## Меню

```c stdin="1 100 2 30 3 0"
#include <stdio.h>

int main(void)
{
    int choice, amount, balance = 0;

    do {
        printf("1-deposit 2-withdraw 3-balance 0-exit\n");
        if (scanf("%d", &choice) != 1)
            break;
        switch (choice) {
        case 1:
            if (scanf("%d", &amount) == 1)
                balance += amount;
            break;
        case 2:
            if (scanf("%d", &amount) == 1 && amount <= balance)
                balance -= amount;
            else
                printf("not enough\n");
            break;
        case 3:
            printf("balance: %d\n", balance);
            break;
        case 0:
            break;
        default:
            printf("unknown command\n");
            break;
        }
    } while (choice != 0);
    printf("bye\n");
    return 0;
}
```

Обратите внимание: `break` внутри `switch` выходит только из `switch`, а не из цикла. А `break` после неудачного `scanf` стоит вне `switch` и завершает цикл.

## Какой цикл выбрать

| Цикл | Когда |
|---|---|
| `for` | есть счётчик, число повторений известно |
| `while` | повторений может не быть вовсе: чтение данных, ожидание события |
| `do-while` | тело нужно выполнить хотя бы раз: запрос, меню |

Любой из них можно заменить другим. Выбирают тот, в котором намерение видно сразу.

> [!TIP]
> Закрывающую скобку и `while` пишите на одной строке: `} while (n != 0);`. Иначе строка `while (n != 0);` выглядит как отдельный пустой цикл.

```quiz
? Сколько раз выполнится тело `do { … } while (0);`?
= 1

? Чем `do-while` отличается от `while`?
+ условие проверяется после тела
- тело может не выполниться ни разу
- в нём нельзя использовать `break`

? Что напечатает программа?
| int n = 10;
| do {
|     printf("%d ", n);
|     n += 5;
| } while (n < 10);
= 10
> Тело выполнилось один раз, затем 15 < 10 — ложь.

? Почему нужно проверять результат `scanf` в цикле повтора ввода?
+ при ошибке переменная не меняется, и цикл может стать бесконечным
- `scanf` иначе не работает
- чтобы программа работала быстрее
```

## Практика

````task
id: password-attempts
title: Три попытки
---
Код замка — 2580. Программа читает числа и печатает `open`, как только введён правильный код, или `locked`, если все **три** попытки неудачны. Перед этим для каждой неудачной попытки, кроме последней, печатается `wrong`. Чисел во вводе всегда достаточно. Используйте `do-while`.
---starter
#include <stdio.h>

#define CODE 2580

int main(void)
{
    int code, attempts = 0;

    return 0;
}
---solution
#include <stdio.h>

#define CODE 2580
#define LIMIT 3

int main(void)
{
    int code, attempts = 0;

    do {
        scanf("%d", &code);
        attempts++;
        if (code != CODE && attempts < LIMIT) {
            printf("wrong\n");
        }
    } while (code != CODE && attempts < LIMIT);
    if (code == CODE) {
        printf("open\n");
    } else {
        printf("locked\n");
    }
    return 0;
}
---rules
require /\bdo\b/ Используйте цикл `do-while`.
---tests
stdin: 2580
stdout:
open
===
stdin: 1111 2580
stdout:
wrong
open
===
stdin: 1 2 2580
stdout:
wrong
wrong
open
===
stdin: 1 2 3 2580
stdout:
wrong
wrong
locked
---hint
Условие повторения состоит из двух частей: код неверный **и** попытки ещё остались.
````

````task
id: collatz
title: Гипотеза Коллатца
---
Возьмём положительное число. Если оно чётное, делим на 2, если нечётное — умножаем на 3 и прибавляем 1. По гипотезе Коллатца рано или поздно получится 1.

Прочитайте число (не больше 1000) и напечатайте всю цепочку через пробел, включая само число и единицу, а на второй строке — `steps: ` и число шагов. Для 6 это `6 3 10 5 16 8 4 2 1` и `steps: 8`.
---starter
#include <stdio.h>

int main(void)
{
    int n;
    scanf("%d", &n);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;
    int steps = 0;
    scanf("%d", &n);
    printf("%d", n);
    while (n != 1) {
        if (n % 2 == 0) {
            n /= 2;
        } else {
            n = n * 3 + 1;
        }
        printf(" %d", n);
        steps++;
    }
    printf("\nsteps: %d\n", steps);
    return 0;
}
---tests
stdin: 6
stdout:
6 3 10 5 16 8 4 2 1
steps: 8
===
stdin: 1
stdout:
1
steps: 0
===
stdin: 16
stdout:
16 8 4 2 1
steps: 4
---hint
Для единицы шагов нет, поэтому здесь нужен цикл, который может не выполниться ни разу.
````
