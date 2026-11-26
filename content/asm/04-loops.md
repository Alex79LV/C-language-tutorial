---
id: asm-1-4
title: Циклы, массивы и строки
summary: while и for на переходах, обратный счёт и jnz, команда loop, обход массива по индексу и по указателю, строки до нулевого байта, вложенные циклы, строковые команды с rep.
sources: Падарян, лекция 7; Irvine, гл. 4.5, 6.3 и 9; «X86 Assembly Language and C Fundamentals», гл. 6, 13, 14; Yurichev «Understanding Assembly Language», «Loops»
---

## Цикл — это переход назад

```asm debug
        .globl  _main
_main:
        mov     eax, 0              ; sum = 0
        mov     ecx, 1              ; i = 1
again:
        cmp     ecx, 10
        jg      done                ; while (i <= 10)
        add     eax, ecx            ;     sum += i
        inc     ecx                 ;     i++
        jmp     again
done:
        ret
```

Проверка стоит **до** тела: так устроены `while` и `for`. Если проверку поставить в конец, получится `do-while` — и одним переходом меньше. Поэтому компиляторы часто проверяют условие один раз до цикла, а дальше — внизу.

## Обратный счёт

Если порядок не важен, считать удобнее **вниз до нуля**: `dec` сам ставит `ZF`, отдельный `cmp` не нужен.

```asm
        .globl  _main
_main:
        mov     eax, 0
        mov     ecx, 10
again:
        add     eax, ecx
        dec     ecx
        jnz     again               ; until ecx = 0

        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
format: .asciz  "%d\n"
```

Есть и команда `loop метка` — «уменьшить `ecx` и прыгнуть, если не ноль». Она короче, но на современных процессорах медленнее пары `dec`/`jnz`.

> [!WARNING]
> Если в начале `ecx` равен нулю, цикл выполнится 4 294 967 296 раз: `dec` превратит 0 в наибольшее число. Перед таким циклом проверяют ноль: `test ecx, ecx` / `jz done`.

## Массив

По **индексу**:

```asm debug
        .globl  _main
_main:
        mov     eax, 0              ; sum
        mov     ecx, 0              ; i
next:
        cmp     ecx, 5
        jge     done
        add     eax, DWORD PTR numbers[ecx*4]
        inc     ecx
        jmp     next
done:
        ret

        .data
numbers: .long  10, 20, 30, 40, 50
```

По **указателю** — с концом массива вместо счётчика:

```asm debug
        .globl  _main
_main:
        mov     eax, 0
        mov     edx, OFFSET FLAT:numbers        ; p
next:
        cmp     edx, OFFSET FLAT:numbers+20     ; p != numbers + 5
        je      done
        add     eax, DWORD PTR [edx]            ; *p
        add     edx, 4                          ; p++
        jmp     next
done:
        ret

        .data
numbers: .long  10, 20, 30, 40, 50
```

Сравните с Си: это буквально `a[i]` и `*p++`.

## Строка

Строка кончается нулевым байтом:

```asm debug
        .globl  _main
_main:
        mov     ecx, 0              ; length
next:
        cmp     BYTE PTR text[ecx], 0
        je      done
        inc     ecx
        jmp     next
done:
        push    ecx
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
text:   .asciz  "assembly"
format: .asciz  "%d\n"
```

Перевод в заглавные — чтение, проверка, запись:

```asm
        .globl  _main
_main:
        mov     edx, OFFSET FLAT:text
next:
        mov     al, BYTE PTR [edx]
        test    al, al
        jz      done
        cmp     al, 'a'
        jb      skip
        cmp     al, 'z'
        ja      skip
        sub     al, 32
        mov     BYTE PTR [edx], al
skip:
        inc     edx
        jmp     next
done:
        push    OFFSET FLAT:text
        call    _puts
        add     esp, 4
        mov     eax, 0
        ret

        .data
text:   .asciz  "Hello, World 42"
```

## Строковые команды

Для работы с блоками памяти есть особые команды. Они берут адрес источника из `esi`, приёмника — из `edi` и сами сдвигают их:

| Команда | Действие |
|---|---|
| `movsb`, `movsd` | `*edi++ = *esi++` (байт, 4 байта) |
| `stosb`, `stosd` | `*edi++ = al` (`eax`) |
| `lodsb`, `lodsd` | `al` (`eax`) `= *esi++` |
| `scasb` | сравнить `al` с `*edi++` |
| `cmpsb` | сравнить `*esi++` с `*edi++` |

Приставка `rep` повторяет команду `ecx` раз, `repe` — пока равны, `repne` — пока не равны.

```asm debug
        .globl  _main
_main:
        push    esi
        push    edi
        mov     esi, OFFSET FLAT:source
        mov     edi, OFFSET FLAT:target
        mov     ecx, 6              ; 5 letters and the zero byte
        cld                         ; forward
        rep movsb
        push    OFFSET FLAT:target
        call    _puts
        add     esp, 4
        pop     edi
        pop     esi
        mov     eax, 0
        ret

        .data
source: .asciz  "bytes"
        .bss
target: .space  20
```

