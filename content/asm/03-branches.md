---
id: asm-1-3
title: Флаги и переходы
summary: Регистр флагов, cmp и test, условные переходы для знаковых и беззнаковых чисел, if и if-else, сложные условия, безусловный переход, setcc.
sources: Падарян, лекции 4 и 7; Irvine, гл. 4.2 и 6.1–6.4; «X86 Assembly Language and C Fundamentals», гл. 6
---

## Флаги

После арифметической команды процессор запоминает о результате несколько признаков — **флагов**:

| Флаг | Единица, если |
|---|---|
| `ZF` (zero) | результат равен нулю |
| `SF` (sign) | старший бит результата равен 1 |
| `CF` (carry) | беззнаковый результат не поместился |
| `OF` (overflow) | знаковый результат не поместился |

```asm debug
        .globl  _main
_main:
        mov     eax, 5
        sub     eax, 5              ; ZF = 1
        sub     eax, 1              ; SF = 1, CF = 1: 0 - 1 as unsigned
        mov     eax, 0x7FFFFFFF
        add     eax, 1              ; OF = 1: INT_MAX + 1
        mov     eax, 0xFFFFFFFF
        add     eax, 1              ; CF = 1, ZF = 1: UINT_MAX + 1
        ret
```

Смотрите на флаги под регистрами. `mov` и `lea` флагов **не меняют**, `inc` и `dec` не трогают `CF`.

## Сравнение и переход

`cmp a, b` вычисляет `a - b`, **выбрасывает** результат и оставляет флаги. Следующая команда — условный переход — проверяет их:

| После `cmp a, b` | Знаковые | Беззнаковые |
|---|---|---|
| `a == b` | `je` | `je` |
| `a != b` | `jne` | `jne` |
| `a < b` | `jl` (*less*) | `jb` (*below*) |
| `a <= b` | `jle` | `jbe` |
| `a > b` | `jg` (*greater*) | `ja` (*above*) |
| `a >= b` | `jge` | `jae` |

`jmp метка` — переход без условия. Если условие ложно, выполняется следующая команда.

## if

Компилятор переводит `if (x > 10) y = 1;` **наоборот**: если условие **ложно** — перепрыгнуть тело.

```asm debug stdin="15"
        .globl  _main
_main:
        push    OFFSET FLAT:x
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8

        cmp     DWORD PTR x, 10
        jle     skip                ; not (x > 10)
        mov     DWORD PTR y, 1
skip:
        push    DWORD PTR y
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d"
output: .asciz  "%d\n"
x:      .long   0
y:      .long   0
```

С `else` — два перехода:

```asm norun
        cmp     eax, ecx
        jge     other           ; if (a < b)
        mov     edx, 1          ;     the first branch
        jmp     done
other:
        mov     edx, 2          ; else
done:
```

Забытый `jmp done` — классическая ошибка: выполнятся обе ветки.

## Знак имеет значение

```asm
        .globl  _main
_main:
        mov     eax, -1
        cmp     eax, 1
        jl      signed_less
        push    OFFSET FLAT:no
        jmp     first
signed_less:
        push    OFFSET FLAT:yes
first:
        call    _printf
        add     esp, 4

        mov     eax, -1
        cmp     eax, 1
        jb      unsigned_less
        push    OFFSET FLAT:no
        jmp     second
unsigned_less:
        push    OFFSET FLAT:yes
second:
        call    _printf
        add     esp, 4
        mov     eax, 0
        ret

        .data
yes:    .asciz  "-1 < 1\n"
no:     .asciz  "-1 is not less than 1\n"
```

Число одно и то же, а ответ разный: для `jb` это 4294967295. В Си выбор между `jl` и `jb` делает **тип** — отсюда ловушка сравнения `int` с `unsigned`.

## test

`test a, b` — как `and`, но результат выбрасывается. Два применения:

- `test eax, eax` / `jz` — «равен ли нулю» (короче, чем `cmp eax, 0`);
- `test al, 1` / `jnz` — «установлен ли бит».

`jz` и `je`, `jnz` и `jne` — разные имена одной команды.

## Сложное условие

`if (a > 0 && b > 0)` — **два** перехода на одну и ту же метку; `||` — первый переход прыгает **внутрь**:

```asm norun
        ; if (a > 0 && b > 0) body
        cmp     eax, 0
        jle     skip
        cmp     ecx, 0
        jle     skip
        ; body
skip:

        ; if (a > 0 || b > 0) body
        cmp     eax, 0
        jg      body
        cmp     ecx, 0
        jle     over
body:
        ; ...
over:
```

Здесь и живёт «ленивость» `&&` и `||`: вторая проверка может не выполниться.

