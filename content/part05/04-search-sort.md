---
id: search-sort
title: Поиск и сортировка
summary: Линейный и двоичный поиск, сортировка выбором, пузырьком и вставками, сколько действий они делают, слияние двух упорядоченных массивов.
sources: Кочан, гл. 8 («Sorting Arrays») и 10 («A Better Search Method»); Прата, гл. 11; King, гл. 8–9; K&R, разд. 3.3; Data Structures Using C
---

## Линейный поиск

Чтобы найти значение в неупорядоченном массиве, приходится просмотреть элементы по одному. Для миллиона элементов это до миллиона сравнений. Если массив **упорядочен**, можно гораздо быстрее.

## Двоичный поиск

Открываем словарь посередине. Нужное слово раньше — отбрасываем вторую половину, позже — первую. Каждый шаг делит оставшееся **пополам**. Вы уже писали это в задаче «Компьютер угадывает».

```c debug stdin="37"
#include <stdio.h>

/* binary_search: index of x in the sorted array a, or -1 */
int binary_search(const int a[], int n, int x)
{
    int low = 0, high = n - 1;

    while (low <= high) {
        int mid = low + (high - low) / 2;

        if (a[mid] == x) {
            return mid;
        }
        if (a[mid] < x) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return -1;
}

int main(void)
{
    int a[] = {3, 8, 11, 19, 24, 37, 41, 58, 63, 90};
    int x;

    scanf("%d", &x);
    printf("%d\n", binary_search(a, 10, x));
    return 0;
}
```

Для миллиона элементов хватит 20 шагов. Пройдите в отладчике поиск 37 и поиск 40, которого нет.

Три места, где легко ошибиться:

- условие `low <= high`, а не `<`: кусок из одного элемента тоже нужно проверить;
- `mid + 1` и `mid - 1`: без них цикл может стать бесконечным;
- `low + (high - low) / 2` вместо `(low + high) / 2`: сумма больших индексов переполнилась бы.

## Сортировка выбором

Идея: найти наименьший элемент и поменять его с первым, затем наименьший из оставшихся — со вторым, и так далее.

```c debug
#include <stdio.h>

void selection_sort(int a[], int n)
{
    for (int i = 0; i < n - 1; i++) {
        int min = i;

        for (int j = i + 1; j < n; j++) {
            if (a[j] < a[min]) {
                min = j;
            }
        }
        int temp = a[i];
        a[i] = a[min];
        a[min] = temp;
    }
}

int main(void)
{
    int a[] = {29, 10, 14, 37, 13};

    selection_sort(a, 5);
    for (int i = 0; i < 5; i++)
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
```

## Сортировка пузырьком

Проходим по массиву и меняем соседей, стоящих не по порядку. За проход наибольший «всплывает» в конец. Если за проход не было ни одного обмена, массив упорядочен:

```c debug
#include <stdio.h>
#include <stdbool.h>

int bubble_sort(int a[], int n)
{
    int passes = 0;
    bool swapped;

    do {
        swapped = false;
        for (int i = 0; i < n - 1 - passes; i++) {
            if (a[i] > a[i + 1]) {
                int temp = a[i];
                a[i] = a[i + 1];
                a[i + 1] = temp;
                swapped = true;
            }
        }
        passes++;
    } while (swapped);
    return passes;
}

int main(void)
{
    int a[] = {5, 1, 4, 2, 8};
    int passes = bubble_sort(a, 5);

    for (int i = 0; i < 5; i++)
        printf("%d ", a[i]);
    printf("(%d passes)\n", passes);
    return 0;
}
```

## Сортировка вставками

Так раскладывают карты в руке: берём очередную и вставляем на место среди уже разложенных, сдвигая большие вправо.

```c debug
#include <stdio.h>

void insertion_sort(int a[], int n)
{
    for (int i = 1; i < n; i++) {
        int x = a[i];
        int j = i;

        while (j > 0 && a[j - 1] > x) {
            a[j] = a[j - 1];
            j--;
        }
        a[j] = x;
    }
}

int main(void)
{
    int a[] = {7, 3, 9, 1, 5};

    insertion_sort(a, 5);
    for (int i = 0; i < 5; i++)
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
```

