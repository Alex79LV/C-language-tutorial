---
id: alg-2-5
title: Префиксное дерево и множества
summary: Префиксное дерево (trie) в массиве, поиск по началу слова, самое длинное совпадение, непересекающиеся множества со сжатием путей, дерево отрезков и дерево Фенвика, битовые множества, сводка структур данных.
sources: C Unleashed, гл. 14 («Tries»); Mastering Algorithms with C, гл. 7 («Sets»); Data Structures Using C, 2nd ed., гл. 9 и 13
---

## Префиксное дерево

Словарь нужен не только для точного поиска: «все слова на *con*», подсказки при вводе, самое длинное совпадение. В **префиксном дереве** (*trie*) буквы лежат на рёбрах, слово — путь от корня. Слова с общим началом делят начало пути.

```text
        (root)
        /    \
       c      t
       |      |
       a      o *
      / \
     r*  t*          car, cat, to
```

```c debug
#include <stdio.h>
#include <stdint.h>

#define NODES 100

static uint8_t child[NODES][26];            /* 0 = no edge: the root is nobody's child */
static char is_word[NODES];
static int used = 1;                        /* the node 0 is the root */

static int add(const char *s)
{
    int n = 0;

    for (; *s != '\0'; s++) {
        int c = *s - 'a';

        if (child[n][c] == 0) {
            if (used == NODES) {
                return 0;
            }
            child[n][c] = (uint8_t)used++;
        }
        n = child[n][c];
    }
    is_word[n] = 1;
    return 1;
}

/* The node at the end of the path s; -1 if there is no such path. */
static int walk(const char *s)
{
    int n = 0;

    for (; *s != '\0'; s++) {
        n = child[n][*s - 'a'];
        if (n == 0) {
            return -1;
        }
    }
    return n;
}

static void print_all(int n, char *buf, int len)
{
    if (is_word[n]) {
        buf[len] = '\0';
        printf("%s ", buf);
    }
    for (int c = 0; c < 26; c++) {
        if (child[n][c] != 0) {
            buf[len] = (char)('a' + c);
            print_all(child[n][c], buf, len + 1);
        }
    }
}

int main(void)
{
    const char *words[] = { "car", "cat", "to", "cart", "tea", "ten" };
    char buf[30] = "ca";

    for (int i = 0; i < 6; i++) {
        add(words[i]);
    }
    printf("nodes %d: ", used);
    print_all(walk("ca"), buf, 2);
    printf("\n%d %d\n", walk("ten") >= 0 && is_word[walk("ten")], walk("te") >= 0 && is_word[walk("te")]);
    return 0;
}
```

Поиск — O(длина слова), сколько бы слов ни было, и обход сразу даёт алфавитный порядок. Цена — память: 26 ссылок на узел. Экономят, храня список детей, сжимая цепочки в одно ребро или ограничивая алфавит.

Самое длинное совпадение — основа разбора команд и маршрутизации: идём, пока есть рёбра, и запоминаем последний узел-слово.

## Непересекающиеся множества

Задача: объединять группы и отвечать, в одной ли группе два элемента. **Система непересекающихся множеств** хранит для каждого элемента **родителя**; корень дерева — имя группы.

```c debug
#include <stdio.h>

#define N 10

static int parent[N], rank_[N];

static int find(int x)
{
    while (parent[x] != x) {
        parent[x] = parent[parent[x]];      /* shorten the path on the way */
        x = parent[x];
    }
    return x;
}

/* 1 if two groups became one */
static int join(int a, int b)
{
    a = find(a);
    b = find(b);
    if (a == b) {
        return 0;
    }
    if (rank_[a] < rank_[b]) {
        int t = a;

        a = b;
        b = t;
    }
    parent[b] = a;                          /* the lower tree goes under the higher one */
    if (rank_[a] == rank_[b]) {
        rank_[a]++;
    }
    return 1;
}

int main(void)
{
    int groups = N;

    for (int i = 0; i < N; i++) {
        parent[i] = i;
    }
    groups -= join(0, 1);
    groups -= join(2, 3);
    groups -= join(1, 3);
    groups -= join(0, 2);                   /* already together */
    printf("%d groups, 0~3: %d, 0~4: %d\n", groups, find(0) == find(3), find(0) == find(4));
    return 0;
}
```

