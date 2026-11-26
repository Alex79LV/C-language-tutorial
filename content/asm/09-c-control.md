---
id: asm-2-3
title: Управление, массивы и структуры Си
summary: Как выглядят if, циклы и switch, таблица переходов, короткое вычисление условий, индекс и указатель, двумерный массив, поля структур и заполнители, строки, битовые операции.
sources: Падарян, лекция 7; Yurichev, «Conditional jumps», «switch()/case/default», «Loops», «Arrays», «Structures»; Irvine, гл. 6.4
---

## if и &&

```c2asm
int check(int a, int b)
{
    if (a > 0 && b != 7) {
        return 1;
    }
    return 0;
}

int main(void)
{
    return check(3, 5);
}
```

Два перехода с **обратными** условиями на одну метку. Если `a <= 0`, до `b` дело не доходит — «ленивость» `&&` видна прямо в коде. Замените `&&` на `&` — обе части будут вычислены всегда.

## Циклы

```c2asm
int sum_for(int n)
{
    int s = 0;

    for (int i = 0; i < n; i++) {
        s += i;
    }
    return s;
}

int sum_while(int n)
{
    int s = 0, i = 0;

    while (i < n) {
        s += i;
        i++;
    }
    return s;
}

int main(void)
{
    return sum_for(10) + sum_while(10);
}
```

Код `for` и `while` одинаков: это одна конструкция, записанная по-разному. `continue` — переход к шагу, `break` — переход за цикл.

## switch

```c2asm compiler="1"
int price(int kind)
{
    switch (kind) {
    case 0: return 100;
    case 1: return 250;
    case 2: return 75;
    case 3: return 300;
    case 4: return 120;
    case 5: return 90;
    default: return 0;
    }
}

int main(void)
{
    return price(3);
}
```

Если значений много и они идут подряд, компилятор строит **таблицу переходов** или таблицу ответов: номер становится индексом, а все проверки — одним сравнением. Если значения разбросаны (1, 100, 5000), получится цепочка сравнений. Поэтому `switch` быстрее длинной цепочки `if`, когда значения плотные.

Одно сравнение проверяет **обе** границы: `ja` для беззнакового — отрицательное число становится огромным и тоже уходит в `default`.

## Массив: индекс и указатель

```c2asm compiler="1"
int by_index(const int *a, int n)
{
    int s = 0;

    for (int i = 0; i < n; i++) {
        s += a[i];
    }
    return s;
}

int by_pointer(const int *a, int n)
{
    int s = 0;

    for (const int *p = a; p < a + n; p++) {
        s += *p;
    }
    return s;
}

int main(void)
{
    int v[3] = { 1, 2, 3 };

    return by_index(v, 3) + by_pointer(v, 3);
}
```

С оптимизацией разницы почти нет: компилятор сам выбирает, как удобнее. Пишите так, как понятнее человеку.

Проверки границ нет **нигде**: `a[100]` — просто другой адрес.

## Двумерный массив

```c2asm
int table[3][4];

int get(int row, int col)
{
    return table[row][col];
}

int main(void)
{
    table[2][3] = 42;
    return get(2, 3);
}
```

Адрес элемента: `table + (row * 4 + col) * 4`. Множитель — **длина строки**: вот почему её нужно знать в объявлении параметра `int m[][4]`, а число строк — не нужно.

## Структура

```c2asm
struct record {
    char kind;
    int value;
    short level;
};

struct record r[2];

int total(const struct record *p)
{
    return p->kind + p->value + p->level;
}

int main(void)
{
    r[1].value = 5;
    return total(&r[1]) + (int)sizeof(struct record);
}
```

Поле — это смещение: 0, 4 и 8. Между `kind` и `value` три пустых байта — `int` выровнен на 4. Размер 12, а не 7. Имён полей в коде не осталось; если изменить порядок полей и пересобрать **не все** файлы, программа будет читать чужие данные.

## Строки

```c2asm
#include <string.h>

int length(const char *s)
{
    int n = 0;

    while (*s++ != '\0') {
        n++;
    }
    return n;
}

int main(void)
{
    char local[] = "abc";
    const char *literal = "abc";

    return length(local) + length(literal);
}
```

`local` — массив: его байты **копируются** в кадр при каждом входе. `literal` — только адрес; сам текст лежит в секции констант. Поэтому `literal[0] = 'x'` в настоящей программе — ошибка доступа: секция защищена от записи.

## Биты

```c2asm compiler="1"
unsigned set_bit(unsigned x, int n)   { return x | (1u << n); }
unsigned clear_bit(unsigned x, int n) { return x & ~(1u << n); }
int test_bit(unsigned x, int n)       { return (x >> n) & 1u; }

int main(void)
{
    return (int)(set_bit(0, 3) + clear_bit(0xFF, 0)) + test_bit(8, 3);
}
```

Каждая операция с маской — одна-две команды. Количество сдвигов приходит через `cl`.

