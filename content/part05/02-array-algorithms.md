---
id: array-algorithms
title: Приёмы работы с массивами
summary: Наибольший элемент и его место, поиск, подсчёт, разворот, сдвиг, вставка и удаление, массив счётчиков и гистограмма, таблица вместо if.
sources: Кочан, гл. 7 («Using Array Elements as Counters», «Generating Fibonacci Numbers»); Прата, гл. 10; King, гл. 8.1; K&R, разд. 1.6
---

Почти все действия с массивами складываются из нескольких приёмов. Разберём их по одному.

## Наибольший элемент и его место

Запоминаем не само значение, а **индекс** лучшего элемента. По индексу значение всегда можно получить, а наоборот — нет:

```c debug
#include <stdio.h>

int main(void)
{
    int a[] = {12, 45, 7, 45, 30};
    int n = sizeof a / sizeof a[0];
    int best = 0;                       /* index of the maximum so far */

    for (int i = 1; i < n; i++) {
        if (a[i] > a[best]) {
            best = i;
        }
    }
    printf("maximum %d at index %d\n", a[best], best);
    return 0;
}
```

Знак `>` оставляет **первый** из равных, `>=` нашёл бы последний.

## Поиск

Если нужного значения нет, об этом сообщают невозможным индексом, обычно −1:

```c stdin="7"
#include <stdio.h>

int main(void)
{
    int a[] = {12, 45, 7, 45, 30};
    int n = sizeof a / sizeof a[0];
    int target, position = -1;

    scanf("%d", &target);
    for (int i = 0; i < n; i++) {
        if (a[i] == target) {
            position = i;
            break;
        }
    }
    if (position >= 0)
        printf("found at index %d\n", position);
    else
        printf("not found\n");
    return 0;
}
```

## Разворот на месте

Меняем местами первый с последним, второй с предпоследним и так до **середины**. Если дойти до конца, всё развернётся обратно:

```c debug
#include <stdio.h>

#define N 5

int main(void)
{
    int a[N] = {1, 2, 3, 4, 5};

    for (int i = 0; i < N / 2; i++) {
        int temp = a[i];
        a[i] = a[N - 1 - i];
        a[N - 1 - i] = temp;
    }
    for (int i = 0; i < N; i++)
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
```

## Сдвиг, вставка и удаление

Чтобы **удалить** элемент, все следующие сдвигают на место влево. Чтобы **вставить**, сдвигают вправо — и обязательно **с конца**, иначе значения затрут друг друга:

```c debug
#include <stdio.h>

#define MAX 10

int main(void)
{
    int a[MAX] = {10, 20, 40, 50};
    int n = 4;

    /* insert 30 at index 2 */
    for (int i = n; i > 2; i--) {
        a[i] = a[i - 1];
    }
    a[2] = 30;
    n++;

    /* delete the element at index 0 */
    for (int i = 0; i < n - 1; i++) {
        a[i] = a[i + 1];
    }
    n--;

    for (int i = 0; i < n; i++)
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
```

Размер массива не меняется, меняется только счётчик `n` — число **занятых** элементов.

## Массив счётчиков

Очень полезный приём: индекс массива — **само значение**, а элемент — сколько раз оно встретилось.

```c debug stdin="5 3 5 4 2 5 4 1"
#include <stdio.h>

#define GRADES 6

int main(void)
{
    int count[GRADES] = {0};            /* count[g]: how many grades g */
    int grade;

    while (scanf("%d", &grade) == 1) {
        if (grade >= 1 && grade < GRADES) {
            count[grade]++;
        }
    }
    for (int g = 1; g < GRADES; g++) {
        printf("%d: ", g);
        for (int i = 0; i < count[g]; i++)
            putchar('*');
        printf(" %d\n", count[g]);
    }
    return 0;
}
```

Получилась **гистограмма**. Проверка значения перед `count[grade]++` обязательна: оценка 100 вышла бы за границу массива. Элемент `count[0]` не используется — так проще, чем вычитать единицу.

Счётчики могут считать и символы: `count[c - 'a']++` — для строчных букв.

## Таблица вместо условий

Массив с готовыми ответами часто заменяет длинную цепочку `if` или `switch`:

