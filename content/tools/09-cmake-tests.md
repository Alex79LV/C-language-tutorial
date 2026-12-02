---
id: tool-2-4
title: Тесты и установка
summary: enable_testing и add_test; CTest — запуск, отчёт, --output-on-failure, выбор тестов -R, -E, -L, -N; когда тест прошёл — код возврата, PASS_REGULAR_EXPRESSION, WILL_FAIL; метки; install(TARGETS) и install(FILES); cmake --install --prefix; что куда кладётся; Up-to-date; пакеты CPack.
sources: Scott C. «Professional CMake: A Practical Guide», 21-е изд. (2025), гл. 5 «Basic Testing And Deployment» (5.1–5.3), гл. 27 «Testing Fundamentals» (27.3–27.4); документация CMake 4.4 (ctest(1), add_test, install)
---

Программу мало собрать — её нужно проверить и отдать пользователю. Для этого в CMake есть **CTest** (запуск тестов) и команда `install` (раскладка готовых файлов).

## Тесты

Тест для CTest — это любая **программа**: код возврата 0 — прошёл, другой — не прошёл. Отдельная библиотека для тестов не нужна (хотя с ней удобнее). Напишем программу `tests/test_stack.c`, которая по первому аргументу выполняет одну проверку стека:

```c norun
#include <stdio.h>
#include <string.h>
#include "stack.h"

/* Runs one check chosen by the first argument; exit code 0 means "passed". */
int main(int argc, char *argv[])
{
    if (argc < 2) {
        return 2;
    }
    if (strcmp(argv[1], "push_pop") == 0) {
        stack_push(7);
        return stack_pop() == 7 ? 0 : 1;
    }
    if (strcmp(argv[1], "size") == 0) {
        stack_push(1);
        stack_push(2);
        printf("size is %d\n", stack_size());
        return 0;
    }
    if (strcmp(argv[1], "underflow") == 0) {
        return stack_size() == 0 ? 1 : 0;   /* fails on purpose: an empty stack */
    }
    return 2;
}
```

В `CMakeLists.txt` к библиотеке и программе из прошлых уроков добавим:

```text
enable_testing()
add_executable(test_stack tests/test_stack.c)
target_link_libraries(test_stack PRIVATE stack)

add_test(NAME push_pop COMMAND test_stack push_pop)
add_test(NAME size COMMAND test_stack size)
set_tests_properties(size PROPERTIES PASS_REGULAR_EXPRESSION "size is 2")
add_test(NAME underflow COMMAND test_stack underflow)
add_test(NAME program_runs COMMAND program)
set_tests_properties(push_pop size PROPERTIES LABELS "unit")
set_tests_properties(program_runs PROPERTIES LABELS "smoke")
```

- `enable_testing()` — включить CTest; без неё `add_test` молча ничего не делает.
- `add_test(NAME имя COMMAND цель аргументы…)` — тест. Если команда — имя цели, CMake подставит путь к собранной программе.
- Тест `program_runs` проверяет только, что программа запускается и завершается с кодом 0 (*smoke test*, «дымовой» тест).

Сначала собрать, потом запустить тесты:

```text
$ ctest --test-dir build
Test project C:/work/tests/build
    Start 1: push_pop
1/4 Test #1: push_pop .........................   Passed    0.05 sec
    Start 2: size
2/4 Test #2: size .............................   Passed    0.02 sec
    Start 3: underflow
3/4 Test #3: underflow ........................***Failed    0.02 sec
    Start 4: program_runs
4/4 Test #4: program_runs .....................   Passed    0.05 sec

75% tests passed, 1 tests failed out of 4

Label Time Summary:
smoke    =   0.05 sec*proc (1 test)
unit     =   0.07 sec*proc (2 tests)

Total Test time (real) =   0.16 sec

The following tests FAILED:
	  3 - underflow (Failed)
Errors while running CTest
Output from these tests are in: C:/work/tests/build/Testing/Temporary/LastTest.log
Use "--rerun-failed --output-on-failure" to re-run the failed cases verbosely.
```

