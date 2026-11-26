---
id: alg-3-5
title: Кратчайшие пути и остов
summary: Взвешенные графы, ослабление ребра, алгоритм Дейкстры с перебором и с кучей, отрицательные веса и Форд — Беллман, Флойд — Уоршелл, минимальное остовное дерево, что выбрать.
sources: Mastering Algorithms with C, гл. 16 («Graph Algorithms»); Data Structures Using C, 2nd ed., гл. 13; «Графы. Алгоритмы на языке С» (2017)
---

## Веса

Если у рёбер есть **вес** — длина, время, цена, — обхода в ширину мало: путь из двух рёбер может быть короче пути из одного.

Основа всех алгоритмов — **ослабление** ребра `u → v` весом `w`: если через `u` в `v` дойти дешевле, чем известно, запомнить это.

```c norun
if (dist[u] + w < dist[v]) {
    dist[v] = dist[u] + w;
    from[v] = u;
}
```

Алгоритмы различаются только **порядком**, в котором ослабляют рёбра.

## Дейкстра

Среди ещё не обработанных берём вершину с наименьшим расстоянием: улучшить его уже нельзя (если веса неотрицательны), и ослабляем её рёбра.

```c debug
#include <stdio.h>

#define V 6
#define INF 1000000

int main(void)
{
    static const int w[V][V] = {            /* 0 = no edge */
        { 0, 7, 9, 0, 0, 14 },
        { 7, 0, 10, 15, 0, 0 },
        { 9, 10, 0, 11, 0, 2 },
        { 0, 15, 11, 0, 6, 0 },
        { 0, 0, 0, 6, 0, 9 },
        { 14, 0, 2, 0, 9, 0 }
    };
    int dist[V], from[V], done[V] = { 0 };

    for (int i = 0; i < V; i++) {
        dist[i] = INF;
        from[i] = -1;
    }
    dist[0] = 0;
    for (;;) {
        int u = -1;

        for (int i = 0; i < V; i++) {
            if (!done[i] && dist[i] < INF && (u < 0 || dist[i] < dist[u])) {
                u = i;
            }
        }
        if (u < 0) {
            break;
        }
        done[u] = 1;
        for (int v = 0; v < V; v++) {
            if (w[u][v] > 0 && dist[u] + w[u][v] < dist[v]) {
                dist[v] = dist[u] + w[u][v];
                from[v] = u;
            }
        }
    }
    for (int i = 0; i < V; i++) {
        printf("%d:%d ", i, dist[i]);
    }
    printf("| 4");
    for (int v = from[4]; v >= 0; v = from[v]) {
        printf(" <- %d", v);
    }
    printf("\n");
    return 0;
}
```

С перебором — O(V²), хорошо для матрицы. Если рёбер мало, вершину берут из **кучи**: O(E log V). Удобный приём — не менять ключ в куче, а класть вершину ещё раз и пропускать устаревшие:

```c
#include <stdio.h>

#define V 5
#define INF 1000000

typedef struct {
    int dist, v;
} item_t;

static item_t heap[64];
static int count;

static void push(int dist, int v)
{
    int i = count++;

    while (i > 0 && heap[(i - 1) / 2].dist > dist) {
        heap[i] = heap[(i - 1) / 2];
        i = (i - 1) / 2;
    }
    heap[i] = (item_t){ dist, v };
}

static item_t pop(void)
{
    item_t top = heap[0], x = heap[--count];
    int i = 0;

    for (;;) {
        int c = 2 * i + 1;

        if (c >= count) {
            break;
        }
        if (c + 1 < count && heap[c + 1].dist < heap[c].dist) {
            c++;
        }
        if (x.dist <= heap[c].dist) {
            break;
        }
        heap[i] = heap[c];
        i = c;
    }
    heap[i] = x;
    return top;
}

int main(void)
{
    static const int edge[][3] = { { 0, 1, 4 }, { 0, 2, 1 }, { 2, 1, 2 }, { 1, 3, 5 }, { 2, 3, 8 }, { 3, 4, 3 } };
    int dist[V];

    for (int i = 0; i < V; i++) {
        dist[i] = INF;
    }
    dist[0] = 0;
    push(0, 0);
    while (count > 0) {
        item_t it = pop();

        if (it.dist > dist[it.v]) {
            continue;                       /* out of date */
        }
        for (int e = 0; e < 6; e++) {
            if (edge[e][0] == it.v && it.dist + edge[e][2] < dist[edge[e][1]]) {
                dist[edge[e][1]] = it.dist + edge[e][2];
                push(dist[edge[e][1]], edge[e][1]);
            }
        }
    }
    for (int i = 0; i < V; i++) {
        printf("%d ", dist[i]);
    }
    printf("\n");
    return 0;
}
```