```c stdin="3"
#include <stdio.h>

int main(void)
{
    const int price[] = {0, 100, 190, 270, 340, 400};   /* price[n] for n items */
    int n;

    scanf("%d", &n);
    if (n >= 1 && n <= 5)
        printf("%d items cost %d\n", n, price[n]);
    else
        printf("from 1 to 5 items, please\n");
    return 0;
}
```

> [!EMBEDDED]
> На микроконтроллере таблицами заменяют медленные вычисления: синус для генерации сигнала, пересчёт показаний термистора в градусы, гамма-коррекцию светодиодов. С `const` таблица лежит во флеш-памяти и не расходует ОЗУ.

```quiz
? Почему при поиске максимума удобнее хранить индекс, а не значение?
+ по индексу можно узнать и значение, и место
- индекс занимает меньше памяти
- так быстрее

? До какого индекса идёт цикл разворота массива из `n` элементов?
+ пока `i < n / 2`
- пока `i < n`
- пока `i <= n`

? Почему при вставке элементы сдвигают с конца?
+ иначе первое же значение затрёт следующее
- так быстрее
- иначе изменится размер массива

? Что окажется в `count` после чисел 2 2 0 при `int count[3] = {0}` и `count[x]++`?
+ 1 0 2
- 2 2 0
- 0 2 1
```

## Практика

````task
id: second-largest
title: Второе по величине
---
Прочитайте числа до конца ввода (не больше 100) и напечатайте наибольшее и второе по величине **различное** значение: для `5 9 9 7` это `9 7`. Если различных значений меньше двух, напечатайте `no second`.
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
    int n = 0, best = 0, second = -1;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    for (int i = 1; i < n; i++) {
        if (a[i] > a[best]) {
            best = i;
        }
    }
    for (int i = 0; i < n; i++) {
        if (a[i] != a[best] && (second == -1 || a[i] > a[second])) {
            second = i;
        }
    }
    if (second == -1) {
        printf("no second\n");
    } else {
        printf("%d %d\n", a[best], a[second]);
    }
    return 0;
}
---tests
stdin: 5 9 9 7
stdout:
9 7
===
stdin: -3 -8 -5
stdout:
-3 -5
===
stdin: 4 4 4
stdout:
no second
===
stdin: 1
stdout:
no second
===
stdin: 10 20
stdout:
20 10
---hint
Сначала найдите наибольшее. Вторым проходом — наибольшее среди тех, кто ему **не равен**.
````

````task
id: remove-zeros
title: Убрать нули
---
Прочитайте числа до конца ввода (не больше 100) и удалите из массива все нули, сохранив порядок остальных. Напечатайте получившееся количество, двоеточие и сами числа: `3: 5 -2 8`. Постарайтесь обойтись **одним** проходом, без вложенных циклов.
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
    int n = 0, kept = 0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    for (int i = 0; i < n; i++) {
        if (a[i] != 0) {
            a[kept] = a[i];             /* kept never overtakes i */
            kept++;
        }
    }
    printf("%d:", kept);
    for (int i = 0; i < kept; i++) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 5 0 -2 0 0 8
stdout:
3: 5 -2 8
===
stdin: 0 0 0
stdout:
0:
===
stdin: 1 2 3
stdout:
3: 1 2 3
===
stdin: 0 7
stdout:
1: 7
---hint
Заведите второй индекс — место, куда записать следующий оставшийся элемент. Он никогда не обгоняет первый.
````

````task
id: letter-histogram
title: Частота букв
---
Прочитайте текст до конца ввода и посчитайте, сколько раз встретилась каждая латинская буква (регистр не важен). Напечатайте в алфавитном порядке только встретившиеся буквы, по одной на строке: `a 3`.
---starter
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

#define LETTERS 26

int main(void)
{
    int count[LETTERS] = {0};
    int c;

    while ((c = getchar()) != EOF) {
        if (isalpha(c)) {
            count[tolower(c) - 'a']++;
        }
    }
    for (int i = 0; i < LETTERS; i++) {
        if (count[i] > 0) {
            printf("%c %d\n", 'a' + i, count[i]);
        }
    }
    return 0;
}
---tests
stdin: Banana!
stdout:
a 3
b 1
n 2
===
stdin: Zz 123 aZ
stdout:
a 1
z 3
===
stdin: 42
stdout:

---hint
Букве `c` соответствует индекс `tolower(c) - 'a'` — от 0 до 25.
````
