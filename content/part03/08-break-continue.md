---
id: break-continue
title: break и continue
summary: Досрочный выход из цикла, пропуск итерации, цикл «с выходом посередине», поиск с флагом, чем continue отличается в while и for. Несколько слов о goto.
sources: Прата, гл. 7 («Loop Aids: continue and break», «The goto Statement»); Кочан, гл. 5; King, гл. 6.4; Barr Group «Embedded C Coding Standard», правила 1.7 и 8.5
---

## break: выйти сейчас

`break` немедленно завершает **ближайший** цикл (или `switch`), в котором стоит. Пример — проверка, простое ли число: как только нашёлся делитель, искать дальше незачем.

```c debug stdin="91"
#include <stdio.h>

int main(void)
{
    int n, divisor = 0;

    scanf("%d", &n);
    for (int d = 2; d < n; d++) {
        if (n % d == 0) {
            divisor = d;
            break;
        }
    }
    if (n < 2)
        printf("not prime\n");
    else if (divisor != 0)
        printf("not prime: divisible by %d\n", divisor);
    else
        printf("prime\n");
    return 0;
}
```

После цикла нужно понять, **почему** он закончился: нашли делитель или перебрали всё. Здесь об этом говорит переменная `divisor`. Часто для этого заводят флаг типа `bool`: `bool found = false;`. Схема — в окне [Flowcharts](#/flow/break).

> [!TIP]
> Перебирать делители до `n` не обязательно: если `n = a * b`, то один из множителей не больше √n. Условие `d * d <= n` ускоряет проверку миллионного числа с миллиона шагов до тысячи.

## Выход посередине

Бывает, что выйти удобно не в начале и не в конце тела, а **в середине**. Тогда пишут бесконечный цикл с `break`:

```c stdin="10 25 -3 100"
#include <stdio.h>

int main(void)
{
    int x, total = 0;

    for (;;) {
        if (scanf("%d", &x) != 1)
            break;                      /* no more data */
        if (x < 0)
            break;                      /* a negative number ends the list */
        total += x;
    }
    printf("total = %d\n", total);
    return 0;
}
```

Сравните с вариантом «до признака конца» из урока о `while`: там `scanf` приходилось писать дважды.

## continue: следующая итерация

`continue` пропускает остаток тела и переходит к следующему повторению. Удобно, чтобы отсеять неподходящие данные в начале тела и не углублять вложенность:

```c debug stdin="5 -2 0 7 -9 4"
#include <stdio.h>

int main(void)
{
    int x, count = 0, sum = 0;

    while (scanf("%d", &x) == 1) {
        if (x <= 0)
            continue;                   /* ignore it */
        count++;
        sum += x;
    }
    printf("%d positive, sum %d\n", count, sum);
    return 0;
}
```

### Куда именно переходит continue

- В `for` — к **шагу** (`i++`), затем к условию. Счётчик не потеряется ([схема](#/flow/continue)).
- В `while` и `do-while` — сразу к **условию**. Если счётчик меняется в конце тела, `continue` его пропустит, и цикл станет бесконечным:

```c norun
int i = 0;
while (i < 10) {
    if (i == 5)
        continue;           /* i stays 5 forever */
    printf("%d ", i);
    i++;
}
```

## Вложенные циклы

`break` и `continue` действуют только на **один**, самый внутренний цикл. Чтобы выйти из двух сразу, используют флаг в условии внешнего цикла:

```c stdin="35"
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int n;
    bool found = false;

    scanf("%d", &n);
    for (int a = 2; a < n && !found; a++) {
        for (int b = a; a * b <= n; b++) {
            if (a * b == n) {
                printf("%d = %d * %d\n", n, a, b);
                found = true;
                break;                  /* leaves only the inner loop */
            }
        }
    }
    if (!found)
        printf("%d has no factors\n", n);
    return 0;
}
```

Когда появятся функции, такой поиск станет проще: `return` выходит из всех циклов сразу.

## А goto?

`goto метка;` переходит на метку `метка:` в той же функции. Программы с беспорядочными переходами невозможно читать, поэтому в обычном коде `goto` не используют: циклы, `break` и функции покрывают почти всё. Исключение — очистка ресурсов при ошибках в больших функциях ([схема](#/flow/goto)); к нему мы вернёмся в части о динамической памяти.

```quiz
? Что напечатает программа?
| for (int i = 1; i <= 5; i++) {
|     if (i == 4)
|         break;
|     printf("%d", i);
| }
+ 123
- 1235
- 1234

? Что напечатает программа?
| for (int i = 1; i <= 5; i++) {
|     if (i == 4)
|         continue;
|     printf("%d", i);
| }
- 123
+ 1235
- 12345

? Из скольких вложенных циклов выходит `break`?
= 1

? Куда переходит `continue` в цикле `for`?
+ к шагу, затем к условию
- сразу к телу
- к началу программы

? `switch` стоит внутри цикла `while`. Из чего выйдет `break` в одном из `case`?
+ только из `switch`
- из цикла
- из обоих
```

## Практика

````task
id: first-negative
title: Первое отрицательное
---
Прочитайте числа до конца ввода и найдите первое отрицательное. Напечатайте его и порядковый номер (с единицы): `-4 at position 3`. Если такого нет, напечатайте `none`. Числа после найденного читать не нужно.
---starter
#include <stdio.h>

int main(void)
{
    int x;

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int x, position = 0;
    bool found = false;

    while (scanf("%d", &x) == 1) {
        position++;
        if (x < 0) {
            found = true;
            break;
        }
    }
    if (found) {
        printf("%d at position %d\n", x, position);
    } else {
        printf("none\n");
    }
    return 0;
}
---tests
stdin: 5 0 -4 9 -1
stdout:
-4 at position 3
===
stdin: 1 2 3
stdout:
none
===
stdin: -8
stdout:
-8 at position 1
===
stdin:
stdout:
none
---hint
После цикла нужно отличить «нашли» от «ввод кончился». Заведите флаг.
````

````task
id: fizzbuzz
title: FizzBuzz
---
Напечатайте числа от 1 до `n`, каждое на своей строке. Вместо кратных 3 печатайте `Fizz`, вместо кратных 5 — `Buzz`, а вместо кратных и 3, и 5 — `FizzBuzz`.

Это известная задача с собеседований: в ней важен порядок условий.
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
    scanf("%d", &n);
    for (int i = 1; i <= n; i++) {
        if (i % 15 == 0) {
            printf("FizzBuzz\n");
        } else if (i % 3 == 0) {
            printf("Fizz\n");
        } else if (i % 5 == 0) {
            printf("Buzz\n");
        } else {
            printf("%d\n", i);
        }
    }
    return 0;
}
---tests
stdin: 15
stdout:
1
2
Fizz
4
Buzz
Fizz
7
8
Fizz
Buzz
11
Fizz
13
14
FizzBuzz
===
stdin: 3
stdout:
1
2
Fizz
---hint
Самое строгое условие — кратность и 3, и 5 — проверяется первым.
````

````task
id: factorize
title: Разложение на множители
---
Прочитайте число `n` (от 2 до 2 000 000 000) и напечатайте его разложение на простые множители по возрастанию: для 360 — `360 = 2 * 2 * 2 * 3 * 3 * 5`, для простого 13 — `13 = 13`.

Перебор до `n` для больших чисел слишком долгий. Используйте то, что у составного числа есть делитель не больше корня из него.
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
    scanf("%d", &n);
    printf("%d = ", n);
    for (int d = 2; d <= n / d; ) {
        if (n % d == 0) {
            printf("%d * ", d);
            n /= d;
        } else {
            d++;
        }
    }
    printf("%d\n", n);
    return 0;
}
---tests
stdin: 360
stdout:
360 = 2 * 2 * 2 * 3 * 3 * 5
===
stdin: 13
stdout:
13 = 13
===
stdin: 1999999973
stdout:
1999999973 = 1999999973
===
stdin: 2000000000
stdout:
2000000000 = 2 * 2 * 2 * 2 * 2 * 2 * 2 * 2 * 2 * 2 * 5 * 5 * 5 * 5 * 5 * 5 * 5 * 5 * 5
---hint
Пока `n` делится на `d`, печатайте `d` и делите `n` на него. Когда перестало делиться, переходите к следующему `d`.
---hint
Условие `d * d <= n` может переполниться. Безопасная запись того же — `d <= n / d`.
````
