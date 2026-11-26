---
id: nested-loops
title: Вложенные циклы
summary: Цикл внутри цикла, сколько раз выполняется внутреннее тело, таблицы и рисунки из символов, внутренняя граница, зависящая от внешнего счётчика, и цена вложенности.
sources: Прата, гл. 6 («Nested Loops»); Кочан, гл. 5 («Nested for Loops»); King, гл. 6.3
---

## Цикл в теле цикла

Тело цикла может содержать другой цикл. На **каждую** итерацию внешнего внутренний выполняется целиком, от начала до конца:

```c debug
#include <stdio.h>

int main(void)
{
    for (int row = 1; row <= 3; row++) {
        for (int col = 1; col <= 4; col++) {
            printf("(%d,%d) ", row, col);
        }
        printf("\n");                   /* after each row */
    }
    return 0;
}
```

Внутренняя строка `printf` выполнится 3 · 4 = **12 раз**. Пройдите пример в отладчике: `col` пробегает от 1 до 4, и только потом `row` увеличивается на единицу.

Место `printf("\n")` важно: он стоит во внешнем цикле, но **после** внутреннего — один раз на строку.

## Таблица умножения

```c
#include <stdio.h>

int main(void)
{
    printf("    ");
    for (int b = 1; b <= 9; b++)
        printf("%4d", b);
    printf("\n");
    for (int a = 1; a <= 9; a++) {
        printf("%3d:", a);
        for (int b = 1; b <= 9; b++) {
            printf("%4d", a * b);
        }
        printf("\n");
    }
    return 0;
}
```

## Граница зависит от внешнего счётчика

```c debug stdin="5"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    for (int row = 1; row <= n; row++) {
        for (int col = 1; col <= row; col++) {
            putchar('*');
        }
        putchar('\n');
    }
    return 0;
}
```

В первой строке одна звёздочка, во второй две и так далее. Всего их 1 + 2 + … + n = n(n + 1)/2.

### Рисунки из символов

Чтобы нарисовать фигуру, опишите **одну строку** через её номер: сколько пробелов, сколько звёздочек. Для пирамиды высотой `n` в строке `row`:

- пробелов — `n - row`;
- звёздочек — `2 * row - 1`.

```c stdin="4"
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    for (int row = 1; row <= n; row++) {
        for (int i = 0; i < n - row; i++)
            putchar(' ');
        for (int i = 0; i < 2 * row - 1; i++)
            putchar('*');
        putchar('\n');
    }
    return 0;
}
```

## Перебор вариантов

Вложенные циклы перебирают **все сочетания**. Сколькими способами можно набрать сумму монетами по 10, 5 и 1?

```c stdin="20"
#include <stdio.h>

int main(void)
{
    int sum, ways = 0;

    scanf("%d", &sum);
    for (int tens = 0; tens * 10 <= sum; tens++) {
        for (int fives = 0; tens * 10 + fives * 5 <= sum; fives++) {
            int ones = sum - tens * 10 - fives * 5;
            printf("%d x 10 + %d x 5 + %d x 1\n", tens, fives, ones);
            ways++;
        }
    }
    printf("%d ways\n", ways);
    return 0;
}
```

Третий цикл не понадобился: число монет по 1 однозначно определяется остатком.

## Цена вложенности

Два цикла по 1000 — это миллион итераций, три — миллиард. Поэтому из внутреннего цикла выносят всё, что не зависит от его счётчика, и стараются сузить границы.

> [!EMBEDDED]
> На микроконтроллере без таймера задержку иногда делают пустыми вложенными циклами. Оптимизирующий компилятор вправе их выбросить, ведь они ничего не вычисляют. Надёжнее использовать таймер.

> [!TIP]
> Давайте счётчикам осмысленные имена: `row` и `col` вместо `i` и `j`. Перепутать их в тройной вложенности очень легко.

```quiz
? Сколько звёздочек напечатает программа?
| for (int i = 0; i < 4; i++)
|     for (int j = 0; j < 5; j++)
|         putchar('*');
= 20

? Сколько звёздочек напечатает программа?
| for (int i = 1; i <= 4; i++)
|     for (int j = 1; j <= i; j++)
|         putchar('*');
= 10
> 1 + 2 + 3 + 4.

? Что меняется чаще?
+ счётчик внутреннего цикла
- счётчик внешнего цикла
- одинаково

? Где должен стоять `putchar('\n')`, чтобы каждая строка таблицы заканчивалась переводом строки?
+ во внешнем цикле после внутреннего
- во внутреннем цикле
- после обоих циклов
```

## Практика

````task
id: hollow-box
title: Пустая рамка
---
Прочитайте ширину и высоту (не меньше 1) и нарисуйте рамку из звёздочек: по краям `*`, внутри пробелы. Для `5 3`:

```text
*****
*   *
*****
```
---starter
#include <stdio.h>

int main(void)
{
    int width, height;
    scanf("%d %d", &width, &height);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int width, height;
    scanf("%d %d", &width, &height);
    for (int row = 0; row < height; row++) {
        for (int col = 0; col < width; col++) {
            if (row == 0 || row == height - 1 || col == 0 || col == width - 1) {
                putchar('*');
            } else {
                putchar(' ');
            }
        }
        putchar('\n');
    }
    return 0;
}
---tests
stdin: 5 3
stdout:
*****
*   *
*****
===
stdin: 1 4
stdout:
*
*
*
*
===
stdin: 4 1
stdout:
****
===
stdin: 6 5
stdout:
******
*    *
*    *
*    *
******
---hint
Звёздочка печатается, если это первая или последняя строка **или** первый или последний столбец.
````

````task
id: primes-up-to
title: Простые числа
---
Прочитайте `n` (не меньше 2) и напечатайте через пробел все простые числа от 2 до `n`, а на второй строке — их количество. Простое число делится только на 1 и на себя.
---starter
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int n;
    scanf("%d", &n);

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

int main(void)
{
    int n, count = 0;
    scanf("%d", &n);
    for (int p = 2; p <= n; p++) {
        bool prime = true;
        for (int d = 2; d * d <= p; d++) {
            if (p % d == 0) {
                prime = false;
                break;
            }
        }
        if (prime) {
            printf("%d ", p);
            count++;
        }
    }
    printf("\n%d\n", count);
    return 0;
}
---tests
stdin: 30
stdout:
2 3 5 7 11 13 17 19 23 29
10
===
stdin: 2
stdout:
2
1
===
stdin: 100
stdout:
2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 53 59 61 67 71 73 79 83 89 97
25
---hint
Флаг `prime` нужно устанавливать **внутри** внешнего цикла — заново для каждого числа.
````

````task
id: diamond
title: Ромб
---
Прочитайте `n` и нарисуйте ромб высотой `2n - 1` строк. Для 3:

```text
  *
 ***
*****
 ***
  *
```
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
    for (int line = 1; line <= 2 * n - 1; line++) {
        int row = line <= n ? line : 2 * n - line;      /* 1 .. n .. 1 */
        for (int i = 0; i < n - row; i++) {
            putchar(' ');
        }
        for (int i = 0; i < 2 * row - 1; i++) {
            putchar('*');
        }
        putchar('\n');
    }
    return 0;
}
---tests
stdin: 3
stdout:
  *
 ***
*****
 ***
  *
===
stdin: 1
stdout:
*
===
stdin: 5
stdout:
    *
   ***
  *****
 *******
*********
 *******
  *****
   ***
    *
---hint
Строка ромба устроена как строка пирамиды, только её «номер» сначала растёт от 1 до `n`, а потом убывает до 1.
---hint
Для строки `line` больше `n` номер равен `2 * n - line`.
````
