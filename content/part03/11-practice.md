---
id: control-practice
title: Практикум: алгоритмы с циклами
summary: Как придумать цикл, алгоритм Евклида, числа Фибоначчи, перевод в двоичную систему, вычисление корня и задачи на всё, что было в части 3.
sources: Кочан, гл. 5–6 (программы Program 5.7–5.9 и упражнения); Прата, гл. 6–7 (упражнения); King, гл. 6 (проекты); K&R, гл. 3
---

## Как придумать цикл

Когда задача кажется непонятной, ответьте по порядку на четыре вопроса:

1. **Что повторяется?** Опишите одну итерацию словами.
2. **Что меняется** от итерации к итерации? Это переменные цикла.
3. **Когда остановиться?** Это условие. Проверьте его на самом маленьком случае.
4. **С чего начать?** Значения переменных до первой итерации.

Затем проверьте на бумаге первую итерацию, последнюю и случай, когда повторений нет вовсе.

## Алгоритм Евклида

Наибольший общий делитель двух чисел. Наблюдение, которому больше двух тысяч лет: НОД(a, b) = НОД(b, остаток от a / b). Числа уменьшаются, пока остаток не станет нулём.

```c debug stdin="1071 462"
#include <stdio.h>

int main(void)
{
    int a, b;

    scanf("%d %d", &a, &b);
    while (b != 0) {
        int rest = a % b;
        a = b;
        b = rest;
    }
    printf("gcd = %d\n", a);
    return 0;
}
```

Если `a` меньше `b`, первая итерация просто поменяет их местами. Проверьте в отладчике.

## Числа Фибоначчи

Каждое число — сумма двух предыдущих: 0, 1, 1, 2, 3, 5, 8, … Хранить все не нужно, достаточно двух последних:

```c debug stdin="12"
#include <stdio.h>

int main(void)
{
    int n, current = 0, next = 1;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        printf("%d ", current);
        int sum = current + next;
        current = next;
        next = sum;
    }
    printf("\n");
    return 0;
}
```

## Перевод в двоичную систему

Последняя двоичная цифра — остаток от деления на 2. Цифры получаются с конца, поэтому двоичную запись соберём как **десятичное** число из нулей и единиц, домножая каждую следующую цифру на 10:

```c stdin="13"
#include <stdio.h>

int main(void)
{
    int n;
    long long binary = 0, place = 1;

    scanf("%d", &n);
    while (n > 0) {
        binary += n % 2 * place;
        place *= 10;
        n /= 2;
    }
    printf("%lld\n", binary);
    return 0;
}
```

Приём годится для чисел примерно до 260 тысяч (18 двоичных цифр): дальше `long long` переполнится. Настоящий способ — через битовые операции — есть в треке «Биты».

## Приближение: корень по Ньютону

Не всякий цикл считает итерации. Этот повторяется, пока ответ недостаточно точен: если `g` — приближение к корню из `x`, то среднее между `g` и `x / g` ближе.

```c debug stdin="2"
#include <stdio.h>
#include <math.h>

int main(void)
{
    double x, guess = 1.0;
    int steps = 0;

    scanf("%lf", &x);
    while (fabs(guess * guess - x) > 1e-9 && steps < 100) {
        guess = (guess + x / guess) / 2.0;
        steps++;
    }
    printf("%.6f after %d steps\n", guess, steps);
    return 0;
}
```

Ограничение `steps < 100` — страховка. Для очень больших чисел нужная точность может быть недостижима, и без неё цикл не закончился бы.

```quiz
? Чему равен НОД(18, 12)?
= 6

? Чему будет равен `x` после цикла?
| int x = 100;
| while (x > 10)
|     x /= 3;
= 3
> 100 → 33 → 11 → 3.

? Какой цикл лучше для чтения чисел до конца ввода?
+ `while`
- `for` со счётчиком
- `do-while`

? Сколько раз выполнится тело?
| for (int i = 0, j = 8; i < j; i += 2, j--)
|     printf("%d %d\n", i, j);
= 3
> (0, 8), (2, 7), (4, 6); на (6, 5) условие ложно.
```

