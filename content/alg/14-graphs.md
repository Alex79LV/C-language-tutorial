---
id: alg-3-4
title: Графы и обходы
summary: Вершины и рёбра, матрица и списки смежности, обход в ширину и кратчайший путь в рёбрах, обход в глубину, части связности, цикл, топологическая сортировка, поиск пути на клеточном поле.
sources: Mastering Algorithms with C, гл. 11 («Graphs»); Data Structures Using C, 2nd ed., гл. 13 («Graphs»); C Unleashed, гл. 16 («Working with Graphs»); «Графы. Алгоритмы на языке С» (2017)
---

## Что такое граф

**Вершины** и **рёбра** между ними: города и дороги, состояния и переходы, модули и зависимости. Ребро бывает направленным (стрелка) и нет; у него может быть вес. Дерево — граф без циклов.

## Как хранить

| | Матрица смежности | Списки смежности |
|---|---|---|
| память | O(V²) | O(V + E) |
| есть ли ребро | O(1) | O(число соседей) |
| перебрать соседей | O(V) | O(число соседей) |
| когда | рёбер много | рёбер мало |

Списки удобно хранить в массивах без `malloc`: рёбра подряд, у каждого — номер следующего ребра той же вершины.

## В ширину

Обход в ширину (*BFS*) идёт **кругами**: сначала соседи, потом соседи соседей. Нужна очередь и отметки. Первый раз дошли до вершины — это и есть **кратчайший** путь в рёбрах.

```c debug
#include <stdio.h>

#define V 7

static int head[V], to[32], next[32], edges;

static void add_edge(int a, int b)
{
    to[edges] = b;
    next[edges] = head[a];
    head[a] = edges++;
}

int main(void)
{
    int pairs[][2] = { { 0, 1 }, { 0, 2 }, { 1, 3 }, { 2, 3 }, { 3, 4 }, { 5, 6 } };
    int dist[V], from[V], queue[V], first = 0, last = 0;

    for (int i = 0; i < V; i++) {
        head[i] = -1;
        dist[i] = -1;                       /* not reached */
    }
    for (int i = 0; i < 6; i++) {
        add_edge(pairs[i][0], pairs[i][1]);
        add_edge(pairs[i][1], pairs[i][0]);
    }
    dist[0] = 0;
    from[0] = -1;
    queue[last++] = 0;
    while (first < last) {
        int v = queue[first++];

        for (int e = head[v]; e >= 0; e = next[e]) {
            if (dist[to[e]] < 0) {
                dist[to[e]] = dist[v] + 1;
                from[to[e]] = v;
                queue[last++] = to[e];
            }
        }
    }
    for (int i = 0; i < V; i++) {
        printf("%d:%d ", i, dist[i]);
    }
    printf("\npath to 4:");
    for (int v = 4; v >= 0; v = from[v]) {
        printf(" %d", v);
    }
    printf("\n");
    return 0;
}
```

Отмечать вершину надо при **постановке** в очередь, а не при извлечении — иначе она попадёт туда несколько раз. Массив `from` хранит путь: от конца к началу.

## Поле из клеток

Клетка — вершина, соседи — четыре стороны. Сам граф не строят, соседей вычисляют. Таблица сдвигов убирает четыре похожих `if`:

```c
#include <stdio.h>

#define H 5
#define W 9

static const char map[H][W + 1] = {
    "S..#.....",
    ".#.#.###.",
    ".#...#...",
    ".####.##.",
    "......#.E"
};

int main(void)
{
    static const int dr[] = { -1, 0, 1, 0 }, dc[] = { 0, 1, 0, -1 };
    int dist[H][W], queue[H * W], first = 0, last = 0;

    for (int r = 0; r < H; r++) {
        for (int c = 0; c < W; c++) {
            dist[r][c] = -1;
        }
    }
    dist[0][0] = 0;
    queue[last++] = 0;                      /* a cell is one number: r * W + c */
    while (first < last) {
        int r = queue[first] / W, c = queue[first] % W;

        first++;
        for (int k = 0; k < 4; k++) {
            int nr = r + dr[k], nc = c + dc[k];

            if (nr >= 0 && nr < H && nc >= 0 && nc < W && map[nr][nc] != '#' && dist[nr][nc] < 0) {
                dist[nr][nc] = dist[r][c] + 1;
                queue[last++] = nr * W + nc;
            }
        }
    }
    printf("%d steps\n", dist[4][8]);
    return 0;
}
```

