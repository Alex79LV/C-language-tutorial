---
id: bits-practice
title: Практикум: биты
summary: Справочник приёмов, разбор программы с матрицей светодиодов, контрольный список. Четыре задачи — проверка судоку, клеточный автомат, Base64 и код Хэмминга.
sources: Прата, гл. 15 (упражнения); Кочан, гл. 12 (упражнения); King, гл. 20 (проекты); James «Deep C Dives» (2024), Dive 5
---

## Справочник

| Нужно | Запись |
|---|---|
| маска бита `n` | `1u << n` |
| `k` единиц внизу | `(1u << k) - 1u` |
| установить, сбросить, переключить | `x \|= m`, `x &= ~m`, `x ^= m` |
| значение бита `n` | `(x >> n) & 1u` |
| все биты маски, хотя бы один | `(x & m) == m`, `(x & m) != 0` |
| поле | `(x >> pos) & ((1u << len) - 1u)` |
| чётное ли | `(x & 1u) == 0` |
| степень двойки ли | `x != 0 && (x & (x - 1u)) == 0` |
| убрать младшую единицу | `x &= x - 1u` |
| чем отличаются `a` и `b` | `a ^ b` |

## Разбор: матрица светодиодов

Изображение 8×8 хранится восемью байтами: байт — строка, бит — точка. Сдвинуть картинку по горизонтали — значит сдвинуть байты, инвертировать — применить XOR.

```c
#include <stdio.h>
#include <stdint.h>

#define ROWS 8

static void show(const uint8_t *image)
{
    for (int y = 0; y < ROWS; y++) {
        for (int x = 7; x >= 0; x--) {
            putchar(((image[y] >> x) & 1u) ? '#' : '.');
        }
        putchar('\n');
    }
    putchar('\n');
}

/* The columns that leave on the left come back on the right. */
static void scroll_left(uint8_t *image)
{
    for (int y = 0; y < ROWS; y++) {
        image[y] = (uint8_t)((image[y] << 1) | (image[y] >> 7));
    }
}

static void flip_horizontal(uint8_t *image)
{
    for (int y = 0; y < ROWS; y++) {
        uint8_t r = 0;

        for (int x = 0; x < 8; x++) {
            r = (uint8_t)((r << 1) | ((image[y] >> x) & 1u));
        }
        image[y] = r;
    }
}

int main(void)
{
    uint8_t arrow[ROWS] = { 0x10, 0x30, 0x7F, 0xFF, 0x7F, 0x30, 0x10, 0x00 };

    show(arrow);
    scroll_left(arrow);
    flip_horizontal(arrow);
    show(arrow);
    return 0;
}
```

Рассмотрите `scroll_left`: сдвиг влево теряет старший бит, `>> 7` возвращает его справа. Это **циклический сдвиг** байта. Приведение к `uint8_t` отбрасывает то, что ушло за восьмой бит.

## Контрольный список

- Все переменные с битами — беззнаковые?
- Пишете `1u`, а не `1`?
- Сдвиг меньше ширины типа?
- Битовое выражение в сравнении — в скобках?
- После `~` и `<<` над коротким типом есть приведение?
- У масок есть имена?
- Данные для файла или сети собраны сдвигами, а не структурой?

```quiz
? Как узнать, что `x` — степень двойки?
+ `x != 0 && (x & (x - 1u)) == 0`
- `x % 2 == 0`
- `x & 1u`

? Чему равно `x & (x - 1u)` для x = 12?
= 8

? Что даёт `(b << 1) | (b >> 7)` для байта, приведённое к `uint8_t`?
+ циклический сдвиг влево
- умножение на 2
- обмен половин байта

? Что проверяет `(x & m) == m`?
+ все биты маски установлены
- хотя бы один бит установлен
- число равно маске
```

## Задачи

````task
id: sudoku-check
title: Проверка судоку
---
Вводится поле 9×9 (цифры 1–9 через пробел). Проверьте, что в каждой строке, каждом столбце и каждом квадрате 3×3 все цифры разные. Напечатайте `ok` или первую найденную ошибку в порядке: строки 1–9, столбцы 1–9, квадраты 1–9 (слева направо, сверху вниз) — `row 3`, `column 5`, `square 7`.

Для проверки девяти клеток используйте множество в одном числе, а не массив.
---starter
#include <stdio.h>

#define N 9

int main(void)
{
    int a[N][N];

    for (int i = 0; i < N * N; i++) {
        if (scanf("%d", &a[i / N][i % N]) != 1) {
            return 1;
        }
    }

    return 0;
}
---solution
#include <stdio.h>

#define N 9

/* The cell number i (0..8) of the group number g; kind: 0 row, 1 column, 2 square. */
static int cell(int a[N][N], int kind, int g, int i)
{
    switch (kind) {
    case 0:
        return a[g][i];
    case 1:
        return a[i][g];
    default:
        return a[g / 3 * 3 + i / 3][g % 3 * 3 + i % 3];
    }
}

static int is_good(int a[N][N], int kind, int g)
{
    unsigned seen = 0;

    for (int i = 0; i < N; i++) {
        unsigned bit = 1u << cell(a, kind, g, i);

        if (seen & bit) {
            return 0;
        }
        seen |= bit;
    }
    return 1;
}

