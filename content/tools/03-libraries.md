---
id: tool-1-3
title: Библиотеки
summary: Статическая библиотека — архив объектных файлов (ar, индекс имён); ключи -L и -l; почему важен порядок библиотек и как компоновщик просматривает архив; взаимные зависимости и --start-group; DLL в Windows, библиотека импорта .dll.a и выбор между ней и .a; -static.
sources: Amini K. «Extreme C» (2019), гл. 3 «Object Files» (Static libraries, Dynamic libraries); Zhirkov I. «Low-Level Programming» (2017), гл. 15 «Shared Objects and Code Models»; документация GNU ld (ключи -l, -L, --start-group) и GNU binutils (ar)
---

Код, который нужен многим программам, собирают в **библиотеку**. В Си их два вида: статическая (`.a`, в Windows у MSVC — `.lib`) — её код копируется в программу при компоновке, и динамическая (`.dll` в Windows, `.so` в Linux) — её код подгружается при запуске программы.

## Статическая библиотека — это архив

Статическая библиотека — просто архив объектных файлов с оглавлением. Делает его программа `ar`:

```text
$ gcc -std=c11 -c stack.c
$ ar rcs libstack.a stack.o
$ ar t libstack.a
stack.o
$ nm -s libstack.a
Archive index:
_stack_push in stack.o
_stack_pop in stack.o
_stack_size in stack.o
...
```

Буквы `rcs` значат: `r` — добавить файлы (заменить, если такие уже есть), `c` — создать архив без лишних вопросов, `s` — записать индекс имён. По индексу компоновщик быстро находит, в каком члене архива определено нужное имя.

Имя файла обязательно начинается с `lib`. Ключ `-lstack` означает «найти `libstack.a`», а `-L.` добавляет текущий каталог к местам поиска:

```text
$ gcc main.o -L. -lstack -o program
$ ./program
top 20, left 1
```

`-lm` из прошлых частей — это `libm.a` в каталоге `lib` компилятора. В MinGW он пустой (`libm_dummy.o`): математические функции уже лежат в библиотеке `msvcrt`. В Linux `-lm` действительно нужен.

## Порядок имеет значение

Та же команда, только библиотека указана раньше файла:

```text
$ gcc -L. -lstack main.o -o program
main.o:main.c:(.text+0x3f): undefined reference to `stack_push'
main.o:main.c:(.text+0x4b): undefined reference to `stack_push'
main.o:main.c:(.text+0x50): undefined reference to `stack_pop'
main.o:main.c:(.text+0x59): undefined reference to `stack_size'
collect2.exe: error: ld returned 1 exit status
```

Компоновщик GNU проходит аргументы **слева направо один раз** и ведёт список имён, которые пока не определены:

- объектный файл `.o` он берёт целиком: имена из него становятся определёнными, а его `U` добавляются к неопределённым;
- в архиве `.a` он берёт **только те члены**, которые определяют какое-нибудь неопределённое сейчас имя. Взятый член может потребовать новые имена, поэтому архив просматривается повторно, пока из него берётся хоть что-то. Затем компоновщик идёт дальше и к этому архиву уже не возвращается.

Когда очередь дошла до `-lstack`, список неопределённых был пуст. Ничего не взято, а `main.o`, который пришёл потом, остался без функций. Отсюда правило: **библиотеки — после файлов, которые их используют**, а библиотека, которая зависит от другой, — перед ней.

Допустим, `libparse.a` вызывает `log_line` из `liblog.a`:

```text
$ gcc main.o -L. -lparse -llog -o ok
$ ./ok
hello
$ gcc main.o -L. -llog -lparse -o bad
./libparse.a(parse.o):parse.c:(.text+0xd): undefined reference to `log_line'
collect2.exe: error: ld returned 1 exit status
```

Сообщение называет член архива: `libparse.a(parse.o)`.

Из архива член берётся **целиком**. Если в `extra.o` своя `stack_size`, а программе нужна `stack_push` из `libstack.a`, компоновщик возьмёт весь `stack.o` и получит две `stack_size`:

```text
$ gcc main.o extra.o -L. -lstack -o program
./libstack.a(stack.o):stack.c:(.text+0x56): multiple definition of `stack_size'
extra.o:extra.c:(.text+0x0): first defined here
```

