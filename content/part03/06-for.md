---
id: for-loop
title: Цикл for
summary: Три части цикла for в одной строке, область видимости счётчика, шаг и обратный счёт, таблицы, операция «запятая», пропущенные части и бесконечный цикл, целые счётчики вместо вещественных.
sources: Прата, гл. 6 («The for Loop», «The Comma Operator»); Кочан, гл. 5; Шилдт «Полный справочник по C», гл. 3; King, гл. 6.3 и 6.5; Barr Group «Embedded C Coding Standard», правило 8.4
---

## Всё управление в одной строке

Начальное значение, условие и изменение в `while` разбросаны по программе. `for` собирает их вместе:

```c debug
#include <stdio.h>

int main(void)
{
    for (int i = 1; i <= 5; i++) {
        printf("%d squared is %d\n", i, i * i);
    }
    return 0;
}
```

`for (init; condition; step) body` — начало, условие, шаг и тело — работает так же, как:

```c norun
init;
while (condition) {
    body
    step;
}
```

Начало выполняется один раз. Условие проверяется перед каждой итерацией. Шаг выполняется **после** тела. Порядок хорошо виден на [блок-схеме](#/flow/for).

Правило выбора простое: если число повторений известно заранее — `for`, если цикл ждёт события — `while`.

### Где видна переменная цикла

Переменная, объявленная в `for` (это можно начиная с C99), существует только внутри цикла. Если значение нужно после него, объявите её раньше:

```c
#include <stdio.h>

int main(void)
{
    int i;

    for (i = 0; i < 10; i += 3)
        printf("%d ", i);
    printf("| after the loop: %d\n", i);
    return 0;
}
```

## Любой шаг

```c
#include <stdio.h>

int main(void)
{
    for (int i = 10; i > 0; i -= 2)         /* backwards */
        printf("%d ", i);
    printf("\n");
    for (int i = 1; i <= 1000; i *= 2)      /* powers of two */
        printf("%d ", i);
    printf("\n");
    for (char c = 'a'; c <= 'h'; c++)       /* characters are numbers */
        printf("%c", c);
    printf("\n");
    return 0;
}
```

## Счёт от нуля

В Си принято считать **от нуля**: `for (i = 0; i < n; i++)` выполняет тело ровно `n` раз. Условие пишут со знаком `<`, а не `<=`. Эта привычка пригодится с массивами, где элементы тоже нумеруются с нуля.

```c stdin="20"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++)
        putchar('*');
    putchar('\n');
    return 0;
}
```

## Таблицы

`for` вместе с шириной поля в `printf` печатает ровные таблицы:

```c
#include <stdio.h>

int main(void)
{
    printf("%4s %6s %8s\n", "n", "n^2", "n^3");
    for (int n = 1; n <= 10; n++) {
        printf("%4d %6d %8d\n", n, n * n, n * n * n);
    }
    return 0;
}
```

### Вещественный шаг

Счётчик типа `double` опасен: ошибка округления накапливается, и последняя итерация может пропасть или оказаться лишней. Считайте целым числом, а вещественное значение **вычисляйте** из него:

```c
#include <stdio.h>

int main(void)
{
    int steps = 0;

    for (double x = 0.0; x != 1.0 && steps < 20; x += 0.1)
        steps++;
    printf("steps with a double counter: %d (stopped by the limit)\n", steps);

    for (int i = 0; i <= 10; i += 5)
        printf("x = %.1f\n", i / 10.0);
    return 0;
}
```

Сумма десяти слагаемых 0,1 не равна единице точно, поэтому первый цикл её «не заметил».

## Особые формы

**Запятая** позволяет вести два счётчика сразу:

```c
#include <stdio.h>

int main(void)
{
    for (int i = 0, j = 10; i < j; i++, j--)
        printf("%d-%d ", i, j);
    printf("\n");
    return 0;
}
```

**Любую часть можно пропустить.** Без условия цикл бесконечен: `for (;;)`. Выйти из него можно только изнутри — через `break`, о котором скоро пойдёт речь.

> [!EMBEDDED]
> Программа микроконтроллера никогда не заканчивается: после настройки она крутится в главном цикле `for (;;) { … }` или `while (1) { … }`. Barr Group (правило 8.4) требует писать бесконечные циклы именно в форме `for (;;)`.

> [!WARNING]
> Точка с запятой после скобок делает тело пустым: `for (i = 0; i < 5; i++);`. Следующий за ней блок выполнится один раз.

Ещё одна ловушка — обратный счёт беззнаковой переменной: `for (unsigned i = 10; i >= 0; i--)`. Условие `i >= 0` для `unsigned` истинно **всегда**: после 0 идёт 4294967295.

```quiz
? Сколько раз выполнится тело `for (int i = 0; i < 7; i++)`?
= 7

? Сколько раз выполнится тело `for (int i = 3; i <= 12; i += 3)`?
= 4
> 3, 6, 9, 12.

? Когда выполняется третья часть `for`?
+ после каждого выполнения тела
- перед каждым выполнением тела
- один раз в начале

? Что напечатает программа?
| int s = 0;
| for (int i = 1; i <= 4; i++)
|     s += i;
| printf("%d", s);
= 10

? Чем опасен цикл `for (unsigned i = 5; i >= 0; i--)`?
+ он бесконечен: беззнаковое число всегда не меньше 0
- он не выполнится ни разу
- `i--` не работает с `unsigned`
```

## Практика

````task
id: multiplication-row
title: Строка таблицы умножения
---
Прочитайте число `n` и напечатайте таблицу умножения на него от 1 до 10. Каждая строка имеет вид ` 7 x  3 =  21`: ширина полей 2, 2 и 3 (`%2d x %2d = %3d`).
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
    for (int i = 1; i <= 10; i++) {
        printf("%2d x %2d = %3d\n", n, i, n * i);
    }
    return 0;
}
---tests
stdin: 7
stdout:
 7 x  1 =   7
 7 x  2 =  14
 7 x  3 =  21
 7 x  4 =  28
 7 x  5 =  35
 7 x  6 =  42
 7 x  7 =  49
 7 x  8 =  56
 7 x  9 =  63
 7 x 10 =  70
