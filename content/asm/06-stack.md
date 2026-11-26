---
id: asm-1-6
title: Стек и подпрограммы
summary: Стек и регистр esp, push и pop, call и ret, передача аргументов, соглашение cdecl, сохранение регистров, кадр функции и ebp, локальные переменные, рекурсия, ошибки со стеком.
sources: Падарян, лекция 5; Irvine, гл. 5 и 8; «X86 Assembly Language and C Fundamentals», гл. 7 и 12; Yurichev, «Stack», «Accessing passed arguments»
---

## Стек

Стек — область памяти, которая растёт **вниз**, к меньшим адресам. `esp` указывает на вершину.

| Команда | Действие |
|---|---|
| `push eax` | `esp -= 4; *esp = eax` |
| `pop eax` | `eax = *esp; esp += 4` |

```asm debug
        .globl  _main
_main:
        mov     eax, 111
        mov     ecx, 222
        push    eax
        push    ecx
        pop     eax                 ; 222: the last one comes first
        pop     ecx                 ; 111
        ret
```

Смотрите раздел **Stack**. Два `push` и два `pop` обменяли регистры.

Сколько положили — столько и снять: если `esp` не вернётся на место, `ret` прыгнет по мусору.

## Вызов

- `call f` кладёт в стек **адрес следующей команды** и прыгает на `f`;
- `ret` снимает этот адрес и прыгает по нему.

```asm debug
        .globl  _main
_main:
        mov     eax, 5
        call    double_it
        call    double_it
        ret                         ; 20

double_it:
        add     eax, eax
        ret
```

В отладчике видно, как при `call` в стеке появляется адрес возврата. Кнопка **Over** выполняет вызов целиком.

## cdecl

Как функции договариваются об аргументах? В Си под 32-битным x86 действует соглашение **cdecl**:

1. аргументы кладут в стек **справа налево**, первый оказывается на вершине;
2. `call`;
3. результат — в `eax`;
4. аргументы убирает **вызывающий**: `add esp, 4 * n`;
5. `ebx`, `esi`, `edi`, `ebp` функция сохраняет, `eax`, `ecx`, `edx` может испортить.

Внутри функции первый аргумент лежит по адресу `[esp+4]` (по `[esp]` — адрес возврата):

```asm debug
        .globl  _main
_main:
        push    30                  ; b
        push    12                  ; a
        call    _subtract           ; subtract(a, b)
        add     esp, 8
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

_subtract:
        mov     eax, DWORD PTR [esp+4]      ; a
        sub     eax, DWORD PTR [esp+8]      ; b
        ret

        .data
format: .asciz  "%d\n"
```

Теперь понятен рецепт печати: `push` числа, `push` адреса формата, `call _printf`, `add esp, 8`. И понятно, почему `printf` **не знает**, сколько аргументов ей дали: она верит формату.

## Кадр

Каждый `push` внутри функции сдвигает `esp`, и смещения аргументов «уплывают». Поэтому заводят неподвижную опору — `ebp`:

```asm norun
_function:
        push    ebp                 ; save the caller's frame
        mov     ebp, esp            ; our frame
        sub     esp, 8              ; two local variables
        ; [ebp+8]  the first argument
        ; [ebp+12] the second argument
        ; [ebp-4], [ebp-8] local variables
        leave                       ; mov esp, ebp / pop ebp
        ret
```

Первые две строки — **пролог**, последние две — **эпилог**. Картина в памяти:

```text
[ebp+12]  second argument
[ebp+8]   first argument
[ebp+4]   return address
[ebp]     saved ebp        <- ebp
[ebp-4]   local variable
[ebp-8]   local variable   <- esp
```

Вот где живут локальные переменные Си. Функция вернулась — `leave` «выбросил» кадр, и адрес локальной переменной стал бессмысленным.

```asm debug
        .globl  _main
_main:
        push    7
        push    3
        call    _max
        add     esp, 8
        ret

_max:
        push    ebp
        mov     ebp, esp
        sub     esp, 4              ; int result
        mov     eax, DWORD PTR [ebp+8]
        mov     DWORD PTR [ebp-4], eax
        mov     eax, DWORD PTR [ebp+12]
        cmp     eax, DWORD PTR [ebp-4]
        jle     done
        mov     DWORD PTR [ebp-4], eax
done:
        mov     eax, DWORD PTR [ebp-4]
        leave
        ret
```

## Сохранение регистров

Функция, которой нужен `ebx`, `esi` или `edi`, сохраняет его в начале и восстанавливает в конце — в **обратном** порядке:

```asm norun
        push    ebx
        push    esi
        ; ...
        pop     esi
        pop     ebx
        ret
```

А если вам нужен `ecx` после вызова — сохраняете его **вы**.

## Рекурсия

У каждого вызова свой кадр, поэтому рекурсия получается сама:

```asm
        .globl  _main
_main:
        push    6
        call    _factorial
        add     esp, 4
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

_factorial:
        push    ebp
        mov     ebp, esp
        mov     eax, DWORD PTR [ebp+8]
        cmp     eax, 1
        jle     one
        dec     eax
        push    eax
        call    _factorial          ; factorial(n - 1)
        add     esp, 4
        imul    eax, DWORD PTR [ebp+8]
        jmp     done
one:
        mov     eax, 1
done:
        leave
        ret

        .data
format: .asciz  "%d\n"
```

Бесконечная рекурсия съедает стек — это и есть *stack overflow*.

> [!WARNING]
> Адрес возврата лежит в стеке **рядом** с локальными массивами, по более старшему адресу. Если писать за конец массива, можно затереть его, и `ret` прыгнет в чужое место. Так устроена классическая уязвимость «переполнение буфера».

```quiz
? Куда растёт стек x86?
+ к меньшим адресам
- к большим адресам

? Что делает `call`?
+ кладёт адрес возврата в стек и прыгает
- прыгает и сохраняет все регистры
- копирует аргументы

? Где первый аргумент после пролога с `ebp`?
+ `[ebp+8]`
- `[ebp+4]`
- `[ebp-4]`

? Кто убирает аргументы из стека в cdecl?
+ вызывающий
- вызванная функция

? Почему нельзя вернуть адрес локальной переменной?
+ её кадр освобождается при выходе
- адрес нельзя положить в `eax`
- стек только для чтения
```

## Упражнения

````task
id: asm-ex-1-11
title: Упражнение A1-11. Двоичная запись
lang: asm
---
Напишите функцию `_print_binary(unsigned n)`: печатает двоичную запись без ведущих нулей через `_putchar` и перевод строки. Цифры получаются с конца: складывайте их в стек, потом печатайте. Для нуля — `0`. Сохраняйте `ebx`, если пользуетесь им.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        push    DWORD PTR number
        call    _print_binary
        add     esp, 4
        xor     eax, eax
        ret

_print_binary:
        ret

        .data
input:  .asciz  "%u"
number: .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:number
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        push    DWORD PTR number
        call    _print_binary
        add     esp, 4
        xor     eax, eax
        ret

_print_binary:
        push    ebp
        mov     ebp, esp
        push    ebx
        mov     eax, DWORD PTR [ebp+8]
        xor     ebx, ebx            ; how many digits are in the stack
split:
        mov     ecx, eax
        and     ecx, 1
        add     ecx, '0'
        push    ecx
        inc     ebx
        shr     eax, 1
        jnz     split
print:
        call    _putchar            ; the digit is already on the top
        add     esp, 4
        dec     ebx
        jnz     print
        push    10
        call    _putchar
        add     esp, 4
        pop     ebx
        leave
        ret

        .data
input:  .asciz  "%u"
number: .long   0
---rules
require /call\s+_putchar/ Печатает `_putchar`.
---tests
stdin: 10
stdout:
1010
===
stdin: 0
stdout:
0
===
stdin: 4294967295
stdout:
11111111111111111111111111111111
---hint
Каждая цифра, положенная в стек, — это готовый аргумент для `_putchar`: вызвать и убрать 4 байта.
````

````task
id: asm-ex-1-12
title: Упражнение A1-12. НОД рекурсией
lang: asm
---
Напишите функцию `_gcd(unsigned a, unsigned b)` по соглашению cdecl: если `b` равно нулю — вернуть `a`, иначе `gcd(b, a % b)`. Функция должна вызывать **саму себя**.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:b
        push    OFFSET FLAT:a
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        push    DWORD PTR b
        push    DWORD PTR a
        call    _gcd
        add     esp, 8
        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

_gcd:
        ret

        .data
input:  .asciz  "%u %u"
output: .asciz  "%u\n"
a:      .long   0
b:      .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:b
        push    OFFSET FLAT:a
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        push    DWORD PTR b
        push    DWORD PTR a
        call    _gcd
        add     esp, 8
        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

_gcd:
        push    ebp
        mov     ebp, esp
        mov     eax, DWORD PTR [ebp+8]
        mov     ecx, DWORD PTR [ebp+12]
        test    ecx, ecx
        jz      done
        xor     edx, edx
        div     ecx                 ; edx = a % b
        push    edx
        push    ecx
        call    _gcd                ; gcd(b, a % b)
        add     esp, 8
done:
        leave
        ret

        .data
input:  .asciz  "%u %u"
output: .asciz  "%u\n"
a:      .long   0
b:      .long   0
---rules
require /_gcd:[\s\S]*call\s+_gcd/ Функция вызывает саму себя.
require /\[(ebp|esp)\s*\+\s*\d+\]/ Аргументы берутся из стека.
---tests
stdin: 48 18
stdout:
6
===
stdin: 7 13
stdout:
1
===
stdin: 100 0
stdout:
100
===
stdin: 0 9
stdout:
9
---hint
После пролога `a` лежит в `[ebp+8]`, `b` — в `[ebp+12]`. Аргументы вложенного вызова кладите справа налево: сначала остаток, потом `b`.
````
