---
id: bits-3-1
title: Регистры периферии
summary: Регистры микроконтроллера как ячейки памяти по фиксированным адресам, volatile, структура-описание блока регистров, чтение-модификация-запись и её гонка с прерываниями, регистры установки и сброса (BSRR), флаги «запись единицы сбрасывает», битовые поля против масок. Всё — на модели порта ввода-вывода, которая работает в браузере.
sources: «C Microcontroller Bit Manipulations Explained»; «Bit Manipulation Cheat Sheet»; Barr Group «Embedded C Coding Standard», правила 1.8 (volatile), 5.3, 5.5; «Design Patterns for Embedded Systems in C», гл. 3 «Design Patterns for Accessing Hardware»; James «Deep C Dives» (2024), Dive 5 («Bit Fields»)
---

## Регистр — это ячейка памяти с побочными эффектами

В микроконтроллере периферия (порты, таймеры, UART) управляется **регистрами**. У каждого регистра есть фиксированный адрес в общем адресном пространстве (*memory-mapped I/O*). Запись в регистр включает светодиод или запускает таймер, чтение возвращает состояние входов. С точки зрения Си это просто `uint32_t` по известному адресу:

```c norun
#define GPIOA_ODR (*(volatile uint32_t *)0x48000014u)   /* output data register */

GPIOA_ODR |= (1u << 5);         /* drive pin PA5 high */
```

Производители дают заголовки, где блок регистров описан **структурой**, а адрес приводится к указателю на неё (так устроен CMSIS у ARM):

```c norun
typedef struct {
    volatile uint32_t MODER;    /* offset 0x00: pin modes, 2 bits per pin */
    volatile uint32_t OTYPER;   /* offset 0x04 */
    volatile uint32_t OSPEEDR;  /* offset 0x08 */
    volatile uint32_t PUPDR;    /* offset 0x0C */
    volatile uint32_t IDR;      /* offset 0x10: input data, read-only */
    volatile uint32_t ODR;      /* offset 0x14: output data */
    volatile uint32_t BSRR;     /* offset 0x18: bit set/reset, write-only */
} GPIO_TypeDef;

#define GPIOA ((GPIO_TypeDef *)0x48000000u)

GPIOA->ODR |= (1u << 5);
```

В браузере настоящих регистров нет. Поэтому дальше мы смоделируем порт обычной переменной-структурой, а поведение «железа» — небольшими функциями. Битовые операции при этом точно такие же, как на настоящем микроконтроллере.

## volatile

Компилятор оптимизирует обращения к памяти: если переменная не меняется в коде, он может прочитать её один раз и держать в регистре процессора. Для регистров это катастрофа. Цикл ожидания флага превратится в бесконечный, а две записи подряд — в одну:

```c norun
while ((UART->SR & UART_SR_TXE) == 0)
    ;                           /* without volatile: may read SR once and spin forever */
```

**`volatile`** говорит компилятору: «значение может измениться вне программы, а запись может иметь побочный эффект». Каждое чтение и каждая запись в коде выполняется на самом деле и в том же порядке. Barr Group (правило 1.8) требует `volatile` для регистров периферии, для глобальных переменных, которые меняет обработчик прерывания, и для переменных, общих для нескольких задач.

> [!WARNING]
> `volatile` не делает операцию **атомарной**. `x |= 1` с `volatile x` — это всё равно три действия: прочитать, изменить, записать. Об этом — следующий раздел.

## Чтение-модификация-запись

Операция `ODR |= (1u << 5)` выполняется в три шага: прочитать регистр, установить бит, записать. Если между чтением и записью сработает прерывание, которое меняет **другой** бит того же регистра, его изменение потеряется:

```
main:       read ODR (0x00)
  interrupt:   read ODR (0x00), set bit 1, write 0x02
main:       set bit 5 in its old copy (0x20), write 0x20     <- bit 1 is lost!
```

Решения:

- запретить прерывания на время операции (критическая секция);
- использовать регистры **установки и сброса**, где одна запись меняет только нужные биты. У STM32 это `BSRR`: запись единицы в бит `n` (0–15) устанавливает вывод `n`, а запись единицы в бит `n + 16` — сбрасывает. Нули ничего не меняют, поэтому чтение не нужно и гонки нет;
- у некоторых ядер есть *bit-banding* или атомарные инструкции.

Смоделируем порт с `BSRR`:

