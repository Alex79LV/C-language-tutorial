---
id: tool-2-3
title: Переменные, кэш и типы сборки
summary: Язык CMake — set, ${}, списки, if, foreach, message; режим сценария cmake -P; переменные кэша, -D, option и почему значение «залипает»; cmake -L, -U, --fresh; типы сборки Debug, Release, RelWithDebInfo, MinSizeRel и их ключи; пустой тип сборки; стандарт C — CMAKE_C_STANDARD и расширения GNU.
sources: Scott C. «Professional CMake: A Practical Guide», 21-е изд. (2025), гл. 6 «Variables», гл. 7 «Flow Control», гл. 15 «Build Type», гл. 16.6 «Compiler And Linker Variables»; документация CMake 4.4 (cmake-language(7), set, option, CMAKE_BUILD_TYPE, CMAKE_C_STANDARD)
---

`CMakeLists.txt` — программа на собственном языке CMake. Он маленький и странный: всё в нём — строки.

## Язык на примерах

Язык удобно пробовать без проекта: `cmake -P файл.cmake` выполняет **сценарий** — команды по порядку, без компилятора и каталога сборки.

```text
set(name "stack")
set(version 1.2)
message("name = ${name}, version = ${version}")

set(sources main.c stack.c queue.c)       # a list: "main.c;stack.c;queue.c"
message("sources = ${sources}")
list(LENGTH sources count)
list(APPEND sources log.c)
message("count was ${count}, now: ${sources}")

foreach(file IN LISTS sources)
    message("  file: ${file}")
endforeach()

if(version VERSION_GREATER_EQUAL 1.0 AND NOT name STREQUAL "")
    message("release ${name} ${version}")
endif()

set(empty "")
if(empty)
    message("empty is true")
else()
    message("empty is false")
endif()
message("undefined = [${no_such_variable}]")
```

```text
$ cmake -P vars.cmake
name = stack, version = 1.2
sources = main.c;stack.c;queue.c
count was 3, now: main.c;stack.c;queue.c;log.c
  file: main.c
  file: stack.c
  file: queue.c
  file: log.c
release stack 1.2
empty is false
undefined = []
```

Что здесь важно:

- `set(имя значение)` — присвоить, `${имя}` — подставить значение. Числа — тоже строки.
- **Список** — строка, где элементы разделены `;`. `set(x a b c)` даёт `a;b;c`; команды `list(LENGTH …)`, `list(APPEND …)` работают с такими строками.
- Необъявленная переменная — **пустая строка**, без ошибки. Опечатка в имени переменной молча превращается в пустое место; это частая причина «CMake не видит мой файл».
- `if` понимает строки по-своему: ложны `""`, `0`, `OFF`, `NO`, `FALSE`, `N`, `IGNORE`, `NOTFOUND` и всё, что кончается на `-NOTFOUND`; `ON`, `YES`, `TRUE`, `Y` и ненулевые числа — истинны. Для сравнений — `STREQUAL`, `EQUAL` (числа), `VERSION_LESS`/`VERSION_GREATER_EQUAL` (версии), `AND`, `OR`, `NOT`.
- `message("…")` печатает в процессе настройки; `message(STATUS "…")` — с префиксом `-- `, как служебные строки CMake; `message(FATAL_ERROR "…")` — остановить настройку с ошибкой.

## Переменные кэша и -D

Обычная переменная живёт, пока выполняется `CMakeLists.txt`. Переменная **кэша** записывается в `CMakeCache.txt` и сохраняется между запусками — так пользователь настраивает проект, не трогая файлы. Добавим в проект стека настройки:

```text
cmake_minimum_required(VERSION 3.20)
project(Stack VERSION 1.2 LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

option(STACK_LOGGING "Print every push" OFF)
set(STACK_CAPACITY 100 CACHE STRING "Maximum number of items")
message(STATUS "Stack ${PROJECT_VERSION}: capacity ${STACK_CAPACITY}, logging ${STACK_LOGGING}, build type '${CMAKE_BUILD_TYPE}'")

add_library(stack STATIC src/stack.c)
target_include_directories(stack PUBLIC include)
target_compile_definitions(stack PUBLIC STACK_CAPACITY=${STACK_CAPACITY})
if(STACK_LOGGING)
    target_compile_definitions(stack PRIVATE STACK_DEBUG)
endif()
target_compile_options(stack PRIVATE -Wall -Wextra)

add_executable(program app/main.c)
target_link_libraries(program PRIVATE stack)
```