Порядок условий `j > 0 && a[j - 1] > x` защищает от обращения к `a[-1]`.

## Сколько это стоит

Все три сортировки в среднем делают порядка **n²** действий: вдвое больше данных — вчетверо дольше. Для десятков и сотен элементов этого достаточно. Для больших массивов есть `qsort` из стандартной библиотеки (урок [«Указатели на функции»](#/l/ptr-3-3)) и другие быстрые алгоритмы.

| Алгоритм | Когда хорош |
|---|---|
| выбором | мало обменов: ровно n − 1 |
| пузырьком | просто объяснить; почти упорядоченный массив |
| вставками | маленькие и почти упорядоченные массивы — обычно лучший из трёх |

> [!EMBEDDED]
> Сортировка вставками — частый выбор на микроконтроллере: код крошечный, дополнительной памяти не нужно. Ею сортируют несколько отсчётов датчика, чтобы взять средний — **медиану**, нечувствительную к выбросам.

## Слияние

Два **упорядоченных** массива объединяют в один за один проход: сравниваем первые ещё не взятые элементы и берём меньший.

```c debug
#include <stdio.h>

/* merge: merge sorted a and b into result, return its length */
int merge(const int a[], int na, const int b[], int nb, int result[])
{
    int i = 0, j = 0, k = 0;

    while (i < na && j < nb) {
        result[k++] = a[i] <= b[j] ? a[i++] : b[j++];
    }
    while (i < na) {
        result[k++] = a[i++];
    }
    while (j < nb) {
        result[k++] = b[j++];
    }
    return k;
}

int main(void)
{
    int a[] = {1, 4, 9}, b[] = {2, 3, 10, 12}, c[7];
    int n = merge(a, 3, b, 4, c);

    for (int i = 0; i < n; i++)
        printf("%d ", c[i]);
    printf("\n");
    return 0;
}
```

```quiz
? Какое условие нужно для двоичного поиска?
+ массив упорядочен
- массив без повторов
- длина — степень двойки

? Сколько примерно шагов двоичного поиска нужно для 1000 элементов?
+ 10
- 500
- 1000

? Что делает внутренний цикл сортировки выбором?
+ ищет наименьший из оставшихся
- меняет соседей
- сдвигает элементы вправо

? Во сколько раз дольше работает сортировка вставками для вдвое большего случайного массива?
= 4

? Почему важен порядок условий в `while (j > 0 && a[j - 1] > x)`?
+ иначе при `j == 0` будет обращение к `a[-1]`
- иначе сортировка будет обратной
- порядок не важен
```

## Практика

````task
id: sort-descending
title: По убыванию
---
Напишите функцию `sort_desc(int a[], int n)`, которая сортирует массив **по убыванию** любым способом. Программа читает числа до конца ввода (не больше 100) и печатает их через пробел.
---starter
#include <stdio.h>

#define MAX 100

void sort_desc(int a[], int n)
{

}

int main(void)
{
    int a[MAX], n = 0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    sort_desc(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

void sort_desc(int a[], int n)
{
    for (int i = 1; i < n; i++) {
        int x = a[i];
        int j = i;

        while (j > 0 && a[j - 1] < x) {
            a[j] = a[j - 1];
            j--;
        }
        a[j] = x;
    }
}

int main(void)
{
    int a[MAX], n = 0;

    while (n < MAX && scanf("%d", &a[n]) == 1) {
        n++;
    }
    sort_desc(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 3 9 1 7
stdout:
9 7 3 1
===
stdin: -5 0 -5 12 4 4
stdout:
12 4 4 0 -5 -5
===
stdin: 8
stdout:
8
===
stdin:
stdout:

---hint
Возьмите любую сортировку из урока и поменяйте знак сравнения.
````

````task
id: first-position
title: Первое вхождение
---
В упорядоченном массиве значение может повторяться. Напишите `first_position(a, n, x)` — индекс **первого** элемента, равного `x`, или −1. Сделайте это двоичным поиском: найдя `x`, не останавливайтесь, а продолжайте искать в левой половине, запомнив найденный индекс.

Программа считает сравнения через функцию `less_than`, которая увеличивает счётчик, и проверяет, что их немного. Обращайтесь к элементам только через `less_than(a[i], x)` и проверку на равенство.
---starter
#include <stdio.h>

#define N 1000

int steps;

int less_than(int a, int b)
{
    steps++;
    return a < b;
}

int first_position(const int a[], int n, int x)
{
    return -1;
}

int main(void)
{
    int a[N], x;

    for (int i = 0; i < N; i++) {
        a[i] = i / 10 * 2;          /* 0 x 10, 2 x 10, 4 x 10, ... */
    }
    while (scanf("%d", &x) == 1) {
        steps = 0;
        int position = first_position(a, N, x);
        printf("%d: %d %s\n", x, position, steps <= 12 ? "fast" : "slow");
    }
    return 0;
}
---solution
#include <stdio.h>

#define N 1000

int steps;

int less_than(int a, int b)
{
    steps++;
    return a < b;
}

int first_position(const int a[], int n, int x)
{
    int low = 0, high = n - 1, found = -1;

    while (low <= high) {
        int mid = low + (high - low) / 2;

        if (less_than(a[mid], x)) {
            low = mid + 1;
        } else {
            if (a[mid] == x) {
                found = mid;
            }
            high = mid - 1;
        }
    }
    return found;
}

int main(void)
{
    int a[N], x;

    for (int i = 0; i < N; i++) {
        a[i] = i / 10 * 2;          /* 0 x 10, 2 x 10, 4 x 10, ... */
    }
    while (scanf("%d", &x) == 1) {
        steps = 0;
        int position = first_position(a, N, x);
        printf("%d: %d %s\n", x, position, steps <= 12 ? "fast" : "slow");
    }
    return 0;
}
---rules
require /\bfirst_position\s*\([\s\S]*\bless_than\s*\([\s\S]*int\s+main/ Функция `first_position` сравнивает через `less_than`.
---tests
stdin: 0 2 100 198
stdout:
0: 0 fast
2: 10 fast
100: 500 fast
198: 990 fast
===
stdin: 3 -1 500
stdout:
3: -1 fast
-1: -1 fast
500: -1 fast
---hint
Если `a[mid]` меньше `x`, идём вправо. Иначе идём влево, а при равенстве ещё и запоминаем `mid`.
````

````task
id: median-filter
title: Медиана
---
Медиана — средний элемент упорядоченного набора, а для чётного количества — среднее арифметическое двух средних. Напишите `double median(const int a[], int n)`. Функция **не должна менять** исходный массив: сортируйте копию.

Программа читает `n` (от 1 до 100) и числа, печатает медиану с одним знаком, а затем исходные числа.
---starter
#include <stdio.h>

#define MAX 100

double median(const int a[], int n)
{
    return 0;
}

int main(void)
{
    int a[MAX], n;

    while (scanf("%d", &n) == 1 && n >= 1 && n <= MAX) {
        for (int i = 0; i < n; i++) {
            scanf("%d", &a[i]);
        }
        printf("median %.1f of", median(a, n));
        for (int i = 0; i < n; i++) {
            printf(" %d", a[i]);
        }
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX 100

double median(const int a[], int n)
{
    int copy[MAX];

    for (int i = 0; i < n; i++) {           /* insertion sort into the copy */
        int j = i;

        while (j > 0 && copy[j - 1] > a[i]) {
            copy[j] = copy[j - 1];
            j--;
        }
        copy[j] = a[i];
    }
    if (n % 2 == 1) {
        return copy[n / 2];
    }
    return (copy[n / 2 - 1] + copy[n / 2]) / 2.0;
}

int main(void)
{
    int a[MAX], n;

    while (scanf("%d", &n) == 1 && n >= 1 && n <= MAX) {
        for (int i = 0; i < n; i++) {
            scanf("%d", &a[i]);
        }
        printf("median %.1f of", median(a, n));
        for (int i = 0; i < n; i++) {
            printf(" %d", a[i]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 5 21 20 900 22 19 4 1 2 3 10
stdout:
median 21.0 of 21 20 900 22 19
median 2.5 of 1 2 3 10
===
stdin: 1 7 2 9 4
stdout:
median 7.0 of 7
median 6.5 of 9 4
---hint
Скопируйте массив и отсортируйте копию. Средний элемент — `copy[n / 2]`.
---hint
Для чётного `n` делите на 2.0, а не на 2.
````
