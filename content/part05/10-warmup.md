---
id: warmup-5
title: Разминка: массивы и указатели
summary: Пять коротких задач — сумма и среднее, каждый второй элемент, проверка порядка, ошибка в поиске максимума, изменение переменной через указатель. Памятка по индексам.
sources: Задачи составлены для этого учебника
---

Почти каждая задача про массив начинается одинаково: прочитать количество, прочитать элементы, пройти по ним циклом.

```c stdin="4  12 7 30 5"
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }

    printf("first %d, last %d\n", a[0], a[n - 1]);
    return 0;
}
```

- Первый элемент — `a[0]`, последний — `a[n - 1]`. Элемента `a[n]` **нет**.
- Поэтому в цикле стоит `i < n`, а не `i <= n`.
- В цикле, который смотрит на соседа `a[i + 1]`, остановиться надо на шаг раньше: `i < n - 1`.

Указатель в этих задачах нужен один раз: чтобы функция изменила **чужую** переменную. Функции передают адрес `&x`, а внутри пишут `*p`.

## Задачи

````task
id: warm-5-1
title: Разминка 1. Сумма и среднее
---
Программа читает `n` (от 1 до 100) и `n` целых чисел. Напечатайте сумму и среднее с одним знаком после точки:

```text
sum 54, average 13.5
```

(для ввода `4 12 7 30 5`).
---starter
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;
    int sum = 0;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = 0; i < n; i++) {
        sum += a[i];
    }
    printf("sum %d, average %.1f\n", sum, (double)sum / n);
    return 0;
}
---tests
stdin: 4 12 7 30 5
stdout:
sum 54, average 13.5
===
stdin: 1 9
stdout:
sum 9, average 9.0
===
stdin: 3 -1 0 -1
stdout:
sum -2, average -0.7
---hint
Сумма и число элементов целые, поэтому перед делением сумму превращают в `double`: `(double)sum / n`.
````

````task
id: warm-5-2
title: Разминка 2. Через один
---
Программа читает `n` (от 1 до 100) и `n` чисел. Напечатайте первый, третий, пятый и так далее элементы, каждый на своей строке. Для ввода `5 10 20 30 40 50`:

```text
10
30
50
```
---starter
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = 0; i < n; i++) {
        printf("%d\n", a[i]);
    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = 0; i < n; i += 2) {
        printf("%d\n", a[i]);
    }
    return 0;
}
---tests
stdin: 5 10 20 30 40 50
stdout:
10
30
50
===
stdin: 4 1 2 3 4
stdout:
1
3
===
stdin: 2 8 9
stdout:
8
---hint
У первого, третьего и пятого элементов индексы 0, 2 и 4. Цикл не обязан увеличивать `i` на единицу: `i += 2`.
````

````task
id: warm-5-3
title: Разминка 3. По порядку ли
---
Программа читает `n` (от 1 до 100) и `n` чисел. Напечатайте `sorted`, если каждый следующий элемент **не меньше** предыдущего, иначе `not sorted`. Массив из одного элемента всегда упорядочен.
---starter
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;
    int ok = 1;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    // compare neighbours, set ok to 0 when the order is broken

    if (ok) {
        printf("sorted\n");
    } else {
        printf("not sorted\n");
    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;
    int ok = 1;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = 0; i < n - 1; i++) {
        if (a[i] > a[i + 1]) {
            ok = 0;
        }
    }
    if (ok) {
        printf("sorted\n");
    } else {
        printf("not sorted\n");
    }
    return 0;
}
---tests
stdin: 4 1 3 3 8
stdout:
sorted
===
stdin: 4 1 5 3 8
stdout:
not sorted
===
stdin: 3 1 2 0
stdout:
not sorted
===
stdin: 1 42
stdout:
sorted
---hint
Сравнивайте `a[i]` и `a[i + 1]`, цикл — до `i < n - 1`. Нашли нарушение — `ok = 0`. Обратно в 1 переменную не возвращайте.
````

````task
id: warm-5-4
title: Разминка 4. Почините максимум
---
Программа ищет наибольшее из чисел. На температурах `21 25 19` она права, а на морозе `-12 -5 -20` отвечает `max 0`. Исправьте одну строку.
---starter
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }

    int max = 0;
    for (int i = 0; i < n; i++) {
        if (a[i] > max) {
            max = a[i];
        }
    }
    printf("max %d\n", max);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int a[100];
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }

    int max = a[0];
    for (int i = 0; i < n; i++) {
        if (a[i] > max) {
            max = a[i];
        }
    }
    printf("max %d\n", max);
    return 0;
}
---tests
stdin: 3 21 25 19
stdout:
max 25
===
stdin: 3 -12 -5 -20
stdout:
max -5
===
stdin: 1 -7
stdout:
max -7
---hint
Нуля среди чисел может и не быть. Начинать надо с настоящего элемента массива.
````

````task
id: warm-5-5
title: Разминка 5. Прибавить через указатель
---
Напишите функцию `add_to(int *value, int amount)`. Она прибавляет `amount` к переменной, адрес которой получила. Сама ничего не печатает и не возвращает.
---starter
#include <stdio.h>

void add_to(int *value, int amount)
{

}

int main(void)
{
    int total = 0, x;

    while (scanf("%d", &x) == 1) {
        add_to(&total, x);
        printf("total %d\n", total);
    }
    return 0;
}
---solution
#include <stdio.h>

void add_to(int *value, int amount)
{
    *value += amount;
}

int main(void)
{
    int total = 0, x;

    while (scanf("%d", &x) == 1) {
        add_to(&total, x);
        printf("total %d\n", total);
    }
    return 0;
}
---tests
stdin: 5 10 -3
stdout:
total 5
total 15
total 12
===
stdin: 100
stdout:
total 100
---hint
`value` — это адрес, а `*value` — сама переменная. Изменить нужно `*value`.
````