int main(void)
{
    static const char *const names[] = { "row", "column", "square" };
    int a[N][N];

    for (int i = 0; i < N * N; i++) {
        if (scanf("%d", &a[i / N][i % N]) != 1) {
            return 1;
        }
    }
    for (int kind = 0; kind < 3; kind++) {
        for (int g = 0; g < N; g++) {
            if (!is_good(a, kind, g)) {
                printf("%s %d\n", names[kind], g + 1);
                return 0;
            }
        }
    }
    printf("ok\n");
    return 0;
}
---rules
require /<</ Множество цифр хранится в битах.
---tests
stdin: 5 3 4 6 7 8 9 1 2\n6 7 2 1 9 5 3 4 8\n1 9 8 3 4 2 5 6 7\n8 5 9 7 6 1 4 2 3\n4 2 6 8 5 3 7 9 1\n7 1 3 9 2 4 8 5 6\n9 6 1 5 3 7 2 8 4\n2 8 7 4 1 9 6 3 5\n3 4 5 2 8 6 1 7 9
stdout:
ok
===
stdin: 5 3 4 6 7 8 9 1 2\n6 7 2 1 9 5 3 4 8\n1 9 8 3 4 2 5 6 1\n8 5 9 7 6 1 4 2 3\n4 2 6 8 5 3 7 9 1\n7 1 3 9 2 4 8 5 6\n9 6 1 5 3 7 2 8 4\n2 8 7 4 1 9 6 3 5\n3 4 5 2 8 6 1 7 9
stdout:
row 3
===
stdin: 1 2 3 4 5 6 7 8 9\n2 3 4 5 6 7 8 9 1\n3 4 5 6 7 8 9 1 2\n4 5 6 7 8 9 1 2 3\n5 6 7 8 9 1 2 3 4\n6 7 8 9 1 2 3 4 5\n7 8 9 1 2 3 4 5 6\n8 9 1 2 3 4 5 6 7\n9 1 2 3 4 5 6 7 8
stdout:
square 1
===
stdin: 1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8 9
stdout:
column 1
---hint
Бит `1u << цифра` уже есть в `seen` — цифра повторилась. Функция, которая выдаёт клетку номер `i` в группе номер `g`, избавит от трёх одинаковых циклов.
````

````task
id: cellular-automaton
title: Клеточный автомат
---
Строка из 32 клеток — биты одного числа (бит 31 слева). Новое состояние клетки зависит от неё и двух соседей: левый, сама, правый образуют число от 0 до 7, и новое значение — бит с этим номером в байте правила. Соседи крайних клеток берутся с другого края.

Вводятся правило (0–255) и число шагов. Начальное состояние — одна единица в бите 16. Напечатайте начальную строку и каждый шаг: `#` и `.`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned rule, steps;

    if (scanf("%u %u", &rule, &steps) != 2) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define CELLS 32

static void print_row(uint32_t row)
{
    for (int n = CELLS - 1; n >= 0; n--) {
        putchar(((row >> n) & 1u) ? '#' : '.');
    }
    putchar('\n');
}

static uint32_t next_row(uint32_t row, unsigned rule)
{
    uint32_t left = (row >> 1) | (row << 31);       /* the left neighbour of every cell */
    uint32_t right = (row << 1) | (row >> 31);
    uint32_t next = 0;

    for (int n = 0; n < CELLS; n++) {
        unsigned index = (((left >> n) & 1u) << 2) | (((row >> n) & 1u) << 1) | ((right >> n) & 1u);

        next |= (uint32_t)((rule >> index) & 1u) << n;
    }
    return next;
}