```quiz
? Чем код `for` отличается от кода `while`?
+ ничем
- `for` быстрее
- `for` использует команду `loop`

? Что такое таблица переходов?
+ массив адресов, выбираемых по значению `switch`
- список меток в исходном тексте
- таблица истинности

? Что нужно знать, чтобы найти `m[i][j]`?
+ длину строки
- число строк
- оба размера

? Какое смещение у `value` в `struct { char kind; int value; }`?
= 4

? Есть ли в машинном коде проверка границ массива?
+ нет
- да
```

## Упражнения

````task
id: asm-ex-2-5
title: Упражнение A2-5. Таблица переходов
lang: mix
---
Напишите на ассемблере функцию `int calc(int op, int a, int b)`: `op` 0 — сложение, 1 — вычитание, 2 — умножение, 3 — меньшее из двух; для других значений — 0. Выберите действие **таблицей адресов** (`.long` с метками) и переходом `jmp DWORD PTR table[...]`; границы проверьте одним беззнаковым сравнением.
---starter
//// main.c
#include <stdio.h>

int calc(int op, int a, int b);

int main(void)
{
    int op, a, b;

    while (scanf("%d %d %d", &op, &a, &b) == 3) {
        printf("%d\n", calc(op, a, b));
    }
    return 0;
}
//// calc.s
        .globl  _calc
_calc:
        ret

        .data
---solution
//// main.c
#include <stdio.h>

int calc(int op, int a, int b);

int main(void)
{
    int op, a, b;

    while (scanf("%d %d %d", &op, &a, &b) == 3) {
        printf("%d\n", calc(op, a, b));
    }
    return 0;
}
//// calc.s
        .globl  _calc
_calc:
        mov     ecx, DWORD PTR [esp+4]
        mov     eax, DWORD PTR [esp+8]
        mov     edx, DWORD PTR [esp+12]
        cmp     ecx, 3
        ja      unknown             ; negative numbers come here too
        jmp     DWORD PTR jumps[ecx*4]
do_add:
        add     eax, edx
        ret
do_sub:
        sub     eax, edx
        ret
do_mul:
        imul    eax, edx
        ret
do_min:
        cmp     eax, edx
        jle     finish
        mov     eax, edx
finish:
        ret
unknown:
        xor     eax, eax
        ret

        .data
jumps:  .long   do_add, do_sub, do_mul, do_min
---rules
require /jmp\s+DWORD\s+PTR/ Переход идёт через таблицу.
require /\bja\b|\bjae\b/ Границы проверяет беззнаковый переход.
---tests
stdin: 0 5 3\n1 5 3\n2 5 3\n3 5 3
stdout:
8
2
15
3
===
stdin: 4 1 1\n-1 9 9\n3 -7 2
stdout:
0
0
-7
---hint
После `cmp ecx, 3` переход `ja` уводит и номера больше 3, и отрицательные.
````

````task
id: asm-ex-2-6
title: Упражнение A2-6. Обход структур
lang: mix
---
Структура и прототип:

```c
struct item { char name[10]; short count; int price; };
long total(const struct item *items, int n);   /* the sum of count * price */
```

Смещения полей определите сами (`short` выровнен на 2, `int` — на 4) и напишите `_total` на ассемблере. `count` — со знаком.
---starter
//// main.c
#include <stdio.h>

struct item {
    char name[10];
    short count;
    int price;
};

long total(const struct item *items, int n);

int main(void)
{
    struct item items[5];
    int n = 0, count;

    while (n < 5 && scanf("%9s %d %d", items[n].name, &count, &items[n].price) == 3) {
        items[n].count = (short)count;
        n++;
    }
    printf("%ld\n", total(items, n));
    return 0;
}
//// total.s
        .globl  _total
_total:
        ret
---solution
//// main.c
#include <stdio.h>

struct item {
    char name[10];
    short count;
    int price;
};

long total(const struct item *items, int n);

int main(void)
{
    struct item items[5];
    int n = 0, count;

    while (n < 5 && scanf("%9s %d %d", items[n].name, &count, &items[n].price) == 3) {
        items[n].count = (short)count;
        n++;
    }
    printf("%ld\n", total(items, n));
    return 0;
}
//// total.s
        .globl  _total
_total:
        push    ebx
        mov     edx, DWORD PTR [esp+8]      ; items
        mov     ecx, DWORD PTR [esp+12]     ; n
        xor     eax, eax
next:
        test    ecx, ecx
        jle     done
        movsx   ebx, WORD PTR [edx+10]      ; count
        imul    ebx, DWORD PTR [edx+12]     ; price
        add     eax, ebx
        add     edx, 16                     ; sizeof(struct item)
        dec     ecx
        jmp     next
done:
        pop     ebx
        ret
---rules
require /\bmovsx\b/ Поле `count` расширяется со знаком.
---tests
stdin: bolt 10 15\nnut 4 8
stdout:
182
===
stdin: refund -2 100\ncar 1 5000\npen 30000 2
stdout:
64800
===
stdin: 
stdout:
0
---hint
`name` — 0, `count` — 10, `price` — 12, размер — 16. После `push ebx` аргументы сдвигаются на 4 байта.
````