- `option(ИМЯ "описание" значение)` — переключатель `ON`/`OFF` в кэше.
- `set(ИМЯ значение CACHE ТИП "описание")` — переменная кэша с типом `STRING`, `BOOL`, `PATH`, `FILEPATH`.
- `-DИМЯ=значение` в команде `cmake` задаёт переменную кэша снаружи.

```text
$ cmake -S . -B build -G "MinGW Makefiles"
-- Stack 1.2: capacity 100, logging OFF, build type ''
$ cmake -S . -B build -DSTACK_LOGGING=ON -DSTACK_CAPACITY=8
-- Stack 1.2: capacity 8, logging ON, build type ''
$ cmake -S . -B build
-- Stack 1.2: capacity 8, logging ON, build type ''
$ cmake -L build
-- Cache values
CMAKE_BUILD_TYPE:STRING=
CMAKE_GNUtoMS:BOOL=OFF
CMAKE_INSTALL_PREFIX:PATH=C:/Program Files (x86)/Stack
STACK_CAPACITY:STRING=8
STACK_LOGGING:BOOL=ON
```

Третий запуск — без `-D`, а значения прежние: они **залипли** в кэше. Это и удобно (не нужно повторять ключи), и коварно:

- `set(… CACHE …)` и `option` задают значение, **только если** его ещё нет в кэше. Поменяли значение по умолчанию в `CMakeLists.txt` — в старом каталоге сборки ничего не изменится.
- Обычная переменная с тем же именем **закрывает** переменную кэша: `${ИМЯ}` даёт обычную.
- `set(ИМЯ значение CACHE ТИП "…" FORCE)` перезаписывает кэш всегда — но тогда пользователь уже не может задать своё значение через `-D`. Использовать редко.

Убрать значение из кэша — `cmake -U ИМЯ build`; начать настройку с чистого кэша — `cmake --fresh -S . -B build` или удалить каталог сборки. `cmake -L` печатает переменные кэша (с `-LH` — вместе с описаниями), `ccmake` и `cmake-gui` позволяют править их в окне.

Ключи стали другими — это видно у компилятора:

```text
$ cmake --build build --verbose
...\gcc.exe -DSTACK_CAPACITY=8 -DSTACK_DEBUG @CMakeFiles\stack.dir\includes_C.rsp -std=c11 -Wall -Wextra -MD … -c C:\work\vars\src\stack.c
```

## Типы сборки

Для make и Ninja тип сборки задают при настройке переменной `CMAKE_BUILD_TYPE`. Встроенных четыре; вот ключи, которые CMake 4.4 даёт gcc (из `CMakeCache.txt`), и размер `program.exe` из этого урока:

| Тип | Ключи (`CMAKE_C_FLAGS_<ТИП>`) | Для чего | Размер |
|---|---|---|---|
| `Debug` | `-g` | отладка в gdb | 92 599 |
| `Release` | `-O3 -DNDEBUG` | выпуск: максимум скорости | 89 807 |
| `RelWithDebInfo` | `-O2 -g -DNDEBUG` | выпуск с отладочной информацией | 93 297 |
| `MinSizeRel` | `-Os -DNDEBUG` | выпуск: минимум размера (микроконтроллеры) | 90 319 |

```text
$ cmake -S . -B build-release -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release
$ cmake --build build-release --verbose
...\gcc.exe -DSTACK_CAPACITY=100 @CMakeFiles\program.dir\includes_C.rsp -O3 -DNDEBUG -std=c11 -MD … -c C:\work\vars\app\main.c
```

`-DNDEBUG` выключает `assert` (урок о `assert`): в выпускных сборках проверки исчезают. Каждый тип собирают в своём каталоге — `build-debug`, `build-release` — и переключаются между ними без пересборки.

> [!WARNING]
> **Пустой тип сборки.** Если `CMAKE_BUILD_TYPE` не задан (как в начале урока), CMake не добавляет **никаких** ключей: нет ни `-O`, ни `-g`. Программа собрана без оптимизации и без отладочной информации — плохо и для работы, и для отладчика. Задавайте тип всегда; в проекте можно поставить значение по умолчанию: `if(NOT CMAKE_BUILD_TYPE) set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE) endif()`.

