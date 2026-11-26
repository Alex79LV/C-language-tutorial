---
id: recursion
title: Рекурсия
summary: Функция вызывает саму себя. Базовый случай и шаг, что происходит в стеке, действия до и после рекурсивного вызова, Ханойская башня, цена рекурсии и переполнение стека, рекурсия или цикл.
sources: Прата, гл. 9 («Recursion»); Кочан, гл. 8 («Recursive Functions»); King, гл. 9.6; K&R, разд. 4.10
---

## Задача через саму себя

Факториал можно определить через факториал меньшего числа: `n! = n · (n − 1)!`, а `0! = 1`. В программе это записывается почти дословно:

```c debug stdin="4"
#include <stdio.h>

long long factorial(int n)
{
    if (n <= 1) {
        return 1;                       /* base case */
    }
    return n * factorial(n - 1);        /* recursive step */
}

int main(void)
{
    int n;

    scanf("%d", &n);
    printf("%d! = %lld\n", n, factorial(n));
    return 0;
}
```

Функция, которая вызывает сама себя, называется **рекурсивной**. В ней обязательны две части:

1. **Базовый случай** — ответ известен сразу, без рекурсии.
2. **Шаг** — задача сводится к **меньшей** такой же.

Пройдите пример в отладчике. В стеке одновременно лежат несколько кадров `factorial`, и у каждого **своё** `n`. Когда достигнут базовый случай, кадры исчезают в обратном порядке, и результат собирается по пути назад. То же показывает [блок-схема](#/flow/recursion).

Как придумать рекурсию: представьте, что функция **уже работает** для меньшей задачи, и ответьте, как из её ответа получить свой.

## До и после вызова

Действия **до** рекурсивного вызова выполняются на пути вглубь, действия **после** — на пути назад:

```c debug stdin="3"
#include <stdio.h>

void countdown(int n)
{
    if (n == 0) {
        return;
    }
    printf("down %d\n", n);
    countdown(n - 1);
    printf("up %d\n", n);
}

int main(void)
{
    int n;

    scanf("%d", &n);
    countdown(n);
    return 0;
}
```

Это полезно, когда порядок нужно **перевернуть**. Цифры числа легко получить с конца: сначала `n % 10`. Чтобы напечатать их с начала, достаточно печатать **после** рекурсивного вызова. Так легко получить запись в любой системе счисления:

```c stdin="13 2 255 16 100 8"
#include <stdio.h>

void print_in_base(int n, int base)
{
    if (n >= base) {
        print_in_base(n / base, base);      /* all the digits but the last */
    }
    int digit = n % base;
    putchar(digit < 10 ? '0' + digit : 'a' + digit - 10);
}

int main(void)
{
    int n, base;

    while (scanf("%d %d", &n, &base) == 2) {
        printf("%d in base %d: ", n, base);
        print_in_base(n, base);
        printf("\n");
    }
    return 0;
}
```

Сравните с приёмом из практикума части 3: там двоичную запись пришлось собирать из десятичных цифр.

## Ханойская башня

Есть три стержня и стопка дисков, меньшие на больших. Нужно перенести стопку на другой стержень, перекладывая по одному диску и не кладя больший на меньший. Циклом решить трудно, а рекурсивно — просто. Чтобы перенести `n` дисков с A на C:

1. перенести `n − 1` верхних дисков с A на B;
2. перенести самый большой диск с A на C;
3. перенести `n − 1` дисков с B на C.

```c debug stdin="3"
#include <stdio.h>

void hanoi(int n, char from, char to, char spare)
{
    if (n == 0) {
        return;
    }
    hanoi(n - 1, from, spare, to);
    printf("disk %d: %c -> %c\n", n, from, to);
    hanoi(n - 1, spare, to, from);
}

int main(void)
{
    int n;

    scanf("%d", &n);
    hanoi(n, 'A', 'C', 'B');
    return 0;
}
```

Число ходов — 2ⁿ − 1. Для 64 дисков, как в легенде, по ходу в секунду не хватило бы и возраста Вселенной.

## Цена рекурсии

### Повторная работа

Определение чисел Фибоначчи тоже рекурсивно: каждое — сумма двух предыдущих. Но прямая запись ужасно медленна: одни и те же значения вычисляются снова и снова.

```c stdin="20"
#include <stdio.h>

int calls = 0;

int fib(int n)
{
    calls++;
    if (n < 2) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

int main(void)
{
    int n;

    scanf("%d", &n);
    int result = fib(n);
    printf("fib(%d) = %d, %d calls\n", n, result, calls);
    return 0;
}
```

Для 20 понадобилось больше двадцати тысяч вызовов, а для 40 — сотни миллионов. Цикл из практикума части 3 справляется за `n` шагов.

### Переполнение стека

Каждый вызов занимает память в стеке. Если базовый случай забыт или недостижим, стек закончится:

```c error="runtime"
#include <stdio.h>

int sum(int n)
{
    return n + sum(n - 1);          /* no base case */
}

int main(void)
{
    printf("%d\n", sum(10));
    return 0;
}
```

## Рекурсия или цикл?

| Рекурсия | Цикл |
|---|---|
| задача сама состоит из таких же меньших: деревья, перебор, разбор выражений | простые повторения, счёт, накопление |
| короткий и понятный код | быстрее, не расходует стек |

Факториал и сумму разумнее считать циклом. Рекурсия раскроется там, где данные сами устроены рекурсивно, — об этом часть 7.

> [!EMBEDDED]
> MISRA C запрещает рекурсию: при малой памяти глубину стека нужно знать заранее, а у рекурсии она зависит от данных.

```quiz
? Что обязательно должно быть в рекурсивной функции?
+ базовый случай
- цикл
- глобальная переменная

? Что вернёт `f(4)`?
| int f(int n)
| {
|     if (n == 0)
|         return 0;
|     return n + f(n - 1);
| }
= 10

? Что напечатает `g(3)`?
| void g(int n)
| {
|     if (n == 0)
|         return;
|     g(n - 1);
|     printf("%d", n);
| }
+ 123
- 321
- 3210
> Печать стоит после вызова, поэтому выполняется на пути назад.

? Сколько ходов нужно для Ханойской башни из 4 дисков?
= 15

? Чем кончится рекурсия без базового случая?
+ переполнением стека
- результатом 0
- она не скомпилируется
```

## Практика

````task
id: recursive-power
title: Быстрое возведение в степень
---
Напишите **рекурсивную** функцию `power(double x, int n)` для неотрицательного `n`, которая использует наблюдение:

- x⁰ = 1;
- если `n` чётное, xⁿ = (x²) в степени n/2;
- если нечётное, xⁿ = x · xⁿ⁻¹.

Так x¹⁰⁰⁰ вычисляется примерно за 15 вызовов вместо тысячи. Циклов в функции быть не должно. Глобальная переменная `calls` считает вызовы — увеличивайте её в начале функции.
---starter
#include <stdio.h>

int calls;

double power(double x, int n)
{
    calls++;
    return 0;
}

int main(void)
{
    double x;
    int n;

    while (scanf("%lf %d", &x, &n) == 2) {
        calls = 0;
        double result = power(x, n);
        printf("%.4f %s\n", result, calls <= 25 ? "fast" : "slow");
    }
    return 0;
}
---solution
#include <stdio.h>

int calls;

double power(double x, int n)
{
    calls++;
    if (n == 0) {
        return 1.0;
    }
    if (n % 2 == 0) {
        return power(x * x, n / 2);
    }
    return x * power(x, n - 1);
}

int main(void)
{
    double x;
    int n;

    while (scanf("%lf %d", &x, &n) == 2) {
        calls = 0;
        double result = power(x, n);
        printf("%.4f %s\n", result, calls <= 25 ? "fast" : "slow");
    }
    return 0;
}
---rules
require /\bpower\s*\([^;{]*\)[\s\S]*\{[\s\S]*\bpower\s*\([\s\S]*int\s+main/ Функция `power` вызывает сама себя.
forbid /\bpow\s*\(/ Функция `pow` не используется.
forbid /\bfor\s*\(/ Циклов `for` в программе нет.
---tests
stdin: 2 10 5 0 1.5 3
stdout:
1024.0000 fast
1.0000 fast
3.3750 fast
===
stdin: 1.001 1000 -2 5 1 100000
stdout:
2.7169 fast
-32.0000 fast
1.0000 fast
---hint
Запишите три случая тремя `return`. В чётном случае меняются оба аргумента: `power(x * x, n / 2)`.
````

````task
id: recursive-gcd
title: НОД рекурсией
---
Алгоритм Евклида из практикума части 3 — готовое рекурсивное определение: НОД(a, 0) = a, иначе НОД(a, b) = НОД(b, a mod b). Напишите рекурсивную функцию `gcd`, а с её помощью — `lcm`, наименьшее общее кратное: a · b / НОД(a, b). Все числа положительны; следите, чтобы промежуточное произведение **не переполнилось**.
---starter
#include <stdio.h>

int gcd(int a, int b)
{
    return 0;
}

int lcm(int a, int b)
{
    return 0;
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("gcd %d, lcm %d\n", gcd(a, b), lcm(a, b));
    }
    return 0;
}
---solution
#include <stdio.h>

int gcd(int a, int b)
{
    if (b == 0) {
        return a;
    }
    return gcd(b, a % b);
}

int lcm(int a, int b)
{
    return a / gcd(a, b) * b;       /* divide first: a * b may overflow */
}

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("gcd %d, lcm %d\n", gcd(a, b), lcm(a, b));
    }
    return 0;
}
---rules
forbid /\bint\s+gcd\s*\([^)]*\)\s*\{[^}]*\b(while|for)\s*\(/ Функция `gcd` рекурсивная, без циклов.
---tests
stdin: 12 18 7 5 100 100
stdout:
gcd 6, lcm 36
gcd 1, lcm 35
gcd 100, lcm 100
===
stdin: 1000000 1500000 462 1071
stdout:
gcd 500000, lcm 3000000
gcd 21, lcm 23562
---hint
В `lcm` сначала разделите, потом умножайте: `a / gcd(a, b) * b`.
````

````task
id: count-paths
title: Пути по клеткам
---
Робот стоит в левом верхнем углу поля `rows × cols` и должен попасть в правый нижний. Ходить можно только вправо и вниз. Напишите рекурсивную функцию `paths(rows, cols)` — сколько существует разных путей.

Подумайте о последнем (или первом) шаге: после него остаётся поле поменьше.
---starter
#include <stdio.h>

int paths(int rows, int cols)
{
    return 0;
}

int main(void)
{
    int rows, cols;

    while (scanf("%d %d", &rows, &cols) == 2) {
        printf("%d\n", paths(rows, cols));
    }
    return 0;
}
---solution
#include <stdio.h>

int paths(int rows, int cols)
{
    if (rows == 1 || cols == 1) {
        return 1;                   /* only one way: straight ahead */
    }
    return paths(rows - 1, cols) + paths(rows, cols - 1);
}

int main(void)
{
    int rows, cols;

    while (scanf("%d %d", &rows, &cols) == 2) {
        printf("%d\n", paths(rows, cols));
    }
    return 0;
}
---tests
stdin: 2 2 3 3 1 7
stdout:
2
6
1
===
stdin: 5 4 1 1 7 7
stdout:
35
1
924
---hint
Если строка или столбец один, путь единственный. Иначе первый шаг — вниз (остаётся на строку меньше) или вправо (на столбец меньше).
````
