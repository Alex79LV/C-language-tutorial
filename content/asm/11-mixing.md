---
id: asm-2-5
title: Си и ассемблер в одной программе
summary: Файл .s рядом с файлами Си, имена и .globl, вызов в обе стороны, общие переменные, соглашение о регистрах, когда это нужно, чтение чужого листинга, встроенный ассемблер gcc, дизассемблер.
sources: Падарян, лекции 3 и 5; Irvine, гл. 13 («High-Level Language Interface»); Smith «Explore ATtiny Microcontrollers using C and Assembly Language»; документация GCC («Extended Asm»)
---

## Два файла

Файл на ассемблере — обычный модуль программы: он собирается в объектный файл и соединяется с остальными. В редакторе он стоит рядом с файлом Си:

```asm mix
//// main.c
#include <stdio.h>

int add3(int a, int b, int c);          /* defined in sum.s */

int main(void)
{
    printf("%d\n", add3(1, 20, 300));
    return 0;
}
//// sum.s
        .globl  _add3
_add3:
        mov     eax, DWORD PTR [esp+4]
        add     eax, DWORD PTR [esp+8]
        add     eax, DWORD PTR [esp+12]
        ret
```

Для компилятора Си `add3` — обычная внешняя функция. Со стороны ассемблера нужно:

- имя с подчёркиванием — `_add3` (так делает gcc под 32-битной Windows; в Linux подчёркивания нет);
- `.globl` — иначе компоновщик имени не увидит: это противоположность `static`;
- соблюдать cdecl: аргументы из стека, результат в `eax`, `ebx`/`esi`/`edi`/`ebp` сохранить.

На своём компьютере: `gcc main.c sum.s -o program`, а в начало файла `.s` добавить строку `.intel_syntax noprefix`.

Прототип в Си никто не сверяет с ассемблером. Ошиблись в числе аргументов — узнаете при запуске.

## Вызов в обратную сторону и общие данные

```asm mix
//// main.c
#include <stdio.h>

int counter = 0;                        /* used in both files */

void report(int n)
{
    printf("report %d, counter %d\n", n, counter);
}

void work(int times);

int main(void)
{
    work(3);
    return 0;
}
//// work.s
        .globl  _work
_work:
        push    ebx
        mov     ebx, DWORD PTR [esp+8]      ; times
again:
        test    ebx, ebx
        jz      done
        inc     DWORD PTR _counter          ; the C variable
        push    ebx
        call    _report                     ; the C function
        add     esp, 4
        dec     ebx
        jmp     again
done:
        pop     ebx
        ret
```

Счётчик держим в `ebx`, а не в `ecx`: вызов `_report` вправе испортить `ecx`. В настоящем gcc забытое сохранение проявится не сразу и не всегда — тем хуже.

Нажмите **Debug**: для строк Си подсвечивается строка Си, для ассемблера — команда.

## Когда это нужно

- команда, которой нет в Си: запрет прерываний, циклический сдвиг, счётчик тактов;
- самый первый код после сброса, пока стека ещё нет;
- переключение задач в RTOS;
- очень короткий и очень горячий цикл — после измерений.

Во всех остальных случаях Си переносим, понятнее и обычно не медленнее.

## Встроенный ассемблер

gcc позволяет вставить команды прямо в функцию Си:

```c norun
static inline unsigned rotate_left(unsigned x, unsigned n)
{
    __asm__ ("roll %%cl, %0"            /* AT&T syntax by default */
             : "+r" (x)                 /* x is read and written, any register */
             : "c" (n)                  /* n must be in ecx */
             : "cc");                   /* the flags change */
    return x;
}
```

После двоеточий — договор с компилятором: что читается, что пишется, что портится. Ошибка в договоре страшнее ошибки в команде: код соберётся и сломается в другом месте. Браузерная машина такие вставки не выполняет.

В микроконтроллерных компиляторах вместо этого есть **встроенные функции** (*intrinsics*): `__disable_irq()`, `__WFI()`, `__CLZ(x)`. Они понятнее и безопаснее.

## Посмотреть готовую программу

```text
objdump -d -M intel program.exe          the code of every function
gdb program.exe                          disassemble main
arm-none-eabi-objdump -d firmware.elf    the same for a microcontroller
```

Это **дизассемблер**: машинный код обратно в команды. Имён локальных переменных там нет, зато есть имена функций, если программу не «обрезали» (`strip`).

Порядок чтения чужого листинга:

1. найдите пролог и эпилог — границы функции;
2. `[ebp+…]` — аргументы, `[ebp-…]` — локальные;
3. переходы назад — циклы, вперёд — `if`;
4. множители 4 и 8 — массивы, постоянные смещения — поля структур;
5. вызовы с известными именами дают больше всего подсказок.

