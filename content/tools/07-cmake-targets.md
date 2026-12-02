---
id: tool-2-2
title: Цели: программы и библиотеки
summary: add_library STATIC и SHARED; цель как объект со свойствами; target_include_directories, target_compile_definitions, target_link_libraries; PRIVATE, PUBLIC, INTERFACE — требования к сборке и к использованию; что CMake передаёт gcc; DLL и библиотека импорта; старый стиль include_directories; несколько каталогов и add_subdirectory.
sources: Scott C. «Professional CMake: A Practical Guide», 21-е изд. (2025), гл. 4 «Building Simple Targets» (4.2–4.6), гл. 8 «Using Subdirectories», гл. 16 «Compiler And Linker Essentials» (16.1–16.3), гл. 23 «Libraries» (23.2, 23.6); документация CMake 4.4 (cmake-buildsystem(7))
---

В уроке [Библиотеки](#/l/tool-1-3) стек превращали в библиотеку руками: `ar` для статической, `-shared` для DLL, а у программы — `-I`, `-L`, `-l` и правильный порядок библиотек. В CMake всё это описывается **целями** и **связями** между ними.

## Проект с библиотекой

Разложим файлы по каталогам, как в настоящем проекте:

```text
CMakeLists.txt
include/stack.h      the interface of the library
src/stack.c          its implementation
app/main.c           the program that uses it
```

```text
cmake_minimum_required(VERSION 3.20)
project(Stack VERSION 1.2 LANGUAGES C)

add_library(stack STATIC src/stack.c)
target_include_directories(stack PUBLIC include)
target_compile_definitions(stack
    PUBLIC  STACK_CAPACITY=100
    PRIVATE STACK_DEBUG
)

add_executable(program app/main.c)
target_link_libraries(program PRIVATE stack)
```

- `add_library(stack STATIC src/stack.c)` — цель-**библиотека** `stack`. `STATIC` — архив `libstack.a`, `SHARED` — DLL. Имя цели — `stack`, имя файла CMake составит сам по правилам платформы.
- `target_include_directories(stack PUBLIC include)` — где искать заголовки (`-I`).
- `target_compile_definitions(stack …)` — макросы (`-D`). Размер стека `STACK_CAPACITY` нужен всем, кто включает `stack.h`; `STACK_DEBUG` включает отладочную печать только внутри `stack.c`.
- `target_link_libraries(program PRIVATE stack)` — программа использует библиотеку.

`main.c` и `stack.c` — те же, что раньше; только `stack.c` печатает `push …`, если определён `STACK_DEBUG`, а размер массива берёт из `STACK_CAPACITY`.

## PRIVATE, PUBLIC, INTERFACE

У цели два набора настроек: как собирать **её саму** и что нужно **тем, кто её использует** (*usage requirements*). Слово перед значением выбирает, куда оно идёт:

| Слово | Для сборки самой цели | Для тех, кто с ней связан |
|---|---|---|
| `PRIVATE` | да | нет |
| `INTERFACE` | нет | да |
| `PUBLIC` | да | да |

Как выбрать: если значение нужно только в `.c` файлах цели — `PRIVATE`; если оно видно в её **заголовке** (тип, размер, макрос в `stack.h`) — `PUBLIC`. `INTERFACE` — для того, что нужно пользователям, но не самой цели (например, библиотека из одних заголовков: `add_library(util INTERFACE)`).

У `target_link_libraries` те же три слова. `program PRIVATE stack` значит: программа использует `stack`, но тем, кто использует программу, `stack` не передаётся. Если бы библиотека `ui` связалась со `stack` словом `PUBLIC`, то всё публичное у `stack` дошло бы и до тех, кто использует `ui`, — требования передаются по цепочке.

## Что получил gcc

```text
$ cmake --build build --verbose
[ 25%] Building C object CMakeFiles/stack.dir/src/stack.c.obj
...\gcc.exe -DSTACK_CAPACITY=100 -DSTACK_DEBUG @CMakeFiles\stack.dir\includes_C.rsp  -MD … -c C:\work\lib\src\stack.c
[ 50%] Linking C static library libstack.a
...\ar.exe qc libstack.a CMakeFiles/stack.dir/src/stack.c.obj
...\ranlib.exe libstack.a
[ 50%] Built target stack
[ 75%] Building C object CMakeFiles/program.dir/app/main.c.obj
...\gcc.exe -DSTACK_CAPACITY=100 @CMakeFiles\program.dir\includes_C.rsp  -MD … -c C:\work\lib\app\main.c
[100%] Linking C executable program.exe
...\gcc.exe -Wl,--whole-archive CMakeFiles\program.dir/objects.a -Wl,--no-whole-archive -o program.exe … @CMakeFiles\program.dir\linkLibs.rsp
[100%] Built target program
$ cat build/CMakeFiles/program.dir/includes_C.rsp
-I"C:/work/lib/include"
$ cat build/CMakeFiles/program.dir/linkLibs.rsp
 libstack.a -lkernel32 -luser32 -lgdi32 -lwinspool -lshell32 -lole32 -loleaut32 -luuid -lcomdlg32 -ladvapi32
$ build/program.exe
push 1
push 2
push 3
top 3, 2 left
```

(Пути к gcc сокращены многоточием.) Видно всё, что мы писали в части 1 руками:

- `stack.c` собран с обоими макросами, `main.c` — только с публичным `STACK_CAPACITY`; `STACK_DEBUG` до программы не дошёл.
- Каталог `include` попал к обеим целям: у библиотеки — потому что `PUBLIC` включает её саму, у программы — через связь.
- CMake сначала собрал библиотеку, потом программу: связь задаёт и **порядок сборки**.
- При компоновке `libstack.a` стоит перед системными библиотеками Windows — порядок `-l` (урок [Библиотеки](#/l/tool-1-3)) CMake выбирает сам.

Если в `main.c` вызвать функцию, которой нет в библиотеке, ошибка будет та же, что без CMake, — `undefined reference to …` от компоновщика.

## Динамическая библиотека

Заменим `STATIC` на `SHARED`:

```text
[ 50%] Linking C shared library libstack.dll
...\gcc.exe -shared -o libstack.dll -Wl,--out-implib,libstack.dll.a … CMakeFiles\stack.dir/objects.a …
$ ls build/*.dll build/*.a build/*.exe
build/libstack.dll
build/libstack.dll.a
build/program.exe
```

CMake сам добавил `-shared` и создал **библиотеку импорта** `libstack.dll.a` — с ней компонуется программа, а при запуске Windows ищет `libstack.dll` рядом с `program.exe` (или в `PATH`). Здесь они лежат в одном каталоге `build`, поэтому программа запускается. Выбрать вид библиотеки для всего проекта можно и не трогая `CMakeLists.txt`: `add_library(stack src/stack.c)` без слова берёт вид из переменной `BUILD_SHARED_LIBS` (`cmake -B build -DBUILD_SHARED_LIBS=ON`).

## Библиотеки, которые не цели

`target_link_libraries` принимает не только цели проекта, но и имена системных библиотек: `target_link_libraries(program PRIVATE m)` даёт `-lm`. Для библиотек из других мест (найденных `find_package`) обычно есть готовые цели с именами вида `ZLIB::ZLIB` — их подключают так же.

## Старый стиль

В старых проектах встречаются команды, которые действуют на **весь каталог** сразу: `include_directories(include)`, `add_definitions(-DSTACK_CAPACITY=100)`, `link_libraries(m)`. Они применяются ко всем целям ниже по файлу, и уже не видно, кому что нужно и что передаётся дальше. Современный CMake — команды `target_…` с `PRIVATE`/`PUBLIC`/`INTERFACE`.

Тот же совет — про флаги: не дописывать их в глобальные переменные вида `CMAKE_C_FLAGS`, а давать нужной цели: `target_compile_options(stack PRIVATE -Wall -Wextra)`.

## Несколько каталогов

Большой проект делят на каталоги, у каждого — свой `CMakeLists.txt`; главный подключает их командой `add_subdirectory`:

```text
# CMakeLists.txt
cmake_minimum_required(VERSION 3.20)
project(Stack VERSION 1.2 LANGUAGES C)
add_subdirectory(src)        # defines the target stack
add_subdirectory(app)        # defines program, which links stack

# src/CMakeLists.txt
add_library(stack STATIC stack.c)
target_include_directories(stack PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/../include)
```

Пути внутри подкаталога считаются от него самого. Цели видны во всём проекте: `app/CMakeLists.txt` может связаться со `stack`, объявленным в `src`.

```quiz
? Макрос `STACK_CAPACITY` задаёт размер массива в `stack.h`. Какое слово выбрать в `target_compile_definitions(stack …)`?
+ PUBLIC: он нужен и самой библиотеке, и всем, кто включает stack.h
- PRIVATE
- INTERFACE
> Если значение видно в заголовке библиотеки — оно публичное.

? Чем `INTERFACE` отличается от `PUBLIC`?
+ INTERFACE передаётся только тем, кто использует цель, а сама цель с ним не собирается
- ничем
- INTERFACE действует только на заголовки
> Пример — библиотека из одних заголовков.

? Что ещё задаёт `target_link_libraries(program PRIVATE stack)`, кроме ключей компоновщика?
+ порядок сборки: сначала stack, потом program
- имя файла программы
- тип библиотеки
> Связь — это зависимость между целями.

? Почему не стоит писать `include_directories(include)` в новом проекте?
+ команда действует на все цели каталога, и уже не видно, какой цели что нужно
- она не работает в CMake 4
- она подходит только для C++
> Лучше `target_include_directories` с PRIVATE/PUBLIC.

? Какие файлы даёт `add_library(stack SHARED …)` с MinGW?
+ libstack.dll и библиотеку импорта libstack.dll.a
- только libstack.a
- stack.so
> Программа компонуется с libstack.dll.a, а запускается с libstack.dll.
```

## Упражнения

````task
id: tool-ex-2-3
title: Упражнение T2-3. Кому какие макросы
---
Модель передачи требований между целями. Вход — команды, каждая кончается `;`:

- `lib ИМЯ ;` и `exe ИМЯ ;` — цели (в этом порядке их и надо напечатать);
- `def ЦЕЛЬ СЛОВО МАКРОС ;` — `target_compile_definitions`, слово — `PRIVATE`, `PUBLIC` или `INTERFACE`;
- `link ЦЕЛЬ СЛОВО ЗАВИСИМОСТЬ ;` — `target_link_libraries`.

С какими макросами компилируется цель:

1. её собственные `PRIVATE` и `PUBLIC` макросы в порядке ввода;
2. затем для каждой её связи (в порядке ввода, с любым словом) — **интерфейс** зависимости: её `PUBLIC` и `INTERFACE` макросы и, по цепочке, интерфейсы её связей со словом `PUBLIC` или `INTERFACE`.

Повторы не печатаются (остаётся первый). Для каждой цели напечатайте `ИМЯ: -DМАКРОС -DМАКРОС …` или `ИМЯ: (none)`. Чтение входа уже написано.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 8
#define MAX_ITEMS 8

enum scope { PRIVATE, PUBLIC, INTERFACE };

struct item {
    enum scope scope;
    char text[32];          /* a macro, or the name of a linked target */
};

struct target {
    char name[24];
    struct item defs[MAX_ITEMS];
    int ndefs;
    struct item links[MAX_ITEMS];
    int nlinks;
};

static struct target targets[MAX_TARGETS];
static int ntargets;

static int find_target(const char *name)
{
    int i;

    for (i = 0; i < ntargets; i++) {
        if (strcmp(targets[i].name, name) == 0) {
            return i;
        }
    }
    return -1;
}

static enum scope parse_scope(const char *word)
{
    if (strcmp(word, "PUBLIC") == 0) {
        return PUBLIC;
    }
    return strcmp(word, "INTERFACE") == 0 ? INTERFACE : PRIVATE;
}

/* Reads "lib stack ; def stack PUBLIC CAP=100 ; link app PRIVATE stack ;". */
static void read_project(void)
{
    char cmd[16], name[24], word[16], text[32], semi[4];

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "lib") == 0 || strcmp(cmd, "exe") == 0) {
            if (scanf("%23s %3s", name, semi) != 2 || ntargets == MAX_TARGETS) {
                return;
            }
            snprintf(targets[ntargets++].name, sizeof targets[0].name, "%s", name);
        } else if (scanf("%23s %15s %31s %3s", name, word, text, semi) == 4) {
            int t = find_target(name);
            struct item *it;

            if (t < 0) {
                continue;
            }
            if (strcmp(cmd, "def") == 0 && targets[t].ndefs < MAX_ITEMS) {
                it = &targets[t].defs[targets[t].ndefs++];
            } else if (strcmp(cmd, "link") == 0 && targets[t].nlinks < MAX_ITEMS) {
                it = &targets[t].links[targets[t].nlinks++];
            } else {
                continue;
            }
            it->scope = parse_scope(word);
            snprintf(it->text, sizeof it->text, "%s", text);
        }
    }
}

