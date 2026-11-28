---
id: emb-7-5
title: Разбор HardFault
summary: Обработчик ошибки из двух частей — команды на ассемблере выбирают стек по EXC_RETURN, функция на Си читает кадр; сохранённые PC и LR, поиск функции по адресу в map-файле, дамп в области ОЗУ, которую не трогает запуск, проверка ключом и контрольной суммой после сброса.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 9 «Getting into Trouble» (Debugging Hard Faults, Processor Registers: What Went Wrong?, Creating a Core Dump, Using the Core Dump), гл. 11 «Doing More with Less» (map-файл); Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 4 (4.3 «Схема памяти»)
---

White в гл. 9 предлагает три шага на случай, когда «всё пошло ужасно не так»: узнать от процессора, что случилось; найти на стеке, где программа была; сохранить это в особое место ОЗУ, чтобы после перезапуска записать в журнал. Что случилось, сообщают регистры из урока [Ошибки ядра](#/l/emb-7-4). Этот урок — о двух других шагах.

## Обработчик из двух частей

Обработчику нужен кадр исключения: в нём сохранённые `PC` (где случилась ошибка) и `LR` (откуда была вызвана функция). Но кадр лежит на одном из двух стеков, и какой — знает только `LR` обработчика, то есть EXC_RETURN (урок [Вход в исключение и выход из него](#/l/emb-7-3)). На Си это не выразить, поэтому начало обработчика пишут на ассемблере — несколько команд, которые передают адрес кадра функции на Си первым аргументом:

```asm norun
HardFault_Handler:
    tst     lr, #4              @ bit 2 of EXC_RETURN: which stack holds the frame?
    ite     eq
    mrseq   r0, msp             @ 0: main stack
    mrsne   r0, psp             @ 1: process stack (an RTOS task)
    mov     r1, lr              @ second argument: EXC_RETURN itself
    b       hardfault_c         @ never returns
```

Функция на Си получает указатель на кадр и читает его как массив слов — порядок тот же, что в таблице урока [Контекст и переключение задач](#/l/emb-5-2):

```c norun
enum { FR_R0, FR_R1, FR_R2, FR_R3, FR_R12, FR_LR, FR_PC, FR_XPSR };

void hardfault_c(const uint32_t *frame, uint32_t exc_return)
{
    coredump_save(frame[FR_PC], frame[FR_LR], frame, exc_return);
    SCB_AIRCR = 0x05FA0004u;            /* VECTKEY + SYSRESETREQ: reset the chip */
    for (;;) {
    }
}
```

Сохранённый `PC` — адрес команды, на которой случилась ошибка (кроме неточной ошибки шины). Сохранённый `LR` — адрес возврата **из той функции**, которая выполнялась, то есть место в вызвавшей её функции. Его младший бит — уже знакомый бит Thumb. Если ошибка случилась в самом обработчике прерывания, в `LR` окажется EXC_RETURN, и тогда цепочку продолжает следующий кадр на стеке.

Сразу после ошибки стек может быть испорчен, поэтому обработчик делает как можно меньше: не вызывает `printf`, не пишет во флеш-память и не ждёт передачи по UART. Обработчик MemManage или BusFault может попробовать продолжить работу, а у HardFault разумный выход один — сохранить сведения и перезапустить систему.

## Адрес — в имя функции

По одному числу `PC = 0x08000A4C` ничего не понять. Компоновщик пишет **map-файл** со списком символов: адрес начала и размер каждой функции. Функция, в которой лежит адрес, — та, у которой начало не больше адреса, а начало плюс размер больше. Утилита `arm-none-eabi-addr2line -e firmware.elf 0x08000A4C` делает то же самое по отладочной информации и называет ещё и строку исходного файла. White советует хранить map-файл вместе с каждой выпущенной прошивкой: без него адреса из дампа, пришедшего из эксплуатации, уже не расшифровать.

## Дамп, который переживает сброс

Сохранить сведения некуда: флеш-память писать в обработчике ошибки опасно, стек мог быть испорчен, а глобальные переменные после перезапуска заново обнулит или заполнит код запуска (урок [До main](#/l/emb-2-1)). White выход описывает так: отрезать от ОЗУ небольшой кусок, который программа не использует, и сказать компоновщику, что запуск его не трогает:

```c norun
/* linker script: a region outside .data and .bss, not cleared at startup
 *   MEMORY { RAM (rwx) : ORIGIN = 0x20000000, LENGTH = 128K - 256
 *            DUMP (rw) : ORIGIN = 0x2001FF00, LENGTH = 256 }
 *   .noinit (NOLOAD) : { *(.noinit) } > DUMP
 */
static uint32_t coredump[COREDUMP_WORDS] __attribute__((section(".noinit")));
```

После включения питания в этой памяти мусор, поэтому дамп помечают **ключом** — числом, которое вряд ли окажется там случайно (не все нули и не все единицы), — и проверяют контрольной суммой. После перезапуска программа ищет ключ, записывает найденное в журнал и **стирает** ключ, чтобы следующий сброс не сообщил о той же ошибке ещё раз.

Модель ниже проходит весь путь: «стек» — массив, ошибка — заполненный кадр на нём, перезапуск — повторная инициализация обычных переменных, а массив `noinit` при этом сохраняется:

```c
#include <stdio.h>
#include <stdint.h>

#define DUMP_KEY 0xC0DEDEADu

enum { FR_R0, FR_R1, FR_R2, FR_R3, FR_R12, FR_LR, FR_PC, FR_XPSR };
enum { D_KEY, D_PC, D_LR, D_SP, D_CHECK, D_WORDS };

struct symbol {
    uint32_t start;
    uint32_t size;
    const char *name;
};

/* What the map file says (sorted by address). */
static const struct symbol map[] = {
    { 0x080001C0u, 0x4Cu, "Reset_Handler" },
    { 0x08000300u, 0x60u, "main" },
    { 0x08000A30u, 0x40u, "uart_write" },
    { 0x08000A70u, 0x28u, "log_line" },
};

static uint32_t noinit[D_WORDS];        /* survives the reset: startup code skips it */
static uint32_t ram_stack[64];          /* the main stack */
static unsigned boot_count;             /* ordinary .bss variable: cleared at every start */

static uint32_t dump_check(const uint32_t *d)
{
    return d[D_KEY] ^ d[D_PC] ^ d[D_LR] ^ d[D_SP] ^ 0xA5A5A5A5u;
}

static void name_of(uint32_t addr, char *out, size_t size)
{
    addr &= ~1u;                        /* drop the Thumb bit of an LR value */
    for (unsigned i = 0u; i < sizeof map / sizeof map[0]; i++) {
        if (addr >= map[i].start && addr - map[i].start < map[i].size) {
            snprintf(out, size, "%s+0x%lX", map[i].name, (unsigned long)(addr - map[i].start));
            return;
        }
    }
    snprintf(out, size, "?");
}

/* The C part of HardFault_Handler: frame points at the saved R0. */
static void hardfault_c(const uint32_t *frame, uint32_t frame_address)
{
    noinit[D_KEY] = DUMP_KEY;
    noinit[D_PC] = frame[FR_PC];
    noinit[D_LR] = frame[FR_LR];
    noinit[D_SP] = frame_address;
    noinit[D_CHECK] = dump_check(noinit);
    printf("fault! saving the dump, resetting\n");
}

/* What runs after every reset, before the application. */
static void startup_and_report(void)
{
    char where[48];

    boot_count = 0u;                    /* startup clears .bss ... */
    boot_count++;
    for (unsigned i = 0u; i < 64u; i++) {
        ram_stack[i] = 0u;              /* ... the stack is garbage too, but noinit is not touched */
    }
    if (noinit[D_KEY] != DUMP_KEY) {
        printf("boot %u: clean start\n", boot_count);
        return;
    }
    if (noinit[D_CHECK] != dump_check(noinit)) {
        printf("boot %u: dump damaged\n", boot_count);
    } else {
        name_of(noinit[D_PC], where, sizeof where);
        printf("boot %u: last fault at PC 0x%08lX = %s\n", boot_count,
               (unsigned long)noinit[D_PC], where);
        name_of(noinit[D_LR], where, sizeof where);
        printf("        called from LR 0x%08lX = %s, frame at 0x%08lX\n",
               (unsigned long)noinit[D_LR], where, (unsigned long)noinit[D_SP]);
    }
    noinit[D_KEY] = 0u;                 /* report once */
}

int main(void)
{
    uint32_t *frame = &ram_stack[40];   /* the exception frame the CPU pushed */

    noinit[D_KEY] = 0x12345678u;        /* garbage after power-up */
    startup_and_report();

    frame[FR_PC] = 0x08000A4Cu;         /* inside uart_write */
    frame[FR_LR] = 0x08000A83u;         /* return address into log_line */
    frame[FR_XPSR] = 0x01000000u;
    hardfault_c(frame, 0x2001FF60u);

    startup_and_report();               /* after the reset */
    startup_and_report();               /* the next reset: nothing to report */
    return 0;
}
```

Функция `uart_write` упала на смещении `0x1C`, а вызвала её `log_line` — эти две строки уже говорят разработчику, где искать. Второй перезапуск ничего не сообщает: ключ стёрт после первого отчёта. И обратите внимание на номер загрузки: обычная переменная `boot_count` после каждого сброса снова начинается с нуля, поэтому все три строки говорят `boot 1`. Счётчик перезапусков, если он нужен, кладут туда же, в `.noinit`, рядом с дампом.

> [!NOTE]
> White советует класть в дамп всё, что может помочь, — и сверх регистров: например, последнее измерение напряжения питания. Сбой, похожий на ошибку в программе, иногда оказывается просевшей батареей.

```quiz
? Зачем начало обработчика HardFault пишут на ассемблере?
+ чтобы по биту 2 EXC_RETURN выбрать MSP или PSP и передать адрес кадра функции на Си
- функции на Си не могут быть обработчиками исключений
- чтобы сохранить регистры FPU

? Сохранённый LR в кадре равен 0x08000A83. Что это значит?
+ адрес возврата в вызвавшую функцию, младший бит — бит Thumb
- адрес команды, на которой случилась ошибка
- значение EXC_RETURN

? Почему дамп нельзя хранить в обычной глобальной переменной?
+ после сброса код запуска обнулит её или запишет начальное значение
- глобальные переменные лежат во флеш-памяти
- обработчик ошибки не видит глобальных переменных

? Зачем после отчёта стирать ключ дампа?
+ чтобы следующий сброс не сообщил о той же ошибке снова
- чтобы освободить память для стека
- иначе контрольная сумма не сойдётся
```

## Упражнения

````task
id: emb-ex-7-9
title: Упражнение E7-9. Адрес из дампа — в имя функции
---
Ввод: число символов `n` (до 32), затем `n` строк `start size name` из map-файла (`start` и `size` — шестнадцатеричные, имена до 31 символа, **порядок любой**), затем адреса из дампа в шестнадцатеричном виде до конца ввода.

Для каждого адреса напечатайте `0x........ NAME+0xOFF` (смещение шестнадцатеричное, без ведущих нулей, заглавными буквами) или `0x........ ?`, если адрес не попал ни в одну функцию. Перед поиском сбросьте у адреса младший бит (бит Thumb), но печатайте адрес так, как он пришёл. Функции не пересекаются. Отсортируйте символы по адресу и ищите **двоичным поиском**: последний символ, чей `start` не больше адреса.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

struct symbol {
    uint32_t start;
    uint32_t size;
    char name[32];
};

static struct symbol map[32];
static unsigned count;

/* Returns the symbol that contains addr, or NULL. */
static const struct symbol *find(uint32_t addr)
{
    (void)addr;
    return NULL;                        /* your code */
}

int main(void)
{
    unsigned long start, size, addr;

    if (scanf("%u", &count) != 1 || count > 32u) {
        return 1;
    }
    for (unsigned i = 0u; i < count; i++) {
        if (scanf("%lx %lx %31s", &start, &size, map[i].name) != 3) {
            return 1;
        }
        map[i].start = (uint32_t)start;
        map[i].size = (uint32_t)size;
    }
    /* your code: sort map */
    while (scanf("%lx", &addr) == 1) {
        const struct symbol *s = find((uint32_t)addr);

        if (s == NULL) {
            printf("0x%08lX ?\n", addr);
        } else {
            printf("0x%08lX %s+0x%lX\n", addr, s->name,
                   (unsigned long)(((uint32_t)addr & ~1u) - s->start));
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

struct symbol {
    uint32_t start;
    uint32_t size;
    char name[32];
};

static struct symbol map[32];
static unsigned count;

static int by_start(const void *a, const void *b)
{
    uint32_t x = ((const struct symbol *)a)->start;
    uint32_t y = ((const struct symbol *)b)->start;

    return (x > y) - (x < y);
}

/* Returns the symbol that contains addr, or NULL. */
static const struct symbol *find(uint32_t addr)
{
    unsigned lo = 0u;
    unsigned hi = count;                /* answer is in [lo, hi): last start <= addr */

    addr &= ~1u;
    if (count == 0u || addr < map[0].start) {
        return NULL;
    }
    while (hi - lo > 1u) {
        unsigned mid = lo + (hi - lo) / 2u;

        if (map[mid].start <= addr) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    if (addr - map[lo].start < map[lo].size) {
        return &map[lo];
    }
    return NULL;
}

int main(void)
{
    unsigned long start, size, addr;

    if (scanf("%u", &count) != 1 || count > 32u) {
        return 1;
    }
    for (unsigned i = 0u; i < count; i++) {
        if (scanf("%lx %lx %31s", &start, &size, map[i].name) != 3) {
            return 1;
        }
        map[i].start = (uint32_t)start;
        map[i].size = (uint32_t)size;
    }
    qsort(map, count, sizeof map[0], by_start);
    while (scanf("%lx", &addr) == 1) {
        const struct symbol *s = find((uint32_t)addr);

        if (s == NULL) {
            printf("0x%08lX ?\n", addr);
        } else {
            printf("0x%08lX %s+0x%lX\n", addr, s->name,
                   (unsigned long)(((uint32_t)addr & ~1u) - s->start));
        }
    }
    return 0;
}
---rules
require /qsort\s*\(/ Sort the symbols with qsort
---tests
stdin: 4 08000A70 28 log_line 080001C0 4C Reset_Handler 08000A30 40 uart_write 08000300 60 main 08000A4C 08000A83 08000300 0800035F
stdout:
0x08000A4C uart_write+0x1C
0x08000A83 log_line+0x12
0x08000300 main+0x0
0x0800035F main+0x5E
===
stdin: 3 08001000 100 spi_xfer 08000800 20 tick_isr 08000820 10 idle 08000100 08000830 0800081F 08001100 080010FF
stdout:
0x08000100 ?
0x08000830 ?
0x0800081F tick_isr+0x1E
0x08001100 ?
0x080010FF spi_xfer+0xFE
===
stdin: 1 08000400 4 nop_loop 08000403 08000404 08000401
stdout:
0x08000403 nop_loop+0x2
0x08000404 ?
0x08000401 nop_loop+0x0
---hint
Сортировка: `qsort` со сравнением по `start` (без вычитания: `(x > y) - (x < y)`, иначе переполнение). Поиск: держите `lo` — последний известный символ с `start <= addr`, и `hi` — первый, у которого больше. В конце проверьте, что адрес меньше `start + size`.
````

````task
id: emb-ex-7-10
title: Упражнение E7-10. Дамп с ключом и контрольной суммой
---
Дамп — пять слов в памяти, которую не трогает запуск: ключ, `PC`, `LR`, `CFSR` и контрольная сумма. Сумма — исключающее ИЛИ первых четырёх слов с числом `0xA5A5A5A5`; ключ — `0xC0DEDEAD`. В начале все слова равны 0. Ввод — команды до конца ввода:

- `fault PC LR CFSR` (шестнадцатеричные) — обработчик ошибки записывает дамп; печать `saved`;
- `poke I X` — слово `I` (0…4) получает значение `X` (так моделируются помехи и мусор после включения питания);
- `boot` — запуск после сброса: если ключ неверный — `clean boot`; если ключ верный, а сумма нет — `dump damaged`; иначе `fault: PC 0x........ LR 0x........ CFSR 0x........`. В двух последних случаях ключ после этого обнуляется.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define DUMP_KEY 0xC0DEDEADu

enum { D_KEY, D_PC, D_LR, D_CFSR, D_CHECK, D_WORDS };

static uint32_t noinit[D_WORDS];

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        /* your code */
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define DUMP_KEY 0xC0DEDEADu

enum { D_KEY, D_PC, D_LR, D_CFSR, D_CHECK, D_WORDS };

static uint32_t noinit[D_WORDS];

static uint32_t dump_check(void)
{
    return noinit[D_KEY] ^ noinit[D_PC] ^ noinit[D_LR] ^ noinit[D_CFSR] ^ 0xA5A5A5A5u;
}

/* Called from the fault handler. */
static void dump_save(uint32_t pc, uint32_t lr, uint32_t cfsr)
{
    noinit[D_KEY] = DUMP_KEY;
    noinit[D_PC] = pc;
    noinit[D_LR] = lr;
    noinit[D_CFSR] = cfsr;
    noinit[D_CHECK] = dump_check();
}

/* Called once after every reset. */
static void dump_report(void)
{
    if (noinit[D_KEY] != DUMP_KEY) {
        printf("clean boot\n");
        return;
    }
    if (noinit[D_CHECK] != dump_check()) {
        printf("dump damaged\n");
    } else {
        printf("fault: PC 0x%08lX LR 0x%08lX CFSR 0x%08lX\n", (unsigned long)noinit[D_PC],
               (unsigned long)noinit[D_LR], (unsigned long)noinit[D_CFSR]);
    }
    noinit[D_KEY] = 0u;
}

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        unsigned long a, b, c;

        if (strcmp(cmd, "fault") == 0 && scanf("%lx %lx %lx", &a, &b, &c) == 3) {
            dump_save((uint32_t)a, (uint32_t)b, (uint32_t)c);
            printf("saved\n");
        } else if (strcmp(cmd, "poke") == 0 && scanf("%lu %lx", &a, &b) == 2) {
            if (a < (unsigned long)D_WORDS) {
                noinit[a] = (uint32_t)b;
            }
        } else if (strcmp(cmd, "boot") == 0) {
            dump_report();
        }
    }
    return 0;
}
---tests
stdin: boot fault 08000A4C 08000A83 00020000 boot boot
stdout:
clean boot
saved
fault: PC 0x08000A4C LR 0x08000A83 CFSR 0x00020000
clean boot
===
stdin: fault 08000100 080002F1 02000000 poke 1 08000104 boot boot
stdout:
saved
dump damaged
clean boot
===
stdin: poke 0 C0DEDEAD boot poke 0 C0DEDEAD poke 4 65 boot fault 1 2 3 fault 4 5 6 boot
stdout:
dump damaged
dump damaged
saved
saved
fault: PC 0x00000004 LR 0x00000005 CFSR 0x00000006
---hint
Опишите две функции: `dump_save` записывает ключ, три значения и сумму; `dump_report` проверяет ключ, затем сумму и обнуляет ключ, если он был верным. Сумму считайте одной функцией в обоих местах.
````
