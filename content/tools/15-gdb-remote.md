---
id: tool-3-5
title: Сценарии, удалённая отладка и микроконтроллер
summary: Пакетный режим gdb (-batch, -ex, -x); команды при точке останова (commands … end) и dprintf; свои команды define; .gdbinit; gdbserver и target remote; как то же устроено у микроконтроллера (OpenOCD, ST-LINK, J-Link, load, monitor reset); аппаратные точки останова и их нехватка; журнал как отладчик, который всегда с собой.
sources: Jones L. «Mastering System Programming with C» (2024), 10.2 «Using gdb for Interactive Debugging», 10.6 «Techniques for Logging and Monitoring»; Zhirkov I. «Low-Level Programming» (2017), прил. A «Using gdb»; руководство «Debugging with GDB», гл. «Canned Sequences of Commands», «Debugging Remote Programs»
---

В прошлых уроках gdb был собеседником: команда — ответ. Его можно и **программировать**: записать вопросы в файл, повесить действия на точку останова, подключиться к программе на другом компьютере или к микроконтроллеру на плате.

## Пакетный режим

Все сеансы этой части получены одной командой, без ручного ввода:

```text
$ gdb -q -batch -ex "break sum_to" -ex run -ex "print n" ./sum.exe
Breakpoint 1 at 0x40148f: file sum.c, line 5.

Breakpoint 1, sum_to (n=4) at sum.c:5
5	    int total = 0;
$1 = 4
```

- `-ex "команда"` выполняет команду при запуске; таких может быть много, по порядку.
- `-x файл` выполняет команды из файла.
- `-batch` выходит после последней команды, без вопросов.

Так gdb работает в скриптах сборки и на сервере проверок. Например, программа на сервере упала — скрипт запускает её под gdb с `-ex run -ex bt` и сохраняет стек в журнал.

## Действия при точке останова

После `commands` и до `end` — команды, которые gdb выполнит при каждой остановке в этой точке. Если последней стоит `continue`, остановки как будто нет: получается **печать без правки исходника**.

```text
# trace.gdb: print the loop state at line 9 without stopping
set pagination off
break 9
commands
  silent
  printf "i=%d total=%d\n", i, total
  continue
end
run
```

```text
$ gdb -q -batch -x trace.gdb ./sum.exe
Breakpoint 1 at 0x40149f: file sum.c, line 9.
i=1 total=0
i=2 total=1
i=3 total=3
i=4 total=6
sum 10
[Inferior 1 (process 8568) exited normally]
```

`silent` убирает обычное сообщение об остановке, `printf` gdb работает как в Си. Короткая запись того же — `dprintf 9,"i=%d total=%d\n", i, total` (dynamic printf).

