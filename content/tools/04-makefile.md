---
id: tool-1-4
title: Первый Makefile
summary: Правило — цель, зависимости и команды; цель по умолчанию; как make решает, что пересобрать, по времени изменения файлов; ловушка .exe в Windows; .PHONY; ключи -n, -B, -k, -q, -C, --debug; сообщения missing separator, No rule to make target, Circular dependency.
sources: Mecklenburg R. «Managing Projects with GNU Make», 3-е изд. (2004), гл. 1 «How to Write a Simple Makefile», гл. 2 «Rules» (Explicit Rules, Phony Targets), гл. 12 «Debugging Makefiles», прил. A «Running make»; Zhirkov I. «Low-Level Programming» (2017), прил. B «Using Make»; руководство GNU make
---

В уроке [Сборка программы](#/l/building) `Makefile` был показан коротко. Здесь — как make принимает решения и как это проверить.

## Правило

`Makefile` состоит из правил:

```makefile
цель: зависимость1 зависимость2 ...
	команда
	команда
```

Каждая команда начинается с **табуляции**. Правило читается так: «чтобы получить цель, нужны зависимости; если цель устарела — выполнить команды». Make **ничего не знает** о Си: он не читает исходники и не догадывается, что `main.c` включает `stack.h`. Всё, что он знает, записано в правилах.

Тот же стек из трёх файлов:

```makefile
program.exe: main.o stack.o
	gcc main.o stack.o -o program.exe

main.o: main.c stack.h
	gcc -std=c11 -Wall -c main.c

stack.o: stack.c stack.h
	gcc -std=c11 -Wall -c stack.c

clean:
	rm -f main.o stack.o program.exe
```

Команда `make` без аргументов обновляет **первую** цель файла (цель по умолчанию), `make stack.o` — указанную. В MinGW программа называется `mingw32-make`. Make ищет файл `GNUmakefile`, `makefile` или `Makefile`, а другой файл можно указать ключом `-f имя`.

## Как make решает

Для цели make сначала обновляет каждую зависимость (рекурсивно, по её собственному правилу), а потом сравнивает **время изменения** файлов. Цель пересобирается, если:

- её файла нет;
- хотя бы одна зависимость новее неё (после того как саму зависимость обновили).

Файл без правила make считает исходником: если он есть — хорошо, если нет — ошибка.

```text
$ mingw32-make
gcc -std=c11 -Wall -c main.c
gcc -std=c11 -Wall -c stack.c
gcc main.o stack.o -o program.exe
$ mingw32-make
mingw32-make: 'program.exe' is up to date.
$ touch stack.c
$ mingw32-make
gcc -std=c11 -Wall -c stack.c
gcc main.o stack.o -o program.exe
$ touch stack.h
$ mingw32-make
gcc -std=c11 -Wall -c main.c
gcc -std=c11 -Wall -c stack.c
gcc main.o stack.o -o program.exe
```

`touch` ставит файлу текущее время, как будто его только что сохранили. Изменился `stack.c` — пересобирается только `stack.o` и программа. Изменился заголовок — оба объектных файла.

Отсюда же слабое место: если **забыть** зависимость (`main.o: main.c` без `stack.h`), make после правки заголовка не пересоберёт `main.o`. Два файла будут по-разному понимать одну и ту же структуру. Как поручить список заголовков самому gcc, показано в следующем уроке.

> [!WARNING]
> **Ловушка Windows.** Правило `program: main.o stack.o` с командой `gcc … -o program` выглядит правильно, но gcc в Windows создаёт файл `program.exe`. Файла `program` нет, поэтому make считает цель устаревшей и **каждый раз** заново компонует программу. Цель должна называться так же, как файл, который получается: `program.exe`. В переносимых `Makefile` пишут `program$(EXE)`, где `EXE = .exe` только для Windows.

## Ненастоящие цели: .PHONY

Цель `clean` не создаёт файла с именем `clean`. Поэтому её команды выполняются при каждом `make clean`, пока такой файл не появится:

```text
$ touch clean
$ mingw32-make clean
mingw32-make: 'clean' is up to date.
```

Файл `clean` существует, а зависимостей у цели нет — значит, она «свежая». Чтобы make не искал файл, цель объявляют ненастоящей:

```makefile
.PHONY: clean all test
```

Ненастоящая цель выполняется **всегда**, а цели, которые от неё зависят, всегда считаются устаревшими. Поэтому от `.PHONY` зависят только другие ненастоящие цели. Принято, что первая цель — `all` («собрать всё»), а также `clean`, `test`, `install`.

## Команды

- Каждую строку команды make запускает **отдельным** процессом оболочки. `cd build` в одной строке не действует на следующую; пишут `cd build && gcc …` в одну строку.
- Перед выполнением make печатает команду. `@` в начале строки этого не делает: `@echo Done`.
- `-` в начале строки — продолжать, даже если команда завершилась с ошибкой: `-rm stale.tmp`.
- Если команда вернула ненулевой код, make останавливается:

```text
stack.c: In function 'stack_size':
stack.c:21:1: error: expected ';' before '}' token
 }
 ^
Makefile:8: recipe for target 'stack.o' failed
mingw32-make: *** [stack.o] Error 1
```

> [!NOTE]
> Команды выполняет оболочка `sh`, если make находит её в `PATH` (например, из Git для Windows или MSYS2), иначе `cmd.exe`. От этого зависит, работают ли `rm -f` и `mkdir -p`. В `cmd.exe` их нет, там `del` и `mkdir` без ключей. Все примеры трека получены с `sh`.

## Ключи make, которые стоит знать

| Ключ | Что делает |
|---|---|
| `-n` | только напечатать команды, ничего не выполнять — проверить, что будет сделано |
| `-B` | считать устаревшим всё — пересобрать проект целиком |
| `-k` | при ошибке продолжать другие цели, которые от неё не зависят — увидеть все ошибки сразу |
| `-q` | ничего не печатать; код возврата 0, если всё свежее, 1 — если что-то устарело |
| `-s` | не печатать команды |
| `-C dir` | перейти в каталог `dir` и работать там |
| `-j N` | выполнять до N команд одновременно (следующий урок) |
| `-W файл` | считать файл только что изменённым: `make -n -W stack.h` покажет, что пересоберётся после правки заголовка |
| `--debug=b` | объяснить, почему каждая цель пересобирается |

`--debug=b` отвечает на вопрос «почему make это делает?»:

```text
$ touch main.c
$ mingw32-make --debug=b
...
Updating goal targets....
   Prerequisite 'main.c' is newer than target 'main.o'.
  Must remake target 'main.o'.
gcc -std=c11 -Wall -c main.c
  Successfully remade target file 'main.o'.
Must remake target 'program.exe'.
gcc main.o stack.o -o program.exe
```

## Сообщения make

```text
Makefile:2: *** missing separator.  Stop.
```

Строка 2 начинается с пробелов вместо табуляции. Чаще всего так бывает после копирования текста из браузера или из редактора, который заменяет табуляцию пробелами.

```text
mingw32-make: *** No rule to make target 'queue.h', needed by 'main.o'.  Stop.
```

Зависимости `queue.h` нет, и сделать её нечем: файл переименовали или удалили, а `Makefile` (или файл `.d` из следующего урока) не поправили.

```text
mingw32-make: Circular c <- a dependency dropped.
```

Цели зависят друг от друга по кругу (`a: b`, `b: c`, `c: a`). Make выбрасывает одну зависимость и продолжает, но такой `Makefile` надо исправить.

```quiz
? Make только что собрал программу. Вы изменили `stack.h`. Что пересоберётся по Makefile из урока?
+ main.o, stack.o и program.exe
- только stack.o и program.exe
- ничего: stack.h не компилируется
- только program.exe

? Почему правило `program: main.o` в Windows выполняется при каждом запуске make?
+ gcc создаёт program.exe, а файла program нет
- make в Windows не умеет сравнивать время
- нужно писать .PHONY: program
> Цель должна совпадать с именем файла, который получается.

? Зачем писать `.PHONY: clean`?
+ чтобы команды clean выполнялись, даже если появится файл с именем clean
- чтобы make удалил файл clean
- чтобы clean стала целью по умолчанию

? В правиле две строки: `cd build` и `gcc -c ../main.c`. В каком каталоге выполнится gcc?
+ в том же, где запущен make: каждая строка — отдельная оболочка
- в build
- make выдаст ошибку

? Какой ключ показывает команды, но ничего не выполняет?
+ -n
- -q
- -s
- -k
```

## Упражнения

````task
id: tool-ex-1-7
title: Упражнение T1-7. Что пересоберёт make
---
Модель решения make. Вход — время изменения файлов и правила:

- `имя=число` — файл существует, число — время его изменения; файлов, у которых времени нет, не существует;
- `цель: зависимости ;` — правило (команд в модели нет);
- `.PHONY: имена ;` — ненастоящие цели;
- `goal имя` — что просили собрать (как `make имя`); без него — цель первого правила.

Обновление цели: сначала по порядку обновить её зависимости. Зависимость без правила, которой нет, — ошибка: `make: *** No rule to make target 'x', needed by 'y'.  Stop.` — и программа завершается. Затем, если у цели есть правило:

- ненастоящая цель: `run имя: phony`;
- файла нет: `build имя: does not exist`;
- есть зависимость новее цели или ненастоящая зависимость: `build имя: зависимость is newer` (первая такая по порядку).

После `build` цель получает время «сейчас»: число на единицу больше всех, что уже были (в том числе выданных раньше). Каждая цель обновляется один раз. Если для цели, которую просили собрать, не было сделано ничего: `make: 'имя' is up to date.`

Чтение входа уже написано.
---starter
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_FILES 24
#define MAX_PREREQ 8

struct file {
    char name[20];
    long time;              /* modification time; -1: the file does not exist */
    int has_rule;
    int phony;
    int prereq[MAX_PREREQ]; /* numbers of the prerequisites */
    int nprereq;
    int visited;
};

static struct file files[MAX_FILES];
static int nfiles;
static int default_goal = -1;
static int command_goal = -1;   /* "goal name" on the input, like "make name" */
static long clock_now;          /* "now": later than every time on the input */

/* Number of a file, added on first sight (as a file that does not exist). */
static int file_index(const char *name)
{
    int i;

    for (i = 0; i < nfiles; i++) {
        if (strcmp(files[i].name, name) == 0) {
            return i;
        }
    }
    if (nfiles == MAX_FILES) {
        exit(1);
    }
    strncpy(files[nfiles].name, name, sizeof files[0].name - 1);
    files[nfiles].time = -1;
    return nfiles++;
}

/* Reads "main.c=10 main.o=15 program.exe: main.o stack.o ; .PHONY: clean ; goal clean". */
static void read_makefile(void)
{
    char tok[24];
    int target = -1, phony = 0;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);
        char *eq = strchr(tok, '=');

        if (strcmp(tok, ";") == 0) {
            target = -1;
            phony = 0;
        } else if (strcmp(tok, "goal") == 0 && scanf("%23s", tok) == 1) {
            command_goal = file_index(tok);
        } else if (strcmp(tok, ".PHONY:") == 0) {
            phony = 1;
        } else if (eq != NULL) {
            *eq = '\0';
            files[file_index(tok)].time = atol(eq + 1);
            if (atol(eq + 1) >= clock_now) {
                clock_now = atol(eq + 1) + 1;
            }
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            target = file_index(tok);
            files[target].has_rule = 1;
            if (default_goal < 0) {
                default_goal = target;
            }
        } else if (phony) {
            files[file_index(tok)].phony = 1;
        } else if (target >= 0 && files[target].nprereq < MAX_PREREQ) {
            files[target].prereq[files[target].nprereq++] = file_index(tok);
        }
    }
}

