---
id: asm-3-3
title: Практикум
summary: Порядок работы над функцией на ассемблере, типичные ошибки и как их искать, контрольный список. Четыре задачи — сортировка, перевод числа в строку, сравнение строк и контрольная сумма.
sources: Падарян (2024); Irvine (упражнения глав 8–9); Yurichev «Understanding Assembly Language»; все уроки трека
---

## Порядок работы

1. Напишите функцию **на Си** и проверьте.
2. Решите, что будет в каком регистре. Запишите это комментарием.
3. Переведите по строкам, с обратными условиями переходов.
4. Пройдите по шагам на маленьком примере.
5. Проверьте края: ноль элементов, один, отрицательные числа.

Вот сортировка вставками: план регистров в комментарии, дальше — перевод.

```asm mix
//// main.c
#include <stdio.h>

void sort(int *a, int n);

int main(void)
{
    int v[] = { 5, -2, 9, 1, 5 };

    sort(v, 5);
    for (int i = 0; i < 5; i++) {
        printf("%d ", v[i]);
    }
    printf("\n");
    return 0;
}
//// sort.s
        ; edx - the array, ecx - i, eax - the value to insert,
        ; esi - j, edi - a[j - 1]
        .globl  _sort
_sort:
        push    esi
        push    edi
        mov     edx, DWORD PTR [esp+12]
        mov     ecx, 1                      ; for (i = 1; ...
outer:
        cmp     ecx, DWORD PTR [esp+16]     ; i < n
        jge     sorted
        mov     eax, DWORD PTR [edx+ecx*4]  ; value = a[i]
        mov     esi, ecx                    ; j = i
inner:
        test    esi, esi                    ; j > 0 &&
        jz      place
        mov     edi, DWORD PTR [edx+esi*4-4]
        cmp     edi, eax                    ; a[j - 1] > value
        jle     place
        mov     DWORD PTR [edx+esi*4], edi  ; a[j] = a[j - 1]
        dec     esi
        jmp     inner
place:
        mov     DWORD PTR [edx+esi*4], eax  ; a[j] = value
        inc     ecx
        jmp     outer
sorted:
        pop     edi
        pop     esi
        ret
```

## Типичные ошибки

| Симптом | Причина |
|---|---|
| программа прыгает в случайное место | `esp` не вернулся: лишний `push` или `pop` |
| неверные аргументы | после `push` смещения от `esp` изменились |
| ошибка деления | забыт `cdq` или `xor edx, edx` |
| переменная вызывающего испортилась | не сохранён `ebx`, `esi` или `edi` |
| цикл не кончается | `cmp` стоит раньше команды, которая меняет флаги |
| отрицательные сравниваются неверно | `jb`/`ja` вместо `jl`/`jg` |
| портятся соседние данные | не тот размер: `DWORD PTR` вместо `BYTE PTR` |

## Контрольный список

- Сколько `push`, столько `pop` (или `leave`) на **каждом** пути?
- Сохранены `ebx`, `esi`, `edi`, `ebp`?
- Нужные значения после `call` не в `eax`, `ecx`, `edx`?
- У команд с памятью правильный размер?
- Знаковые или беззнаковые переходы?
- Случай нуля элементов проверен?

```quiz
? Что сделать в первую очередь?
+ написать и проверить функцию на Си
- сразу писать команды
- выбрать самые быстрые команды

? Почему после `push ebx` первый аргумент стал `[esp+8]`?
+ `esp` уменьшился на 4
- аргумент сдвинулся в памяти
- изменился `ebp`

? Чем грозит лишний `push`?
+ `ret` снимет не адрес возврата
- ничем
- программа замедлится

? Какие переходы брать для адресов и размеров?
+ беззнаковые: `jb`, `ja`
- знаковые: `jl`, `jg`
```

## Упражнения

````task
id: asm-ex-3-5
title: Упражнение A3-5. Сортировка пузырьком
lang: mix
---
Напишите `void sort(int *a, int n)` — сортировка по **убыванию** методом пузырька. `n` от 0 до 50.
---starter
//// main.c
#include <stdio.h>

void sort(int *a, int n);

