---
id: asm-1-2
title: Память и адреса
summary: Секции данных и кода, директивы .long, .word, .byte, .asciz и .space, размер операнда, порядок байтов, movzx и movsx, адресация со смещением и индексом, команда lea.
sources: Падарян, лекции 2–3 и 6; Irvine, гл. 3.4, 4.1–4.4; «X86 Assembly Language and C Fundamentals», гл. 3
---

## Секции

Программа в памяти делится на секции:

| Секция | Что в ней | В Си |
|---|---|---|
| `.text` | команды | тела функций |
| `.data` | переменные с начальным значением | `int x = 5;` вне функций |
| `.bss` | переменные, обнулённые при запуске | `int x;` вне функций |

Данные описывают директивами:

```asm norun
        .data
count:  .long   10              ; 4 bytes
small:  .word   500             ; 2 bytes
letter: .byte   'A'             ; 1 byte
table:  .long   1, 2, 3, 4      ; an array
text:   .asciz  "hello"         ; a string with the zero byte
        .bss
buffer: .space  100             ; 100 zero bytes
```

Метка — это **адрес** первого байта. Типов нет: сколько байтов взять, решает команда.

## Чтение и запись

```asm debug
        .globl  _main
_main:
        mov     eax, DWORD PTR count    ; read 4 bytes
        add     eax, 5
        mov     DWORD PTR count, eax    ; write 4 bytes
        add     DWORD PTR count, 100    ; the memory itself
        mov     ecx, OFFSET FLAT:count  ; the ADDRESS of count
        mov     edx, DWORD PTR [ecx]    ; *ecx
        mov     eax, 0
        ret

        .data
count:  .long   10
```

Следите за разделом **Data** отладчика: там видны байты переменной.

| Запись | В Си |
|---|---|
| `mov eax, DWORD PTR count` | `eax = count` |
| `mov eax, OFFSET FLAT:count` | `eax = &count` |
| `mov eax, DWORD PTR [ecx]` | `eax = *ecx` |
| `mov DWORD PTR [ecx], eax` | `*ecx = eax` |

Квадратные скобки — это разыменование. `DWORD PTR` (4 байта), `WORD PTR` (2) и `BYTE PTR` (1) задают размер. Если второй операнд — регистр, размер ясен и так, но с числом он обязателен: `mov DWORD PTR [ecx], 5`.

## Порядок байтов

```asm debug
        .globl  _main
_main:
        mov     DWORD PTR number, 0x12345678
        movzx   eax, BYTE PTR number        ; the first byte
        movzx   ecx, BYTE PTR number+3      ; the last one
        ret

        .bss
number: .space  4
```

Посмотрите на байты `number`: `78 56 34 12`. Младший байт — по младшему адресу, **little-endian**.

## Расширение

Короткое значение перед вычислениями расширяют до 32 битов:

- `movzx eax, BYTE PTR x` — нулями (*zero*), для `unsigned`;
- `movsx eax, BYTE PTR x` — знаковым битом (*sign*), для знаковых.

```asm
        .globl  _main
_main:
        movzx   eax, BYTE PTR value
        movsx   ecx, BYTE PTR value
        push    ecx
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 12
        mov     eax, 0
        ret

        .data
value:  .byte   0xFB
format: .asciz  "unsigned %d, signed %d\n"
```

Одни и те же биты — 251 или −5. Решает команда, а в Си её выбирает компилятор **по типу**.

## Адресация

Адрес в скобках может состоять из трёх частей:

```text
[ base + index * scale + displacement ]
```

`base` и `index` — регистры, `scale` — 1, 2, 4 или 8, `displacement` — число или метка. Это сделано для массивов и структур:

| В Си | Адрес |
|---|---|
| `table[2]` | `table+8` |
| `table[i]`, `int` | `table[ecx*4]` |
| `s[i]`, `char` | `text[ecx]` |
| `p->field` | `[eax+8]` |
| `p[i].field` | `[eax+ecx*8+4]` |

```asm debug
        .globl  _main
_main:
        mov     ecx, 2                      ; i
        mov     eax, DWORD PTR table[ecx*4] ; table[i]
        mov     edx, OFFSET FLAT:table      ; p = table
        add     eax, DWORD PTR [edx+4]      ; p[1]
        add     eax, DWORD PTR [edx+ecx*4+4]    ; p[i + 1]
        ret

        .data
table:  .long   10, 20, 30, 40
```

Шаг по массиву `int` — 4 байта: `add edx, 4` — это `p++` в Си.

## lea

`lea` (*load effective address*) **вычисляет адрес, но не обращается к памяти**:

```asm debug
        .globl  _main
_main:
        mov     ecx, 3
        lea     eax, table[ecx*4]       ; &table[3]
        mov     edx, 10
        lea     eax, [edx+edx*4]        ; edx * 5
        lea     eax, [eax+ecx+7]        ; eax + ecx + 7
        ret

        .data
table:  .long   1, 2, 3, 4
```

Поэтому `lea` любят компиляторы: это сложение и умножение в одной команде, и флаги она не портит.

> [!WARNING]
> Ошибка в размере не видна: `mov DWORD PTR letter, 5` запишет 4 байта поверх соседних переменных. Компилятор Си следит за этим по типам, в ассемблере следите вы.

```quiz
? Что делает `mov eax, OFFSET FLAT:x`?
+ кладёт в `eax` адрес `x`
- читает значение `x`
- записывает в `x`

? Какой байт лежит первым у числа 0x11223344 в памяти? (две цифры)
= 44

? Чем прочитать `signed char` в 32-битный регистр?
= movsx

? Адрес элемента `a[i]` массива `int`, если `i` в `ecx`?
+ `a[ecx*4]`
- `a[ecx]`
- `a+ecx`

? Обращается ли `lea` к памяти?
+ нет
- да
```

## Упражнения

````task
id: asm-ex-1-3
title: Упражнение A1-3. Обмен элементов массива
lang: asm
---
Программа читает два номера `i` и `j` (от 0 до 4) и печатает массив. Поменяйте местами `table[i]` и `table[j]`: номера уже лежат в `ecx` и `edx`.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:j
        push    OFFSET FLAT:i
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        mov     ecx, DWORD PTR i
        mov     edx, DWORD PTR j
        ; your code

        push    DWORD PTR table+16
        push    DWORD PTR table+12
        push    DWORD PTR table+8
        push    DWORD PTR table+4
        push    DWORD PTR table
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 24
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d"
output: .asciz  "%d %d %d %d %d\n"
table:  .long   10, 20, 30, 40, 50
i:      .long   0
j:      .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:j
        push    OFFSET FLAT:i
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        mov     ecx, DWORD PTR i
        mov     edx, DWORD PTR j
        mov     eax, DWORD PTR table[ecx*4]
        xchg    eax, DWORD PTR table[edx*4]
        mov     DWORD PTR table[ecx*4], eax

        push    DWORD PTR table+16
        push    DWORD PTR table+12
        push    DWORD PTR table+8
        push    DWORD PTR table+4
        push    DWORD PTR table
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 24
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d %d"
output: .asciz  "%d %d %d %d %d\n"
table:  .long   10, 20, 30, 40, 50
i:      .long   0
j:      .long   0
---rules
require /\[\s*(ecx|edx)\s*\*\s*4/ Используется адресация с множителем 4.
---tests
stdin: 0 4
stdout:
50 20 30 40 10
===
stdin: 2 1
stdout:
10 30 20 40 50
===
stdin: 3 3
stdout:
10 20 30 40 50
---hint
Прочитайте один элемент в `eax`, обменяйте `eax` с другим через `xchg` и запишите `eax` на место первого. Память с памятью одной командой обменять нельзя.
````

````task
id: asm-ex-1-4
title: Упражнение A1-4. Поле структуры
lang: asm
---
Записи массива `records` занимают по 8 байтов, как `struct { signed char id; short level; int value; }`: смещения полей 0, 2 и 4. Номер записи (0–2) в `ecx`. Вычислите `id + level + value` этой записи (знаки учитываются) и оставьте в `eax`.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:n
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     ecx, DWORD PTR n
        ; your code: the result in eax

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d"
output: .asciz  "%d\n"
        .align  4
records:
        .byte   1, 0
        .word   20
        .long   300
        .byte   -5, 0
        .word   -700
        .long   10000
        .byte   100, 0
        .word   30000
        .long   -1
n:      .long   0
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:n
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     ecx, DWORD PTR n
        movsx   eax, BYTE PTR records[ecx*8]
        movsx   edx, WORD PTR records[ecx*8+2]
        add     eax, edx
        add     eax, DWORD PTR records[ecx*8+4]

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d"
output: .asciz  "%d\n"
        .align  4
records:
        .byte   1, 0
        .word   20
        .long   300
        .byte   -5, 0
        .word   -700
        .long   10000
        .byte   100, 0
        .word   30000
        .long   -1
n:      .long   0
---rules
require /\bmovsx\b/ Короткие поля расширяются со знаком.
---tests
stdin: 0
stdout:
321
===
stdin: 1
stdout:
9295
===
stdin: 2
stdout:
30099
---hint
Адрес поля: `records[ecx*8+смещение]`. Короткие поля читает `movsx` с `BYTE PTR` и `WORD PTR`.
````
