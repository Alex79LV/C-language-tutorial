---
id: alg-3-6
title: Поиск в строке. Итоги
summary: Простой поиск и его худший случай, алгоритм Кнута — Морриса — Пратта, алгоритм Хорспула, скользящий хеш Рабина — Карпа, поиск в потоке, как подступаться к новой задаче. Итоговые задачи трека.
sources: String Algorithms in C, гл. 2 («Classical algorithms for exact search»); Mastering Algorithms with C, гл. 4; Intermediate C Programming, 2nd ed., гл. 13
---

## Простой поиск

Приложить образец к каждому месту текста и сравнивать. В среднем это почти O(n): несовпадение обнаруживается быстро. Худший случай — O(n·m): текст `aaaa…a`, образец `aaab`.

## KMP

При несовпадении уже прочитанные символы известны — зачем читать их снова? Алгоритм **Кнута — Морриса — Пратта** заранее считает для каждого начала образца, какой его **конец совпадает с началом**: `border[i]` — длина такого совпадения. Тогда текст читается **строго вперёд**, без возвратов.

Образец `abcabd`: если прочли `abcab`, а дальше не `d`, то последние `ab` — уже начало нового совпадения; продолжаем со сравнения `c`.

```c debug
#include <stdio.h>
#include <string.h>

#define MAX 32

static void build(const char *p, int m, int border[])
{
    int k = 0;

    border[0] = 0;
    for (int i = 1; i < m; i++) {
        while (k > 0 && p[i] != p[k]) {
            k = border[k - 1];
        }
        if (p[i] == p[k]) {
            k++;
        }
        border[i] = k;
    }
}

int main(void)
{
    const char *text = "abcabcabdabcabd", *p = "abcabd";
    int border[MAX], m = (int)strlen(p), k = 0;

    build(p, m, border);
    for (int i = 0; i < m; i++) {
        printf("%c%d ", p[i], border[i]);
    }
    printf("\n");
    for (int i = 0; text[i] != '\0'; i++) {
        while (k > 0 && text[i] != p[k]) {
            k = border[k - 1];              /* shift the pattern, keep the text */
        }
        if (text[i] == p[k]) {
            k++;
        }
        if (k == m) {
            printf("found at %d\n", i - m + 1);
            k = border[k - 1];
        }
    }
    return 0;
}
```

Таблица строится **тем же** алгоритмом: образец ищется сам в себе. Время O(n + m): `k` растёт не больше чем на 1 за символ, значит, и уменьшений не больше.

## Хорспул

Сравниваем с **конца** образца. При несовпадении смотрим на последний символ окна: если его нет в образце, можно прыгнуть сразу на всю длину. Чем длиннее образец, тем быстрее — многие символы текста вообще не читаются.

```c
#include <stdio.h>
#include <string.h>

static int search(const char *text, int n, const char *p, int m, int *looked)
{
    int shift[256];

    for (int c = 0; c < 256; c++) {
        shift[c] = m;
    }
    for (int i = 0; i < m - 1; i++) {
        shift[(unsigned char)p[i]] = m - 1 - i;
    }
    for (int pos = 0; pos + m <= n; ) {
        int i = m - 1;

        while (i >= 0 && text[pos + i] == p[i]) {
            (*looked)++;
            i--;
        }
        if (i < 0) {
            return pos;
        }
        (*looked)++;
        pos += shift[(unsigned char)text[pos + m - 1]];
    }
    return -1;
}

int main(void)
{
    const char *text = "the quick brown fox jumps over the lazy dog";
    int looked = 0;
    int pos = search(text, (int)strlen(text), "lazy", 4, &looked);

    printf("at %d, %d of %d characters read\n", pos, looked, (int)strlen(text));
    return 0;
}
```

Худший случай — снова O(n·m), зато средний около O(n/m). Так устроены `grep` и поиск в редакторах.

## Рабин — Карп

Сравниваем не строки, а их **хеши**. Хеш окна пересчитывается за O(1): убрать левый символ, добавить правый. Совпал хеш — проверяем символы. Хорош, когда образцов **много** одной длины.

