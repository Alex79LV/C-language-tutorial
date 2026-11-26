---
id: asm-2-2
title: Функции Си
summary: Вызов и кадр в листинге компилятора, порядок аргументов, указатели-параметры, передача и возврат структур, рекурсия, вызов по указателю, static и inline, вариативные функции.
sources: Падарян, лекция 5; Yurichev, «Function prologue and epilogue», «printf() with several arguments», «Pointers to functions»; Irvine, гл. 8; Zhirkov, гл. 14
---

## Вызов

```c2asm
#include <stdio.h>

int area(int width, int height)
{
    int result = width * height;

    return result;
}

int main(void)
{
    printf("%d\n", area(3, 4));
    return 0;
}
```

Найдите знакомое:

- аргументы кладутся справа налево: сначала 4, потом 3;
- внутри `width` — `[ebp+8]`, `height` — `[ebp+12]`, `result` — `[ebp-4]`;
- результат `area` из `eax` сразу становится аргументом `printf`;
- `add esp, 8` убирает аргументы.

Откройте программу в эмуляторе и пройдите вызов: вкладка **Stack** подписывает аргументы, адрес возврата и сохранённый `ebp`.

## Аргумент — копия

```c2asm
void set_value(int x)  { x = 100; }
void set_by_ptr(int *p) { *p = 100; }

int main(void)
{
    int a = 1;

    set_value(a);
    set_by_ptr(&a);
    return a;
}
```

`set_value` меняет ячейку **своего** аргумента `[ebp+8]` — копию. `set_by_ptr` получает адрес (его вычислил `lea`) и пишет по нему. Вот и вся разница между «по значению» и «по адресу».

## Структура

```c2asm
struct point { int x, y; };

struct point make(int x, int y)
{
    struct point p = { x, y };

    return p;
}

int sum(struct point p)
{
    return p.x + p.y;
}

int main(void)
{
    return sum(make(3, 4));
}
```

Структуру копируют в стек **целиком**, поле за полем, а для возврата вызывающий передаёт **скрытый адрес**, куда положить результат. (Маленькие структуры, до 8 байтов, gcc под Windows возвращает в `edx:eax` — сравните со встроенным компилятором.) Поэтому большие структуры передают указателем: `const struct point *p`.

## Указатель на функцию

```c2asm
int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }

int apply(int (*op)(int, int), int a, int b)
{
    return op(a, b);
}

int main(void)
{
    return apply(add, 5, 3) + apply(sub, 5, 3);
}
```

Имя функции — это адрес: `OFFSET FLAT:_add`. Вызов через указатель — `call` с регистром вместо имени. Так же устроены `qsort` и таблицы команд.

## Рекурсия

```c2asm compiler="0"
int factorial(int n)
{
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main(void)
{
    return factorial(5);
}
```

Каждый вызов — новый кадр: адрес возврата, сохранённый `ebp`, аргумент. Посчитайте, сколько байтов занимает один уровень, — это и есть цена рекурсии в стеке. С `-O2` gcc превращает такую рекурсию в цикл: выберите и сравните.

## Многоточие

```c2asm
#include <stdio.h>

int main(void)
{
    printf("%d %c %d\n", 1, 'x', 2);
    printf("%d\n");
    return 0;
}
```

Для процессора оба вызова одинаково законны. Во втором `printf` прочитает со стека то, что там окажется. Вот почему число и типы аргументов обязаны совпасть с форматом: проверить это при выполнении некому.

## static и inline

```c2asm compiler="2"
static int square(int x)
{
    return x * x;
}

int main(void)
{
    volatile int n = 7;

    return square(n) + square(3);
}
```

С `-O2` вызовов нет: тело встроено, а `square(3)` посчитано при компиляции. Отдельная копия `square` тоже исчезла — она `static`, и больше никому не нужна. Уберите `static` — появится.

## Другие соглашения

cdecl — не единственное. В 64-битных программах первые аргументы передаются **в регистрах** (`rcx`, `rdx`, `r8`, `r9` в Windows, `rdi`, `rsi`, `rdx`… в Linux), на ARM — в `r0`–`r3`. Правила для каждой платформы записаны в документе **ABI**. Благодаря ему код разных компиляторов может вызывать друг друга.

```quiz
? Что кладётся в стек первым при вызове `f(1, 2)`?
= 2

? Что видит функция, получившая `int x`?
+ копию в своём кадре
- переменную вызывающего
- адрес переменной

? Как возвращается большая структура?
+ по скрытому адресу, который передал вызывающий
- в нескольких регистрах всегда
- через глобальную переменную

? Почему `printf("%d\n")` собирается?
+ проверить аргументы при выполнении некому, а компилятор только предупреждает
- `printf` подставляет 0
- это ошибка компиляции

? Во что превращается имя функции без скобок?
+ в её адрес
- в её результат
- в копию кода
```

## Упражнения

