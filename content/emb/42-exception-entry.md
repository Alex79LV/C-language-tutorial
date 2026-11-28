---
id: emb-7-3
title: Вход в исключение и выход из него
summary: Режимы потока и обработчика, кадр исключения и его выравнивание (бит 9 сохранённого xPSR), расширенный кадр с регистрами FPU, код EXC_RETURN в LR, цепочки обработчиков и позднее прибытие, маски PRIMASK, FAULTMASK и BASEPRI.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 5 «Interrupts» (Save the Context, Restore the Context, Disabling Interrupts, Critical Sections); Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 6 (6.2 «Контроллер прерываний»), гл. 10 (10.2, 10.3); Козаченко В. Ф. и др. (2019), гл. 7 «Программная модель процессоров Cortex-M»
---

В уроке [Контекст и переключение задач](#/l/emb-5-2) разобрано, какие восемь регистров Cortex-M сам кладёт на стек при входе в исключение и как этим пользуется переключатель задач. Здесь — остальное, что нужно знать, чтобы читать стек после сбоя (урок [Разбор HardFault](#/l/emb-7-5)) и правильно запрещать прерывания.

## Два режима и два стека

Процессор работает в одном из двух режимов (Козаченко, гл. 7):

- **режим потока** (*Thread mode*) — обычная программа: `main`, главный цикл, задачи ОСРВ;
- **режим обработчика** (*Handler mode*) — любой обработчик исключения или прерывания.

Стеков тоже два: `MSP` (основной) и `PSP` (стек процесса). В режиме обработчика всегда используется `MSP`. В режиме потока — `MSP`, пока программа не переключится на `PSP`; без ОСРВ так обычно и остаётся, а ОСРВ даёт каждой задаче свой стек и ставит её `PSP`.

## Кадр и его выравнивание

Кадр исключения — `R0`–`R3`, `R12`, `LR`, `PC`, `xPSR`, 32 байта — ложится на тот стек, который использовался **до** исключения. Стандарт вызова функций ARM требует, чтобы на входе в функцию стек был выровнен на 8 байт, а обработчик — обычная функция на Си. Поэтому если в момент прерывания `SP` был кратен только 4, процессор пропускает одно слово и ставит **бит 9** в сохранённом `xPSR`. На выходе он смотрит на этот бит и убирает лишнее слово. Отладчику, который ищет, каким был `SP` до прерывания, этот бит тоже нужен.

У ядер с блоком плавающей точки (Cortex-M4F, M7) кадр может быть **расширенным**: после `xPSR` идут `S0`–`S15`, `FPSCR` и одно резервное слово, всего 26 слов, 104 байта. Расширенный кадр нужен, только если прерванный код пользовался FPU.

## EXC_RETURN

Куда возвращаться, процессор запоминает не в отдельном регистре, а в `LR`: при входе в обработчик в `LR` записывается особое число **EXC_RETURN**. Когда обработчик выполняет обычный возврат `bx lr` (или `pop {pc}`), процессор видит, что адрес начинается с `0xFFFFFF`, и вместо перехода выполняет возврат из исключения: снимает кадр и восстанавливает режим. Поэтому обработчик прерывания и пишется как обычная функция `void f(void)`.

Младшие биты EXC_RETURN описывают, что лежит на стеке:

| Бит | Значение 1 | Значение 0 |
|---|---|---|
| 4 | обычный кадр, 8 слов | расширенный кадр с FPU, 26 слов |
| 3 | возврат в режим потока | возврат в режим обработчика (вложенное прерывание) |
| 2 | кадр лежит на `PSP` | кадр лежит на `MSP` |

Допустимых значений всего шесть: `0xFFFFFFF1`, `0xFFFFFFF9`, `0xFFFFFFFD` и те же с нулём в бите 4 — `0xFFFFFFE1`, `0xFFFFFFE9`, `0xFFFFFFED`. Режим обработчика со стеком `PSP` не бывает. Если обработчик испортил `LR` (например, переполнил стек и затёр сохранённую копию), возврат с другим числом вызовет ошибку `INVPC`.

```c
#include <stdio.h>
#include <stdint.h>

/* Describes an EXC_RETURN value the way a fault handler or debugger does. */
static void describe(uint32_t lr)
{
    printf("0x%08lX: ", (unsigned long)lr);
    if ((lr >> 24) != 0xFFu) {
        printf("an ordinary return address\n");
        return;
    }
    if (lr != 0xFFFFFFF1u && lr != 0xFFFFFFF9u && lr != 0xFFFFFFFDu &&
        lr != 0xFFFFFFE1u && lr != 0xFFFFFFE9u && lr != 0xFFFFFFEDu) {
        printf("invalid EXC_RETURN: INVPC on return\n");
        return;
    }
    printf("%s mode, frame on %s, %s frame\n",
           (lr & 8u) != 0u ? "thread" : "handler",
           (lr & 4u) != 0u ? "PSP" : "MSP",
           (lr & 16u) != 0u ? "basic" : "extended (FPU)");
}

int main(void)
{
    describe(0xFFFFFFF9u);      /* interrupt from main() without an RTOS */
    describe(0xFFFFFFFDu);      /* interrupt from an RTOS task */
    describe(0xFFFFFFF1u);      /* nested interrupt */
    describe(0xFFFFFFEDu);      /* task that used the FPU */
    describe(0xFFFFFFF5u);      /* corrupted */
    describe(0x08000441u);      /* LR inside a normal function */
    return 0;
}
```

Именно бит 2 проверяет первая команда обработчика HardFault: чтобы найти кадр, нужно знать, на каком из двух стеков он лежит.

## Цепочки и позднее прибытие

Сохранение кадра занимает около 12 тактов у Cortex-M3/M4, восстановление — ещё примерно столько же. NVIC экономит их в двух случаях (Лакамера, 6.2):

- **цепочка** (*tail-chaining*): если к концу обработчика ждёт другое прерывание, процессор не снимает кадр и не кладёт его заново, а сразу переходит ко второму обработчику — переход занимает около 6 тактов;
- **позднее прибытие** (*late arrival*): если во время сохранения кадра пришло более срочное прерывание, процессор дописывает тот же кадр и начинает с более срочного обработчика.

Для программы это значит одно: время между двумя обработчиками не равно двум полным входам и выходам, и мерить задержку нужно на железе, а не складывать по справочнику.

## Маски прерываний

Запретить прерывания на Cortex-M можно тремя регистрами:

| Регистр | Что маскирует | Как ставят |
|---|---|---|
| `PRIMASK` | все исключения с настраиваемым приоритетом; NMI и HardFault работают | `cpsid i` / `cpsie i`, `__disable_irq()` |
| `FAULTMASK` | то же и HardFault; работает только NMI | `cpsid f`; снимается сам при выходе из обработчика |
| `BASEPRI` | исключения с уровнем **не срочнее** заданного; 0 — маска выключена | `msr basepri, r0`, `__set_BASEPRI()` |

`PRIMASK` — это критическая секция из урока [Общие данные и критические секции](#/l/emb-2-4): сохранить, запретить, восстановить. `BASEPRI` тоньше: он запрещает только часть прерываний. Так работает FreeRTOS на Cortex-M3/M4: её критическая секция ставит `BASEPRI` равным `configMAX_SYSCALL_INTERRUPT_PRIORITY`. Прерывания срочнее этого уровня продолжают работать даже внутри ядра — с минимальной задержкой, но **вызывать функции ОСРВ им нельзя**. Прерывания на этом уровне и ниже ядро задерживает, зато они могут вызывать функции `...FromISR`.

Сравнение идёт по байту целиком, как он лежит в регистре: при 4 битах приоритета `BASEPRI = 0x50` маскирует уровни `0x50`, `0x60`, … `0xF0` и пропускает `0x00`…`0x40`.

```c
#include <stdio.h>
#include <stdint.h>

/* Returns nonzero if an exception with priority byte prio is held back by BASEPRI. */
static int masked_by_basepri(uint8_t basepri, uint8_t prio)
{
    return basepri != 0 && prio >= basepri;     /* both promote to int */
}

int main(void)
{
    const uint8_t basepri = 0x50u;      /* configMAX_SYSCALL_INTERRUPT_PRIORITY = 5 << 4 */
    const struct { const char *name; uint8_t prio; } irqs[] = {
        { "motor PWM fault", 0x10u },
        { "encoder", 0x40u },
        { "UART RX (calls xQueueSendFromISR)", 0x50u },
        { "ADC done (calls xSemaphoreGiveFromISR)", 0x60u },
        { "SysTick / PendSV of the kernel", 0xF0u },
    };

    for (unsigned i = 0u; i < sizeof irqs / sizeof irqs[0]; i++) {
        printf("0x%02X %-40s %s\n", (unsigned)irqs[i].prio, irqs[i].name,
               masked_by_basepri(basepri, irqs[i].prio) ? "waits in critical section"
                                                        : "runs, must not call the RTOS");
    }
    return 0;
}
```

```quiz
? В каком режиме работает процессор, когда выполняется обработчик SysTick?
+ в режиме обработчика, на стеке MSP
- в режиме потока, на стеке PSP
- в режиме обработчика, на стеке PSP

? Что значит бит 9 в сохранённом на стеке xPSR?
+ процессор пропустил одно слово, чтобы выровнять кадр на 8 байт
- прерывание пришло из задачи ОСРВ
- кадр расширенный, с регистрами FPU

? В LR обработчика лежит 0xFFFFFFFD. Где искать кадр исключения?
+ на стеке PSP: прервана задача ОСРВ в режиме потока
- на стеке MSP: прерван другой обработчик
- в регистрах FPU

? Какие исключения продолжают работать при установленном PRIMASK?
+ NMI и HardFault
- только SysTick
- никакие

? При 4 битах приоритета BASEPRI = 0x50. Какое прерывание при этом выполнится?
+ с байтом приоритета 0x30
- с байтом приоритета 0x50
- с байтом приоритета 0xF0
```

## Упражнения

````task
id: emb-ex-7-5
title: Упражнение E7-5. Что значит LR
---
В дампе после сбоя сохранён регистр `LR`. Ввод: значения `LR` в шестнадцатеричном виде до конца ввода. Для каждого напечатайте строку:

- `0x........: return address` — если старший байт не `0xFF`;
- `0x........: invalid EXC_RETURN` — если старший байт `0xFF`, но значение не входит в шесть допустимых;
- иначе `0x........: MODE, STACK, N bytes`, где `MODE` — `thread` или `handler`, `STACK` — `PSP` или `MSP`, `N` — размер кадра без выравнивающего слова: 32 для обычного, 104 для расширенного.
---starter
#include <stdio.h>
#include <stdint.h>

/* Prints one line about the LR value lr. */
static void decode(uint32_t lr)
{
    printf("0x%08lX: \n", (unsigned long)lr);   /* your code */
}

int main(void)
{
    unsigned long lr;

    while (scanf("%lx", &lr) == 1) {
        decode((uint32_t)lr);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static const uint32_t valid[6] = {
    0xFFFFFFF1u, 0xFFFFFFF9u, 0xFFFFFFFDu, 0xFFFFFFE1u, 0xFFFFFFE9u, 0xFFFFFFEDu,
};

/* Prints one line about the LR value lr. */
static void decode(uint32_t lr)
{
    int ok = 0;

    printf("0x%08lX: ", (unsigned long)lr);
    if ((lr >> 24) != 0xFFu) {
        printf("return address\n");
        return;
    }
    for (unsigned i = 0u; i < 6u; i++) {
        if (lr == valid[i]) {
            ok = 1;
        }
    }
    if (!ok) {
        printf("invalid EXC_RETURN\n");
        return;
    }
    printf("%s, %s, %u bytes\n", (lr & 8u) != 0u ? "thread" : "handler",
           (lr & 4u) != 0u ? "PSP" : "MSP", (lr & 16u) != 0u ? 32u : 104u);
}

int main(void)
{
    unsigned long lr;

    while (scanf("%lx", &lr) == 1) {
        decode((uint32_t)lr);
    }
    return 0;
}
---tests
stdin: FFFFFFF9 FFFFFFFD FFFFFFF1 080012A5
stdout:
0xFFFFFFF9: thread, MSP, 32 bytes
0xFFFFFFFD: thread, PSP, 32 bytes
0xFFFFFFF1: handler, MSP, 32 bytes
0x080012A5: return address
===
stdin: FFFFFFE1 FFFFFFE9 FFFFFFED FFFFFFF5 FFFFFFFF
stdout:
0xFFFFFFE1: handler, MSP, 104 bytes
0xFFFFFFE9: thread, MSP, 104 bytes
0xFFFFFFED: thread, PSP, 104 bytes
0xFFFFFFF5: invalid EXC_RETURN
0xFFFFFFFF: invalid EXC_RETURN
===
stdin: 00000000 FF000001 FFFFFFFD
stdout:
0x00000000: return address
0xFF000001: invalid EXC_RETURN
0xFFFFFFFD: thread, PSP, 32 bytes
---hint
Сначала проверьте старший байт `lr >> 24`. Потом сравните значение с шестью допустимыми. Дальше — три бита: 8 (режим), 4 (стек), 16 (размер кадра).
````

````task
id: emb-ex-7-6
title: Упражнение E7-6. Каким был SP до прерывания
---
Чтобы восстановить цепочку вызовов, отладчик должен знать, каким был указатель стека **до** исключения. Ввод: тройки `sp xpsr lr` в шестнадцатеричном виде до конца ввода: `sp` — адрес начала кадра (на нём лежит сохранённый `R0`), `xpsr` — сохранённый на стеке `xPSR`, `lr` — допустимое значение EXC_RETURN.

Для каждой тройки напечатайте `frame 0x........ on MSP|PSP, N bytes, SP before 0x........`. Размер кадра `N` — 32 или 104 по биту 4 `lr`, плюс 4, если в `xpsr` установлен бит 9. `SP before = sp + N`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned long sp, xpsr, lr;

    while (scanf("%lx %lx %lx", &sp, &xpsr, &lr) == 3) {
        uint32_t size = 0u;                         /* your code */

        printf("frame 0x%08lX on %s, %lu bytes, SP before 0x%08lX\n", sp,
               "MSP", (unsigned long)size, sp + size);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define XPSR_ALIGN_PAD (1uL << 9)       /* the CPU skipped a word to align the frame */
#define EXC_RETURN_PSP (1uL << 2)
#define EXC_RETURN_BASIC (1uL << 4)

int main(void)
{
    unsigned long sp, xpsr, lr;

    while (scanf("%lx %lx %lx", &sp, &xpsr, &lr) == 3) {
        uint32_t size = (lr & EXC_RETURN_BASIC) != 0u ? 32u : 104u;

        if ((xpsr & XPSR_ALIGN_PAD) != 0u) {
            size += 4u;
        }
        printf("frame 0x%08lX on %s, %lu bytes, SP before 0x%08lX\n", sp,
               (lr & EXC_RETURN_PSP) != 0u ? "PSP" : "MSP", (unsigned long)size, sp + size);
    }
    return 0;
}
---tests
stdin: 2001FFD8 61000000 FFFFFFF9 20000F60 21000200 FFFFFFFD
stdout:
frame 0x2001FFD8 on MSP, 32 bytes, SP before 0x2001FFF8
frame 0x20000F60 on PSP, 36 bytes, SP before 0x20000F84
===
stdin: 20001F00 01000000 FFFFFFED 20001F00 01000200 FFFFFFE9
stdout:
frame 0x20001F00 on PSP, 104 bytes, SP before 0x20001F68
frame 0x20001F00 on MSP, 108 bytes, SP before 0x20001F6C
===
stdin: 2001FF90 81000203 FFFFFFF1
stdout:
frame 0x2001FF90 on MSP, 36 bytes, SP before 0x2001FFB4
---hint
Размер: `(lr & 0x10) ? 32 : 104`, затем `+ 4`, если `xpsr & (1 << 9)`. Стек — по биту 2 `lr`.
````
