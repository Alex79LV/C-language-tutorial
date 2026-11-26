---
id: struct-arrays
title: Массивы структур
summary: Таблица из структур, инициализация, обход индексом и указателем, поиск, сортировка целых записей, таблицы вместо цепочек if, структура «массив плюс длина».
sources: Прата, гл. 14 («Arrays of Structures», «Functions Using an Array of Structures»); Кочан, гл. 9 («Arrays of Structures») и 10 («Character Strings, Structures, and Arrays»); King, гл. 16.3; K&R, разд. 6.3
---

## Таблица

Массив структур — это таблица: строка — структура, столбец — поле.

```c debug
#include <stdio.h>

struct city {
    const char *name;
    int population;             /* thousands */
    int founded;
};

int main(void)
{
    struct city cities[] = {
        { "Riga",    605, 1201 },
        { "Tallinn", 438, 1219 },
        { "Vilnius", 588, 1323 },
    };
    int n = sizeof cities / sizeof cities[0];
    int total = 0;

    for (int i = 0; i < n; i++) {
        printf("%-8s %4d %d\n", cities[i].name, cities[i].population, cities[i].founded);
        total += cities[i].population;
    }
    printf("total    %4d\n", total);
    return 0;
}
```

`cities[i]` — структура, `cities[i].name` — её поле. `cities.name[i]` — ошибка: у массива полей нет.

Число элементов считает сам компилятор через `sizeof`: добавили строку — ничего больше менять не нужно.

## Обход указателем

```c
#include <stdio.h>

struct city {
    const char *name;
    int population;
};

const struct city *find_largest(const struct city *c, int n)
{
    const struct city *best = c;

    for (const struct city *p = c + 1; p < c + n; p++) {
        if (p->population > best->population) {
            best = p;
        }
    }
    return best;
}

int main(void)
{
    struct city cities[] = { { "Riga", 605 }, { "Tallinn", 438 }, { "Kaunas", 298 } };

    printf("%s\n", find_largest(cities, 3)->name);
    return 0;
}
```

`p++` переводит указатель на **следующую структуру**, а не на следующий байт: адресная арифметика работает для структур так же, как для чисел. Функция возвращает указатель на элемент массива, копировать его не нужно.

## Сортировка записей

Главное преимущество перед параллельными массивами: при сортировке записи переставляются **целиком**.

```c
#include <stdio.h>
#include <string.h>

struct student {
    char name[16];
    int score;
};

void sort_by_score(struct student *a, int n)
{
    for (int i = 0; i < n - 1; i++) {
        int best = i;

        for (int j = i + 1; j < n; j++) {
            if (a[j].score > a[best].score
                || (a[j].score == a[best].score && strcmp(a[j].name, a[best].name) < 0)) {
                best = j;
            }
        }
        struct student t = a[i];        /* swap whole records */
        a[i] = a[best];
        a[best] = t;
    }
}

int main(void)
{
    struct student group[] = { { "Boris", 71 }, { "Anna", 90 }, { "Viktor", 71 }, { "Alla", 71 } };
    int n = sizeof group / sizeof group[0];

    sort_by_score(group, n);
    for (int i = 0; i < n; i++) {
        printf("%-8s %d\n", group[i].name, group[i].score);
    }
    return 0;
}
```

Здесь сортировка по двум ключам: сначала по баллам, при равных баллах — по имени.

## Таблица вместо цепочки if

Данные, которые не меняются, удобно держать в таблице `static const`, а логику — в коротком цикле:

```c
#include <stdio.h>

struct grade {
    int min_score;
    const char *text;
};

const char *grade_for(int score)
{
    static const struct grade table[] = {
        { 90, "excellent" },
        { 75, "good" },
        { 60, "fair" },
        { 0,  "fail" },
    };
    int n = sizeof table / sizeof table[0];

    for (int i = 0; i < n; i++) {
        if (score >= table[i].min_score) {
            return table[i].text;
        }
    }
    return "bad score";
}

int main(void)
{
    printf("%s %s %s %s\n", grade_for(95), grade_for(75), grade_for(10), grade_for(-1));
    return 0;
}
```