int main(void)
{
    unsigned rule, steps;
    uint32_t row = 1u << 16;

    if (scanf("%u %u", &rule, &steps) != 2) {
        return 1;
    }
    print_row(row);
    for (unsigned i = 0; i < steps; i++) {
        row = next_row(row, rule);
        print_row(row);
    }
    return 0;
}
---rules
forbid /\w\s*\[\s*\w/ Массивов нет: строка хранится в одном числе.
---tests
stdin: 90 7
stdout:
...............#................
..............#.#...............
.............#...#..............
............#.#.#.#.............
...........#.......#............
..........#.#.....#.#...........
.........#...#...#...#..........
........#.#.#.#.#.#.#.#.........
===
stdin: 30 5
stdout:
...............#................
..............###...............
.............##..#..............
............##.####.............
...........##..#...#............
..........##.####.###...........
===
stdin: 2 18
stdout:
...............#................
..............#.................
.............#..................
............#...................
...........#....................
..........#.....................
.........#......................
........#.......................
.......#........................
......#.........................
.....#..........................
....#...........................
...#............................
..#.............................
.#..............................
#...............................
...............................#
..............................#.
.............................#..
---hint
Левый сосед бита `n` — бит `n + 1`, правый — `n - 1`. Чтобы не проверять края, сделайте циклически сдвинутые копии строки.
````

````task
id: base64-encode
title: Base64
---
Base64 записывает любые байты печатными символами: каждые 3 байта (24 бита) делятся на 4 поля по 6 битов, и каждому полю соответствует символ из `A–Z a–z 0–9 + /`. Если в конце осталось 1 или 2 байта, недостающие биты — нули, а недостающие символы — `=`.

Программа кодирует каждую строку ввода (без `\n`, до 100 символов) и печатает результат.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[110];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static void encode(const unsigned char *data, size_t n)
{
    static const char digits[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    for (size_t i = 0; i < n; i += 3) {
        size_t have = n - i;            /* 1, 2 or more bytes are left */
        unsigned long block = (unsigned long)data[i] << 16;

        if (have > 1) {
            block |= (unsigned long)data[i + 1] << 8;
        }
        if (have > 2) {
            block |= data[i + 2];
        }
        putchar(digits[(block >> 18) & 0x3Fu]);
        putchar(digits[(block >> 12) & 0x3Fu]);
        putchar(have > 1 ? digits[(block >> 6) & 0x3Fu] : '=');
        putchar(have > 2 ? digits[block & 0x3Fu] : '=');
    }
    putchar('\n');
}

int main(void)
{
    char line[110];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        encode((const unsigned char *)line, strlen(line));
    }
    return 0;
}
---rules
require /0x3[fF]|\b63u?\b/ Поля выделяются маской из шести битов.
---tests
stdin: Man\nMa\nM
stdout:
TWFu
TWE=
TQ==
===
stdin: Hello, world!\n~~~???
stdout:
SGVsbG8sIHdvcmxkIQ==
fn5+Pz8/
---hint
Соберите три байта в одно число через `<< 16`, `<< 8` и `|`, затем берите по 6 битов сдвигами 18, 12, 6 и 0.
````

````task
id: hamming-code
title: Код Хэмминга
---
Код Хэмминга (7, 4) исправляет ошибку в одном бите. Биты слова нумеруются 1–7 (номер 1 — младший бит числа). На местах 3, 5, 6, 7 стоят биты данных (младший бит данных — на месте 3), на местах 1, 2, 4 — контрольные. Контрольный бит номер `p` выбирается так, чтобы число единиц на всех местах, в номере которых есть бит `p`, было **чётным** (для `p` = 1 — места 1, 3, 5, 7; для 2 — 2, 3, 6, 7; для 4 — 4, 5, 6, 7).

Команды: `e d` — закодировать число 0–15, печатается слово двоичной записью из 7 цифр (место 7 слева); `d w` — слово в двоичной записи: проверить, исправить и напечатать `данные ok` или `данные fixed K`, где `K` — номер исправленного места.

Подсказка к проверке: XOR номеров всех мест, где стоит единица, равен 0 для верного слова и номеру испорченного места — для неверного.
---starter
#include <stdio.h>

int main(void)
{
    char cmd, text[10];

    while (scanf(" %c %7s", &cmd, text) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

static const int data_place[4] = { 3, 5, 6, 7 };

/* 0 for a good word, otherwise the number of the wrong place. */
static unsigned syndrome(unsigned word)
{
    unsigned s = 0;

    for (unsigned place = 1; place <= 7; place++) {
        if ((word >> (place - 1)) & 1u) {
            s ^= place;
        }
    }
    return s;
}

static unsigned encode(unsigned data)
{
    unsigned word = 0, s;

    for (int i = 0; i < 4; i++) {
        word |= ((data >> i) & 1u) << (data_place[i] - 1);
    }
    s = syndrome(word);
    for (unsigned p = 1; p <= 4; p <<= 1) {
        if (s & p) {
            word |= 1u << (p - 1);
        }
    }
    return word;
}

static unsigned extract(unsigned word)
{
    unsigned data = 0;

    for (int i = 0; i < 4; i++) {
        data |= ((word >> (data_place[i] - 1)) & 1u) << i;
    }
    return data;
}

int main(void)
{
    char cmd, text[10];

    while (scanf(" %c %7s", &cmd, text) == 2) {
        if (cmd == 'e') {
            unsigned word = encode((unsigned)strtoul(text, NULL, 10));

            for (int n = 6; n >= 0; n--) {
                putchar(((word >> n) & 1u) ? '1' : '0');
            }
            putchar('\n');
        } else if (cmd == 'd') {
            unsigned word = (unsigned)strtoul(text, NULL, 2);
            unsigned s = syndrome(word);

            if (s != 0) {
                word ^= 1u << (s - 1);
                printf("%u fixed %u\n", extract(word), s);
            } else {
                printf("%u ok\n", extract(word));
            }
        }
    }
    return 0;
}
---tests
stdin: e 0 e 15 e 11 e 1
stdout:
0000000
1111111
1010101
0000111
===
stdin: d 1010101 d 1010001 d 0010101 d 1010100 d 0000000 d 1111101
stdout:
11 ok
11 fixed 3
11 fixed 7
11 fixed 1
0 ok
15 fixed 2
---hint
Расставьте биты данных, посчитайте XOR номеров мест с единицами — его биты 1, 2, 4 и есть контрольные биты 1, 2, 4.
````