```c debug
#include <stdio.h>
#include <stdint.h>

typedef struct {
    volatile uint32_t MODER;
    volatile uint32_t ODR;
} gpio_t;

static gpio_t port;                     /* stands in for the hardware block */

/* hw_write_bsrr: what the hardware does when software writes BSRR */
static void hw_write_bsrr(gpio_t *p, uint32_t value)
{
    uint32_t set = value & 0xFFFFu, reset = value >> 16;
    p->ODR = (p->ODR & ~reset) | set;   /* set wins if both bits are written */
}

#define PIN(n)          (1u << (n))
#define BSRR_SET(n)     (1u << (n))
#define BSRR_RESET(n)   (1u << ((n) + 16))

static void set_mode(gpio_t *p, unsigned pin, unsigned mode)   /* 2 bits per pin */
{
    p->MODER = (p->MODER & ~(3u << (2 * pin))) | ((mode & 3u) << (2 * pin));
}

int main(void)
{
    set_mode(&port, 5, 1);              /* 01 = output */
    set_mode(&port, 6, 1);
    printf("MODER = 0x%08X\n", (unsigned)port.MODER);

    hw_write_bsrr(&port, BSRR_SET(5) | BSRR_SET(6));
    printf("ODR   = 0x%04X\n", (unsigned)port.ODR);
    hw_write_bsrr(&port, BSRR_RESET(5));            /* one write, no read: atomic */
    printf("ODR   = 0x%04X\n", (unsigned)port.ODR);
    printf("pin 6 is %s\n", (port.ODR & PIN(6)) ? "high" : "low");
    return 0;
}
```

`set_mode` — пример записи **поля** из двух бит (урок «Маски»): режим вывода `n` находится в битах `2n+1..2n` регистра `MODER`.

## Флаги «запись единицы сбрасывает»

Флаги состояния (пришёл байт, переполнение, ошибка) устанавливает аппаратура. Часто их сбрасывают **записью единицы** в этот бит (*write 1 to clear*, W1C). Запись нуля ничего не меняет. Это позволяет сбросить ровно те флаги, которые программа обработала, не трогая новые:

```c debug
#include <stdio.h>
#include <stdint.h>

#define SR_RXNE  (1u << 5)      /* receive register not empty */
#define SR_ORE   (1u << 3)      /* overrun error */
#define SR_TC    (1u << 6)      /* transmission complete */

static volatile uint32_t SR;    /* status register model */

static void hw_write_sr(uint32_t value)    /* hardware: W1C semantics */
{
    SR &= ~value;
}

int main(void)
{
    SR = SR_RXNE | SR_ORE | SR_TC;              /* hardware raised three flags */
    printf("SR = 0x%02X\n", (unsigned)SR);

    uint32_t pending = SR;
    if (pending & SR_ORE) {
        printf("overrun handled\n");
        hw_write_sr(SR_ORE);                    /* clears only ORE */
    }
    printf("SR = 0x%02X\n", (unsigned)SR);

    /* WRONG for W1C registers: SR |= SR_RXNE would write back all set bits = clear them all */
    hw_write_sr(SR | SR_RXNE);
    printf("after 'SR |= ...': SR = 0x%02X (TC was lost)\n", (unsigned)SR);
    return 0;
}
```

Последние строки показывают типичную ошибку: привычное `SR |= flag` для W1C-регистра читает все установленные флаги и записывает их обратно единицами — то есть сбрасывает **все**. Поэтому документация (*reference manual*) для каждого бита указывает тип доступа: `rw`, `r`, `w`, `rc_w1` (сбрасывается записью 1), `rc_r` (сбрасывается чтением).

## Битовые поля против масок

Регистр можно описать битовыми полями структуры (K&R 6.9):

```c
#include <stdio.h>
#include <stdint.h>

typedef union {
    uint32_t word;
    struct {
        uint32_t enable    : 1;     /* bit 0 */
        uint32_t mode      : 2;     /* bits 2..1 */
        uint32_t           : 1;     /* bit 3 reserved */
        uint32_t prescaler : 4;     /* bits 7..4 */
    } bits;
} timer_ctrl_t;

int main(void)
{
    timer_ctrl_t c = {0};

    c.bits.enable = 1;
    c.bits.mode = 2;
    c.bits.prescaler = 9;
    printf("word = 0x%08X\n", (unsigned)c.word);
    return 0;
}
```