Код возврата самого `ctest` — не 0, если хоть один тест не прошёл. На этом строится непрерывная интеграция: сервер после каждого коммита собирает проект, запускает `ctest` и отмечает коммит красным при ошибке.

## Когда тест прошёл

| Свойство теста | Тест прошёл, если |
|---|---|
| ничего | код возврата 0 |
| `PASS_REGULAR_EXPRESSION "…"` | вывод содержит совпадение с выражением (код возврата не важен) |
| `FAIL_REGULAR_EXPRESSION "…"` | вывод **не** содержит совпадения (и выполнены остальные условия) |
| `WILL_FAIL TRUE` | результат обычных правил **переворачивается**: ожидается, что тест не пройдёт |

`WILL_FAIL` нужен для проверок «программа обязана отказать»: неверные аргументы, переполнение. Отметим так `underflow`:

```text
set_tests_properties(underflow PROPERTIES WILL_FAIL TRUE)
```

```text
3/4 Test #3: underflow ........................   Passed    0.02 sec
100% tests passed out of 4
```

Ещё полезные свойства: `TIMEOUT 5` — считать тест не прошедшим, если он работает дольше 5 секунд (зависшая программа иначе остановит всю проверку); `WORKING_DIRECTORY` — в каком каталоге запускать; `ENVIRONMENT` — переменные окружения.

## Выбор тестов

| Ключ | Что делает |
|---|---|
| `-R выражение` | только тесты, имена которых подходят под выражение |
| `-E выражение` | кроме этих |
| `-L метка` | только тесты с меткой (`LABELS`) |
| `-N` | не запускать, только перечислить |
| `--output-on-failure` | напечатать вывод тестов, которые не прошли |
| `--rerun-failed` | повторить только упавшие в прошлый раз |
| `-j 4` | запускать 4 теста одновременно |

```text
$ ctest --test-dir build -L unit
Test project C:/work/tests/build
    Start 1: push_pop
1/2 Test #1: push_pop .........................   Passed    0.02 sec
    Start 2: size
2/2 Test #2: size .............................   Passed    0.02 sec

100% tests passed out of 2
...
$ ctest --test-dir build -N
Test project C:/work/tests/build
  Test #1: push_pop
  Test #2: size
  Test #3: underflow
  Test #4: program_runs

Total Tests: 4
```

Номер теста (`#3`) не меняется от выбора: это его место в `CMakeLists.txt`. Метками обычно разделяют быстрые модульные тесты (`unit`) и долгие (`slow`, `integration`): первые запускают после каждой правки, вторые — перед выпуском.

## Установка

Собранные файлы лежат в каталоге сборки вперемешку со служебными. **Установка** раскладывает нужное по стандартным каталогам: программы — в `bin`, библиотеки — в `lib`, заголовки — в `include`.

```text
install(TARGETS program stack)
install(FILES include/stack.h DESTINATION include)
```

```text
$ cmake --install build --prefix install
-- Install configuration: ""
-- Installing: C:/work/tests/install/bin/program.exe
-- Installing: C:/work/tests/install/lib/libstack.a
-- Installing: C:/work/tests/install/include/stack.h
```

- `install(TARGETS …)` сам знает, куда что класть: программа — `bin`, статическая библиотека — `lib`. Для DLL в Windows — два файла: сама `libstack.dll` в `bin` (её ищут рядом с программой) и библиотека импорта `libstack.dll.a` в `lib`.
- `--prefix` — куда устанавливать. Без него — в `CMAKE_INSTALL_PREFIX` из кэша; в Windows это `C:/Program Files (x86)/Stack` (нужны права администратора), в Linux — `/usr/local`.
- Повторная установка без изменений печатает `-- Up-to-date:` вместо `-- Installing:` и файлы не переписывает.

Если библиотека устанавливается вместе с заголовками, каталог `include` в `target_include_directories` пишут через **выражения-генераторы**: при сборке — путь в исходниках, после установки — путь относительно места установки:

```text
target_include_directories(stack PUBLIC
    $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>
    $<INSTALL_INTERFACE:include>
)
```

Выражение вида `$<…>` вычисляется не при чтении `CMakeLists.txt`, а при генерации файлов сборки, отдельно для каждой цели и типа сборки.

