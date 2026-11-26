---
id: alg-3-2
title: Динамическое программирование
summary: Повторяющиеся подзадачи, запоминание ответов и таблица снизу вверх, переход и начальные значения, восстановление ответа, рюкзак, наибольшая общая подпоследовательность, расстояние между строками, экономия памяти.
sources: Intermediate C Programming, 2nd ed., гл. 15 («Integer Partition»); Практика языка C (МФТИ), семинар 5.3 («Динамическое программирование»); Mastering Algorithms with C, гл. 1 и 3
---

## Одно и то же

Рекурсия для чисел Фибоначчи считает одни и те же значения снова и снова. Если ответ для `n` **запомнить**, экспонента превращается в линейную сложность:

```c
#include <stdio.h>

static long calls;
static long long memo[60];

static long long slow(int n)
{
    calls++;
    return n < 2 ? n : slow(n - 1) + slow(n - 2);
}

static long long fast(int n)
{
    calls++;
    if (n < 2) {
        return n;
    }
    if (memo[n] == 0) {
        memo[n] = fast(n - 1) + fast(n - 2);
    }
    return memo[n];
}

int main(void)
{
    calls = 0;
    long long r = slow(20);

    printf("%lld in %ld calls\n", r, calls);
    calls = 0;
    r = fast(20);
    printf("%lld in %ld calls\n", r, calls);
    return 0;
}
```

## Два способа

- **Сверху вниз**: рекурсия с запоминанием. Считается только нужное.
- **Снизу вверх**: таблица заполняется от малых задач к большим. Без рекурсии.

Чтобы придумать решение, отвечают на четыре вопроса:

1. Что хранится в ячейке? (Сформулировать словами!)
2. Как она выражается через меньшие? (**Переход**)
3. Что известно сразу? (**Начало**)
4. Где ответ?

## Лестница

Сколькими способами подняться на `n` ступеней, шагая на 1 или 2? Ячейка `ways[i]` — число способов оказаться на ступени `i`. Переход: последний шаг был с `i − 1` или с `i − 2`.

## Наименьшее число монет

Жадно брать крупные монеты верно не всегда: для 6 монетами 4, 3, 1 жадность даст 4+1+1, а лучше 3+3. Таблица находит оптимум:

```c debug
#include <stdio.h>

#define MAX 20

int main(void)
{
    int coin[] = { 1, 3, 4 };
    int best[MAX + 1], last[MAX + 1];       /* last: which coin was taken */
    int sum = 10;

    best[0] = 0;
    for (int s = 1; s <= sum; s++) {
        best[s] = MAX + 1;                  /* "impossible" */
        for (int k = 0; k < 3; k++) {
            if (coin[k] <= s && best[s - coin[k]] + 1 < best[s]) {
                best[s] = best[s - coin[k]] + 1;
                last[s] = coin[k];
            }
        }
    }
    printf("%d coins:", best[sum]);
    for (int s = sum; s > 0; s -= last[s]) {
        printf(" %d", last[s]);
    }
    printf("\n");
    return 0;
}
```

**Восстановление ответа**: рядом со значением запоминают, какой выбор его дал, и идут от конца к началу.

## Рюкзак

Предметы с весом и ценностью, рюкзак выдерживает `W`. Ячейка `best[w]` — наибольшая ценность при весе не больше `w` из уже рассмотренных предметов. Для нового предмета: не брать или взять.

```c
#include <stdio.h>

#define CAP 10

int main(void)
{
    int weight[] = { 3, 4, 5, 6 }, value[] = { 30, 50, 60, 70 };
    int best[CAP + 1] = { 0 };

    for (int i = 0; i < 4; i++) {
        for (int w = CAP; w >= weight[i]; w--) {        /* from the end: every item once */
            int with = best[w - weight[i]] + value[i];

            if (with > best[w]) {
                best[w] = with;
            }
        }
    }
    printf("%d\n", best[CAP]);
    return 0;
}
```

Почему `w` идёт **с конца**? Иначе `best[w − weight]` уже учитывал бы этот же предмет, и его можно было бы взять много раз. (Для неограниченного числа предметов так и делают — цикл вперёд.)

Время O(n·W): это «псевдополиномиально» — при огромном `W` таблица не поможет.

## Две строки

**Наибольшая общая подпоследовательность**: что общего у двух файлов? На ней построен `diff`. Ячейка `len[i][j]` — ответ для первых `i` букв одной строки и `j` букв другой:

- буквы равны — `len[i−1][j−1] + 1`;
- нет — больший из `len[i−1][j]` и `len[i][j−1]`.

```c debug
#include <stdio.h>
#include <string.h>

#define MAX 20

int main(void)
{
    const char *a = "ABCBDAB", *b = "BDCABA";
    int len[MAX + 1][MAX + 1] = { { 0 } };
    int n = (int)strlen(a), m = (int)strlen(b);
    char out[MAX + 1];

    for (int i = 1; i <= n; i++) {
        for (int j = 1; j <= m; j++) {
            if (a[i - 1] == b[j - 1]) {
                len[i][j] = len[i - 1][j - 1] + 1;
            } else {
                len[i][j] = len[i - 1][j] > len[i][j - 1] ? len[i - 1][j] : len[i][j - 1];
            }
        }
    }
    int k = len[n][m], i = n, j = m;

    out[k] = '\0';
    while (k > 0) {                         /* go back along the choices */
        if (a[i - 1] == b[j - 1]) {
            out[--k] = a[i - 1];
            i--;
            j--;
        } else if (len[i - 1][j] >= len[i][j - 1]) {
            i--;
        } else {
            j--;
        }
    }
    printf("%d %s\n", len[n][m], out);
    return 0;
}
```

