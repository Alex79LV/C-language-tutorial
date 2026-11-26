---
id: while-loop
title: Цикл while
summary: Повторение, пока условие истинно. Счётчики и накопление суммы, чтение данных до конца ввода и до признака конца, бесконечные циклы и ошибка на единицу, разбор числа на цифры.
sources: Прата, гл. 5–6 («The while Statement», «C-Style Reading Loop»); Кочан, гл. 5; Шилдт «Полный справочник по C», гл. 3; King, гл. 6.1
---

## Повторять, пока верно

```c debug
#include <stdio.h>

int main(void)
{
    int i = 1;

    while (i <= 5) {
        printf("%d squared is %d\n", i, i * i);
        i++;
    }
    printf("after the loop i = %d\n", i);
    return 0;
}
```

`while` проверяет условие **перед** каждым повторением. Если оно истинно, выполняется тело цикла, и проверка повторяется. Если ложно, программа идёт дальше. Одно выполнение тела называют **итерацией**. Пройдите пример по шагам или по [блок-схеме](#/flow/while).

В любом таком цикле есть три части:

1. **начальное значение** — `int i = 1;`
2. **условие** — `i <= 5`
3. **изменение** — `i++`

Если забыть третью, условие никогда не станет ложным. Получится **бесконечный цикл**. Остановить его поможет кнопка Stop.

После цикла `i` равно 6: именно на этом значении условие стало ложным.

## Накопление результата

Сумму, произведение или количество собирают в переменной, которую заводят **до** цикла. Для суммы начальное значение 0, для произведения — 1.

```c stdin="5"
#include <stdio.h>

int main(void)
{
    int n, i = 1, sum = 0;
    long long product = 1;

    scanf("%d", &n);
    while (i <= n) {
        sum += i;
        product *= i;
        i++;
    }
    printf("sum = %d, factorial = %lld\n", sum, product);
    return 0;
}
```

Факториал растёт очень быстро: 13! уже не помещается в `int`, поэтому взят `long long`.

## Чтение неизвестного количества данных

### До конца ввода

`scanf` возвращает число успешно прочитанных значений. Её можно вызвать прямо в условии — это самая распространённая форма цикла чтения в Си:

```c stdin="4 8 15 16 23 42"
#include <stdio.h>

int main(void)
{
    int x, count = 0;
    double sum = 0.0;

    while (scanf("%d", &x) == 1) {
        sum += x;
        count++;
    }
    if (count > 0)
        printf("%d numbers, average %.2f\n", count, sum / count);
    else
        printf("no numbers\n");
    return 0;
}
```

Цикл закончится, когда данные кончатся или встретится не число. Обратите внимание на проверку `count > 0`: без неё пустой ввод привёл бы к делению на ноль.

> [!NOTE]
> В настоящей консоли конец ввода обозначают сочетанием клавиш: **Ctrl+Z** и Enter в Windows, **Ctrl+D** в Linux. В учебнике ввод кончается там, где кончается текст в поле **Input**.

### До признака конца

Иногда конец обозначают особым значением — **сигнальной меткой** (*sentinel*), например нулём. Первое число тогда читают до цикла, а следующие — в конце тела:

```c debug stdin="10 25 7 0"
#include <stdio.h>

int main(void)
{
    int x, total = 0;

    scanf("%d", &x);
    while (x != 0) {
        total += x;
        scanf("%d", &x);
    }
    printf("total = %d\n", total);
    return 0;
}
```

## Наибольшее из чисел

Приём: считаем наибольшим **первое** число и сравниваем с ним остальные.

```c stdin="-7 -3 -12 -5"
#include <stdio.h>

int main(void)
{
    int x, max;

    if (scanf("%d", &max) != 1) {
        printf("no numbers\n");
        return 0;
    }
    while (scanf("%d", &x) == 1) {
        if (x > max) {
            max = x;
        }
    }
    printf("max = %d\n", max);
    return 0;
}
```

Частая ошибка — начать с `max = 0`. Для отрицательных чисел, как здесь, ответ был бы неверным.

## Цифры числа

`n % 10` — последняя цифра, `n / 10` — число без неё. Повторяя это, пока число не станет нулём, перебирают все цифры с конца:

```c debug stdin="4729"
#include <stdio.h>

int main(void)
{
    int n, sum = 0, digits = 0;

    scanf("%d", &n);
    while (n > 0) {
        sum += n % 10;
        digits++;
        n /= 10;
    }
    printf("%d digits, sum %d\n", digits, sum);
    return 0;
}
```

## Типичные ошибки

- **Точка с запятой** после условия: `while (i < 5);` — тело пустое, цикл бесконечный.
- **Ошибка на единицу**: `<` вместо `<=` даёт на одну итерацию меньше. Проверяйте границы: что будет при первом и последнем значении?
- **Условие никогда не станет ложным**: `while (x != 1.0)` с `double` и шагом 0,1 может «проскочить» единицу. Счётчики делают целыми.
- **Забытые скобки**: без `{ }` в тело войдёт только одна инструкция.

```quiz
? Сколько раз выполнится тело?
| int i = 0;
| while (i < 3)
|     i++;
= 3

? Чему равно `i` после цикла `int i = 1; while (i < 10) i += 4;`?
= 13
> Значения: 1, 5, 9, 13. На 13 условие ложно.

? Что будет, если условие ложно с самого начала?
+ тело не выполнится ни разу
- тело выполнится один раз
- ошибка

? С чего начинать поиск наибольшего числа?
+ с первого прочитанного числа
- с нуля
- с 1000000

? Что делает `while (scanf("%d", &x) == 1)`?
+ читает числа, пока они есть
- читает одно число
- читает, пока число равно 1
```

## Практика

````task
id: countdown
title: Обратный отсчёт
---
Прочитайте положительное число `n` и напечатайте обратный отсчёт от `n` до 1 через пробел, а затем слово `Go!`. Для ввода `5` строка выглядит так: `5 4 3 2 1 Go!`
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
    while (n > 0) {
        printf("%d ", n);
        n--;
    }
    printf("Go!\n");
    return 0;
}
---tests
stdin: 5
stdout:
5 4 3 2 1 Go!
===
stdin: 1
stdout:
1 Go!
---hint
Уменьшать можно саму переменную `n`.
````

