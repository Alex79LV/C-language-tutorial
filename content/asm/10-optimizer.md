---
id: asm-2-4
title: Что делает оптимизатор
summary: Уровни -O0, -O1, -O2 и -Os, свёртка констант и удаление лишнего, регистры вместо памяти, встраивание, вынос из цикла, неопределённое поведение в листинге, volatile, почему отладчик «прыгает», как помочь компилятору.
sources: Yurichev «Understanding Assembly Language», «Replacing arithmetic instructions to other ones», «Loops: several iterators»; Zhirkov «Low-Level Programming», гл. 16; Gustedt «Modern C», гл. 16
---

## Уровни

| Ключ | Что делает |
|---|---|
| `-O0` | ничего: каждая строка Си — отдельно, удобно отлаживать |
| `-O1` | простые улучшения |
| `-O2` | почти все, обычный выбор для готовой программы |
| `-Os` | как можно меньше кода, выбор для микроконтроллеров |

Правило одно, «как если бы»: видимое поведение программы не меняется. **Всё остальное** компилятор вправе переделать.

> [!NOTE]
> Примеры этого урока показывает gcc. Без запущенного сервера учебника (`python server.py`) доступен только встроенный компилятор, а он не оптимизирует.

## Лишнее исчезает

```c2asm compiler="2"
int f(void)
{
    int seconds = 60 * 60 * 24;
    int unused = seconds * 7;

    if (seconds < 0) {
        return -1;
    }
    return seconds + 1;
}

int main(void)
{
    return f();
}
```

Осталось одно число. Выражения из констант считаются при компиляции, неиспользуемые переменные и недостижимые ветки выбрасываются. Поэтому `60 * 60 * 24` в исходном тексте ничего не стоит — пишите понятно.

## Регистры вместо памяти

Сравните `-O0` и `-O2`:

```c2asm compiler="0"
int sum(const int *a, int n)
{
    int s = 0;

    for (int i = 0; i < n; i++) {
        s += a[i] * 3;
    }
    return s;
}

int main(void)
{
    int v[4] = { 1, 2, 3, 4 };

    return sum(v, 4);
}
```

При `-O0` каждая переменная живёт в кадре и перечитывается. При `-O2` всё в регистрах, `* 3` стало `lea`, а цикл идёт по указателю. Ускорение — в несколько раз, исходный текст тот же.

## Встраивание и вынос из цикла

```c2asm compiler="2"
static int scale(int x, int k)
{
    return x * k + k / 2;
}

int total(const int *a, int n, int k)
{
    int s = 0;

    for (int i = 0; i < n; i++) {
        s += scale(a[i], k);
    }
    return s;
}

int main(void)
{
    int v[3] = { 1, 2, 3 };

    return total(v, 3, 10);
}
```

Вызова нет, а `k / 2` посчитано **один раз до цикла**: оно от `i` не зависит. Вручную выносить такие выражения не нужно.

## Неопределённое поведение в листинге

```c2asm compiler="2"
int always(int x)
{
    return x + 1 > x;
}

int checked(int *p)
{
    int v = *p;

    if (p == 0) {
        return -1;
    }
    return v;
}

int main(void)
{
    int a = 5;

    return always(a) + checked(&a);
}
```

