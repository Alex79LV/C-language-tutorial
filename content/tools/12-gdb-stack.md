---
id: tool-3-2
title: Падение и стек вызовов
summary: Что видно после падения без отладчика (код 0xC0000005); SIGSEGV в gdb; backtrace и кадры стека; frame, up, down, info args; как по цепочке вызовов найти, откуда пришло плохое значение; переполнение стека при бесконечной рекурсии.
sources: Zhirkov I. «Low-Level Programming» (2017), прил. A «Using gdb»; Jones L. «Mastering System Programming with C» (2024), 10.2 «Using gdb for Interactive Debugging»; Seacord R. «Effective C», 2-е изд. (2025), гл. 11 «Debugging, Testing, and Analysis»; руководство «Debugging with GDB», гл. «Examining the Stack»
---

Самая частая причина открыть отладчик — программа **упала**. Без отладчика об этом известно немного:

```c norun
//// crash.c
#include <stdio.h>
#include <string.h>

struct node {
    int value;
    struct node *next;
};

static int list_sum(const struct node *head)
{
    int sum = 0;

    while (head->next != NULL || head->value != 0) {
        sum += head->value;
        head = head->next;
    }
    return sum;
}

static int total(const struct node *head, int depth)
{
    if (depth > 0) {
        return total(head, depth - 1);
    }
    return list_sum(head);
}

int main(void)
{
    struct node c = {3, NULL}, b = {2, &c}, a = {1, &b};

    printf("sum %d\n", total(&a, 2));
    return 0;
}
```

Запущенная из PowerShell программа молча исчезает, код возврата `-1073741819`, то есть `0xC0000005` — `STATUS_ACCESS_VIOLATION`: обращение к памяти, которой у программы нет. Git Bash в таком случае пишет `Segmentation fault` и код 139. В Linux то же самое называется **SIGSEGV**. Учебная машина в браузере остановила бы программу на строке 13 с ошибкой `segmentation fault: member 'next' accessed through NULL pointer` — поэтому пример здесь только листинг: смотрим, как то же место находит настоящий отладчик.

## Где упало

Под gdb точку останова ставить не нужно: программа сама остановится в момент падения.

```text
(gdb) run

Program received signal SIGSEGV, Segmentation fault.
0x004014ac in list_sum (head=0x0) at crash.c:13
13	    while (head->next != NULL || head->value != 0) {
```

gdb перехватил сигнал до того, как программа завершилась, и показал место: функция `list_sum`, строка 13, аргумент `head=0x0`. Программа ещё «жива» — можно смотреть всё, что было в памяти в момент ошибки.

## Кто вызвал: backtrace

```text
(gdb) backtrace
#0  0x004014ac in list_sum (head=0x0) at crash.c:13
#1  0x004014ef in total (head=0x61ff08, depth=0) at crash.c:25
#2  0x004014e2 in total (head=0x61ff08, depth=1) at crash.c:23
#3  0x004014e2 in total (head=0x61ff08, depth=2) at crash.c:23
#4  0x00401543 in main () at crash.c:32
```