int main(void)
{
    int a[50], n = 0;

    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    sort(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
//// sort.s
        .globl  _sort
_sort:
        ret
---solution
//// main.c
#include <stdio.h>

void sort(int *a, int n);

int main(void)
{
    int a[50], n = 0;

    while (n < 50 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    sort(a, n);
    for (int i = 0; i < n; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    return 0;
}
//// sort.s
        ; edx - the array, ecx - i, ebx - the last index of this pass
        .globl  _sort
_sort:
        push    ebx
        push    esi
        mov     edx, DWORD PTR [esp+12]
        mov     ebx, DWORD PTR [esp+16]
outer:
        dec     ebx
        jle     sorted                  ; one element or none is left
        xor     ecx, ecx
inner:
        mov     eax, DWORD PTR [edx+ecx*4]
        mov     esi, DWORD PTR [edx+ecx*4+4]
        cmp     eax, esi
        jge     skip
        mov     DWORD PTR [edx+ecx*4], esi
        mov     DWORD PTR [edx+ecx*4+4], eax
skip:
        inc     ecx
        cmp     ecx, ebx
        jl      inner
        jmp     outer
sorted:
        pop     esi
        pop     ebx
        ret
---tests
stdin: 5 2 9 1 7
stdout:
9 7 5 2 1
===
stdin: -1 0 -5 3 3
stdout:
3 3 0 -1 -5
===
stdin: 42
stdout:
42
---hint
После `dec ebx` переход `jle` заканчивает работу и для нуля, и для одного элемента.
````

````task
id: asm-ex-3-6
title: Упражнение A3-6. Число в строку
lang: mix
---
Напишите `void to_text(int x, char *out)`: десятичная запись со знаком и нулевым байтом. Должно работать и для `INT_MIN`. Функции библиотеки не вызывать.
---starter
//// main.c
#include <stdio.h>

void to_text(int x, char *out);

int main(void)
{
    char text[16];
    int x;

    while (scanf("%d", &x) == 1) {
        to_text(x, text);
        printf("[%s]\n", text);
    }
    return 0;
}
//// text.s
        .globl  _to_text
_to_text:
        ret
---solution
//// main.c
#include <stdio.h>

void to_text(int x, char *out);

int main(void)
{
    char text[16];
    int x;

    while (scanf("%d", &x) == 1) {
        to_text(x, text);
        printf("[%s]\n", text);
    }
    return 0;
}
//// text.s
        ; eax - the number, edi - out, ebx - 10, ecx - digits in the stack
        .globl  _to_text
_to_text:
        push    ebx
        push    edi
        mov     eax, DWORD PTR [esp+12]
        mov     edi, DWORD PTR [esp+16]
        test    eax, eax
        jns     positive
        mov     BYTE PTR [edi], '-'
        inc     edi
        neg     eax                     ; INT_MIN stays 80000000h: right as unsigned
positive:
        mov     ebx, 10
        xor     ecx, ecx
split:
        xor     edx, edx
        div     ebx
        push    edx
        inc     ecx
        test    eax, eax
        jnz     split
store:
        pop     edx
        add     dl, '0'
        mov     BYTE PTR [edi], dl
        inc     edi
        dec     ecx
        jnz     store
        mov     BYTE PTR [edi], 0
        pop     edi
        pop     ebx
        ret
---rules
forbid /\bcall\b/ Функции не вызываются.
---tests
stdin: 0 7 -15 12345
stdout:
[0]
[7]
[-15]
[12345]
===
stdin: 2147483647 -2147483648
stdout:
[2147483647]
[-2147483648]
---hint
Делите беззнаково (`div`): после `neg` даже `INT_MIN` правильно читается как беззнаковое число.
````

````task
id: asm-ex-3-7
title: Упражнение A3-7. Сравнение строк
lang: mix
---
Напишите `int compare(const char *a, const char *b)`: отрицательное число, ноль или положительное, как `strcmp`. Символы сравниваются как **беззнаковые**. Верните ровно −1, 0 или 1.
---starter
//// main.c
#include <stdio.h>

int compare(const char *a, const char *b);

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        printf("%d ", compare(a, b));
    }
    printf("%d %d\n", compare("", "x"), compare("\xFF", "A"));
    return 0;
}
//// compare.s
        .globl  _compare
_compare:
        ret
---solution
//// main.c
#include <stdio.h>

int compare(const char *a, const char *b);

int main(void)
{
    char a[100], b[100];

    while (scanf("%99s %99s", a, b) == 2) {
        printf("%d ", compare(a, b));
    }
    printf("%d %d\n", compare("", "x"), compare("\xFF", "A"));
    return 0;
}
//// compare.s
        .globl  _compare
_compare:
        mov     ecx, DWORD PTR [esp+4]
        mov     edx, DWORD PTR [esp+8]
next:
        mov     al, BYTE PTR [ecx]
        cmp     al, BYTE PTR [edx]
        jb      less
        ja      greater
        inc     ecx
        inc     edx
        test    al, al
        jnz     next
        xor     eax, eax
        ret
less:
        mov     eax, -1
        ret
greater:
        mov     eax, 1
        ret
---rules
require /\bjb\b|\bja\b|\bmovzx\b/ Символы сравниваются как беззнаковые.
---tests
stdin: abc abd\nabc abc\nb abc
stdout:
-1 0 1 -1 1
===
stdin: abc abcd\nabcd abc
stdout:
-1 1 -1 1
---hint
Сначала сравнить символы, потом проверить на конец строки: если оба равны и это ноль — строки равны.
````

````task
id: asm-ex-3-8
title: Упражнение A3-8. Контрольная сумма
lang: mix
---
Напишите `unsigned checksum(const unsigned char *data, int n)`: начальное значение `0xFFFF`; для каждого байта — сумма складывается с байтом по XOR, затем 8 раз: если младший бит равен 1, сдвинуть вправо на 1 и XOR с `0xA001`, иначе просто сдвинуть. Это CRC-16, которой защищён протокол Modbus.

Выдвинутый бит удобно брать из флага `CF` после `shr`.
---starter
//// main.c
#include <stdio.h>
#include <string.h>

unsigned checksum(const unsigned char *data, int n);

int main(void)
{
    char line[100];

    while (scanf("%99s", line) == 1) {
        printf("%04X\n", checksum((const unsigned char *)line, (int)strlen(line)));
    }
    printf("%04X\n", checksum((const unsigned char *)line, 0));
    return 0;
}
//// crc.s
        .globl  _checksum
_checksum:
        ret
---solution
//// main.c
#include <stdio.h>
#include <string.h>

unsigned checksum(const unsigned char *data, int n);

int main(void)
{
    char line[100];

    while (scanf("%99s", line) == 1) {
        printf("%04X\n", checksum((const unsigned char *)line, (int)strlen(line)));
    }
    printf("%04X\n", checksum((const unsigned char *)line, 0));
    return 0;
}
//// crc.s
        ; eax - the sum, edx - data, ecx - bytes left, ebx - bits left
        .globl  _checksum
_checksum:
        push    ebx
        mov     edx, DWORD PTR [esp+8]
        mov     ecx, DWORD PTR [esp+12]
        mov     eax, 0xFFFF
byte_loop:
        test    ecx, ecx
        jle     finished
        xor     al, BYTE PTR [edx]
        mov     ebx, 8
bit_loop:
        shr     eax, 1
        jnc     no_xor
        xor     eax, 0xA001
no_xor:
        dec     ebx
        jnz     bit_loop
        inc     edx
        dec     ecx
        jmp     byte_loop
finished:
        pop     ebx
        ret
---tests
stdin: 123456789
stdout:
4B37
FFFF
===
stdin: A hello
stdout:
707F
34F6
FFFF
---hint
`xor al, BYTE PTR [edx]` складывает байт с младшей частью суммы. После `shr eax, 1` переход `jnc` — «выдвинулся ноль».
````

## Что дальше

Вы умеете читать код, который делает компилятор, и писать функции, которые он может вызвать. Этого достаточно, чтобы разобраться в отладчике с «невозможной» ошибкой и понять загрузочный код микроконтроллера. Для других процессоров — ARM, AVR, RISC-V — меняются имена регистров и команд, а стек, кадр, соглашение о вызовах и чтение листинга остаются теми же.
