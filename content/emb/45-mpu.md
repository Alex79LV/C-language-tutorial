---
id: emb-7-6
title: Блок защиты памяти MPU
summary: Области MPU — размер степенью двойки и выравнивание на размер, поле SIZE, права доступа AP и запрет выполнения XN, восемь подобластей, перекрытие областей и фоновая карта, защита границы стека и нулевого указателя, ошибка MemManage с адресом в MMFAR.
sources: Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 5 «Управление памятью» (5.3 «Стек выполнения», 5.5 «Блок защиты памяти»); White E. «Making Embedded Systems», 2-е изд. (2024), гл. 9 (Stack Overflows and Buffer Overflows); Козаченко В. Ф. и др. (2019), гл. 6 «Унифицированная карта памяти процессорных ядер ARM»
---

У Cortex-M нет виртуальной памяти: любой указатель может прочитать и записать любой адрес, и переполненный стек молча затирает переменные рядом с ним (урок [Стек и память под контролем](#/l/emb-2-2)). **MPU** (*Memory Protection Unit*) — необязательный блок ядра, который проверяет каждое обращение по таблице из нескольких **областей** и при нарушении вызывает ошибку MemManage (урок [Ошибки ядра](#/l/emb-7-4)) вместо того, чтобы позволить порче случиться. У Cortex-M3 и M4 областей обычно 8, у M7 бывает 16 (Лакамера, 5.5).

## Область

Область описывают два регистра (база MPU — `0xE000ED90`):

- **RBAR** — базовый адрес области;
- **RASR** — размер, права и атрибуты.

Главное ограничение архитектуры ARMv7-M: размер области — **степень двойки** от 32 байт до 4 ГБ, а база **выровнена на размер**. Размер кодируется полем `SIZE` (биты 1–5 `RASR`): область занимает `2^(SIZE+1)` байт, так что 32 байта — `SIZE = 4`, 1 КБ — 9, 256 КБ — 17. Область в 4 КБ может начинаться с `0x20001000`, но не с `0x20000800`. Буфер произвольного размера и положения область точно не накроет: придётся взять область больше и выровнять — это упражнение E7-11.

Права — поле `AP` (биты 24–26) отдельно для привилегированного кода (ядро ОСРВ, обработчики) и непривилегированного (задачи пользователя):

| `AP` | Привилегированный | Непривилегированный |
|---|---|---|
| 0 | нет доступа | нет доступа |
| 1 | чтение и запись | нет доступа |
| 2 | чтение и запись | только чтение |
| 3 | чтение и запись | чтение и запись |
| 5 | только чтение | нет доступа |
| 6, 7 | только чтение | только чтение |

Бит `XN` (28) запрещает выполнять код из области. Обращение без права даёт `DACCVIOL`, попытка выполнить — `IACCVIOL`, а адрес нарушения попадает в `MMFAR`.

Ещё три правила:

- **Перекрытие**: если адрес попал в несколько областей, решает область с **большим** номером. Так делают «дырки»: большая область 0 разрешает всё ОЗУ, маленькая область 7 запрещает 32 байта внутри.
- **Подобласти**: область от 256 байт делится на 8 равных частей, и каждую можно выключить битом поля `SRD` (биты 8–15). Адрес в выключенной подобласти ведёт себя так, будто эта область его не покрывает.
- **Фоновая карта**: адрес вне всех областей разрешён только привилегированному коду и только если в `MPU_CTRL` установлен бит `PRIVDEFENA`; иначе — ошибка.

## Чем MPU полезен без ОСРВ

- **Граница стека.** Область в 32 байта с `AP = 0` в самом низу стека: стек, переполнившись, упрётся в неё и вызовет MemManage с флагом `MSTKERR` или `DACCVIOL` — до того как затрёт `.bss` (Лакамера, 5.3). Переполнение стека из тихой порчи данных превращается в сбой с адресом.
- **Код только из флеш-памяти.** ОЗУ с битом `XN`: если переполнение буфера подложило вместо адреса возврата адрес данных в ОЗУ (White, гл. 9), процессор откажется их выполнять.
- **Флеш-память только для чтения** — запись по испорченному указателю во флеш-память даст ошибку сразу.
- **Нулевой указатель.** Запрет доступа к первым 256 байтам адресного пространства ловит обращения через `NULL` и через поля структуры по нулевому указателю; так умеют, например, Zephyr и некоторые сборки FreeRTOS. На Cortex-M по адресу 0 обычно отображена флеш-память, и без MPU чтение `*NULL` «работает» и возвращает начало таблицы векторов.

В ОСРВ с MPU (FreeRTOS-MPU, Zephyr с пользовательскими задачами) при переключении задач переписываются несколько областей, и каждая задача видит только свой стек и свои данные.

Модель ниже проверяет обращения так, как это делает MPU:

```c
#include <stdio.h>
#include <stdint.h>

#define REGIONS 8u

struct region {
    int enabled;
    uint32_t base;
    uint32_t size;                      /* a power of two, >= 32 */
    unsigned ap;                        /* access permissions, see the table */
    int xn;                             /* execute never */
    uint8_t srd;                        /* subregion disable bits */
};

static struct region mpu[REGIONS];
static int privdefena = 1;              /* MPU_CTRL.PRIVDEFENA */

/* Returns nonzero if access kind ('r', 'w', 'x') is allowed by AP for this privilege. */
static int ap_allows(unsigned ap, int privileged, char kind)
{
    int can_read, can_write;

    switch (ap) {
    case 1u: can_read = privileged; can_write = privileged; break;
    case 2u: can_read = 1; can_write = privileged; break;
    case 3u: can_read = 1; can_write = 1; break;
    case 5u: can_read = privileged; can_write = 0; break;
    case 6u: case 7u: can_read = 1; can_write = 0; break;
    default: can_read = 0; can_write = 0; break;
    }
    return kind == 'w' ? can_write : can_read;
}

/* Checks one access; prints the verdict. */
static void mpu_access(int privileged, char kind, uint32_t addr)
{
    int hit = -1;

    for (int i = (int)REGIONS - 1; i >= 0 && hit < 0; i--) {   /* higher number wins */
        const struct region *r = &mpu[i];

        if (r->enabled && addr - r->base < r->size) {
            unsigned sub = (unsigned)((addr - r->base) / (r->size / 8u));

            if (r->size < 256u || (r->srd & (1u << sub)) == 0u) {
                hit = i;
            }
        }
    }
    printf("%-5s %c 0x%08lX: ", privileged ? "priv" : "user", kind, (unsigned long)addr);
    if (hit < 0) {
        if (privileged && privdefena) {
            printf("ok (background map)\n");
        } else {
            printf("MemManage %s\n", kind == 'x' ? "IACCVIOL" : "DACCVIOL");
        }
        return;
    }
    if (ap_allows(mpu[hit].ap, privileged, kind) && !(kind == 'x' && mpu[hit].xn)) {
        printf("ok (region %d)\n", hit);
    } else {
        printf("MemManage %s, MMFAR 0x%08lX (region %d)\n",
               kind == 'x' ? "IACCVIOL" : "DACCVIOL", (unsigned long)addr, hit);
    }
}

int main(void)
{
    /* region 0: 512 KiB flash, read-only for everybody, executable */
    mpu[0] = (struct region){ 1, 0x08000000u, 0x80000u, 6u, 0, 0u };
    /* region 1: 128 KiB RAM, read-write, never executed */
    mpu[1] = (struct region){ 1, 0x20000000u, 0x20000u, 3u, 1, 0u };
    /* region 2: first 256 bytes of the address space: the NULL guard */
    mpu[2] = (struct region){ 1, 0x00000000u, 256u, 0u, 1, 0u };
    /* region 7: 32-byte guard at the bottom of the main stack (stack 0x2001F000..0x2001FFFF) */
    mpu[7] = (struct region){ 1, 0x2001F000u, 32u, 0u, 1, 0u };

    mpu_access(1, 'x', 0x08000A4Cu);        /* running code from flash */
    mpu_access(1, 'w', 0x08000A4Cu);        /* stray write into flash */
    mpu_access(1, 'w', 0x20000400u);        /* a global variable */
    mpu_access(1, 'x', 0x20000400u);        /* jump into data after a buffer overflow */
    mpu_access(1, 'r', 0x00000004u);        /* p->field with p == NULL */
    mpu_access(1, 'w', 0x2001F01Cu);        /* the stack ran into its guard */
    mpu_access(1, 'w', 0x40011004u);        /* a peripheral register: background map */
    mpu_access(0, 'r', 0x40011004u);        /* the same from an unprivileged task */
    return 0;
}
```

> [!EMBEDDED]
> Области меняют только при выключенном MPU или так, чтобы ни одна промежуточная настройка не запретила выполняемый сейчас код. После записи в `MPU_CTRL` нужны барьеры `dsb` и `isb`: следующие команды должны выполняться уже с новыми правилами. У ядер ARMv8-M (Cortex-M23, M33, M55) MPU устроен иначе — область задаётся началом и концом с шагом 32 байта, и степень двойки больше не нужна.

```quiz
? Какую область MPU Cortex-M3/M4 можно задать?
+ 4 КБ с адреса 0x20003000
- 3 КБ с адреса 0x20003000
- 4 КБ с адреса 0x20003800

? Адрес попал в области 1 и 5 с разными правами. Какая решает?
+ область 5: побеждает больший номер
- область 1: побеждает меньший номер
- доступ запрещается, если правила различаются

? Чем полезна область без доступа размером 32 байта в самом низу стека?
+ переполнение стека вызовет MemManage вместо тихой порчи соседних данных
- стек станет на 32 байта больше
- обработчики прерываний получат отдельный стек

? Код пытается выполнить команды из ОЗУ, а у области ОЗУ установлен XN. Какой флаг будет в CFSR?
+ IACCVIOL
- DACCVIOL
- UNDEFINSTR

? Что значит поле SIZE = 11 в RASR?
+ область в 4 КБ: размер 2 в степени SIZE + 1
- область в 11 КБ
- область в 2 КБ
```

## Упражнения

````task
id: emb-ex-7-11
title: Упражнение E7-11. Подобрать область
---
Нужно защитить буфер, заданный началом и длиной. Ввод: пары `base length` в шестнадцатеричном виде до конца ввода (`length > 0`, буфер не выходит за `0xFFFFFFFF`).

Если `length` — степень двойки не меньше 32, а `base` кратен `length`, напечатайте `0x........ +0x...: region SIZE s, RBAR 0x........`, где `s = log2(length) − 1`. Иначе найдите **наименьшую** область, которая целиком накрывает буфер: размер `P` — степень двойки не меньше 32, начало — `base`, округлённый вниз до кратного `P`, конец области не раньше конца буфера. Напечатайте `0x........ +0x...: cover 0x........ +0x... (SIZE s)`. Длины печатаются без ведущих нулей, заглавными буквами.
---starter
#include <stdio.h>
#include <stdint.h>

/* Returns log2(p) for a power of two p. */
static unsigned log2u(uint32_t p)
{
    unsigned n = 0u;

    while (p > 1u) {
        p >>= 1;
        n++;
    }
    return n;
}

int main(void)
{
    unsigned long base, length;

    while (scanf("%lx %lx", &base, &length) == 2) {
        printf("0x%08lX +0x%lX: ", base, length);
        /* your code */
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* Returns log2(p) for a power of two p. */
static unsigned log2u(uint32_t p)
{
    unsigned n = 0u;

    while (p > 1u) {
        p >>= 1;
        n++;
    }
    return n;
}

static int is_power_of_two(uint32_t x)
{
    return x != 0u && (x & (x - 1u)) == 0u;
}

int main(void)
{
    unsigned long base, length;

    while (scanf("%lx %lx", &base, &length) == 2) {
        uint32_t b = (uint32_t)base;
        uint32_t len = (uint32_t)length;

        printf("0x%08lX +0x%lX: ", base, length);
        if (is_power_of_two(len) && len >= 32u && (b & (len - 1u)) == 0u) {
            printf("region SIZE %u, RBAR 0x%08lX", log2u(len) - 1u, (unsigned long)b);
        } else {
            uint32_t p = 32u;
            uint32_t start = b & ~(p - 1u);

            /* the buffer fits if its end offset from start is within p */
            while ((b - start) + (len - 1u) > p - 1u) {
                p <<= 1;
                start = b & ~(p - 1u);
            }
            printf("cover 0x%08lX +0x%lX (SIZE %u)", (unsigned long)start,
                   (unsigned long)p, log2u(p) - 1u);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 20001000 1000 20000800 1000 20000000 20
stdout:
0x20001000 +0x1000: region SIZE 11, RBAR 0x20001000
0x20000800 +0x1000: cover 0x20000000 +0x2000 (SIZE 12)
0x20000000 +0x20: region SIZE 4, RBAR 0x20000000
===
stdin: 20000F00 200 20003FF0 20 20000010 10
stdout:
0x20000F00 +0x200: cover 0x20000000 +0x2000 (SIZE 12)
0x20003FF0 +0x20: cover 0x20000000 +0x8000 (SIZE 14)
0x20000010 +0x10: cover 0x20000000 +0x20 (SIZE 4)
===
stdin: 08000000 80000 20001234 300 20007FFF 2
stdout:
0x08000000 +0x80000: region SIZE 18, RBAR 0x08000000
0x20001234 +0x300: cover 0x20001000 +0x800 (SIZE 10)
0x20007FFF +0x2: cover 0x20000000 +0x10000 (SIZE 15)
---hint
Точное попадание: длина — степень двойки (`x & (x - 1) == 0`), не меньше 32 и `base & (len - 1) == 0`. Иначе начните с `P = 32` и удваивайте, пока буфер не поместится в область с началом `base & ~(P - 1)`. Сравнивайте смещения, а не концы: `(b - start) + (len - 1) <= P - 1`, так не будет переполнения.
````

````task
id: emb-ex-7-12
title: Упражнение E7-12. Проверка доступа MPU
---
Ввод — команды до конца ввода:

- `region N BASE SIZE AP XN` — включить область `N` (0…7); `BASE` и `SIZE` шестнадцатеричные (размер — степень двойки, база выровнена), `AP` и `XN` — десятичные;
- `privdef V` — значение бита `PRIVDEFENA` (0 или 1, в начале 0);
- `priv K ADDR` или `user K ADDR` — обращение привилегированного или непривилегированного кода, `K` — `r`, `w` или `x`, адрес шестнадцатеричный.

На каждое обращение напечатайте `ok N` (номер области), `ok background`, или `fault DACCVIOL 0x........` / `fault IACCVIOL 0x........` (для `x`). Правила — как в уроке: побеждает область с большим номером; права по таблице `AP` (значение 4 — нет доступа); для `x` нужно право чтения и `XN = 0`; вне областей — фоновая карта для привилегированного кода при `PRIVDEFENA = 1`, иначе ошибка. Подобластей нет.
---starter
#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct region {
    int enabled;
    uint32_t base, size;
    unsigned ap;
    int xn;
};

static struct region mpu[8];
static int privdefena;

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "region") == 0) {
            unsigned n, ap;
            unsigned long base, size;
            int xn;

            if (scanf("%u %lx %lx %u %d", &n, &base, &size, &ap, &xn) == 5 && n < 8u) {
                mpu[n] = (struct region){ 1, (uint32_t)base, (uint32_t)size, ap, xn };
            }
        } else if (strcmp(cmd, "privdef") == 0) {
            if (scanf("%d", &privdefena) != 1) {
                return 1;
            }
        } else {
            char kind[4];
            unsigned long addr;

            if (scanf("%3s %lx", kind, &addr) != 2) {
                return 1;
            }
            /* your code */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct region {
    int enabled;
    uint32_t base, size;
    unsigned ap;
    int xn;
};

static struct region mpu[8];
static int privdefena;

/* Returns nonzero if AP lets this privilege read (want_write == 0) or write. */
static int ap_allows(unsigned ap, int privileged, int want_write)
{
    int r = 0, w = 0;

    switch (ap) {
    case 1u: r = privileged; w = privileged; break;
    case 2u: r = 1; w = privileged; break;
    case 3u: r = 1; w = 1; break;
    case 5u: r = privileged; break;
    case 6u: case 7u: r = 1; break;
    default: break;
    }
    return want_write ? w : r;
}

static void check(int privileged, char kind, uint32_t addr)
{
    const char *flag = kind == 'x' ? "IACCVIOL" : "DACCVIOL";

    for (int i = 7; i >= 0; i--) {
        const struct region *r = &mpu[i];

        if (r->enabled && addr - r->base < r->size) {
            if (ap_allows(r->ap, privileged, kind == 'w') && !(kind == 'x' && r->xn)) {
                printf("ok %d\n", i);
            } else {
                printf("fault %s 0x%08lX\n", flag, (unsigned long)addr);
            }
            return;
        }
    }
    if (privileged && privdefena) {
        printf("ok background\n");
    } else {
        printf("fault %s 0x%08lX\n", flag, (unsigned long)addr);
    }
}

int main(void)
{
    char cmd[8];

    while (scanf("%7s", cmd) == 1) {
        if (strcmp(cmd, "region") == 0) {
            unsigned n, ap;
            unsigned long base, size;
            int xn;

            if (scanf("%u %lx %lx %u %d", &n, &base, &size, &ap, &xn) == 5 && n < 8u) {
                mpu[n] = (struct region){ 1, (uint32_t)base, (uint32_t)size, ap, xn };
            }
        } else if (strcmp(cmd, "privdef") == 0) {
            if (scanf("%d", &privdefena) != 1) {
                return 1;
            }
        } else {
            char kind[4];
            unsigned long addr;

            if (scanf("%3s %lx", kind, &addr) != 2) {
                return 1;
            }
            check(strcmp(cmd, "priv") == 0, kind[0], (uint32_t)addr);
        }
    }
    return 0;
}
---tests
stdin: region 0 08000000 80000 6 0 region 1 20000000 20000 3 1 priv x 08000100 priv w 08000100 user r 20000004 user x 20000004 priv r 40000000
stdout:
ok 0
fault DACCVIOL 0x08000100
ok 1
fault IACCVIOL 0x20000004
fault DACCVIOL 0x40000000
===
stdin: privdef 1 region 0 20000000 20000 3 1 region 7 2001F000 20 0 1 priv w 2001EFFC priv w 2001F010 priv r 40011000 user r 40011000
stdout:
ok 0
fault DACCVIOL 0x2001F010
ok background
fault DACCVIOL 0x40011000
===
stdin: region 3 20004000 4000 2 1 region 2 20000000 10000 1 1 user r 20004010 user w 20004010 user r 20000010 priv w 20000010 priv w 20004010 region 5 20004000 1000 5 0 priv x 20004100 user r 20004100 priv r 20005000
stdout:
ok 3
fault DACCVIOL 0x20004010
fault DACCVIOL 0x20000010
ok 2
ok 3
ok 5
fault DACCVIOL 0x20004100
ok 3
---hint
Перебирайте области от 7 к 0: первая включённая, в которую попал адрес (`addr - base < size`), решает всё. Права — один `switch` по `AP`. Для `x` нужно право чтения и `XN = 0`. Если ни одна не подошла — фоновая карта.
````