```quiz
? Зачем `.globl`?
+ чтобы имя было видно другим файлам
- чтобы функция выполнялась первой
- чтобы переменная стала константой

? Почему счётчик цикла с вызовами держат в `ebx`?
+ вызванная функция обязана его сохранить
- он быстрее
- `ecx` занят стеком

? Кто проверит, что прототип Си соответствует функции на ассемблере?
+ никто
- компоновщик
- ассемблер

? Что делает `objdump -d`?
+ показывает команды готовой программы
- удаляет программу
- компилирует

? Когда оправдан ассемблер?
+ когда нужной команды нет в Си
- всегда, когда важна скорость
- в каждой прошивке
```

## Упражнения

````task
id: asm-ex-2-9
title: Упражнение A2-9. Своя strchr
lang: mix
---
Напишите на ассемблере `char *find_char(const char *s, int c)`: адрес первого вхождения символа `c` (сам нулевой байт тоже можно искать) или `NULL`.
---starter
//// main.c
#include <stdio.h>

char *find_char(const char *s, int c);

int main(void)
{
    char text[100], c;

    while (scanf("%99s %c", text, &c) == 2) {
        char *p = find_char(text, c);

        printf("%s\n", (p != NULL) ? p : "none");
    }
    printf("%d\n", *find_char("abc", '\0'));
    return 0;
}
//// find.s
        .globl  _find_char
_find_char:
        ret
---solution
//// main.c
#include <stdio.h>

char *find_char(const char *s, int c);

int main(void)
{
    char text[100], c;

    while (scanf("%99s %c", text, &c) == 2) {
        char *p = find_char(text, c);

        printf("%s\n", (p != NULL) ? p : "none");
    }
    printf("%d\n", *find_char("abc", '\0'));
    return 0;
}
//// find.s
        .globl  _find_char
_find_char:
        mov     eax, DWORD PTR [esp+4]
        mov     dl, BYTE PTR [esp+8]
next:
        mov     cl, BYTE PTR [eax]
        cmp     cl, dl
        je      found
        inc     eax
        test    cl, cl
        jnz     next
        xor     eax, eax                ; NULL
found:
        ret
---tests
stdin: assembly e\nbanana n
stdout:
embly
nana
0
===
stdin: hello z
stdout:
none
0
---hint
Сначала сравните символ с искомым и только потом — с нулём: тогда и нулевой байт найдётся.
````

````task
id: asm-ex-2-10
title: Упражнение A2-10. Циклический сдвиг
lang: mix
---
Напишите `unsigned rotl(unsigned x, unsigned n)` и `unsigned rotr(unsigned x, unsigned n)` командами `rol` и `ror`, и `unsigned swap_bytes(unsigned x)` — перестановка байтов **без** команды `bswap` (её нет у 386): через `rol`/`xchg` по 8 и 16 битов.
---starter
//// main.c
#include <stdio.h>

unsigned rotl(unsigned x, unsigned n);
unsigned rotr(unsigned x, unsigned n);
unsigned swap_bytes(unsigned x);

int main(void)
{
    unsigned x, n;

    while (scanf("%x %u", &x, &n) == 2) {
        printf("%08X %08X %08X\n", rotl(x, n), rotr(x, n), swap_bytes(x));
    }
    return 0;
}
//// rotate.s
        .globl  _rotl, _rotr, _swap_bytes
_rotl:
        ret
_rotr:
        ret
_swap_bytes:
        ret
---solution
//// main.c
#include <stdio.h>

unsigned rotl(unsigned x, unsigned n);
unsigned rotr(unsigned x, unsigned n);
unsigned swap_bytes(unsigned x);

int main(void)
{
    unsigned x, n;

    while (scanf("%x %u", &x, &n) == 2) {
        printf("%08X %08X %08X\n", rotl(x, n), rotr(x, n), swap_bytes(x));
    }
    return 0;
}
//// rotate.s
        .globl  _rotl, _rotr, _swap_bytes
_rotl:
        mov     eax, DWORD PTR [esp+4]
        mov     ecx, DWORD PTR [esp+8]
        rol     eax, cl
        ret
_rotr:
        mov     eax, DWORD PTR [esp+4]
        mov     ecx, DWORD PTR [esp+8]
        ror     eax, cl
        ret
_swap_bytes:
        mov     eax, DWORD PTR [esp+4]
        xchg    al, ah                  ; the low half
        rol     eax, 16                 ; exchange the halves
        xchg    al, ah
        ret
---rules
forbid /\bbswap\b/ Команды `bswap` нет.
require /\brol\b/ Используется `rol`.
---tests
stdin: 12345678 4\n80000001 1
stdout:
23456781 81234567 78563412
00000003 C0000000 01000080
===
stdin: DEADBEEF 0\n1 31
stdout:
DEADBEEF DEADBEEF EFBEADDE
80000000 00000002 01000000
---hint
`xchg al, ah` меняет два младших байта, `rol eax, 16` — половины числа.
````
