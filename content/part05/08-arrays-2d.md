---
id: arrays-2d
title: Двумерные массивы
summary: Таблицы из строк и столбцов, инициализация, обход по строкам и столбцам, как таблица лежит в памяти, передача в функцию, соседи клетки и границы поля.
sources: Прата, гл. 10 («Multidimensional Arrays»); Кочан, гл. 7–8 («Multidimensional Arrays»); King, гл. 8.2; K&R, разд. 5.7
---

## Таблица

Таблица — массив, элементы которого сами массивы. Первый индекс — **строка**, второй — **столбец**:

```c debug
#include <stdio.h>

#define ROWS 3
#define COLS 4

int main(void)
{
    int t[ROWS][COLS] = {
        {1, 2, 3, 4},
        {5, 6, 7, 8},
        {9, 10, 11, 12},
    };

    printf("t[1][2] = %d\n", t[1][2]);
    for (int r = 0; r < ROWS; r++) {
        for (int c = 0; c < COLS; c++) {
            printf("%4d", t[r][c]);
        }
        printf("\n");
    }
    return 0;
}
```

Оба индекса начинаются с нуля. Пишите `t[r][c]`, а не `t[r, c]`: вторая запись компилируется, но означает `t[c]`, потому что запятая — операция, которая отбрасывает левое значение.

Недостающие значения при инициализации — нули, поэтому `int t[ROWS][COLS] = {0};` обнуляет всю таблицу.

## Суммы по строкам и столбцам

Внешний цикл выбирает, что считаем, внутренний — перебирает элементы:

```c stdin="1 2 3\n4 5 6\n"
#include <stdio.h>

#define ROWS 2
#define COLS 3

int main(void)
{
    int t[ROWS][COLS];

    for (int r = 0; r < ROWS; r++)
        for (int c = 0; c < COLS; c++)
            scanf("%d", &t[r][c]);

    for (int r = 0; r < ROWS; r++) {
        int sum = 0;
        for (int c = 0; c < COLS; c++)
            sum += t[r][c];
        printf("row %d: %d\n", r, sum);
    }
    for (int c = 0; c < COLS; c++) {        /* the other way round */
        int sum = 0;
        for (int r = 0; r < ROWS; r++)
            sum += t[r][c];
        printf("column %d: %d\n", c, sum);
    }
    return 0;
}
```

## В памяти — одной лентой

Строки лежат в памяти одна за другой: сначала вся нулевая, затем первая и так далее. Элемент `t[r][c]` находится на месте `r * COLS + c` от начала. Поэтому обход **по строкам** быстрее: процессор читает память подряд.

Чтобы вычислить это место, компилятор должен знать число **столбцов**. Отсюда правило для параметров: первый размер можно опустить, остальные **обязательны**.

```c debug
#include <stdio.h>

#define COLS 3

int max_in_table(int t[][COLS], int rows)
{
    int max = t[0][0];

    for (int r = 0; r < rows; r++)
        for (int c = 0; c < COLS; c++)
            if (t[r][c] > max)
                max = t[r][c];
    return max;
}

int main(void)
{
    int a[2][COLS] = {{3, 8, 1}, {7, 2, 6}};

    printf("%d\n", max_in_table(a, 2));
    return 0;
}
```

