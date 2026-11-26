---
id: alg-1-5
title: Сортировка без сравнений и поиск
summary: Почему сравнениями быстрее n log n нельзя, сортировка подсчётом, поразрядная, по корзинам; двоичный поиск границы, поиск по ответу, поиск в повёрнутом массиве, троичный поиск, что выбрать.
sources: Mastering Algorithms with C, гл. 12 («Counting Sort», «Radix Sort», «Binary Search»); Data Structures Using C, 2nd ed., гл. 14; Практика языка C (МФТИ), семинары 3.1–3.3
---

## Предел сравнений

Сравнение отвечает «да» или «нет». Порядков у `n` элементов — `n!`, и чтобы различить их все, нужно не меньше `log₂(n!) ≈ n log n` сравнений. Быстрее **сравнениями** нельзя никак. Но если о ключах что-то известно, можно не сравнивать.

## Подсчёт

Ключи — небольшие целые. Посчитаем, сколько раз встречается каждый:

```c
#include <stdio.h>

#define K 10                                /* the keys are 0..K-1 */

typedef struct {
    int key;
    char tag;
} item_t;

static void counting_sort(const item_t in[], item_t out[], int n)
{
    int start[K + 1] = { 0 };

    for (int i = 0; i < n; i++) {
        start[in[i].key + 1]++;             /* how many of each */
    }
    for (int k = 0; k < K; k++) {
        start[k + 1] += start[k];           /* where each group begins */
    }
    for (int i = 0; i < n; i++) {
        out[start[in[i].key]++] = in[i];
    }
}

int main(void)
{
    item_t a[] = { { 3, 'a' }, { 1, 'b' }, { 3, 'c' }, { 0, 'd' }, { 1, 'e' } }, b[5];

    counting_sort(a, b, 5);
    for (int i = 0; i < 5; i++) {
        printf("%d%c ", b[i].key, b[i].tag);
    }
    printf("\n");
    return 0;
}
```

O(n + k), устойчиво. Сдвиг `key + 1` — чтобы после накопления `start[k]` оказался **началом** группы `k`.

## Поразрядная

Если ключи велики, сортируют по **одному разряду**, начиная с младшего, устойчивым подсчётом. После прохода по байту 0, потом 1, 2 и 3 массив 32-битных чисел упорядочен: четыре прохода вместо `log n`.

```c
#include <stdio.h>
#include <string.h>
#include <stdint.h>

static void radix_sort(uint32_t a[], int n)
{
    static uint32_t b[100];

    for (int shift = 0; shift < 32; shift += 8) {
        int start[257] = { 0 };

        for (int i = 0; i < n; i++) {
            start[((a[i] >> shift) & 0xFFu) + 1]++;
        }
        for (int k = 0; k < 256; k++) {
            start[k + 1] += start[k];
        }
        for (int i = 0; i < n; i++) {
            b[start[(a[i] >> shift) & 0xFFu]++] = a[i];
        }
        memcpy(a, b, (size_t)n * sizeof a[0]);
    }
}

int main(void)
{
    uint32_t a[] = { 70000u, 5u, 4000000000u, 256u, 255u, 65536u };

    radix_sort(a, 6);
    for (int i = 0; i < 6; i++) {
        printf("%lu ", (unsigned long)a[i]);
    }
    printf("\n");
    return 0;
}
```

Держится на устойчивости: порядок по младшему байту не должен испортиться при сортировке по старшему. Для знаковых чисел сначала переворачивают знаковый бит.

## Граница

Двоичный поиск находит не только элемент, но и **границу**: первый элемент не меньше `x`. Это полезнее «найти или −1»: из границы видно, где вставить и сколько одинаковых.

```c debug stdin="5"
#include <stdio.h>

/* The first index where a[i] >= x; n if there is none. */
static int lower_bound(const int a[], int n, int x)
{
    int low = 0, high = n;                  /* the answer is in low..high */

    while (low < high) {
        int mid = low + (high - low) / 2;

        if (a[mid] < x) {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    return low;
}

int main(void)
{
    int a[] = { 1, 3, 5, 5, 5, 8 }, x;

    if (scanf("%d", &x) == 1) {
        int from = lower_bound(a, 6, x), to = lower_bound(a, 6, x + 1);

        printf("from %d, count %d\n", from, to - from);
    }
    return 0;
}
```

Инвариант: всё левее `low` меньше `x`, всё от `high` и правее — не меньше. Цикл кончается, когда они сошлись. Проверьте себя: почему здесь `high = mid`, а не `mid - 1`?

## Поиск по ответу

Двоичный поиск работает не только в массиве. Нужно одно: условие, которое сначала **ложно**, а потом всегда **истинно**. Пример: наименьшая скорость, при которой успеем; наименьший размер буфера, которого хватит.

```c
#include <stdio.h>

/* Can all parts be cut from the cables if each part is len long? */
static int enough(const int cable[], int n, int len, int parts)
{
    int total = 0;

    for (int i = 0; i < n; i++) {
        total += cable[i] / len;
    }
    return total >= parts;
}

int main(void)
{
    int cable[] = { 802, 743, 457, 539 };
    int low = 1, high = 802;                /* the largest len that is enough: in low..high */

    while (low < high) {
        int mid = low + (high - low + 1) / 2;       /* rounds up */

        if (enough(cable, 4, mid, 11)) {
            low = mid;
        } else {
            high = mid - 1;
        }
    }
    printf("%d\n", low);
    return 0;
}
```