## В глубину

Обход в глубину (*DFS*) идёт до упора и возвращается. Короче всего — рекурсией; при большой глубине — со своим стеком. Он находит части связности, циклы и порядок зависимостей.

**Цикл в направленном графе**: вершины трёх цветов — белая (не были), серая (в работе, на текущем пути), чёрная (закончена). Ребро в **серую** — цикл. Двух цветов мало: ребро в чёрную циклом не является.

## Порядок зависимостей

**Топологическая сортировка**: расставить вершины так, чтобы все стрелки смотрели вперёд. Порядок сборки файлов, инициализации модулей, выполнения задач. Способ Кана: брать вершину, в которую **не входит** ни одной стрелки, и убирать её стрелки.

```c
#include <stdio.h>

#define N 6

static const char *name[N] = { "clock", "gpio", "uart", "timer", "log", "app" };
static const int dep[][2] = {               /* the first is needed by the second */
    { 0, 1 }, { 0, 3 }, { 1, 2 }, { 0, 2 }, { 2, 4 }, { 3, 5 }, { 4, 5 }
};

int main(void)
{
    int incoming[N] = { 0 }, done[N] = { 0 }, count = 0;

    for (int i = 0; i < 7; i++) {
        incoming[dep[i][1]]++;
    }
    for (int v = 0; v < N; ) {
        if (done[v] || incoming[v] > 0) {
            v++;
            continue;
        }
        done[v] = 1;
        count++;
        printf("%s ", name[v]);
        for (int i = 0; i < 7; i++) {
            if (dep[i][0] == v) {
                incoming[dep[i][1]]--;
            }
        }
        v = 0;                              /* look again from the beginning */
    }
    printf(count == N ? "\n" : "- a cycle!\n");
    return 0;
}
```

Если вершины остались, а свободных нет — в зависимостях цикл.

> [!EMBEDDED]
> Конечный автомат — тоже граф. Обход от начального состояния находит **недостижимые** состояния, а обход по обратным рёбрам — состояния, из которых нельзя вернуться в безопасное. Такую проверку делают на компьютере по таблице переходов.

```quiz
? Какой обход находит кратчайший путь в рёбрах?
+ в ширину
- в глубину
- любой

? Когда отмечать вершину в обходе в ширину?
+ при постановке в очередь
- при извлечении из очереди
- после обхода соседей

? Что означает ребро в серую вершину?
+ цикл
- кратчайший путь
- конец обхода

? Граф из 1000 вершин и 2000 рёбер. Как хранить?
+ списками
- матрицей
- в дереве

? Сколько клеток-соседей у клетки внутри поля при ходах в четыре стороны?
= 4
```

## Упражнения

````task
id: alg-ex-3-7
title: Упражнение G3-7. Путь по полю
---
Вводятся высота и ширина поля (до 20), затем строки: `.` — свободно, `#` — стена, `S` — старт, `E` — выход. Выведите длину кратчайшего пути и сам путь на поле: клетки пути (кроме `S` и `E`) замените на `*`. Пути нет — `no path`. Соседей перебирайте в порядке вверх, вправо, вниз, влево: тогда путь однозначен (по массиву «откуда пришли» в обходе в ширину).
---starter
#include <stdio.h>