int main(void)
{
    int i;

    read_project();
    for (i = 0; i < ntargets; i++) {
        printf("%s: (none)\n", targets[i].name);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 8
#define MAX_ITEMS 8

enum scope { PRIVATE, PUBLIC, INTERFACE };

struct item {
    enum scope scope;
    char text[32];          /* a macro, or the name of a linked target */
};

struct target {
    char name[24];
    struct item defs[MAX_ITEMS];
    int ndefs;
    struct item links[MAX_ITEMS];
    int nlinks;
};

static struct target targets[MAX_TARGETS];
static int ntargets;

static int find_target(const char *name)
{
    int i;

    for (i = 0; i < ntargets; i++) {
        if (strcmp(targets[i].name, name) == 0) {
            return i;
        }
    }
    return -1;
}

static enum scope parse_scope(const char *word)
{
    if (strcmp(word, "PUBLIC") == 0) {
        return PUBLIC;
    }
    return strcmp(word, "INTERFACE") == 0 ? INTERFACE : PRIVATE;
}

/* Reads "lib stack ; def stack PUBLIC CAP=100 ; link app PRIVATE stack ;". */
static void read_project(void)
{
    char cmd[16], name[24], word[16], text[32], semi[4];

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "lib") == 0 || strcmp(cmd, "exe") == 0) {
            if (scanf("%23s %3s", name, semi) != 2 || ntargets == MAX_TARGETS) {
                return;
            }
            snprintf(targets[ntargets++].name, sizeof targets[0].name, "%s", name);
        } else if (scanf("%23s %15s %31s %3s", name, word, text, semi) == 4) {
            int t = find_target(name);
            struct item *it;

            if (t < 0) {
                continue;
            }
            if (strcmp(cmd, "def") == 0 && targets[t].ndefs < MAX_ITEMS) {
                it = &targets[t].defs[targets[t].ndefs++];
            } else if (strcmp(cmd, "link") == 0 && targets[t].nlinks < MAX_ITEMS) {
                it = &targets[t].links[targets[t].nlinks++];
            } else {
                continue;
            }
            it->scope = parse_scope(word);
            snprintf(it->text, sizeof it->text, "%s", text);
        }
    }
}

