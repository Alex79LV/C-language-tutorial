---
id: tool-2-1
title: Первый CMakeLists.txt
summary: Зачем CMake; сборка вне исходников; cmake_minimum_required, project, add_executable; настройка (-S, -B, -G) и сборка (cmake --build); что лежит в каталоге сборки; зависимости от заголовков без единой строки; --verbose; кэш CMakeCache.txt; сообщения Unknown CMake command и Cannot find source file.
sources: Scott C. «Professional CMake: A Practical Guide», 21-е изд. (2025), гл. 1 «Introduction», гл. 2 «Setting Up A Project», гл. 3 «A Minimal Project», гл. 4.1 «Executables»; документация CMake 4.4 (cmake(1), cmake-generators(7))
---

В части 1 `Makefile` писали руками: правило на каждый объектный файл, `-MMD -MP` для заголовков, `.exe` для Windows. Это работает, но `Makefile` годится только для make и только для той оболочки, где его проверили. Проект, который собирают и в Windows, и в Linux, и в Visual Studio, и для микроконтроллера, описывают на уровень выше — в **CMake**.

## Что делает CMake

CMake сам **не компилирует**. Он читает описание проекта `CMakeLists.txt` и **генерирует** файлы для настоящего инструмента сборки: `Makefile` для make, `build.ninja` для Ninja, проект для Visual Studio или Xcode. Отсюда два этапа:

| Этап | Команда | Что происходит |
|---|---|---|
| настройка (*configure* и *generate*) | `cmake -S . -B build` | найти компилятор, проверить его, прочитать `CMakeLists.txt`, записать `Makefile` |
| сборка (*build*) | `cmake --build build` | запустить make (или другой инструмент) в каталоге `build` |

Настройку повторяют редко — при первом запуске и после правки `CMakeLists.txt` (тогда CMake перезапускается сам). Сборку — после каждой правки кода.

## Сборка вне исходников

CMake кладёт все свои файлы в **отдельный каталог сборки** — обычно `build` рядом с исходниками (*out-of-source build*). Исходники остаются чистыми; начать с нуля — значит удалить `build`; рядом можно держать несколько сборок: `build-debug`, `build-release`, сборку для другой платы.

Можно запустить CMake и прямо в папке с исходниками (*in-source build*), но тогда служебные файлы перемешаются с кодом, и их трудно убрать. Так не делают.

## Минимальный проект

Тот же стек из трёх файлов, что в части 1: `main.c`, `stack.c`, `stack.h`. Рядом — `CMakeLists.txt`:

```text
cmake_minimum_required(VERSION 3.20)
project(Stack VERSION 1.0 LANGUAGES C)

add_executable(program main.c stack.c)
```

- `cmake_minimum_required(VERSION 3.20)` — **первая** строка любого проекта: с какой версией CMake проект проверен. Более старый CMake откажется работать, а более новый будет вести себя так, как вёл себя 3.20 (так новые версии не ломают старые проекты).
- `project(Stack VERSION 1.0 LANGUAGES C)` — имя проекта, его версия и языки. Без `LANGUAGES C` CMake искал бы ещё и компилятор C++.
- `add_executable(program main.c stack.c)` — **цель** (*target*): программа `program` из двух исходников. Заголовки перечислять не нужно — зависимости от них CMake найдёт сам.

Команды CMake записываются как `имя(аргументы)`, аргументы разделяются пробелами или переводами строк, `#` начинает комментарий. Имена команд **не зависят от регистра** (`ADD_EXECUTABLE` тоже работает, так писали в старых проектах), а имена переменных и аргументы — зависят.

## Настройка и сборка

Пути в листингах этого урока сокращены до `C:/work`; всё остальное — настоящий вывод CMake 4.4 с MinGW gcc 6.3.

```text
$ cmake -S . -B build -G "MinGW Makefiles"
-- The C compiler identification is GNU 6.3.0
-- Detecting C compiler ABI info
-- Detecting C compiler ABI info - done
-- Check for working C compiler: C:/projects/_projects_claude/CLANG/C/MinGW/bin/gcc.exe - skipped
-- Detecting C compile features
-- Detecting C compile features - done
-- Configuring done (4.9s)
-- Generating done (0.1s)
-- Build files have been written to: C:/work/stack/build
```