Выглядит удобно, но стандарт оставляет на усмотрение компилятора порядок полей в слове (от младшего бита или от старшего), выравнивание и то, может ли поле пересекать границу слова. gcc, MSVC и компиляторы для микроконтроллеров ведут себя по-разному (вспомните разницу MinGW и Linux в K&R 6.9). Кроме того, присваивание полю — скрытое чтение-модификация-запись всего регистра, а для W1C-регистров это ошибка. Поэтому Barr Group (правило 5.5) требует следить за порядком битов в битовых полях. Многие команды запрещают битовые поля для регистров и используют только **маски и сдвиги**: так поведение явно и одинаково на всех компиляторах.

> [!EMBEDDED]
> Описание регистров в формате SVD (System View Description) для каждого микроконтроллера содержит имена полей, позиции, ширину и тип доступа. Из него генерируются заголовки с масками вида `TIM_CR1_CEN_Msk` и `TIM_CR1_CEN_Pos` — ровно те `pos` и `len`, с которыми мы работали в уроке «Маски».

```quiz
? Зачем регистру периферии `volatile`?
+ чтобы компилятор выполнял каждое чтение и запись и не кэшировал значение
- чтобы операции с ним стали атомарными
- чтобы он хранился во флеш-памяти

? Почему запись в BSRR не страдает от гонки с прерыванием?
+ одна запись меняет только указанные биты, чтение не нужно
- BSRR объявлен как `volatile`
- прерывания не могут менять порт

? Как правильно сбросить флаг ORE в регистре с семантикой «запись 1 сбрасывает»?
+ `SR = SR_ORE;`
- `SR |= SR_ORE;`
- `SR &= ~SR_ORE;`
> Запись единицы только в бит ORE; остальные нули ничего не меняют. `SR &= ~SR_ORE` записал бы единицы во все остальные установленные флаги.

? Какие биты регистра MODER задают режим вывода 7 (2 бита на вывод)?
+ 15 и 14
- 7 и 6
- 14 и 13
```

## Упражнения

````task
id: bits-ex-3-1
title: Упражнение B3-1. Модель порта
---
Используя модель из урока, напишите обработку команд:

- `mode <pin> <m>` — записать режим `m` (0–3) в поле `MODER` вывода `pin` (0–15);
- `set <pin>` и `reset <pin>` — через `hw_write_bsrr`, одной записью;
- `toggle <pin>` — инвертировать бит `ODR`, только если вывод в режиме 1 (выход), иначе напечатать `pin <n> is not an output`;
- `read <pin>` — напечатать `pin <n> = 0` или `1` по `ODR`.

После каждой команды, кроме `read` и ошибок, печатается `MODER=0x........ ODR=0x....`. Номер вывода вне 0–15 даёт `bad pin`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    volatile uint32_t MODER;
    volatile uint32_t ODR;
} gpio_t;

static gpio_t port;

static void hw_write_bsrr(gpio_t *p, uint32_t value)
{
    uint32_t set = value & 0xFFFFu, reset = value >> 16;
    p->ODR = (p->ODR & ~reset) | set;
}

int main(void)
{
    char cmd[16];
    unsigned pin, m;

    while (scanf("%15s %u", cmd, &pin) == 2) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    volatile uint32_t MODER;
    volatile uint32_t ODR;
} gpio_t;

static gpio_t port;

static void hw_write_bsrr(gpio_t *p, uint32_t value)
{
    uint32_t set = value & 0xFFFFu, reset = value >> 16;
    p->ODR = (p->ODR & ~reset) | set;
}

static unsigned get_mode(const gpio_t *p, unsigned pin)
{
    return (p->MODER >> (2 * pin)) & 3u;
}

static void set_mode(gpio_t *p, unsigned pin, unsigned mode)
{
    p->MODER = (p->MODER & ~(3u << (2 * pin))) | ((mode & 3u) << (2 * pin));
}

static void show(const gpio_t *p)
{
    printf("MODER=0x%08X ODR=0x%04X\n", (unsigned)p->MODER, (unsigned)p->ODR);
}

