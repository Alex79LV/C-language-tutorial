---
id: asm-3-2
title: Прерывания 8086
summary: Что делает команда int, таблица векторов, iret, услуги BIOS, свой обработчик, перехват чужого, ошибка деления, прямой доступ к памяти и порты, связь с прерываниями микроконтроллера.
sources: «The 80x86 IBM PC and Compatible Computers» (4-е изд.), гл. 14; справка emu8086 (список прерываний); «X86 Assembly Language and C Fundamentals», гл. 16; Irvine, гл. 17
---

## Что делает int

`int n` — вызов функции по **номеру**. Процессор

1. кладёт в стек флаги, `cs` и `ip`;
2. запрещает прерывания;
3. берёт адрес обработчика из **таблицы векторов**: по адресу `n * 4` лежат смещение и сегмент;
4. прыгает туда.

Обработчик заканчивается командой `iret`: она снимает `ip`, `cs` и флаги.

То же самое происходит при **аппаратном** прерывании — от клавиатуры, таймера, порта, — только сигнал приходит снаружи, между двумя командами программы.

## Таблица векторов

Первый килобайт памяти — 256 адресов по 4 байта. Посмотрим, куда ведёт `int 21h` (21h · 4 = 84h):

```asm cpu="8086" debug
        org 100h

        xor ax, ax
        mov es, ax              ; segment 0
        mov bx, es:[84h]        ; offset of the handler
        mov dx, es:[86h]        ; its segment
        ret
```

В настоящем DOS там адрес внутри операционной системы; в эмуляторе — F000:0021, служебная область.

## Свой обработчик

Прерывание с номером 60h никем не занято. Запишем в его вектор свой адрес:

```asm cpu="8086" debug
        org 100h

        xor ax, ax
        mov es, ax
        mov ax, OFFSET triple
        mov es:[180h], ax       ; 60h * 4 = 180h
        mov es:[182h], cs

        mov bx, 7
        int 60h                 ; 21
        int 60h                 ; 63
        ret

triple: push ax                 ; a handler saves what it changes
        mov ax, bx
        add bx, ax
        add bx, ax
        pop ax
        iret
```

Пройдите по шагам и посмотрите на стек: при `int` там появляются **три** слова, а не одно. `ret` вместо `iret` оставил бы в стеке лишнее.

Обработчик, который может сработать в любой момент, обязан сохранить **все** регистры, которые меняет, — программа о нём не знает.

## Перехват

Можно заменить существующий обработчик, а старый вызвать. Вот перехват ошибки деления (`int 0`): без него программа остановилась бы.

```asm cpu="8086"
        org 100h

        xor ax, ax
        mov es, ax
        mov ax, OFFSET on_div
        mov es:[0], ax
        mov es:[2], cs

        mov ax, 1000
        mov bl, 2
        div bl                  ; 500 does not fit in al
        mov ah, 09h
        mov dx, OFFSET after
        int 21h
        ret

on_div: push ax
        push dx
        mov ah, 09h
        mov dx, OFFSET text
        int 21h
        pop dx
        pop ax
        iret

text    db "division error", 0Dh, 0Ah, "$"
after   db "still running", 0Dh, 0Ah, "$"
```

На 8086 адрес возврата указывает **на следующую** команду, и программа идёт дальше. На 286 и новее — на саму команду деления: без поправки адреса она повторилась бы бесконечно. Именно так операционные системы ловят ошибки программ.

## BIOS

BIOS — программы в постоянной памяти компьютера:

| Прерывание | Услуга |
|---|---|
| `int 10h`, `ah` = 0Eh | напечатать символ `al` |
| `int 16h`, `ah` = 00h | ждать клавишу: код в `al` |
| `int 1Ah`, `ah` = 00h | счётчик тиков (18,2 в секунду) |

```asm cpu="8086" stdin="abc"
        org 100h

        mov cx, 3
next:   mov ah, 00h
        int 16h                 ; wait for a key
        sub al, 32              ; upper case
        mov ah, 0Eh
        int 10h                 ; print
        loop next
        ret
```

## Порты

Кроме памяти, у x86 есть отдельное пространство **портов**: команды `in al, порт` и `out порт, al`. Через них управляют контроллером прерываний, таймером, клавиатурой. У большинства микроконтроллеров портов нет: регистры периферии лежат в общей памяти, и обращаются к ним через указатели (`volatile`).

## Как это связано с Си

