---
id: emb-5-2
title: Контекст и переключение задач
summary: Что такое контекст задачи, как ядро прерывает задачу между любыми двумя командами и продолжает её позже, модель процессора с переключателем, кадр исключения Cortex-M, PendSV и свой стек у каждой задачи, начальный стек новой задачи.
sources: Valvano J. «Real-Time Operating Systems for ARM Cortex-M» (2017), 3.3 «Thread Management» (Thread Control Block, Creating threads, Launching the OS, Switching threads); Лакамера Д. «Архитектура встраиваемых систем» (2023), гл. 10 «Параллельные задачи и планирование» (10.2, 10.3); White E. «Making Embedded Systems», 2-е изд. (2024), гл. 5 «Interrupts» (Save the Context, Restore the Context); «Embedded and Real-Time Operating Systems», 2-е изд. (2023), гл. 5
---

## Контекст

Протопоток из прошлого урока может остановиться только там, где написано ожидание. Задача ОСРВ останавливается **где угодно** — между любыми двумя командами процессора: пришло прерывание таймера, и ядро решило отдать процессор другой задаче. Чтобы потом продолжить, нужно запомнить всё, от чего зависит дальнейшая работа задачи. Это и есть **контекст**:

- счётчик команд `PC` — где продолжить;
- все регистры общего назначения — в них лежат промежуточные значения;
- регистр состояния (флаги сравнения, режим);
- указатель стека `SP` — а через него и весь стек задачи с её локальными переменными и адресами возврата.

Ядро хранит для каждой задачи **блок управления задачей** (TCB, *task control block*): состояние, приоритет и место, где лежит сохранённый контекст. Переключение — это «сохранить регистры текущей задачи в её TCB, выбрать следующую, загрузить её регистры».

## Модель: процессор и переключатель

Сделаем процессор из двух регистров и пяти команд, напишем для него две программы и будем переключать их по «таймеру» после каждых двух команд. Контекст — структура `context_t`; глобальная переменная `cpu` — это «настоящие» регистры.

```c
#include <stdio.h>
#include <stdint.h>

typedef enum { SET, ADD, OUT, DJNZ, HALT } op_t;   /* DJNZ: decrement, jump if not zero */

typedef struct {
    op_t op;
    uint32_t r;                         /* register number */
    int32_t v;                          /* value or jump target */
} instr_t;

typedef struct {
    uint32_t pc;
    int32_t r[2];
} context_t;                            /* everything the task needs to continue */

typedef struct {
    char name;
    const instr_t *code;
    context_t saved;
    int halted;
} tcb_t;

static const instr_t prog_a[] = {       /* prints 3 2 1 */
    { SET, 0u, 3 }, { OUT, 0u, 0 }, { DJNZ, 0u, 1 }, { HALT, 0u, 0 }
};
static const instr_t prog_b[] = {       /* prints 10 20 30 */
    { SET, 0u, 0 }, { SET, 1u, 3 }, { ADD, 0u, 10 }, { OUT, 0u, 0 }, { DJNZ, 1u, 2 }, { HALT, 0u, 0 }
};

static context_t cpu;                   /* the processor registers */
static tcb_t task[2];
static uint32_t current;

/* Executes one instruction of the current task on the cpu registers. */
static void step(void)
{
    const instr_t *in;

    if (task[current].halted) {
        return;
    }
    in = &task[current].code[cpu.pc];
    cpu.pc++;
    switch (in->op) {
    case SET:  cpu.r[in->r] = in->v; break;
    case ADD:  cpu.r[in->r] += in->v; break;
    case OUT:  printf("%c%d ", task[current].name, (int)cpu.r[in->r]); break;
    case DJNZ: cpu.r[in->r]--; if (cpu.r[in->r] != 0) { cpu.pc = (uint32_t)in->v; } break;
    default:   task[current].halted = 1; break;
    }
}

/* The timer interrupt: save the context, pick the other task, restore its context. */
static void switch_task(int save_registers)
{
    if (save_registers) {
        task[current].saved = cpu;              /* the whole context */
    } else {
        task[current].saved.pc = cpu.pc;        /* a broken switcher: only the PC */
    }
    if (!task[1u - current].halted) {
        current = 1u - current;
    }
    cpu = task[current].saved;
}

static void run(int save_registers)
{
    const context_t fresh = { 0u, { 0, 0 } };
    uint32_t ticks = 0u;

    task[0] = (tcb_t){ 'A', prog_a, fresh, 0 };
    task[1] = (tcb_t){ 'B', prog_b, fresh, 0 };
    current = 0u;
    cpu = fresh;
    while (!(task[0].halted && task[1].halted)) {
        if (ticks == 40u) {
            printf("... runaway, stopped after 40 instructions");
            break;
        }
        step();
        ticks++;
        if (task[current].halted || (ticks % 2u) == 0u) {
            switch_task(save_registers);
        }
    }
    printf("\n");
}

int main(void)
{
    run(1);
    run(0);
    return 0;
}
```

