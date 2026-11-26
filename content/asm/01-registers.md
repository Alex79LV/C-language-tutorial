---
id: asm-1-1
title: Регистры и первые команды
summary: Что такое машинный код и ассемблер, регистры 32-битного x86 и их части, строение программы, команды mov, add, sub, inc, dec, neg, xchg, как напечатать число, пошаговый отладчик.
sources: Падарян «Архитектура ЭВМ и язык ассемблера» (2024), лекции 1–3; Irvine «Assembly Language for x86 Processors», гл. 2–4; «X86 Assembly Language and C Fundamentals» (2013), гл. 2 и 5
---

## Зачем Си-программисту ассемблер

Процессор не понимает Си. Он выполняет **машинные команды** — числа в памяти. **Ассемблер** — их запись словами: одна строка — одна команда. Этот трек нужен не для того, чтобы писать на ассемблере целые программы, а чтобы

- понимать, во что превращается ваш код;
- читать листинг в отладчике, когда программа ведёт себя странно;
- знать, что происходит при вызове функции и почему портится стек;
- написать десяток строк там, где Си не хватает.

Мы возьмём 32-битный x86 в **синтаксисе Intel**: в нём работает и браузерная машина учебника, и ваш gcc.

## Регистры

Внутри процессора есть несколько ячеек — **регистров**. Они намного быстрее памяти, и почти все вычисления идут в них.

| Регистр | Обычное назначение |
|---|---|
| `eax` | вычисления, результат функции |
| `ebx` | общий |
| `ecx` | счётчик |
| `edx` | вычисления, старшая часть произведения |
| `esi`, `edi` | адреса источника и приёмника |
| `esp` | вершина стека — не трогать без причины |
| `ebp` | кадр функции |

Каждый вмещает 32 бита — как `int`. У первых четырёх есть имена для частей:

| 32 бита | 16 младших | старший байт из них | младший байт |
|---|---|---|---|
| `eax` | `ax` | `ah` | `al` |
| `ebx` | `bx` | `bh` | `bl` |
| `ecx` | `cx` | `ch` | `cl` |
| `edx` | `dx` | `dh` | `dl` |

Это не отдельные регистры: изменили `al` — изменился и `eax`.

## Первая программа

```asm debug
        .globl  _main
_main:
        mov     eax, 5          ; eax = 5
        mov     ecx, 7          ; ecx = 7
        add     eax, ecx        ; eax = eax + ecx
        sub     eax, 2          ; eax = eax - 2
        inc     eax             ; eax = eax + 1
        ret                     ; return eax
```

Нажмите **Debug** и идите кнопкой **Step**. Подсвечена команда, которая выполнится следующей; изменившиеся регистры выделены цветом. **Back** отменяет шаг.

- `_main:` — **метка**, имя адреса. Подчёркивание в начале добавляет компилятор Си под Windows.
- `.globl _main` — директива: имя видно компоновщику.
- `;` — комментарий до конца строки.
- `ret` возвращается в систему. Число в `eax` становится **кодом завершения**, как `return` в `main`.

Порядок операндов — «куда, откуда»: `mov eax, 5` читается как `eax = 5`.

## Основные команды

| Команда | Смысл |
|---|---|
| `mov a, b` | `a = b` |
| `add a, b` | `a += b` |
| `sub a, b` | `a -= b` |
| `inc a`, `dec a` | `a++`, `a--` |
| `neg a` | `a = -a` |
| `xchg a, b` | обменять |

Операнды — регистр, число или память. Ограничение: **оба сразу в памяти быть не могут**, и размеры должны совпадать (`mov eax, bl` — ошибка).

Вычислим `3 * a - b` без умножения:

```asm debug
        .globl  _main
_main:
        mov     edx, 20         ; a
        mov     ecx, 8          ; b
        mov     eax, edx        ; a
        add     eax, edx        ; 2 * a
        add     eax, edx        ; 3 * a
        sub     eax, ecx        ; 3 * a - b
        ret
```

## Печать