## setcc

Когда условие нужно **как число** (`x = a < b`), без переходов обходится `setl`, `sete`, `setg` и другие: они записывают в байт 0 или 1.

```asm
        .globl  _main
_main:
        mov     eax, 3
        cmp     eax, 5
        setl    al                  ; al = (3 < 5)
        movzx   eax, al
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
format: .asciz  "%d\n"
```

Без переходов код часто быстрее: процессор не угадывает, куда прыгать.

```quiz
? Какой флаг ставится, если результат равен нулю?
= ZF

? Какой переход взять для `unsigned a < b` после `cmp a, b`?
= jb

? Что делает `cmp eax, ecx`?
+ вычитает и оставляет только флаги
- записывает разность в `eax`
- обменивает регистры

? Зачем `jmp` в конце ветки `if` перед `else`?
+ чтобы перепрыгнуть вторую ветку
- чтобы вернуться к условию
- для скорости

? Чем проверить, что `eax` равен нулю?
+ `test eax, eax` и `jz`
- `mov eax, 0` и `jz`
- `neg eax` и `jc`
```

## Упражнения

````task
id: asm-ex-1-5
title: Упражнение A1-5. Наибольшее из трёх
lang: asm
---
В `eax`, `ecx`, `edx` лежат три числа со знаком. Оставьте в `eax` наибольшее.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:third
        push    OFFSET FLAT:second
        push    OFFSET FLAT:first
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 16
        mov     eax, DWORD PTR first
        mov     ecx, DWORD PTR second
        mov     edx, DWORD PTR third
        ; your code

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d %d"
output: .asciz  "%d\n"
first:  .long   0
second: .long   0
third:  .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:third
        push    OFFSET FLAT:second
        push    OFFSET FLAT:first
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 16
        mov     eax, DWORD PTR first
        mov     ecx, DWORD PTR second
        mov     edx, DWORD PTR third
        cmp     eax, ecx
        jge     keep1
        mov     eax, ecx
keep1:
        cmp     eax, edx
        jge     keep2
        mov     eax, edx
keep2:
        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d %d"
output: .asciz  "%d\n"
first:  .long   0
second: .long   0
third:  .long   0
---tests
stdin: 3 9 4
stdout:
9
===
stdin: -5 -2 -9
stdout:
-2
===
stdin: 1 2 2000000000
stdout:
2000000000
===
stdin: 7 -1 0
stdout:
7
---hint
Сравните `eax` с `ecx` и, если `eax` меньше, скопируйте `ecx`. То же с `edx`. Переходы — для знаковых чисел.
````

````task
id: asm-ex-1-6
title: Упражнение A1-6. Вид символа
lang: asm
---
Прочитан один символ, его код в `eax`. Оставьте в `eax` адрес нужной строки: `digit` для `0`–`9`, `upper` для `A`–`Z`, `lower` для `a`–`z`, `other` для остальных (метки строк — `s_digit`, `s_upper`, `s_lower`, `s_other`).
---starter
        .globl  _main
_main:
        call    _getchar
        ; your code: the address of the string in eax

        push    eax
        call    _puts
        add     esp, 4
        mov     eax, 0
        ret

        .data
s_digit: .asciz "digit"
s_upper: .asciz "upper"
s_lower: .asciz "lower"
s_other: .asciz "other"
---solution
        .globl  _main
_main:
        call    _getchar
        cmp     eax, '0'
        jl      is_other
        cmp     eax, '9'
        jle     is_digit
        cmp     eax, 'A'
        jl      is_other
        cmp     eax, 'Z'
        jle     is_upper
        cmp     eax, 'a'
        jl      is_other
        cmp     eax, 'z'
        jg      is_other
        mov     eax, OFFSET FLAT:s_lower
        jmp     show
is_digit:
        mov     eax, OFFSET FLAT:s_digit
        jmp     show
is_upper:
        mov     eax, OFFSET FLAT:s_upper
        jmp     show
is_other:
        mov     eax, OFFSET FLAT:s_other
show:
        push    eax
        call    _puts
        add     esp, 4
        mov     eax, 0
        ret

        .data
s_digit: .asciz "digit"
s_upper: .asciz "upper"
s_lower: .asciz "lower"
s_other: .asciz "other"
---tests
stdin: 7
stdout:
digit
===
stdin: Q
stdout:
upper
===
stdin: z
stdout:
lower
===
stdin: [
stdout:
other
===
stdin: /
stdout:
other
---hint
Идите по возрастанию кодов: меньше `'0'` — прочее, не больше `'9'` — цифра, меньше `'A'` — прочее и так далее.
````
