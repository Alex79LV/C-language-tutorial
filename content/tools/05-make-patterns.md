---
id: tool-1-5
title: Переменные, шаблоны и зависимости
summary: Переменные make — = и :=, ?= и +=, переменные из командной строки и окружения; CC, CFLAGS, CPPFLAGS, LDLIBS; автоматические переменные $@ $< $^ $* $?; шаблонные правила %.o: %.c; функции wildcard, patsubst, notdir, addprefix; зависимости от заголовков через -MMD -MP; каталог сборки и order-only зависимости; make -j.
sources: Mecklenburg R. «Managing Projects with GNU Make», 3-е изд. (2004), гл. 2 «Rules» (Pattern Rules, Automatic Variables, Automatic Dependency Generation), гл. 3 «Variables and Macros», гл. 4 «Functions», гл. 8 «C and C++» (Separating Source and Binary, Dependency Generation); руководство GNU make; документация GCC, «Options Controlling the Preprocessor» (-MMD, -MP)
---

`Makefile` из прошлого урока на каждый `.c` повторяет одно и то же правило. В проекте из сотни файлов так писать нельзя. Здесь — средства, которые сводят `Makefile` к двум десяткам строк, причём новый файл в `src/` попадает в сборку без правок.

## Переменные

```makefile
CC     = gcc
CFLAGS = -std=c11 -Wall -Wextra -g

stack.o: stack.c stack.h
	$(CC) $(CFLAGS) -c stack.c
```

Значение подставляется как текст: `$(CFLAGS)` или `${CFLAGS}`. Имя из одной буквы можно писать без скобок, но `$CFLAGS` — это `$(C)` и строка `FLAGS`.

Присваиваний четыре вида:

| Запись | Когда вычисляется правая часть |
|---|---|
| `A = текст` | при **каждом** использовании `A` (рекурсивная переменная) |
| `A := текст` | один раз, в момент присваивания (простая переменная) |
| `A ?= текст` | только если `A` ещё не задана |
| `A += текст` | дописать через пробел |

Разница между `=` и `:=` видна, когда переменная меняется позже:

```makefile
OPT   = -O0
LATE  = -std=c11 $(OPT)
EARLY := -std=c11 $(OPT)
OPT   = -O2
FLAGS ?= -g
FLAGS += -Wall

all:
	@echo LATE = $(LATE)
	@echo EARLY = $(EARLY)
	@echo FLAGS = $(FLAGS)
```

```text
$ mingw32-make
LATE = -std=c11 -O2
EARLY = -std=c11 -O0
FLAGS = -g -Wall
$ mingw32-make FLAGS=-g3
LATE = -std=c11 -O2
EARLY = -std=c11 -O0
FLAGS = -g3
$ FLAGS=-pg mingw32-make
LATE = -std=c11 -O2
EARLY = -std=c11 -O0
FLAGS = -pg -Wall
```

Переменная из **командной строки** (`make FLAGS=-g3`) сильнее любых присваиваний в файле, даже `+=`. Переменная **окружения** слабее: `?=` её не трогает, а `+=` дописывает к ней. `:=` предсказуемее и быстрее, поэтому её советуют везде, где не нужна поздняя подстановка.

Имена, которые принято использовать (их понимают и встроенные правила make):