С полным сохранением каждая задача печатает свои числа, будто работает одна. Если сохранять только `PC`, задачи продолжают с правильного места, но со **чужими регистрами**: B портит счётчик A, A — сумму B, счётчик A уходит в минус, и цикл `DJNZ` больше никогда не кончается — пример останавливает его сам. Именно такие ошибки дают неаккуратные переключатели и обработчики прерываний, которые забыли сохранить регистр.

## Своя стопка у каждой задачи

В модели контекст хранится прямо в TCB. Настоящий процессор поступает иначе: у каждой задачи **свой стек**, регистры складываются на него, а в TCB хранится только указатель стека. Переключение тогда сводится к смене `SP`: сохранили регистры на стек задачи A, запомнили её `SP`, взяли `SP` задачи B, достали регистры с её стека.

Свой стек нужен не только для регистров. Задача может остановиться в глубине вызовов: в стеке лежат локальные переменные и адреса возврата всех вызванных функций. Поэтому задача ОСРВ, в отличие от протопотока, может ждать во вложенной функции, а её локальные переменные переживают ожидание. Расплата — память: стек на каждую задачу, с запасом на самую глубокую цепочку вызовов и на прерывания.

## Как это делает Cortex-M

При входе в любое исключение Cortex-M **сам**, аппаратно, кладёт на текущий стек восемь слов — **кадр исключения**:

| Адрес | Регистр |
|---|---|
| `SP + 28` | `xPSR` (флаги и режим) |
| `SP + 24` | `PC` — куда вернуться |
| `SP + 20` | `LR` |
| `SP + 16` | `R12` |
| `SP + 12` | `R3` |
| `SP + 8` | `R2` |
| `SP + 4` | `R1` |
| `SP + 0` | `R0` |

Это ровно те регистры, которые функция на Си может портить по соглашению о вызовах, поэтому обработчик прерывания пишется как обычная функция на Си. Остальные, `R4`–`R11`, сохраняет сама функция, если они ей нужны.

У ядра два указателя стека: `MSP` для обработчиков и ядра и `PSP` для задач. Задачи работают на `PSP`, и кадр исключения ложится на стек прерванной задачи. Переключатель — обработчик исключения **PendSV** с самым низким приоритетом: таймер ОС или вызов API лишь «заказывают» его, и он выполняется после всех остальных обработчиков, когда никакое прерывание не прервано посередине. Он дописывает на стек задачи `R4`–`R11`, сохраняет `PSP` в TCB, вызывает планировщик на Си и делает всё в обратном порядке для новой задачи:

```asm norun
PendSV_Handler:                 ; R0-R3, R12, LR, PC, xPSR are already on the task stack
    mrs     r0, psp
    stmdb   r0!, {r4-r11}       ; the rest of the context
    ldr     r1, =current_tcb
    ldr     r2, [r1]
    str     r0, [r2]            ; current_tcb->sp = r0 (sp is the first field)
    push    {r1, lr}
    bl      schedule            ; C code: current_tcb = the next task
    pop     {r1, lr}
    ldr     r2, [r1]
    ldr     r0, [r2]            ; r0 = new current_tcb->sp
    ldmia   r0!, {r4-r11}
    msr     psp, r0
    bx      lr                  ; the hardware pops R0-R3, R12, LR, PC, xPSR of the new task
```

У Cortex-M4F с блоком плавающей точки кадр бывает длиннее на 18 слов (`S0`–`S15` и `FPSCR`), а `S16`–`S31` переключатель сохраняет сам; чтобы не тратить на это время у задач без плавающей точки, процессор умеет откладывать сохранение (*lazy stacking*).

> [!NOTE]
> Valvano в своей учебной ОСРВ переключает задачи прямо в обработчике SysTick, а планировщик сначала пишет на ассемблере (`RunPt = RunPt->next`), потом выносит в функцию на Си. Коммерческие ядра (FreeRTOS, Zephyr) переключают в PendSV — так переключение не задерживает другие прерывания.