`backtrace` (коротко `bt`) печатает **стек вызовов**: каждая строка — один **кадр** (frame), то есть один ещё не завершённый вызов функции со своими аргументами и локальными переменными. `#0` — где программа стоит сейчас, `#4` — `main`. Рекурсия видна как три кадра `total` с разными `depth`. Адрес в начале строки — куда вернётся управление в этом кадре. Как кадры лежат в памяти, показано в уроке [Функции Си](#/l/asm-2-2) трека «Ассемблер».

> [!TIP]
> В большой программе стек бывает в сотни кадров. `bt 5` печатает пять верхних, `bt -5` — пять нижних, `bt full` — ещё и локальные переменные каждого кадра.

## Перейти в другой кадр

`print` и `info locals` работают в **выбранном** кадре. Сменить его можно командами `frame N`, `up` (к вызывающему) и `down` (к вызванному):

```text
(gdb) frame 1
#1  0x004014ef in total (head=0x61ff08, depth=0) at crash.c:25
25	    return list_sum(head);
(gdb) info args
head = 0x61ff08
depth = 0
(gdb) up
#2  0x004014e2 in total (head=0x61ff08, depth=1) at crash.c:23
23	        return total(head, depth - 1);
(gdb) print *head
$1 = {value = 1, next = 0x61ff10}
(gdb) print *head->next
$2 = {value = 2, next = 0x61ff18}
(gdb) print *head->next->next
$3 = {value = 3, next = 0x0}
(gdb) print head->next->next->next
$4 = (struct node *) 0x0
```

Вызывающим `list_sum` получила правильный список `1 → 2 → 3`, последний узел кончается `NULL`. Значит, ошибка не в данных, а в самой `list_sum`. Вернёмся туда:

```text
(gdb) frame 0
#0  0x004014ac in list_sum (head=0x0) at crash.c:13
13	    while (head->next != NULL || head->value != 0) {
(gdb) print head
$5 = (const struct node *) 0x0
(gdb) info locals
sum = 6
```

Сумма `6` уже посчитана — все три узла пройдены. После третьего узла `head` стал `NULL`, а условие цикла всё равно читает `head->next`. Условие проверяет не то: нужно `while (head != NULL)`. Это упражнение T3-3.

## Метод: от падения назад

Место падения редко совпадает с местом ошибки. Падает тот, кто **воспользовался** плохим значением, а испортил его кто-то раньше. Порядок работы:

1. `run` до падения, `bt` — вся цепочка вызовов.
2. В кадре `#0` — `print` всех указателей и индексов в упавшей строке: какой из них плохой.
3. `up` по кадрам, пока плохое значение не превратится в хорошее. Ошибка — между этими двумя кадрами.
4. Поставить точку останова туда, перезапустить (`run` ещё раз) и пройти это место по шагам.

## Бесконечная рекурсия

Если у рекурсии нет рабочего выхода, каждый вызов добавляет кадр, пока стек не кончится. В Windows стек основного потока по умолчанию — 1 МБ; программа падает с `0xC00000FD` (`STATUS_STACK_OVERFLOW`), а `bt` в gdb показывает десятки тысяч одинаковых кадров. Смотреть стоит на **аргументы** соседних кадров: если они не меняются или ходят по кругу, база рекурсии никогда не наступит. Учебная машина останавливает такую программу раньше, на 5000 вложенных вызовах, с ошибкой `stack overflow: recursion is too deep (over 5000 calls)` — её вы увидите в упражнении T3-4.

```quiz
? Что показывает `backtrace`?
+ цепочку ещё не завершённых вызовов, от текущей функции до main
- все функции, которые программа вызывала
- историю выполненных строк
- список точек останова

? Программа упала в `#0 strlen`, а `#1 print_name (name=0x0)`. Где, скорее всего, ошибка?
+ в том, кто передал print_name нулевой указатель, — надо идти выше по стеку
- в strlen: библиотечная функция с ошибкой
- в gdb

? Что делает команда `up`?
+ выбирает кадр вызывающей функции, чтобы смотреть её переменные
- выполняет программу до возврата из функции
- поднимается на строку выше в исходнике

? Код возврата `0xC0000005` в Windows означает…
+ обращение к памяти, которая программе не принадлежит
- переполнение стека
- деление на ноль
```

## Упражнения

````task
id: tool-ex-3-3
title: Упражнение T3-3. Сумма списка
---
Программа читает целые числа, строит из них связный список (в порядке ввода) и печатает его сумму и длину: `sum S, length N`. Функция `list_sum` из урока падает на последнем узле, а на пустом списке — сразу. Исправьте `list_sum` и `list_length` так, чтобы они работали для любого списка, в том числе пустого (`sum 0, length 0`).

Узлы лежат в массиве `pool` — динамическая память здесь не нужна.
---starter
#include <stdio.h>

#define MAX_NODES 32

struct node {
    int value;
    struct node *next;
};

static struct node pool[MAX_NODES];

static int list_sum(const struct node *head)
{
    int sum = 0;

    while (head->next != NULL || head->value != 0) {
        sum += head->value;
        head = head->next;
    }
    return sum;
}

static int list_length(const struct node *head)
{
    int n = 1;

    while (head->next != NULL) {
        n++;
        head = head->next;
    }
    return n;
}

int main(void)
{
    struct node *head = NULL, **tail = &head;
    int n = 0, value;

    while (n < MAX_NODES && scanf("%d", &value) == 1) {
        pool[n].value = value;
        pool[n].next = NULL;
        *tail = &pool[n];               /* append at the end */
        tail = &pool[n].next;
        n++;
    }
    printf("sum %d, length %d\n", list_sum(head), list_length(head));
    return 0;
}
---solution
#include <stdio.h>

#define MAX_NODES 32

struct node {
    int value;
    struct node *next;
};

static struct node pool[MAX_NODES];

static int list_sum(const struct node *head)
{
    int sum = 0;

    while (head != NULL) {
        sum += head->value;
        head = head->next;
    }
    return sum;
}

static int list_length(const struct node *head)
{
    int n = 0;

    while (head != NULL) {
        n++;
        head = head->next;
    }
    return n;
}

int main(void)
{
    struct node *head = NULL, **tail = &head;
    int n = 0, value;

    while (n < MAX_NODES && scanf("%d", &value) == 1) {
        pool[n].value = value;
        pool[n].next = NULL;
        *tail = &pool[n];               /* append at the end */
        tail = &pool[n].next;
        n++;
    }
    printf("sum %d, length %d\n", list_sum(head), list_length(head));
    return 0;
}
---tests
stdin: 1 2 3
stdout:
sum 6, length 3
===
stdin: 
stdout:
sum 0, length 0
===
stdin: 5 0 -5 0
stdout:
sum 0, length 4
===
stdin: 42
stdout:
sum 42, length 1
---hint
Обе функции должны проверять сам указатель, а не его поля: цикл идёт, пока `head != NULL`. Тогда пустой список (`head == NULL`) даёт ноль итераций. Третий тест ловит ещё одну ошибку условия из урока: нулевое значение в середине списка.
````

````task
id: tool-ex-3-4
title: Упражнение T3-4. Поиск, который не кончается
---
Рекурсивный двоичный поиск в отсортированном массиве. Программа читает искомые числа и для каждого печатает `X at I` или `X not found`. Для чисел, которые в массиве есть, всё работает, а на отсутствующих рекурсия не заканчивается — в браузере машина остановит её, в настоящей программе кончится стек.

Запустите заготовку с отладчиком на числе, которого нет, сделайте несколько шагов **Step** внутрь `find` и посмотрите, как меняются `lo` и `hi`. Исправьте `find`.
---starter
#include <stdio.h>

static const int data[] = {2, 3, 5, 8, 13, 21, 34, 55};
#define COUNT ((int)(sizeof data / sizeof data[0]))

/* Index of key in data[lo..hi], or -1. */
static int find(int key, int lo, int hi)
{
    int mid = lo + (hi - lo) / 2;

    if (data[mid] == key) {
        return mid;
    }
    if (key < data[mid]) {
        return find(key, lo, mid);
    }
    return find(key, mid, hi);
}

int main(void)
{
    int key;

    while (scanf("%d", &key) == 1) {
        int i = find(key, 0, COUNT - 1);

        if (i >= 0) {
            printf("%d at %d\n", key, i);
        } else {
            printf("%d not found\n", key);
        }
    }
    return 0;
}
---solution
#include <stdio.h>

static const int data[] = {2, 3, 5, 8, 13, 21, 34, 55};
#define COUNT ((int)(sizeof data / sizeof data[0]))

/* Index of key in data[lo..hi], or -1. */
static int find(int key, int lo, int hi)
{
    int mid;

    if (lo > hi) {                      /* the range is empty: not found */
        return -1;
    }
    mid = lo + (hi - lo) / 2;
    if (data[mid] == key) {
        return mid;
    }
    if (key < data[mid]) {
        return find(key, lo, mid - 1);
    }
    return find(key, mid + 1, hi);
}

int main(void)
{
    int key;

    while (scanf("%d", &key) == 1) {
        int i = find(key, 0, COUNT - 1);

        if (i >= 0) {
            printf("%d at %d\n", key, i);
        } else {
            printf("%d not found\n", key);
        }
    }
    return 0;
}
---tests
stdin: 2 13 55
stdout:
2 at 0
13 at 4
55 at 7
===
stdin: 1 4 56 21
stdout:
1 not found
4 not found
56 not found
21 at 5
===
stdin: 34 8 9
stdout:
34 at 6
8 at 3
9 not found
---hint
Отладчик показывает: на отсутствующем числе вызовы идут с одними и теми же `lo` и `hi` (для 4: `find(4, 1, 3)` → `find(4, 1, 2)` → `find(4, 1, 2)` → …). Нужны две вещи: база «диапазон пуст» (`lo > hi` → −1) и сужение диапазона без `mid`: `mid - 1` и `mid + 1` — элемент `mid` уже проверен.
````