Генераторы Visual Studio и `Ninja Multi-Config` собирают **все** типы в одном каталоге; тогда тип выбирают не при настройке, а при сборке: `cmake --build build --config Release`. `CMAKE_BUILD_TYPE` им не нужен.

## Стандарт C

```text
set(CMAKE_C_STANDARD 11)          # C11
set(CMAKE_C_STANDARD_REQUIRED ON) # stop if the compiler cannot do C11
set(CMAKE_C_EXTENSIONS OFF)       # -std=c11, not -std=gnu11
```

Без `CMAKE_C_EXTENSIONS OFF` CMake выбирает диалект с расширениями GNU (`-std=gnu11`): код с расширениями gcc соберётся, а на другом компиляторе — нет. Стандарт можно задать и одной цели: `target_compile_features(stack PUBLIC c_std_11)` — тогда требование передаётся тем, кто использует библиотеку.

```quiz
? Чему равно `${no_such_variable}`, если такой переменной нет?
+ пустой строке, без ошибки
- ошибке Unknown variable
- строке NOTFOUND
> Опечатка в имени переменной молча даёт пустое место.

? Что хранит `set(sources a b c)`?
= a;b;c
> Список — строка с разделителем `;`.

? После `cmake -DSTACK_CAPACITY=8` в `CMakeLists.txt` поменяли `set(STACK_CAPACITY 100 CACHE STRING "…")` на 200. Какое значение будет после следующей настройки в том же каталоге?
+ 8: значение уже в кэше, а set(… CACHE) не меняет существующее
- 200
- 100
> Помогают `-U STACK_CAPACITY`, `--fresh` или новый каталог сборки.

? Какие ключи добавит CMake к gcc, если `CMAKE_BUILD_TYPE` не задан?
+ никаких: ни -O, ни -g
- -O2 -g
- -O3 -DNDEBUG
> Тип сборки стоит задавать всегда.

? Что делает `set(CMAKE_C_EXTENSIONS OFF)` при стандарте 11?
+ CMake передаёт -std=c11 вместо -std=gnu11
- выключает все предупреждения
- запрещает расширение .c
```

## Упражнения

````task
id: tool-ex-2-5
title: Упражнение T2-5. Кэш между запусками
---
Модель обычных переменных и кэша. Вход — команды, разделённые словом `run` (новый запуск `cmake`; первый запуск начинается сам):

- `-D ИМЯ=ЗНАЧЕНИЕ` — ключ командной строки: записать в кэш, заменив прежнее;
- `set ИМЯ ЗНАЧЕНИЕ` — обычная переменная;
- `unset ИМЯ` — убрать обычную переменную;
- `cache ИМЯ ЗНАЧЕНИЕ` и `option ИМЯ ЗНАЧЕНИЕ` — записать в кэш, **только если** такого имени в кэше нет;
- `force ИМЯ ЗНАЧЕНИЕ` — записать в кэш всегда (`CACHE … FORCE`);
- `print ИМЯ` — напечатать `ИМЯ = значение`: обычная переменная, если она есть, иначе значение из кэша, иначе пусто.

Обычные переменные живут только в своём запуске, кэш — всё время. В конце напечатайте `cache:` и содержимое кэша в порядке появления имён, по строке `ИМЯ=ЗНАЧЕНИЕ` (как `cmake -L`). Значения — без пробелов.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_VARS 16

struct var {
    char name[24];
    char value[24];
    int defined;
};

static struct var normal[MAX_VARS];   /* variables of the current run */
static struct var cache[MAX_VARS];    /* CMakeCache.txt */

/* Finds name in table, adding an undefined entry if needed. */
static struct var *lookup(struct var *table, const char *name)
{
    int i;

    for (i = 0; i < MAX_VARS && table[i].name[0] != '\0'; i++) {
        if (strcmp(table[i].name, name) == 0) {
            return &table[i];
        }
    }
    if (i == MAX_VARS) {
        return &table[MAX_VARS - 1];
    }
    snprintf(table[i].name, sizeof table[i].name, "%s", name);
    return &table[i];
}

