---
id: asm-2-1
title: Переменные и выражения Си
summary: Как смотреть ассемблерный код своей программы, глобальные и локальные переменные, промежуточные результаты, типы и выбор команд, преобразования, указатели, деление на константу, что такое «инструкция Си» для процессора.
sources: Падарян, лекции 3 и 6; Yurichev «Understanding Assembly Language», «Returning Values», «global vs. local variables», «Division using multiplication»; Zhirkov «Low-Level Programming», гл. 14
---

## Как увидеть код

Слева — программа на Си, её можно править; справа — то, что получил компилятор. Над командами стоит строка, из которой они получились.

```c2asm
int counter = 10;

int main(void)
{
    int x = 5;

    x = x + 3;
    counter = counter + x;
    return counter;
}
```

**Open in Emulator** откроет программу на вкладке Emulator, где её можно выполнить по командам. В выпадающем списке — встроенный компилятор учебника и настоящий gcc с разной оптимизацией. На своём компьютере то же самое даёт команда

```text
gcc -S -masm=intel -O0 program.c
```

Найдите в листинге:

- `counter` — **глобальная**: у неё постоянный адрес, `_counter`;
- `x` — **локальная**: она в кадре, `[ebp-4]`, имени у неё больше нет;
- пролог и эпилог функции;
- `return` — значение в `eax`.

## Одна инструкция — несколько команд

`x = x + 3` для процессора — три действия: прочитать, прибавить, записать. Без оптимизации компилятор делает их буквально, даже если соседние строки работают с той же переменной.

```c2asm compiler="0"
int f(int a, int b, int c)
{
    return (a + b) * (a - c) + 1;
}

int main(void)
{
    return f(5, 3, 2);
}
```

Промежуточным результатам тоже нужно место: регистр или временная ячейка. Порядок вычисления `a + b` и `a - c` компилятор выбирает **сам** — поэтому в Си нельзя рассчитывать на порядок побочных эффектов.

Прерывание может прийти **между** командами одной инструкции Си. Отсюда «потерянные обновления» из урока [Общие данные и критические секции](#/l/emb-2-4): `counter++` — не одно действие.

## Тип выбирает команду

```c2asm compiler="1"
int s_div(int a)            { return a / 4; }
unsigned u_div(unsigned a)  { return a / 4; }
int s_shift(int a)          { return a >> 2; }
unsigned u_shift(unsigned a) { return a >> 2; }
int s_char(signed char c)   { return c; }
int u_char(unsigned char c) { return c; }
int less(int a, int b)      { return a < b; }
int below(unsigned a, unsigned b) { return a < b; }

int main(void)
{
    return s_div(9) + u_div(9) + s_shift(9) + u_shift(9) + s_char(1) + u_char(1) + less(1, 2) + below(1, 2);
}
```

Биты одинаковые — команды разные:

| В Си | Знаковое | Беззнаковое |
|---|---|---|
| `/ 4` | сдвиг с поправкой для отрицательных | `shr` |
| `>> 2` | `sar` | `shr` |
| расширение `char` | `movsx` | `movzx` |
| `<` | `setl` | `setb` |

Посмотрите на `s_div`: простой `sar` округлял бы `-9 / 4` вниз, до −3, а Си требует к нулю, −2. Поэтому к отрицательным сначала прибавляется 3.

## Деление на константу

```c2asm compiler="2"
unsigned tenth(unsigned x)
{
    return x / 10;
}

int main(void)
{
    return (int)tenth(1234);
}
```

Команды `div` нет: вместо неё умножение на «волшебное» число и сдвиг. 0xCCCCCCCD — это 2³⁵ / 10, округлённое вверх. Компилятор знает такой множитель для любой константы. Для переменного делителя этого сделать нельзя, и остаётся медленное деление.

## Указатели

```c2asm
int main(void)
{
    int x = 7;
    int *p = &x;

    *p = *p + 1;
    return x;
}
```

- `&x` — команда `lea`: адрес вычисляется;
- `p` — обычная 4-байтная переменная;
- `*p` — сначала прочитать `p` в регистр, потом обратиться по адресу в нём.

Никакой «ссылки» внутри нет: указатель — это число.

## long long

```c2asm
long sum(long a, long b)
{
    return a + b;
}

int main(void)
{
    return (int)sum(40, 2);
}
```

В 32-битном коде `long` — те же 32 бита. Замените `long` на `long long` и выберите gcc: появится пара `add`/`adc`. (Встроенный компилятор `long long` не умеет.)

```quiz
? Где живёт локальная переменная без оптимизации?
+ в кадре стека, по адресу относительно `ebp`
- в секции `.data`
- в регистре всегда

? Какая команда берёт адрес переменной (`&x`)?
= lea

? Почему `counter++` — не одно действие?
+ это чтение, сложение и запись
- `++` вызывает функцию
- так решил компилятор учебника

? Чем `unsigned` x >> 2 отличается от `int` x >> 2 в ассемблере?
+ `shr` вместо `sar`
- ничем
- `shl` вместо `sar`

? Чем компилятор заменяет деление на 10?
+ умножением и сдвигом
- циклом вычитаний
- таблицей
```

## Упражнения

````task
id: asm-ex-2-1
title: Упражнение A2-1. Переведите выражение
lang: mix
---
Напишите на ассемблере функцию `_compute`, которая делает то же, что

```c
int compute(int a, int b) { return a * 5 - b / 8 + 3; }
```

Деление — знаковое, с округлением к нулю: для отрицательного `b` результат должен совпасть с Си. Команда `idiv` запрещена: используйте `sar` с поправкой (к отрицательному числу сначала прибавить 7).
---starter
//// main.c
#include <stdio.h>

int compute(int a, int b);

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d\n", compute(a, b));
    }
    return 0;
}
//// compute.s
        .globl  _compute