## Задачи

````task
id: reduce-fraction
title: Сократить дробь
---
Прочитайте дробь в виде `числитель / знаменатель` (например, `18 / 24`; оба числа положительные) и напечатайте её сокращённой: `3/4`. Если знаменатель стал равен 1, напечатайте только числитель.
---starter
#include <stdio.h>

int main(void)
{
    int num, den;
    scanf("%d / %d", &num, &den);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int num, den;
    scanf("%d / %d", &num, &den);
    int a = num, b = den;
    while (b != 0) {
        int rest = a % b;
        a = b;
        b = rest;
    }
    num /= a;
    den /= a;
    if (den == 1) {
        printf("%d\n", num);
    } else {
        printf("%d/%d\n", num, den);
    }
    return 0;
}
---tests
stdin: 18 / 24
stdout:
3/4
===
stdin: 7 / 5
stdout:
7/5
===
stdin: 100 / 25
stdout:
4
===
stdin: 1 / 1000
stdout:
1/1000
---hint
Разделите оба числа на их НОД. Алгоритм Евклида изменит переменные, поэтому работайте с копиями.
````

````task
id: guess-number
title: Угадай число
---
Первое число во вводе — загаданное, затем идут догадки. Для каждой догадки напечатайте `too low`, `too high` или, если она верна, `correct in N` (N — число попыток) и закончите. Если догадки кончились раньше, напечатайте `gave up`.
---starter
#include <stdio.h>

int main(void)
{
    int secret, guess;
    scanf("%d", &secret);

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int secret, guess, tries = 0;
    bool found = false;
    scanf("%d", &secret);
    while (!found && scanf("%d", &guess) == 1) {
        tries++;
        if (guess < secret) {
            printf("too low\n");
        } else if (guess > secret) {
            printf("too high\n");
        } else {
            found = true;
        }
    }
    if (found) {
        printf("correct in %d\n", tries);
    } else {
        printf("gave up\n");
    }
    return 0;
}
---tests
stdin: 42 50 25 42 99
stdout:
too high
too low
correct in 3
===
stdin: 7 7
stdout:
correct in 1
===
stdin: 10 1 2
stdout:
too low
too low
gave up
---hint
Условие цикла состоит из двух частей: ещё не угадали **и** очередная догадка прочитана.
````

````task
id: calculator-loop
title: Калькулятор с памятью
---
Программа хранит текущее значение, сначала 0. Каждая строка ввода — операция и число через пробел: `+ 5`, `- 2`, `* 3`, `/ 4`. После каждой операции печатается новое значение в виде `= 5` (формат `%g`). Особые случаи:

- деление на ноль: печатается `division by zero`, значение не меняется;
- `q 0` — выход: печатается `bye` и программа заканчивается;
- другая операция: `unknown: x` (сам символ), значение не меняется.

Конец ввода тоже завершает программу, но без `bye`.
---starter
#include <stdio.h>

