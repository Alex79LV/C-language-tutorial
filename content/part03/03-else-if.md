---
id: else-if
title: Цепочки else if и вложенные if
summary: Выбор из нескольких вариантов цепочкой else if, почему важен порядок условий, вложенные if и «висячий» else, проверка ввода.
sources: Прата, гл. 7 («Multiple Choice else if», «Pairing else with if»); Кочан, гл. 6; King, гл. 5.2; Barr Group «Embedded C Coding Standard», правило 8.2
---

## Больше двух вариантов

Если вариантов несколько, `if` ставят сразу после `else`. Получается **цепочка**:

```c debug stdin="72"
#include <stdio.h>

int main(void)
{
    int score;

    scanf("%d", &score);
    if (score >= 90) {
        printf("excellent\n");
    } else if (score >= 75) {
        printf("good\n");
    } else if (score >= 60) {
        printf("satisfactory\n");
    } else {
        printf("failed\n");
    }
    return 0;
}
```

Условия проверяются сверху вниз. Выполняется ветка **первого** истинного условия, остальные даже не проверяются. Последний `else` ловит всё, что не подошло. Пройдите пример в отладчике или по [блок-схеме](#/flow/else-if).

Формально `else if` — не отдельная конструкция языка. Это `else`, телом которого служит другой `if`. Поэтому цепочку принято писать без нарастающих отступов.

### Порядок условий

Благодаря порядку не нужно писать `score >= 75 && score < 90`: до второго условия доходят только значения меньше 90. Но порядок легко испортить:

```c stdin="95"
#include <stdio.h>

int main(void)
{
    int score;

    scanf("%d", &score);
    if (score >= 60)                    /* catches 95 as well */
        printf("satisfactory\n");
    else if (score >= 75)
        printf("good\n");               /* never reached */
    else if (score >= 90)
        printf("excellent\n");          /* never reached */
    else
        printf("failed\n");
    return 0;
}
```

Правило: проверяйте от **самого строгого** условия к самому слабому.

### Цепочка или отдельные if?

В цепочке выполнится не больше одной ветки. Отдельные `if` проверяются **все**, и сработать могут несколько:

```c stdin="30"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    if (n % 2 == 0)
        printf("divisible by 2\n");
    if (n % 3 == 0)
        printf("divisible by 3\n");
    if (n % 5 == 0)
        printf("divisible by 5\n");
    return 0;
}
```

Попробуйте заменить второй и третий `if` на `else if` и сравните вывод.

## Вложенные if

Внутри ветки может стоять любой код, в том числе другой `if`:

```c stdin="1 25"
#include <stdio.h>

int main(void)
{
    int is_member, amount;

    scanf("%d %d", &is_member, &amount);
    if (is_member) {
        if (amount > 20) {
            printf("discount 15%%\n");
        } else {
            printf("discount 5%%\n");
        }
    } else {
        printf("no discount\n");
    }
    return 0;
}
```

### Висячий else

Без скобок непонятно, к какому `if` относится `else`. Правило Си: **к ближайшему предыдущему `if`, у которого ещё нет `else`**. Отступы ни на что не влияют:

```c stdin="-5"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    if (n > 0)
        if (n > 100)
            printf("big\n");
    else                            /* belongs to the inner if! */
        printf("negative or zero\n");
    printf("done\n");
    return 0;
}
```

Для `-5` не печатается ничего, кроме `done`, а для `7` появится `negative or zero`. Компилятор предупреждает: `suggest explicit braces to avoid ambiguous 'else'`. Фигурные скобки снимают вопрос.

## Проверка ввода

Условия — естественное место для проверки данных. Сначала отсекают ошибки, потом работают с правильными значениями:

```c stdin="13"
#include <stdio.h>

int main(void)
{
    int month;

    if (scanf("%d", &month) != 1) {
        printf("not a number\n");
    } else if (month < 1 || month > 12) {
        printf("no such month\n");
    } else {
        printf("month %d is ok\n", month);
    }
    return 0;
}
```

Введите в **Input** слово вместо числа: `scanf` вернёт 0, и программа это заметит.

> [!EMBEDDED]
> Barr Group (правило 8.2) требует, чтобы цепочка `else if` всегда заканчивалась веткой `else` — даже если «такого не может быть». В ней сообщают об ошибке или переводят устройство в безопасное состояние.

```quiz
? Сколько веток выполнится в цепочке `if … else if … else if … else`?
+ ровно одна
- все с истинными условиями
- не меньше одной
> Выполняется первая подходящая, а при их отсутствии — `else`.

? Что напечатает программа при `t = 35`?
| if (t > 0)
|     printf("A");
| else if (t > 20)
|     printf("B");
| else if (t > 30)
|     printf("C");
+ A
- C
- ABC
> Первое же условие истинно, остальные не проверяются.

? Что напечатает программа при `a = 1, b = 5`?
| if (a > 2)
|     if (b > 2)
|         printf("X");
| else
|     printf("Y");
- X
- Y
+ ничего
> `else` относится к внутреннему `if`, а внешнее условие ложно.

? К какому `if` относится `else` без фигурных скобок?
+ к ближайшему предыдущему `if` без `else`
- к первому `if` в программе
- к тому, с которым совпадает отступ
```

## Практика

````task
id: water-state
title: Состояние воды
---
Прочитайте температуру воды (целое число градусов Цельсия) и напечатайте `ice`, если она **не выше** 0, `steam`, если **не ниже** 100, и `water` в остальных случаях.
---starter
#include <stdio.h>

int main(void)
{
    int t;
    scanf("%d", &t);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int t;
    scanf("%d", &t);
    if (t <= 0) {
        printf("ice\n");
    } else if (t >= 100) {
        printf("steam\n");
    } else {
        printf("water\n");
    }
    return 0;
}
---tests
stdin: 20
stdout:
water
===
stdin: 0
stdout:
ice
===
stdin: 100
stdout:
steam
===
stdin: -15
stdout:
ice
===
stdin: 99
stdout:
water
---hint
Границы 0 и 100 входят в крайние варианты: `<=` и `>=`.
````

````task
id: income-tax
title: Ступенчатый налог
---
Налог считается по ступеням:

- с первых 1000 — 0 %;
- с части от 1000 до 5000 — 10 %;
- с части свыше 5000 — 20 %.

Прочитайте доход (целое неотрицательное число) и напечатайте налог с двумя знаками после точки. Например, с дохода 6000 налог равен (5000 − 1000) · 0,1 + (6000 − 5000) · 0,2 = 600, то есть `600.00`.
---starter
#include <stdio.h>

int main(void)
{
    int income;
    scanf("%d", &income);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int income;
    double tax;
    scanf("%d", &income);
    if (income <= 1000) {
        tax = 0.0;
    } else if (income <= 5000) {
        tax = (income - 1000) * 0.10;
    } else {
        tax = 4000 * 0.10 + (income - 5000) * 0.20;
    }
    printf("%.2f\n", tax);
    return 0;
}
---tests
stdin: 6000
stdout:
600.00
===
stdin: 1000
stdout:
0.00
===
stdin: 1005
stdout:
0.50
===
stdin: 5000
stdout:
400.00
===
stdin: 0
stdout:
0.00
---hint
Налог с последней ступени прибавляется к **полному** налогу предыдущей: 4000 · 0,1 = 400.
````

````task
id: quadratic
title: Квадратное уравнение
---
Прочитайте вещественные коэффициенты `a b c` уравнения ax² + bx + c = 0 и напечатайте корни с тремя знаками после точки:

- если `a` равно 0 — `not quadratic`;
- если корней нет — `no real roots`;
- если корень один — `x = 1.000`;
- если два — `x1 = 1.000, x2 = 2.000`, меньший первым.
---starter
#include <stdio.h>
#include <math.h>

int main(void)
{
    double a, b, c;
    scanf("%lf %lf %lf", &a, &b, &c);

    return 0;
}
---solution
#include <stdio.h>
#include <math.h>

int main(void)
{
    double a, b, c;
    scanf("%lf %lf %lf", &a, &b, &c);
    if (a == 0.0) {
        printf("not quadratic\n");
    } else {
        double d = b * b - 4 * a * c;
        if (d < 0) {
            printf("no real roots\n");
        } else if (d == 0) {
            printf("x = %.3f\n", -b / (2 * a));
        } else {
            double x1 = (-b - sqrt(d)) / (2 * a);
            double x2 = (-b + sqrt(d)) / (2 * a);
            if (x1 > x2) {
                double temp = x1;
                x1 = x2;
                x2 = temp;
            }
            printf("x1 = %.3f, x2 = %.3f\n", x1, x2);
        }
    }
    return 0;
}
---tests
stdin: 1 -3 2
stdout:
x1 = 1.000, x2 = 2.000
===
stdin: 1 -4 4
stdout:
x = 2.000
===
stdin: 1 0 1
stdout:
no real roots
===
stdin: 0 2 1
stdout:
not quadratic
===
stdin: -2 0 8
stdout:
x1 = -2.000, x2 = 2.000
---hint
Дискриминант: d = b² − 4ac. Корни: (−b ± √d) / (2a). Не забудьте скобки вокруг `2 * a`.
---hint
При отрицательном `a` формула с минусом даёт **больший** корень. Сравните корни и при необходимости поменяйте местами.
````
