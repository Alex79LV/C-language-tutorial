---
id: emb-2-1
title: До main. Запуск программы
summary: Что выполняется после сброса, откуда берутся начальные значения переменных, секции .text, .data, .bss, .rodata и неинициализируемая память, холодный и тёплый сброс, почему main не заканчивается.
sources: IAR «C/C++ Compiler User Guide for 8051», «Application execution — an overview» (Initialization, Execution, Termination phase), «Non-initialized variables», «Declaring objects const»; Barr Group, правило 8.4; «Embedded Software Development with C», гл. 2
---

## После сброса

На ПК программу загружает операционная система. В микроконтроллере её нет: после подачи питания процессор берёт из известного адреса начало программы и выполняет **код запуска** (*startup code*). Его поставляет производитель компилятора или микросхемы, и в нём три шага:

1. **Железо.** Установить указатель стека, иногда — тактовый генератор и сторожевой таймер.
2. **Переменные.** Обнулить одни и скопировать начальные значения других.
3. **Вызвать `main`.**

Второй шаг нужен потому, что программа хранится во флеш-памяти, а переменные живут в ОЗУ. ОЗУ после включения содержит мусор.

## Секции

Компоновщик раскладывает программу по секциям. Имена у разных инструментов разные, распространённые такие:

| Секция | Что в ней | Где живёт |
|---|---|---|
| `.text` | машинный код | флеш |
| `.rodata` | константы: `static const`, строковые литералы | флеш (или ОЗУ, см. ниже) |
| `.data` | переменные с начальным значением: `int x = 6;` | ОЗУ, а начальные значения — во флеш |
| `.bss` | переменные без значения или с нулём: `int y;` | ОЗУ, обнуляется при запуске |
| `.noinit` | переменные, которые запуск **не трогает** | ОЗУ |
| стек, куча | остальное ОЗУ | ОЗУ |

Переменная из `.data` занимает место **дважды**: во флеш-памяти лежит её начальное значение, в ОЗУ — она сама. Поэтому `static uint8_t buffer[1024] = { 1 };` стоит лишний килобайт флеш-памяти, а `static uint8_t buffer[1024];` — нет.

Со стороны Си всё это выглядит как обычное правило: статические переменные без значения равны нулю.

```c
#include <stdio.h>
#include <stdint.h>

static int32_t in_bss;                  /* zeroed by the startup code */
static int32_t in_data = 6;             /* copied from flash */
static const char in_rodata[] = "v1.2"; /* stays in flash */

int main(void)
{
    static uint16_t counter;            /* also .bss, not the stack */

    counter++;
    in_data += 10;
    printf("%d %d %s %u\n", (int)in_bss, (int)in_data, in_rodata, (unsigned)counter);
    return 0;
}
```

## Модель запуска

Смоделируем ОЗУ массивом. Сначала в нём мусор, потом «код запуска» приводит его в порядок:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define RAM_SIZE 12u

static const uint8_t flash_data[4] = { 0x06u, 0x00u, 0x2Au, 0x00u };  /* initial values */
static uint8_t ram[RAM_SIZE];

static void dump(const char *title)
{
    printf("%-9s", title);
    for (uint32_t i = 0u; i < RAM_SIZE; i++) {
        printf(" %02X", (unsigned)ram[i]);
    }
    printf("\n");
}

static void startup(void)
{
    memcpy(&ram[0], flash_data, sizeof flash_data);     /* .data:   0..3 */
    memset(&ram[4], 0, 4u);                             /* .bss:    4..7 */
                                                        /* .noinit: 8..11 untouched */
}

int main(void)
{
    memset(ram, 0xEE, RAM_SIZE);        /* power on: garbage */
    dump("power on");
    startup();
    dump("startup");

    ram[0] = 99u;                       /* the program works... */
    ram[5] = 7u;
    ram[8] = 1u;
    dump("working");
    startup();                          /* warm reset */
    dump("reset");
    return 0;
}
```

После сброса `.data` и `.bss` вернулись к начальному виду, а байт 8 **пережил сброс**. Этим пользуются намеренно.

## Холодный и тёплый сброс

**Холодный** сброс — включение питания: ОЗУ случайно. **Тёплый** — сброс кнопкой, сторожевым таймером или программой: ОЗУ обычно сохраняется. Переменная в `.noinit` позволяет передать через сброс причину перезапуска или счётчик аварий.

Но при холодном старте в ней мусор. Поэтому рядом хранят **подпись** и контрольное значение, и верят данным, только если обе сошлись:

```c norun
typedef struct {
    uint32_t magic;     /* 0xC0DEC0DE when the block is valid */
    uint32_t count;
    uint32_t check;     /* ~count */
} boot_info_t;

