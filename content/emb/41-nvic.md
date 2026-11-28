---
id: emb-7-2
title: NVIC — контроллер прерываний
summary: Регистры включения, сброса и ожидания по одному биту на прерывание, запись единиц без чтения, байт приоритета и реализованные старшие биты, меньшее число — более срочное прерывание, группы и подприоритеты (PRIGROUP), порядок выбора ожидающих прерываний.
sources: Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 6 «Периферийные устройства общего назначения» (6.2 «Контроллер прерываний»); White E. «Making Embedded Systems», 2-е изд. (2024), гл. 5 «Interrupts» (Interrupt Priority, Nested Interrupts, Configuring Interrupts); Козаченко В. Ф. и др. (2019), гл. 5
---

**NVIC** (*Nested Vectored Interrupt Controller*) — часть ядра Cortex-M, которая решает, какое прерывание обслужить и можно ли ради него прервать текущий обработчик. Он поддерживает до 240 прерываний периферии; сколько их на самом деле, решает производитель микроконтроллера (Лакамера, 6.2). Программа управляет NVIC через несколько массивов регистров, и почти все они устроены одинаково: **один бит на прерывание**.

## Регистры по биту на прерывание

| Регистры | Адрес | Запись единицы в бит n |
|---|---|---|
| `ISER0…7` | `0xE000E100` | разрешить прерывание n |
| `ICER0…7` | `0xE000E180` | запретить прерывание n |
| `ISPR0…7` | `0xE000E200` | сделать прерывание n ожидающим (вызвать программно) |
| `ICPR0…7` | `0xE000E280` | снять ожидание |
| `IABR0…7` | `0xE000E300` | только чтение: обработчик n сейчас активен |

Прерывание номер `n` лежит в регистре `n / 32`, в бите `n % 32`. Так, прерывание 35 включается записью `1u << 3` во второй регистр, `ISER1`, по адресу `0xE000E104`.