## Отрицательные веса

Дейкстра с ними ошибается: обработанная вершина считалась окончательной. **Форд — Беллман** просто ослабляет **все** рёбра `V − 1` раз: кратчайший путь не длиннее `V − 1` ребра. Если на `V`-й раз что-то ещё улучшилось, есть цикл отрицательной длины, и кратчайшего пути нет.

## Все пары

**Флойд — Уоршелл**: разрешаем проходить через вершину 0, потом через 1 и так далее. Три цикла и одно сравнение, O(V³):

```c
#include <stdio.h>

#define V 4
#define INF 1000000

int main(void)
{
    int d[V][V] = {
        { 0, 5, INF, 10 },
        { INF, 0, 3, INF },
        { INF, INF, 0, 1 },
        { INF, INF, INF, 0 }
    };

    for (int k = 0; k < V; k++) {           /* k is the outermost! */
        for (int i = 0; i < V; i++) {
            for (int j = 0; j < V; j++) {
                if (d[i][k] + d[k][j] < d[i][j]) {
                    d[i][j] = d[i][k] + d[k][j];
                }
            }
        }
    }
    printf("%d %d %d\n", d[0][2], d[0][3], d[1][3]);
    return 0;
}
```

Порядок циклов важен: `k` — внешний. И `INF` таков, чтобы `INF + INF` не переполнилось.

## Остов