## Первый запуск задачи

Задачу, которая ещё ни разу не работала, переключатель «восстанавливает» так же, как прерванную. Значит, при создании задачи на её стек нужно заранее положить **поддельный** контекст: будто задача была прервана ровно перед первой командой своей функции. `PC` — адрес функции задачи, `xPSR` — со взведённым битом Thumb (`0x01000000`), `R0` — аргумент функции, `LR` — адрес функции, которая сработает, если задача по ошибке вернётся. Остальные регистры можно заполнить чем угодно; удобно — их номерами (`R5 = 0x05050505`): в отладчике сразу видно, что регистр ещё не трогали. Так делали uC/OS-II и учебная ОСРВ Valvano. Это и есть задача E5-4.

```quiz
? Что входит в контекст задачи?
+ счётчик команд, регистры, регистр состояния и указатель стека
- только счётчик команд
- только глобальные переменные задачи

? Что хранит TCB у ядра со своим стеком на каждую задачу?
+ указатель стека задачи (регистры лежат на её стеке), состояние, приоритет
- копию всего стека задачи
- код задачи

? Какие регистры Cortex-M сохраняет сам при входе в прерывание?
+ R0–R3, R12, LR, PC, xPSR
- R4–R11
- все регистры

? Почему переключатель делают в PendSV с самым низким приоритетом?
+ он выполнится после всех остальных обработчиков и не задержит их
- у PendSV больше стек
- только PendSV может менять PSP
```

## Упражнения

````task
id: emb-ex-5-3
title: Упражнение E5-3. Переключатель по кругу
---
Процессор из примера урока выполняет три задачи A, B, C. Таймер срабатывает после каждых `Q` выполненных команд (счёт команд общий, с начала работы): тогда вызывается `switch_task`. Кроме того, `switch_task` вызывается сразу, когда текущая задача выполнила `HALT`.

Допишите `switch_task`:

1. сохраните регистры процессора `cpu` в TCB текущей задачи;
2. выберите следующую по кругу задачу (после C идёт A), пропуская завершённые; если незавершённых, кроме текущей, нет, оставьте текущую;
3. если выбранная задача отличается от текущей, увеличьте `switches`;
4. загрузите её регистры в `cpu`.

Ввод: `Q` (от 1 до 9). Вывод печатают готовые `step` и `main`.
---starter
#include <stdio.h>
#include <stdint.h>

typedef enum { SET, ADD, OUT, DJNZ, HALT } op_t;
typedef struct { op_t op; uint32_t r; int32_t v; } instr_t;
typedef struct { uint32_t pc; int32_t r[2]; } context_t;
typedef struct { char name; const instr_t *code; context_t saved; int halted; } tcb_t;

static const instr_t prog_a[] = { { SET, 0u, 3 }, { OUT, 0u, 0 }, { DJNZ, 0u, 1 }, { HALT, 0u, 0 } };
static const instr_t prog_b[] = { { SET, 0u, 0 }, { SET, 1u, 3 }, { ADD, 0u, 10 }, { OUT, 0u, 0 },
                                  { DJNZ, 1u, 2 }, { HALT, 0u, 0 } };
static const instr_t prog_c[] = { { SET, 1u, 5 }, { OUT, 1u, 0 }, { ADD, 1u, -2 }, { OUT, 1u, 0 }, { HALT, 0u, 0 } };

#define TASKS 3u

static context_t cpu;
static tcb_t task[TASKS];
static uint32_t current, switches;

static void step(void)
{
    const instr_t *in;

    if (task[current].halted) {
        return;                         /* a halted task executes nothing */
    }
    in = &task[current].code[cpu.pc];
    cpu.pc++;
    switch (in->op) {
    case SET:  cpu.r[in->r] = in->v; break;
    case ADD:  cpu.r[in->r] += in->v; break;
    case OUT:  printf("%c%d ", task[current].name, (int)cpu.r[in->r]); break;
    case DJNZ: cpu.r[in->r]--; if (cpu.r[in->r] != 0) { cpu.pc = (uint32_t)in->v; } break;
    default:   task[current].halted = 1; break;
    }
}

static void switch_task(void)
{
    /* your code */
}