===
stdin: 12
stdout:
12 x  1 =  12
12 x  2 =  24
12 x  3 =  36
12 x  4 =  48
12 x  5 =  60
12 x  6 =  72
12 x  7 =  84
12 x  8 =  96
12 x  9 = 108
12 x 10 = 120
---hint
Множитель — счётчик цикла от 1 до 10 включительно.
````

````task
id: integer-power
title: Степень
---
Прочитайте вещественное основание `x` и целый показатель `n` и напечатайте xⁿ с четырьмя знаками после точки. Показатель может быть нулевым и отрицательным: x⁰ = 1, x⁻ⁿ = 1 / xⁿ. Основание не равно нулю. Функцией `pow` не пользуйтесь.
---starter
#include <stdio.h>

int main(void)
{
    double x;
    int n;
    scanf("%lf %d", &x, &n);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    double x, result = 1.0;
    int n;
    scanf("%lf %d", &x, &n);
    int count = n < 0 ? -n : n;
    for (int i = 0; i < count; i++) {
        result *= x;
    }
    if (n < 0) {
        result = 1.0 / result;
    }
    printf("%.4f\n", result);
    return 0;
}
---rules
forbid /\bpow\s*\(/ Функция `pow` не используется.
---tests
stdin: 2 10
stdout:
1024.0000
===
stdin: 5 0
stdout:
1.0000
===
stdin: 2 -3
stdout:
0.1250
===
stdin: -1.5 3
stdout:
-3.3750
---hint
Произведение начинают накапливать с единицы. Для отрицательного показателя посчитайте степень модуля, а в конце возьмите обратное число.
````

````task
id: compound-interest
title: Сложные проценты
---
Вклад растёт на `p` процентов в год, проценты прибавляются к сумме. Прочитайте начальную сумму, `p` (вещественные числа) и число лет и напечатайте сумму в конце каждого года в виде `1: 1100.00`.
---starter
#include <stdio.h>

int main(void)
{
    double sum, p;
    int years;
    scanf("%lf %lf %d", &sum, &p, &years);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    double sum, p;
    int years;
    scanf("%lf %lf %d", &sum, &p, &years);
    for (int y = 1; y <= years; y++) {
        sum += sum * p / 100.0;
        printf("%d: %.2f\n", y, sum);
    }
    return 0;
}
---tests
stdin: 1000 10 3
stdout:
1: 1100.00
2: 1210.00
3: 1331.00
===
stdin: 500 4 1
stdout:
1: 520.00
---hint
За год к сумме прибавляется `sum * p / 100`.
````