````task
id: min-max-average
title: Статистика измерений
---
Датчик прислал неизвестное количество целых чисел. Прочитайте их до конца ввода и напечатайте количество, наименьшее, наибольшее и среднее с одним знаком после точки. Для ввода `4 -2 10` вывод такой:

```text
count 3
min -2
max 10
average 4.0
```

Если чисел нет, напечатайте `no data`.
---starter
#include <stdio.h>

int main(void)
{
    int x;

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int x, min, max, count = 0;
    double sum = 0.0;

    min = max = 0;
    while (scanf("%d", &x) == 1) {
        if (count == 0 || x < min) {
            min = x;
        }
        if (count == 0 || x > max) {
            max = x;
        }
        sum += x;
        count++;
    }
    if (count == 0) {
        printf("no data\n");
    } else {
        printf("count %d\nmin %d\nmax %d\naverage %.1f\n", count, min, max, sum / count);
    }
    return 0;
}
---tests
stdin: 4 -2 10
stdout:
count 3
min -2
max 10
average 4.0
===
stdin: -5 -8 -6
stdout:
count 3
min -8
max -5
average -6.3
===
stdin: 7
stdout:
count 1
min 7
max 7
average 7.0
===
stdin:
stdout:
no data
---hint
Первое число становится и наименьшим, и наибольшим. Узнать, что число первое, можно по `count == 0`.
````

````task
id: reverse-digits
title: Число наоборот
---
Прочитайте неотрицательное целое число и постройте число, записанное теми же цифрами в обратном порядке: из `1234` получается `4321`, из `1200` — `21` (нули в начале исчезают). Напечатайте результат, а на второй строке — `palindrome`, если число не изменилось, и `not a palindrome`, если изменилось.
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
    int n, rest, reversed = 0;
    scanf("%d", &n);
    rest = n;
    while (rest > 0) {
        reversed = reversed * 10 + rest % 10;
        rest /= 10;
    }
    printf("%d\n", reversed);
    if (reversed == n) {
        printf("palindrome\n");
    } else {
        printf("not a palindrome\n");
    }
    return 0;
}
---tests
stdin: 1234
stdout:
4321
not a palindrome
===
stdin: 1200
stdout:
21
not a palindrome
===
stdin: 12321
stdout:
12321
palindrome
===
stdin: 0
stdout:
0
palindrome
---hint
Чтобы приписать цифру `d` справа к числу `r`: `r * 10 + d`.
---hint
Цикл разрушает число, поэтому для сравнения сохраните исходное значение в другой переменной.
````