Поэтому в библиотеках часто делают **одну функцию на файл**: тогда в программу попадает только то, что она вызывает. Так устроены `libc` и `libmingwex.a` из MinGW: в последней 371 объектный файл.

## Взаимные зависимости

Если `liba` вызывает `libb`, а `libb` — `liba`, правильного порядка нет. Можно указать библиотеку дважды (`-la -lb -la`) или попросить компоновщик просматривать группу по кругу, пока что-то берётся:

```text
$ gcc main.o -L. -Wl,--start-group -llog -lparse -Wl,--end-group -o g
$ ./g
hello
```

Группа медленнее: компоновщик ходит по архивам несколько раз. Но главное — взаимная зависимость двух библиотек обычно говорит о том, что их границу провели неудачно (см. [Модули](#/l/modules)).

## Динамическая библиотека (DLL)

Код DLL не копируется в программу. В программе записано только «нужна `log.dll`, из неё функция `log_line`», и Windows загружает библиотеку при запуске.

```text
$ gcc -shared log.o -o bin/log.dll -Wl,--out-implib,lib/liblog.dll.a
$ gcc main.o -Llib -lparse -llog -o bin/app
$ objdump -p bin/app.exe | grep "DLL Name"
	DLL Name: KERNEL32.dll
	DLL Name: msvcrt.dll
	DLL Name: msvcrt.dll
	DLL Name: log.dll
```

- `-shared` собирает DLL вместо программы.
- `--out-implib` записывает **библиотеку импорта** `liblog.dll.a`: маленький архив с заглушками, через которые программа обращается к DLL. `nm` показывает в нём `T _log_line` и `I __imp__log_line` — ячейку, куда Windows при загрузке впишет настоящий адрес.
- Если в одном каталоге лежат и `liblog.dll.a`, и `liblog.a`, ключ `-llog` в MinGW выбирает **`.dll.a`**. Для статической сборки нужен ключ `-static` или полное имя файла в команде.

Программа без своей DLL не запускается. Windows показывает окно «Не удаётся продолжить выполнение кода, поскольку система не обнаружила log.dll», а программа завершается с кодом `0xC0000135`. DLL ищется в папке программы, в системных папках и по `PATH`. Поэтому DLL обычно кладут рядом с `.exe`. Сама `msvcrt.dll` — библиотека Си из Windows: она есть на любом компьютере, и программы MinGW используют её.

| | Статическая `.a` | Динамическая `.dll` |
|---|---|---|
| Код в программе | копия нужных членов | только ссылки |
| Нужна при запуске | нет | да, рядом или по `PATH` |
| Исправить ошибку в библиотеке | пересобрать все программы | заменить один файл |
| Микроконтроллер | обычный случай | почти не бывает |

> [!EMBEDDED]
> В прошивке динамических библиотек обычно нет: всё собирается в один образ. Порядок `-l` там тот же. Типичная команда заканчивается так: `… -Wl,--start-group -lc -lm -lnosys -Wl,--end-group`. Библиотеки `libc` (newlib) и `libnosys` (заглушки системных вызовов) ссылаются друг на друга, поэтому их и берут группой.

```quiz
? Что делает команда `ar rcs libmath.a add.o mul.o`?
+ создаёт архив из двух объектных файлов с индексом имён
- компилирует add.c и mul.c
- создаёт DLL
- компонует программу

? Почему `gcc -lstack main.o` не находит функции стека?
+ когда компоновщик дошёл до библиотеки, ему ещё ничего не было нужно, а к архивам он не возвращается
- -l можно писать только в конце
- нужно писать -l libstack.a
> Порядок важен только для архивов: объектные файлы берутся всегда.

? `libnet` вызывает функции `libcrypto`. Какой порядок правильный?
+ gcc main.o -lnet -lcrypto
- gcc main.o -lcrypto -lnet
- gcc -lnet -lcrypto main.o

? Программе нужна одна функция из `util.o` в архиве. Что попадёт в программу?
+ весь util.o со всеми его функциями и переменными
- только эта функция
- весь архив

? Что такое `liblog.dll.a`?
+ библиотека импорта: заглушки, через которые программа вызывает log.dll
- статическая версия log.dll
- сама DLL под другим именем
```

## Упражнения

````task
id: tool-ex-1-5
title: Упражнение T1-5. Один проход компоновщика
---
Модель того, как `ld` просматривает командную строку. Вход — аргументы по порядку:

- `имя.o` без библиотеки — объектный файл из командной строки;
- `-lимя` начинает библиотеку, за ним идут её члены `имя.o`, конец библиотеки — `;`;
- после каждого `.o` идут его имена: `T:имя` — определяет, `U:имя` — нужно.

Пример: `main.o T:main U:parse -lparse parse.o T:parse U:log_line ; -llog log.o T:log_line ;`.

Программа проходит аргументы слева направо и печатает, что сделано:

- объектный файл берётся всегда: `use main.o`;
- в библиотеке берётся каждый ещё не взятый член, который определяет хотя бы одно имя из списка неопределённых: `pull parse.o from -lparse for `parse'` (имя — первое такое имя этого члена). Члены библиотеки просматриваются по порядку, и проход повторяется, пока что-то берётся;
- если из библиотеки не взято ничего: `skip -lимя: nothing needed`.

Взятые имена убираются из списка неопределённых, а новые `U` добавляются в его конец, если они ещё не определены. В конце для каждого оставшегося имени, кроме функций библиотеки Си (`printf`, `puts`, `malloc`, `free`, `strlen`, `memcpy`), печатается `undefined reference to `имя'`, а затем `link failed` или `link ok`.

Чтение командной строки и функция `use` уже написаны.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 16        /* objects on the command line and library members */
#define MAX_SYMS  8
#define MAX_NAMES 64

struct object {
    char name[16];          /* parse.o */
    char lib[16];           /* "" for an object on the command line, else "-lparse" */
    char defs[MAX_SYMS][24];
    int ndefs;
    char needs[MAX_SYMS][24];
    int nneeds;
    int pulled;             /* already part of the program */
};

static struct object items[MAX_ITEMS];
static int nitems;

/* Names the C library provides (the linker adds it last). */
static const char *const libc[] = { "printf", "puts", "malloc", "free", "strlen", "memcpy" };

/* Reads "main.o T:main U:parse -lparse parse.o T:parse U:log ; -llog log.o T:log ;". */
static void read_command_line(void)
{
    char tok[32], lib[16] = "";

    while (scanf("%31s", tok) == 1) {
        size_t len = strlen(tok);
        struct object *o = &items[nitems > 0 ? nitems - 1 : 0];

        if (strcmp(tok, ";") == 0) {
            lib[0] = '\0';                              /* the library ends */
        } else if (tok[0] == '-' && tok[1] == 'l') {
            strncpy(lib, tok, sizeof lib - 1);
        } else if (len > 2 && strcmp(tok + len - 2, ".o") == 0 && nitems < MAX_ITEMS) {
            o = &items[nitems++];
            strncpy(o->name, tok, sizeof o->name - 1);
            strcpy(o->lib, lib);
        } else if (len > 2 && tok[1] == ':' && nitems > 0) {
            if (tok[0] == 'T' && o->ndefs < MAX_SYMS) {
                strncpy(o->defs[o->ndefs++], tok + 2, 23);
            } else if (tok[0] == 'U' && o->nneeds < MAX_SYMS) {
                strncpy(o->needs[o->nneeds++], tok + 2, 23);
            }
        }
    }
}

static char defined[MAX_NAMES][24], undefined[MAX_NAMES][24];
static int ndefined, nundefined;

static int find(char (*list)[24], int n, const char *name)
{
    int i;

    for (i = 0; i < n; i++) {
        if (strcmp(list[i], name) == 0) {
            return i;
        }
    }
    return -1;
}

/* Adds an object to the program: its names become defined, its needs undefined. */
static void use(struct object *o)
{
    int i, k;

    o->pulled = 1;
    for (i = 0; i < o->ndefs; i++) {
        k = find(undefined, nundefined, o->defs[i]);
        if (k >= 0) {                                   /* no longer missing */
            memmove(undefined[k], undefined[k + 1], (size_t)(nundefined - k - 1) * sizeof undefined[0]);
            nundefined--;
        }
        if (ndefined < MAX_NAMES) {
            strcpy(defined[ndefined++], o->defs[i]);
        }
    }
    for (i = 0; i < o->nneeds; i++) {
        if (find(defined, ndefined, o->needs[i]) < 0 && find(undefined, nundefined, o->needs[i]) < 0
            && nundefined < MAX_NAMES) {
            strcpy(undefined[nundefined++], o->needs[i]);
        }
    }
}

int main(void)
{
    read_command_line();
    (void)libc;
    /* walk the items left to right here */
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_ITEMS 16        /* objects on the command line and library members */
#define MAX_SYMS  8
#define MAX_NAMES 64

struct object {
    char name[16];          /* parse.o */
    char lib[16];           /* "" for an object on the command line, else "-lparse" */
    char defs[MAX_SYMS][24];
    int ndefs;
    char needs[MAX_SYMS][24];
    int nneeds;
    int pulled;             /* already part of the program */
};

static struct object items[MAX_ITEMS];
static int nitems;

/* Names the C library provides (the linker adds it last). */
static const char *const libc[] = { "printf", "puts", "malloc", "free", "strlen", "memcpy" };

/* Reads "main.o T:main U:parse -lparse parse.o T:parse U:log ; -llog log.o T:log ;". */
static void read_command_line(void)
{
    char tok[32], lib[16] = "";

    while (scanf("%31s", tok) == 1) {
        size_t len = strlen(tok);
        struct object *o = &items[nitems > 0 ? nitems - 1 : 0];

        if (strcmp(tok, ";") == 0) {
            lib[0] = '\0';                              /* the library ends */
        } else if (tok[0] == '-' && tok[1] == 'l') {
            strncpy(lib, tok, sizeof lib - 1);
        } else if (len > 2 && strcmp(tok + len - 2, ".o") == 0 && nitems < MAX_ITEMS) {
            o = &items[nitems++];
            strncpy(o->name, tok, sizeof o->name - 1);
            strcpy(o->lib, lib);
        } else if (len > 2 && tok[1] == ':' && nitems > 0) {
            if (tok[0] == 'T' && o->ndefs < MAX_SYMS) {
                strncpy(o->defs[o->ndefs++], tok + 2, 23);
            } else if (tok[0] == 'U' && o->nneeds < MAX_SYMS) {
                strncpy(o->needs[o->nneeds++], tok + 2, 23);
            }
        }
    }
}

static char defined[MAX_NAMES][24], undefined[MAX_NAMES][24];
static int ndefined, nundefined;

static int find(char (*list)[24], int n, const char *name)
{
    int i;

    for (i = 0; i < n; i++) {
        if (strcmp(list[i], name) == 0) {
            return i;
        }
    }
    return -1;
}

/* Adds an object to the program: its names become defined, its needs undefined. */
static void use(struct object *o)
{
    int i, k;

    o->pulled = 1;
    for (i = 0; i < o->ndefs; i++) {
        k = find(undefined, nundefined, o->defs[i]);
        if (k >= 0) {                                   /* no longer missing */
            memmove(undefined[k], undefined[k + 1], (size_t)(nundefined - k - 1) * sizeof undefined[0]);
            nundefined--;
        }
        if (ndefined < MAX_NAMES) {
            strcpy(defined[ndefined++], o->defs[i]);
        }
    }
    for (i = 0; i < o->nneeds; i++) {
        if (find(defined, ndefined, o->needs[i]) < 0 && find(undefined, nundefined, o->needs[i]) < 0
            && nundefined < MAX_NAMES) {
            strcpy(undefined[nundefined++], o->needs[i]);
        }
    }
}

/* First currently undefined name that the object defines, or NULL. */
static const char *wanted(const struct object *o)
{
    int i;

    for (i = 0; i < o->ndefs; i++) {
        if (find(undefined, nundefined, o->defs[i]) >= 0) {
            return o->defs[i];
        }
    }
    return NULL;
}

/* Members first..last of one library: pull them while some of them are wanted. */
static void scan_library(int first, int last)
{
    int i, changed, any = 0;

    do {
        changed = 0;
        for (i = first; i <= last; i++) {
            const char *name = items[i].pulled ? NULL : wanted(&items[i]);

            if (name != NULL) {
                printf("pull %s from %s for `%s'\n", items[i].name, items[i].lib, name);
                use(&items[i]);
                changed = any = 1;
            }
        }
    } while (changed);
    if (!any) {
        printf("skip %s: nothing needed\n", items[first].lib);
    }
}

static int in_libc(const char *name)
{
    size_t k;

    for (k = 0; k < sizeof libc / sizeof libc[0]; k++) {
        if (strcmp(libc[k], name) == 0) {
            return 1;
        }
    }
    return 0;
}

int main(void)
{
    int i = 0, errors = 0;

    read_command_line();
    while (i < nitems) {
        if (items[i].lib[0] == '\0') {
            printf("use %s\n", items[i].name);
            use(&items[i]);
            i++;
        } else {
            int last = i;                               /* members of one library are adjacent */

            while (last + 1 < nitems && strcmp(items[last + 1].lib, items[i].lib) == 0) {
                last++;
            }
            scan_library(i, last);
            i = last + 1;
        }
    }
    for (i = 0; i < nundefined; i++) {
        if (!in_libc(undefined[i])) {
            printf("undefined reference to `%s'\n", undefined[i]);
            errors++;
        }
    }
    puts(errors ? "link failed" : "link ok");
    return 0;
}
---tests
stdin: main.o T:main U:parse -lparse parse.o T:parse U:log_line ; -llog log.o T:log_line ;
stdout:
use main.o
pull parse.o from -lparse for `parse'
pull log.o from -llog for `log_line'
link ok
===
stdin: main.o T:main U:parse -llog log.o T:log_line ; -lparse parse.o T:parse U:log_line ;
stdout:
use main.o
skip -llog: nothing needed
pull parse.o from -lparse for `parse'
undefined reference to `log_line'
link failed
===
stdin: -lparse parse.o T:parse U:log_line ; main.o T:main U:parse U:printf -llog log.o T:log_line ;
stdout:
skip -lparse: nothing needed
use main.o
skip -llog: nothing needed
undefined reference to `parse'
link failed
===
stdin: main.o T:main U:a_open -la a1.o T:a_open U:b_read a2.o T:a_close ; -lb b.o T:b_read U:a_close ; -la a1.o T:a_open U:b_read a2.o T:a_close ;
stdout:
use main.o
pull a1.o from -la for `a_open'
pull b.o from -lb for `b_read'
pull a2.o from -la for `a_close'
link ok
===
stdin: main.o T:main U:m_mul -lmath add.o T:m_add mul.o T:m_mul U:m_add sqrt.o T:m_sqrt ;
stdout:
use main.o
pull mul.o from -lmath for `m_mul'
pull add.o from -lmath for `m_add'
link ok
---hint
Члены одной библиотеки идут подряд и у них одинаковое поле `lib`. Найдите последний член библиотеки и просматривайте отрезок `first…last` в цикле `do … while`, пока за проход был взят хоть один член. Последний тест показывает, зачем нужен повтор: `mul.o` требует `m_add`, а `add.o` стоит в архиве **раньше** него.
````

````task
id: tool-ex-1-6
title: Упражнение T1-6. Порядок ключей -l
---
Вход — какие библиотеки вызывают какие: `app: parse net ; parse: log ; net: log ;`. Слово с двоеточием — кто вызывает, дальше до `;` — кого. `app` — сама программа (`main.o`).

Напечатайте команду компоновки, в которой каждая библиотека стоит **после** всех, кто её вызывает: `gcc main.o -lparse -lnet -llog`. Если подходят несколько библиотек, берётся та, что раньше встретилась во входе (считая все упоминания, включая списки после двоеточия).

Если упорядочить все библиотеки нельзя (они вызывают друг друга), напечатайте команду из тех, что удалось поставить, а затем две строки: `no order for:` и имена оставшихся через пробел (в порядке первого появления), и `wrap them in -Wl,--start-group ... -Wl,--end-group`.

Чтение входа уже написано: `needs[a][b]` равно 1, если `a` вызывает `b`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_LIBS 12

static char names[MAX_LIBS][16];
static int nlibs;
static int needs[MAX_LIBS][MAX_LIBS];   /* needs[a][b]: a calls b, so -la goes before -lb */

/* Number of a library, added on first sight. */
static int lib_index(const char *name)
{
    int i;

    for (i = 0; i < nlibs; i++) {
        if (strcmp(names[i], name) == 0) {
            return i;
        }
    }
    if (nlibs == MAX_LIBS) {
        return -1;
    }
    strncpy(names[nlibs], name, sizeof names[0] - 1);
    return nlibs++;
}

/* Reads "app: parse net ; parse: log ; net: log ;". */
static void read_needs(void)
{
    char tok[20];
    int from = -1;

    while (scanf("%19s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            from = -1;
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            from = lib_index(tok);
        } else if (from >= 0) {
            int to = lib_index(tok);

            if (to >= 0) {
                needs[from][to] = 1;
            }
        }
    }
}

int main(void)
{
    read_needs();
    printf("gcc main.o\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_LIBS 12

static char names[MAX_LIBS][16];
static int nlibs;
static int needs[MAX_LIBS][MAX_LIBS];   /* needs[a][b]: a calls b, so -la goes before -lb */

/* Number of a library, added on first sight. */
static int lib_index(const char *name)
{
    int i;

    for (i = 0; i < nlibs; i++) {
        if (strcmp(names[i], name) == 0) {
            return i;
        }
    }
    if (nlibs == MAX_LIBS) {
        return -1;
    }
    strncpy(names[nlibs], name, sizeof names[0] - 1);
    return nlibs++;
}

/* Reads "app: parse net ; parse: log ; net: log ;". */
static void read_needs(void)
{
    char tok[20];
    int from = -1;

    while (scanf("%19s", tok) == 1) {
        size_t len = strlen(tok);

        if (strcmp(tok, ";") == 0) {
            from = -1;
        } else if (tok[len - 1] == ':') {
            tok[len - 1] = '\0';
            from = lib_index(tok);
        } else if (from >= 0) {
            int to = lib_index(tok);

            if (to >= 0) {
                needs[from][to] = 1;
            }
        }
    }
}

/* Can library i be placed now: nobody who calls it is still waiting? */
static int ready(int i, const int *placed)
{
    int k;

    if (placed[i]) {
        return 0;
    }
    for (k = 0; k < nlibs; k++) {
        if (needs[k][i] && !placed[k]) {
            return 0;
        }
    }
    return 1;
}

int main(void)
{
    int placed[MAX_LIBS] = {0};
    int done = 1, i;

    read_needs();
    placed[lib_index("app")] = 1;               /* the program itself comes first */
    printf("gcc main.o");
    while (done < nlibs) {
        int pick = -1;

        for (i = 0; i < nlibs && pick < 0; i++) {
            if (ready(i, placed)) {
                pick = i;
            }
        }
        if (pick < 0) {
            break;                              /* the rest call each other */
        }
        printf(" -l%s", names[pick]);
        placed[pick] = 1;
        done++;
    }
    printf("\n");
    if (done < nlibs) {
        printf("no order for:");
        for (i = 0; i < nlibs; i++) {
            if (!placed[i]) {
                printf(" %s", names[i]);
            }
        }
        printf("\nwrap them in -Wl,--start-group ... -Wl,--end-group\n");
    }
    return 0;
}
---tests
stdin: app: parse ; parse: log ;
stdout:
gcc main.o -lparse -llog
===
stdin: app: log net parse ; parse: log util ; net: log ; util: log ;
stdout:
gcc main.o -lnet -lparse -lutil -llog
===
stdin: app: gui ; gui: draw ; draw: gui font ; font: ;
stdout:
gcc main.o
no order for: gui draw font
wrap them in -Wl,--start-group ... -Wl,--end-group
===
stdin: app: m ;
stdout:
gcc main.o -lm
---hint
Это топологическая сортировка (см. [Графы и обходы](#/l/alg-3-4)). Библиотеку можно поставить, когда уже стоят все, кто её вызывает: `needs[k][i]` и `placed[k]` для всех `k`. На каждом шаге ищите первую такую библиотеку по номеру. Если такой нет, а поставлены не все — остался цикл.
````