Код завершения — неудобный способ показать результат. Вызовем `printf`. Подробно о вызовах — в уроке [Стек и подпрограммы](#/l/asm-1-6), а пока это рецепт:

```asm
        .globl  _main
_main:
        mov     eax, 1000
        add     eax, 24

        push    eax             ; the number
        push    OFFSET FLAT:format      ; the format string
        call    _printf
        add     esp, 8          ; remove two arguments

        mov     eax, 0          ; return 0
        ret

        .data
format: .asciz  "result = %d\n"
```

Аргументы кладут в стек **с конца**, после вызова их убирают: `add esp, 8` — два аргумента по 4 байта. Функция портит `eax`, `ecx` и `edx` — после вызова на них рассчитывать нельзя.

## Части регистра

```asm debug
        .globl  _main
_main:
        mov     eax, 0x12345678
        mov     al, 0xFF        ; only the low byte
        mov     ah, 0           ; only the next one
        add     al, 1           ; 0xFF + 1 = 0, the carry does not go to ah
        ret
```

Шестнадцатеричные числа пишут `0x1F` или `1Fh`.

> [!NOTE]
> У 64-битных процессоров регистры вдвое шире и называются `rax`, `rbx`…, есть ещё `r8`–`r15`. Команды те же. На вкладке [Emulator](#/emu) можно посмотреть и на 16-битного предка — 8086.

```quiz
? Что делает `mov eax, ecx`?
+ копирует `ecx` в `eax`
- копирует `eax` в `ecx`
- обменивает их

? Сколько битов в `ax`?
= 16

? В каком регистре функция возвращает результат?
= eax

? Почему нельзя написать `mov eax, bl`?
+ размеры операндов разные
- `bl` только для чтения
- порядок неправильный

? Что портит вызов `_printf`?
+ `eax`, `ecx` и `edx`
- только `eax`
- все регистры
```

## Упражнения

````task
id: asm-ex-1-1
title: Упражнение A1-1. Выражение
lang: asm
---
Программа читает `a` и `b` и кладёт их в `eax` и `ecx`. Вычислите `4 * a - 3 * b + 10` и оставьте результат в `eax`. Команда умножения не нужна (и запрещена), достаточно `add`, `sub`, `mov`.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:b
        push    OFFSET FLAT:a
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        mov     eax, DWORD PTR a
        mov     ecx, DWORD PTR b
        ; your code: the result in eax

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d"
output: .asciz  "%d\n"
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
        mov     eax, DWORD PTR a
        mov     ecx, DWORD PTR b
        add     eax, eax        ; 2a
        add     eax, eax        ; 4a
        sub     eax, ecx
        sub     eax, ecx
        sub     eax, ecx        ; 4a - 3b
        add     eax, 10

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d"
output: .asciz  "%d\n"
a:      .long   0
b:      .long   0
---rules
forbid /\bi?mul\b|\blea\b|\bshl\b/ Умножения, сдвигов и `lea` нет.
---tests
stdin: 5 2
stdout:
24
===
stdin: -3 10
stdout:
-32
===
stdin: 0 0
stdout:
10
---hint
`add eax, eax` удваивает число. Сделайте это дважды, потом трижды вычтите `ecx`.
````

````task
id: asm-ex-1-2
title: Упражнение A1-2. Байты регистра
lang: asm
---
В `eax` — прочитанное число (шестнадцатеричный ввод). Поменяйте местами его два **младших** байта (`al` и `ah`), а старшие 16 битов не трогайте. Результат печатается в шестнадцатеричном виде.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:a
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR a
        ; your code

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%x"
output: .asciz  "%08X\n"
a:      .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:a
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     eax, DWORD PTR a
        xchg    al, ah

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%x"
output: .asciz  "%08X\n"
a:      .long   0
---tests
stdin: 12345678
stdout:
12347856
===
stdin: FF
stdout:
0000FF00
===
stdin: ABCD0001
stdout:
ABCD0100
---hint
Подойдёт `xchg al, ah` или три `mov` через третий байтовый регистр.
````