_compute:
        ret
---solution
//// main.c
#include <stdio.h>

int compute(int a, int b);

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d\n", compute(a, b));
    }
    return 0;
}
//// compute.s
        .globl  _compute
_compute:
        mov     eax, DWORD PTR [esp+4]
        lea     eax, [eax+eax*4+3]      ; a * 5 + 3
        mov     ecx, DWORD PTR [esp+8]
        test    ecx, ecx
        jns     positive
        add     ecx, 7
positive:
        sar     ecx, 3                  ; b / 8
        sub     eax, ecx
        ret
---rules
forbid /\bidiv\b|\bdiv\b/ Деление не используется.
require /\bsar\b/ Используется `sar`.
---tests
stdin: 2 16\n1 -16\n0 -9
stdout:
11
10
4
===
stdin: 10 7\n10 -7\n-4 100
stdout:
53
53
-29
---hint
`a * 5 + 3` вычисляет одна команда `lea`. Отрицательность после `test ecx, ecx` видна по `SF`: переход `jns` — «не отрицательное».
````

````task
id: asm-ex-2-2
title: Упражнение A2-2. Обратный перевод
---
Прочитайте ассемблерный код и напишите функцию `f` на Си, которая делает **то же самое**:

```text
_f:
        mov     eax, DWORD PTR [esp+4]
        mov     edx, DWORD PTR [esp+8]
        xor     ecx, ecx
again:
        test    edx, edx
        je      done
        test    dl, 1
        je      skip
        add     ecx, eax
skip:
        add     eax, eax
        shr     edx, 1
        jmp     again
done:
        mov     eax, ecx
        ret
```

Оба аргумента беззнаковые. Напишите цикл, а не одно выражение: операция `*` запрещена.
---starter
#include <stdio.h>

unsigned f(unsigned a, unsigned b)
{
    return 0;
}

int main(void)
{
    unsigned a, b;

    while (scanf("%u %u", &a, &b) == 2) {
        printf("%u\n", f(a, b));
    }
    return 0;
}
---solution
#include <stdio.h>

unsigned f(unsigned a, unsigned b)
{
    unsigned result = 0;

    while (b != 0) {
        if (b & 1u) {
            result += a;
        }
        a += a;
        b >>= 1;
    }
    return result;
}

int main(void)
{
    unsigned a, b;

    while (scanf("%u %u", &a, &b) == 2) {
        printf("%u\n", f(a, b));
    }
    return 0;
}
---rules
require /\bwhile\b|\bfor\b/ В функции есть цикл.
forbid /[\w)]\s*\*\s*[\w(]/ Умножение не используется.
---tests
stdin: 6 7\n0 5\n5 0
stdout:
42
0
0
===
stdin: 65537 65535\n4294967295 3
stdout:
4294967295
4294967293
---hint
`ecx` — накопитель, `eax` и `edx` — аргументы. `test dl, 1` проверяет младший бит.
````
