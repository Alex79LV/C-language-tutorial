---
id: asm-1-5
title: Умножение, деление и биты
summary: imul и mul, произведение в двух регистрах, div и idiv с cdq, ошибка деления, сдвиги shl, shr и sar, and, or, xor и not, циклический сдвиг, сложение 64-битных чисел через adc.
sources: Падарян, лекция 6; Irvine, гл. 6.1 и 7; «X86 Assembly Language and C Fundamentals», гл. 8 и 9; Yurichev, «Division using multiplication»
---

## Умножение

`imul` для знаковых чисел бывает в трёх видах:

| Запись | Смысл |
|---|---|
| `imul eax, ecx` | `eax *= ecx` |
| `imul eax, ecx, 10` | `eax = ecx * 10` |
| `imul ecx` | `edx:eax = eax * ecx` — **64 бита** |

Беззнаковое `mul ecx` есть только в последнем виде. Младшие 32 бита у знакового и беззнакового произведения одинаковы, поэтому для `unsigned` компилятор тоже пишет `imul eax, ecx`.

```asm debug
        .globl  _main
_main:
        mov     eax, 100000
        mov     ecx, 100000
        mul     ecx                 ; 10 000 000 000 does not fit in 32 bits
        ret                         ; edx = 2, eax = the rest
```

Запись `edx:eax` значит «`edx` — старшая половина, `eax` — младшая». Обычное `imul eax, ecx` старшую просто теряет — это и есть переполнение `int`.

## Деление

`div` (беззнаковое) и `idiv` (знаковое) делят **64-битное** число `edx:eax`:

- частное — в `eax`;
- остаток — в `edx`.

Поэтому `edx` нужно подготовить: обнулить (`xor edx, edx`) для `div` или заполнить знаком командой `cdq` для `idiv`.

```asm debug
        .globl  _main
_main:
        mov     eax, -17
        cdq                         ; edx = -1: the sign of eax
        mov     ecx, 5
        idiv    ecx                 ; eax = -3, edx = -2
        ret
```

Дробная часть отбрасывается к нулю, остаток — со знаком делимого: в точности правила Си. Забытый `cdq` — самая частая ошибка: в `edx` мусор, и частное не помещается.

```asm error="runtime"
        .globl  _main
_main:
        mov     eax, 100
        mov     edx, 50             ; garbage left from something else
        mov     ecx, 7
        div     ecx                 ; 50 * 2^32 + 100 by 7 does not fit
        ret
```

Процессор отвечает **исключением деления** — тем же, что при делении на ноль. Вот почему `INT_MIN / -1` в Си аварийно завершает программу: частное не помещается.

## Деление медленное

Деление в десятки раз медленнее сложения. Поэтому компилятор заменяет деление на **константу** умножением и сдвигами, а на степень двойки — сдвигом.

## Сдвиги

| Команда | В Си |
|---|---|
| `shl eax, 3` | `x << 3` |
| `shr eax, 3` | `x >> 3` для `unsigned` (слева нули) |
| `sar eax, 3` | `x >> 3` для `int` (слева знаковый бит) |
| `rol eax, 1`, `ror eax, 1` | циклический сдвиг — в Си операции нет |

Переменное количество берётся только из `cl`: `shl eax, cl`. Процессор использует младшие 5 битов `cl` — вот почему `x << 32` даёт `x`, а не ноль.

```asm debug
        .globl  _main
_main:
        mov     eax, -20
        sar     eax, 2              ; -5
        mov     eax, -20
        shr     eax, 2              ; 1073741819: zeros on the left
        mov     ecx, 4
        mov     eax, 1
        shl     eax, cl             ; 16
        ret
```

## Биты

`and`, `or`, `xor`, `not` работают как `&`, `|`, `^`, `~`.

Несколько привычных записей:

| Запись | Смысл |
|---|---|
| `xor eax, eax` | `eax = 0`, короче `mov eax, 0` |
| `and eax, 1` | младший бит |
| `or eax, 0x80` | установить бит 7 |
| `and eax, 0xFFFFFF7F` | сбросить бит 7 |
| `and eax, 15` | остаток от деления на 16 |

