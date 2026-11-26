---
id: emb-2-3
title: Прерывания
summary: Как процессор уходит в обработчик и возвращается, таблица векторов, обработчик по умолчанию, правила хорошего обработчика, флаг и главный цикл, volatile, сброс флага прерывания, опрос против прерываний.
sources: IAR «C/C++ Compiler User Guide for 8051», «Interrupt functions», «Declaring objects volatile»; Barr Group, правила 1.8 и 6.5; «Design Patterns for Embedded Systems in C», гл. 3 «Interrupt Pattern», «Polling Pattern»
---

## Опрос и прерывание

Узнать о событии можно двумя способами:

- **опрос** (*polling*): главный цикл сам смотрит на флаг. Просто и предсказуемо, но событие между проверками можно пропустить, а процессор всё время занят;
- **прерывание** (*interrupt*): железо само останавливает программу и вызывает **обработчик** (*ISR, interrupt service routine*). Реакция быстрая, но код теперь может выполниться между любыми двумя инструкциями.

При прерывании процессор дописывает текущую инструкцию, сохраняет адрес возврата и часть регистров в стек, берёт адрес обработчика из **таблицы векторов** и переходит туда. После возврата прерванный код продолжается, как будто ничего не было — если обработчик вёл себя хорошо.

## Обработчик в Си

В стандарте Си прерываний нет, поэтому каждый компилятор объявляет их по-своему:

```c norun
/* IAR, 8051 */
#pragma vector = TF0_int
__interrupt void timer0_isr(void) { /* ... */ }

/* avr-gcc */
ISR(TIMER0_OVF_vect) { /* ... */ }

/* ARM Cortex-M: an ordinary function with a fixed name */
void SysTick_Handler(void) { /* ... */ }
```

Общее одно: обработчик **ничего не принимает и не возвращает**. Вызывать его некому, кроме железа.

Правила Barr Group (6.5): имя кончается на `_isr`; функция `static`, если это позволяет платформа, чтобы её нельзя было вызвать случайно; на **все** неиспользуемые векторы ставится обработчик-заглушка.

## Таблица векторов