Строка и столбец с номером 0 — пустые строки: благодаря им нет особых случаев.

## Память

Переход смотрит только на предыдущую строку таблицы — значит, хватит **двух строк** (или одной, как в рюкзаке). Но восстановить ответ по двум строкам уже нельзя.

> [!EMBEDDED]
> Тот же приём — в обработке сигналов: каждый отсчёт фильтра выражается через предыдущие, а декодер Витерби в связи — чистое динамическое программирование по состояниям кодера.

```quiz
? Когда помогает динамическое программирование?
+ подзадачи повторяются
- подзадачи не связаны
- данных мало

? Зачем в рюкзаке идти по весу с конца?
+ чтобы каждый предмет взять не больше одного раза
- так быстрее
- чтобы восстановить ответ

? Сколько способов подняться на 5 ступеней шагами 1 и 2?
= 8

? Что нужно, чтобы восстановить сам ответ, а не только число?
+ запоминать выбор в каждой ячейке
- хранить только последнюю строку
- решать задачу дважды

? Жадность для суммы 6 монетами 4, 3, 1 даёт 3 монеты. Сколько на самом деле достаточно?
= 2
```

## Упражнения

````task
id: alg-ex-3-3
title: Упражнение G3-3. Расстояние между словами
---
Расстояние Левенштейна — наименьшее число вставок, удалений и замен букв, превращающих одно слово в другое. Вводятся пары слов (до 30 букв). Для каждой выведите расстояние. Таблица снизу вверх, хранить **только две строки**; рекурсия запрещена.
---starter
#include <stdio.h>
#include <string.h>

int distance(const char *a, const char *b)
{
    return 0;
}

int main(void)
{
    char a[31], b[31];

    while (scanf("%30s %30s", a, b) == 2) {
        printf("%d\n", distance(a, b));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int distance(const char *a, const char *b)
{
    int row[2][31];
    int n = (int)strlen(a), m = (int)strlen(b);

    for (int j = 0; j <= m; j++) {
        row[0][j] = j;
    }
    for (int i = 1; i <= n; i++) {
        int *prev = row[(i - 1) % 2], *cur = row[i % 2];

        cur[0] = i;
        for (int j = 1; j <= m; j++) {
            int best = prev[j - 1] + (a[i - 1] != b[j - 1]);

            if (prev[j] + 1 < best) {
                best = prev[j] + 1;
            }
            if (cur[j - 1] + 1 < best) {
                best = cur[j - 1] + 1;
            }
            cur[j] = best;
        }
    }
    return row[n % 2][m];
}

int main(void)
{
    char a[31], b[31];

    while (scanf("%30s %30s", a, b) == 2) {
        printf("%d\n", distance(a, b));
    }
    return 0;
}
---rules
forbid /\[\s*3[01]\s*\]\s*\[\s*3[01]\s*\]/ Полная таблица не нужна: хватит двух строк.
---tests
stdin: kitten sitting abc abc a bcd flaw lawn
stdout:
3
0
3
2
===
stdin: intention execution x xyz
stdout:
5
2
---hint
Ячейка — расстояние между началами слов. Последнее действие: замена (или совпадение), удаление, вставка.
````

````task
id: alg-ex-3-4
title: Упражнение G3-4. Наибольшая возрастающая
---
Найдите наибольшую **строго возрастающую** подпоследовательность (не обязательно подряд) и напечатайте её длину и сами числа. Если таких несколько, берите ту, что получается так: в ячейке `best[i]` — длина лучшей, кончающейся в `i`; предыдущий элемент — с **наименьшим** номером из подходящих; конец — с наименьшим номером среди лучших. Чисел до 200, время O(n²).
---starter
#include <stdio.h>

int main(void)
{
    static int a[200];
    int n = 0;

    while (n < 200 && scanf("%d", &a[n]) == 1) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    static int a[200], best[200], prev[200], out[200];
    int n = 0, end = 0, k = 0;

    while (n < 200 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    for (int i = 0; i < n; i++) {
        best[i] = 1;
        prev[i] = -1;
        for (int j = 0; j < i; j++) {
            if (a[j] < a[i] && best[j] + 1 > best[i]) {
                best[i] = best[j] + 1;
                prev[i] = j;
            }
        }
        if (best[i] > best[end]) {
            end = i;
        }
    }
    printf("%d:", n > 0 ? best[end] : 0);
    for (int i = end; n > 0 && i >= 0; i = prev[i]) {
        out[k++] = a[i];
    }
    while (k > 0) {
        printf(" %d", out[--k]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 10 9 2 5 3 7 101 18
stdout:
4: 2 5 7 101
===
stdin: 5 4 3
stdout:
1: 5
===
stdin: 1 2 2 3
stdout:
3: 1 2 3
---hint
Для каждого `i` переберите все `j < i` с меньшим значением. Строгие сравнения сами оставляют наименьшие номера.
````