int main(void)
{
    char cmd[16], name[24], value[24];

    while (scanf("%15s", cmd) == 1) {
        (void)name;
        (void)value;
    }
    printf("cache:\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_VARS 16

struct var {
    char name[24];
    char value[24];
    int defined;
};

static struct var normal[MAX_VARS];   /* variables of the current run */
static struct var cache[MAX_VARS];    /* CMakeCache.txt */

/* Finds name in table, adding an undefined entry if needed. */
static struct var *lookup(struct var *table, const char *name)
{
    int i;

    for (i = 0; i < MAX_VARS && table[i].name[0] != '\0'; i++) {
        if (strcmp(table[i].name, name) == 0) {
            return &table[i];
        }
    }
    if (i == MAX_VARS) {
        return &table[MAX_VARS - 1];
    }
    snprintf(table[i].name, sizeof table[i].name, "%s", name);
    return &table[i];
}

static void assign(struct var *v, const char *value)
{
    snprintf(v->value, sizeof v->value, "%s", value);
    v->defined = 1;
}

int main(void)
{
    char cmd[16], name[24], value[24], arg[48];
    int i;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "run") == 0) {
            memset(normal, 0, sizeof normal);          /* a new cmake process */
        } else if (strcmp(cmd, "-D") == 0 && scanf("%47s", arg) == 1) {
            char *eq = strchr(arg, '=');

            if (eq != NULL) {
                *eq = '\0';
                assign(lookup(cache, arg), eq + 1);
            }
        } else if (strcmp(cmd, "unset") == 0 && scanf("%23s", name) == 1) {
            lookup(normal, name)->defined = 0;
        } else if (strcmp(cmd, "print") == 0 && scanf("%23s", name) == 1) {
            struct var *n = lookup(normal, name);
            struct var *c = lookup(cache, name);

            printf("%s = %s\n", name, n->defined ? n->value : c->defined ? c->value : "");
        } else if (scanf("%23s %23s", name, value) == 2) {
            if (strcmp(cmd, "set") == 0) {
                assign(lookup(normal, name), value);
            } else if (strcmp(cmd, "force") == 0) {
                assign(lookup(cache, name), value);
            } else if (strcmp(cmd, "cache") == 0 || strcmp(cmd, "option") == 0) {
                struct var *c = lookup(cache, name);

                if (!c->defined) {
                    assign(c, value);
                }
            }
        }
    }
    printf("cache:\n");
    for (i = 0; i < MAX_VARS && cache[i].name[0] != '\0'; i++) {
        if (cache[i].defined) {
            printf("%s=%s\n", cache[i].name, cache[i].value);
        }
    }
    return 0;
}
---tests
stdin: option LOGGING OFF cache CAP 100 print CAP run -D CAP=8 -D LOGGING=ON option LOGGING OFF cache CAP 100 print CAP print LOGGING run option LOGGING OFF cache CAP 200 print CAP
stdout:
CAP = 100
CAP = 8
LOGGING = ON
CAP = 8
cache:
LOGGING=ON
CAP=8
===
stdin: cache MODE fast set MODE slow print MODE unset MODE print MODE run print MODE force MODE safe print MODE -D MODE=user run force MODE safe print MODE
stdout:
MODE = slow
MODE = fast
MODE = fast
MODE = safe
MODE = safe
cache:
MODE=safe
===
stdin: print NOTHING set A 1 run print A
stdout:
NOTHING =
A =
cache:
---hint
Две таблицы: обычные переменные (очищаются на `run`) и кэш (не очищается). `print` смотрит сначала в обычные, потом в кэш. Первый тест повторяет листинг урока: после `-D` значения залипают.
````

````task
id: tool-ex-2-6
title: Упражнение T2-6. Строка вызова gcc
---
Соберите команду, которой CMake компилирует файл, в том порядке, что в листингах урока. Вход — пары `ключ значение`:

- `type ТИП` — `CMAKE_BUILD_TYPE` (`Debug`, `Release`, `RelWithDebInfo`, `MinSizeRel` в любом регистре букв; другое или `-` — без ключей);
- `std ЧИСЛО` — `CMAKE_C_STANDARD` (`-` — не задан), `ext ON|OFF` — `CMAKE_C_EXTENSIONS` (по умолчанию `ON`);
- `def МАКРОС`, `inc КАТАЛОГ`, `opt КЛЮЧ` — по одному на пару, может быть несколько;
- `file ФАЙЛ` — что компилировать.