/* Brings file f up to date; returns 0 on success, -1 if make has to stop. */
static int update(int f)
{
    (void)f;
    return 0;
}

int main(void)
{
    int goal;

    read_makefile();
    if (default_goal < 0) {
        printf("make: *** No targets.  Stop.\n");
        return 0;
    }
    goal = command_goal >= 0 ? command_goal : default_goal;
    update(goal);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_FILES 24
#define MAX_PREREQ 8

struct file {
    char name[20];
    long time;              /* modification time; -1: the file does not exist */
    int has_rule;
    int phony;
    int prereq[MAX_PREREQ]; /* numbers of the prerequisites */
    int nprereq;
    int visited;
};

static struct file files[MAX_FILES];
static int nfiles;
static int default_goal = -1;
static int command_goal = -1;   /* "goal name" on the input, like "make name" */
static long clock_now;          /* "now": later than every time on the input */

/* Number of a file, added on first sight (as a file that does not exist). */
static int file_index(const char *name)
{
    int i;

    for (i = 0; i < nfiles; i++) {
        if (strcmp(files[i].name, name) == 0) {
            return i;
        }
    }
    if (nfiles == MAX_FILES) {
        exit(1);
    }
    strncpy(files[nfiles].name, name, sizeof files[0].name - 1);
    files[nfiles].time = -1;
    return nfiles++;
}

/* Reads "main.c=10 main.o=15 program.exe: main.o stack.o ; .PHONY: clean ; goal clean". */
static void read_makefile(void)
{
    char tok[24];
    int target = -1, phony = 0;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);
        char *eq = strchr(tok, '=');

        if (strcmp(tok, ";") == 0) {
            target = -1;
            phony = 0;
        } else if (strcmp(tok, "goal") == 0 && scanf("%23s", tok) == 1) {
            command_goal = file_index(tok);
        } else if (strcmp(tok, ".PHONY:") == 0) {
            phony = 1;
        } else if (eq != NULL) {
            *eq = '\0';
            files[file_index(tok)].time = atol(eq + 1);
            if (atol(eq + 1) >= clock_now) {
                clock_now = atol(eq + 1) + 1;
            }
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            target = file_index(tok);
            files[target].has_rule = 1;
            if (default_goal < 0) {
                default_goal = target;
            }
        } else if (phony) {
            files[file_index(tok)].phony = 1;
        } else if (target >= 0 && files[target].nprereq < MAX_PREREQ) {
            files[target].prereq[files[target].nprereq++] = file_index(tok);
        }
    }
}