Чтобы изменить границы или добавить оценку, правят данные, а не код.

## Массив и его длина вместе

Массив почти всегда ходит в паре с числом занятых элементов. Их тоже удобно объединить:

```c norun
#define MAX_STUDENTS 30

struct group {
    struct student list[MAX_STUDENTS];
    int count;
};

int add_student(struct group *g, const struct student *s)
{
    if (g->count == MAX_STUDENTS) {
        return 0;                       /* no room */
    }
    g->list[g->count] = *s;             /* copy the record */
    g->count++;
    return 1;
}
```

`*s` — сама структура, на которую указывает `s`; присваивание копирует её в массив.

> [!EMBEDDED]
> Таблица `static const` остаётся во флеш-памяти и не занимает ОЗУ. Так описывают меню, коды ошибок, настройки датчиков, расписание задач.

```quiz
? Как обратиться к имени третьего города?
+ `cities[2].name`
- `cities.name[2]`
- `cities[3].name`

? `p` указывает на элемент массива структур по 12 байт. На сколько байт сместится адрес после `p++`?
= 12

? Чем массив структур лучше параллельных массивов?
+ запись переставляется и копируется целиком
- занимает меньше памяти
- быстрее работает

? Что делает `g->list[0] = *s`?
+ копирует структуру в массив
- запоминает адрес
- сравнивает структуры

? Как получить число элементов массива `struct city c[] = {…}`?
+ `sizeof c / sizeof c[0]`
- `sizeof c`
- `strlen(c)`
```

## Практика

````task
id: cheapest-in-stock
title: Склад
---
Первая строка — число товаров (до 50), затем строки `название цена количество`. Потом идут запросы — названия. Для каждого напечатайте `название: цена` и ` (out of stock)`, если количество равно нулю; для неизвестного — `название: not found`.

Напишите `const struct item *find(const struct item *a, int n, const char *name)`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 50

struct item {
    char name[20];
    int price;
    int count;
};

const struct item *find(const struct item *a, int n, const char *name)
{
    return NULL;
}