```c
#include <stdio.h>
#include <string.h>
#include <stdint.h>

int main(void)
{
    const char *text = "abracadabra", *p = "cada";
    int n = (int)strlen(text), m = (int)strlen(p);
    uint32_t hp = 0, ht = 0, high = 1;
    const uint32_t B = 257u;                /* arithmetic is modulo 2^32 */

    for (int i = 0; i < m; i++) {
        hp = hp * B + (unsigned char)p[i];
        ht = ht * B + (unsigned char)text[i];
        if (i > 0) {
            high *= B;                      /* B to the power m-1 */
        }
    }
    for (int i = 0; i + m <= n; i++) {
        if (ht == hp && memcmp(&text[i], p, (size_t)m) == 0) {
            printf("found at %d\n", i);
        }
        if (i + m < n) {
            ht = (ht - (unsigned char)text[i] * high) * B + (unsigned char)text[i + m];
        }
    }
    return 0;
}
```

## Поток

Текст приходит по байту (последовательный порт), хранить его негде. Простой поиск не годится: ему надо возвращаться. KMP — готовый **конечный автомат**: состояние — число `k`, и больше ничего помнить не надо.

## Как подступаться к задаче

1. Понять **размер** данных: при `n = 20` хватит перебора, при миллионе нужно O(n log n).
2. Написать самое простое верное решение — для проверки.
3. Найти **лишнюю работу**: что вычисляется повторно, что заведомо не подойдёт?
4. Вспомнить приёмы: отсортировать; два указателя; двоичный поиск; запомнить в таблице; хеш; куча; граф.
5. Выбрать структуру данных по нужным **операциям**.
6. Проверить края: пусто, один, все равны, самое большое.
7. Сравнить быстрое решение с простым на **случайных** данных — лучший способ найти ошибку.

Последний пункт стоит усвоить как привычку:

```c
#include <stdio.h>
#include <stdlib.h>

static int slow(const int a[], int n)
{
    int best = a[0];

    for (int i = 0; i < n; i++) {
        for (int j = i, sum = 0; j < n; j++) {
            sum += a[j];
            if (sum > best) {
                best = sum;
            }
        }
    }
    return best;
}

static int fast(const int a[], int n)
{
    int best = a[0], cur = a[0];

    for (int i = 1; i < n; i++) {
        cur = (cur > 0 ? cur : 0) + a[i];
        if (cur > best) {
            best = cur;
        }
    }
    return best;
}

int main(void)
{
    int tests = 0;

    srand(7);
    for (; tests < 500; tests++) {
        int a[8], n = 1 + rand() % 8;

        for (int i = 0; i < n; i++) {
            a[i] = rand() % 21 - 10;
        }
        if (slow(a, n) != fast(a, n)) {
            printf("different on the test %d\n", tests);
            return 1;
        }
    }
    printf("%d random tests passed\n", tests);
    return 0;
}
```

> [!EMBEDDED]
> Поиск синхропоследовательности в потоке — первая задача любого приёмника. Частая ошибка — при несовпадении начинать образец заново с **нуля**: тогда в потоке `AA AA 55` последовательность `AA 55` будет пропущена. Таблица KMP решает это правильно.

```quiz
? Почему KMP подходит для потока?
+ не возвращается по тексту
- читает с конца
- не использует таблиц

? Чему равна последняя `border` для образца `abab`?
= 2

? С какого конца образца сравнивает Хорспул?
+ с последнего символа
- с первого
- с середины

? Зачем в Рабине — Карпе проверять символы при совпадении хеша?
+ хеши разных строк могут совпасть
- чтобы найти длину
- так быстрее

? Как надёжнее всего проверить быстрый алгоритм?
+ сравнить с простым на случайных данных
- прочитать ещё раз
- запустить на одном примере
```

## Упражнения

````task
id: alg-ex-3-11
title: Упражнение G3-11. Образец в потоке
---
Первая строка ввода — образец (до 20 символов, без пробелов), дальше поток символов до конца ввода (пробелы и переводы строк пропускаются). Печатайте номера символов потока (с 1), на которых образец **заканчивается**, через пробел; вхождения могут перекрываться. Не нашлось — `none`. Текст хранить нельзя: читайте по одному символу, состояние — одно число и таблица образца.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char p[21];

    if (scanf("%20s", p) != 1) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char p[21], c;
    int border[20], m, k = 0, found = 0;
    long position = 0;

    if (scanf("%20s", p) != 1) {
        return 1;
    }
    m = (int)strlen(p);
    border[0] = 0;
    for (int i = 1; i < m; i++) {
        while (k > 0 && p[i] != p[k]) {
            k = border[k - 1];
        }
        if (p[i] == p[k]) {
            k++;
        }
        border[i] = k;
    }
    k = 0;
    while (scanf(" %c", &c) == 1) {
        position++;
        while (k > 0 && c != p[k]) {
            k = border[k - 1];
        }
        if (c == p[k]) {
            k++;
        }
        if (k == m) {
            printf("%ld ", position);
            found = 1;
            k = border[k - 1];
        }
    }
    printf(found ? "\n" : "none\n");
    return 0;
}
---rules
forbid /\bstrstr\b/ Без `strstr`.
forbid /char\s+\w+\s*\[\s*\d{3,}\s*\]/ Текст хранить нельзя.
---tests
stdin: aab aaab aabaab
stdout:
4 7 10 
===
stdin: aa aaaa
stdout:
2 3 4 
===
stdin: abc ab ab ab
stdout:
none
===
stdin: abab abababab
stdout:
4 6 8 
---hint
После полного совпадения состояние — `border[m - 1]`: так находятся перекрывающиеся вхождения.
````