/* Brings file f up to date; returns 0 on success, -1 if make has to stop. */
static int update(int f)
{
    struct file *t = &files[f];
    int i;

    if (t->visited) {
        return 0;
    }
    t->visited = 1;
    for (i = 0; i < t->nprereq; i++) {          /* prerequisites first */
        struct file *p = &files[t->prereq[i]];

        if (!p->has_rule && p->time < 0) {
            printf("make: *** No rule to make target '%s', needed by '%s'.  Stop.\n", p->name, t->name);
            return -1;
        }
        if (update(t->prereq[i]) < 0) {
            return -1;
        }
    }
    if (!t->has_rule) {
        return 0;                               /* a source file: nothing to do */
    }
    if (t->phony) {
        printf("run %s: phony\n", t->name);
        return 0;                               /* a phony target never gets a time */
    }
    if (t->time < 0) {
        printf("build %s: does not exist\n", t->name);
        t->time = clock_now++;
        return 0;
    }
    for (i = 0; i < t->nprereq; i++) {
        struct file *p = &files[t->prereq[i]];

        if (p->phony || p->time > t->time) {
            printf("build %s: %s is newer\n", t->name, p->name);
            t->time = clock_now++;
            return 0;
        }
    }
    return 0;
}

int main(void)
{
    int goal;
    long before;

    read_makefile();
    if (default_goal < 0) {
        printf("make: *** No targets.  Stop.\n");
        return 0;
    }
    goal = command_goal >= 0 ? command_goal : default_goal;
    before = clock_now;
    if (update(goal) == 0 && clock_now == before && !files[goal].phony) {
        printf("make: '%s' is up to date.\n", files[goal].name);
    }
    return 0;
}
---tests
stdin: main.c=10 stack.c=20 stack.h=5 main.o=15 stack.o=12 program.exe=16 program.exe: main.o stack.o ; main.o: main.c stack.h ; stack.o: stack.c stack.h ; clean: ; .PHONY: clean ;
stdout:
build stack.o: stack.c is newer
build program.exe: stack.o is newer
===
stdin: main.c=10 stack.c=11 stack.h=5 main.o=15 stack.o=12 program.exe=16 program.exe: main.o stack.o ; main.o: main.c stack.h ; stack.o: stack.c stack.h ; clean: ; .PHONY: clean ;
stdout:
make: 'program.exe' is up to date.
===
stdin: main.c=10 stack.c=11 stack.h=30 main.o=15 stack.o=12 program.exe=16 program.exe: main.o stack.o ; main.o: main.c stack.h ; stack.o: stack.c stack.h ;
stdout:
build main.o: stack.h is newer
build stack.o: stack.h is newer
build program.exe: main.o is newer
===
stdin: main.c=10 stack.c=11 stack.h=5 program.exe: main.o stack.o ; main.o: main.c stack.h ; stack.o: stack.c stack.h ;
stdout:
build main.o: does not exist
build stack.o: does not exist
build program.exe: does not exist
===
stdin: main.c=10 stack.c=11 main.o=15 stack.o=12 program.exe=16 program.exe: main.o stack.o ; main.o: main.c ; stack.o: stack.c ; clean: ; .PHONY: clean ; goal clean
stdout:
run clean: phony
===
stdin: main.c=10 stack.h=5 program.exe: main.o stack.o ; main.o: main.c stack.h ; stack.o: stack.c stack.h ;
stdout:
build main.o: does not exist
make: *** No rule to make target 'stack.c', needed by 'stack.o'.  Stop.
===
stdin: main.c=1 main.o=2 program.exe=3 program: main.o ; main.o: main.c ;
stdout:
build program: does not exist
===
stdin: app.exe=50 util.o=40 util.c=10 version.h=60 app.exe: util.o ; util.o: util.c ;
stdout:
make: 'app.exe' is up to date.
---hint
Порядок важен: сначала рекурсивно обновить все зависимости и только потом сравнивать время цели. Тогда зависимость, которую только что пересобрали, автоматически окажется «новее»: она получила время `clock_now`. Флаг `visited` нужен, чтобы общая зависимость (например, `stack.h`) не обрабатывалась дважды. Последний тест — ловушка из урока: `version.h` изменился, но о нём нет ни слова в правилах, и make ничего не пересобирает.
````