int main(void)
{
    const context_t fresh = { 0u, { 0, 0 } };
    unsigned q;
    uint32_t count = 0u;

    if (scanf("%u", &q) != 1 || q == 0u) {
        return 1;
    }
    task[0] = (tcb_t){ 'A', prog_a, fresh, 0 };
    task[1] = (tcb_t){ 'B', prog_b, fresh, 0 };
    task[2] = (tcb_t){ 'C', prog_c, fresh, 0 };
    cpu = fresh;
    while (!(task[0].halted && task[1].halted && task[2].halted) && count < 1000u) {
        step();
        count++;
        if (task[current].halted || (count % q) == 0u) {
            switch_task();
        }
    }
    printf("\nswitches: %u\n", (unsigned)switches);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

typedef enum { SET, ADD, OUT, DJNZ, HALT } op_t;
typedef struct { op_t op; uint32_t r; int32_t v; } instr_t;
typedef struct { uint32_t pc; int32_t r[2]; } context_t;
typedef struct { char name; const instr_t *code; context_t saved; int halted; } tcb_t;

static const instr_t prog_a[] = { { SET, 0u, 3 }, { OUT, 0u, 0 }, { DJNZ, 0u, 1 }, { HALT, 0u, 0 } };
static const instr_t prog_b[] = { { SET, 0u, 0 }, { SET, 1u, 3 }, { ADD, 0u, 10 }, { OUT, 0u, 0 },
                                  { DJNZ, 1u, 2 }, { HALT, 0u, 0 } };
static const instr_t prog_c[] = { { SET, 1u, 5 }, { OUT, 1u, 0 }, { ADD, 1u, -2 }, { OUT, 1u, 0 }, { HALT, 0u, 0 } };

#define TASKS 3u

static context_t cpu;
static tcb_t task[TASKS];
static uint32_t current, switches;

static void step(void)
{
    const instr_t *in;

    if (task[current].halted) {
        return;                         /* a halted task executes nothing */
    }
    in = &task[current].code[cpu.pc];
    cpu.pc++;
    switch (in->op) {
    case SET:  cpu.r[in->r] = in->v; break;
    case ADD:  cpu.r[in->r] += in->v; break;
    case OUT:  printf("%c%d ", task[current].name, (int)cpu.r[in->r]); break;
    case DJNZ: cpu.r[in->r]--; if (cpu.r[in->r] != 0) { cpu.pc = (uint32_t)in->v; } break;
    default:   task[current].halted = 1; break;
    }
}

static void switch_task(void)
{
    uint32_t next = current;

    task[current].saved = cpu;
    for (uint32_t k = 1u; k < TASKS; k++) {
        uint32_t i = (current + k) % TASKS;

        if (!task[i].halted) {
            next = i;
            break;
        }
    }
    if (next != current) {
        switches++;
        current = next;
    }
    cpu = task[current].saved;
}

int main(void)
{
    const context_t fresh = { 0u, { 0, 0 } };
    unsigned q;
    uint32_t count = 0u;

    if (scanf("%u", &q) != 1 || q == 0u) {
        return 1;
    }
    task[0] = (tcb_t){ 'A', prog_a, fresh, 0 };
    task[1] = (tcb_t){ 'B', prog_b, fresh, 0 };
    task[2] = (tcb_t){ 'C', prog_c, fresh, 0 };
    cpu = fresh;
    while (!(task[0].halted && task[1].halted && task[2].halted) && count < 1000u) {
        step();
        count++;
        if (task[current].halted || (count % q) == 0u) {
            switch_task();
        }
    }
    printf("\nswitches: %u\n", (unsigned)switches);
    return 0;
}
---tests
stdin: 2
stdout:
A3 C5 A2 B10 C3 A1 B20 B30
switches: 12
===
stdin: 1
stdout:
A3 C5 A2 B10 C3 A1 B20 B30
switches: 20
===
stdin: 5
stdout:
A3 A2 B10 C5 C3 A1 B20 B30
switches: 4
---hint
Сохранение и загрузка — это одно присваивание структуры: `task[current].saved = cpu;` и `cpu = task[current].saved;`. Следующую задачу ищите циклом `k = 1 … TASKS - 1` по индексу `(current + k) % TASKS`.
````

````task
id: emb-ex-5-4
title: Упражнение E5-4. Начальный стек задачи
---
Постройте начальный стек новой задачи Cortex-M — поддельный контекст, который переключатель «восстановит» при первом запуске.

Ввод: шестнадцатеричные `top entry param exit` — адрес за концом стека задачи, адрес функции задачи, её аргумент и адрес функции на случай возврата из задачи.

1. Выровняйте `top` вниз до кратного 8 (стек Cortex-M при входе в исключение выровнен на 8 байт).
2. Положите 16 слов, начиная от `top` вниз: `xPSR = 0x01000000`, `PC = entry` с обнулённым младшим битом (бит Thumb в адресе функции у `PC` не хранится), `LR = exit`, `R12 = 0x12121212`, `R3 = 0x03030303`, `R2 = 0x02020202`, `R1 = 0x01010101`, `R0 = param`, затем `R11 = 0x11111111`, `R10 = 0x10101010`, `R9 = 0x09090909` и так далее до `R4 = 0x04040404`.
3. Выведите слова от **младшего** адреса к старшему строками `0xАДРЕС: 0xЗНАЧЕНИЕ ИМЯ` (восемь шестнадцатеричных цифр, заглавные буквы), затем `sp = 0xАДРЕС` — значение, которое запишется в TCB (адрес слова `R4`).
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned long top, entry, param, ret;

    if (scanf("%lx %lx %lx %lx", &top, &entry, &param, &ret) != 4) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    static const char *const names[16] = {
        "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11",
        "R0", "R1", "R2", "R3", "R12", "LR", "PC", "xPSR"
    };
    unsigned long top, entry, param, ret;
    uint32_t value[16];
    uint32_t sp;

    if (scanf("%lx %lx %lx %lx", &top, &entry, &param, &ret) != 4) {
        return 1;
    }
    sp = (uint32_t)top & ~7u;                   /* 8-byte alignment */
    sp -= 16u * 4u;
    for (uint32_t i = 0u; i < 8u; i++) {        /* R4..R11: 0x04040404 .. 0x11111111 */
        uint32_t n = i + 4u;
        uint32_t b = ((n / 10u) << 4) | (n % 10u);   /* the register number as decimal digits */

        value[i] = b * 0x01010101u;
    }
    value[8] = (uint32_t)param;
    value[9] = 0x01010101u;
    value[10] = 0x02020202u;
    value[11] = 0x03030303u;
    value[12] = 0x12121212u;
    value[13] = (uint32_t)ret;
    value[14] = (uint32_t)entry & ~1u;
    value[15] = 0x01000000u;
    for (uint32_t i = 0u; i < 16u; i++) {
        printf("0x%08lX: 0x%08lX %s\n", (unsigned long)(sp + i * 4u), (unsigned long)value[i], names[i]);
    }
    printf("sp = 0x%08lX\n", (unsigned long)sp);
    return 0;
}
---tests
stdin: 20001000 8000141 20000500 8000201
stdout:
0x20000FC0: 0x04040404 R4
0x20000FC4: 0x05050505 R5
0x20000FC8: 0x06060606 R6
0x20000FCC: 0x07070707 R7
0x20000FD0: 0x08080808 R8
0x20000FD4: 0x09090909 R9
0x20000FD8: 0x10101010 R10
0x20000FDC: 0x11111111 R11
0x20000FE0: 0x20000500 R0
0x20000FE4: 0x01010101 R1
0x20000FE8: 0x02020202 R2
0x20000FEC: 0x03030303 R3
0x20000FF0: 0x12121212 R12
0x20000FF4: 0x08000201 LR
0x20000FF8: 0x08000140 PC
0x20000FFC: 0x01000000 xPSR
sp = 0x20000FC0
===
stdin: 2000080C 8000A01 0 8000300
stdout:
0x200007C8: 0x04040404 R4
0x200007CC: 0x05050505 R5
0x200007D0: 0x06060606 R6
0x200007D4: 0x07070707 R7
0x200007D8: 0x08080808 R8
0x200007DC: 0x09090909 R9
0x200007E0: 0x10101010 R10
0x200007E4: 0x11111111 R11
0x200007E8: 0x00000000 R0
0x200007EC: 0x01010101 R1
0x200007F0: 0x02020202 R2
0x200007F4: 0x03030303 R3
0x200007F8: 0x12121212 R12
0x200007FC: 0x08000300 LR
0x20000800: 0x08000A00 PC
0x20000804: 0x01000000 xPSR
sp = 0x200007C8
---hint
Удобно сначала заполнить массив из 16 значений в порядке от `R4` к `xPSR`, а потом напечатать его вместе с адресами `sp + 4·i`. Выравнивание вниз до 8: `top & ~7u`. Значения `R4`–`R11` — это номер регистра, записанный десятичными цифрами в каждом байте: `R10 = 0x10101010`.
````