Важная деталь: **нули при записи ничего не меняют**. Чтобы включить одно прерывание, достаточно записать одну единицу — читать регистр и делать `|=` не нужно. Поэтому включение и выключение — одна запись в память, которую не может разорвать другое прерывание; именно для этого регистров два, «включить» и «выключить», а не один с битами состояния. Тот же приём встречался у регистра `BSRR` в уроке о [регистрах GPIO](#/l/gpio-registers).

```c norun
#define NVIC_ISER ((volatile uint32_t *)0xE000E100u)
#define NVIC_ICER ((volatile uint32_t *)0xE000E180u)

static inline void nvic_enable(unsigned irq)
{
    NVIC_ISER[irq >> 5] = 1u << (irq & 31u);    /* zeros are ignored: no read needed */
}

static inline void nvic_disable(unsigned irq)
{
    NVIC_ICER[irq >> 5] = 1u << (irq & 31u);
    __asm volatile ("dsb\n isb");               /* the interrupt is really off after this line */
}
```

Барьеры после запрета нужны, если следующая строка рассчитывает, что прерывание уже не придёт: запись идёт через буфер и доходит до NVIC не мгновенно — та же причина, по которой флаг периферии сбрасывают в начале обработчика ([Прерывания](#/l/emb-2-3)).

## Приоритеты

У каждого прерывания свой байт приоритета: регистры `IPR` начинаются с адреса `0xE000E400`, и байт прерывания `n` лежит по адресу `0xE000E400 + n`. Чем **меньше** число, тем прерывание **срочнее**: 0 — самый высокий настраиваемый приоритет. Три исключения стоят выше всех и не настраиваются: Reset (−3), NMI (−2) и HardFault (−1).

Байт восьмибитный, но производитель реализует только **старшие** биты. У STM32 их 4, и приоритетов 16: `0x00`, `0x10`, `0x20`, … `0xF0`. Младшие биты читаются как нули. Функция CMSIS `NVIC_SetPriority(irq, p)` сдвигает номер уровня сама: записывает `p << (8 − __NVIC_PRIO_BITS)`. Отсюда частая ошибка: записать в `IPR` прямо `5` — младшие биты отбросятся, и прерывание получит приоритет 0, самый высокий. Наоборот, при переносе кода на микроконтроллер с 3 битами приоритета уровни `0x10` и `0x00` сольются.

Системные исключения 4–15 настраиваются так же, только их байты лежат в регистрах `SHPR1…3` блока управления системой с адреса `0xE000ED18`: например, приоритет PendSV — байт `0xE000ED22`, SysTick — `0xE000ED23`.

## Группы и подприоритеты

Биты приоритета можно разделить на две части полем `PRIGROUP` регистра `AIRCR`:

- **группа** (*preemption priority*) решает, может ли прерывание прервать уже работающий обработчик: может, только если его группа строго меньше;
- **подприоритет** (*subpriority*) действует только между ожидающими прерываниями одной группы: кого из них обслужить первым, когда процессор освободится.

Если и подприоритеты равны, первым идёт прерывание с меньшим номером. В библиотеке STM32 HAL разделение задаётся числом бит группы: `NVIC_PRIORITYGROUP_4` — все 4 бита группа, подприоритетов нет; `NVIC_PRIORITYGROUP_2` — два бита группы и два бита подприоритета. В регистр при этом попадает `PRIGROUP = 7 − g`, где `g` — число бит группы при 4 реализованных битах.

Модель ниже выбирает порядок обслуживания нескольких ожидающих прерываний и проверяет, вытеснят ли они работающий обработчик. Одни и те же приоритеты разбираются дважды — при четырёх битах группы и при двух:

```c
#include <stdio.h>
#include <stdint.h>

#define PRIO_BITS 4u                    /* implemented priority bits, as on STM32 */

struct irq {
    unsigned number;
    unsigned prio;                      /* level 0..15, smaller is more urgent */
};

static unsigned group_bits;             /* how many of PRIO_BITS form the group */

static unsigned group_of(unsigned prio)
{
    return prio >> (PRIO_BITS - group_bits);
}

static unsigned sub_of(unsigned prio)
{
    return prio & ((1u << (PRIO_BITS - group_bits)) - 1u);
}

/* Returns nonzero if interrupt a is served before b. */
static int goes_first(const struct irq *a, const struct irq *b)
{
    if (group_of(a->prio) != group_of(b->prio)) {
        return group_of(a->prio) < group_of(b->prio);
    }
    if (sub_of(a->prio) != sub_of(b->prio)) {
        return sub_of(a->prio) < sub_of(b->prio);
    }
    return a->number < b->number;
}

static void show(unsigned g, unsigned active_prio)
{
    struct irq pending[3] = { { 3u, 5u }, { 12u, 4u }, { 7u, 4u } };

    group_bits = g;
    /* insertion sort by the NVIC order */
    for (unsigned i = 1u; i < 3u; i++) {
        struct irq x = pending[i];
        unsigned j = i;

        while (j > 0u && goes_first(&x, &pending[j - 1u])) {
            pending[j] = pending[j - 1u];
            j--;
        }
        pending[j] = x;
    }
    printf("group bits %u, active handler level %u (group %u):\n",
           g, active_prio, group_of(active_prio));
    for (unsigned i = 0u; i < 3u; i++) {
        unsigned p = pending[i].prio;

        printf("  IRQ%-2u level %u = group %u sub %u  %s\n", pending[i].number, p,
               group_of(p), sub_of(p),
               group_of(p) < group_of(active_prio) ? "preempts" : "waits");
    }
}

int main(void)
{
    show(4u, 6u);
    show(2u, 6u);
    return 0;
}
```

При четырёх битах группы уровни 4 и 5 срочнее уровня 6 и вытесняют работающий обработчик. При двух битах уровни 4, 5 и 6 попадают в одну группу 1 — никто никого не прерывает, и подприоритет лишь выстраивает очередь: `IRQ7` и `IRQ12` с подприоритетом 0 раньше `IRQ3` с подприоритетом 1, а между первыми двумя решает номер.

> [!NOTE]
> Подприоритеты редко бывают нужны, а путаницы добавляют: вложенность зависит только от группы. FreeRTOS на Cortex-M прямо требует, чтобы все биты были группой (`NVIC_PRIORITYGROUP_4` у STM32), иначе её проверки приоритетов работают неверно.

```quiz
? Как включить прерывание 40 записью в NVIC?
+ записать `1u << 8` в `ISER1`
- записать `1u << 40` в `ISER0`
- записать 40 в `ISER0`

? Почему для включения прерывания не нужно читать `ISER` и делать `|=`?
+ нули при записи не действуют, меняются только биты с единицей
- `ISER` нельзя читать
- `|=` для `volatile` запрещён MISRA

? У микроконтроллера 4 бита приоритета. В байт IPR записали 5. Какой приоритет получило прерывание?
+ 0, самый высокий: младшие биты не реализованы
- 5
- 0xF0, самый низкий

? Два ожидающих прерывания в одной группе приоритетов, работающий обработчик в той же группе. Что произойдёт?
+ оба подождут конца обработчика, затем первым пойдёт то, у кого меньше подприоритет
- то, у кого меньше подприоритет, вытеснит обработчик
- первым пойдёт прерывание с большим номером
```

## Упражнения

````task
id: emb-ex-7-3
title: Упражнение E7-3. Запись в регистры NVIC
---
Отладчик показывает записи в регистры NVIC; напишите программу, которая переводит команды драйвера в такие записи. Ввод — команды до конца ввода:

- `enable n`, `disable n`, `pend n` — запись одного бита в `ISER`, `ICER` или `ISPR` (база `0xE000E100`, `0xE000E180`, `0xE000E200`). Печатается `NVIC_ISERk 0x........ <- 0x........`, где `k = n / 32`, адрес — база плюс `4 · k`.
- `prio n p` — уровень `p` от 0 до 15 при 4 реализованных битах. Печатается `NVIC_IPR 0x........ <- 0x..` (адрес `0xE000E400 + n`, значение — `p` в старших битах байта).

Номер `n` больше 239 — строка `IRQ n out of range`, уровень больше 15 — `priority p out of range`; запись при этом не печатается.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define PRIO_BITS 4u

int main(void)
{
    char cmd[16];
    unsigned n;

    while (scanf("%15s %u", cmd, &n) == 2) {
        if (strcmp(cmd, "prio") == 0) {
            unsigned p;

            if (scanf("%u", &p) != 1) {
                return 1;
            }
            /* your code */
        } else {
            /* your code */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define PRIO_BITS 4u

/* Prints the write of one bit into the register array called name at base. */
static void bit_write(const char *name, uint32_t base, unsigned n)
{
    unsigned k = n / 32u;
    uint32_t addr = base + 4u * k;
    uint32_t value = 1uL << (n % 32u);

    printf("NVIC_%s%u 0x%08lX <- 0x%08lX\n", name, k, (unsigned long)addr,
           (unsigned long)value);
}

int main(void)
{
    char cmd[16];
    unsigned n;

    while (scanf("%15s %u", cmd, &n) == 2) {
        unsigned p = 0u;

        if (strcmp(cmd, "prio") == 0 && scanf("%u", &p) != 1) {
            return 1;
        }
        if (n > 239u) {
            printf("IRQ %u out of range\n", n);
        } else if (strcmp(cmd, "prio") == 0) {
            if (p > 15u) {
                printf("priority %u out of range\n", p);
            } else {
                printf("NVIC_IPR 0x%08lX <- 0x%02X\n", (unsigned long)(0xE000E400uL + n),
                       p << (8u - PRIO_BITS));
            }
        } else if (strcmp(cmd, "enable") == 0) {
            bit_write("ISER", 0xE000E100uL, n);
        } else if (strcmp(cmd, "disable") == 0) {
            bit_write("ICER", 0xE000E180uL, n);
        } else if (strcmp(cmd, "pend") == 0) {
            bit_write("ISPR", 0xE000E200uL, n);
        }
    }
    return 0;
}
---tests
stdin: enable 35 prio 35 5 enable 0 enable 31
stdout:
NVIC_ISER1 0xE000E104 <- 0x00000008
NVIC_IPR 0xE000E423 <- 0x50
NVIC_ISER0 0xE000E100 <- 0x00000001
NVIC_ISER0 0xE000E100 <- 0x80000000
===
stdin: disable 63 pend 64 prio 81 15 prio 7 0
stdout:
NVIC_ICER1 0xE000E184 <- 0x80000000
NVIC_ISPR2 0xE000E208 <- 0x00000001
NVIC_IPR 0xE000E451 <- 0xF0
NVIC_IPR 0xE000E407 <- 0x00
===
stdin: enable 240 prio 3 16 enable 239 prio 239 1
stdout:
IRQ 240 out of range
priority 16 out of range
NVIC_ISER7 0xE000E11C <- 0x00008000
NVIC_IPR 0xE000E4EF <- 0x10
---hint
Номер регистра — `n / 32`, бит — `1u << (n % 32)`, адрес — `база + 4 * k`. Для `prio` значение байта — `p << (8 - 4)`. Сначала проверьте границы, потом печатайте запись.
````

````task
id: emb-ex-7-4
title: Упражнение E7-4. Кто вытеснит обработчик
---
Ввод: число бит группы `g` (от 0 до 4) при 4 реализованных битах приоритета, уровень работающего обработчика `a` (0…15) или `-1`, если процессор в главном цикле, затем пары `irq level` ожидающих прерываний (не больше 16) до конца ввода.

Напечатайте ожидающие прерывания **в порядке обслуживания** NVIC: по группе, затем по подприоритету, затем по номеру. Для каждого — строку `IRQn level L = group G sub S: preempts` или `...: waits`. Прерывание вытесняет обработчик, если его группа строго меньше группы `a`; при `a = -1` вытеснять нечего, и все строки кончаются на `runs`.
---starter
#include <stdio.h>

#define PRIO_BITS 4u

struct irq {
    unsigned number;
    unsigned level;
};

static unsigned g;

int main(void)
{
    int active;
    struct irq list[16];
    unsigned count = 0u;

    if (scanf("%u %d", &g, &active) != 2 || g > 4u) {
        return 1;
    }
    while (count < 16u && scanf("%u %u", &list[count].number, &list[count].level) == 2) {
        count++;
    }
    /* your code: sort and print */
    (void)active;
    return 0;
}
---solution
#include <stdio.h>

#define PRIO_BITS 4u

struct irq {
    unsigned number;
    unsigned level;
};

static unsigned g;

static unsigned group_of(unsigned level)
{
    return level >> (PRIO_BITS - g);
}

static unsigned sub_of(unsigned level)
{
    return level & ((1u << (PRIO_BITS - g)) - 1u);
}

/* Returns nonzero if a is served before b. */
static int goes_first(const struct irq *a, const struct irq *b)
{
    if (group_of(a->level) != group_of(b->level)) {
        return group_of(a->level) < group_of(b->level);
    }
    if (sub_of(a->level) != sub_of(b->level)) {
        return sub_of(a->level) < sub_of(b->level);
    }
    return a->number < b->number;
}

int main(void)
{
    int active;
    struct irq list[16];
    unsigned count = 0u;

    if (scanf("%u %d", &g, &active) != 2 || g > 4u) {
        return 1;
    }
    while (count < 16u && scanf("%u %u", &list[count].number, &list[count].level) == 2) {
        count++;
    }
    for (unsigned i = 1u; i < count; i++) {
        struct irq x = list[i];
        unsigned j = i;

        while (j > 0u && goes_first(&x, &list[j - 1u])) {
            list[j] = list[j - 1u];
            j--;
        }
        list[j] = x;
    }
    for (unsigned i = 0u; i < count; i++) {
        unsigned l = list[i].level;
        const char *verdict = "runs";

        if (active >= 0) {
            verdict = group_of(l) < group_of((unsigned)active) ? "preempts" : "waits";
        }
        printf("IRQ%u level %u = group %u sub %u: %s\n", list[i].number, l,
               group_of(l), sub_of(l), verdict);
    }
    return 0;
}
---tests
stdin: 4 6 3 5 12 4 7 4 20 9
stdout:
IRQ7 level 4 = group 4 sub 0: preempts
IRQ12 level 4 = group 4 sub 0: preempts
IRQ3 level 5 = group 5 sub 0: preempts
IRQ20 level 9 = group 9 sub 0: waits
===
stdin: 2 6 3 5 12 4 7 4 20 9 1 2
stdout:
IRQ1 level 2 = group 0 sub 2: preempts
IRQ7 level 4 = group 1 sub 0: waits
IRQ12 level 4 = group 1 sub 0: waits
IRQ3 level 5 = group 1 sub 1: waits
IRQ20 level 9 = group 2 sub 1: waits
===
stdin: 0 -1 30 15 2 0 9 7
stdout:
IRQ2 level 0 = group 0 sub 0: runs
IRQ9 level 7 = group 0 sub 7: runs
IRQ30 level 15 = group 0 sub 15: runs
---hint
При `g` битах группы группа — `level >> (4 - g)`, подприоритет — `level & ((1u << (4 - g)) - 1u)`. При `g = 0` все прерывания в группе 0. Отсортируйте вставками по правилу «группа, подприоритет, номер», затем сравните группу каждого с группой `a`.
````