- `-S .` — где исходники (каталог с `CMakeLists.txt`), `-B build` — где собирать (создаётся сам).
- `-G "MinGW Makefiles"` — **генератор**: для чего писать файлы. Список — `cmake --help`. Без `-G` в Windows CMake выбирает Visual Studio, если она установлена; в Linux — `Unix Makefiles`. Генератор выбирают один раз, при первой настройке.
- CMake сам нашёл `gcc` в `PATH`, узнал его версию и проверил, что он работает. Первая настройка небыстрая (почти 5 секунд), следующие — доли секунды: результаты проверок запоминаются.

```text
$ ls build
CMakeCache.txt
CMakeFiles
Makefile
cmake_install.cmake
$ cmake --build build
[ 33%] Building C object CMakeFiles/program.dir/main.c.obj
[ 66%] Building C object CMakeFiles/program.dir/stack.c.obj
[100%] Linking C executable program.exe
[100%] Built target program
$ build/program.exe
top 3, 2 left
```

`cmake --build build` сам запускает нужный инструмент — здесь `mingw32-make`; можно было бы и `cd build && mingw32-make`, но команда `cmake --build` одна для любого генератора. Объектные файлы лежат в `build/CMakeFiles/program.dir/`, программа — в `build/`. Суффикс `.exe` CMake добавил сам: в Windows цель `program` даёт файл `program.exe` (ловушка из урока [Первый Makefile](#/l/tool-1-4) здесь не возникает).

Полезные варианты: `cmake --build build -j 4` — собирать в 4 потока, `cmake --build build --target clean` — удалить собранное, `cmake --build build --clean-first` — пересобрать всё.

## Изменения и заголовки

```text
$ cmake --build build
[100%] Built target program
$ touch stack.h
$ cmake --build build
[ 33%] Building C object CMakeFiles/program.dir/main.c.obj
[ 66%] Building C object CMakeFiles/program.dir/stack.c.obj
[100%] Linking C executable program.exe
[100%] Built target program
```

Ничего не менялось — ничего и не собирается. Изменился заголовок — пересобрались оба файла, которые его включают, хотя в `CMakeLists.txt` о `stack.h` нет ни слова. Как это получилось, видно в подробном выводе.

## Что на самом деле запускается

`--verbose` (или `-v`) печатает каждую команду. Вывод длинный; вот главное (после `touch main.c`):

```text
$ cmake --build build --verbose
...
[ 33%] Building C object CMakeFiles/program.dir/main.c.obj
C:\projects\_projects_claude\CLANG\C\MinGW\bin\gcc.exe    -MD -MT CMakeFiles/program.dir/main.c.obj -MF CMakeFiles\program.dir\main.c.obj.d -o CMakeFiles\program.dir\main.c.obj -c C:\work\stack\main.c
[ 66%] Linking C executable program.exe
...
C:\projects\_projects_claude\CLANG\C\MinGW\bin\gcc.exe -Wl,--whole-archive CMakeFiles\program.dir/objects.a -Wl,--no-whole-archive -o program.exe -Wl,--out-implib,libprogram.dll.a -Wl,--major-image-version,0,--minor-image-version,0 @CMakeFiles\program.dir\linkLibs.rsp
[100%] Built target program
```

- `-MD -MT … -MF main.c.obj.d` — тот же приём, что `-MMD` в уроке [Шаблонные правила](#/l/tool-1-5): gcc при компиляции записывает в файл `.d`, какие заголовки он прочитал, и при следующей сборке CMake их проверяет. Вот почему `stack.h` не нужно перечислять.
- Компоновщику объектные файлы передаются через временную библиотеку `objects.a`, а списки ключей — через файлы ответов `@….rsp`: так в Windows обходится ограничение на длину командной строки.
- `--verbose` — первое, что включают, когда сборка ведёт себя странно: видно, с какими ключами на самом деле вызывается компилятор.

## Кэш

В `build/CMakeCache.txt` CMake записывает всё, что узнал при первой настройке, и значения, заданные пользователем:

```text
CMAKE_BUILD_TYPE:STRING=
CMAKE_C_COMPILER:FILEPATH=C:/projects/_projects_claude/CLANG/C/MinGW/bin/gcc.exe
CMAKE_INSTALL_PREFIX:PATH=C:/Program Files (x86)/Stack
CMAKE_MAKE_PROGRAM:FILEPATH=C:/projects/_projects_claude/CLANG/C/MinGW/bin/mingw32-make.exe
CMAKE_PROJECT_NAME:STATIC=Stack
```

Строка — `ИМЯ:ТИП=значение`. Компилятор выбирается **один раз**: если потом поставить другой gcc, старая сборка продолжит вызывать прежний. Чтобы сменить компилятор или генератор, удаляют каталог сборки (или хотя бы `CMakeCache.txt`) и настраивают заново. О кэше и о том, как через него настраивать проект, — урок [Переменные, кэш и типы сборки](#/l/tool-2-3).

## Сообщения CMake

Опечатка в имени команды:

```text
$ cmake -S . -B build -G "MinGW Makefiles"
...
CMake Error at CMakeLists.txt:4 (add_executabel):
  Unknown CMake command "add_executabel".


-- Configuring incomplete, errors occurred!
```

Ошибка показывает файл, строку и команду. Make при этом не запускается: `Makefile` не записан.

Опечатка в имени исходника обнаруживается тоже при настройке, ещё до компиляции:

```text
CMake Error at CMakeLists.txt:4 (add_executable):
  Cannot find source file:

    stak.c
...
CMake Generate step failed.  Build files cannot be regenerated correctly.
```

```quiz
? Что делает команда `cmake -S . -B build`?
+ читает CMakeLists.txt и записывает в build файлы для инструмента сборки (например, Makefile)
- компилирует программу
- устанавливает программу в систему
> Компилирует `cmake --build build`, вызывая make или другой инструмент.

? Зачем собирать вне исходников, в отдельном каталоге?
+ исходники остаются чистыми, а начать заново можно, просто удалив каталог сборки
- иначе CMake не найдёт компилятор
- так быстрее компилирует gcc
> Можно держать рядом несколько сборок: отладочную, выпускную, для другой платы.

? Почему в `add_executable` не перечисляют заголовки, а правка `stack.h` всё равно вызывает пересборку?
+ gcc с ключами -MD записывает список прочитанных заголовков в файлы .d, а CMake их проверяет
- CMake сам читает все .h в каталоге
- make по умолчанию пересобирает всё
> Это тот же приём, что -MMD в части 1.

? Вы поставили новый gcc, а сборка в старом каталоге build всё ещё вызывает старый. Что сделать?
+ удалить каталог сборки (или CMakeCache.txt) и настроить проект заново
- запустить cmake --build build ещё раз
- поменять порядок команд в CMakeLists.txt
> Компилятор выбирается при первой настройке и хранится в кэше.

? Сработает ли `ADD_EXECUTABLE(program main.c)`?
+ да: имена команд не зависят от регистра
- нет: CMake различает регистр команд
> Имена переменных и аргументов регистр различают.
```

## Упражнения

````task
id: tool-ex-2-1
title: Упражнение T2-1. Журнал сборки
---
Повторите журнал, который печатает `cmake --build` при сборке с нуля. Вход — цели в порядке сборки: вид цели (`exe`, `static` или `shared`), имя и исходники, в конце `;`.

Каждый исходник — один шаг: `Building C object CMakeFiles/ИМЯ.dir/ИСХОДНИК.obj`. Компоновка цели — ещё один шаг: `Linking C executable ИМЯ.exe`, `Linking C static library libИМЯ.a` или `Linking C shared library libИМЯ.dll`. После компоновки — строка `Built target ИМЯ` с тем же процентом, что у компоновки.

Процент шага `k` из `N` (шагов — сумма исходников и компоновок всех целей) — `k * 100 / N` с отбрасыванием дробной части, в виде `[%3d%%]`: `[ 33%]`.

Чтение входа уже написано.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 8
#define MAX_SOURCES 8

struct target {
    char kind[8];                   /* exe, static or shared */
    char name[24];
    char sources[MAX_SOURCES][32];
    int nsources;
};

static struct target targets[MAX_TARGETS];
static int ntargets;

/* Reads "exe program main.c stack.c ; static stack src/stack.c ;". */
static void read_targets(void)
{
    char tok[32];
    struct target *t = NULL;

    while (scanf("%31s", tok) == 1) {
        if (strcmp(tok, ";") == 0) {
            t = NULL;
        } else if (t == NULL) {
            if (ntargets == MAX_TARGETS || scanf("%23s", targets[ntargets].name) != 1) {
                break;
            }
            t = &targets[ntargets++];
            snprintf(t->kind, sizeof t->kind, "%s", tok);
        } else if (t->nsources < MAX_SOURCES) {
            snprintf(t->sources[t->nsources++], sizeof t->sources[0], "%s", tok);
        }
    }
}

/* Prints the build log of all targets, like cmake --build after a fresh configure. */
static void print_log(void)
{
}

int main(void)
{
    read_targets();
    print_log();
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 8
#define MAX_SOURCES 8

struct target {
    char kind[8];                   /* exe, static or shared */
    char name[24];
    char sources[MAX_SOURCES][32];
    int nsources;
};

static struct target targets[MAX_TARGETS];
static int ntargets;

/* Reads "exe program main.c stack.c ; static stack src/stack.c ;". */
static void read_targets(void)
{
    char tok[32];
    struct target *t = NULL;

    while (scanf("%31s", tok) == 1) {
        if (strcmp(tok, ";") == 0) {
            t = NULL;
        } else if (t == NULL) {
            if (ntargets == MAX_TARGETS || scanf("%23s", targets[ntargets].name) != 1) {
                break;
            }
            t = &targets[ntargets++];
            snprintf(t->kind, sizeof t->kind, "%s", tok);
        } else if (t->nsources < MAX_SOURCES) {
            snprintf(t->sources[t->nsources++], sizeof t->sources[0], "%s", tok);
        }
    }
}

/* Prints the build log of all targets, like cmake --build after a fresh configure. */
static void print_log(void)
{
    int total = 0, step = 0;
    int i, j;

    for (i = 0; i < ntargets; i++) {
        total += targets[i].nsources + 1;       /* every source and the link step */
    }
    for (i = 0; i < ntargets; i++) {
        const struct target *t = &targets[i];
        int percent;

        for (j = 0; j < t->nsources; j++) {
            step++;
            printf("[%3d%%] Building C object CMakeFiles/%s.dir/%s.obj\n",
                   step * 100 / total, t->name, t->sources[j]);
        }
        step++;
        percent = step * 100 / total;
        if (strcmp(t->kind, "exe") == 0) {
            printf("[%3d%%] Linking C executable %s.exe\n", percent, t->name);
        } else if (strcmp(t->kind, "static") == 0) {
            printf("[%3d%%] Linking C static library lib%s.a\n", percent, t->name);
        } else {
            printf("[%3d%%] Linking C shared library lib%s.dll\n", percent, t->name);
        }
        printf("[%3d%%] Built target %s\n", percent, t->name);
    }
}

int main(void)
{
    read_targets();
    print_log();
    return 0;
}
---tests
stdin: exe program main.c stack.c ;
stdout:
[ 33%] Building C object CMakeFiles/program.dir/main.c.obj
[ 66%] Building C object CMakeFiles/program.dir/stack.c.obj
[100%] Linking C executable program.exe
[100%] Built target program
===
stdin: static stack src/stack.c ; exe program app/main.c ;
stdout:
[ 25%] Building C object CMakeFiles/stack.dir/src/stack.c.obj
[ 50%] Linking C static library libstack.a
[ 50%] Built target stack
[ 75%] Building C object CMakeFiles/program.dir/app/main.c.obj
[100%] Linking C executable program.exe
[100%] Built target program
===
stdin: static log log.c ; shared stack stack.c list.c ; exe app main.c ui.c ;
stdout:
[ 12%] Building C object CMakeFiles/log.dir/log.c.obj
[ 25%] Linking C static library liblog.a
[ 25%] Built target log
[ 37%] Building C object CMakeFiles/stack.dir/stack.c.obj
[ 50%] Building C object CMakeFiles/stack.dir/list.c.obj
[ 62%] Linking C shared library libstack.dll
[ 62%] Built target stack
[ 75%] Building C object CMakeFiles/app.dir/main.c.obj
[ 87%] Building C object CMakeFiles/app.dir/ui.c.obj
[100%] Linking C executable app.exe
[100%] Built target app
---hint
Сначала посчитайте все шаги: у каждой цели — по шагу на исходник и один на компоновку. Процент — целочисленное `step * 100 / total`, формат `%3d%%` даёт ширину 3 и знак процента. Первые два теста — настоящий вывод CMake 4.4 из урока и из урока о библиотеках.
````

````task
id: tool-ex-2-2
title: Упражнение T2-2. Неизвестная команда
---
Найдите в `CMakeLists.txt` первую неизвестную команду, как это делает CMake при настройке. Вход — текст файла.

Правила:

- команда начинается в начале строки (после пробелов) с имени из букв, цифр и `_`; имена команд не зависят от регистра;
- пустые строки и строки-комментарии (`#` первым непробельным знаком) пропускаются;
- аргументы команды могут занимать несколько строк — пока не закроются все скобки. Скобки внутри кавычек `"…"` и после `#` (комментарий до конца строки) не считаются. Строки внутри аргументов командами не являются.

Известные команды уже перечислены в `KNOWN`. Если встретилась неизвестная, напечатайте (имя — как написано в файле):

```text
CMake Error at CMakeLists.txt:НОМЕР_СТРОКИ (имя):
  Unknown CMake command "имя".


-- Configuring incomplete, errors occurred!
```

и закончите. Если все команды известны — `-- Configuring done` и на второй строке `-- N commands`.
---starter
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static const char *KNOWN[] = {
    "cmake_minimum_required", "project", "add_executable", "add_library",
    "target_link_libraries", "target_include_directories", "target_compile_definitions",
    "target_compile_options", "set", "list", "message", "option", "if", "elseif", "else",
    "endif", "foreach", "endforeach", "enable_testing", "add_test", "set_tests_properties",
    "install", NULL
};

int main(void)
{
    char line[256];
    int lineno = 0;

    while (fgets(line, sizeof line, stdin) != NULL) {
        lineno++;
    }
    printf("-- Configuring done\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

static const char *KNOWN[] = {
    "cmake_minimum_required", "project", "add_executable", "add_library",
    "target_link_libraries", "target_include_directories", "target_compile_definitions",
    "target_compile_options", "set", "list", "message", "option", "if", "elseif", "else",
    "endif", "foreach", "endforeach", "enable_testing", "add_test", "set_tests_properties",
    "install", NULL
};

/* 1 if name (in any letter case) is a known command. */
static int is_known(const char *name)
{
    char lower[64];
    size_t i;

    for (i = 0; name[i] != '\0' && i < sizeof lower - 1; i++) {
        lower[i] = (char)tolower((unsigned char)name[i]);
    }
    lower[i] = '\0';
    for (i = 0; KNOWN[i] != NULL; i++) {
        if (strcmp(KNOWN[i], lower) == 0) {
            return 1;
        }
    }
    return 0;
}

int main(void)
{
    char line[256];
    int lineno = 0, depth = 0, commands = 0;

    while (fgets(line, sizeof line, stdin) != NULL) {
        const char *p = line;
        int in_quotes = 0;

        lineno++;
        if (depth == 0) {
            char name[64];
            size_t n = 0;

            while (*p == ' ' || *p == '\t') {
                p++;
            }
            if (*p == '#' || *p == '\n' || *p == '\r' || *p == '\0') {
                continue;
            }
            while ((isalnum((unsigned char)*p) || *p == '_') && n < sizeof name - 1) {
                name[n++] = *p++;
            }
            name[n] = '\0';
            if (!is_known(name)) {
                printf("CMake Error at CMakeLists.txt:%d (%s):\n", lineno, name);
                printf("  Unknown CMake command \"%s\".\n\n\n", name);
                printf("-- Configuring incomplete, errors occurred!\n");
                return 0;
            }
            commands++;
        }
        /* brackets of the arguments, not counting quoted text and comments */
        for (p = line; *p != '\0'; p++) {
            if (*p == '"') {
                in_quotes = !in_quotes;
            } else if (!in_quotes && *p == '#') {
                break;
            } else if (!in_quotes && *p == '(') {
                depth++;
            } else if (!in_quotes && *p == ')') {
                depth--;
            }
        }
    }
    printf("-- Configuring done\n");
    printf("-- %d commands\n", commands);
    return 0;
}
---tests
stdin: cmake_minimum_required(VERSION 3.20)\nproject(Stack LANGUAGES C)\n\nadd_executabel(program main.c stack.c)
stdout:
CMake Error at CMakeLists.txt:4 (add_executabel):
  Unknown CMake command "add_executabel".


-- Configuring incomplete, errors occurred!
===
stdin: # build the stack\nCMAKE_MINIMUM_REQUIRED(VERSION 3.20)\nProject(Stack)\nadd_library(stack STATIC\n    src/stack.c   # (main part)\n    src/log.c)\nmessage(STATUS "stack (static) is ready")\nTarget_Link_Library(program stack)
stdout:
CMake Error at CMakeLists.txt:8 (Target_Link_Library):
  Unknown CMake command "Target_Link_Library".


-- Configuring incomplete, errors occurred!
===
stdin: cmake_minimum_required(VERSION 3.20)\nproject(S)\nset(SOURCES\n    main.c\n    stack.c\n)\nadd_executable(program ${SOURCES})\n  # done
stdout:
-- Configuring done
-- 4 commands
---hint
Глубину скобок храните между строками: команда ищется, только когда глубина 0. Имя сравнивайте после `tolower` каждой буквы, а печатайте как было. Первый тест — настоящее сообщение CMake 4.4 из урока.
````
