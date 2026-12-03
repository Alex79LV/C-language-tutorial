---
id: tool-3-4
title: Данные и память в gdb
summary: print со структурами и массивами; форматы /x /t /o /d /u; массив из указателя — оператор @ и его ловушка; ptype и whatis; x — сырая память по адресу (x/8xb, x/2xw), байты-дыры структуры и порядок байтов; set var и call; регистры; что видно при -O2 — встроенные функции и <optimized out>.
sources: Zhirkov I. «Low-Level Programming» (2017), прил. A «Using gdb»; Jones L. «Mastering System Programming with C» (2024), 10.2 «Using gdb for Interactive Debugging»; руководство «Debugging with GDB», гл. «Examining Data» (Output Formats, Artificial Arrays, Examining Memory)
---

Отладчик полезен ровно настолько, насколько хорошо вы умеете спрашивать. Здесь — как смотреть данные в нужном виде, от полей структуры до отдельных байтов. Пример — `data.c` из прошлого урока, программа остановлена на строке 25 (`break 25`, `run`): цикл уже прошёл, все `volts` посчитаны.

## Структуры и массивы

```text
(gdb) print log[2]
$1 = {raw = 4095, offset = 0 '\000', volts = 3.29999995}
(gdb) print log[2]@2
$2 = {{raw = 4095, offset = 0 '\000', volts = 3.29999995}, {raw = 512, offset = 2 '\002', volts = 0.414212465}}
(gdb) ptype log
type = struct reading {
    uint16_t raw;
    int8_t offset;
    float volts;
} [5]
(gdb) whatis log[1].offset
type = int8_t
(gdb) print sizeof(struct reading)
$3 = 8
```

