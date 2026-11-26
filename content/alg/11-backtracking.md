---
id: alg-3-1
title: Перебор с возвратом
summary: Перебор подмножеств и перестановок, дерево решений, возврат и отмена шага, отсечение, расстановка ферзей, выход из лабиринта, перебор битовыми масками, сколько это стоит.
sources: Intermediate C Programming, 2nd ed., гл. 13–16, 24, 25; Data Structures Using C, 2nd ed., прил. C («Backtracking»); C Unleashed, гл. 10 («Recursion»)
---

## Когда остаётся перебор

Для многих задач быстрого алгоритма нет: расписание, раскладка, судоку. Остаётся перебирать варианты, но **умно**: строить решение по шагам и бросать ветку, как только видно, что она тупиковая.

## Подмножества

Каждый элемент либо берём, либо нет — дерево решений с двумя ветвями:

```c debug
#include <stdio.h>

static int chosen[3], count;

static void subsets(const char *items, int i)
{
    if (items[i] == '\0') {
        printf("{");
        for (int k = 0; k < count; k++) {
            printf("%c", items[chosen[k]]);
        }
        printf("} ");
        return;
    }
    subsets(items, i + 1);                  /* without the item i */
    chosen[count++] = i;                    /* with it */
    subsets(items, i + 1);
    count--;                                /* undo */
}

int main(void)
{
    subsets("abc", 0);
    printf("\n");
    return 0;
}
```

Образец любого перебора: **сделать шаг — спуститься — отменить шаг**. Состояние после возврата должно быть точно таким, как до шага.

Для 20–25 элементов подмножества удобнее перебирать числом: бит `i` — «взят ли элемент `i`».

```c
#include <stdio.h>

int main(void)
{
    int weight[] = { 5, 8, 4, 11, 6 };
    int best = 0, best_mask = 0;

    for (int mask = 0; mask < 1 << 5; mask++) {
        int sum = 0;

        for (int i = 0; i < 5; i++) {
            if (mask & (1 << i)) {
                sum += weight[i];
            }
        }
        if (sum <= 20 && sum > best) {
            best = sum;
            best_mask = mask;
        }
    }
    printf("%d: 0x%02X\n", best, best_mask);
    return 0;
}
```

## Перестановки

На каждое место ставим по очереди каждый из оставшихся элементов, обменом:

```c
#include <stdio.h>

static void permute(char *s, int i)
{
    if (s[i] == '\0') {
        printf("%s ", s);
        return;
    }
    for (int k = i; s[k] != '\0'; k++) {
        char t = s[i];

        s[i] = s[k];
        s[k] = t;
        permute(s, i + 1);
        t = s[i];                           /* swap back */
        s[i] = s[k];
        s[k] = t;
    }
}

int main(void)
{
    char s[] = "abc";

    permute(s, 0);
    printf("\n");
    return 0;
}
```

## Отсечение

Расставить 8 ферзей так, чтобы они не били друг друга. Размещений — миллиарды, но если проверять **сразу**, второй ферзь отсекает целые ветви. Занятые столбцы и диагонали помним в массивах — проверка O(1):

```c
#include <stdio.h>

#define MAX 8

static int n, column[MAX];
static char used[MAX], diag1[2 * MAX], diag2[2 * MAX];
static long tried, solutions;

static void place(int row)
{
    if (row == n) {
        if (solutions++ == 0) {
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    putchar(column[r] == c ? 'Q' : '.');
                }
                putchar('\n');
            }
        }
        return;
    }
    for (int c = 0; c < n; c++) {
        tried++;
        if (used[c] || diag1[row + c] || diag2[row - c + MAX]) {
            continue;
        }
        column[row] = c;
        used[c] = diag1[row + c] = diag2[row - c + MAX] = 1;
        place(row + 1);
        used[c] = diag1[row + c] = diag2[row - c + MAX] = 0;
    }
}

int main(void)
{
    n = 6;
    place(0);
    printf("%ld solutions, %ld steps\n", solutions, tried);
    return 0;
}
```

Все клетки одной диагонали имеют одинаковую сумму или разность номеров — отсюда `row + c` и `row − c`.

## Лабиринт