Соединить все точки **наименьшей** общей длиной проводов — это минимальное остовное дерево. **Крускал**: рёбра по возрастанию, берём ребро, если оно соединяет разные части (непересекающиеся множества из урока [Префиксное дерево и множества](#/l/alg-2-5)). **Прим** — как Дейкстра, но расстояние считают до уже построенной части. Жадность здесь верна.

## Что выбрать

| Задача | Алгоритм |
|---|---|
| веса одинаковы | обход в ширину |
| веса неотрицательны | Дейкстра |
| есть отрицательные | Форд — Беллман |
| расстояния между всеми | Флойд — Уоршелл |
| направленный граф без циклов | ослаблять в топологическом порядке, O(V + E) |
| известно примерное расстояние до цели | A* — Дейкстра с подсказкой |
| соединить всё подешевле | Крускал или Прим |

> [!EMBEDDED]
> В сетях датчиков каждый узел хранит только расстояния до целей и сообщает их соседям — это распределённый Форд — Беллман. У него известная беда: при обрыве связи расстояния растут по кругу («счёт до бесконечности»), поэтому их ограничивают сверху.

```quiz
? Почему Дейкстра не годится при отрицательных весах?
+ обработанную вершину могут потом улучшить
- он слишком медленный
- он не хранит путь

? Сколько раз ослабляет все рёбра Форд — Беллман?
+ V − 1
- E
- 2

? Какой цикл внешний в алгоритме Флойда?
+ по промежуточной вершине
- по началу пути
- по концу пути

? Какое ребро берёт алгоритм Крускала?
+ самое короткое из соединяющих разные части
- самое короткое от текущей вершины
- любое

? Сколько рёбер в остовном дереве графа из 10 вершин?
= 9
```

## Упражнения

````task
id: alg-ex-3-9
title: Упражнение G3-9. Путь с весами
---
Вводится `V` (до 50), `E`, затем `E` **ненаправленных** рёбер `a b w` (номера с 1, вес положителен), потом запросы `s t`. Для каждого: длина кратчайшего пути и вершины от `s` к `t`: `12: 1 3 5`, или `none`. Если путей несколько, предыдущей для вершины остаётся та, что **первой** дала это расстояние; при выборе вершины с равными расстояниями берите меньший номер, рёбра ослабляйте в порядке номеров соседей.
---starter
#include <stdio.h>

#define MAX 51
#define INF 1000000000

static int w[MAX][MAX];

int main(void)
{
    int v, e;

    if (scanf("%d %d", &v, &e) != 2) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>

#define MAX 51
#define INF 1000000000

static int w[MAX][MAX];

int main(void)
{
    int v, e, s, t;

    if (scanf("%d %d", &v, &e) != 2) {
        return 1;
    }
    for (int i = 0; i < e; i++) {
        int a, b, x;

        if (scanf("%d %d %d", &a, &b, &x) != 3) {
            return 1;
        }
        if (w[a][b] == 0 || x < w[a][b]) {
            w[a][b] = w[b][a] = x;
        }
    }
    while (scanf("%d %d", &s, &t) == 2) {
        int dist[MAX], from[MAX] = { 0 }, done[MAX] = { 0 }, path[MAX], n = 0;

        for (int i = 1; i <= v; i++) {
            dist[i] = INF;
        }
        dist[s] = 0;
        for (;;) {
            int u = 0;

            for (int i = 1; i <= v; i++) {
                if (!done[i] && dist[i] < INF && (u == 0 || dist[i] < dist[u])) {
                    u = i;
                }
            }
            if (u == 0) {
                break;
            }
            done[u] = 1;
            for (int i = 1; i <= v; i++) {
                if (w[u][i] > 0 && dist[u] + w[u][i] < dist[i]) {
                    dist[i] = dist[u] + w[u][i];
                    from[i] = u;
                }
            }
        }
        if (dist[t] == INF) {
            printf("none\n");
            continue;
        }
        for (int i = t; i != 0; i = from[i]) {
            path[n++] = i;
        }
        printf("%d:", dist[t]);
        while (n > 0) {
            printf(" %d", path[--n]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 6 9 1 2 7 1 3 9 1 6 14 2 3 10 2 4 15 3 4 11 3 6 2 4 5 6 5 6 9 1 5 4 1 3 3
stdout:
20: 1 3 6 5
20: 4 3 1
0: 3
===
stdin: 4 2 1 2 5 1 2 3 1 2 1 4
stdout:
3: 1 2
none
---hint
Дейкстра с перебором по матрице. Если рёбер между вершинами несколько, оставьте самое короткое.
````

````task
id: alg-ex-3-10
title: Упражнение G3-10. Дешёвая сеть
---
Вводится число узлов `n` (до 100, номера с 1) и кабели `a b цена` (до 500). Выберите кабели так, чтобы соединить все узлы как можно дешевле (Крускал). Выведите общую цену и выбранные кабели в порядке выбора: `a-b`. Кабели с равной ценой — в порядке ввода. Если соединить всё нельзя, выведите `impossible: N`, где `N` — сколько частей останется.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int a, b, cost, number;
} edge_t;

static edge_t edge[500];
static int parent[101];

static int compare(const void *pa, const void *pb)
{
    const edge_t *a = pa, *b = pb;

    if (a->cost != b->cost) {
        return (a->cost > b->cost) - (a->cost < b->cost);
    }
    return (a->number > b->number) - (a->number < b->number);
}

static int find(int x)
{
    while (parent[x] != x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
    }
    return x;
}

int main(void)
{
    int n, e = 0, parts, taken[100], count = 0;
    long total = 0;

    if (scanf("%d", &n) != 1 || n > 100) {
        return 1;
    }
    while (e < 500 && scanf("%d %d %d", &edge[e].a, &edge[e].b, &edge[e].cost) == 3) {
        edge[e].number = e;
        e++;
    }
    qsort(edge, (size_t)e, sizeof edge[0], compare);
    for (int i = 1; i <= n; i++) {
        parent[i] = i;
    }
    parts = n;
    for (int i = 0; i < e; i++) {
        int a = find(edge[i].a), b = find(edge[i].b);

        if (a != b) {
            parent[a] = b;
            parts--;
            total += edge[i].cost;
            taken[count++] = i;
        }
    }
    if (parts > 1) {
        printf("impossible: %d\n", parts);
        return 0;
    }
    printf("%ld", total);
    for (int i = 0; i < count; i++) {
        printf(" %d-%d", edge[taken[i]].a, edge[taken[i]].b);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 4 1 2 10 2 3 5 3 4 7 1 4 6 1 3 9
stdout:
18 2-3 1-4 3-4
===
stdin: 4 1 2 1 3 4 1
stdout:
impossible: 2
===
stdin: 3 1 2 4 2 3 4 1 3 4
stdout:
8 1-2 2-3
===
stdin: 1
stdout:
0
---hint
Отсортируйте кабели по цене (при равенстве — по номеру) и берите те, что соединяют разные части.
````