- Структура печатается целиком, с именами полей. Поле `int8_t` gdb показывает и как число, и как символ: для него это `signed char`.
- `ptype` раскрывает тип полностью, `whatis` называет его одним словом. Это помогает, когда в чужом коде всё спрятано за `typedef`.
- `3.29999995` вместо `3.3`: так `float` хранит число на самом деле (урок [Вещественные числа](#/l/floating-types)).

Оператор **`@`** превращает «первый элемент» в массив: `print arr[0]@N` — N элементов подряд. Он нужен, когда у вас только указатель: `print *p@10` покажет 10 значений, на которые указывает `p`. Ведь `print p` даст лишь адрес.

> [!WARNING]
> `@` берёт N объектов **того типа, что слева, подряд в памяти**. `print log[0].raw@3` не напечатает поля `raw` трёх структур. Он прочтёт три `uint16_t` подряд с адреса `log[0].raw`, захватив `offset`, байт-дыру и половину `volts`:
>
> ```text
> (gdb) print log[0].raw@3
> $4 = {100, 29952, 2641}
> ```

## Форматы вывода

`print/формат` показывает число в нужной системе:

| Формат | Что | `int8_t` = −3 | `uint16_t` = 4095 |
|---|---|---|---|
| `/x` | шестнадцатеричный | `0xfd` | `0xfff` |
| `/t` | двоичный (без ведущих нулей) | `11111101` | `111111111111` |
| `/o` | восьмеричный | `0375` | `07777` |
| `/d` | десятичный со знаком | `-3` | `4095` |
| `/u` | десятичный без знака | `253` | `4095` |

Все значения таблицы получены в gdb 7.6. Есть ещё `/c` — символ и `/f` — число с плавающей точкой. Шестнадцатеричный и двоичный вывод показывает **биты в памяти**, поэтому отрицательное число превращается в дополнительный код своей ширины (`0xfd` у 8-битного, `0xfffffffd` у 32-битного). Подробно о дополнительном коде — в уроке [Двоичная и шестнадцатеричная запись](#/l/bits-1-1). У gdb 7.6 `/d` для беззнакового типа печатает его как беззнаковое; новые версии в этом месте могут вести себя иначе.

```text
(gdb) print/d log[1].offset
$5 = -3
(gdb) print/x log[2].raw
$6 = 0xfff
(gdb) print/t log[2].raw
$7 = 111111111111
```

> [!TIP]
> Для регистров периферии `print/t` и `print/x` — главные формы: сразу видно, какие биты установлены. `p/x $pc` — адрес текущей команды, `info registers` — все регистры процессора.

## Сырая память: x

`x/NFU адрес` (examine) показывает память без учёта типов: N единиц формата F размера U. Размеры: `b` — байт, `h` — 2 байта, `w` — 4 байта, `g` — 8 байт. Форматы те же, что у `print`.

```text
(gdb) print &log[1]
$8 = (struct reading *) 0x61fef8
(gdb) x/8xb &log[1]
0x61fef8:	0x00	0x08	0xfd	0xff	0x2f	0xf1	0xd2	0x3f
(gdb) x/2xw &log[1]
0x61fef8:	0xfffd0800	0x3fd2f12f
```

Что видно в восьми байтах `log[1]`:

- `00 08` — поле `raw` = `0x0800` = 2048. Младший байт лежит **первым**: x86 — little-endian ([Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3));
- `fd` — поле `offset` = −3;
- `ff` — **байт-дыра**: выравнивание, чтобы `float` начинался с адреса, кратного 4. Значение там случайное — что осталось в стеке;
- `2f f1 d2 3f` — `float` 1.648 в формате IEEE 754.

Тот же кусок как два слова `x/2xw` читается «задом наперёд»: `0xfffd0800` — это байты `00 08 fd ff`, собранные в число от старшего к младшему.

Строки gdb печатает по 8 единиц для `b` и `h` и по 4 — для `w`; в начале каждой строки — адрес. Если у адреса есть имя переменной, gdb пишет и его со смещением: `0x404020 <bytes+8>:`.

## Изменить и вызвать

```text
(gdb) set var log[3].raw = 1000
(gdb) print log[3]
$9 = {raw = 1000, offset = 2 '\002', volts = 0.414212465}
(gdb) call convert(&log[3])
$10 = 0.807472527
(gdb) print log[3].volts
$11 = 0.807472527
```

- `set var` меняет значение прямо в памяти работающей программы. Так проверяют гипотезу без пересборки: «а если бы здесь было 1000?»
- `call` вызывает функцию программы, будто её вызвали из текущего места. Функция работает по-настоящему, со всеми побочными эффектами: `volts` поменялось.

## Что делает -O2

Тот же `data.c`, собранный с `-g -O2`:

```text
(gdb) break convert
Breakpoint 1 at 0x4096dc: file data.c, line 12.
(gdb) run

Breakpoint 1, main () at data.c:23
23	        sum += convert(&log[i]);
(gdb) backtrace
#0  main () at data.c:23
(gdb) next
22	    for (i = 0; i < 5; i++) {
(gdb) next
23	        sum += convert(&log[i]);
(gdb) next
22	    for (i = 0; i < 5; i++) {
(gdb) print i
$1 = <optimized out>
```

- Функцию `convert` компилятор **встроил** в `main` (inline): отдельного вызова нет, и `bt` не показывает её кадр. Точка останова встала на место, куда вставлен её код.
- `i` живёт только в регистре, и в этом месте gdb не знает в каком: `<optimized out>`.
- `next` прыгает между строками 22 и 23: команды разных строк перемешаны.

Поэтому отлаживают сборку `-O0` или `-Og`. Если ошибка проявляется **только** при `-O2`, это почти всегда неопределённое поведение, которое оптимизатор понял буквально: см. [Неопределённое поведение](#/l/undefined-behavior). Тогда в отладчике смотрят ассемблер: `disassemble`, `stepi` и `x/10i $pc`.

```quiz
? Как напечатать 10 элементов, на которые указывает `int *p`?
+ print *p@10
- print p[10]
- print p@10
- x/10 p
> p@10 — это 10 указателей подряд, а *p@10 — 10 чисел.

? `x/4xb &value` показывает `0x78 0x56 0x34 0x12`. Чему равно 32-битное value на x86?
+ 0x12345678
- 0x78563412
- 0x78
> Младший байт лежит первым (little-endian).

? Что покажет `print/x` для `int8_t` со значением −1?
+ 0xff
- -0x1
- 0x1
- 0xffffffff

? Почему при `-O2` gdb пишет `<optimized out>`?
+ переменная живёт в регистре или выброшена, и в этом месте её значение не восстановить
- gdb не поддерживает -O2
- переменная не используется в программе
```

## Упражнения

````task
id: tool-ex-3-7
title: Упражнение T3-7. Команда x
---
Модель команды gdb `x`. Вход: имя переменной, её адрес (шестнадцатеричный, без `0x`), затем байты памяти с этого адреса (шестнадцатеричные), затем команды вида `x/NFU`. Формат F — `x` (шестнадцатеричный), `d` (со знаком), `u` (без знака); размер U — `b` (1 байт), `h` (2), `w` (4). Порядок байтов — little-endian.

Вывод — как у gdb 7.6:

- в начале каждой строки адрес и имя: `0x404018 <bytes>:` для первой строки, `0x404020 <bytes+8>:` для следующих (смещение в байтах от начала);
- в строке не больше 8 единиц для `b` и `h` и 4 — для `w`; перед каждым значением — табуляция;
- формат `x` дополняет нулями до ширины единицы: `0x28`, `0x0028`, `0x00000028`;
- если байтов не хватает на очередную единицу, вывод команды обрывается.

Чтение входа и цикл по командам уже написаны.
---starter
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_BYTES 64

static unsigned char mem[MAX_BYTES];
static int nbytes;
static unsigned long base;
static char symbol[32];

/* Reads "bytes 404018 28 00 00 00 04 ... x/12xb x/3xw": the name, the address, then the bytes. */
static void read_memory(char *first_cmd, size_t size)
{
    char tok[32];

    if (scanf("%31s %lx", symbol, &base) != 2) {
        exit(0);
    }
    first_cmd[0] = '\0';
    while (scanf("%31s", tok) == 1) {
        if (tok[0] == 'x' && tok[1] == '/') {           /* the first command ends the bytes */
            snprintf(first_cmd, size, "%s", tok);
            return;
        }
        if (nbytes < MAX_BYTES) {
            mem[nbytes++] = (unsigned char)strtoul(tok, NULL, 16);
        }
    }
}

/* Runs one command like x/12xb: count, format (x, d, u), unit (b, h, w). */
static void examine(const char *cmd)
{
    printf("%s\n", cmd);
}

int main(void)
{
    char cmd[32];

    read_memory(cmd, sizeof cmd);
    while (cmd[0] != '\0') {
        examine(cmd);
        if (scanf("%31s", cmd) != 1) {
            cmd[0] = '\0';
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_BYTES 64

static unsigned char mem[MAX_BYTES];
static int nbytes;
static unsigned long base;
static char symbol[32];

/* Reads "bytes 404018 28 00 00 00 04 ... x/12xb x/3xw": the name, the address, then the bytes. */
static void read_memory(char *first_cmd, size_t size)
{
    char tok[32];

    if (scanf("%31s %lx", symbol, &base) != 2) {
        exit(0);
    }
    first_cmd[0] = '\0';
    while (scanf("%31s", tok) == 1) {
        if (tok[0] == 'x' && tok[1] == '/') {           /* the first command ends the bytes */
            snprintf(first_cmd, size, "%s", tok);
            return;
        }
        if (nbytes < MAX_BYTES) {
            mem[nbytes++] = (unsigned char)strtoul(tok, NULL, 16);
        }
    }
}

/* Little-endian value of `size` bytes at offset off. */
static unsigned long read_unit(int off, int size)
{
    unsigned long v = 0;
    int k;

    for (k = size - 1; k >= 0; k--) {
        v = (v << 8) | mem[off + k];
    }
    return v;
}

/* The same bits as a signed number of `size` bytes. */
static long as_signed(unsigned long v, int size)
{
    unsigned long sign = 1ul << (size * 8 - 1);
    unsigned long mask = size == 4 ? 0xFFFFFFFFul : (1ul << (size * 8)) - 1u;

    return (v & sign) ? -(long)(~v & mask) - 1 : (long)v;     /* -(~v) - 1: no overflow */
}

/* Runs one command like x/12xb: count, format (x, d, u), unit (b, h, w). */
static void examine(const char *cmd)
{
    int count = 0, size, per_line, i;
    char fmt, unit;

    if (sscanf(cmd, "x/%d%c%c", &count, &fmt, &unit) != 3) {
        printf("bad command %s\n", cmd);
        return;
    }
    size = unit == 'b' ? 1 : unit == 'h' ? 2 : 4;
    per_line = unit == 'w' ? 4 : 8;
    for (i = 0; i < count && (i + 1) * size <= nbytes; i++) {
        unsigned long v = read_unit(i * size, size);

        if (i % per_line == 0) {
            if (i > 0) {
                printf("\n");
            }
            if (i == 0) {
                printf("0x%lx <%s>:", base, symbol);
            } else {
                printf("0x%lx <%s+%d>:", base + (unsigned long)(i * size), symbol, i * size);
            }
        }
        if (fmt == 'x') {
            printf("\t0x%0*lx", size * 2, v);
        } else if (fmt == 'd') {
            printf("\t%ld", as_signed(v, size));
        } else {
            printf("\t%lu", v);
        }
    }
    printf("\n");
}

int main(void)
{
    char cmd[32];

    read_memory(cmd, sizeof cmd);
    while (cmd[0] != '\0') {
        examine(cmd);
        if (scanf("%31s", cmd) != 1) {
            cmd[0] = '\0';
        }
    }
    return 0;
}
---tests
stdin: bytes 404018 28 00 00 00 04 00 00 00 ff 10 20 7f x/12xb x/3xw x/3dw x/6xh x/5ub x/10xb
stdout:
0x404018 <bytes>:	0x28	0x00	0x00	0x00	0x04	0x00	0x00	0x00
0x404020 <bytes+8>:	0xff	0x10	0x20	0x7f
0x404018 <bytes>:	0x00000028	0x00000004	0x7f2010ff
0x404018 <bytes>:	40	4	2132807935
0x404018 <bytes>:	0x0028	0x0000	0x0004	0x0000	0x10ff	0x7f20
0x404018 <bytes>:	40	0	0	0	4
0x404018 <bytes>:	0x28	0x00	0x00	0x00	0x04	0x00	0x00	0x00
0x404020 <bytes+8>:	0xff	0x10
===
stdin: log 61fef8 00 08 fd ff 2f f1 d2 3f x/8xb x/2xw x/4dh x/2uw x/3dw
stdout:
0x61fef8 <log>:	0x00	0x08	0xfd	0xff	0x2f	0xf1	0xd2	0x3f
0x61fef8 <log>:	0xfffd0800	0x3fd2f12f
0x61fef8 <log>:	2048	-3	-3793	16338
0x61fef8 <log>:	4294772736	1070788911
0x61fef8 <log>:	-194560	1070788911
===
stdin: s16 404006 d4 fe ff 0f x/2dh x/2uh x/1dw x/9xb
stdout:
0x404006 <s16>:	-300	4095
0x404006 <s16>:	65236	4095
0x404006 <s16>:	268435156
0x404006 <s16>:	0xd4	0xfe	0xff	0x0f
---hint
Значение единицы собирается от старшего байта к младшему: `v = (v << 8) | mem[off + k]` для `k` от `size - 1` до 0. Для формата `d` старший бит — знак: если он установлен, число равно `-(~v & mask) - 1`. Эта запись не переполняет `long`, даже когда единица 32-битная. Ширину для `0x%0*lx` передайте отдельным аргументом: `size * 2`.
````

````task
id: tool-ex-3-8
title: Упражнение T3-8. Команда print/FMT
---
Модель форматов `print` в gdb 7.6. Каждая строка входа — тройка: тип (`int8`, `uint8`, `int16`, `uint16`, `int32`, `uint32`), значение (десятичное, может не помещаться в тип — тогда берутся его младшие биты, как при присваивании переменной этого типа) и формат: `x`, `t`, `o`, `d`, `u`.

Для каждой тройки gdb печатает `$N = значение`, где N — номер результата (1, 2, …):

- `x` — `0x` и шестнадцатеричные цифры без ведущих нулей (`0x0` для нуля);
- `t` — двоичные цифры без ведущих нулей (`0` для нуля);
- `o` — `0` и восьмеричные цифры (просто `0` для нуля);
- `d` — десятичное число: со знаком для знаковых типов, без знака — для беззнаковых;
- `u` — десятичное без знака.

Формы `x`, `t`, `o`, `u` показывают биты в памяти: −3 в `int8` — это `0xfd`. Для неизвестного типа: `No symbol "тип" in current context.` (номер результата не расходуется).
---starter
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

int main(void)
{
    char type[16], fmt[4], number_text[24];
    int number = 0;

    while (scanf("%15s %23s %3s", type, number_text, fmt) == 3) {
        long long value = strtoll(number_text, NULL, 10);

        printf("$%d = %lld\n", ++number, value);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

/* Bits of a type name (int8, uint8, int16, uint16, int32, uint32) and its sign; 0 if unknown. */
static int type_bits(const char *type, int *is_signed)
{
    const char *digits;

    *is_signed = strncmp(type, "int", 3) == 0;
    if (!*is_signed && strncmp(type, "uint", 4) != 0) {
        return 0;
    }
    digits = type + (*is_signed ? 3 : 4);
    if (strcmp(digits, "8") == 0) {
        return 8;
    }
    if (strcmp(digits, "16") == 0) {
        return 16;
    }
    if (strcmp(digits, "32") == 0) {
        return 32;
    }
    return 0;
}

/* Prints v in binary without leading zeros ("0" for zero). */
static void print_binary(unsigned long v)
{
    char buf[40];
    int n = 0;

    do {
        buf[n++] = (char)('0' + (v & 1u));
        v >>= 1;
    } while (v != 0);
    while (n > 0) {
        putchar(buf[--n]);
    }
}

int main(void)
{
    char type[16], fmt[4], number_text[24];
    int number = 0;

    while (scanf("%15s %23s %3s", type, number_text, fmt) == 3) {
        long long value = strtoll(number_text, NULL, 10);
        int is_signed, bits = type_bits(type, &is_signed);
        unsigned long mask, raw;
        long as_signed;

        if (bits == 0) {
            printf("No symbol \"%s\" in current context.\n", type);
            continue;
        }
        mask = bits == 32 ? 0xFFFFFFFFul : (1ul << bits) - 1u;
        raw = (unsigned long)(value & (long long)mask);         /* the bits in memory */
        /* The sign bit set: the value is -(~raw) - 1; this form never overflows long. */
        as_signed = (raw & (1ul << (bits - 1))) ? -(long)(~raw & mask) - 1 : (long)raw;

        printf("$%d = ", ++number);
        switch (fmt[0]) {
        case 'x':
            printf("0x%lx", raw);
            break;
        case 'o':
            if (raw == 0) {
                printf("0");
            } else {
                printf("0%lo", raw);
            }
            break;
        case 't':
            print_binary(raw);
            break;
        case 'd':                                       /* gdb 7.6: the type decides the sign */
            if (is_signed) {
                printf("%ld", as_signed);
            } else {
                printf("%lu", raw);
            }
            break;
        case 'u':
            printf("%lu", raw);
            break;
        default:
            printf("?");
            break;
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: int8 -3 x int8 -3 t int8 -3 o int8 -3 d int8 -3 u
stdout:
$1 = 0xfd
$2 = 11111101
$3 = 0375
$4 = -3
$5 = 253
===
stdin: int16 -300 x int16 -300 t int16 -300 o int16 -300 u uint16 4095 o int32 -1 x int32 -1 o int32 -1 u uint32 3000000000 x uint32 3000000000 o uint32 3000000000 d
stdout:
$1 = 0xfed4
$2 = 1111111011010100
$3 = 0177324
$4 = 65236
$5 = 07777
$6 = 0xffffffff
$7 = 037777777777
$8 = 4294967295
$9 = 0xb2d05e00
$10 = 026264057000
$11 = 3000000000
===
stdin: int8 0 x int8 0 t int8 0 o uint8 200 d int8 65 t char 1 x uint8 300 x int16 40000 d
stdout:
$1 = 0x0
$2 = 0
$3 = 0
$4 = 200
$5 = 1000001
No symbol "char" in current context.
$6 = 0x2c
$7 = -25536
---hint
Сначала получите биты в памяти: `raw = value & mask`, где `mask` — единицы во всех битах типа. Значение со знаком — из тех же битов: если старший бит установлен, это `-(~raw & mask) - 1`. Двоичную запись удобно собирать с конца: младший бит — `v & 1`, затем `v >>= 1`, пока `v` не станет нулём; потом напечатать собранные цифры в обратном порядке.
````