Две хитрости — **сжатие путей** и присоединение по **рангу** — делают операцию практически O(1). Всего десять строк, а пользы много: связность сети, лабиринт, минимальное остовное дерево (урок [Кратчайшие пути](#/l/alg-3-5)).

## Суммы на отрезке

Массив меняется, и нужны суммы кусков. Простой массив: изменение O(1), сумма O(n). Массив накопленных сумм: наоборот. **Дерево Фенвика** даёт O(log n) и то и другое — в одном массиве и в четыре строки:

```c
#include <stdio.h>

#define N 16

static long tree[N + 1];                    /* indexes from 1 */

static void add(int i, long x)
{
    for (; i <= N; i += i & -i) {           /* i & -i: the lowest set bit */
        tree[i] += x;
    }
}

static long sum(int i)                      /* of the elements 1..i */
{
    long s = 0;

    for (; i > 0; i -= i & -i) {
        s += tree[i];
    }
    return s;
}

int main(void)
{
    for (int i = 1; i <= N; i++) {
        add(i, i);
    }
    printf("%ld %ld\n", sum(16), sum(10) - sum(4));
    add(7, 100);
    printf("%ld %ld\n", sum(16), sum(10) - sum(4));
    return 0;
}
```

Ячейка `i` отвечает за кусок длиной `i & -i`, который заканчивается в `i`. Любая сумма складывается из кусков по двоичным цифрам номера.

## Какую структуру взять

| Нужно | Структура | Операция |
|---|---|---|
| по номеру | массив | O(1) |
| последний пришёл — первый ушёл | стек | O(1) |
| по очереди | кольцевой буфер | O(1) |
| удалять из середины | двусвязный список | O(1) |
| по ключу | хеш-таблица | O(1) в среднем |
| по ключу и по порядку | дерево поиска | O(log n) |
| наименьший | куча | O(log n) |
| по началу слова | префиксное дерево | O(длина) |
| объединять группы | непересекающиеся множества | ≈ O(1) |
| суммы меняющегося массива | дерево Фенвика | O(log n) |
| «есть ли» для малых чисел | битовое множество | O(1) |

Битовые множества — в уроке [Флаги и битовые множества](#/l/bits-2-2).

> [!EMBEDDED]
> Разбор команд терминала и таблица символов загрузчика — естественное место префиксного дерева: оно строится заранее и лежит во флеше константным массивом.

```quiz
? От чего зависит время поиска в префиксном дереве?
+ от длины слова
- от числа слов
- от числа узлов

? Как определить, что два элемента в одной группе?
+ сравнить корни
- сравнить родителей
- пройти обе группы

? Что делает сжатие путей?
+ приближает узлы к корню
- удаляет узлы
- сортирует элементы

? Чему равно `12 & -12`?
= 4

? Что взять, чтобы находить наименьший и добавлять новые?
+ кучу
- хеш-таблицу
- стек
```

## Упражнения

````task
id: alg-ex-2-9
title: Упражнение G2-9. Сокращения команд
---
Список команд (строчные буквы) вводится до строки `.`. Далее — сокращения: для каждого выведите полную команду, если она **единственная** с таким началом (или совпадает с сокращением целиком), `ambiguous: N`, если команд несколько (`N` — сколько), `unknown`, если ни одной. Нужно префиксное дерево: в каждом узле храните число команд, проходящих через него. До 200 узлов, команды до 15 букв.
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

#define NODES 200

static short child[NODES][26];
static short through[NODES];
static char is_word[NODES];
static int used = 1;

static void add(const char *s)
{
    int n = 0;

    through[0]++;
    for (; *s != '\0'; s++) {
        int c = *s - 'a';

        if (child[n][c] == 0) {
            child[n][c] = (short)used++;
        }
        n = child[n][c];
        through[n]++;
    }
    is_word[n] = 1;
}

int main(void)
{
    char s[16];

    while (scanf("%15s", s) == 1 && strcmp(s, ".") != 0) {
        add(s);
    }
    while (scanf("%15s", s) == 1) {
        int n = 0, found = 1;

        for (const char *p = s; *p != '\0' && found; p++) {
            n = child[n][*p - 'a'];
            found = (n != 0);
        }
        if (!found) {
            printf("unknown\n");
        } else if (is_word[n]) {
            printf("%s\n", s);
        } else if (through[n] > 1) {
            printf("ambiguous: %d\n", through[n]);
        } else {
            printf("%s", s);
            while (!is_word[n]) {
                int c = 0;

                while (child[n][c] == 0) {
                    c++;
                }
                putchar('a' + c);
                n = child[n][c];
            }
            printf("\n");
        }
    }
    return 0;
}
---tests
stdin: start stop status reset read . sta stop re rese x start sto
stdout:
ambiguous: 2
stop
ambiguous: 2
reset
unknown
start
stop
===
stdin: get getall . get geta g
stdout:
get
getall
ambiguous: 2
---hint
Полное совпадение проверяйте раньше неоднозначности. Единственное продолжение достраивайте, идя по единственному ребёнку до узла-слова.
````

````task
id: alg-ex-2-10
title: Упражнение G2-10. Связность сети
---
Вводится число узлов `n` (до 1000, номера с 1), затем связи — пары номеров. После **каждой** связи выведите число отдельных частей сети и размер наибольшей: `частей наибольшая`. Связь внутри одной части отмечается словом `loop` в конце строки. Непересекающиеся множества со сжатием путей.
---starter
#include <stdio.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>

static int parent[1001], size[1001];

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
    int n, a, b, largest = 1;

    if (scanf("%d", &n) != 1 || n > 1000) {
        return 1;
    }
    for (int i = 1; i <= n; i++) {
        parent[i] = i;
        size[i] = 1;
    }
    int parts = n;

    while (scanf("%d %d", &a, &b) == 2) {
        int loop = 0;

        a = find(a);
        b = find(b);
        if (a == b) {
            loop = 1;
        } else {
            if (size[a] < size[b]) {
                int t = a;

                a = b;
                b = t;
            }
            parent[b] = a;
            size[a] += size[b];
            parts--;
            if (size[a] > largest) {
                largest = size[a];
            }
        }
        printf("%d %d%s\n", parts, largest, loop ? " loop" : "");
    }
    return 0;
}
---tests
stdin: 5 1 2 3 4 2 1 2 3 4 1 5 5
stdout:
4 2
3 2
3 2 loop
2 4
2 4 loop
2 4 loop
===
stdin: 3 1 3 3 2
stdout:
2 2
1 3
---hint
Храните в корне размер группы и присоединяйте меньшую к большей — ранг тогда не нужен.
````
