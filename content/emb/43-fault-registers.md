---
id: emb-7-4
title: Ошибки ядра
summary: HardFault и три настраиваемые ошибки MemManage, BusFault и UsageFault, перевод в HardFault (FORCED), регистры CFSR и HFSR по битам, адреса MMFAR и BFAR, точная и неточная ошибка шины, ловушки деления на ноль и невыровненного доступа, сброс флагов записью единиц.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 9 «Getting into Trouble» (Creating Chaos and Hard Faults, Debugging Hard Faults, Processor Registers: What Went Wrong?); Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 4 (4.2), гл. 5 (5.5); Козаченко В. Ф. и др. (2019), гл. 5
---

Программа на ПК при обращении к чужой памяти получает от операционной системы сигнал `SIGSEGV` (справочник: [`<signal.h>`](#/ref/signal)). У микроконтроллера операционной системы нет, и сбой ловит само ядро: оно прерывает программу **исключением ошибки**. White в гл. 9 нарочно вызывает такие ошибки по одной — делением на ноль, обращением к несуществующему адресу, неизвестной командой, невыровненным доступом, переполнением стека, — чтобы показать, как их распознать. Ниже — что именно ядро сообщает и где это читать.

## Четыре обработчика

| Исключение | Номер | Что его вызывает |
|---|---|---|
| **MemManage** | 4 | нарушение правил MPU; выполнение кода из области, где это запрещено (периферия, `XN`) |
| **BusFault** | 5 | шина вернула ошибку: несуществующий адрес, выключенная периферия, сбой при чтении вектора или при укладке кадра |
| **UsageFault** | 6 | ошибка самой команды: неизвестная команда, переход на чётный адрес, неверный EXC_RETURN, команда FPU при выключенном FPU, включённые ловушки деления на ноль и невыровненного доступа |
| **HardFault** | 3 | всё остальное — и три ошибки выше, если их обработчики не включены |

После сброса MemManage, BusFault и UsageFault **выключены**. Любая из этих ошибок тогда превращается в HardFault, а в регистре `HFSR` ставится бит `FORCED` («переведена»). То же происходит, если ошибка случилась в обработчике с приоритетом не ниже её собственного, — ядро не может войти в обработчик ошибки и поднимает её до HardFault. Включаются три обработчика битами регистра `SHCSR` (`0xE000ED24`): 16 — MemManage, 17 — BusFault, 18 — UsageFault. Зачем включать: у каждого свой приоритет, и разобраться в причине из отдельного обработчика проще.

## Регистры состояния

Причину ядро записывает в регистры блока управления системой. Главный — **CFSR** (`0xE000ED28`), 32 бита, три части по видам ошибок:

| Биты | Часть | Флаги |
|---|---|---|
| 0–7 | MMFSR | 0 `IACCVIOL` выполнение запрещено, 1 `DACCVIOL` чтение или запись запрещены, 3 `MUNSTKERR`, 4 `MSTKERR` ошибка при снятии и укладке кадра, 5 `MLSPERR`, 7 `MMARVALID` в `MMFAR` верный адрес |
| 8–15 | BFSR | 8 `IBUSERR` ошибка при выборке команды, 9 `PRECISERR` точная ошибка данных, 10 `IMPRECISERR` неточная, 11 `UNSTKERR`, 12 `STKERR`, 13 `LSPERR`, 15 `BFARVALID` в `BFAR` верный адрес |
| 16–31 | UFSR | 16 `UNDEFINSTR` неизвестная команда, 17 `INVSTATE` попытка перейти в режим ARM, 18 `INVPC` неверный EXC_RETURN, 19 `NOCP` нет сопроцессора (FPU выключен), 24 `UNALIGNED`, 25 `DIVBYZERO` |

Ещё три регистра:

- **HFSR** (`0xE000ED2C`): бит 1 `VECTTBL` — ошибка при чтении вектора из таблицы (испорчен `VTOR` или сама таблица), бит 30 `FORCED` — переведённая ошибка, смотреть `CFSR`, бит 31 `DEBUGEVT` — событие отладки;
- **MMFAR** (`0xE000ED34`) — адрес нарушения MPU, верен только при `MMARVALID`;
- **BFAR** (`0xE000ED38`) — адрес ошибки шины, верен только при `BFARVALID`.

Флаги не сбрасываются сами: они копятся, пока программа не запишет в регистр **единицы** в нужные биты (*write one to clear*) — запись нуля бит не трогает. Обработчик, который разобрался с ошибкой и хочет продолжить работу, сбрасывает флаги записью прочитанного значения обратно: `SCB->CFSR = SCB->CFSR;`.

Ниже разбор старшей части `CFSR` для четырёх типичных случаев. Числа — такие, какие показал бы отладчик:

```c
#include <stdio.h>
#include <stdint.h>

static const char *const ufsr_names[16] = {
    "UNDEFINSTR", "INVSTATE", "INVPC", "NOCP", "bit 20", "bit 21", "bit 22", "bit 23",
    "UNALIGNED", "DIVBYZERO", "bit 26", "bit 27", "bit 28", "bit 29", "bit 30", "bit 31",
};

/* Prints the names of the UsageFault flags set in cfsr. */
static void usage_flags(const char *what, uint32_t cfsr)
{
    uint32_t ufsr = cfsr >> 16;

    printf("%-34s CFSR 0x%08lX:", what, (unsigned long)cfsr);
    for (unsigned bit = 0u; bit < 16u; bit++) {
        if ((ufsr & (1uL << bit)) != 0u) {
            printf(" %s", ufsr_names[bit]);
        }
    }
    printf("\n");
}

int main(void)
{
    usage_flags("call through (fn_ptr)0x08000400", 0x00020000u);
    usage_flags("float math, FPU not enabled", 0x00080000u);
    usage_flags("x / 0 with DIV_0_TRP set", 0x02000000u);
    usage_flags("LDRD from an odd address", 0x01000000u);
    return 0;
}
```

## Какие ошибки — какие флаги

| Что сделала программа | Что увидим |
|---|---|
| вызвала функцию через указатель, в котором чётный адрес | UsageFault `INVSTATE` |
| перешла на мусор: адрес возврата затёрт переполнением буфера | чаще `INVSTATE` или `UNDEFINSTR`, `PC` в кадре бессмысленный |
| прочитала по адресу, где ничего нет (`*(uint32_t *)0x30000000`) | BusFault `PRECISERR`, `BFARVALID`, в `BFAR` этот адрес |
| записала в выключенную периферию | BusFault `IMPRECISERR`: адреса нет, а `PC` указывает **дальше** места записи |
| переполнила стек при входе в прерывание | `STKERR` или `MSTKERR` (если границу стережёт MPU) |
| выполнила команду FPU, не включив его в `CPACR` | UsageFault `NOCP` |
| разделила на ноль | по умолчанию **ничего**: `UDIV` и `SDIV` дают 0; ошибка `DIVBYZERO` — только если включена ловушка |

Две последние строки требуют пояснения. **Неточная** ошибка шины возникает из-за буфера записи: команда `STR` отдала данные в буфер, и процессор пошёл дальше, а ошибку шина вернула через несколько команд. Поэтому сохранённый `PC` указывает не на виновную команду, а немного дальше. При отладке буфер записи можно отключить (бит `DISDEFWBUF` регистра `ACTLR`), и ошибка станет точной — ценой скорости.

Регистр **CCR** (`0xE000ED14`) включает две ловушки: бит 4 `DIV_0_TRP` — деление на ноль вызывает UsageFault, бит 3 `UNALIGN_TRP` — любое невыровненное `LDR`/`STR` вызывает UsageFault. Без ловушки Cortex-M3/M4 выполняют невыровненные `LDR` и `STR` сами, только медленнее, а `LDRD`, `STRD`, `LDM` и `STM` с невыровненным адресом дают `UNALIGNED` всегда. Деление на ноль, которое молча даёт 0, — частая причина «странных» показаний; ловушку `DIV_0_TRP` стоит включать хотя бы в отладочной сборке.

> [!EMBEDDED]
> У Cortex-M0/M0+ (архитектура ARMv6-M) нет ни `CFSR`, ни трёх настраиваемых ошибок: любой сбой — HardFault без пояснений. Там остаётся только кадр на стеке: по сохранённому `PC` и `LR` видно, где программа была (урок [Разбор HardFault](#/l/emb-7-5)).

```quiz
? Почему после сброса деление на ноль, обращение по плохому адресу и неизвестная команда — все вызывают HardFault?
+ обработчики MemManage, BusFault и UsageFault выключены, и ошибки переводятся в HardFault
- у Cortex-M есть только одно исключение ошибки
- HardFault срочнее всех, поэтому перехватывает остальные

? В CFSR установлены PRECISERR и BFARVALID. Где искать адрес, по которому было обращение?
+ в регистре BFAR
- в регистре MMFAR
- в сохранённом на стеке PC

? Почему при неточной ошибке шины сохранённый PC указывает не на виновную команду?
+ запись ушла в буфер, и процессор успел выполнить следующие команды
- процессор сохраняет адрес возврата из функции
- ошибка случилась при укладке кадра

? Как сбросить флаг DIVBYZERO в CFSR?
+ записать единицу в бит 25
- записать ноль в бит 25
- флаг сбрасывается сам при выходе из обработчика

? Что даёт `UDIV` при делении на ноль, если ловушка DIV_0_TRP выключена?
+ 0, без всякой ошибки
- HardFault
- случайное значение
```

## Упражнения

````task
id: emb-ex-7-7
title: Упражнение E7-7. Расшифровка регистров ошибки
---
Отладчик прочитал четыре регистра после сбоя. Ввод: четвёрки `cfsr hfsr mmfar bfar` в шестнадцатеричном виде до конца ввода. Для каждой напечатайте строки:

1. `HFSR:` и имена установленных битов `VECTTBL`, `FORCED`, `DEBUGEVT` через пробел (только если хотя бы один установлен);
2. `MemManage:`, `BusFault:`, `UsageFault:` — для каждой непустой части `CFSR` имена установленных флагов из таблицы урока в порядке номеров бит; флаги `MMARVALID` и `BFARVALID` не печатаются, вместо них в конце строки добавляется ` at 0x........` с адресом из `MMFAR` или `BFAR`;
3. строку `-` после каждой четвёрки.

Неизвестные биты (например, 2 или 6 в MMFSR) печатаются как `bitN`, где `N` — номер бита в `CFSR`. Если `CFSR` и `HFSR` равны нулю — между `-` ничего, только строка `no fault`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned long cfsr, hfsr, mmfar, bfar;

    while (scanf("%lx %lx %lx %lx", &cfsr, &hfsr, &mmfar, &bfar) == 4) {
        /* your code */
        printf("-\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* Flag names by bit number of CFSR; NULL means the bit has no name. */
static const char *const cfsr_names[32] = {
    "IACCVIOL", "DACCVIOL", NULL, "MUNSTKERR", "MSTKERR", "MLSPERR", NULL, "MMARVALID",
    "IBUSERR", "PRECISERR", "IMPRECISERR", "UNSTKERR", "STKERR", "LSPERR", NULL, "BFARVALID",
    "UNDEFINSTR", "INVSTATE", "INVPC", "NOCP", NULL, NULL, NULL, NULL,
    "UNALIGNED", "DIVBYZERO", NULL, NULL, NULL, NULL, NULL, NULL,
};

/* Prints one part of CFSR: bits first..first+n-1; valid_bit is skipped and adds the address. */
static void part(const char *title, uint32_t cfsr, unsigned first, unsigned n,
                 unsigned valid_bit, uint32_t addr)
{
    if (((cfsr >> first) & ((1uL << n) - 1u)) == 0u) {
        return;
    }
    printf("%s:", title);
    for (unsigned bit = first; bit < first + n; bit++) {
        if ((cfsr & (1uL << bit)) == 0u || bit == valid_bit) {
            continue;
        }
        if (cfsr_names[bit] != NULL) {
            printf(" %s", cfsr_names[bit]);
        } else {
            printf(" bit%u", bit);
        }
    }
    if (valid_bit < 32u && (cfsr & (1uL << valid_bit)) != 0u) {
        printf(" at 0x%08lX", (unsigned long)addr);
    }
    printf("\n");
}

int main(void)
{
    unsigned long cfsr, hfsr, mmfar, bfar;

    while (scanf("%lx %lx %lx %lx", &cfsr, &hfsr, &mmfar, &bfar) == 4) {
        if (cfsr == 0u && hfsr == 0u) {
            printf("no fault\n");
        }
        if ((hfsr & 0xC0000002uL) != 0u) {
            printf("HFSR:");
            if ((hfsr & 0x00000002uL) != 0u) {
                printf(" VECTTBL");
            }
            if ((hfsr & 0x40000000uL) != 0u) {
                printf(" FORCED");
            }
            if ((hfsr & 0x80000000uL) != 0u) {
                printf(" DEBUGEVT");
            }
            printf("\n");
        }
        part("MemManage", (uint32_t)cfsr, 0u, 8u, 7u, (uint32_t)mmfar);
        part("BusFault", (uint32_t)cfsr, 8u, 8u, 15u, (uint32_t)bfar);
        part("UsageFault", (uint32_t)cfsr, 16u, 16u, 32u, 0u);
        printf("-\n");
    }
    return 0;
}
---tests
stdin: 00008200 40000000 E000ED34 30000000 00020000 40000000 0 0
stdout:
HFSR: FORCED
BusFault: PRECISERR at 0x30000000
-
HFSR: FORCED
UsageFault: INVSTATE
-
===
stdin: 00000082 00000000 20000FFC 0 00000400 40000000 0 0 00000000 00000002 0 0
stdout:
MemManage: DACCVIOL at 0x20000FFC
-
HFSR: FORCED
BusFault: IMPRECISERR
-
HFSR: VECTTBL
-
===
stdin: 0 0 0 0 02001010 C0000000 0 0 00000044 40000000 0 0
stdout:
no fault
-
HFSR: FORCED DEBUGEVT
MemManage: MSTKERR
BusFault: STKERR
UsageFault: DIVBYZERO
-
HFSR: FORCED
MemManage: bit2 bit6
-
---hint
Опишите имена флагов массивом на 32 элемента по номеру бита. Одна функция печатает часть `CFSR` от бита `first` длиной `n`: пропускает пустую часть, флаг «адрес верен» не печатает по имени, а добавляет адрес в конце строки. У `UsageFault` такого флага нет — передайте номер бита 32.
````

````task
id: emb-ex-7-8
title: Упражнение E7-8. Ловушка деления на ноль
---
Смоделируйте поведение ядра при делении. Ввод — команды до конца ввода:

- `ccr X` — записать `X` в `CCR` (бит 4 — `DIV_0_TRP`);
- `shcsr X` — записать `X` в `SHCSR` (бит 18 — обработчик UsageFault включён);
- `div A B` — беззнаковое деление. Если `B ≠ 0`: печать `A / B = Q`. Если `B = 0` и ловушка выключена: `A / 0 = 0`. Если ловушка включена: в `CFSR` ставится бит 25; если UsageFault включён — печать `UsageFault DIVBYZERO`, иначе в `HFSR` ставится бит 30 и печать `HardFault FORCED DIVBYZERO`;
- `w1c X` — запись `X` в `CFSR`: единицы сбрасывают соответствующие биты;
- `show` — печать `CFSR 0x........ HFSR 0x........`.

Все регистры в начале равны 0. Числа `X` — шестнадцатеричные, `A` и `B` — десятичные без знака.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>

static uint32_t ccr, shcsr, cfsr, hfsr;

/* Divides a by b the way a Cortex-M3/M4 core does. */
static void divide(uint32_t a, uint32_t b)
{
    if (b != 0u) {
        printf("%lu / %lu = %lu\n", (unsigned long)a, (unsigned long)b,
               (unsigned long)(a / b));
        return;
    }
    /* your code */
}

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        unsigned long x, y;

        if (strcmp(cmd, "div") == 0 && scanf("%lu %lu", &x, &y) == 2) {
            divide((uint32_t)x, (uint32_t)y);
        } else if (strcmp(cmd, "show") == 0) {
            printf("CFSR 0x%08lX HFSR 0x%08lX\n", (unsigned long)cfsr, (unsigned long)hfsr);
        } else if (scanf("%lx", &x) == 1) {
            /* your code: ccr, shcsr, w1c */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define CCR_DIV_0_TRP     (1uL << 4)
#define SHCSR_USGFAULTENA (1uL << 18)
#define CFSR_DIVBYZERO    (1uL << 25)
#define HFSR_FORCED       (1uL << 30)

static uint32_t ccr, shcsr, cfsr, hfsr;

/* Divides a by b the way a Cortex-M3/M4 core does. */
static void divide(uint32_t a, uint32_t b)
{
    if (b != 0u) {
        printf("%lu / %lu = %lu\n", (unsigned long)a, (unsigned long)b,
               (unsigned long)(a / b));
        return;
    }
    if ((ccr & CCR_DIV_0_TRP) == 0u) {
        printf("%lu / 0 = 0\n", (unsigned long)a);
        return;
    }
    cfsr |= CFSR_DIVBYZERO;
    if ((shcsr & SHCSR_USGFAULTENA) != 0u) {
        printf("UsageFault DIVBYZERO\n");
    } else {
        hfsr |= HFSR_FORCED;
        printf("HardFault FORCED DIVBYZERO\n");
    }
}

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        unsigned long x, y;

        if (strcmp(cmd, "div") == 0 && scanf("%lu %lu", &x, &y) == 2) {
            divide((uint32_t)x, (uint32_t)y);
        } else if (strcmp(cmd, "show") == 0) {
            printf("CFSR 0x%08lX HFSR 0x%08lX\n", (unsigned long)cfsr, (unsigned long)hfsr);
        } else if (scanf("%lx", &x) == 1) {
            if (strcmp(cmd, "ccr") == 0) {
                ccr = (uint32_t)x;
            } else if (strcmp(cmd, "shcsr") == 0) {
                shcsr = (uint32_t)x;
            } else if (strcmp(cmd, "w1c") == 0) {
                cfsr &= ~(uint32_t)x;           /* ones clear, zeros keep */
            }
        }
    }
    return 0;
}
---tests
stdin: div 100 7 div 100 0 ccr 10 div 100 0 show
stdout:
100 / 7 = 14
100 / 0 = 0
HardFault FORCED DIVBYZERO
CFSR 0x02000000 HFSR 0x40000000
===
stdin: ccr 10 shcsr 40000 div 5 0 show w1c 2000000 show
stdout:
UsageFault DIVBYZERO
CFSR 0x02000000 HFSR 0x00000000
CFSR 0x00000000 HFSR 0x00000000
===
stdin: ccr 10 div 1 0 w1c 0 show w1c FFFFFFFF show ccr 0 div 1 0
stdout:
HardFault FORCED DIVBYZERO
CFSR 0x02000000 HFSR 0x40000000
CFSR 0x00000000 HFSR 0x40000000
1 / 0 = 0
---hint
Без ловушки результат 0. С ловушкой: `cfsr |= 1u << 25`, затем выбор по биту 18 `shcsr`. Запись единиц сбрасывает биты: `cfsr &= ~x`.
````