## Пакеты

Из того же описания установки **CPack** (поставляется с CMake) делает архивы и установщики. В конец `CMakeLists.txt` добавляют `include(CPack)`, настраивают и собирают проект, а затем в каталоге сборки:

```text
$ cpack -G ZIP
CPack: Create package using ZIP
CPack: Install projects
CPack: - Run preinstall target for: Stack
CPack: - Install project: Stack []
CPack: Create package
CPack: - package: C:/work/tests/build/Stack-1.2-win32.zip generated.
```

В архиве — те же `bin`, `lib`, `include`, что при установке. Версия в имени берётся из `project(… VERSION 1.2)`, а `win32` — потому что gcc из MinGW собирает 32-битные программы.

```quiz
? Когда CTest считает обычный тест (без свойств) прошедшим?
+ когда программа завершилась с кодом 0
- когда программа ничего не напечатала
- когда в выводе есть слово Passed
> Тест — это любая программа.

? У теста есть `PASS_REGULAR_EXPRESSION "size is 2"`, программа печатает `size is 2` и возвращает 1. Тест прошёл?
+ да: при этом свойстве важен вывод, а не код возврата
- нет: код возврата не 0
> Именно поэтому такое свойство ставят осознанно.

? Что значит `WILL_FAIL TRUE`?
+ ожидается, что тест не пройдёт по обычным правилам; тогда он считается прошедшим
- тест пропускается
- тест повторяется до первой удачи
> Так проверяют, что программа отказывает на неверных данных.

? Какой ключ ctest только перечисляет тесты, не запуская их?
+ -N
- -L
- -R
- -E

? Куда `install(TARGETS …)` кладёт DLL в Windows?
+ саму DLL — в bin, библиотеку импорта .dll.a — в lib
- обе — в lib
- обе — в bin
> DLL ищут рядом с программой.
```

## Упражнения

````task
id: tool-ex-2-7
title: Упражнение T2-7. Отчёт CTest
---
Повторите отчёт `ctest` (без времён и без сводки по меткам). Вход — сначала ключи выбора (`-R ПОДСТРОКА`, `-E ПОДСТРОКА`, `-L МЕТКА`, каждый не больше одного раза; в модели выражение — просто подстрока имени), затем тесты в порядке объявления:

`test ИМЯ КОД ВЫВОД [will_fail] [regex=ПОДСТРОКА] [label=МЕТКА] ;`

Тест прошёл, если: при `regex` — вывод содержит подстроку; иначе — код равен 0. Затем `will_fail` переворачивает результат. Тест выбран, если его имя содержит подстроку `-R` (если задан), не содержит подстроки `-E` (если задан) и у него есть метка `-L` (если задан).

Вывод: `Test project build`; для каждого выбранного — `    Start K: ИМЯ` и `I/N Test #K: ИМЯ …` с результатом `   Passed` или `***Failed` (`K` — номер в объявлении, `I/N` — номер среди выбранных и их число; тестов меньше 10). Имя дополняется пробелом и точками до ширины `max(30, длина самого длинного имени среди выбранных) + 4`. Затем пустая строка и `P% tests passed out of N` (если упавших нет) или `P% tests passed, F tests failed out of N` (P — процент, округлённый до целого) и после пустой строки `The following tests FAILED:` со строками `\t%3d - ИМЯ (Failed)`. Если не выбран ни один тест — после первой строки `No tests were found!!!`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_TESTS 9

struct test {
    char name[40];
    int code;               /* exit code of the test program */
    char output[40];
    int will_fail;
    char regex[40];         /* "" if there is no PASS_REGULAR_EXPRESSION */
    char label[16];
};

static struct test tests[MAX_TESTS];
static int ntests;
static char include_re[40], exclude_re[40], only_label[16];