````task
id: tool-ex-1-8
title: Упражнение T1-8. Дерево зависимостей
---
Вход — правила `цель: зависимости ;`. Напечатайте дерево зависимостей, начиная с цели первого правила (цели по умолчанию): каждый файл на своей строке, с отступом в два пробела на каждый уровень.

- Цель с правилом, дерево которой уже напечатано выше, печатается с пометкой ` (see above)`, и её зависимости не повторяются. Файлы без правила печатаются каждый раз.
- Если файл встретился на пути от цели по умолчанию к самому себе, это круговая зависимость: печатается пометка ` (circular, dropped)`, и дальше эта ветка не идёт.

В конце — строка `N files, M without a rule`: сколько разных имён встретилось и у скольких из них нет правила.

Чтение правил уже написано.
---starter
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_FILES 24
#define MAX_PREREQ 8

struct file {
    char name[20];
    int has_rule;
    int prereq[MAX_PREREQ];
    int nprereq;
    int shown;              /* its subtree is already printed */
    int on_path;            /* it is on the way from the goal to the current file */
};

static struct file files[MAX_FILES];
static int nfiles;

static int file_index(const char *name)
{
    int i;

    for (i = 0; i < nfiles; i++) {
        if (strcmp(files[i].name, name) == 0) {
            return i;
        }
    }
    if (nfiles == MAX_FILES) {
        exit(1);
    }
    strncpy(files[nfiles].name, name, sizeof files[0].name - 1);
    return nfiles++;
}