Таблица векторов — массив указателей на функции. Её легко смоделировать (про сами указатели — в уроке [Указатели на функции и сложные объявления](#/l/ptr-3-3)):

```c debug
#include <stdio.h>
#include <stdint.h>

#define VECTORS 4u

typedef void (*isr_t)(void);

static volatile uint32_t ticks = 0u;
static volatile uint32_t unexpected = 0u;

static void default_isr(void)           /* nobody should come here */
{
    unexpected++;
}

static void timer_isr(void)
{
    ticks++;
}

static const isr_t vector_table[VECTORS] = {
    default_isr, timer_isr, default_isr, default_isr,
};

static void hardware_interrupt(uint32_t number)     /* what the CPU does */
{
    if (number < VECTORS) {
        vector_table[number]();
    }
}

int main(void)
{
    hardware_interrupt(1u);
    hardware_interrupt(1u);
    hardware_interrupt(3u);
    printf("ticks %u, unexpected %u\n", (unsigned)ticks, (unsigned)unexpected);
    return 0;
}
```

Без заглушки неожиданное прерывание ушло бы по случайному адресу. Счётчик в заглушке — полезная находка при отладке: ненулевое значение значит, что включено лишнее прерывание.

## Короткий обработчик

Пока работает обработчик, остальное ждёт. Поэтому:

- **сделать минимум**: забрать данные из регистра, поставить флаг, выйти;
- **не ждать**: никаких циклов до готовности и задержек;
- **не вызывать тяжёлое**: `printf`, `malloc`, вычисления с плавающей точкой;
- **сбросить причину**: если флаг прерывания не сбрасывается сам, без этого обработчик вызовется снова сразу после выхода.

Остальную работу делает главный цикл. Это приём «флаг»:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

static volatile bool sample_ready = false;
static volatile uint16_t sample = 0u;

static void adc_isr(uint16_t hardware_register)     /* a real ISR has no parameters */
{
    sample = hardware_register;     /* take the data */
    sample_ready = true;            /* tell the main loop */
}

static void main_loop_step(void)
{
    if (sample_ready) {
        sample_ready = false;       /* clear first, then use */
        printf("processing %u\n", (unsigned)sample);
    } else {
        printf("idle\n");
    }
}

int main(void)
{
    main_loop_step();
    adc_isr(512u);                  /* the hardware interrupts here */
    main_loop_step();
    main_loop_step();
    adc_isr(100u);
    adc_isr(200u);                  /* too fast: 100 is lost */
    main_loop_step();
    return 0;
}
```

В последнем случае главный цикл опоздал, и отсчёт 100 пропал. Чтобы не терять данные, обработчик пишет в **очередь**, об этом в следующем уроке.

Флаг сбрасывают **до** обработки. Если сделать наоборот, прерывание, пришедшее во время обработки, поставит флаг, а мы его тут же сотрём.

## volatile

Для компилятора главный цикл и обработчик никак не связаны. Видя `while (!ready) { }`, где тело не меняет `ready`, он вправе прочитать её один раз:

```c norun
static bool ready = false;          /* bug: not volatile */

while (!ready) { }                  /* may become: if (!ready) for (;;) { } */
```

`volatile` заставляет выполнять каждое чтение и каждую запись. Руководство IAR называет три причины для `volatile`: объект **делят** несколько потоков исполнения; само **обращение** что-то делает (регистр); содержимое **меняется** без ведома компилятора.

Barr Group (1.8) требует `volatile` для каждой глобальной переменной, которую использует обработчик.

> [!WARNING]
> Без `volatile` программа может работать годами с `-O0` и сломаться при включении оптимизации. Это не «ошибка оптимизатора»: компилятору не сказали, что переменная меняется.

## Приоритеты и вложенность

Прерывание с более высоким приоритетом может прервать обработчик с более низким. Для каждого уровня нужен свой запас стека. На Cortex-M вложенность включена по умолчанию, на AVR — выключена: обработчик выполняется с запрещёнными прерываниями.

**Задержка** (*latency*) — время от события до первой инструкции обработчика. Худший случай складывается из самой длинной критической секции, самого длинного обработчика того же или более высокого приоритета и аппаратного перехода.

> [!EMBEDDED]
> На ARM флаг периферии сбрасывают в **начале** обработчика. Запись идёт через буфер, и если сбросить флаг последней инструкцией, процессор успеет выйти раньше, чем запись дойдёт до периферии, — и обработчик вызовется ещё раз.

```quiz
? Что возвращает обработчик прерывания?
+ ничего: `void`
- код ошибки
- `true`, если событие обработано

? Зачем заглушки на неиспользуемых векторах?
+ неожиданное прерывание не уйдёт по случайному адресу
- без них таблица не поместится в память
- чтобы прерывания работали быстрее

? Что лучше убрать из обработчика?
+ `printf`
- чтение регистра данных
- установку флага

? Почему флаг сбрасывают до обработки данных?
+ чтобы не стереть флаг нового события
- так требует `volatile`
- это экономит стек

? Переменная без `volatile` меняется в обработчике. Когда это проявится?
+ чаще всего при включении оптимизации
- при компиляции
- никогда, если обработчик короткий
```

## Упражнения

````task
id: emb-ex-2-5
title: Упражнение E2-5. Своя таблица векторов
---
В таблице 4 вектора, сначала во всех `default_isr`. Команды:

- `i N t` или `i N u` — поставить на вектор `N` обработчик `timer_isr` или `uart_isr`;
- `r N` — вернуть на вектор `N` обработчик по умолчанию;
- `f N` — прерывание `N`.

Обработчики увеличивают свои счётчики. Неверный номер вектора или обработчика — `bad command`. В конце напечатайте `timer A, uart B, unexpected C`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define VECTORS 4u

typedef void (*isr_t)(void);

static volatile uint32_t timer_count = 0u;
static volatile uint32_t uart_count = 0u;
static volatile uint32_t unexpected = 0u;

static void default_isr(void) { unexpected++; }
static void timer_isr(void)   { timer_count++; }
static void uart_isr(void)    { uart_count++; }

static isr_t vectors[VECTORS] = { default_isr, default_isr, default_isr, default_isr };

static bool install(unsigned number, char which)
{
    return false;
}

static bool fire(unsigned number)
{
    return false;
}

int main(void)
{
    char cmd, which;
    unsigned number;

    while (scanf(" %c %u", &cmd, &number) == 2) {
        bool ok = false;

        if (cmd == 'i') {
            ok = (scanf(" %c", &which) == 1) && install(number, which);
        } else if (cmd == 'r') {
            ok = install(number, 'd');
        } else if (cmd == 'f') {
            ok = fire(number);
        } else {
            ok = false;
        }
        if (!ok) {
            printf("bad command\n");
        }
    }
    printf("timer %u, uart %u, unexpected %u\n", (unsigned)timer_count, (unsigned)uart_count, (unsigned)unexpected);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define VECTORS 4u

typedef void (*isr_t)(void);

static volatile uint32_t timer_count = 0u;
static volatile uint32_t uart_count = 0u;
static volatile uint32_t unexpected = 0u;

static void default_isr(void) { unexpected++; }
static void timer_isr(void)   { timer_count++; }
static void uart_isr(void)    { uart_count++; }

static isr_t vectors[VECTORS] = { default_isr, default_isr, default_isr, default_isr };

static bool install(unsigned number, char which)
{
    bool ok = (number < VECTORS);

    if (ok) {
        switch (which) {
        case 't':
            vectors[number] = timer_isr;
            break;
        case 'u':
            vectors[number] = uart_isr;
            break;
        case 'd':
            vectors[number] = default_isr;
            break;
        default:
            ok = false;
            break;
        }
    }
    return ok;
}

static bool fire(unsigned number)
{
    bool ok = (number < VECTORS);

    if (ok) {
        vectors[number]();
    }
    return ok;
}

int main(void)
{
    char cmd, which;
    unsigned number;

    while (scanf(" %c %u", &cmd, &number) == 2) {
        bool ok = false;

        if (cmd == 'i') {
            ok = (scanf(" %c", &which) == 1) && install(number, which);
        } else if (cmd == 'r') {
            ok = install(number, 'd');
        } else if (cmd == 'f') {
            ok = fire(number);
        } else {
            ok = false;
        }
        if (!ok) {
            printf("bad command\n");
        }
    }
    printf("timer %u, uart %u, unexpected %u\n", (unsigned)timer_count, (unsigned)uart_count, (unsigned)unexpected);
    return 0;
}
---tests
stdin: f 0 i 1 t f 1 f 1 i 2 u f 2 f 3
stdout:
timer 2, uart 1, unexpected 2
===
stdin: i 4 t i 0 z f 9 i 0 t f 0 r 0 f 0 i 0 u f 0
stdout:
bad command
bad command
bad command
timer 1, uart 1, unexpected 1
---hint
Проверьте номер до обращения к массиву. Обработчик выбирается через `switch` с `default`, вызов — `vectors[number]();`.
````

````task
id: emb-ex-2-6
title: Упражнение E2-6. Приём строки в обработчике
---
Обработчик UART получает по одному символу и собирает строку. Символ `;` заканчивает строку: она завершается нулём и выставляется флаг. Пока флаг не сброшен главным циклом, новые символы **теряются** (считаются в `lost`, в том числе `;`). Строка вмещает 8 символов, лишние символы той же строки тоже теряются.

Ввод программы моделирует работу: `.` — сработал главный цикл, перевод строки пропускается, любой другой символ — прерывание UART с этим символом. Главный цикл печатает `line: …`, если строка готова, и сбрасывает флаг. В конце печатается `lost N`.

Допишите `uart_isr` и `main_loop_step`. Печатать в обработчике нельзя.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define LINE_MAX 8u

static char line[LINE_MAX + 1u];
static volatile uint8_t length = 0u;
static volatile bool line_ready = false;
static volatile uint32_t lost = 0u;

static void uart_isr(char c)
{

}

static void main_loop_step(void)
{

}

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {
        if (c == '.') {
            main_loop_step();
        } else if (c != '\n') {
            uart_isr((char)c);
        } else {
            /* skip the line break */
        }
    }
    printf("lost %u\n", (unsigned)lost);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define LINE_MAX 8u

static char line[LINE_MAX + 1u];
static volatile uint8_t length = 0u;
static volatile bool line_ready = false;
static volatile uint32_t lost = 0u;

static void uart_isr(char c)
{
    if (line_ready) {
        lost++;                     /* the main loop is late */
    } else if (c == ';') {
        line[length] = '\0';
        length = 0u;
        line_ready = true;
    } else if (length < LINE_MAX) {
        line[length] = c;
        length++;
    } else {
        lost++;                     /* the line is too long */
    }
}

static void main_loop_step(void)
{
    if (line_ready) {
        printf("line: %s\n", line);
        line_ready = false;         /* the buffer is free again */
    }
}

int main(void)
{
    int c;

    while ((c = getchar()) != EOF) {
        if (c == '.') {
            main_loop_step();
        } else if (c != '\n') {
            uart_isr((char)c);
        } else {
            /* skip the line break */
        }
    }
    printf("lost %u\n", (unsigned)lost);
    return 0;
}
---rules
forbid /\buart_isr\s*\([^)]*\)\s*\{[^}]*\b(printf|puts|putchar)\s*\(/ В обработчике ничего не печатается.
---tests
stdin: start;.st.op;.
stdout:
line: start
line: stop
lost 0
===
stdin: on;off;.123456789012;..x;.
stdout:
line: on
line: 12345678
line: x
lost 8
===
stdin: abc.;.;.
stdout:
line: abc
line: 
lost 0
---hint
Здесь флаг — ещё и «замок» буфера: пока он стоит, обработчик не трогает `line`. Поэтому в этой задаче флаг сбрасывается **после** печати: раньше буфер ещё нужен.
````