````task
id: asm-ex-2-3
title: Упражнение A2-3. Кадр своими руками
lang: mix
---
Напишите на ассемблере функцию

```c
int clamp_add(int a, int b, int limit);
```

Она вычисляет `a + b` и, если сумма больше `limit`, возвращает `limit`, а если меньше `-limit` — `-limit`. Сделайте полный кадр: пролог с `ebp`, локальная переменная для суммы в `[ebp-4]`, эпилог.
---starter
//// main.c
#include <stdio.h>

int clamp_add(int a, int b, int limit);

int main(void)
{
    int a, b, limit;

    while (scanf("%d %d %d", &a, &b, &limit) == 3) {
        printf("%d\n", clamp_add(a, b, limit));
    }
    return 0;
}
//// clamp.s
        .globl  _clamp_add
_clamp_add:
        ret
---solution
//// main.c
#include <stdio.h>

int clamp_add(int a, int b, int limit);

int main(void)
{
    int a, b, limit;

    while (scanf("%d %d %d", &a, &b, &limit) == 3) {
        printf("%d\n", clamp_add(a, b, limit));
    }
    return 0;
}
//// clamp.s
        .globl  _clamp_add
_clamp_add:
        push    ebp
        mov     ebp, esp
        sub     esp, 4
        mov     eax, DWORD PTR [ebp+8]
        add     eax, DWORD PTR [ebp+12]
        mov     DWORD PTR [ebp-4], eax
        mov     eax, DWORD PTR [ebp+16]     ; limit
        cmp     DWORD PTR [ebp-4], eax
        jg      done
        neg     eax                         ; -limit
        cmp     DWORD PTR [ebp-4], eax
        jl      done
        mov     eax, DWORD PTR [ebp-4]
done:
        leave
        ret
---rules
require /push\s+ebp\s+mov\s+ebp\s*,\s*esp/ Есть пролог.
require /\[ebp-4\]/ Сумма хранится в локальной переменной.
require /\bleave\b|mov\s+esp\s*,\s*ebp/ Есть эпилог.
---tests
stdin: 3 4 10\n30 4 10\n-30 4 10
stdout:
7
10
-10
===
stdin: 5 5 10\n-5 -5 10\n0 0 0
stdout:
10
-10
0
---hint
Аргументы: `[ebp+8]`, `[ebp+12]`, `[ebp+16]`. Сумму сравнивайте сначала с `limit`, потом с `-limit`.
````

````task
id: asm-ex-2-4
title: Упражнение A2-4. Обратный вызов
lang: mix
---
Напишите на ассемблере функцию, которая вызывает переданную ей функцию для каждого элемента массива и возвращает сумму результатов:

```c
int sum_mapped(const int *a, int n, int (*f)(int));
```

Помните: вызов `f` может испортить `eax`, `ecx` и `edx`, поэтому счётчик, указатель и сумму держите в `ebx`, `esi`, `edi` — и сохраните их.
---starter
//// main.c
#include <stdio.h>

int sum_mapped(const int *a, int n, int (*f)(int));

static int square(int x)
{
    return x * x;
}

static int half(int x)
{
    return x / 2;
}

int main(void)
{
    int a[10], n = 0;

    while (n < 10 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d %d\n", sum_mapped(a, n, square), sum_mapped(a, n, half));
    return 0;
}
//// map.s
        .globl  _sum_mapped
_sum_mapped:
        ret
---solution
//// main.c
#include <stdio.h>

int sum_mapped(const int *a, int n, int (*f)(int));

static int square(int x)
{
    return x * x;
}

static int half(int x)
{
    return x / 2;
}

int main(void)
{
    int a[10], n = 0;

    while (n < 10 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d %d\n", sum_mapped(a, n, square), sum_mapped(a, n, half));
    return 0;
}
//// map.s
        .globl  _sum_mapped
_sum_mapped:
        push    ebp
        mov     ebp, esp
        push    ebx
        push    esi
        push    edi
        mov     esi, DWORD PTR [ebp+8]      ; the pointer
        mov     ebx, DWORD PTR [ebp+12]     ; how many are left
        xor     edi, edi                    ; the sum
next:
        test    ebx, ebx
        jle     done
        push    DWORD PTR [esi]
        call    DWORD PTR [ebp+16]
        add     esp, 4
        add     edi, eax
        add     esi, 4
        dec     ebx
        jmp     next
done:
        mov     eax, edi
        pop     edi
        pop     esi
        pop     ebx
        leave
        ret
---rules
require /push\s+ebx|push\s+esi|push\s+edi/ Используемые регистры сохраняются.
require /call\s+(DWORD\s+PTR|e[abcd]x|e[sd]i)/ Вызов идёт через указатель.
---tests
stdin: 1 2 3 4
stdout:
30 4
===
stdin: -5 7
stdout:
74 1
===
stdin: 
stdout:
0 0
---hint
Вызов через память: `call DWORD PTR [ebp+16]`. Сохранённые регистры снимайте в обратном порядке, до `leave`.
````