Порядок: `gcc`, все `-DМАКРОС`, все `-IКАТАЛОГ`, ключи типа сборки, `-std=c11` или `-std=gnu11` (если стандарт задан), ключи `opt`, `-c ФАЙЛ` — через один пробел. Ключи типов: `Debug` — `-g`, `Release` — `-O3 -DNDEBUG`, `RelWithDebInfo` — `-O2 -g -DNDEBUG`, `MinSizeRel` — `-Os -DNDEBUG`. Ключи `-MD …` для зависимостей не печатайте.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void)
{
    char key[8], value[48];

    while (scanf("%7s %47s", key, value) == 2) {
    }
    printf("gcc\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAX_ITEMS 8

/* Flags of a build type, like CMAKE_C_FLAGS_<CONFIG>; the name is compared without case. */
static const char *config_flags(const char *type)
{
    static const char *const table[][2] = {
        { "DEBUG", "-g" },
        { "RELEASE", "-O3 -DNDEBUG" },
        { "RELWITHDEBINFO", "-O2 -g -DNDEBUG" },
        { "MINSIZEREL", "-Os -DNDEBUG" },
    };
    char upper[32];
    size_t i;

    for (i = 0; type[i] != '\0' && i < sizeof upper - 1; i++) {
        upper[i] = (char)toupper((unsigned char)type[i]);
    }
    upper[i] = '\0';
    for (i = 0; i < sizeof table / sizeof table[0]; i++) {
        if (strcmp(table[i][0], upper) == 0) {
            return table[i][1];
        }
    }
    return "";
}

int main(void)
{
    char key[8], value[48];
    char defs[MAX_ITEMS][48], incs[MAX_ITEMS][48], opts[MAX_ITEMS][48];
    int ndefs = 0, nincs = 0, nopts = 0, i;
    char type[32] = "-", std[8] = "-", file[48] = "";
    int extensions = 1;
    const char *flags;

    while (scanf("%7s %47s", key, value) == 2) {
        if (strcmp(key, "type") == 0) {
            snprintf(type, sizeof type, "%s", value);
        } else if (strcmp(key, "std") == 0) {
            snprintf(std, sizeof std, "%s", value);
        } else if (strcmp(key, "ext") == 0) {
            extensions = strcmp(value, "OFF") != 0;
        } else if (strcmp(key, "def") == 0 && ndefs < MAX_ITEMS) {
            snprintf(defs[ndefs++], sizeof defs[0], "%s", value);
        } else if (strcmp(key, "inc") == 0 && nincs < MAX_ITEMS) {
            snprintf(incs[nincs++], sizeof incs[0], "%s", value);
        } else if (strcmp(key, "opt") == 0 && nopts < MAX_ITEMS) {
            snprintf(opts[nopts++], sizeof opts[0], "%s", value);
        } else if (strcmp(key, "file") == 0) {
            snprintf(file, sizeof file, "%s", value);
        }
    }
    printf("gcc");
    for (i = 0; i < ndefs; i++) {
        printf(" -D%s", defs[i]);
    }
    for (i = 0; i < nincs; i++) {
        printf(" -I%s", incs[i]);
    }
    flags = config_flags(type);
    if (flags[0] != '\0') {
        printf(" %s", flags);
    }
    if (strcmp(std, "-") != 0) {
        printf(" -std=%s%s", extensions ? "gnu" : "c", std);
    }
    for (i = 0; i < nopts; i++) {
        printf(" %s", opts[i]);
    }
    printf(" -c %s\n", file);
    return 0;
}
---tests
stdin: type Release std 11 ext OFF def STACK_CAPACITY=100 inc include file app/main.c
stdout:
gcc -DSTACK_CAPACITY=100 -Iinclude -O3 -DNDEBUG -std=c11 -c app/main.c
===
stdin: type - std 11 ext OFF def STACK_CAPACITY=8 def STACK_DEBUG inc include opt -Wall opt -Wextra file src/stack.c
stdout:
gcc -DSTACK_CAPACITY=8 -DSTACK_DEBUG -Iinclude -std=c11 -Wall -Wextra -c src/stack.c
===
stdin: type relwithdebinfo std 99 file x.c
stdout:
gcc -O2 -g -DNDEBUG -std=gnu99 -c x.c
===
stdin: type Profile std - opt -pg file y.c
stdout:
gcc -pg -c y.c
---hint
Ключи типа сборки удобно держать в таблице, а имя типа перед сравнением перевести в верхний регистр (`toupper`) — так поступает и CMake. Первые два теста повторяют листинги урока (без ключей `-MD` и без файла ответов с `-I`).
````