/* Reads "program.exe: main.o stack.o ; main.o: main.c stack.h ;". */
static void read_rules(void)
{
    char tok[24];
    int target = -1;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            target = -1;
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            target = file_index(tok);
            files[target].has_rule = 1;
        } else if (target >= 0 && files[target].nprereq < MAX_PREREQ) {
            files[target].prereq[files[target].nprereq++] = file_index(tok);
        }
    }
}

int main(void)
{
    read_rules();
    /* print the tree from files[0] here */
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_FILES 24
#define MAX_PREREQ 8

struct file {
    char name[20];
    int has_rule;
    int prereq[MAX_PREREQ];
    int nprereq;
    int shown;              /* its subtree is already printed */
    int on_path;            /* it is on the way from the goal to the current file */
};

static struct file files[MAX_FILES];
static int nfiles;

static int file_index(const char *name)
{
    int i;

    for (i = 0; i < nfiles; i++) {
        if (strcmp(files[i].name, name) == 0) {
            return i;
        }
    }
    if (nfiles == MAX_FILES) {
        exit(1);
    }
    strncpy(files[nfiles].name, name, sizeof files[0].name - 1);
    return nfiles++;
}

/* Reads "program.exe: main.o stack.o ; main.o: main.c stack.h ;". */
static void read_rules(void)
{
    char tok[24];
    int target = -1;

    while (scanf("%23s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            target = -1;
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            target = file_index(tok);
            files[target].has_rule = 1;
        } else if (target >= 0 && files[target].nprereq < MAX_PREREQ) {
            files[target].prereq[files[target].nprereq++] = file_index(tok);
        }
    }
}

/* Prints file f and, the first time, everything it depends on. */
static void show(int f, int depth)
{
    struct file *t = &files[f];
    int i;

    printf("%*s%s", depth * 2, "", t->name);
    if (t->on_path) {
        printf(" (circular, dropped)\n");
        return;
    }
    if (t->has_rule && t->shown) {
        printf(" (see above)\n");
        return;
    }
    printf("\n");
    t->shown = 1;
    t->on_path = 1;
    for (i = 0; i < t->nprereq; i++) {
        show(t->prereq[i], depth + 1);
    }
    t->on_path = 0;
}

int main(void)
{
    int i, no_rule = 0;

    read_rules();
    if (nfiles == 0) {
        return 0;
    }
    show(0, 0);                         /* the first target is the default goal */
    for (i = 0; i < nfiles; i++) {
        no_rule += !files[i].has_rule;
    }
    printf("%d files, %d without a rule\n", nfiles, no_rule);
    return 0;
}
---tests
stdin: program.exe: main.o stack.o queue.o ; main.o: main.c stack.h queue.h ; stack.o: stack.c stack.h ; queue.o: queue.c queue.h stack.h ;
stdout:
program.exe
  main.o
    main.c
    stack.h
    queue.h
  stack.o
    stack.c
    stack.h
  queue.o
    queue.c
    queue.h
    stack.h
9 files, 5 without a rule
===
stdin: all: app test ; app: lib.a main.o ; test: lib.a test.o ; lib.a: a.o b.o ;
stdout:
all
  app
    lib.a
      a.o
      b.o
    main.o
  test
    lib.a (see above)
    test.o
8 files, 4 without a rule
===
stdin: a: b ; b: c ; c: a d ;
stdout:
a
  b
    c
      a (circular, dropped)
      d
4 files, 1 without a rule
---hint
Обход в глубину. `printf("%*s", depth * 2, "")` печатает `depth * 2` пробелов. Флаг `on_path` ставится перед обходом зависимостей и снимается после: так он отмечает только файлы на текущем пути, а не все, что уже встречались. `shown` не снимается никогда.
````