`esi`, `edi`, `ebx` и `ebp` функция обязана вернуть такими, какими получила, поэтому их сохраняют: `push` в начале, `pop` в конце в обратном порядке. Подробнее — через урок.

```quiz
? Какая команда заканчивает цикл с обратным счётом после `dec ecx`?
= jnz

? Сколько раз выполнится `again: dec ecx` / `jnz again`, если сначала `ecx` = 0?
+ 2³² раз
- 0
- 1

? На сколько увеличить указатель на `int`, чтобы перейти к следующему элементу?
= 4

? Что делает `rep movsb`?
+ копирует `ecx` байтов из `[esi]` в `[edi]`
- копирует 4 байта
- сравнивает строки

? Какие регистры функция обязана сохранить?
+ `ebx`, `esi`, `edi`, `ebp`
- `eax`, `ecx`, `edx`
- никакие
```

## Упражнения

````task
id: asm-ex-1-7
title: Упражнение A1-7. Сколько раз
lang: asm
---
Программа читает слово в `text` и букву (её код в `letter`). Посчитайте, сколько раз буква встречается в слове; результат — в `eax`.
---starter
        .globl  _main
_main:
        push    OFFSET FLAT:letter
        push    OFFSET FLAT:text
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        mov     dl, BYTE PTR letter
        ; your code: the result in eax

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%99s %c"
output: .asciz  "%d\n"
        .bss
text:   .space  100
letter: .space  4
---solution
        .globl  _main
_main:
        push    OFFSET FLAT:letter
        push    OFFSET FLAT:text
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 12
        mov     dl, BYTE PTR letter
        mov     eax, 0
        mov     ecx, OFFSET FLAT:text
next:
        cmp     BYTE PTR [ecx], 0
        je      done
        cmp     BYTE PTR [ecx], dl
        jne     skip
        inc     eax
skip:
        inc     ecx
        jmp     next
done:
        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        mov     eax, 0
        ret

        .data
input:  .asciz  "%99s %c"
output: .asciz  "%d\n"
        .bss
text:   .space  100
letter: .space  4
---tests
stdin: banana a
stdout:
3
===
stdin: assembly s
stdout:
2
===
stdin: xyz a
stdout:
0
---hint
Указатель в `ecx`, счётчик в `eax`, буква в `dl`. Конец — нулевой байт.
````

````task
id: asm-ex-1-8
title: Упражнение A1-8. Номер наименьшего
lang: asm
---
Программа читает `n` (от 1 до 20) и `n` чисел в массив `table`. Найдите **номер** (с нуля) наименьшего элемента; если таких несколько — первого. `n` лежит в `count`, результат — в `eax`. Регистры `ebx`, `esi`, `edi` уже сохранены: ими можно пользоваться.
---starter
        .globl  _main
_main:
        push    ebx
        push    esi
        push    edi
        push    OFFSET FLAT:count
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     esi, 0
read:
        cmp     esi, DWORD PTR count
        jge     ready
        lea     eax, table[esi*4]
        push    eax
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        inc     esi
        jmp     read
ready:
        ; your code: the index in eax

        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        pop     edi
        pop     esi
        pop     ebx
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d"
output: .asciz  "%d\n"
        .bss
count:  .space  4
table:  .space  80
---solution
        .globl  _main
_main:
        push    ebx
        push    esi
        push    edi
        push    OFFSET FLAT:count
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        mov     esi, 0
read:
        cmp     esi, DWORD PTR count
        jge     ready
        lea     eax, table[esi*4]
        push    eax
        push    OFFSET FLAT:input
        call    _scanf
        add     esp, 8
        inc     esi
        jmp     read
ready:
        mov     eax, 0                  ; the index of the smallest
        mov     ebx, DWORD PTR table    ; the smallest
        mov     ecx, 1
next:
        cmp     ecx, DWORD PTR count
        jge     found
        cmp     DWORD PTR table[ecx*4], ebx
        jge     skip
        mov     ebx, DWORD PTR table[ecx*4]
        mov     eax, ecx
skip:
        inc     ecx
        jmp     next
found:
        push    eax
        push    OFFSET FLAT:output
        call    _printf
        add     esp, 8
        pop     edi
        pop     esi
        pop     ebx
        mov     eax, 0
        ret

        .data
input:  .asciz  "%d"
output: .asciz  "%d\n"
        .bss
count:  .space  4
table:  .space  80
---tests
stdin: 5\n4 2 9 2 7
stdout:
1
===
stdin: 1\n100
stdout:
0
===
stdin: 4\n-1 -5 3 -8
stdout:
3
---hint
Храните и номер, и само наименьшее. Сравнение строгое: равный элемент не заменяет найденный.
````
