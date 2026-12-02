---
id: tool-2-5
title: Файл тулчейна и кросс-компиляция
summary: Хост и целевая система; файл тулчейна — CMAKE_SYSTEM_NAME, CMAKE_SYSTEM_PROCESSOR, CMAKE_C_COMPILER, CMAKE_TRY_COMPILE_TARGET_TYPE; --toolchain; что меняется при кросс-компиляции (CMAKE_CROSSCOMPILING, суффикс программ) и ловушка вечной перекомпоновки; проект для Cortex-M — ключи процессора, скрипт компоновщика, .elf, objcopy и size после сборки; тесты через эмулятор.
sources: Scott C. «Professional CMake: A Practical Guide», 21-е изд. (2025), гл. 24 «Toolchains And Cross Compiling» (24.1–24.6), гл. 27.5 «Cross-compiling, Emulators, And Launchers»; документация CMake 4.4 (cmake-toolchains(7)); документация GNU Binutils (objcopy, size)
---

До сих пор программа собиралась там же, где запускается: на компьютере с Windows для Windows. Прошивку для микроконтроллера (трек Embedded, часть [Cortex-M изнутри](#/l/emb-7-1)) собирают на компьютере, а выполняют на плате. Это **кросс-компиляция**: **хост** (*host*) — где работает компилятор, **целевая система** (*target*) — где будет работать программа. Нужен и другой компилятор: `arm-none-eabi-gcc` вместо `gcc`.

## Файл тулчейна

CMake сам ищет компилятор для хоста. Чтобы собирать для другой системы, ему дают **файл тулчейна** (*toolchain file*) — короткий сценарий, который выполняется **до** `project()` и говорит, для чего и чем собирать:

```text
# arm-cortex-m4.cmake
set(CMAKE_SYSTEM_NAME Generic)              # no operating system: bare metal
set(CMAKE_SYSTEM_PROCESSOR arm)

set(CMAKE_C_COMPILER arm-none-eabi-gcc)
set(CMAKE_C_FLAGS_INIT "-mcpu=cortex-m4 -mthumb -mfloat-abi=hard -mfpu=fpv4-sp-d16")

# the compiler check must not link: there is no startup code or linker script yet
set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)
```

| Переменная | Смысл |
|---|---|
| `CMAKE_SYSTEM_NAME` | целевая ОС: `Linux`, `Windows`, `Darwin`; `Generic` — без ОС |
| `CMAKE_SYSTEM_PROCESSOR` | процессор цели — для сведения, CMake сам его не использует |
| `CMAKE_C_COMPILER` | компилятор (имя в `PATH` или полный путь); `ar`, `objcopy`, `objdump`, `nm`, `strip` CMake ищет рядом с ним, с той же приставкой `arm-none-eabi-` |
| `CMAKE_C_FLAGS_INIT` | начальные ключи для всех целей: процессор, набор команд, плавающая точка |
| `CMAKE_TRY_COMPILE_TARGET_TYPE` | как проверять компилятор: `STATIC_LIBRARY` — только компилировать, не компоновать |

Последняя строка важна для микроконтроллеров. При настройке CMake проверяет компилятор, собирая крошечную программу. Без стартового кода и скрипта компоновщика (урок [Таблица векторов Cortex-M](#/l/emb-7-1)) компоновка такой программы не удаётся, и настройка останавливается с ошибкой «is not able to compile a simple test program». С `STATIC_LIBRARY` проверка только компилирует.

Файл тулчейна передают при **первой** настройке, отдельный каталог сборки на каждую целевую систему:

```text
$ cmake -S . -B build-m4 -G "MinGW Makefiles" --toolchain arm-cortex-m4.cmake
$ cmake --build build-m4
```

(`--toolchain файл` — то же, что `-DCMAKE_TOOLCHAIN_FILE=файл`.) Как и компилятор, тулчейн запоминается в кэше; сменить его в готовом каталоге нельзя — только новый каталог или `--fresh`.

## Что меняется: опыт на MinGW

Компилятора для ARM в учебнике нет, но механизм можно увидеть и с обычным gcc: скажем CMake, что целевая система — `Generic`, а компилятор — тот же MinGW. Проект — стек из урока [Цели](#/l/tool-2-2), а в начало `CMakeLists.txt` добавлены две строки:

```text
message(STATUS "host: ${CMAKE_HOST_SYSTEM_NAME}, target: ${CMAKE_SYSTEM_NAME} ${CMAKE_SYSTEM_PROCESSOR}")
message(STATUS "cross-compiling: ${CMAKE_CROSSCOMPILING}, executable suffix: '${CMAKE_EXECUTABLE_SUFFIX}'")
```

```text
# generic.cmake
set(CMAKE_SYSTEM_NAME Generic)
set(CMAKE_SYSTEM_PROCESSOR i686)
set(CMAKE_C_COMPILER gcc)
set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)
```

```text
$ cmake -S . -B build-host -G "MinGW Makefiles"
-- host: Windows, target: Windows AMD64
-- cross-compiling: FALSE, executable suffix: '.exe'
$ cmake -S . -B build-generic -G "MinGW Makefiles" --toolchain generic.cmake
-- The C compiler identification is GNU 6.3.0
-- host: Windows, target: Generic i686
-- cross-compiling: TRUE, executable suffix: ''
-- Configuring done (1.4s)
-- Generating done (0.1s)
-- Build files have been written to: C:/work/cross/build-generic
```

- Без тулчейна цель совпадает с хостом. Заметьте, процессор `AMD64` — это процессор **компьютера**, хотя MinGW gcc 6.3 собирает 32-битные программы: без тулчейна `CMAKE_SYSTEM_PROCESSOR` берётся у хоста.
- С тулчейном `CMAKE_CROSSCOMPILING` стал `TRUE` — его проверяют в `CMakeLists.txt`, когда нужно поступить по-разному («не запускать собранную программу при сборке»).
- Суффикс программ — пустой: у системы без ОС нет `.exe`. CMake ждёт файл `program`.

А MinGW gcc по привычке Windows всё равно дописывает `.exe`:

```text
$ cmake --build build-generic
[ 25%] Building C object CMakeFiles/stack.dir/src/stack.c.obj
[ 50%] Linking C static library libstack.a
[ 50%] Built target stack
[ 75%] Building C object CMakeFiles/program.dir/app/main.c.obj
[100%] Linking C executable program
[100%] Built target program
$ ls build-generic
CMakeCache.txt
CMakeFiles
Makefile
cmake_install.cmake
libstack.a
program.exe
$ cmake --build build-generic
[ 50%] Built target stack
[ 75%] Linking C executable program
[100%] Built target program
```

Это ловушка из урока [Первый Makefile](#/l/tool-1-4), только устроенная самим CMake: цель — файл `program`, такого файла нет, поэтому **каждая** сборка заново компонует программу. Настоящий кросс-компилятор (`arm-none-eabi-gcc`) создаёт ровно тот файл, который назван, и этой беды нет. Вывод шире: тулчейн должен описывать **настоящий** компилятор цели — CMake верит каждому слову файла тулчейна.

## Проект для микроконтроллера

С тулчейном `arm-cortex-m4.cmake` проект прошивки выглядит так (скрипт компоновщика и стартовый код — как в треке Embedded):

```text
cmake_minimum_required(VERSION 3.20)
project(Blink LANGUAGES C ASM)

add_executable(firmware src/main.c src/startup.c)
set_target_properties(firmware PROPERTIES SUFFIX ".elf")
target_link_options(firmware PRIVATE
    -T${CMAKE_SOURCE_DIR}/stm32f4.ld      # memory map: FLASH and RAM
    -nostartfiles
    -Wl,-Map=firmware.map                 # where every function and variable went
)

# after every build: a raw image for the programmer and a size report
find_program(SIZE_TOOL NAMES arm-none-eabi-size REQUIRED)
add_custom_command(TARGET firmware POST_BUILD
    COMMAND ${CMAKE_OBJCOPY} -O binary $<TARGET_FILE:firmware> firmware.bin
    COMMAND ${SIZE_TOOL} $<TARGET_FILE:firmware>
)
```

- `SUFFIX ".elf"` — файл `firmware.elf`: у прошивки нет ОС с её соглашениями об именах, суффикс выбирают сами.
- `target_link_options` — ключи компоновщика: скрипт `-T…` с картой памяти, `-nostartfiles` (свой стартовый код), карта компоновки `.map`.
- `add_custom_command(TARGET … POST_BUILD …)` — команды после сборки цели. `${CMAKE_OBJCOPY}` CMake нашёл сам рядом с компилятором (`arm-none-eabi-objcopy`); для `size` такой переменной нет, её путь находит `find_program` (`REQUIRED` — остановить настройку, если программы нет). `objcopy -O binary` превращает ELF в «сырой» образ памяти для программатора, `size` печатает размеры `text`, `data`, `bss` — сколько займут флеш и ОЗУ.
- `$<TARGET_FILE:firmware>` — выражение-генератор: полный путь к собранному файлу цели.

Для Raspberry Pi (Linux на ARM) тулчейн похож, только `CMAKE_SYSTEM_NAME Linux`, компилятор `arm-linux-gnueabihf-gcc` и **корень системы** (*sysroot*) — копия каталогов `/usr/include`, `/usr/lib` с платы, чтобы находить её заголовки и библиотеки: `set(CMAKE_SYSROOT /opt/rpi-sysroot)`.

## Тесты при кросс-компиляции

Программу для ARM нельзя запустить на компьютере, поэтому `ctest` не выполнит тесты сам. Если есть **эмулятор** целевой системы (например, QEMU), его называют в тулчейне: `set(CMAKE_CROSSCOMPILING_EMULATOR qemu-arm)`. Тогда CTest запускает каждый тест через эмулятор: `qemu-arm test_stack push_pop`. Так те же тесты из урока [Тесты и установка](#/l/tool-2-4) проверяют код прошивки ещё до платы.

```quiz
? Что такое хост при кросс-компиляции?
+ компьютер, на котором работает компилятор
- плата, на которой работает программа
- сервер сборки
> Целевая система — где будет работать программа.

? Зачем в тулчейне для микроконтроллера `set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)`?
+ проверка компилятора не должна компоновать: без стартового кода и скрипта компоновщика компоновка не удастся
- чтобы все цели стали статическими библиотеками
- чтобы ускорить сборку
> Иначе настройка остановится с «is not able to compile a simple test program».

? Можно ли поменять файл тулчейна в уже настроенном каталоге сборки?
+ нет: он запоминается при первой настройке; нужен новый каталог или --fresh
- да, повторным cmake с --toolchain
> Как и компилятор, тулчейн хранится в кэше.

? Почему сборка с Generic и MinGW gcc компонует программу каждый раз?
+ CMake ждёт файл program без суффикса, а gcc создаёт program.exe, так что цель всегда «отсутствует»
- из-за CMAKE_CROSSCOMPILING
- make не умеет работать с кросс-компиляцией
> Та же ловушка, что в Makefile из части 1.

? Что делает `objcopy -O binary firmware.elf firmware.bin`?
+ превращает ELF в сырой образ памяти для записи во флеш
- сжимает прошивку
- проверяет прошивку
> В образе — только байты, без заголовков ELF.
```

## Упражнения

````task
id: tool-ex-2-9
title: Упражнение T2-9. Что решит CMake по тулчейну
---
Модель первой настройки с файлом тулчейна. Вход: `host СИСТЕМА ПРОЦЕССОР` (хост), затем строки тулчейна `set ПЕРЕМЕННАЯ ЗНАЧЕНИЕ` (их может не быть) и в конце `link yes|no` — умеет ли компилятор скомпоновать программу без дополнительных файлов.

Правила:

- если `CMAKE_SYSTEM_NAME` не задан — цель совпадает с хостом (система и процессор хоста), кросс-компиляции нет; если задан (даже такой же, как у хоста) — кросс-компиляция есть, процессор — из `CMAKE_SYSTEM_PROCESSOR` (если не задан — пусто);
- компилятор — `CMAKE_C_COMPILER`, по умолчанию `gcc`; суффикс программ — `.exe` для цели `Windows`, иначе пусто;
- инструменты (в модели — три): если имя компилятора кончается на `gcc`, приставка — всё, что перед `gcc` (`arm-none-eabi-`), инструменты — приставка плюс `ar`, `objcopy`, `size`;
- проверка компилятора: если `CMAKE_TRY_COMPILE_TARGET_TYPE` равен `STATIC_LIBRARY` — `-- Check for working C compiler: ИМЯ - skipped`; иначе при `link yes` — `-- Check for working C compiler: ИМЯ - works`, а при `link no` — две строки `CMake Error: the C compiler "ИМЯ" is not able to compile a simple test program.` и `-- Configuring incomplete, errors occurred!`, и больше ничего.

Иначе после строки проверки напечатайте `-- host: …, target: СИСТЕМА ПРОЦЕССОР`, `-- cross-compiling: TRUE|FALSE, executable suffix: 'СУФФИКС'` и `-- tools: ПРИСТАВКАar ПРИСТАВКАobjcopy ПРИСТАВКАsize`.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char tok[16], name[40], value[48];
    char host[24] = "", host_cpu[24] = "", link[8] = "yes";

    while (scanf("%15s", tok) == 1) {
        if (strcmp(tok, "host") == 0 && scanf("%23s %23s", host, host_cpu) == 2) {
            continue;
        }
        if (strcmp(tok, "link") == 0 && scanf("%7s", link) == 1) {
            continue;
        }
        if (strcmp(tok, "set") == 0 && scanf("%39s %47s", name, value) == 2) {
            continue;
        }
    }
    printf("-- host: %s, target: %s %s\n", host, host, host_cpu);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char tok[16], name[40], value[48];
    char host[24] = "", host_cpu[24] = "", link[8] = "yes";
    char system[24] = "", cpu[24] = "", compiler[48] = "gcc", try_type[24] = "";
    char prefix[48] = "";
    int system_set = 0;
    size_t len;

    while (scanf("%15s", tok) == 1) {
        if (strcmp(tok, "host") == 0 && scanf("%23s %23s", host, host_cpu) == 2) {
            continue;
        }
        if (strcmp(tok, "link") == 0 && scanf("%7s", link) == 1) {
            continue;
        }
        if (strcmp(tok, "set") == 0 && scanf("%39s %47s", name, value) == 2) {
            if (strcmp(name, "CMAKE_SYSTEM_NAME") == 0) {
                snprintf(system, sizeof system, "%s", value);
                system_set = 1;
            } else if (strcmp(name, "CMAKE_SYSTEM_PROCESSOR") == 0) {
                snprintf(cpu, sizeof cpu, "%s", value);
            } else if (strcmp(name, "CMAKE_C_COMPILER") == 0) {
                snprintf(compiler, sizeof compiler, "%s", value);
            } else if (strcmp(name, "CMAKE_TRY_COMPILE_TARGET_TYPE") == 0) {
                snprintf(try_type, sizeof try_type, "%s", value);
            }
        }
    }
    if (!system_set) {                      /* no toolchain: the target is the host */
        snprintf(system, sizeof system, "%s", host);
        snprintf(cpu, sizeof cpu, "%s", host_cpu);
    }
    if (strcmp(try_type, "STATIC_LIBRARY") == 0) {
        printf("-- Check for working C compiler: %s - skipped\n", compiler);
    } else if (strcmp(link, "yes") == 0) {
        printf("-- Check for working C compiler: %s - works\n", compiler);
    } else {
        printf("CMake Error: the C compiler \"%s\" is not able to compile a simple test program.\n", compiler);
        printf("-- Configuring incomplete, errors occurred!\n");
        return 0;
    }
    len = strlen(compiler);
    if (len >= 3 && strcmp(compiler + len - 3, "gcc") == 0) {
        snprintf(prefix, sizeof prefix, "%.*s", (int)(len - 3), compiler);
    }
    printf("-- host: %s, target: %s %s\n", host, system, cpu);
    printf("-- cross-compiling: %s, executable suffix: '%s'\n",
           system_set ? "TRUE" : "FALSE", strcmp(system, "Windows") == 0 ? ".exe" : "");
    printf("-- tools: %sar %sobjcopy %ssize\n", prefix, prefix, prefix);
    return 0;
}
---tests
stdin: host Windows AMD64 link yes
stdout:
-- Check for working C compiler: gcc - works
-- host: Windows, target: Windows AMD64
-- cross-compiling: FALSE, executable suffix: '.exe'
-- tools: ar objcopy size
===
stdin: host Windows AMD64 set CMAKE_SYSTEM_NAME Generic set CMAKE_SYSTEM_PROCESSOR i686 set CMAKE_C_COMPILER gcc set CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY link yes
stdout:
-- Check for working C compiler: gcc - skipped
-- host: Windows, target: Generic i686
-- cross-compiling: TRUE, executable suffix: ''
-- tools: ar objcopy size
===
stdin: host Windows AMD64 set CMAKE_SYSTEM_NAME Generic set CMAKE_SYSTEM_PROCESSOR arm set CMAKE_C_COMPILER arm-none-eabi-gcc link no
stdout:
CMake Error: the C compiler "arm-none-eabi-gcc" is not able to compile a simple test program.
-- Configuring incomplete, errors occurred!
===
stdin: host Linux x86_64 set CMAKE_SYSTEM_NAME Linux set CMAKE_SYSTEM_PROCESSOR aarch64 set CMAKE_C_COMPILER aarch64-linux-gnu-gcc link yes
stdout:
-- Check for working C compiler: aarch64-linux-gnu-gcc - works
-- host: Linux, target: Linux aarch64
-- cross-compiling: TRUE, executable suffix: ''
-- tools: aarch64-linux-gnu-ar aarch64-linux-gnu-objcopy aarch64-linux-gnu-size
---hint
Запомните, был ли задан `CMAKE_SYSTEM_NAME`: от этого зависят и цель, и `CMAKE_CROSSCOMPILING`. Приставку инструментов печатает `%.*s` — первые `len − 3` знаков имени компилятора. Второй тест повторяет опыт урока с MinGW.
````

````task
id: tool-ex-2-10
title: Упражнение T2-10. Образ для флеш-памяти
---
Модель `objcopy -O binary`: из участков памяти, которые компоновщик разложил по адресам, собрать один сплошной образ — от наименьшего адреса до конца самого старшего участка. Промежутки между участками заполняются байтом заполнения.

Вход: `fill XX` (байт заполнения в шестнадцатеричном виде, по умолчанию `00`), затем участки `АДРЕС БАЙТЫ`: адрес — шестнадцатеричный, байты — строка шестнадцатеричных цифр, по две на байт (`DEADBEEF` — 4 байта). Участки идут в любом порядке и не пересекаются.

Напечатайте `start 0xАДРЕС size N` (адрес — 8 цифр, заглавными) и дамп образа по 16 байт в строке: `АДРЕС: XX XX …` (адрес строки — 8 цифр, байты — заглавными через пробел).
---starter
#include <stdio.h>
#include <string.h>

#define MAX_IMAGE 256
#define MAX_SECTIONS 8

struct section {
    unsigned long addr;
    unsigned char bytes[64];
    int size;
};

static struct section sections[MAX_SECTIONS];
static int nsections;

/* Value of one hexadecimal digit, or -1. */
static int hex_digit(char c)
{
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    if (c >= 'a' && c <= 'f') {
        return c - 'a' + 10;
    }
    if (c >= 'A' && c <= 'F') {
        return c - 'A' + 10;
    }
    return -1;
}

int main(void)
{
    char tok[16], data[160];
    unsigned fill = 0;

    while (scanf("%15s", tok) == 1) {
        if (strcmp(tok, "fill") == 0) {
            if (scanf("%x", &fill) != 1) {
                return 1;
            }
        } else if (nsections < MAX_SECTIONS && scanf("%159s", data) == 1) {
            (void)data;
        }
    }
    (void)hex_digit;
    printf("start 0x00000000 size 0\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_IMAGE 256
#define MAX_SECTIONS 8

struct section {
    unsigned long addr;
    unsigned char bytes[64];
    int size;
};

static struct section sections[MAX_SECTIONS];
static int nsections;

/* Value of one hexadecimal digit, or -1. */
static int hex_digit(char c)
{
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    if (c >= 'a' && c <= 'f') {
        return c - 'a' + 10;
    }
    if (c >= 'A' && c <= 'F') {
        return c - 'A' + 10;
    }
    return -1;
}

int main(void)
{
    char tok[16], data[160];
    unsigned fill = 0;
    unsigned char image[MAX_IMAGE];
    unsigned long start = 0, end = 0, size;
    int i, k;

    while (scanf("%15s", tok) == 1) {
        if (strcmp(tok, "fill") == 0) {
            if (scanf("%x", &fill) != 1) {
                return 1;
            }
        } else if (nsections < MAX_SECTIONS && scanf("%159s", data) == 1) {
            struct section *s = &sections[nsections++];
            size_t n = strlen(data);

            sscanf(tok, "%lx", &s->addr);
            for (k = 0; (size_t)(2 * k + 1) < n && k < (int)sizeof s->bytes; k++) {
                s->bytes[k] = (unsigned char)(hex_digit(data[2 * k]) * 16 + hex_digit(data[2 * k + 1]));
            }
            s->size = k;
        }
    }
    if (nsections == 0) {
        printf("start 0x00000000 size 0\n");
        return 0;
    }
    start = sections[0].addr;
    for (i = 0; i < nsections; i++) {
        unsigned long last = sections[i].addr + (unsigned long)sections[i].size;

        if (sections[i].addr < start) {
            start = sections[i].addr;
        }
        if (last > end) {
            end = last;
        }
    }
    size = end - start;
    if (size > MAX_IMAGE) {
        printf("image too large\n");
        return 0;
    }
    memset(image, (int)fill, sizeof image);
    for (i = 0; i < nsections; i++) {
        memcpy(image + (sections[i].addr - start), sections[i].bytes, (size_t)sections[i].size);
    }
    printf("start 0x%08lX size %lu\n", start, size);
    for (k = 0; (unsigned long)k < size; k++) {
        if (k % 16 == 0) {
            printf("%s%08lX:", k == 0 ? "" : "\n", start + (unsigned long)k);
        }
        printf(" %02X", image[k]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: 08000000 00500020C1010008 08000010 DEADBEEF
stdout:
start 0x08000000 size 20
08000000: 00 50 00 20 C1 01 00 08 00 00 00 00 00 00 00 00
08000010: DE AD BE EF
===
stdin: fill FF 08000020 0102 08000000 AABBCCDD
stdout:
start 0x08000000 size 34
08000000: AA BB CC DD FF FF FF FF FF FF FF FF FF FF FF FF
08000010: FF FF FF FF FF FF FF FF FF FF FF FF FF FF FF FF
08000020: 01 02
===
stdin: 20000000 0A0B0C
stdout:
start 0x20000000 size 3
20000000: 0A 0B 0C
---hint
Найдите наименьший адрес начала и наибольший адрес конца (`адрес + размер`), заполните массив образа байтом заполнения (`memset`) и скопируйте каждый участок на место `адрес − начало`. Байт из двух цифр — `цифра1 * 16 + цифра2`.
````