| Переменная | Что в ней |
|---|---|
| `CC` | компилятор Си |
| `CFLAGS` | ключи компилятора: `-std`, `-W…`, `-O`, `-g` |
| `CPPFLAGS` | ключи препроцессора: `-I`, `-D`, `-MMD` |
| `LDFLAGS` | ключи компоновщика: `-L`, `-Wl,…` |
| `LDLIBS` | библиотеки: `-lm` (в конце команды, см. [Библиотеки](#/l/tool-1-3)) |

## Автоматические переменные

Внутри команд make заполняет переменные с короткими именами:

| Переменная | Значение |
|---|---|
| `$@` | цель |
| `$<` | первая зависимость |
| `$^` | все зависимости без повторов |
| `$+` | все зависимости, как записаны (с повторами — нужно для библиотек) |
| `$?` | зависимости новее цели |
| `$*` | основа (stem) — то, что совпало с `%` в шаблонном правиле |

```makefile
program.exe: main.o stack.o
	$(CC) $(LDFLAGS) $^ $(LDLIBS) -o $@
```

## Шаблонные правила

Правило с `%` подходит ко многим целям сразу:

```makefile
%.o: %.c
	$(CC) $(CPPFLAGS) $(CFLAGS) -c $< -o $@
```

«Любой `X.o` получается из `X.c`». Когда make нужен `stack.o`, а явного правила для него нет, он находит шаблон, `%` совпадает со `stack`, и зависимостью становится `stack.c`. У make есть и встроенные правила, в том числе почти такое же для `%.o`. Посмотреть их можно командой `make -p`. Но лучше писать своё правило, чтобы было видно, как собирается проект.

## Функции

Функции make работают со списками слов, разделённых пробелами:

| Функция | Что делает |
|---|---|
| `$(wildcard src/*.c)` | список существующих файлов по маске |
| `$(patsubst src/%.c,build/%.o,список)` | заменить по шаблону каждое слово |
| `$(список:.c=.o)` | сокращение для замены окончания |
| `$(notdir src/a.c)` | `a.c` — без каталога |
| `$(basename a.c)` | `a` — без расширения |
| `$(addprefix -I,inc lib)` | `-Iinc -Ilib` |
| `$(filter %.c,список)`, `$(filter-out …)` | оставить или выбросить слова по шаблону |
| `$(shell команда)` | вывод команды |

В `patsubst` особый смысл имеет только **первый** `%`. Он совпадает с любым текстом, даже с пустым и с косой чертой. Слова, которые не подходят под шаблон, остаются как были. Проверено на make 3.82:

```text
$(patsubst %.c,%.o,main.c util.c readme.txt .c)                 → main.o util.o readme.txt .o
$(patsubst src/%.c,build/%.o,src/main.c lib/x.c src/sub/b.c)    → build/main.o lib/x.c build/sub/b.o
$(patsubst main.c,app.c,main.c mainx.c)                         → app.c mainx.c
```

## Зависимости от заголовков: -MMD -MP

Списки заголовков в правилах устаревают, как только кто-то добавит `#include`. Пусть их пишет компилятор: он и так читает каждый заголовок.

- `-MMD` — при компиляции записать рядом с `.o` файл `.d` с правилом зависимостей (только от своих заголовков, без системных: `-MD` включил бы и `stdio.h`);
- `-MP` — добавить для каждого заголовка пустое правило. Без него после удаления заголовка make остановится с `No rule to make target 'stack.h'`.

```text
$ cat build/main.d
build/main.o: src/main.c src/stack.h

src/stack.h:
```

`-include $(OBJ:.o=.d)` подключает все `.d` в `Makefile`. Знак `-` значит «не ругаться, если файла нет»: при первой сборке их ещё нет, но тогда пересобирается всё и так.

## Всё вместе

Исходники лежат в `src/`, а всё, что получается при сборке, — в `build/`. Удалить результаты — удалить один каталог.

```makefile
CC       := gcc
CFLAGS   := -std=c11 -Wall -Wextra -g
CPPFLAGS := -MMD -MP
BUILD    := build
SRC      := $(wildcard src/*.c)
OBJ      := $(patsubst src/%.c,$(BUILD)/%.o,$(SRC))
TARGET   := $(BUILD)/program.exe

$(TARGET): $(OBJ)
	$(CC) $^ -o $@

$(BUILD)/%.o: src/%.c | $(BUILD)
	$(CC) $(CPPFLAGS) $(CFLAGS) -c $< -o $@

$(BUILD):
	mkdir -p $@

-include $(OBJ:.o=.d)

.PHONY: clean show
clean:
	rm -rf $(BUILD)

show:
	@echo SRC = $(SRC)
	@echo OBJ = $(OBJ)
```

```text
$ mingw32-make show
SRC = src/main.c src/queue.c src/stack.c
OBJ = build/main.o build/queue.o build/stack.o
$ mingw32-make
mkdir -p build
gcc -MMD -MP -std=c11 -Wall -Wextra -g -c src/main.c -o build/main.o
gcc -MMD -MP -std=c11 -Wall -Wextra -g -c src/queue.c -o build/queue.o
gcc -MMD -MP -std=c11 -Wall -Wextra -g -c src/stack.c -o build/stack.o
gcc build/main.o build/queue.o build/stack.o -o build/program.exe
$ touch src/stack.h
$ mingw32-make
gcc -MMD -MP -std=c11 -Wall -Wextra -g -c src/main.c -o build/main.o
gcc -MMD -MP -std=c11 -Wall -Wextra -g -c src/stack.c -o build/stack.o
gcc build/main.o build/queue.o build/stack.o -o build/program.exe
```

После правки `stack.h` пересобрались `main.o` и `stack.o`, а `queue.o`, который этот заголовок не включает, — нет. Ни одного имени заголовка в `Makefile` нет: всё взято из файлов `.d`.

Вертикальная черта в `$(BUILD)/%.o: src/%.c | $(BUILD)` отделяет **order-only** зависимость. Каталог должен существовать раньше, чем в него пишут, но его время не сравнивается: оно меняется при каждом новом файле внутри, и с обычной зависимостью все `.o` пересобирались бы снова и снова.

Вариант сборки выбирают из командной строки: `make CFLAGS="-std=c11 -O2"`. Но учтите: make не знает, что ключи поменялись, и уже собранные `.o` не пересоберёт. Поэтому для отладочной и выпускной сборки делают разные каталоги (`BUILD := build/debug` и `build/release`). CMake из следующей части делает это сам.

## Параллельная сборка: -j

`make -j4` выполняет до четырёх команд одновременно: `main.o`, `queue.o` и `stack.o` друг от друга не зависят. На многоядерном компьютере сборка ускоряется почти во столько раз. Верная параллельная сборка требует **полных** зависимостей. Если правило забыло зависимость, при `-j` make может начать его раньше, чем готов нужный файл, и сборка будет иногда падать без видимой причины.

```quiz
? Чем отличается `A := $(B)` от `A = $(B)`, если B потом изменится?
+ := запомнит старое значение B, = подставит новое при каждом использовании
- ничем
- := нельзя использовать с другими переменными
- = вычисляется один раз

? Что будет в `$<` и `$^` для правила `app.exe: main.o util.o util.o`?
+ $< — main.o, $^ — main.o util.o
- $< — app.exe, $^ — main.o util.o util.o
- $< — util.o, $^ — main.o
> $^ убирает повторы, $+ — нет.

? Зачем ключ `-MP`?
+ чтобы удалённый заголовок не останавливал make с No rule to make target
- чтобы gcc работал параллельно
- чтобы в .d попали системные заголовки

? `make CFLAGS=-O2` после обычной сборки ничего не пересобрал. Почему?
+ make сравнивает только время файлов, о смене ключей он не знает
- переменная из командной строки игнорируется
- -O2 не меняет объектные файлы

? Что значит `|` в списке зависимостей?
+ дальше order-only зависимости: они должны существовать, но их время не сравнивается
- «или»: хватит любой зависимости
- конец списка, дальше комментарий
```

## Упражнения

````task
id: tool-ex-1-9
title: Упражнение T1-9. Функция patsubst
---
Напишите функцию make `$(patsubst шаблон,замена,слова)`. Вход: шаблон, замена, затем слова. Выход: результат для каждого слова, через один пробел, на одной строке.

Правила (как в GNU make):

- в шаблоне особый смысл имеет только **первый** `%`. Слово подходит, если начинается с того, что стоит перед `%`, и кончается тем, что стоит после него. То, что между ними (основа), может быть любым, даже пустым;
- если `%` в шаблоне нет, слово подходит, только если совпадает с шаблоном целиком;
- подошедшее слово заменяется на замену, в которой первый `%` (если он есть) заменён основой;
- слово, которое не подошло, остаётся как было.
---starter
#include <stdio.h>
#include <string.h>

/* Like $(patsubst pattern,replacement,word) for one word: writes the result to out. */
static void patsubst(const char *pattern, const char *replacement, const char *word,
                     char *out, size_t size)
{
    (void)pattern;
    (void)replacement;
    snprintf(out, size, "%s", word);
}

int main(void)
{
    char pattern[64], replacement[64], word[64], out[160];
    int first = 1;

    if (scanf("%63s %63s", pattern, replacement) != 2) {
        return 0;
    }
    while (scanf("%63s", word) == 1) {
        patsubst(pattern, replacement, word, out, sizeof out);
        printf("%s%s", first ? "" : " ", out);
        first = 0;
    }
    printf("\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/*
 * Like $(patsubst pattern,replacement,word) for one word: writes the result to out.
 * Only the first '%' of the pattern is a wildcard; it matches any text, even an empty one.
 */
static void patsubst(const char *pattern, const char *replacement, const char *word,
                     char *out, size_t size)
{
    const char *pct = strchr(pattern, '%');
    const char *rpct = strchr(replacement, '%');
    size_t wlen = strlen(word), pre, post;

    if (pct == NULL) {                                  /* no wildcard: the whole word */
        snprintf(out, size, "%s", strcmp(pattern, word) == 0 ? replacement : word);
        return;
    }
    pre = (size_t)(pct - pattern);
    post = strlen(pct + 1);
    if (wlen < pre + post || strncmp(word, pattern, pre) != 0
        || strcmp(word + wlen - post, pct + 1) != 0) {
        snprintf(out, size, "%s", word);                /* no match: unchanged */
        return;
    }
    if (rpct == NULL) {
        snprintf(out, size, "%s", replacement);
    } else {                                            /* text before %, the stem, text after % */
        snprintf(out, size, "%.*s%.*s%s", (int)(rpct - replacement), replacement,
                 (int)(wlen - pre - post), word + pre, rpct + 1);
    }
}

int main(void)
{
    char pattern[64], replacement[64], word[64], out[160];
    int first = 1;

    if (scanf("%63s %63s", pattern, replacement) != 2) {
        return 0;
    }
    while (scanf("%63s", word) == 1) {
        patsubst(pattern, replacement, word, out, sizeof out);
        printf("%s%s", first ? "" : " ", out);
        first = 0;
    }
    printf("\n");
    return 0;
}
---tests
stdin: %.c %.o main.c util.c readme.txt .c
stdout:
main.o util.o readme.txt .o
===
stdin: src/%.c build/%.o src/main.c lib/x.c src/a.c src/sub/b.c
stdout:
build/main.o lib/x.c build/a.o build/sub/b.o
===
stdin: main.c app.c main.c mainx.c
stdout:
app.c mainx.c
===
stdin: %.c out.o a.c b.h
stdout:
out.o b.h
===
stdin: % lib/%.a m log
stdout:
lib/m.a lib/log.a
===
stdin: a%b%c <%> axbyc aXbc ab%c
stdout:
axbyc aXbc <>
---hint
Слово подходит, если оно не короче `pre + post` (длины частей шаблона до и после `%`), начинается с первой части (`strncmp`) и кончается второй (`strcmp` от `word + wlen - post`). Основа — `wlen - pre - post` знаков начиная с `word + pre`. Напечатать кусок строки помогает `%.*s`: `printf("%.*s", n, s)` выводит не больше `n` знаков.
````

````task
id: tool-ex-1-10
title: Упражнение T1-10. Автоматические переменные
---
Вход — шаблонное правило `цель: зависимости ;` и за ним имена целей, как в команде `make build/stack.o`. Например: `build/%.o: src/%.c src/%.h config.h ; build/stack.o`.

Для каждой цели найдите основу: цель должна начинаться с того, что стоит в шаблоне цели перед `%`, и кончаться тем, что стоит после. В отличие от `patsubst`, в шаблонном правиле основа **не может быть пустой**. Если цель не подходит, напечатайте `make: *** No rule to make target 'имя'.` Иначе подставьте основу вместо `%` в каждую зависимость (в каждой не больше одного `%`) и напечатайте пять строк:

```text
$@ = цель
$* = основа
$< = первая зависимость
$^ = зависимости без повторов, через пробел
$+ = все зависимости, через пробел
```

После знака `=` в строках `$^` и `$+` перед каждым словом стоит один пробел. Чтение правила уже написано.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_PREREQ 8

static char target_pattern[48];
static char prereqs[MAX_PREREQ][48];
static int nprereqs;

/* Prints the automatic variables of the pattern rule for one target. */
static void show(const char *target)
{
    printf("make: *** No rule to make target '%s'.\n", target);
}

/* Reads "build/%.o: src/%.c src/%.h config.h ; build/stack.o build/x.c". */
int main(void)
{
    char tok[48];
    size_t len;

    if (scanf("%47s", tok) != 1 || (len = strlen(tok)) < 2 || tok[len - 1] != ':') {
        return 0;
    }
    tok[len - 1] = '\0';
    strcpy(target_pattern, tok);
    while (scanf("%47s", tok) == 1 && strcmp(tok, ";") != 0) {
        if (nprereqs < MAX_PREREQ) {
            strcpy(prereqs[nprereqs++], tok);
        }
    }
    while (scanf("%47s", tok) == 1) {
        show(tok);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_PREREQ 8

static char target_pattern[48];
static char prereqs[MAX_PREREQ][48];
static int nprereqs;

/* Stem of target for the pattern (non-empty), copied to stem; 0 if it does not match. */
static int match(const char *target, char *stem, size_t size)
{
    const char *pct = strchr(target_pattern, '%');
    size_t tlen = strlen(target), pre, post;

    if (pct == NULL) {
        return 0;
    }
    pre = (size_t)(pct - target_pattern);
    post = strlen(pct + 1);
    if (tlen <= pre + post || strncmp(target, target_pattern, pre) != 0
        || strcmp(target + tlen - post, pct + 1) != 0) {
        return 0;
    }
    snprintf(stem, size, "%.*s", (int)(tlen - pre - post), target + pre);
    return 1;
}

/* A prerequisite with its first '%' replaced by the stem. */
static void expand(const char *prereq, const char *stem, char *out, size_t size)
{
    const char *pct = strchr(prereq, '%');

    if (pct == NULL) {
        snprintf(out, size, "%s", prereq);
    } else {
        snprintf(out, size, "%.*s%s%s", (int)(pct - prereq), prereq, stem, pct + 1);
    }
}

/* Prints the automatic variables of the pattern rule for one target. */
static void show(const char *target)
{
    char stem[48], list[MAX_PREREQ][96];
    int i, k;

    if (!match(target, stem, sizeof stem)) {
        printf("make: *** No rule to make target '%s'.\n", target);
        return;
    }
    for (i = 0; i < nprereqs; i++) {
        expand(prereqs[i], stem, list[i], sizeof list[i]);
    }
    printf("$@ = %s\n", target);
    printf("$* = %s\n", stem);
    printf("$< = %s\n", nprereqs > 0 ? list[0] : "");
    printf("$^ =");
    for (i = 0; i < nprereqs; i++) {
        int seen = 0;

        for (k = 0; k < i; k++) {
            seen |= strcmp(list[k], list[i]) == 0;
        }
        if (!seen) {
            printf(" %s", list[i]);
        }
    }
    printf("\n$+ =");
    for (i = 0; i < nprereqs; i++) {
        printf(" %s", list[i]);
    }
    printf("\n");
}

/* Reads "build/%.o: src/%.c src/%.h config.h ; build/stack.o build/x.c". */
int main(void)
{
    char tok[48];
    size_t len;

    if (scanf("%47s", tok) != 1 || (len = strlen(tok)) < 2 || tok[len - 1] != ':') {
        return 0;
    }
    tok[len - 1] = '\0';
    strcpy(target_pattern, tok);
    while (scanf("%47s", tok) == 1 && strcmp(tok, ";") != 0) {
        if (nprereqs < MAX_PREREQ) {
            strcpy(prereqs[nprereqs++], tok);
        }
    }
    while (scanf("%47s", tok) == 1) {
        show(tok);
    }
    return 0;
}
---tests
stdin: build/%.o: src/%.c src/%.h config.h config.h ; build/stack.o
stdout:
$@ = build/stack.o
$* = stack
$< = src/stack.c
$^ = src/stack.c src/stack.h config.h
$+ = src/stack.c src/stack.h config.h config.h
===
stdin: build/%.o: src/%.c src/%.h config.h config.h ; build/x.c build/.o
stdout:
make: *** No rule to make target 'build/x.c'.
make: *** No rule to make target 'build/.o'.
===
stdin: lib%.a: %_1.o %_2.o %_1.o ; libmath.a libnet.a lib.a
stdout:
$@ = libmath.a
$* = math
$< = math_1.o
$^ = math_1.o math_2.o
$+ = math_1.o math_2.o math_1.o
$@ = libnet.a
$* = net
$< = net_1.o
$^ = net_1.o net_2.o
$+ = net_1.o net_2.o net_1.o
make: *** No rule to make target 'lib.a'.
---hint
Отличие от `patsubst` — одно условие: длина цели должна быть **строго** больше `pre + post`. Повторы для `$^` проще всего отбросить так: слово печатается, если ни одно слово перед ним не совпадает с ним.
````