````task
id: alg-ex-3-12
title: Упражнение G3-12. Итоговая: журнал доступа
---
Записи журнала: `время имя` (время не убывает, имя до 9 букв, записей до 300, разных имён до 50). Потом `?` и запросы:

- `top k` — `k` самых частых имён: `имя:число`, по убыванию числа, при равенстве — по алфавиту;
- `range a b` — сколько записей со временем от `a` до `b` включительно; двоичным поиском;
- `busy w` — наибольшее число записей в окне длиной `w` (`[t, t + w)`), двумя указателями за один проход.

Имена ищите в хеш-таблице с открытой адресацией (128 ячеек).
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define SLOTS 128u

typedef struct {
    char name[10];
    int count;
} user_t;

static user_t slot[SLOTS], user[SLOTS];
static int when[300], records;

static user_t *find(const char *name)
{
    unsigned h = 2166136261u;

    for (const char *p = name; *p != '\0'; p++) {
        h = (h ^ (unsigned char)*p) * 16777619u;
    }
    h &= SLOTS - 1u;
    while (slot[h].count > 0 && strcmp(slot[h].name, name) != 0) {
        h = (h + 1u) & (SLOTS - 1u);
    }
    return &slot[h];
}

static int compare(const void *pa, const void *pb)
{
    const user_t *a = pa, *b = pb;

    if (a->count != b->count) {
        return (a->count < b->count) - (a->count > b->count);
    }
    return strcmp(a->name, b->name);
}

static int lower_bound(int t)
{
    int low = 0, high = records;

    while (low < high) {
        int mid = low + (high - low) / 2;

        if (when[mid] < t) {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    return low;
}

int main(void)
{
    char word[10];
    int users = 0, a, b;

    while (records < 300 && scanf("%d %9s", &when[records], word) == 2) {
        user_t *u = find(word);

        strcpy(u->name, word);
        u->count++;
        records++;
    }
    scanf(" ?");
    for (unsigned i = 0; i < SLOTS; i++) {
        if (slot[i].count > 0) {
            user[users++] = slot[i];
        }
    }
    qsort(user, (size_t)users, sizeof user[0], compare);
    while (scanf("%9s", word) == 1) {
        if (strcmp(word, "top") == 0 && scanf("%d", &a) == 1) {
            for (int i = 0; i < a && i < users; i++) {
                printf("%s:%d ", user[i].name, user[i].count);
            }
            printf("\n");
        } else if (strcmp(word, "range") == 0 && scanf("%d %d", &a, &b) == 2) {
            printf("%d\n", lower_bound(b + 1) - lower_bound(a));
        } else if (strcmp(word, "busy") == 0 && scanf("%d", &a) == 1) {
            int best = 0;

            for (int i = 0, from = 0; i < records; i++) {
                while (when[i] - when[from] >= a) {
                    from++;
                }
                if (i - from + 1 > best) {
                    best = i - from + 1;
                }
            }
            printf("%d\n", best);
        }
    }
    return 0;
}
---tests
stdin: 1 ann 2 bob 2 ann 5 kim 9 bob 10 ann 10 zed 11 bob ? top 2 top 10 range 2 9 range 12 20 busy 1 busy 3 busy 100
stdout:
ann:3 bob:3 
ann:3 bob:3 kim:1 zed:1 
4
0
2
4
8
===
stdin: 7 x ? range 7 7 top 1 busy 1
stdout:
1
x:1 
1
---hint
Время уже упорядочено — поэтому работают двоичный поиск и два указателя. Имена из хеш-таблицы перепишите в массив и отсортируйте.
````