/* IAR:  __no_init static boot_info_t boot;
   gcc:  static boot_info_t boot __attribute__((section(".noinit"))); */
```

Одной подписи мало: питание могло просесть на мгновение, и часть битов изменилась.

## const — не всегда флеш

`const` обещает, что программа не будет писать в объект. **Где** он лежит, решает компилятор. У ARM `static const` попадает во флеш. У AVR и 8051 память программ — отдельное адресное пространство, и константы по умолчанию могут копироваться в ОЗУ. Чтобы оставить таблицу во флеш-памяти, там нужно особое слово: `PROGMEM` у avr-gcc, `__code` у IAR для 8051.

## main не заканчивается

Возвращаться из `main` некуда. Программа — бесконечный цикл (*superloop*), который Barr Group (8.4) велит записывать как `for (;;)`:

```c norun
int main(void)
{
    clock_init();
    uart_init();
    interrupts_enable();

    for (;;) {
        process_input();
        update_outputs();
        watchdog_kick();
    }
}
```

> [!EMBEDDED]
> Код запуска сам занимает время: обнулить десятки килобайт ОЗУ на медленном процессоре — это миллисекунды. Если сторожевой таймер включён аппаратно с самого начала, он может сработать **до** `main`. Поэтому у компиляторов есть точка входа ещё раньше: у IAR — функция `__low_level_init`, у CMSIS — `SystemInit`. Переменные в ней использовать нельзя: они ещё не инициализированы.

```quiz
? Где хранится начальное значение `static int x = 6;`?
+ во флеш-памяти, а при запуске копируется в ОЗУ
- только в ОЗУ
- в стеке

? Какая переменная не увеличит размер прошивки во флеш-памяти на килобайт?
+ `static uint8_t a[1024];`
- `static uint8_t a[1024] = { 1 };`
- `static const uint8_t a[1024] = { 1 };`

? Что останется в `.noinit` после тёплого сброса?
+ то, что там было
- нули
- начальные значения из флеш-памяти

? Зачем блоку `.noinit` подпись?
+ чтобы отличить сохранённые данные от мусора после включения
- чтобы компилятор не удалил переменную
- чтобы ускорить запуск