/* Reads "-R pop -L unit test push_pop 0 ok label=unit ; test size 0 size_is_2 regex=is_2 ;". */
static void read_tests(void)
{
    char tok[48];
    struct test *t = NULL;

    while (scanf("%47s", tok) == 1) {
        if (strcmp(tok, "-R") == 0) {
            if (scanf("%39s", include_re) != 1) {
                return;
            }
        } else if (strcmp(tok, "-E") == 0) {
            if (scanf("%39s", exclude_re) != 1) {
                return;
            }
        } else if (strcmp(tok, "-L") == 0) {
            if (scanf("%15s", only_label) != 1) {
                return;
            }
        } else if (strcmp(tok, "test") == 0 && ntests < MAX_TESTS) {
            t = &tests[ntests++];
            if (scanf("%39s %d %39s", t->name, &t->code, t->output) != 3) {
                ntests--;
                return;
            }
        } else if (t != NULL && strcmp(tok, "will_fail") == 0) {
            t->will_fail = 1;
        } else if (t != NULL && strncmp(tok, "regex=", 6) == 0) {
            snprintf(t->regex, sizeof t->regex, "%s", tok + 6);
        } else if (t != NULL && strncmp(tok, "label=", 6) == 0) {
            snprintf(t->label, sizeof t->label, "%s", tok + 6);
        } else if (strcmp(tok, ";") == 0) {
            t = NULL;
        }
    }
}

