---
id: emb-7-1
title: Таблица векторов Cortex-M
summary: Начальный указатель стека и вектор сброса, номера системных исключений и прерываний, бит Thumb в адресе обработчика, слабые обработчики по умолчанию, перенос таблицы через VTOR и её выравнивание.
sources: Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 4 «Процедура загрузки» (4.2 «Таблица векторов прерываний»); Козаченко В. Ф. и др. «Практический курс микропроцессорной техники на базе процессорных ядер ARM-Cortex-M3/M4/M4F» (2019), гл. 5 «Архитектура процессорных ядер ARM Cortex-M3/M4/M4F», гл. 6 «Унифицированная карта памяти процессорных ядер ARM»; White E. «Making Embedded Systems», 2-е изд. (2024), гл. 5 «Interrupts» (Initializing the Vector Table, Looking Up the ISR)
---

В уроке [Прерывания](#/l/emb-2-3) таблица векторов была массивом указателей на функции, а «процессор» вызывал из неё обработчик по номеру. Эта часть посвящена тому, как то же самое устроено у ядер **Cortex-M** — самой распространённой архитектуры 32-битных микроконтроллеров (STM32, nRF52, LPC, SAM, RP2040, MSP432 и многие другие). Здесь всё по-прежнему выполняется как модели на Си: память и регистры ядра — массивы и переменные, а программа разбирает их так же, как это делает процессор или отладчик.

## Что лежит в начале флеш-памяти

После сброса Cortex-M не начинает выполнять код с нулевого адреса, как 8086. Он **читает два слова** из начала таблицы векторов (Лакамера, 4.2):

1. слово 0 — начальное значение указателя стека `MSP`; обычно это адрес сразу за концом ОЗУ, потому что стек растёт вниз;
2. слово 1 — адрес обработчика сброса `Reset_Handler`; с него и начинается выполнение.

Поэтому первую функцию программы можно написать на Си: стек уже настроен самим процессором, ассемблерная «прокладка» не нужна. Что делает `Reset_Handler` дальше — копирует `.data`, обнуляет `.bss` и вызывает `main` — разобрано в уроке [До main](#/l/emb-2-1).

Дальше идут остальные векторы. Первые 16 позиций определены архитектурой и одинаковы у всех Cortex-M3/M4/M7; с позиции 16 начинаются прерывания периферии, и их порядок свой у каждого микроконтроллера:

| Номер исключения | Имя | IRQn в CMSIS | Приоритет |
|---|---|---|---|
| — (слово 0) | начальный `MSP` | — | — |
| 1 | Reset | — | −3, самый высокий |
| 2 | NMI | −14 | −2 |
| 3 | HardFault | −13 | −1 |
| 4 | MemManage | −12 | настраивается |
| 5 | BusFault | −11 | настраивается |
| 6 | UsageFault | −10 | настраивается |
| 7–10 | зарезервированы | — | — |
| 11 | SVCall | −5 | настраивается |
| 12 | DebugMon | −4 | настраивается |
| 13 | зарезервирован | — | — |
| 14 | PendSV | −2 | настраивается |
| 15 | SysTick | −1 | настраивается |
| 16 + n | прерывание периферии n | n | настраивается |

Номеров два, и их легко спутать. **Номер исключения** — позиция в таблице; его показывает регистр `IPSR`, когда процессор выполняет обработчик. **IRQn** — номер в библиотеке CMSIS и в документации микроконтроллера: для прерываний периферии он считается от нуля, а у системных исключений отрицательный. Связь простая: `номер исключения = IRQn + 16`. Например, у STM32F4 прерывание `USART1_IRQn` равно 37, значит, его вектор — слово 53 таблицы, по адресу `53 × 4 = 0xD4` от её начала.

## Бит Thumb

Cortex-M выполняет только команды Thumb. Признак Thumb — **младший бит** адреса перехода: компоновщик сам записывает в таблицу адрес функции плюс один. Функция `Reset_Handler` по адресу `0x080001C0` попадёт в таблицу как `0x080001C1`. Если в векторе окажется чётное число, процессор при входе в исключение попытается перейти в режим ARM, которого у него нет, и сработает ошибка `INVSTATE` (о ней — в уроке [Ошибки ядра](#/l/emb-7-4)). Та же беда случается при вызове функции через указатель, собранный из числа руками.

Ниже программа читает начало образа прошивки так, как его показывает шестнадцатеричный дамп, и проверяет каждое слово. Адреса — как у STM32F4: флеш с `0x08000000`, ОЗУ с `0x20000000`.

```c
#include <stdio.h>
#include <stdint.h>

#define FLASH_START 0x08000000u
#define FLASH_END   0x08080000u          /* 512 KiB of flash */
#define RAM_START   0x20000000u
#define RAM_END     0x20020000u          /* 128 KiB of RAM */

static const char *const system_names[16] = {
    "initial SP", "Reset", "NMI", "HardFault", "MemManage", "BusFault",
    "UsageFault", "reserved", "reserved", "reserved", "reserved",
    "SVCall", "DebugMon", "reserved", "PendSV", "SysTick",
};

/* The first 20 words of a firmware image, as a hex dump shows them. */
static const uint32_t image[20] = {
    0x20020000u, 0x080001C1u, 0x0800020Du, 0x0800020Fu,
    0x08000211u, 0x08000213u, 0x08000215u, 0u,
    0u, 0u, 0u, 0x08000217u,
    0x08000219u, 0u, 0x0800021Bu, 0x0800021Du,
    0x0800020Du, 0x08000304u, 0x0800020Du, 0x0800020Du,
};

static int is_reserved(unsigned n)
{
    return (n >= 7u && n <= 10u) || n == 13u;
}

int main(void)
{
    printf("exc  IRQn  name        word        note\n");
    for (unsigned n = 0u; n < 20u; n++) {
        uint32_t w = image[n];
        uint32_t target = w & ~1u;           /* the address of the code itself */
        const char *note = "";
        char name[16];

        if (n < 16u) {
            snprintf(name, sizeof name, "%s", system_names[n]);
        } else {
            snprintf(name, sizeof name, "IRQ%u", n - 16u);
        }
        if (n == 0u) {
            note = (w > RAM_START && w <= RAM_END) ? "stack top in RAM" : "NOT in RAM";
        } else if (is_reserved(n)) {
            note = (w == 0u) ? "" : "must be 0";
        } else if ((w & 1u) == 0u) {
            note = "Thumb bit clear: INVSTATE";
        } else if (target < FLASH_START || target >= FLASH_END) {
            note = "outside flash";
        } else if (w == image[2] && n != 2u) {
            note = "same as NMI: default handler";
        }
        printf("%3u %5d  %-10s  0x%08lX  %s\n", n, (int)n - 16, name,
               (unsigned long)w, note);
    }
    return 0;
}
```

Столбец IRQn — просто `номер − 16`: у системных исключений получаются те же отрицательные числа, что в CMSIS (у слова 0, Reset и зарезервированных позиций имён в CMSIS нет). Видно и две типичные вещи. Во-первых, многие векторы указывают на **один и тот же** адрес `0x0800020D`: это обработчик по умолчанию. Во-вторых, вектор `IRQ1` чётный — такая таблица соберётся без единого предупреждения, а сломается только тогда, когда прерывание 1 впервые сработает.

## Обработчики по умолчанию

В файле запуска от производителя (`startup_stm32f407xx.s` и подобных) каждое имя обработчика объявлено **слабым** псевдонимом одной функции-заглушки:

```c norun
void Default_Handler(void)
{
    for (;;) {
        /* an interrupt without a handler: stop here, the watchdog will reset */
    }
}

void USART1_IRQHandler(void) __attribute__((weak, alias("Default_Handler")));
void TIM2_IRQHandler(void)   __attribute__((weak, alias("Default_Handler")));
```

Слабый символ компоновщик берёт, только если нигде нет сильного с тем же именем. Напишите в своём файле `void USART1_IRQHandler(void) { … }` — и в таблицу попадёт ваша функция, а файл запуска править не нужно. Обратная сторона — **опечатка в имени**: `void USART1_IRQHandle(void)` компилируется без ошибок, просто становится ещё одной функцией, а прерывание по-прежнему уходит в `Default_Handler` и программа «зависает». Если отладчик остановил программу в `Default_Handler`, первым делом посмотрите `IPSR`: в нём номер исключения, которое туда привело.

> [!EMBEDDED]
> Заглушка с бесконечным циклом удобна в отладке, но в готовом изделии лучше, чтобы она записала номер из `IPSR` в память, переживающую сброс, и перезапустила систему — как обработчик ошибок из урока [Разбор HardFault](#/l/emb-7-5).

## Перенос таблицы: VTOR

Таблица не обязана лежать в начале флеш-памяти. Регистр **VTOR** (*Vector Table Offset Register*, адрес `0xE000ED08`) хранит её начало, и процессор при каждом исключении берёт вектор по адресу `VTOR + 4 × номер`. После сброса `VTOR` указывает на адрес 0, куда у STM32 отображается начало флеш-памяти. Переносить таблицу нужно в двух случаях:

- **загрузчик** запускает приложение, у которого своя таблица — например, с адреса `0x08004000` (урок [Загрузчик и обновление](#/l/emb-4-7));
- таблицу копируют **в ОЗУ**, чтобы менять обработчики на ходу или чтобы вектор читался быстрее, чем из флеш-памяти с задержками.

```c norun
#define SCB_VTOR (*(volatile uint32_t *)0xE000ED08u)

extern const uint32_t app_vectors[];     /* placed by the linker script */

void use_app_vectors(void)
{
    SCB_VTOR = (uint32_t)app_vectors;
    __asm volatile ("dsb");              /* the write completes before the next exception */
}
```

У адреса таблицы есть требование: он должен быть выровнен на размер таблицы, **округлённый вверх до степени двойки**, и не меньше чем на 128 байт. У микроконтроллера с 82 прерываниями в таблице `16 + 82 = 98` слов, то есть 392 байта; ближайшая степень двойки — 512, значит, таблица может начинаться с `0x08004000` или `0x08004200`, но не с `0x08004100`. Младшие биты адреса процессор не хранит, и таблица с неправильным адресом будет читаться со смещением — каждое прерывание вызовет чужой обработчик. Это упражнение E7-2.

```quiz
? Что процессор Cortex-M читает из таблицы векторов сразу после сброса?
+ начальное значение указателя стека и адрес обработчика сброса
- первую команду программы
- только адрес функции main

? Прерывание периферии имеет IRQn = 37. Какой у него номер исключения?
+ 53
- 37
- 21

? Почему в таблице векторов адреса обработчиков нечётные?
+ младший бит — признак режима Thumb, сам код лежит по чётному адресу
- обработчики выравниваются по нечётным адресам
- так компоновщик отмечает слабые символы

? Обработчик назван `TIM2_IRQHandle` вместо `TIM2_IRQHandler`. Что будет?
+ программа соберётся, но прерывание уйдёт в обработчик по умолчанию
- ошибка компиляции
- ошибка компоновки: два символа с одним адресом

? В таблице 16 + 100 векторов. На сколько байт выровнять её адрес для VTOR?
+ 512
- 464
- 128
```

## Упражнения

````task
id: emb-ex-7-1
title: Упражнение E7-1. Проверка таблицы векторов
---
Перед прошивкой образ проверяют программой: таблица векторов, собранная с ошибкой, проявится только тогда, когда сработает испорченный вектор. Ввод: число слов `n` (от 2 до 64), затем `n` слов таблицы в шестнадцатеричном виде. Флеш — `0x08000000`…`0x0807FFFF`, ОЗУ — `0x20000000`…`0x2001FFFF`.

Напишите `check_vector`, которая проверяет слово номер `n` и печатает ошибку в виде `vector N (NAME): REASON`. Имена системных векторов даны в массиве `names`, у прерываний имя `IRQk`, где `k = N − 16`. Правила:

1. Слово 0 — начальный указатель стека: больше `0x20000000` и не больше `0x20020000` (иначе `not a RAM address`), кратно 8 (иначе `not 8-byte aligned`); если обе ошибки — печатается только первая.
2. Зарезервированные слова 7–10 и 13 должны быть равны 0 (иначе `must be 0`).
3. Остальные слова: `0` — `empty`; чётное — `Thumb bit clear`; адрес без младшего бита вне флеш-памяти — `outside flash`. Проверки идут в этом порядке, печатается первая сработавшая.

Функция возвращает 1, если нашла ошибку, иначе 0. В конце `main` печатает `table ok` или `N errors`.
---starter
#include <stdio.h>
#include <stdint.h>

#define FLASH_START 0x08000000u
#define FLASH_END   0x08080000u
#define RAM_START   0x20000000u
#define RAM_END     0x20020000u

static const char *const names[16] = {
    "initial SP", "Reset", "NMI", "HardFault", "MemManage", "BusFault",
    "UsageFault", "reserved", "reserved", "reserved", "reserved",
    "SVCall", "DebugMon", "reserved", "PendSV", "SysTick",
};

/* Checks word number n of the table; prints an error and returns 1, or returns 0. */
static int check_vector(unsigned n, uint32_t w)
{
    (void)n;
    (void)w;
    return 0;                           /* your code */
}

int main(void)
{
    unsigned count;
    unsigned errors = 0u;

    if (scanf("%u", &count) != 1 || count < 2u || count > 64u) {
        return 1;
    }
    for (unsigned n = 0u; n < count; n++) {
        unsigned long w;

        if (scanf("%lx", &w) != 1) {
            return 1;
        }
        errors += (unsigned)check_vector(n, (uint32_t)w);
    }
    if (errors == 0u) {
        printf("table ok\n");
    } else {
        printf("%u errors\n", errors);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define FLASH_START 0x08000000u
#define FLASH_END   0x08080000u
#define RAM_START   0x20000000u
#define RAM_END     0x20020000u

static const char *const names[16] = {
    "initial SP", "Reset", "NMI", "HardFault", "MemManage", "BusFault",
    "UsageFault", "reserved", "reserved", "reserved", "reserved",
    "SVCall", "DebugMon", "reserved", "PendSV", "SysTick",
};

/* Prints one error line for vector n. */
static void report(unsigned n, const char *reason)
{
    if (n < 16u) {
        printf("vector %u (%s): %s\n", n, names[n], reason);
    } else {
        printf("vector %u (IRQ%u): %s\n", n, n - 16u, reason);
    }
}

/* Checks word number n of the table; prints an error and returns 1, or returns 0. */
static int check_vector(unsigned n, uint32_t w)
{
    const char *reason = NULL;

    if (n == 0u) {
        if (w <= RAM_START || w > RAM_END) {
            reason = "not a RAM address";
        } else if ((w & 7u) != 0u) {
            reason = "not 8-byte aligned";
        }
    } else if ((n >= 7u && n <= 10u) || n == 13u) {
        if (w != 0u) {
            reason = "must be 0";
        }
    } else if (w == 0u) {
        reason = "empty";
    } else if ((w & 1u) == 0u) {
        reason = "Thumb bit clear";
    } else if ((w & ~1u) < FLASH_START || (w & ~1u) >= FLASH_END) {
        reason = "outside flash";
    }
    if (reason == NULL) {
        return 0;
    }
    report(n, reason);
    return 1;
}

int main(void)
{
    unsigned count;
    unsigned errors = 0u;

    if (scanf("%u", &count) != 1 || count < 2u || count > 64u) {
        return 1;
    }
    for (unsigned n = 0u; n < count; n++) {
        unsigned long w;

        if (scanf("%lx", &w) != 1) {
            return 1;
        }
        errors += (unsigned)check_vector(n, (uint32_t)w);
    }
    if (errors == 0u) {
        printf("table ok\n");
    } else {
        printf("%u errors\n", errors);
    }
    return 0;
}
---tests
stdin: 18 20020000 080001C1 0800020D 0800020F 08000211 08000213 08000215 0 0 0 0 08000217 08000219 0 0800021B 0800021D 0800020D 0800020D
stdout:
table ok
===
stdin: 20 2001FFFC 080001C0 0800020D 0 08000211 08000213 08000215 0 0 1 0 08000217 08000219 0 0800021B 0800021D 0800020D 20000301 0800020D 08080001
stdout:
vector 0 (initial SP): not 8-byte aligned
vector 1 (Reset): Thumb bit clear
vector 3 (HardFault): empty
vector 9 (reserved): must be 0
vector 17 (IRQ1): outside flash
vector 19 (IRQ3): outside flash
6 errors
===
stdin: 4 30000000 080001C1 0800020D 1
stdout:
vector 0 (initial SP): not a RAM address
vector 3 (HardFault): outside flash
2 errors
---hint
Сначала разберите три случая: слово 0, зарезервированные слова, остальные. В каждом выберите строку причины (`reason`), начиная с первого правила; если причина нашлась — напечатайте её и верните 1. Адрес кода — `w & ~1u`.
````

````task
id: emb-ex-7-2
title: Упражнение E7-2. Адрес для VTOR
---
Загрузчик ставит таблицу векторов приложения по адресу из заголовка образа. Ввод: пары `irqs address`, где `irqs` — число прерываний периферии (от 1 до 240), `address` — предлагаемый адрес таблицы в шестнадцатеричном виде.

Для каждой пары напечатайте строку `V vectors, B bytes, align A: ` и дальше `0x........ ok`, если адрес выровнен, или `0x........ misaligned, use 0x........` с ближайшим выровненным адресом **не меньше** предложенного. Здесь `V = 16 + irqs`, `B = 4 · V`, `A` — наименьшая степень двойки не меньше `B`, но не меньше 128.
---starter
#include <stdio.h>
#include <stdint.h>

/* Returns the alignment the vector table needs for VTOR, in bytes. */
static uint32_t vtor_alignment(uint32_t bytes)
{
    (void)bytes;
    return 128u;                        /* your code */
}

int main(void)
{
    unsigned irqs;
    unsigned long address;

    while (scanf("%u %lx", &irqs, &address) == 2) {
        uint32_t vectors = 16u + irqs;
        uint32_t bytes = 4u * vectors;
        uint32_t align = vtor_alignment(bytes);

        printf("%lu vectors, %lu bytes, align %lu: ", (unsigned long)vectors,
               (unsigned long)bytes, (unsigned long)align);
        /* your code: ok or misaligned */
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* Returns the alignment the vector table needs for VTOR, in bytes. */
static uint32_t vtor_alignment(uint32_t bytes)
{
    uint32_t align = 128u;

    while (align < bytes) {
        align <<= 1;
    }
    return align;
}

int main(void)
{
    unsigned irqs;
    unsigned long address;

    while (scanf("%u %lx", &irqs, &address) == 2) {
        uint32_t vectors = 16u + irqs;
        uint32_t bytes = 4u * vectors;
        uint32_t align = vtor_alignment(bytes);
        uint32_t a = (uint32_t)address;

        printf("%lu vectors, %lu bytes, align %lu: ", (unsigned long)vectors,
               (unsigned long)bytes, (unsigned long)align);
        if ((a & (align - 1u)) == 0u) {
            printf("0x%08lX ok", (unsigned long)a);
        } else {
            uint32_t next = (a + align - 1u) & ~(align - 1u);

            printf("0x%08lX misaligned, use 0x%08lX", (unsigned long)a, (unsigned long)next);
        }
        printf("\n");
    }
    return 0;
}
---rules
require /align\s*-\s*1u?/ Check the low bits with the mask align - 1
---tests
stdin: 82 08004000 82 08004100 82 08004200
stdout:
98 vectors, 392 bytes, align 512: 0x08004000 ok
98 vectors, 392 bytes, align 512: 0x08004100 misaligned, use 0x08004200
98 vectors, 392 bytes, align 512: 0x08004200 ok
===
stdin: 8 20000080 16 20000080 240 08010000 240 08010400
stdout:
24 vectors, 96 bytes, align 128: 0x20000080 ok
32 vectors, 128 bytes, align 128: 0x20000080 ok
256 vectors, 1024 bytes, align 1024: 0x08010000 ok
256 vectors, 1024 bytes, align 1024: 0x08010400 ok
===
stdin: 1 08000000 113 08002010
stdout:
17 vectors, 68 bytes, align 128: 0x08000000 ok
129 vectors, 516 bytes, align 1024: 0x08002010 misaligned, use 0x08002400
---hint
Выравнивание: начните со 128 и удваивайте, пока оно меньше `bytes`. Адрес выровнен, если `(a & (align - 1u)) == 0`. Округление вверх: `(a + align - 1u) & ~(align - 1u)`.
````