int main(void)
{
    char cmd[16];
    unsigned pin, m;

    while (scanf("%15s %u", cmd, &pin) == 2) {
        int is_mode = strcmp(cmd, "mode") == 0;
        if (is_mode && scanf("%u", &m) != 1)
            break;
        if (pin > 15) {
            printf("bad pin\n");
            continue;
        }
        if (is_mode) {
            set_mode(&port, pin, m);
            show(&port);
        } else if (strcmp(cmd, "set") == 0) {
            hw_write_bsrr(&port, 1u << pin);
            show(&port);
        } else if (strcmp(cmd, "reset") == 0) {
            hw_write_bsrr(&port, 1u << (pin + 16));
            show(&port);
        } else if (strcmp(cmd, "toggle") == 0) {
            if (get_mode(&port, pin) != 1) {
                printf("pin %u is not an output\n", pin);
                continue;
            }
            port.ODR ^= 1u << pin;
            show(&port);
        } else if (strcmp(cmd, "read") == 0)
            printf("pin %u = %u\n", pin, (unsigned)((port.ODR >> pin) & 1u));
    }
    return 0;
}
---tests
stdin: mode 5 1\nmode 15 3\nset 5\nset 0\ntoggle 5\ntoggle 0\nmode 0 1\ntoggle 0\nread 0\nreset 0\nread 0\nset 16\nmode 5 0
stdout:
MODER=0x00000400 ODR=0x0000
MODER=0xC0000400 ODR=0x0000
MODER=0xC0000400 ODR=0x0020
MODER=0xC0000400 ODR=0x0021
MODER=0xC0000400 ODR=0x0001
pin 0 is not an output
MODER=0xC0000401 ODR=0x0001
MODER=0xC0000401 ODR=0x0000
pin 0 = 0
MODER=0xC0000401 ODR=0x0000
pin 0 = 0
bad pin
MODER=0xC0000001 ODR=0x0000
---hint
Поле режима вывода `pin` — биты `2*pin+1..2*pin`: прочитать `(MODER >> (2*pin)) & 3`, записать — сбросить маской `~(3u << (2*pin))` и установить `(m & 3u) << (2*pin)`.
````

````task
id: bits-ex-3-2
title: Упражнение B3-2. Декодер регистра по описанию
---
Регистр управления таймера описан таблицей полей (как в SVD):

| Поле | Биты |
|---|---|
| `EN` | 0 |
| `MODE` | 2..1 |
| `PSC` | 7..4 |
| `IRQ` | 8 |
| `CH` | 15..12 |

Напишите таблицу `{имя, позиция, ширина}` и две операции:

- `decode <hex>` — напечатать значение каждого поля: `EN=1 MODE=2 PSC=10 IRQ=1 CH=3`;
- `set <поле> <значение> <hex>` — записать поле в значение регистра и напечатать результат `0x....`. Если значение не помещается в поле — `value too big`, неизвестное поле — `no field <имя>`.

Остальные биты регистра (зарезервированные) при `set` не меняются.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void)
{
    char cmd[16], name[16];
    unsigned reg, value;

    while (scanf("%15s", cmd) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

static const struct field {
    const char *name;
    unsigned pos, width;
} fields[] = {
    {"EN", 0, 1}, {"MODE", 1, 2}, {"PSC", 4, 4}, {"IRQ", 8, 1}, {"CH", 12, 4},
};
#define NFIELDS (sizeof fields / sizeof fields[0])

static uint32_t mask_of(const struct field *f)
{
    return ((UINT32_C(1) << f->width) - 1) << f->pos;
}

int main(void)
{
    char cmd[16], name[16];
    unsigned reg, value;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "decode") == 0 && scanf("%x", &reg) == 1) {
            for (size_t i = 0; i < NFIELDS; i++)
                printf("%s%s=%u", i ? " " : "", fields[i].name,
                       (unsigned)((reg & mask_of(&fields[i])) >> fields[i].pos));
            printf("\n");
        } else if (strcmp(cmd, "set") == 0 && scanf("%15s %u %x", name, &value, &reg) == 3) {
            const struct field *f = NULL;
            for (size_t i = 0; i < NFIELDS; i++)
                if (strcmp(fields[i].name, name) == 0)
                    f = &fields[i];
            if (f == NULL)
                printf("no field %s\n", name);
            else if (value >> f->width)
                printf("value too big\n");
            else
                printf("0x%04X\n", (unsigned)((reg & ~mask_of(f)) | (value << f->pos)));
        }
    }
    return 0;
}
---tests
stdin: decode 31A5\ndecode 0\ndecode FFFF\nset PSC 3 31A5\nset MODE 4 0\nset CH 15 0008\nset EN 0 FFFF\nset XYZ 1 0
stdout:
EN=1 MODE=2 PSC=10 IRQ=1 CH=3
EN=0 MODE=0 PSC=0 IRQ=0 CH=0
EN=1 MODE=3 PSC=15 IRQ=1 CH=15
0x3135
value too big
0xF008
0xFFFE
no field XYZ
---hint
Маска поля: `((1u << width) - 1) << pos`. Значение поля: `(reg & mask) >> pos`. Значение помещается в поле, если `value >> width == 0`.
````