int main(void)
{
    read_tests();
    printf("Test project build\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_TESTS 9

struct test {
    char name[40];
    int code;               /* exit code of the test program */
    char output[40];
    int will_fail;
    char regex[40];         /* "" if there is no PASS_REGULAR_EXPRESSION */
    char label[16];
};

static struct test tests[MAX_TESTS];
static int ntests;
static char include_re[40], exclude_re[40], only_label[16];

/* Reads "-R pop -L unit test push_pop 0 ok label=unit ; test size 0 size_is_2 regex=is_2 ;". */
static void read_tests(void)
{
    char tok[48];
    struct test *t = NULL;

    while (scanf("%47s", tok) == 1) {
        if (strcmp(tok, "-R") == 0) {
            if (scanf("%39s", include_re) != 1) {
                return;
            }
        } else if (strcmp(tok, "-E") == 0) {
            if (scanf("%39s", exclude_re) != 1) {
                return;
            }
        } else if (strcmp(tok, "-L") == 0) {
            if (scanf("%15s", only_label) != 1) {
                return;
            }
        } else if (strcmp(tok, "test") == 0 && ntests < MAX_TESTS) {
            t = &tests[ntests++];
            if (scanf("%39s %d %39s", t->name, &t->code, t->output) != 3) {
                ntests--;
                return;
            }
        } else if (t != NULL && strcmp(tok, "will_fail") == 0) {
            t->will_fail = 1;
        } else if (t != NULL && strncmp(tok, "regex=", 6) == 0) {
            snprintf(t->regex, sizeof t->regex, "%s", tok + 6);
        } else if (t != NULL && strncmp(tok, "label=", 6) == 0) {
            snprintf(t->label, sizeof t->label, "%s", tok + 6);
        } else if (strcmp(tok, ";") == 0) {
            t = NULL;
        }
    }
}

static int selected(const struct test *t)
{
    if (include_re[0] != '\0' && strstr(t->name, include_re) == NULL) {
        return 0;
    }
    if (exclude_re[0] != '\0' && strstr(t->name, exclude_re) != NULL) {
        return 0;
    }
    return only_label[0] == '\0' || strcmp(t->label, only_label) == 0;
}

static int passed(const struct test *t)
{
    int ok = t->regex[0] != '\0' ? strstr(t->output, t->regex) != NULL : t->code == 0;

    return t->will_fail ? !ok : ok;
}

int main(void)
{
    int chosen[MAX_TESTS], nchosen = 0, nfailed = 0;
    int width = 30, i, j;

    read_tests();
    printf("Test project build\n");
    for (i = 0; i < ntests; i++) {
        if (selected(&tests[i])) {
            int len = (int)strlen(tests[i].name);

            chosen[nchosen++] = i;
            if (len > width) {
                width = len;
            }
        }
    }
    if (nchosen == 0) {
        printf("No tests were found!!!\n");
        return 0;
    }
    width += 4;
    for (i = 0; i < nchosen; i++) {
        const struct test *t = &tests[chosen[i]];
        int dots = width - (int)strlen(t->name) - 1;

        printf("    Start %d: %s\n", chosen[i] + 1, t->name);
        printf("%d/%d Test #%d: %s ", i + 1, nchosen, chosen[i] + 1, t->name);
        for (j = 0; j < dots; j++) {
            putchar('.');
        }
        if (passed(t)) {
            printf("   Passed\n");
        } else {
            printf("***Failed\n");
            nfailed++;
        }
    }
    printf("\n");
    if (nfailed == 0) {
        printf("100%% tests passed out of %d\n", nchosen);
        return 0;
    }
    printf("%d%% tests passed, %d tests failed out of %d\n",
           (int)(100.0 * (nchosen - nfailed) / nchosen + 0.5), nfailed, nchosen);
    printf("\nThe following tests FAILED:\n");
    for (i = 0; i < nchosen; i++) {
        if (!passed(&tests[chosen[i]])) {
            printf("\t%3d - %s (Failed)\n", chosen[i] + 1, tests[chosen[i]].name);
        }
    }
    return 0;
}
---tests
stdin: test push_pop 0 - label=unit ; test size 0 size_is_2 regex=size_is_2 label=unit ; test underflow 1 - ; test program_runs 0 top_3 label=smoke ;
stdout:
Test project build
    Start 1: push_pop
1/4 Test #1: push_pop .........................   Passed
    Start 2: size
2/4 Test #2: size .............................   Passed
    Start 3: underflow
3/4 Test #3: underflow ........................***Failed
    Start 4: program_runs
4/4 Test #4: program_runs .....................   Passed

75% tests passed, 1 tests failed out of 4

The following tests FAILED:
	  3 - underflow (Failed)
===
stdin: -L unit test push_pop 0 - label=unit ; test size 0 size_is_2 regex=size_is_2 label=unit ; test underflow 1 - will_fail ; test program_runs 0 top_3 label=smoke ;
stdout:
Test project build
    Start 1: push_pop
1/2 Test #1: push_pop .........................   Passed
    Start 2: size
2/2 Test #2: size .............................   Passed

100% tests passed out of 2
===
stdin: -E slow test a 0 - ; test a_rather_long_test_name_here 3 - ; test slow_io 0 - ; test b 1 crash regex=ok ; test c 0 ok regex=ok will_fail ;
stdout:
Test project build
    Start 1: a
1/4 Test #1: a ................................   Passed
    Start 2: a_rather_long_test_name_here
2/4 Test #2: a_rather_long_test_name_here .....***Failed
    Start 4: b
3/4 Test #4: b ................................***Failed
    Start 5: c
4/4 Test #5: c ................................***Failed

25% tests passed, 3 tests failed out of 4

The following tests FAILED:
	  2 - a_rather_long_test_name_here (Failed)
	  4 - b (Failed)
	  5 - c (Failed)
===
stdin: -R net test push_pop 0 - ;
stdout:
Test project build
No tests were found!!!
---hint
Сначала отберите тесты и найдите длину самого длинного имени среди отобранных — от неё зависит ширина. Точек — `ширина − длина имени − 1` (один знак уходит на пробел после имени). Процент — `(int)(100.0 * прошло / всего + 0.5)`. Первый тест — настоящий вывод CTest из урока без времён.
````

````task
id: tool-ex-2-8
title: Упражнение T2-8. Что установит cmake --install
---
Модель `cmake --install` для Windows. Вход:

- `prefix КАТАЛОГ` и `config ТИП` (тип может быть `-` — пустой);
- цели и файлы в порядке команд `install`: `exe ИМЯ`, `static ИМЯ`, `shared ИМЯ`, `header ПУТЬ` (заголовок из `include/…`; устанавливается в `include` под своим именем без каталогов);
- в конце — сколько раз запускается установка: `runs N`.

Куда: программа — `bin/ИМЯ.exe`; статическая библиотека — `lib/libИМЯ.a`; динамическая — сначала `lib/libИМЯ.dll.a`, затем `bin/libИМЯ.dll`. Каждый запуск начинается со строки `-- Install configuration: "ТИП"` (для `-` — пустые кавычки), затем по строке на файл: `-- Installing: ПРЕФИКС/путь` при первом запуске и `-- Up-to-date: ПРЕФИКС/путь` при следующих.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char tok[16], arg[64], prefix[64] = "install", config[24] = "-";

    while (scanf("%15s %63s", tok, arg) == 2) {
        if (strcmp(tok, "prefix") == 0) {
            snprintf(prefix, sizeof prefix, "%s", arg);
        } else if (strcmp(tok, "config") == 0) {
            snprintf(config, sizeof config, "%s", arg);
        }
    }
    printf("-- Install configuration: \"\"\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_FILES 16

int main(void)
{
    char tok[16], arg[64], prefix[64] = "install", config[24] = "-";
    char files[MAX_FILES][80];
    int nfiles = 0, runs = 1, r, i;

    while (scanf("%15s %63s", tok, arg) == 2 && nfiles < MAX_FILES - 1) {
        if (strcmp(tok, "prefix") == 0) {
            snprintf(prefix, sizeof prefix, "%s", arg);
        } else if (strcmp(tok, "config") == 0) {
            snprintf(config, sizeof config, "%s", arg);
        } else if (strcmp(tok, "runs") == 0) {
            sscanf(arg, "%d", &runs);
        } else if (strcmp(tok, "exe") == 0) {
            snprintf(files[nfiles++], sizeof files[0], "bin/%s.exe", arg);
        } else if (strcmp(tok, "static") == 0) {
            snprintf(files[nfiles++], sizeof files[0], "lib/lib%s.a", arg);
        } else if (strcmp(tok, "shared") == 0) {
            snprintf(files[nfiles++], sizeof files[0], "lib/lib%s.dll.a", arg);
            snprintf(files[nfiles++], sizeof files[0], "bin/lib%s.dll", arg);
        } else if (strcmp(tok, "header") == 0) {
            const char *base = strrchr(arg, '/');

            snprintf(files[nfiles++], sizeof files[0], "include/%s", base != NULL ? base + 1 : arg);
        }
    }
    for (r = 0; r < runs; r++) {
        printf("-- Install configuration: \"%s\"\n", strcmp(config, "-") == 0 ? "" : config);
        for (i = 0; i < nfiles; i++) {
            printf("-- %s: %s/%s\n", r == 0 ? "Installing" : "Up-to-date", prefix, files[i]);
        }
    }
    return 0;
}
---tests
stdin: prefix C:/work/tests/install config - exe program static stack header include/stack.h runs 1
stdout:
-- Install configuration: ""
-- Installing: C:/work/tests/install/bin/program.exe
-- Installing: C:/work/tests/install/lib/libstack.a
-- Installing: C:/work/tests/install/include/stack.h
===
stdin: prefix C:/work/tests/install config Release exe program shared stack header include/stack.h runs 2
stdout:
-- Install configuration: "Release"
-- Installing: C:/work/tests/install/bin/program.exe
-- Installing: C:/work/tests/install/lib/libstack.dll.a
-- Installing: C:/work/tests/install/bin/libstack.dll
-- Installing: C:/work/tests/install/include/stack.h
-- Install configuration: "Release"
-- Up-to-date: C:/work/tests/install/bin/program.exe
-- Up-to-date: C:/work/tests/install/lib/libstack.dll.a
-- Up-to-date: C:/work/tests/install/bin/libstack.dll
-- Up-to-date: C:/work/tests/install/include/stack.h
===
stdin: prefix D:/opt/app config MinSizeRel shared log shared ui exe app header include/app/api.h runs 1
stdout:
-- Install configuration: "MinSizeRel"
-- Installing: D:/opt/app/lib/liblog.dll.a
-- Installing: D:/opt/app/bin/liblog.dll
-- Installing: D:/opt/app/lib/libui.dll.a
-- Installing: D:/opt/app/bin/libui.dll
-- Installing: D:/opt/app/bin/app.exe
-- Installing: D:/opt/app/include/api.h
---hint
Сначала составьте список путей в порядке команд (у `shared` — два файла), потом напечатайте его нужное число раз. Имя заголовка без каталогов — то, что после последнего `/` (`strrchr`). Первые два теста — настоящий вывод `cmake --install` для статической и для динамической библиотеки.
````