> [!NOTE]
> Строка `sum 10` стоит после строк gdb, потому что вывод программы шёл в канал (`|`), а не на экран, и копился в буфере до выхода. В окне терминала строки шли бы в том порядке, в каком программа их печатает (о буфере вывода — в уроке [Запись текстового файла](#/l/file-writing)).

## Свои команды и .gdbinit

```text
define state
  printf "n=%d i=%d total=%d\n", n, i, total
end
document state
Print the loop state of sum_to.
end
```

После этого `state` — такая же команда gdb, как `print`; `help state` выведет текст из `document`. Определения, которые нужны всегда, кладут в файл `.gdbinit` в домашнем каталоге — gdb читает его при каждом запуске. Новые версии gdb из соображений безопасности **не** выполняют `.gdbinit` из текущего каталога, пока ему это явно не разрешили (`set auto-load safe-path`).

## Удалённая отладка: gdbserver

Отладчику не обязательно сидеть рядом с программой. **gdbserver** запускает программу и ждёт подключения по сети, а gdb на другом компьютере управляет ею по протоколу RSP (Remote Serial Protocol). Попробовать можно на одном компьютере — gdbserver лежит в MinGW рядом с gdb:

```text
$ gdbserver localhost:2345 ./sum.exe
Process ./sum.exe created; pid = 1234
Listening on port 2345
```

Во втором окне:

```text
$ gdb -q ./sum.exe
(gdb) target remote localhost:2345
0x7773d249 in ?? ()
(gdb) break sum_to
Breakpoint 1 at 0x40148f: file sum.c, line 5.
(gdb) continue

Breakpoint 1, sum_to (n=4) at sum.c:5
5	    int total = 0;
(gdb) print n
$1 = 4
(gdb) backtrace
#0  sum_to (n=4) at sum.c:5
#1  0x004014d8 in main () at sum.c:17
(gdb) continue
[Inferior 1 (Remote target) exited normally]
```

После `target remote` программа уже запущена и стоит на первой команде процесса — где-то в системной библиотеке, отсюда `?? ()`. Поэтому дальше не `run`, а `continue`. А в окне сервера тем временем:

```text
Remote debugging from host 127.0.0.1
sum 10

Child exited with status 0
GDBserver exiting
```

Вывод программы (`sum 10`) печатается там, где она работает, — в окне сервера.

## Микроконтроллер

Отладка платы устроена так же, только на месте gdbserver — **отладочный адаптер** со своей программой-сервером:

| Звено | Что это |
|---|---|
| `arm-none-eabi-gdb` | gdb, собранный для ARM; на компьютере |
| OpenOCD, ST-LINK GDB server, J-Link GDB Server | сервер протокола RSP; на компьютере, порт 3333, 61234 или 2331 |
| ST-LINK, J-Link, CMSIS-DAP | адаптер, USB ↔ отладочный порт |
| SWD (2 провода) или JTAG | отладочный порт микроконтроллера |
| блоки отладки ядра (Cortex-M: FPB, DWT) | останавливают ядро, сравнивают адреса |

Типичный сеанс:

```text
$ arm-none-eabi-gdb firmware.elf
(gdb) target extended-remote localhost:3333
(gdb) monitor reset halt
(gdb) load
(gdb) break main
(gdb) continue
```

- `load` записывает прошивку во флеш-память через адаптер;
- `monitor команда` передаёт команду самому серверу (здесь — OpenOCD: сбросить ядро и остановить);
- дальше всё как в этой части: `bt`, `print`, `watch`, `x` по адресам регистров периферии (`x/xw 0x40020014` — регистр ODR порта GPIOA у STM32F4).

Этот сеанс — листинг для чтения: платы и адаптера у учебника нет. Регистры ядра, которые можно увидеть в таком сеансе, разобраны в части [Cortex-M изнутри](#/l/emb-7-1) трека Embedded.

### Аппаратные точки останова

Флеш-память во время работы не перезаписать. Поэтому обычная программная точка останова (gdb подменяет команду в памяти на команду-ловушку) в прошивке во флеше не работает. Работают **аппаратные**: компараторы блока FPB сравнивают адрес выполняемой команды. Компараторов мало: у Cortex-M3/M4 — 6 для точек останова и 4 (в блоке DWT) для точек наблюдения, у Cortex-M0 — 4 и 2. Сервер ставит аппаратные точки сам; в gdb их можно попросить явно: `hbreak строка`.

Если точек больше, чем компараторов, ошибка появится не при `break`, а при `continue`, когда gdb пытается вставить их все. Так это выглядит на x86, где на точки останова и наблюдения вместе есть четыре отладочных регистра (точка 1 — обычная `break main`):

```text
(gdb) hbreak 8
Hardware assisted breakpoint 2 at 0x401496: file sum.c, line 8.
(gdb) hbreak 9
Hardware assisted breakpoint 3 at 0x40149f: file sum.c, line 9.
(gdb) hbreak 11
Hardware assisted breakpoint 4 at 0x4014b1: file sum.c, line 11.
(gdb) watch result
Hardware watchpoint 5: result
(gdb) hbreak 19
Hardware assisted breakpoint 6 at 0x4014dc: file sum.c, line 19.
(gdb) continue
Warning:
Could not insert hardware watchpoint 5.
Could not insert hardware breakpoints:
You may have requested too many hardware breakpoints/watchpoints.
```

gdb вставляет сначала все точки останова, потом точки наблюдения. Поэтому места не хватило именно точке наблюдения 5, хотя создана она раньше точки 6. Лекарство — `delete` или `disable` лишних.

## Журнал: отладчик, который всегда с собой

На стенде у заказчика, в устройстве, которое падает раз в неделю, в коде, где остановка ядра ломает тайминги двигателя, отладчика нет. Остаётся то, что программа расскажет о себе сама, — **журнал**. Хороший журнал:

- пишет уровень (`ERROR`, `WARN`, `INFO`, `DEBUG`), функцию и событие: `[WARN] parse_reading: value 4200 out of range`;
- выключается по уровню **при компиляции**: в выпускной сборке отладочные вызовы не стоят ни байта и ни такта;
- в прошивке пишет не через `printf` (медленно, много памяти), а в кольцевой буфер в ОЗУ. Буфер читают отладчиком (`x/64xb log_buf`) или выдают по UART. Так устроен дамп в `.noinit` из урока [Разбор HardFault](#/l/emb-7-5).

Об этом — упражнение T3-10.

```quiz
? Что делает `gdb -batch -ex run -ex bt ./prog`?
+ запускает программу и, если она остановилась (например, упала), печатает стек и выходит
- компилирует программу с отладкой
- печатает стек, не запуская программу

? Почему после `target remote` пишут `continue`, а не `run`?
+ программа уже запущена сервером и ждёт на первой команде
- run в удалённом режиме удаляет точки останова
- run перезапускает gdbserver

? Почему в прошивке во флеш-памяти нужны аппаратные точки останова?
+ программная точка подменяет команду в памяти, а флеш на ходу не перезаписать
- аппаратные быстрее
- gdb для ARM не умеет программные точки

? На Cortex-M4 поставлено 8 точек `hbreak`. Когда появится ошибка?
+ при continue: gdb вставляет точки, и компараторов (6) не хватает
- сразу при восьмой hbreak
- никогда: gdb переключится на программные точки
```

## Упражнения

````task
id: tool-ex-3-9
title: Упражнение T3-9. Хватит ли компараторов
---
Модель того, как gdb вставляет аппаратные точки. Вход: `cpu ядро`, затем команды:

- `hbreak X` — новая аппаратная точка останова: `Hardware assisted breakpoint N at X`;
- `watch V` — новая точка наблюдения: `Hardware watchpoint N: V`;
- `delete N` — удалить точку (если её нет или она уже удалена: `No breakpoint number N.`);
- `continue` — вставить все живые точки.

Номера — 1, 2, … по порядку создания для обоих видов вместе. Ядра: `cortex-m4` — 6 компараторов для точек останова и 4 для наблюдения, `cortex-m0` — 4 и 2, `x86` — 4 общих на всё.

При `continue` gdb перебирает сначала все точки останова по возрастанию номеров, потом все точки наблюдения. Каждая занимает один компаратор своего вида (у `x86` — один из общих), если он свободен. Если все поместились: `Continuing: B hw breakpoints, W watchpoints`. Если нет — `Warning:`, затем для каждой не поместившейся по порядку перебора `Could not insert hardware breakpoint N.` или `Could not insert hardware watchpoint N.`, затем две строки:

```text
Could not insert hardware breakpoints:
You may have requested too many hardware breakpoints/watchpoints.
```

Неизвестное ядро: `unknown cpu`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 16

struct item {
    int watch;              /* 0: hbreak, 1: watch */
    int deleted;
};

static struct item items[MAX_ITEMS + 1];    /* numbers start at 1, like in gdb */
static int nitems;
static int bp_slots, wp_slots, shared;      /* comparators of the debug unit */

/* Inserts everything before "continue": breakpoints first, then watchpoints, by number. */
static void insert_all(void)
{
    printf("Continuing: %d hw breakpoints, %d watchpoints\n", 0, 0);
}

/* Reads "cpu cortex-m4 hbreak 8 watch result delete 2 continue ...". */
int main(void)
{
    char cmd[16], arg[32];

    if (scanf("%15s %31s", cmd, arg) != 2) {
        return 0;
    }
    (void)bp_slots;
    (void)wp_slots;
    (void)shared;
    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "continue") == 0) {
            insert_all();
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 16

struct item {
    int watch;              /* 0: hbreak, 1: watch */
    int deleted;
};

static struct item items[MAX_ITEMS + 1];    /* numbers start at 1, like in gdb */
static int nitems;
static int bp_slots, wp_slots, shared;      /* comparators of the debug unit */

/* Chooses the debug unit: cortex-m4 (6 + 4), cortex-m0 (4 + 2), x86 (4 shared). */
static int set_cpu(const char *cpu)
{
    shared = 0;
    if (strcmp(cpu, "cortex-m4") == 0) {
        bp_slots = 6;
        wp_slots = 4;
    } else if (strcmp(cpu, "cortex-m0") == 0) {
        bp_slots = 4;
        wp_slots = 2;
    } else if (strcmp(cpu, "x86") == 0) {
        bp_slots = wp_slots = 4;
        shared = 1;
    } else {
        return 0;
    }
    return 1;
}

/* Inserts everything before "continue": breakpoints first, then watchpoints, by number. */
static void insert_all(void)
{
    int pass, n, used_bp = 0, used_wp = 0, failed = 0;

    for (pass = 0; pass < 2; pass++) {              /* pass 0: breakpoints, pass 1: watchpoints */
        for (n = 1; n <= nitems; n++) {
            int fits;

            if (items[n].deleted || items[n].watch != pass) {
                continue;
            }
            if (shared) {
                fits = used_bp + used_wp < bp_slots;
            } else {
                fits = pass == 0 ? used_bp < bp_slots : used_wp < wp_slots;
            }
            if (fits) {
                if (pass == 0) {
                    used_bp++;
                } else {
                    used_wp++;
                }
                continue;
            }
            if (!failed) {
                printf("Warning:\n");
            }
            failed = 1;
            printf("Could not insert hardware %s %d.\n", pass == 0 ? "breakpoint" : "watchpoint", n);
        }
    }
    if (failed) {
        printf("Could not insert hardware breakpoints:\n"
               "You may have requested too many hardware breakpoints/watchpoints.\n");
    } else {
        printf("Continuing: %d hw breakpoints, %d watchpoints\n", used_bp, used_wp);
    }
}

/* Reads "cpu cortex-m4 hbreak 8 watch result delete 2 continue ...". */
int main(void)
{
    char cmd[16], arg[32];
    int n;

    if (scanf("%15s %31s", cmd, arg) != 2 || strcmp(cmd, "cpu") != 0 || !set_cpu(arg)) {
        printf("unknown cpu\n");
        return 0;
    }
    while (scanf("%15s", cmd) == 1) {
        if ((strcmp(cmd, "hbreak") == 0 || strcmp(cmd, "watch") == 0) && scanf("%31s", arg) == 1) {
            if (nitems == MAX_ITEMS) {
                continue;
            }
            nitems++;
            items[nitems].watch = cmd[0] == 'w';
            if (items[nitems].watch) {
                printf("Hardware watchpoint %d: %s\n", nitems, arg);
            } else {
                printf("Hardware assisted breakpoint %d at %s\n", nitems, arg);
            }
        } else if (strcmp(cmd, "delete") == 0 && scanf("%d", &n) == 1) {
            if (n >= 1 && n <= nitems && !items[n].deleted) {
                items[n].deleted = 1;
            } else {
                printf("No breakpoint number %d.\n", n);
            }
        } else if (strcmp(cmd, "continue") == 0) {
            insert_all();
        }
    }
    return 0;
}
---tests
stdin: cpu x86 hbreak 8 hbreak 9 hbreak 11 watch result hbreak 19 continue
stdout:
Hardware assisted breakpoint 1 at 8
Hardware assisted breakpoint 2 at 9
Hardware assisted breakpoint 3 at 11
Hardware watchpoint 4: result
Hardware assisted breakpoint 5 at 19
Warning:
Could not insert hardware watchpoint 4.
Could not insert hardware breakpoints:
You may have requested too many hardware breakpoints/watchpoints.
===
stdin: cpu cortex-m0 hbreak 0x800 hbreak 0x810 hbreak 0x820 hbreak 0x830 hbreak 0x840 watch a watch b watch c continue delete 2 delete 7 continue
stdout:
Hardware assisted breakpoint 1 at 0x800
Hardware assisted breakpoint 2 at 0x810
Hardware assisted breakpoint 3 at 0x820
Hardware assisted breakpoint 4 at 0x830
Hardware assisted breakpoint 5 at 0x840
Hardware watchpoint 6: a
Hardware watchpoint 7: b
Hardware watchpoint 8: c
Warning:
Could not insert hardware breakpoint 5.
Could not insert hardware watchpoint 8.
Could not insert hardware breakpoints:
You may have requested too many hardware breakpoints/watchpoints.
Continuing: 4 hw breakpoints, 2 watchpoints
===
stdin: cpu cortex-m4 hbreak main hbreak isr watch flag watch count delete 3 delete 3 continue
stdout:
Hardware assisted breakpoint 1 at main
Hardware assisted breakpoint 2 at isr
Hardware watchpoint 3: flag
Hardware watchpoint 4: count
No breakpoint number 3.
Continuing: 2 hw breakpoints, 1 watchpoints
===
stdin: cpu avr hbreak main
stdout:
unknown cpu
---hint
Удобно пройти точки дважды: на первом проходе только точки останова, на втором только наблюдения. У `x86` оба вида делят одни и те же четыре регистра, поэтому проверка там одна: `used_bp + used_wp < 4`. Строку `Warning:` печатайте один раз — перед первой не поместившейся точкой.
````

````task
id: tool-ex-3-10
title: Упражнение T3-10. Журнал с уровнями
---
Напишите макрос журнала `LOG(level, ...)`:

- печатает в `stdout` строку `[УРОВЕНЬ] функция: сообщение`, где сообщение — `printf`-формат с аргументами из `...`, а функция — имя той, откуда вызван макрос (`__func__`);
- уровни — `LOG_ERROR` (0), `LOG_WARN` (1), `LOG_INFO` (2), `LOG_DEBUG` (3); имена в скобках — `ERROR`, `WARN`, `INFO`, `DEBUG`;
- печатаются только уровни не выше `LOG_LEVEL`; `LOG_LEVEL` задаётся при сборке (`-DLOG_LEVEL=3`), а если не задан — равен `LOG_INFO`;
- макрос ведёт себя как один оператор: `if (x) LOG(...); else …` должно компилироваться.

Программа читает показания, разбирает их и считает среднее. Строки журнала уже расставлены; при `LOG_LEVEL` по умолчанию строки `DEBUG` не печатаются.
---starter
#include <stdio.h>

#define LOG_ERROR 0
#define LOG_WARN  1
#define LOG_INFO  2
#define LOG_DEBUG 3

#define LOG(level, ...) ((void)0)

/* Checks one reading: 0..4095 is valid. */
static int parse_reading(int value)
{
    LOG(LOG_DEBUG, "checking %d", value);
    if (value < 0 || value > 4095) {
        LOG(LOG_WARN, "value %d out of range", value);
        return 0;
    }
    return 1;
}

int main(void)
{
    int value, good = 0, sum = 0;

    while (scanf("%d", &value) == 1) {
        if (parse_reading(value)) {
            good++;
            sum += value;
        }
    }
    if (good == 0) {
        LOG(LOG_ERROR, "no valid readings");
        return 1;
    }
    LOG(LOG_INFO, "%d readings, average %d", good, sum / good);
    return 0;
}
---solution
#include <stdio.h>

#define LOG_ERROR 0
#define LOG_WARN  1
#define LOG_INFO  2
#define LOG_DEBUG 3

#ifndef LOG_LEVEL
#define LOG_LEVEL LOG_INFO          /* a build may say -DLOG_LEVEL=3 */
#endif

static const char *const log_names[] = { "ERROR", "WARN", "INFO", "DEBUG" };

/*
 * One statement (do ... while (0)), so it works after if without braces.
 * The level test is a constant: below LOG_LEVEL the compiler removes the call.
 */
#define LOG(level, ...)                                         \
    do {                                                        \
        if ((level) <= LOG_LEVEL) {                             \
            printf("[%s] %s: ", log_names[(level)], __func__);  \
            printf(__VA_ARGS__);                                \
            printf("\n");                                       \
        }                                                       \
    } while (0)

/* Checks one reading: 0..4095 is valid. */
static int parse_reading(int value)
{
    LOG(LOG_DEBUG, "checking %d", value);
    if (value < 0 || value > 4095) {
        LOG(LOG_WARN, "value %d out of range", value);
        return 0;
    }
    return 1;
}

int main(void)
{
    int value, good = 0, sum = 0;

    while (scanf("%d", &value) == 1) {
        if (parse_reading(value)) {
            good++;
            sum += value;
        }
    }
    if (good == 0) {
        LOG(LOG_ERROR, "no valid readings");
        return 1;
    }
    LOG(LOG_INFO, "%d readings, average %d", good, sum / good);
    return 0;
}
---rules
require /#\s*ifndef\s+LOG_LEVEL/ LOG_LEVEL должен задаваться при сборке: определите его под #ifndef
require /__func__/ имя функции берётся из __func__
require /while\s*\(\s*0\s*\)/ макрос должен быть одним оператором: do { … } while (0)
---tests
stdin: 100 4200 300 -5
stdout:
[WARN] parse_reading: value 4200 out of range
[WARN] parse_reading: value -5 out of range
[INFO] main: 2 readings, average 200
===
stdin: 5000
stdout:
[WARN] parse_reading: value 5000 out of range
[ERROR] main: no valid readings
===
stdin: 4095 0
stdout:
[INFO] main: 2 readings, average 2047
---hint
`__VA_ARGS__` подставляет всё, что стоит на месте `...`, вместе с форматной строкой: `printf(__VA_ARGS__)` и есть печать сообщения. Обёртка `do { … } while (0)` делает из нескольких операторов один (уроки [Макросы с параметрами](#/l/function-macros) и [Операции # и ##](#/l/macro-tricks), где уже был макрос `LOG(...)`). Условие `(level) <= LOG_LEVEL` — константа, и при `-O2` компилятор выбрасывает отключённые вызовы целиком.
````
