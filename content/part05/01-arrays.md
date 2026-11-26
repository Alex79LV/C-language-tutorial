---
id: arrays-intro
title: Массивы
summary: Много значений под одним именем, индексы от нуля, инициализация, обход циклом, размер массива и число элементов, выход за границы, ввод неизвестного количества чисел.
sources: Прата, гл. 10 («Arrays»); Кочан, гл. 7; Шилдт «Полный справочник по C», гл. 4; King, гл. 8.1; Barr Group «Embedded C Coding Standard», правило 8.4
---

## Зачем нужны массивы

Среднее из тысячи чисел можно посчитать, не храня их. Но чтобы узнать, сколько чисел **больше среднего**, нужно пройти по ним второй раз — значит, запомнить. Тысяча переменных `x1`, `x2`, … не годится. Нужен **массив**: ряд элементов **одного типа** под одним именем.

```c debug
#include <stdio.h>

int main(void)
{
    int scores[5];

    scores[0] = 70;
    scores[1] = 85;
    scores[2] = 60;
    scores[3] = 92;
    scores[4] = scores[0] + 5;
    printf("first %d, last %d\n", scores[0], scores[4]);
    return 0;
}
```

`int scores[5];` выделяет память под пять `int`, лежащих **подряд**. Число в квадратных скобках при обращении — **индекс**. Индексы начинаются **с нуля**: у массива из 5 элементов они идут от 0 до 4. Элемент `scores[2]` — обычная переменная типа `int`: её можно читать, менять, передавать в `scanf` как `&scores[2]`.

В отладчике видно, что адреса соседних элементов отличаются на 4 байта — размер `int`.

## Массив и цикл

Индексом может быть любое целое выражение, поэтому массивы и `for` созданы друг для друга:

```c debug stdin="4 8 15 16 23"
#include <stdio.h>

#define SIZE 5

int main(void)
{
    int a[SIZE];
    int sum = 0;

    for (int i = 0; i < SIZE; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = 0; i < SIZE; i++) {
        sum += a[i];
    }
    double average = (double)sum / SIZE;
    printf("average %.1f, above it:", average);
    for (int i = 0; i < SIZE; i++) {
        if (a[i] > average) {
            printf(" %d", a[i]);
        }
    }
    printf("\n");
    return 0;
}
```

Запомните эту форму цикла: `for (int i = 0; i < SIZE; i++)`. Начинаем с 0, знак `<`, размер — именованная константа. Тогда, чтобы изменить размер, достаточно исправить одну строку.

## Инициализация

```c
#include <stdio.h>

int main(void)
{
    int a[5] = {10, 20, 30, 40, 50};
    int b[5] = {1, 2};                      /* the rest are zeros */
    int c[5] = {0};                         /* all zeros */
    int days[] = {31, 28, 31, 30};          /* the compiler counts: 4 elements */
    int d[6] = {[2] = 7, [5] = 9};          /* C99: chosen elements */

    printf("%d %d | %d %d | %d | %d | %d %d\n", a[0], a[4], b[1], b[4], c[3], days[3], d[2], d[3]);
    return 0;
}
```

Если задан хотя бы один элемент, остальные обнуляются. Совсем без инициализации элементы локального массива содержат **мусор**, как и обычные переменные.

### Сколько элементов?

`sizeof` массива — его размер в **байтах**. Разделив на размер одного элемента, получим их число:

```c
#include <stdio.h>

int main(void)
{
    int days[] = {31, 28, 31, 30, 31, 30};
    int count = sizeof days / sizeof days[0];

    printf("%d bytes, %d elements\n", (int)sizeof days, count);
    return 0;
}
```

## Выход за границы

Обращение к элементу, которого нет, — **неопределённое поведение**. Си его не проверяет: настоящая программа прочитает или испортит чужую память и может продолжить работу как ни в чём не бывало. Учебная машина останавливается:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int a[3] = {1, 2, 3};
    int sum = 0;

    for (int i = 0; i <= 3; i++) {          /* should be i < 3 */
        sum += a[i];
    }
    printf("%d\n", sum);
    return 0;
}
```

Это ошибка на единицу — самая частая при работе с массивами. Переключите движок на gcc и запустите: скорее всего, программа напечатает неверное число и не сообщит ни о чём.

> [!EMBEDDED]
> Запись за границы массива на микроконтроллере портит соседние переменные, и устройство ведёт себя странно совсем в другом месте. Barr Group (правило 8.4) запрещает «магические» числа в границах циклов: размер массива должен быть именованной константой.

## Чего с массивами делать нельзя

- **Присваивать целиком**: `b = a;` не скомпилируется. Копируют поэлементно, циклом.
- **Сравнивать целиком**: `a == b` скомпилируется, но сравнит не содержимое, а адреса.
- **Менять размер** после создания.

## Неизвестное количество

Размер массива задаётся заранее, а чисел может прийти меньше. Обычный приём — массив с запасом и отдельный **счётчик**. Обязательно проверяйте, что место не кончилось:

```c stdin="5 3 9 1"
#include <stdio.h>