static char seen[MAX_TARGETS * MAX_ITEMS][32];
static int nseen;

/* Prints a macro unless it was printed for this target already. */
static void emit(const char *macro)
{
    int i;

    for (i = 0; i < nseen; i++) {
        if (strcmp(seen[i], macro) == 0) {
            return;
        }
    }
    if (nseen < MAX_TARGETS * MAX_ITEMS) {
        snprintf(seen[nseen++], sizeof seen[0], "%s", macro);
    }
    printf(" -D%s", macro);
}

/* The usage requirements of target t: PUBLIC and INTERFACE macros, then those of
   its PUBLIC and INTERFACE links. depth stops a cycle of links. */
static void emit_interface(int t, int depth)
{
    int i;

    if (t < 0 || depth > MAX_TARGETS) {
        return;
    }
    for (i = 0; i < targets[t].ndefs; i++) {
        if (targets[t].defs[i].scope != PRIVATE) {
            emit(targets[t].defs[i].text);
        }
    }
    for (i = 0; i < targets[t].nlinks; i++) {
        if (targets[t].links[i].scope != PRIVATE) {
            emit_interface(find_target(targets[t].links[i].text), depth + 1);
        }
    }
}

int main(void)
{
    int i, j;

    read_project();
    for (i = 0; i < ntargets; i++) {
        nseen = 0;
        printf("%s:", targets[i].name);
        for (j = 0; j < targets[i].ndefs; j++) {
            if (targets[i].defs[j].scope != INTERFACE) {
                emit(targets[i].defs[j].text);
            }
        }
        for (j = 0; j < targets[i].nlinks; j++) {
            emit_interface(find_target(targets[i].links[j].text), 1);
        }
        if (nseen == 0) {
            printf(" (none)");
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: lib stack ; exe program ; def stack PUBLIC STACK_CAPACITY=100 ; def stack PRIVATE STACK_DEBUG ; link program PRIVATE stack ;
stdout:
stack: -DSTACK_CAPACITY=100 -DSTACK_DEBUG
program: -DSTACK_CAPACITY=100
===
stdin: lib log ; lib stack ; lib ui ; exe app ; def log PUBLIC LOG_LEVEL=2 ; def log PRIVATE LOG_FILE ; def stack PUBLIC STACK_CAPACITY=100 ; def stack INTERFACE USES_STACK ; link stack PUBLIC log ; link ui PRIVATE stack ; def ui PRIVATE UI_DEBUG ; link app PRIVATE ui ; link app PRIVATE stack ;
stdout:
log: -DLOG_LEVEL=2 -DLOG_FILE
stack: -DSTACK_CAPACITY=100 -DLOG_LEVEL=2
ui: -DUI_DEBUG -DSTACK_CAPACITY=100 -DUSES_STACK -DLOG_LEVEL=2
app: -DSTACK_CAPACITY=100 -DUSES_STACK -DLOG_LEVEL=2
===
stdin: lib util ; exe tool ; def util INTERFACE UTIL_INLINE ; link tool PUBLIC util ; def tool PRIVATE TOOL ;
stdout:
util: (none)
tool: -DTOOL -DUTIL_INLINE
---hint
Нужны две функции: что цель даёт **другим** (`PUBLIC` и `INTERFACE` макросы плюс интерфейсы её `PUBLIC`/`INTERFACE` связей — рекурсия) и с чем собирается **она сама** (свои `PRIVATE` и `PUBLIC`, потом интерфейсы всех связей). Список уже напечатанных макросов обнуляйте для каждой цели. Первый тест — проект урока: сравните с командами gcc в листинге.
````

````task
id: tool-ex-2-4
title: Упражнение T2-4. Порядок библиотек
---
Компоновщик просматривает статические библиотеки слева направо, поэтому библиотека должна стоять **раньше** тех, от которых она зависит (урок [Библиотеки](#/l/tool-1-3)). CMake выстраивает этот порядок сам. Повторите его.

Вход — связи `ЦЕЛЬ: ЗАВИСИМОСТИ ;` (в порядке ввода), последним — `goal ИМЯ` — программа, для которой нужна строка компоновки.

Порядок: соберите все библиотеки, до которых можно дойти от программы по связям, в **порядке обнаружения** (обход в ширину: сначала прямые зависимости программы по порядку, потом их зависимости и так далее). Затем повторяйте: из оставшихся взять **первую** по порядку обнаружения, от которой не зависит ни одна из ещё не взятых, и напечатать её. Каждая библиотека печатается как `libИМЯ.a`, через пробел.

Если на каком-то шаге взять нечего (связи по кругу), напечатайте `cycle:` и оставшиеся имена через пробел в порядке обнаружения.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_NODES 16
#define MAX_DEPS 8

struct node {
    char name[20];
    int deps[MAX_DEPS];
    int ndeps;
};

static struct node nodes[MAX_NODES];
static int nnodes;

static int node_index(const char *name)
{
    int i;

    for (i = 0; i < nnodes; i++) {
        if (strcmp(nodes[i].name, name) == 0) {
            return i;
        }
    }
    if (nnodes == MAX_NODES) {
        return 0;
    }
    snprintf(nodes[nnodes].name, sizeof nodes[0].name, "%s", name);
    return nnodes++;
}

/* Reads "app: ui stack ; ui: log ; goal app" and returns the goal. */
static int read_graph(void)
{
    char tok[24];
    int current = -1, goal = -1;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            current = -1;
        } else if (strcmp(tok, "goal") == 0 && scanf("%23s", tok) == 1) {
            goal = node_index(tok);
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            current = node_index(tok);
        } else if (current >= 0 && nodes[current].ndeps < MAX_DEPS) {
            nodes[current].deps[nodes[current].ndeps++] = node_index(tok);
        }
    }
    return goal;
}

int main(void)
{
    int goal = read_graph();

    if (goal >= 0) {
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_NODES 16
#define MAX_DEPS 8

struct node {
    char name[20];
    int deps[MAX_DEPS];
    int ndeps;
};

static struct node nodes[MAX_NODES];
static int nnodes;

static int node_index(const char *name)
{
    int i;

    for (i = 0; i < nnodes; i++) {
        if (strcmp(nodes[i].name, name) == 0) {
            return i;
        }
    }
    if (nnodes == MAX_NODES) {
        return 0;
    }
    snprintf(nodes[nnodes].name, sizeof nodes[0].name, "%s", name);
    return nnodes++;
}

/* Reads "app: ui stack ; ui: log ; goal app" and returns the goal. */
static int read_graph(void)
{
    char tok[24];
    int current = -1, goal = -1;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            current = -1;
        } else if (strcmp(tok, "goal") == 0 && scanf("%23s", tok) == 1) {
            goal = node_index(tok);
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            current = node_index(tok);
        } else if (current >= 0 && nodes[current].ndeps < MAX_DEPS) {
            nodes[current].deps[nodes[current].ndeps++] = node_index(tok);
        }
    }
    return goal;
}

int main(void)
{
    int order[MAX_NODES], norder = 0;    /* libraries in the order they were found */
    int taken[MAX_NODES] = { 0 };
    int goal = read_graph();
    int head, i, j, k, left, first = 1;

    if (goal < 0) {
        return 0;
    }
    /* breadth-first search from the program */
    for (i = 0; i < nodes[goal].ndeps; i++) {
        int d = nodes[goal].deps[i];
        int known = 0;

        for (k = 0; k < norder; k++) {
            known |= order[k] == d;
        }
        if (!known && d != goal) {
            order[norder++] = d;
        }
    }
    for (head = 0; head < norder; head++) {
        const struct node *n = &nodes[order[head]];

        for (i = 0; i < n->ndeps; i++) {
            int d = n->deps[i];
            int known = d == goal;

            for (k = 0; k < norder; k++) {
                known |= order[k] == d;
            }
            if (!known) {
                order[norder++] = d;
            }
        }
    }
    /* repeatedly take the first library nobody left depends on */
    for (left = norder; left > 0; left--) {
        int pick = -1;

        for (i = 0; i < norder && pick < 0; i++) {
            int needed = 0;

            if (taken[i]) {
                continue;
            }
            for (j = 0; j < norder; j++) {
                if (taken[j] || j == i) {
                    continue;
                }
                for (k = 0; k < nodes[order[j]].ndeps; k++) {
                    needed |= nodes[order[j]].deps[k] == order[i];
                }
            }
            if (!needed) {
                pick = i;
            }
        }
        if (pick < 0) {
            printf("%scycle:", first ? "" : " ");
            for (i = 0; i < norder; i++) {
                if (!taken[i]) {
                    printf(" %s", nodes[order[i]].name);
                }
            }
            break;
        }
        taken[pick] = 1;
        printf("%slib%s.a", first ? "" : " ", nodes[order[pick]].name);
        first = 0;
    }
    printf("\n");
    return 0;
}
---tests
stdin: program: stack ; goal program
stdout:
libstack.a
===
stdin: app: ui stack ; ui: log ; stack: log ; goal app
stdout:
libui.a libstack.a liblog.a
===
stdin: app: net stack ; net: util crc ; stack: util ; util: crc ; goal app
stdout:
libnet.a libstack.a libutil.a libcrc.a
===
stdin: app: a ; a: b ; b: a ; goal app
stdout:
cycle: a b
---hint
Сначала обход в ширину: очередь — это сам массив `order`, индекс `head` бежит по нему, а новые библиотеки дописываются в конец. Потом на каждом шаге ищите первую невзятую библиотеку, которую не перечисляет в зависимостях ни одна другая невзятая.
````