Когда ищут **последнее** истинное и пишут `low = mid`, середину округляют **вверх** — иначе при двух оставшихся `mid == low` и цикл не кончится.

## Что выбрать

| Данные | Сортировка |
|---|---|
| меньше 20 элементов | вставки |
| почти упорядочены | вставки |
| целые ключи из малого диапазона | подсчёт |
| много 32-битных чисел | поразрядная |
| нужна устойчивость | слияние |
| нет второй памяти, важен худший случай | куча |
| обычный случай | `qsort` |

> [!EMBEDDED]
> Двоичный поиск — основа таблиц калибровки: по отсчёту АЦП находят отрезок таблицы и интерполируют. Подсчёт удобен для медианы 8-битных данных: 256 счётчиков, и ни одного сравнения элементов между собой.

```quiz
? Почему подсчёт может быть быстрее O(n log n)?
+ он не сравнивает элементы
- он использует рекурсию
- он сортирует только половину

? В каком порядке поразрядная сортировка проходит разряды?
+ от младшего к старшему
- от старшего к младшему
- в любом

? Что вернёт `lower_bound`, если все элементы меньше `x`?
+ `n`
- `-1`
- `0`

? Ищем последнее истинное, пишем `low = mid`. Как считать середину?
+ с округлением вверх
- с округлением вниз
- всё равно

? Сколько проходов делает поразрядная сортировка 32-битных чисел по байтам?
= 4
```

## Упражнения

````task
id: alg-ex-1-9
title: Упражнение G1-9. Поразрядная сортировка чисел со знаком
---
Напишите `void radix_sort(int32_t a[], int n)` — поразрядная сортировка по байтам чисел **со знаком** (`n` до 200). Сравнивать элементы между собой нельзя. Переворот старшего бита превращает порядок чисел со знаком в порядок чисел без знака.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>

void radix_sort(int32_t a[], int n)
{
}

int main(void)
{
    static int32_t a[200];
    int n = 0, x;

    while (n < 200 && scanf("%d", &x) == 1) {
        a[n++] = x;
    }
    radix_sort(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", (int)a[i]);
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>

void radix_sort(int32_t a[], int n)
{
    static uint32_t b[200], c[200];

    for (int i = 0; i < n; i++) {
        b[i] = (uint32_t)a[i] ^ 0x80000000u;
    }
    for (int shift = 0; shift < 32; shift += 8) {
        int start[257] = { 0 };

        for (int i = 0; i < n; i++) {
            start[((b[i] >> shift) & 0xFFu) + 1]++;
        }
        for (int k = 0; k < 256; k++) {
            start[k + 1] += start[k];
        }
        for (int i = 0; i < n; i++) {
            c[start[(b[i] >> shift) & 0xFFu]++] = b[i];
        }
        memcpy(b, c, (size_t)n * sizeof b[0]);
    }
    for (int i = 0; i < n; i++) {
        a[i] = (int32_t)(b[i] ^ 0x80000000u);
    }
}

int main(void)
{
    static int32_t a[200];
    int n = 0, x;

    while (n < 200 && scanf("%d", &x) == 1) {
        a[n++] = x;
    }
    radix_sort(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", (int)a[i]);
    }
    printf("\n");
    return 0;
}
---rules
forbid /\bqsort\b/ Без `qsort`.
forbid /a\s*\[[^\]]*\]\s*[<>]=?\s*a\s*\[/ Элементы не сравниваются.
---tests
stdin: 5 -1 0 300 -70000 2147483647 -2147483648 256 -256
stdout:
-2147483648 -70000 -256 -1 0 5 256 300 2147483647 
===
stdin: 7
stdout:
7 
===
stdin: 3 3 -3 3 -3
stdout:
-3 -3 3 3 3 
---hint
Переверните старший бит, отсортируйте как числа без знака, переверните обратно.
````

````task
id: alg-ex-1-10
title: Упражнение G1-10. Наименьшая скорость
---
Станок обрабатывает партии по порядку, каждая партия — целое число часов: `ceil(размер / скорость)` (за час — не больше `скорость` деталей и только из одной партии). Найдите **наименьшую** целую скорость, при которой все партии уложатся в `h` часов. Если это невозможно (партий больше, чем часов), выведите `impossible`.

Ввод: `n h`, затем размеры (до 100 000). Ответ ищите двоичным поиском, проверка одной скорости — O(n). Партий не больше 1000.
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

static int a[1000];

static long hours(int n, int speed)
{
    long total = 0;

    for (int i = 0; i < n; i++) {
        total += (a[i] + speed - 1) / speed;
    }
    return total;
}

int main(void)
{
    int n, low = 1, high = 1;
    long h;

    if (scanf("%d %ld", &n, &h) != 2) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &a[i]) != 1) {
            return 1;
        }
        if (a[i] > high) {
            high = a[i];
        }
    }
    if (n > h) {
        printf("impossible\n");
        return 0;
    }
    while (low < high) {
        int mid = low + (high - low) / 2;

        if (hours(n, mid) <= h) {
            high = mid;
        } else {
            low = mid + 1;
        }
    }
    printf("%d\n", low);
    return 0;
}
---tests
stdin: 4 8 3 6 7 11
stdout:
4
===
stdin: 5 5 30 11 23 4 20
stdout:
30
===
stdin: 5 6 30 11 23 4 20
stdout:
23
===
stdin: 3 2 1 1 1
stdout:
impossible
===
stdin: 1 100000 100000
stdout:
1
---hint
Условие «укладываемся» ложно на малых скоростях и истинно на больших: ищите первую истинную. Скорость больше наибольшей партии не нужна.
````