Что такое «указатель на строку» и почему это работает, объясняет урок [«Массивы, параметры и многомерные массивы»](#/l/ptr-2-2).

## Диагонали

В квадратной таблице `n × n` элементы **главной диагонали** — `t[i][i]`, побочной — `t[i][n - 1 - i]`. Для них достаточно одного цикла:

```c
#include <stdio.h>

#define N 3

int main(void)
{
    int t[N][N] = {{2, 7, 6}, {9, 5, 1}, {4, 3, 8}};
    int main_sum = 0, other_sum = 0;

    for (int i = 0; i < N; i++) {
        main_sum += t[i][i];
        other_sum += t[i][N - 1 - i];
    }
    printf("%d %d\n", main_sum, other_sum);
    return 0;
}
```

## Соседи клетки

Во многих задачах нужно обойти соседей клетки. Главное — не выйти за края. Удобно вынести проверку в функцию:

```c debug stdin="1 1"
#include <stdio.h>
#include <stdbool.h>

#define ROWS 4
#define COLS 5

bool inside(int r, int c)
{
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

/* count_mines: mines around the cell (r, c) */
int count_mines(int field[][COLS], int r, int c)
{
    int count = 0;

    for (int dr = -1; dr <= 1; dr++)
        for (int dc = -1; dc <= 1; dc++)
            if ((dr != 0 || dc != 0) && inside(r + dr, c + dc))
                count += field[r + dr][c + dc];
    return count;
}

int main(void)
{
    int field[ROWS][COLS] = {
        {1, 0, 0, 0, 0},
        {0, 0, 1, 0, 1},
        {0, 1, 0, 0, 0},
        {0, 0, 0, 0, 1},
    };
    int r, c;

    scanf("%d %d", &r, &c);
    if (inside(r, c))
        printf("%d mines around\n", count_mines(field, r, c));
    return 0;
}
```

> [!EMBEDDED]
> Экран — тоже двумерный массив: буфер кадра, где элемент — яркость или цвет точки. Для светодиодной матрицы 8 × 8 хватает 64 элементов, а по одному биту на точку — всего 8 байт (трек «Биты»).

```quiz
? Сколько элементов в `int t[4][6]`?
= 24

? Что обозначает `t[2][0]`?
+ первый элемент третьей строки
- третий элемент первой строки
- вторую строку

? Чему равно `t[1][2]` для `int t[2][3] = {{1, 2, 3}, {4, 5, 6}};`?
= 6

? Какой прототип правилен?
+ `int f(int t[][5], int rows);`
- `int f(int t[][], int rows, int cols);`
- `int f(int t[5][], int cols);`
> Опустить можно только первый размер.

? Какие элементы стоят на главной диагонали?
+ `t[i][i]`
- `t[i][n - 1 - i]`
- `t[0][i]`
```

## Практика

````task
id: magic-square
title: Магический квадрат
---
Квадрат магический, если суммы всех строк, всех столбцов и обеих диагоналей равны. Прочитайте `n` (от 1 до 10) и таблицу `n × n` и напечатайте `magic 15` (с суммой) или `not magic`.

Проверку оформите функцией.
---starter
#include <stdio.h>
#include <stdbool.h>

#define MAX 10

int main(void)
{
    int t[MAX][MAX], n;

    scanf("%d", &n);
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            scanf("%d", &t[r][c]);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define MAX 10

int row_sum(int t[][MAX], int n, int r)
{
    int sum = 0;

    for (int c = 0; c < n; c++) {
        sum += t[r][c];
    }
    return sum;
}

int column_sum(int t[][MAX], int n, int c)
{
    int sum = 0;

    for (int r = 0; r < n; r++) {
        sum += t[r][c];
    }
    return sum;
}

bool is_magic(int t[][MAX], int n)
{
    int target = row_sum(t, n, 0);
    int d1 = 0, d2 = 0;

    for (int i = 0; i < n; i++) {
        if (row_sum(t, n, i) != target || column_sum(t, n, i) != target) {
            return false;
        }
        d1 += t[i][i];
        d2 += t[i][n - 1 - i];
    }
    return d1 == target && d2 == target;
}

int main(void)
{
    int t[MAX][MAX], n;

    scanf("%d", &n);
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            scanf("%d", &t[r][c]);
        }
    }
    if (is_magic(t, n)) {
        printf("magic %d\n", row_sum(t, n, 0));
    } else {
        printf("not magic\n");
    }
    return 0;
}
---tests
stdin: 3\n2 7 6\n9 5 1\n4 3 8
stdout:
magic 15
===
stdin: 3\n1 2 3\n4 5 6\n7 8 9
stdout:
not magic
===
stdin: 2\n1 2\n2 1
stdout:
not magic
===
stdin: 4\n16 3 2 13\n5 10 11 8\n9 6 7 12\n4 15 14 1
stdout:
magic 34
===
stdin: 1\n5
stdout:
magic 5
---hint
За образец возьмите сумму первой строки и сравните с ней все остальные.
````