`always` просто возвращает 1: переполнения `int` «не бывает». В `checked` проверки нет: указатель уже разыменован, значит, он не `NULL`. Замените `int` на `unsigned` в `always` — сравнение вернётся, потому что для беззнаковых переполнение определено. Об этом — урок [Неопределённое поведение](#/l/undefined-behavior).

## volatile

```c2asm compiler="2"
int flag;
volatile int ready;

int wait_plain(void)
{
    while (flag == 0) {
    }
    return 1;
}

int wait_volatile(void)
{
    while (ready == 0) {
    }
    return 1;
}

int main(void)
{
    flag = 1;
    ready = 1;
    return wait_plain() + wait_volatile();
}
```

В `wait_plain` переменная читается **один раз**, а дальше — бесконечный цикл без чтения. В `wait_volatile` чтение стоит внутри цикла. Если `flag` меняет прерывание, первая функция зависнет — но только с оптимизацией.

## Пустой цикл

```c2asm compiler="2"
void delay(void)
{
    for (int i = 0; i < 100000; i++) {
    }
}

int main(void)
{
    delay();
    return 0;
}
```

Цикла нет: он ничего не делает. Задержки пустым циклом — ошибка, для времени есть таймеры.

## Отладка оптимизированного кода

При `-O2` строки перемешаны, переменные живут в регистрах или исчезли, функции встроены. Отладчик «прыгает» и пишет `optimized out`. Поэтому отлаживают с `-O0 -g` (или `-Og`), а **проверяют** обязательно и с `-O2`: часть ошибок видна только там.

## Как помочь

- `static` функции — компилятор видит все вызовы;
- `const` и `restrict` — обещания, на которые можно опереться;
- локальная копия вместо глобальной переменной в цикле;
- `unsigned` для степеней двойки и масок;
- не хитрить: `x * 8` и `x << 3` дают одинаковый код.

И главное: **сначала измерить**. Девять десятых времени программа проводит в одной десятой кода.

> [!EMBEDDED]
> Для микроконтроллеров обычно берут `-Os`: флеш-память дорога. Размер секций показывает `arm-none-eabi-size`, карту — ключ `-Wl,-Map`. Подробнее — [Эффективный код](#/l/emb-2-5).

```quiz
? Какой уровень уменьшает размер кода?
= -Os

? Что станет с `60 * 60 * 24` при компиляции?
+ одно готовое число
- три умножения
- вызов функции

? Почему при `-O2` исчезла проверка `p == 0` после `*p`?
+ указатель уже разыменован, значит, компилятор считает его ненулевым
- `-O2` удаляет все проверки
- это ошибка gcc

? Что меняет `volatile`?
+ каждое чтение и каждая запись выполняются
- переменная попадает в регистр
- цикл становится быстрее

? С каким ключом удобнее отлаживать?
= -O0
= -Og
```

## Упражнения

````task
id: asm-ex-2-7
title: Упражнение A2-7. Лучше, чем -O0
lang: mix
---
Напишите на ассемблере `int max_of(const int *a, int n)` (`n` ≥ 1) так, как это сделал бы оптимизатор: **в цикле** ровно одно обращение к памяти на элемент, локальных переменных в стеке нет, регистр `ebp` не используется.
---starter
//// main.c
#include <stdio.h>

int max_of(const int *a, int n);

int main(void)
{
    int a[50], n = 0;

    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    if (n > 0) {
        printf("%d\n", max_of(a, n));
    }
    return 0;
}
//// max.s
        .globl  _max_of
_max_of:
        ret
---solution
//// main.c
#include <stdio.h>

int max_of(const int *a, int n);

int main(void)
{
    int a[50], n = 0;

    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    if (n > 0) {
        printf("%d\n", max_of(a, n));
    }
    return 0;
}
//// max.s
        .globl  _max_of
_max_of:
        push    ebx
        mov     edx, DWORD PTR [esp+8]
        mov     ecx, DWORD PTR [esp+12]
        mov     eax, DWORD PTR [edx]
next:
        dec     ecx
        jz      done
        add     edx, 4
        mov     ebx, DWORD PTR [edx]
        cmp     ebx, eax
        jle     next
        mov     eax, ebx
        jmp     next
done:
        pop     ebx
        ret
---rules
forbid /\bebp\b/ Регистр `ebp` не используется.
forbid /sub\s+esp/ Локальных переменных в стеке нет.
---tests
stdin: 3 9 4
stdout:
9
===
stdin: -7
stdout:
-7
===
stdin: 5 4 3 2 1
stdout:
5
===
stdin: -3 -2 -10 -2
stdout:
-2
---hint
Текущий элемент читайте в регистр один раз, сравнивайте и копируйте уже регистр.
````

````task
id: asm-ex-2-8
title: Упражнение A2-8. Деление умножением
lang: mix
---
Напишите `unsigned div10(unsigned x)` без команд деления: `x / 10 = (x * 0xCCCCCCCD) >> 35`. Команда `mul` даёт 64-битное произведение в `edx:eax`: сдвиг на 32 — это просто взять `edx`, остаётся сдвинуть его ещё на 3. И `unsigned mod10(unsigned x)`, которая вызывает `_div10` и вычисляет остаток `x - 10 * q`.
---starter
//// main.c
#include <stdio.h>

unsigned div10(unsigned x);
unsigned mod10(unsigned x);

int main(void)
{
    unsigned x;

    while (scanf("%u", &x) == 1) {
        printf("%u %u\n", div10(x), mod10(x));
    }
    return 0;
}
//// div10.s
        .globl  _div10, _mod10
_div10:
        ret
_mod10:
        ret
---solution
//// main.c
#include <stdio.h>

unsigned div10(unsigned x);
unsigned mod10(unsigned x);

int main(void)
{
    unsigned x;

    while (scanf("%u", &x) == 1) {
        printf("%u %u\n", div10(x), mod10(x));
    }
    return 0;
}
//// div10.s
        .globl  _div10, _mod10
_div10:
        mov     eax, 0xCCCCCCCD
        mul     DWORD PTR [esp+4]
        mov     eax, edx
        shr     eax, 3
        ret
_mod10:
        push    DWORD PTR [esp+4]
        call    _div10
        add     esp, 4
        lea     edx, [eax+eax*4]        ; 5 * q
        add     edx, edx                ; 10 * q
        mov     eax, DWORD PTR [esp+4]
        sub     eax, edx
        ret
---rules
forbid /\bi?div\b/ Команд деления нет.
require /call\s+_div10/ `_mod10` вызывает `_div10`.
---tests
stdin: 0 9 10 99 12345
stdout:
0 0
0 9
1 0
9 9
1234 5
===
stdin: 4294967295 4294967290 1000000000
stdout:
429496729 5
429496729 0
100000000 0
---hint
`mul` с операндом в памяти: `mul DWORD PTR [esp+4]`, второй множитель — в `eax`.
````