Идём во все стороны, отмечая пройденное; тупик — возвращаемся. Это обход в глубину (урок [Графы](#/l/alg-3-4)). Если нужен **любой** путь, хватает одной отметки «был». Если **кратчайший** — нужен обход в ширину. Если **все** пути — отметку снимают при возврате, и перебор становится экспоненциальным.

## Порядок имеет значение

Отсечения работают тем лучше, чем раньше обнаруживается тупик:

- сначала решать самое **стеснённое** место (в судоку — клетку с наименьшим числом вариантов);
- сначала большие предметы, потом мелкие;
- если ищем лучшее — бросать ветку, которая **уже** хуже найденного (*ветви и границы*).

> [!EMBEDDED]
> Рекурсивный перебор в прошивке недопустим: ни глубина, ни время не ограничены. Его выполняют на компьютере заранее — например, подбирают расположение задач по тактам, — а в устройство кладут готовую таблицу.

```quiz
? Сколько подмножеств у множества из 5 элементов?
= 32

? Сколько перестановок у 4 элементов?
= 24

? Что обязательно сделать после возврата из рекурсии?
+ отменить сделанный шаг
- напечатать состояние
- освободить память

? Что такое отсечение?
+ бросить ветку, которая уже не может дать решения
- удалить элемент
- ограничить глубину рекурсии

? Чему равны `row + c` для всех клеток одной диагонали?
+ одному и тому же числу
- разным числам
- нулю
```

## Упражнения

````task
id: alg-ex-3-1
title: Упражнение G3-1. Размен суммы
---
Вводится сумма (до 100) и номиналы монет (до 8, **по убыванию**). Выведите все способы набрать сумму: в каждой строке монеты по убыванию, через `+`; строки идут так: сначала с наибольшим числом крупных монет. Последней строкой — число способов. Перебор с возвратом; ветку, где сумма превышена, не продолжать.
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

static int coin[8], coins, taken[100], count;
static long ways;

static void change(int rest, int from)
{
    if (rest == 0) {
        for (int i = 0; i < count; i++) {
            printf("%s%d", i > 0 ? "+" : "", taken[i]);
        }
        printf("\n");
        ways++;
        return;
    }
    for (int i = from; i < coins; i++) {
        if (coin[i] <= rest) {
            taken[count++] = coin[i];
            change(rest - coin[i], i);      /* the same coin may be taken again */
            count--;
        }
    }
}

int main(void)
{
    int sum;

    if (scanf("%d", &sum) != 1) {
        return 1;
    }
    while (coins < 8 && scanf("%d", &coin[coins]) == 1) {
        coins++;
    }
    change(sum, 0);
    printf("%ld\n", ways);
    return 0;
}
---tests
stdin: 10 5 2 1
stdout:
5+5
5+2+2+1
5+2+1+1+1
5+1+1+1+1+1
2+2+2+2+2
2+2+2+2+1+1
2+2+2+1+1+1+1
2+2+1+1+1+1+1+1
2+1+1+1+1+1+1+1+1
1+1+1+1+1+1+1+1+1+1
10
===
stdin: 7 5 3
stdout:
0
===
stdin: 11 5 3
stdout:
5+3+3
1
---hint
Чтобы наборы не повторялись, следующую монету берите не крупнее предыдущей: начинайте цикл с её номера.
````

````task
id: alg-ex-3-2
title: Упражнение G3-2. Судоку 4×4
---
Вводится поле 4×4: цифры 1–4, точка — пусто (4 строки). В каждой строке, столбце и квадрате 2×2 цифры не повторяются. Выведите решённое поле и строку `steps N`, где `N` — сколько раз ставили цифру в клетку (каждая успешная попытка, проверенная по правилам, даже если потом отменена). Клетки — слева направо, сверху вниз, цифры — от 1 до 4. Решения нет — только `no solution`.
---starter
#include <stdio.h>

static char f[4][8];

int main(void)
{
    for (int r = 0; r < 4; r++) {
        if (scanf("%4s", f[r]) != 1) {
            return 1;
        }
    }

    return 0;
}
---solution
#include <stdio.h>

static char f[4][8];
static int steps;

static int allowed(int r, int c, char d)
{
    for (int i = 0; i < 4; i++) {
        if (f[r][i] == d || f[i][c] == d || f[r / 2 * 2 + i / 2][c / 2 * 2 + i % 2] == d) {
            return 0;
        }
    }
    return 1;
}

static int solve(int cell)
{
    while (cell < 16 && f[cell / 4][cell % 4] != '.') {
        cell++;
    }
    if (cell == 16) {
        return 1;
    }
    int r = cell / 4, c = cell % 4;

    for (char d = '1'; d <= '4'; d++) {
        if (allowed(r, c, d)) {
            f[r][c] = d;
            steps++;
            if (solve(cell + 1)) {
                return 1;
            }
            f[r][c] = '.';
        }
    }
    return 0;
}

int main(void)
{
    for (int r = 0; r < 4; r++) {
        if (scanf("%4s", f[r]) != 1) {
            return 1;
        }
    }
    if (solve(0)) {
        for (int r = 0; r < 4; r++) {
            printf("%s\n", f[r]);
        }
        printf("steps %d\n", steps);
    } else {
        printf("no solution\n");
    }
    return 0;
}
---tests
stdin: 1...\n..3.\n.2..\n...4
stdout:
1342
2431
4213
3124
steps 15
===
stdin: ....\n....\n....\n....
stdout:
1234
3412
2143
4321
steps 16
===
stdin: 12..\n..3.\n..4.\n....
stdout:
no solution
---hint
Функция возвращает 1, как только решение найдено: тогда отменять шаг не нужно, и возврат идёт до самого верха.
````