````task
id: rotate-table
title: Поворот на 90 градусов
---
Прочитайте `rows cols` (каждое не больше 10) и таблицу. Напечатайте её, повёрнутую на 90° **по часовой стрелке**: первая строка становится последним столбцом. Числа в строке разделяются пробелом.
---starter
#include <stdio.h>

#define MAX 10

int main(void)
{
    int t[MAX][MAX], rows, cols;

    scanf("%d %d", &rows, &cols);

    return 0;
}
---solution
#include <stdio.h>

#define MAX 10

int main(void)
{
    int t[MAX][MAX], rows, cols;

    scanf("%d %d", &rows, &cols);
    for (int r = 0; r < rows; r++) {
        for (int c = 0; c < cols; c++) {
            scanf("%d", &t[r][c]);
        }
    }
    for (int c = 0; c < cols; c++) {
        for (int r = rows - 1; r >= 0; r--) {
            printf("%d ", t[r][c]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 2 3\n1 2 3\n4 5 6
stdout:
4 1
5 2
6 3
===
stdin: 1 4\n7 8 9 10
stdout:
7
8
9
10
===
stdin: 3 1\n1\n2\n3
stdout:
3 2 1
---hint
Новая таблица имеет `cols` строк. Её строка `c` — это столбец `c` исходной, прочитанный **снизу вверх**. Сама вторая таблица не нужна, достаточно печатать в нужном порядке.
````

````task
id: game-of-life
title: Игра «Жизнь»
---
Поле `8 × 8` из живых (`#`) и мёртвых (`.`) клеток. Следующее поколение: живая клетка с 2 или 3 живыми соседями (из восьми) остаётся живой, мёртвая ровно с 3 — оживает, остальные мертвы. За краями поля жизни нет.

Прочитайте число поколений и поле и напечатайте поле после них. Все клетки меняются **одновременно**, поэтому нужна вторая таблица.
---starter
#include <stdio.h>
#include <stdbool.h>

#define N 8

int main(void)
{
    int field[N][N];
    int generations;
    char ch;

    scanf("%d", &generations);
    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            scanf(" %c", &ch);
            field[r][c] = ch == '#';
        }
    }

    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            putchar(field[r][c] ? '#' : '.');
        }
        putchar('\n');
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define N 8

int neighbours(int field[][N], int r, int c)
{
    int count = 0;

    for (int dr = -1; dr <= 1; dr++) {
        for (int dc = -1; dc <= 1; dc++) {
            int y = r + dr, x = c + dc;
            if ((dr != 0 || dc != 0) && y >= 0 && y < N && x >= 0 && x < N) {
                count += field[y][x];
            }
        }
    }
    return count;
}

void step(int field[][N])
{
    int next[N][N];

    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            int n = neighbours(field, r, c);
            next[r][c] = n == 3 || (field[r][c] && n == 2);
        }
    }
    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            field[r][c] = next[r][c];
        }
    }
}

int main(void)
{
    int field[N][N];
    int generations;
    char ch;

    scanf("%d", &generations);
    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            scanf(" %c", &ch);
            field[r][c] = ch == '#';
        }
    }
    for (int g = 0; g < generations; g++) {
        step(field);
    }
    for (int r = 0; r < N; r++) {
        for (int c = 0; c < N; c++) {
            putchar(field[r][c] ? '#' : '.');
        }
        putchar('\n');
    }
    return 0;
}
---tests
stdin: 1\n........\n........\n........\n..###...\n........\n........\n........\n........
stdout:
........
........
...#....
...#....
...#....
........
........
........
===
stdin: 4\n.#......\n..#.....\n###.....\n........\n........\n........\n........\n........
stdout:
........
..#.....
...#....
.###....
........
........
........
........
===
stdin: 3\n##......\n##......\n........\n........\n........\n........\n......##\n......##
stdout:
##......
##......
........
........
........
........
......##
......##
---hint
Считайте новое поколение в отдельную таблицу, а затем скопируйте её обратно.
---hint
Условие для новой клетки: соседей ровно 3, **или** клетка жива и соседей 2.
````