int main(void)
{
    struct item items[MAX_ITEMS];
    int n = 0;

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 50

struct item {
    char name[20];
    int price;
    int count;
};

const struct item *find(const struct item *a, int n, const char *name)
{
    for (int i = 0; i < n; i++) {
        if (strcmp(a[i].name, name) == 0) {
            return &a[i];
        }
    }
    return NULL;
}

int main(void)
{
    struct item items[MAX_ITEMS];
    int n = 0;
    char name[20];

    if (scanf("%d", &n) == 1) {
        for (int i = 0; i < n; i++) {
            scanf("%19s %d %d", items[i].name, &items[i].price, &items[i].count);
        }
        while (scanf("%19s", name) == 1) {
            const struct item *p = find(items, n, name);

            if (p == NULL) {
                printf("%s: not found\n", name);
            } else {
                printf("%s: %d%s\n", p->name, p->price, (p->count == 0) ? " (out of stock)" : "");
            }
        }
    }
    return 0;
}
---tests
stdin: 3\ntea 350 10\ncoffee 520 0\nsugar 99 5\nsugar coffee milk tea
stdout:
sugar: 99
coffee: 520 (out of stock)
milk: not found
tea: 350
===
stdin: 0\nany
stdout:
any: not found
---hint
Функция возвращает `&a[i]` или `NULL`. Результат сначала проверьте, потом используйте через `->`.
````

````task
id: results-table
title: Итоги соревнований
---
Каждая строка ввода — фамилия и три результата прыжков в сантиметрах (до 40 строк). Засчитывается лучший прыжок. Напечатайте таблицу по убыванию лучшего результата; при равенстве — по второму лучшему, затем по алфавиту. Формат: `место. фамилия лучший`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX 40

struct athlete {
    char name[20];
    int best;
    int second;
};

int main(void)
{
    struct athlete list[MAX];
    int n = 0;

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX 40

struct athlete {
    char name[20];
    int best;
    int second;
};

int goes_before(const struct athlete *a, const struct athlete *b)
{
    if (a->best != b->best) {
        return a->best > b->best;
    }
    if (a->second != b->second) {
        return a->second > b->second;
    }
    return strcmp(a->name, b->name) < 0;
}

void add_jump(struct athlete *a, int jump)
{
    if (jump > a->best) {
        a->second = a->best;
        a->best = jump;
    } else if (jump > a->second) {
        a->second = jump;
    }
}

int main(void)
{
    struct athlete list[MAX];
    int n = 0, j1, j2, j3;
    char name[20];

    while (n < MAX && scanf("%19s %d %d %d", name, &j1, &j2, &j3) == 4) {
        struct athlete a = { "", 0, 0 };

        strcpy(a.name, name);
        add_jump(&a, j1);
        add_jump(&a, j2);
        add_jump(&a, j3);
        list[n] = a;
        n++;
    }
    for (int i = 0; i < n - 1; i++) {
        for (int j = i + 1; j < n; j++) {
            if (goes_before(&list[j], &list[i])) {
                struct athlete t = list[i];
                list[i] = list[j];
                list[j] = t;
            }
        }
    }
    for (int i = 0; i < n; i++) {
        printf("%d. %s %d\n", i + 1, list[i].name, list[i].best);
    }
    return 0;
}
---tests
stdin: Ivanov 700 710 705\nPetrov 720 0 0\nSidorov 715 720 690
stdout:
1. Sidorov 720
2. Petrov 720
3. Ivanov 710
===
stdin: B 500 500 500\nA 500 500 500\nC 500 499 500
stdout:
1. A 500
2. B 500
3. C 500
---hint
Лучший и второй результат считайте по ходу. Сравнение вынесите в отдельную функцию: она отвечает на вопрос «должен ли `a` стоять раньше `b`». Равные прыжки: для 500 500 второй лучший тоже 500.
````

````task
id: unit-table
title: Таблица единиц
---
Программа переводит длину в миллиметры. Единицы хранятся в таблице `static const`: `mm` — 1, `cm` — 10, `m` — 1000, `km` — 1000000, `in` — 25 (приближённо). Ввод: строки `число единица`. Напечатайте `число единица = N mm` или `unknown unit: имя`.

Цепочек `if … else if` по единицам быть не должно.
---starter
#include <stdio.h>
#include <string.h>

struct unit {
    const char *name;
    long mm;
};

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

struct unit {
    const char *name;
    long mm;
};

static const struct unit units[] = {
    { "mm", 1 }, { "cm", 10 }, { "m", 1000 }, { "km", 1000000 }, { "in", 25 },
};

const struct unit *find_unit(const char *name)
{
    int n = sizeof units / sizeof units[0];

    for (int i = 0; i < n; i++) {
        if (strcmp(units[i].name, name) == 0) {
            return &units[i];
        }
    }
    return NULL;
}

int main(void)
{
    long value;
    char name[10];

    while (scanf("%ld %9s", &value, name) == 2) {
        const struct unit *u = find_unit(name);

        if (u == NULL) {
            printf("unknown unit: %s\n", name);
        } else {
            printf("%ld %s = %ld mm\n", value, name, value * u->mm);
        }
    }
    return 0;
}
---rules
forbid /\belse\s+if\b/ Цепочки `else if` не нужны: единица ищется в таблице.
require /\bstatic\s+const\s+struct\b/ Таблица объявлена `static const struct …`.
---tests
stdin: 5 cm\n2 km\n10 in\n3 ft
stdout:
5 cm = 50 mm
2 km = 2000000 mm
10 in = 250 mm
unknown unit: ft
===
stdin: 0 m\n7 mm
stdout:
0 m = 0 mm
7 mm = 7 mm
---hint
Функция поиска возвращает указатель на строку таблицы или `NULL`.
````