int main(void)
{
    char op;
    double x, value = 0.0;

    while (scanf(" %c %lf", &op, &x) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    char op;
    double x, value = 0.0;
    bool running = true;

    while (running && scanf(" %c %lf", &op, &x) == 2) {
        bool ok = true;
        switch (op) {
        case '+':
            value += x;
            break;
        case '-':
            value -= x;
            break;
        case '*':
            value *= x;
            break;
        case '/':
            if (x != 0.0) {
                value /= x;
            } else {
                printf("division by zero\n");
                ok = false;
            }
            break;
        case 'q':
            printf("bye\n");
            running = false;
            ok = false;
            break;
        default:
            printf("unknown: %c\n", op);
            ok = false;
            break;
        }
        if (ok) {
            printf("= %g\n", value);
        }
    }
    return 0;
}
---tests
stdin: + 5\n* 3\n- 2.5\n/ 5
stdout:
= 5
= 15
= 12.5
= 2.5
===
stdin: + 8\n/ 0\n^ 2\n+ 1\nq 0\n+ 100
stdout:
= 8
division by zero
unknown: ^
= 9
bye
===
stdin: q 0
stdout:
bye
---hint
`break` внутри `switch` не выходит из цикла. Для выхода заведите флаг `running` и проверяйте его в условии цикла.
````

````task
id: perfect-numbers
title: Совершенные числа
---
Совершенное число равно сумме своих делителей, кроме самого себя: 6 = 1 + 2 + 3. Прочитайте `limit` и напечатайте все совершенные числа от 2 до `limit` с разложением, например `6 = 1 + 2 + 3`, каждое на своей строке. Если таких нет, напечатайте `none`.
---starter
#include <stdio.h>

int main(void)
{
    int limit;
    scanf("%d", &limit);

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int limit;
    bool any = false;
    scanf("%d", &limit);
    for (int n = 2; n <= limit; n++) {
        int sum = 0;
        for (int d = 1; d <= n / 2; d++) {
            if (n % d == 0) {
                sum += d;
            }
        }
        if (sum != n) {
            continue;
        }
        any = true;
        printf("%d = 1", n);
        for (int d = 2; d <= n / 2; d++) {
            if (n % d == 0) {
                printf(" + %d", d);
            }
        }
        printf("\n");
    }
    if (!any) {
        printf("none\n");
    }
    return 0;
}
---tests
stdin: 30
stdout:
6 = 1 + 2 + 3
28 = 1 + 2 + 4 + 7 + 14
===
stdin: 5
stdout:
none
===
stdin: 600
stdout:
6 = 1 + 2 + 3
28 = 1 + 2 + 4 + 7 + 14
496 = 1 + 2 + 4 + 8 + 16 + 31 + 62 + 124 + 248
---hint
Сначала найдите сумму делителей, и только если она равна числу, пройдите по делителям ещё раз и напечатайте их.
````

````task
id: debounce
title: Дребезг кнопки
---
При нажатии контакты кнопки «дребезжат»: вход несколько раз переключается между 0 и 1. Обычное решение — принять новое состояние, только если вход держится на нём **подряд 3 измерения**.

Программа читает измерения (0 и 1) до конца ввода. Сначала принятое состояние 0. Каждый раз, когда принятое состояние меняется, напечатайте номер измерения (с единицы), на котором это произошло, и новое состояние: `5: pressed` для 1 и `12: released` для 0. В конце напечатайте `presses: N` — сколько было нажатий.
---starter
#include <stdio.h>

#define STABLE 3

int main(void)
{
    int sample;

    return 0;
}
---solution
#include <stdio.h>

#define STABLE 3

int main(void)
{
    int sample, state = 0, run = 0, number = 0, presses = 0;

    while (scanf("%d", &sample) == 1) {
        number++;
        if (sample == state) {
            run = 0;                    /* no change is being confirmed */
            continue;
        }
        run++;
        if (run == STABLE) {
            state = sample;
            run = 0;
            if (state == 1) {
                printf("%d: pressed\n", number);
                presses++;
            } else {
                printf("%d: released\n", number);
            }
        }
    }
    printf("presses: %d\n", presses);
    return 0;
}
---tests
stdin: 0 0 1 1 1 1 0 0 0
stdout:
5: pressed
9: released
presses: 1
===
stdin: 0 1 0 1 1 0 1 1 1 1 1 0 1 0 0 0 0
stdout:
9: pressed
16: released
presses: 1
===
stdin: 0 1 1 0 1 1 0 0
stdout:
presses: 0
===
stdin: 1 1 1 0 0 0 1 1 1 1
stdout:
3: pressed
6: released
9: pressed
presses: 2
---hint
Считайте, сколько измерений подряд отличаются от принятого состояния. Если пришло измерение, равное принятому, счёт начинается заново.
````