#define MAX 100

int main(void)
{
    int a[MAX];
    int n = 0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d numbers in reverse:", n);
    for (int i = n - 1; i >= 0; i--) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
```

Порядок условий важен: сначала `n < MAX`, и только потом чтение в `a[n]`.

```quiz
? Какой индекс у последнего элемента массива `int a[10]`?
= 9

? Чему равно `b[3]` после `int b[5] = {4, 6};`?
= 0

? Сколько байт занимает `int a[8]` на нашей платформе?
= 32

? Что не так: `for (int i = 1; i <= SIZE; i++) sum += a[i];`?
+ пропущен `a[0]`, и есть выход за границу
- ничего
- нужно `i += 4`

? Как скопировать массив `a` в `b`?
+ поэлементно в цикле
- `b = a;`
- `b[] = a[];`

? Как узнать число элементов массива `x`?
+ `sizeof x / sizeof x[0]`
- `sizeof x`
- `x.length`
```

## Практика

````task
id: print-reverse
title: В обратном порядке
---
Прочитайте `n` (не больше 100), затем `n` целых чисел и напечатайте их в обратном порядке через пробел.
---starter
#include <stdio.h>

#define MAX 100

int main(void)
{
    int a[MAX], n;
    scanf("%d", &n);

    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

int main(void)
{
    int a[MAX], n;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    for (int i = n - 1; i >= 0; i--) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 5\n1 2 3 4 5
stdout:
5 4 3 2 1
===
stdin: 1\n-7
stdout:
-7
===
stdin: 4\n0 0 9 -1
stdout:
-1 9 0 0
---hint
Последний элемент имеет индекс `n - 1`, первый — 0.
````

````task
id: above-average
title: Больше среднего
---
Прочитайте числа до конца ввода (не больше 100) и напечатайте их среднее с двумя знаками и количество чисел, которые **строго больше** среднего: `average 6.50, above 2`. Если чисел нет — `no data`.
---starter
#include <stdio.h>

#define MAX 100

int main(void)
{
    int a[MAX];
    int n = 0;

    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

int main(void)
{
    int a[MAX];
    int n = 0, above = 0;
    double sum = 0.0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        sum += a[n];
        n++;
    }
    if (n == 0) {
        printf("no data\n");
        return 0;
    }
    double average = sum / n;
    for (int i = 0; i < n; i++) {
        if (a[i] > average) {
            above++;
        }
    }
    printf("average %.2f, above %d\n", average, above);
    return 0;
}
---tests
stdin: 10 3 5 8
stdout:
average 6.50, above 2
===
stdin: 4 4 4
stdout:
average 4.00, above 0
===
stdin: -10 10 -10 11
stdout:
average 0.25, above 2
===
stdin:
stdout:
no data
---hint
Нужны два прохода: при первом читаем и складываем, при втором сравниваем со средним.
````

````task
id: day-number
title: Номер дня в году
---
Прочитайте день и месяц (дата правильная, год невисокосный) и напечатайте номер дня в году: 1 января — 1, 31 декабря — 365. Длины месяцев храните в массиве: никаких `switch` и длинных цепочек `if`.
---starter
#include <stdio.h>

int main(void)
{
    int day, month;

    while (scanf("%d %d", &day, &month) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    const int days[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    int day, month;

    while (scanf("%d %d", &day, &month) == 2) {
        int number = day;
        for (int m = 0; m < month - 1; m++) {
            number += days[m];
        }
        printf("%d\n", number);
    }
    return 0;
}
---rules
require /\[[^\]]*\]\s*=\s*\{/ Длины месяцев хранятся в массиве.
forbid /\bswitch\b/ `switch` не используется.
---tests
stdin: 1 1 31 12 1 3
stdout:
1
365
60
===
stdin: 15 7 28 2
stdout:
196
59
---hint
К номеру дня прибавьте длины всех **предыдущих** месяцев. У января индекс 0.
````