| 8086 | Микроконтроллер и Си |
|---|---|
| таблица векторов с адреса 0 | массив указателей на функции в начале флеша |
| `iret` | особый выход из функции-обработчика |
| сохранение регистров | компилятор добавляет сам (`__interrupt`, `ISR`) |
| `cli` и `sti` | `__disable_irq()` и `__enable_irq()` |

Уроки [Прерывания](#/l/emb-2-3) и [Прерывания на учебной плате](#/l/irq-basics) описывают то же самое с другой стороны.

```quiz
? По какому адресу лежит вектор прерывания 9 (шестнадцатеричный, без h)?
= 24

? Сколько слов кладёт в стек команда `int`?
= 3

? Чем заканчивается обработчик?
= iret

? Какие регистры сохраняет обработчик?
+ все, которые меняет
- только `ax`
- никакие

? Что соответствует таблице векторов в прошивке на Си?
+ массив указателей на функции
- таблица символов
- секция `.bss`
```

## Упражнения

````task
id: asm-ex-3-3
title: Упражнение A3-3. Своё прерывание печати
lang: asm
cpu: 8086
---
Сделайте прерывание 61h: оно печатает число из `bl` (0–9) и пробел. Все регистры, кроме флагов, должны остаться прежними. Основная программа уже написана: она вызывает прерывание для 1, 2, …, 9. Установите вектор и напишите обработчик.
---starter
        org 100h

        ; set the vector of the interrupt 61h here

        mov cx, 9
        mov bl, 1
        mov ax, 1234h
        mov dx, 5678h
next:   int 61h
        inc bl
        loop next
        cmp ax, 1234h
        jne bad
        cmp dx, 5678h
        jne bad
        ret
bad:    mov dl, '!'
        mov ah, 02h
        int 21h
        ret

print:  iret
---solution
        org 100h

        xor ax, ax
        mov es, ax
        mov ax, OFFSET print
        mov es:[184h], ax       ; 61h * 4
        mov es:[186h], cs

        mov cx, 9
        mov bl, 1
        mov ax, 1234h
        mov dx, 5678h
next:   int 61h
        inc bl
        loop next
        cmp ax, 1234h
        jne bad
        cmp dx, 5678h
        jne bad
        ret
bad:    mov dl, '!'
        mov ah, 02h
        int 21h
        ret

print:  push ax
        push dx
        mov dl, bl
        add dl, '0'
        mov ah, 02h
        int 21h
        mov dl, ' '
        int 21h
        pop dx
        pop ax
        iret
---rules
require /\biret\b/ Обработчик заканчивается `iret`.
require /\bpush\b[\s\S]*\bpop\b/ Регистры сохраняются.
---tests
stdout:
1 2 3 4 5 6 7 8 9
---hint
Вектор: смещение по адресу 0:184h, сегмент — 0:186h. В обработчике сохраните `ax` и `dx`.
````

````task
id: asm-ex-3-4
title: Упражнение A3-4. Сколько раз
lang: asm
cpu: 8086
---
Перехватите прерывание 62h так, чтобы оно считало свои вызовы в переменной `count` и ничего не меняло в регистрах. Программа читает символы (функция 08h) до Enter и вызывает `int 62h` для каждой **цифры**; в конце печатает счётчик (он не больше 9).
---starter
        org 100h

        ; set the vector of the interrupt 62h here

read:   mov ah, 08h
        int 21h
        ; your code

        ret

count   db 0
---solution
        org 100h

        xor ax, ax
        mov es, ax
        mov ax, OFFSET on_call
        mov es:[188h], ax       ; 62h * 4
        mov es:[18Ah], cs

read:   mov ah, 08h
        int 21h
        cmp al, 0Dh
        je  show
        cmp al, '0'
        jb  read
        cmp al, '9'
        ja  read
        int 62h
        jmp read

show:   mov dl, [count]
        add dl, '0'
        mov ah, 02h
        int 21h
        ret

on_call:
        inc byte ptr [count]
        iret

count   db 0
---rules
require /int\s+62h/ Вызывается `int 62h`.
require /\biret\b/ Обработчик заканчивается `iret`.
---tests
stdin: a1b22c
stdout:
3
===
stdin: none
stdout:
0
===
stdin: 123456789
stdout:
9
---hint
Обработчик из двух команд: увеличить переменную и `iret`. Память можно увеличить прямо: `inc byte ptr [count]`.
````