? Что делает код запуска раньше: вызывает `main` или обнуляет `.bss`?
+ обнуляет `.bss`
- вызывает `main`
```

## Упражнения

````task
id: emb-ex-2-1
title: Упражнение E2-1. Таблица секций
---
Настоящий код запуска работает по таблице секций от компоновщика. Программа моделирует ОЗУ в 16 байт, заполненное `0xEE`, и читает команды:

- `d адрес n b1 … bn` — скопировать `n` байтов (шестнадцатеричных) с адреса;
- `z адрес n` — обнулить `n` байтов с адреса.

Адреса и `n` — десятичные. Если секция не помещается в ОЗУ, напечатайте `bad section` и ничего не меняйте (байты команды `d` всё равно прочитайте). В конце напечатайте ОЗУ двумя строками по 8 байтов.

Допишите `fits`, `copy_section` и `zero_section`. Проверка границ не должна переполняться: `addr + n` для больших чисел опасно.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define RAM_SIZE 16u

static uint8_t ram[RAM_SIZE];

static bool fits(uint32_t addr, uint32_t n)
{
    return true;
}

static void copy_section(uint32_t addr, const uint8_t *from, uint32_t n)
{

}

static void zero_section(uint32_t addr, uint32_t n)
{

}

int main(void)
{
    char cmd;
    unsigned addr, n;

    for (uint32_t i = 0u; i < RAM_SIZE; i++) {
        ram[i] = 0xEEu;
    }
    while (scanf(" %c %u %u", &cmd, &addr, &n) == 3) {
        uint8_t bytes[32] = { 0u };

        if (cmd == 'd') {
            for (unsigned i = 0u; i < n; i++) {
                unsigned b = 0u;
                if ((scanf("%x", &b) == 1) && (i < 32u)) {
                    bytes[i] = (uint8_t)b;
                }
            }
        }
        if (!fits(addr, n)) {
            printf("bad section\n");
        } else if (cmd == 'd') {
            copy_section(addr, bytes, n);
        } else {
            zero_section(addr, n);
        }
    }
    for (uint32_t i = 0u; i < RAM_SIZE; i++) {
        printf("%02X%c", (unsigned)ram[i], ((i % 8u) == 7u) ? '\n' : ' ');
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define RAM_SIZE 16u

static uint8_t ram[RAM_SIZE];

static bool fits(uint32_t addr, uint32_t n)
{
    return (addr <= RAM_SIZE) && (n <= (RAM_SIZE - addr));  /* cannot overflow */
}

static void copy_section(uint32_t addr, const uint8_t *from, uint32_t n)
{
    for (uint32_t i = 0u; i < n; i++) {
        ram[addr + i] = from[i];
    }
}

static void zero_section(uint32_t addr, uint32_t n)
{
    for (uint32_t i = 0u; i < n; i++) {
        ram[addr + i] = 0u;
    }
}

int main(void)
{
    char cmd;
    unsigned addr, n;

    for (uint32_t i = 0u; i < RAM_SIZE; i++) {
        ram[i] = 0xEEu;
    }
    while (scanf(" %c %u %u", &cmd, &addr, &n) == 3) {
        uint8_t bytes[32] = { 0u };

        if (cmd == 'd') {
            for (unsigned i = 0u; i < n; i++) {
                unsigned b = 0u;
                if ((scanf("%x", &b) == 1) && (i < 32u)) {
                    bytes[i] = (uint8_t)b;
                }
            }
        }
        if (!fits(addr, n)) {
            printf("bad section\n");
        } else if (cmd == 'd') {
            copy_section(addr, bytes, n);
        } else {
            zero_section(addr, n);
        }
    }
    for (uint32_t i = 0u; i < RAM_SIZE; i++) {
        printf("%02X%c", (unsigned)ram[i], ((i % 8u) == 7u) ? '\n' : ' ');
    }
    return 0;
}
---tests
stdin: d 0 4 06 00 2A 00\nz 4 4
stdout:
06 00 2A 00 00 00 00 00
EE EE EE EE EE EE EE EE
===
stdin: z 12 4\nz 13 4\nd 15 2 11 22\nd 14 2 AA BB\nz 4294967295 2\nz 16 0\nz 17 0
stdout:
bad section
bad section
bad section
bad section
EE EE EE EE EE EE EE EE
EE EE EE EE 00 00 AA BB
---hint
Сначала проверьте, что `addr` не больше `RAM_SIZE`, потом сравните `n` с остатком `RAM_SIZE - addr`. Сложения нет — переполнять нечего.
````

````task
id: emb-ex-2-2
title: Упражнение E2-2. Счётчик перезапусков
---
Блок `boot_info_t` лежит в неинициализируемой памяти. Допишите функцию `boot`, которая вызывается после каждого сброса:

- если подпись равна `MAGIC` и `check` равен `~count`, увеличить счётчик;
- иначе данные негодные: счётчик становится 1;
- после этого блок снова должен быть годным.

Программа читает события: `p` — включение питания (в блоке мусор), `r` — тёплый сброс, `x` — помеха испортила бит счётчика, а затем произошёл сброс. После каждого печатается `boot N`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define MAGIC 0xC0DEC0DEu

typedef struct {
    uint32_t magic;
    uint32_t count;
    uint32_t check;         /* ~count */
} boot_info_t;

static void boot(boot_info_t *info)
{
    info->count++;
}

int main(void)
{
    boot_info_t noinit;
    char event;

    memset(&noinit, 0xEE, sizeof noinit);
    while (scanf(" %c", &event) == 1) {
        if (event == 'p') {
            memset(&noinit, 0xEE, sizeof noinit);
        } else if (event == 'x') {
            noinit.count ^= 4u;
        } else {
            /* warm reset: memory survives */
        }
        boot(&noinit);
        printf("boot %u\n", (unsigned)noinit.count);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define MAGIC 0xC0DEC0DEu

typedef struct {
    uint32_t magic;
    uint32_t count;
    uint32_t check;         /* ~count */
} boot_info_t;

static void boot(boot_info_t *info)
{
    bool valid = (info->magic == MAGIC) && (info->check == (uint32_t)~info->count);

    if (valid) {
        info->count++;
    } else {
        info->count = 1u;
    }
    info->magic = MAGIC;
    info->check = (uint32_t)~info->count;
}

int main(void)
{
    boot_info_t noinit;
    char event;

    memset(&noinit, 0xEE, sizeof noinit);
    while (scanf(" %c", &event) == 1) {
        if (event == 'p') {
            memset(&noinit, 0xEE, sizeof noinit);
        } else if (event == 'x') {
            noinit.count ^= 4u;
        } else {
            /* warm reset: memory survives */
        }
        boot(&noinit);
        printf("boot %u\n", (unsigned)noinit.count);
    }
    return 0;
}
---tests
stdin: p r r r
stdout:
boot 1
boot 2
boot 3
boot 4
===
stdin: r r x r p r
stdout:
boot 1
boot 2
boot 1
boot 2
boot 1
boot 2
---hint
Вычислите `bool valid` из двух условий. Подпись и `check` обновляйте в обеих ветках, то есть после `if`.
````