int main(void)
{
    static char f[20][21];
    int h, w;

    if (scanf("%d %d", &h, &w) != 2) {
        return 1;
    }
    for (int r = 0; r < h; r++) {
        if (scanf("%20s", f[r]) != 1) {
            return 1;
        }
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    static char f[20][21];
    static int from[400], queue[400];
    static const int dr[] = { -1, 0, 1, 0 }, dc[] = { 0, 1, 0, -1 };
    int h, w, first = 0, last = 0, start = 0, end = 0, length = 0;

    if (scanf("%d %d", &h, &w) != 2) {
        return 1;
    }
    for (int r = 0; r < h; r++) {
        if (scanf("%20s", f[r]) != 1) {
            return 1;
        }
        for (int c = 0; c < w; c++) {
            from[r * w + c] = -1;
            if (f[r][c] == 'S') {
                start = r * w + c;
            } else if (f[r][c] == 'E') {
                end = r * w + c;
            }
        }
    }
    from[start] = start;
    queue[last++] = start;
    while (first < last) {
        int r = queue[first] / w, c = queue[first] % w;

        for (int k = 0; k < 4; k++) {
            int nr = r + dr[k], nc = c + dc[k];

            if (nr >= 0 && nr < h && nc >= 0 && nc < w && f[nr][nc] != '#' && from[nr * w + nc] < 0) {
                from[nr * w + nc] = queue[first];
                queue[last++] = nr * w + nc;
            }
        }
        first++;
    }
    if (from[end] < 0) {
        printf("no path\n");
        return 0;
    }
    for (int v = end; v != start; v = from[v]) {
        if (v != end) {
            f[v / w][v % w] = '*';
        }
        length++;
    }
    printf("%d\n", length);
    for (int r = 0; r < h; r++) {
        printf("%s\n", f[r]);
    }
    return 0;
}
---tests
stdin: 3 5\nS.#..\n..#.E\n.....
stdout:
7
S*#..
.*#*E
.***.
===
stdin: 2 3\nS#E\n.#.
stdout:
no path
===
stdin: 1 2\nSE
stdout:
1
SE
===
stdin: 4 4\nS...\n....\n....\n...E
stdout:
6
S***
...*
...*
...E
---hint
Клетка — число `r * w + c`. Для каждой помните, откуда пришли, и восстановите путь от выхода к старту.
````

````task
id: alg-ex-3-8
title: Упражнение G3-8. Порядок инициализации
---
Вводятся пары имён `A B` — модуль `A` нужен модулю `B` (до 30 имён по 9 букв, до 100 пар). Выведите порядок инициализации: из доступных всегда берите **первый по алфавиту**. Если есть цикл, выведите то, что удалось расставить, и в конце `cycle`.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static char name[30][10];
static int n, from[100], to[100], edges, incoming[30], done[30];

static int number(const char *s)
{
    for (int i = 0; i < n; i++) {
        if (strcmp(name[i], s) == 0) {
            return i;
        }
    }
    strcpy(name[n], s);
    return n++;
}

int main(void)
{
    char a[10], b[10];
    int placed = 0;

    while (edges < 100 && scanf("%9s %9s", a, b) == 2) {
        from[edges] = number(a);
        to[edges] = number(b);
        incoming[to[edges]]++;
        edges++;
    }
    for (;;) {
        int best = -1;

        for (int i = 0; i < n; i++) {
            if (!done[i] && incoming[i] == 0 && (best < 0 || strcmp(name[i], name[best]) < 0)) {
                best = i;
            }
        }
        if (best < 0) {
            break;
        }
        done[best] = 1;
        placed++;
        printf("%s ", name[best]);
        for (int e = 0; e < edges; e++) {
            if (from[e] == best) {
                incoming[to[e]]--;
            }
        }
    }
    printf(placed == n ? "\n" : "cycle\n");
    return 0;
}
---tests
stdin: clock gpio clock timer gpio uart uart log timer app log app
stdout:
clock gpio timer uart log app 
===
stdin: a b b c c b d a
stdout:
d a cycle
===
stdin: x y x y
stdout:
x y 
---hint
Считайте входящие стрелки (повторные пары тоже). Если свободных больше нет, а модули остались, это цикл.
````