```asm
        .globl  _main
_main:
        mov     edx, 0xB7           ; count the ones
        xor     eax, eax
next:
        test    edx, edx
        jz      done
        mov     ecx, edx
        and     ecx, 1
        add     eax, ecx
        shr     edx, 1
        jmp     next
done:
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

        .data
format: .asciz  "%d\n"
```

## 64 бита на 32-битном процессоре

`long long` занимает два регистра. Складывают сначала младшие половины, потом старшие **с учётом переноса** — командой `adc` (*add with carry*):

```asm debug
        .globl  _main
_main:
        mov     eax, 0xFFFFFFFF     ; low half of a
        mov     edx, 1              ; high half of a
        add     eax, 2              ; CF = 1
        adc     edx, 0              ; 0 and the carry
        ret                         ; edx:eax = 2:1
```

Для вычитания есть `sbb`. Так устроена арифметика `long long` в 32-битных программах.

```quiz
? Где остаток после `idiv`?
= edx

? Что делает `cdq`?
+ заполняет `edx` знаком `eax`
- обнуляет `eax`
- делит на 2

? Какой сдвиг вправо нужен для `int`?
= sar

? Чему равно `eax` после `xor eax, eax`?
= 0

? Зачем `adc`?
+ сложить старшие половины с учётом переноса
- сложить знаковые числа
- сложить с памятью
```

## Упражнения

````task
id: asm-ex-1-9
title: Упражнение A1-9. Сумма цифр
lang: asm
---
В `eax` — беззнаковое число. Найдите сумму его десятичных цифр и оставьте в `eax`. Регистр `ebx` сохранён.
---starter
        .globl  _main
_main:
        push    ebx
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR number
        ; your code

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        pop     ebx
        xor     eax, eax
        ret

        .data
input:  .asciz  "%u"
output: .asciz  "%u\n"
number: .long   0
---solution
        .globl  _main
_main:
        push    ebx
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR number
        xor     ebx, ebx            ; the sum
        mov     ecx, 10
next:
        test    eax, eax
        jz      done
        xor     edx, edx
        div     ecx
        add     ebx, edx
        jmp     next
done:
        mov     eax, ebx

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        pop     ebx
        xor     eax, eax
        ret

        .data
input:  .asciz  "%u"
output: .asciz  "%u\n"
number: .long   0
---rules
require /\bdiv\b/ Используется беззнаковое деление.
---tests
stdin: 12345
stdout:
15
===
stdin: 0
stdout:
0
===
stdin: 4294967295
stdout:
57
---hint
Остаток от деления на 10 — последняя цифра, частное — остальные. Перед каждым `div` обнулите `edx`.
````

````task
id: asm-ex-1-10
title: Упражнение A1-10. Разворот битов
lang: asm
---
В `eax` — число. Разверните порядок его 32 битов: бит 0 станет битом 31 и так далее. Результат — в `eax`. Подсказка процессора: сдвиг кладёт вытесненный бит в `CF`, а `rcl`/`rcr` — сдвиг **через** `CF`.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR number
        ; your code

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

        .data
input:  .asciz  "%x"
output: .asciz  "%08X\n"
number: .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR number
        mov     ecx, 32
        xor     edx, edx
next:
        shr     eax, 1              ; the low bit goes to CF
        rcl     edx, 1              ; CF comes in from the right
        dec     ecx
        jnz     next
        mov     eax, edx

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

        .data
input:  .asciz  "%x"
output: .asciz  "%08X\n"
number: .long   0
---tests
stdin: 1
stdout:
80000000
===
stdin: 12345678
stdout:
1E6A2C48
===
stdin: F0F0F0F0
stdout:
0F0F0F0F
---hint
32 раза: `shr eax, 1` выталкивает младший бит в `CF`, `rcl edx, 1` принимает его справа. `dec` флаг `CF` не трогает.
````
