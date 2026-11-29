---
id: tool-1-1
title: От исходника к программе
summary: Четыре этапа сборки и ключи, которые останавливают gcc после каждого из них (-E, -S, -c); что лежит в объектном файле; таблица имён и nm; ошибки компоновщика undefined reference и multiple definition; size.
sources: Amini K. «Extreme C» (2019), гл. 2 «From Source to Binary» (Compilation pipeline, Preprocessor, Compiler, Assembler, Linker), гл. 3 «Object Files» (Relocatable object files, Executable Object Files); Zhirkov I. «Low-Level Programming» (2017), гл. 5 «Compilation Pipeline»; Jones L. «Mastering System Programming with C» (2024), 1.4 «Compiling and Linking C Programs»; документация GNU binutils (nm, size)
---

В уроке [Сборка программы](#/l/building) программа из нескольких файлов собиралась тремя командами gcc и простым `Makefile`. Этот трек — о том, что происходит внутри этих команд и как управлять сборкой большого проекта: ключи gcc, библиотеки, make, CMake и отладчик gdb.

В браузере всё это делает учебная машина, поэтому листинги трека не запускаются кнопкой Run. Все команды и их вывод получены на компьютере автора учебника: gcc 6.3 (MinGW, 32 бита), GNU make 3.82, CMake 4.4, gdb 7.6. У вас версии могут быть новее, и некоторые сообщения будут выглядеть немного иначе. Задачи в конце уроков — обычные программы на Си: они моделируют работу инструментов, как в треке Embedded модели заменяли устройства.

> [!TIP]
> Чтобы повторить команды, нужен gcc, который учебник уже использует для кнопки **gcc (local)**. Папку `bin` компилятора добавьте в `PATH`. В MinGW программа make называется `mingw32-make.exe`.

## Пример на весь трек

Стек из урока о модулях, три файла:

```c norun
//// stack.h
#ifndef STACK_H
#define STACK_H

#define STACK_MAX 8

void stack_push(int value);
int stack_pop(void);
int stack_size(void);

#endif
//// stack.c
#include "stack.h"

static int items[STACK_MAX];
static int count;

void stack_push(int value)
{
    if (count < STACK_MAX) {
        items[count++] = value;
    }
}

int stack_pop(void)
{
    return count > 0 ? items[--count] : 0;
}

int stack_size(void)
{
    return count;
}
//// main.c
#include <stdio.h>
#include "stack.h"

int main(void)
{
    int top;

    stack_push(10);
    stack_push(20);
    top = stack_pop();
    printf("top %d, left %d\n", top, stack_size());
    return 0;
}
```

Команда `gcc main.c stack.c -o program` выполняет для каждого `.c` три этапа, а затем компонует результат:

| Этап | Кто делает | Что получается | Ключ, чтобы остановиться |
|---|---|---|---|
| препроцессор | `cpp` | текст на Си без `#include` и макросов (`.i`) | `-E` |
| компиляция | `cc1` | текст на ассемблере (`.s`) | `-S` |
| ассемблирование | `as` | объектный файл (`.o`) | `-c` |
| компоновка | `ld` (через `collect2`) | программа (`.exe`) | — |

Сам `gcc` только запускает эти программы по очереди. Увидеть команды можно ключом `-v`.

## Препроцессор: -E

```text
$ gcc -E stack.c
# 1 "stack.c"
# 1 "<built-in>"
# 1 "<command-line>"
# 1 "stack.c"
# 1 "stack.h" 1





void stack_push(int value);
int stack_pop(void);
int stack_size(void);
# 2 "stack.c" 2

static int items[8];
static int count;
...
```

Содержимое `stack.h` вставлено целиком, макрос `STACK_MAX` заменён числом 8, пустые строки остались на месте директив. Строки `# 2 "stack.c" 2` — пометки для компилятора: из какого файла и с какой строки идёт текст. По ним gcc потом пишет в сообщениях `stack.c:9`, а не номер строки в общем тексте.

У `stack.c` получилось 34 строки, у `main.c` — 460: в `main.c` вставлен весь `stdio.h` вместе с заголовками, которые он сам включает. Это главная причина, по которой большие проекты собираются медленно: каждый `.c` заново читает все свои заголовки.

`gcc -E` выручает, когда макрос раскрывается не так, как задумано, — см. [Что делает препроцессор](#/l/preprocessor-intro). Список макросов, которые компилятор определяет сам, выдаёт `gcc -dM -E - < NUL` (в sh — `< /dev/null`):

```text
#define __GNUC__ 6
#define __GNUC_MINOR__ 3
#define __STDC_VERSION__ 201112L
#define __i386__ 1
#define _WIN32 1
#define __SIZEOF_POINTER__ 4
```

Это лишь часть списка, в нём больше трёхсот строк. По `__STDC_VERSION__` программа узнаёт стандарт: gcc 6 по умолчанию работает в режиме `gnu11`, то есть C11 с расширениями GNU.

```c
#include <stdio.h>

int main(void)
{
#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
    printf("C11 or newer: %ld\n", (long)__STDC_VERSION__);
#else
    printf("older than C11\n");
#endif
#ifdef _WIN32
    printf("built for Windows\n");
#endif
    printf("pointer: %u bytes\n", (unsigned)sizeof(void *));
    return 0;
}
```

## Компиляция: -S

`gcc -S stack.c` останавливается после компилятора и оставляет `stack.s`:

```text
	.file	"stack.c"
.lcomm _items,32,32
.lcomm _count,4,4
	.text
	.globl	_stack_push
	.def	_stack_push;	.scl	2;	.type	32;	.endef
_stack_push:
	pushl	%ebp
	movl	%esp, %ebp
	movl	_count, %eax
	cmpl	$7, %eax
	jg	L3
	...
```

Здесь видно сразу несколько вещей:

- `items` и `count` объявлены через `.lcomm` — это **локальные** имена, без `.globl`, потому что в Си они `static`;
- `stack_push` объявлена `.globl` — её смогут вызвать другие файлы;
- 32-битный Windows добавляет к именам Си подчёркивание: `stack_push` превращается в `_stack_push`;
- сравнение `count < 8` компилятор переписал как `count > 7` → перейти.

Строки `.cfi_…` из листинга убраны: это сведения для раскрутки стека, их читает отладчик. Подробно о том, что делает компилятор, рассказывает трек [Ассемблер](#/l/asm-2-1). Там же блоки `c2asm` показывают вывод `gcc -S` рядом с исходником.

## Ассемблирование: -c и объектный файл

`gcc -c stack.c main.c` даёт `stack.o` и `main.o`. Объектный файл — это почти готовый машинный код, в котором ещё не проставлены адреса. В нём лежат:

- **секции**: `.text` — код, `.data` — переменные с начальными значениями, `.bss` — переменные, которые обнуляются при запуске (в файле под них не хранится ни байта, записан только размер), `.rdata` — константы и строки;
- **таблица имён** (symbol table): что файл определяет и что ему нужно от других;
- **перемещения** (relocations): места в коде, куда компоновщик впишет настоящие адреса.

Таблицу имён показывает `nm`:

```text
$ nm stack.o
00000000 b .bss
00000000 d .data
00000000 r .eh_frame
00000000 r .rdata$zzz
00000000 t .text
00000020 b _count
00000000 b _items
00000028 T _stack_pop
00000000 T _stack_push
00000056 T _stack_size

$ nm main.o
         U ___main
         U ___mingw_vprintf
00000029 T _main
00000000 t _printf
         U _stack_pop
         U _stack_push
         U _stack_size
```

Число — смещение внутри секции. Буква — вид имени. **Заглавная** означает глобальное имя, **строчная** — имя, видное только внутри файла (`static`):

| Буква | Что это |
|---|---|
| `T`, `t` | код (секция `.text`) |
| `D`, `d` | переменная с начальным значением (`.data`) |
| `B`, `b` | переменная, которая обнуляется при запуске (`.bss`) |
| `R`, `r` | данные только для чтения |
| `U` | имя не определено в этом файле, его должен найти компоновщик |

У `main.o` есть строчная `t _printf`: в MinGW с ключом `-std=c11` функция `printf` — маленькая встроенная (`inline`) обёртка из `stdio.h`, которая вызывает `__mingw_vprintf`. Поэтому нужна программе именно `__mingw_vprintf`. `___main` — функция запуска MinGW, её вызов gcc вставляет в начало `main` сам.

## Компоновка

Компоновщик берёт все объектные файлы и библиотеки, раскладывает секции одного вида подряд (весь код к коду, все данные к данным) и для каждого `U` ищет определение с тем же именем. Если определение нашлось ровно одно, он вписывает настоящий адрес во все места из таблицы перемещений.

Если определения нет, компоновщик выдаёт `undefined reference`:

```text
$ gcc main.o -o program
main.o:main.c:(.text+0x3f): undefined reference to `stack_push'
main.o:main.c:(.text+0x4b): undefined reference to `stack_push'
main.o:main.c:(.text+0x50): undefined reference to `stack_pop'
main.o:main.c:(.text+0x59): undefined reference to `stack_size'
collect2.exe: error: ld returned 1 exit status
```

Сообщение одно на каждое **место**, где имя используется: `stack_push` вызывается дважды. Компилятор при этом ошибок не нашёл: `main.c` честно включил `stack.h` и знает, как вызывать функции. Не хватает только кода, то есть файла `stack.o` в команде. Из той же семьи «забыли `-lm`» и «опечатка в имени функции в одном из файлов».

Если глобальных определений два, компоновщик выдаёт `multiple definition`. Например, файл `extra.c` с ещё одной функцией `int stack_size(void)`:

```text
$ gcc main.o stack.o extra.o -o program
extra.o:extra.c:(.text+0x0): multiple definition of `stack_size'
stack.o:stack.c:(.text+0x56): first defined here
collect2.exe: error: ld returned 1 exit status
```

Обычная причина — **определение** функции или переменной в заголовке, который включают два файла. Как этого избежать, рассказано в уроке [Связывание](#/l/linkage). Две переменные `static int count;` в разных файлах ошибки не дают: имена со строчной буквой компоновщик между файлами не сравнивает.

> [!NOTE]
> Учебник собирает программы с ключом `-fno-common`. Без него gcc до версии 10 молча склеивал одноимённые глобальные переменные без начального значения (`int total;` в двух файлах) в одну. С `-fno-common`, как и в gcc 10 и новее, это ошибка `multiple definition`.

## Сколько места занимает программа

`size` показывает размеры секций:

```text
$ size stack.o program.exe
   text	   data	    bss	    dec	    hex	filename
    252	      0	     64	    316	    13c	stack.o
  42932	   1840	   2660	  47432	   b948	program.exe
```

В `stack.o` 64 байта `.bss`: 32 байта под `items`, 4 под `count`, остальное — выравнивание. В программе почти 43 КБ кода, хотя своего кода в ней меньше 300 байт. Остальное — код запуска MinGW и функции библиотеки. Для микроконтроллера та же команда `arm-none-eabi-size` — главный способ узнать, сколько флеш-памяти (`text + data`) и ОЗУ (`data + bss`) занимает прошивка; см. [До main. Запуск программы](#/l/emb-2-1).

```quiz
? Какой ключ оставляет файл на ассемблере и не идёт дальше?
+ -S
- -E
- -c
- -o

? В `nm main.o` строка `U _stack_pop`. Что это значит?
+ main.o вызывает stack_pop, но её код лежит в другом файле
- stack_pop — статическая функция main.o
- stack_pop — переменная в .bss
> U — undefined: имя нужно, но не определено в этом файле.

? Компилятор не выдал ни одной ошибки, а компоновщик пишет `undefined reference to 'stack_push'`. Что вероятнее всего?
+ в команду сборки не попал stack.o (или stack.c)
- в main.c не подключён stack.h
- в stack.h нет защиты от повторного включения
> Без прототипа ошибку или предупреждение выдал бы компилятор. Компоновщику же не хватает кода.

? Почему две переменные `static int count;` в разных файлах не мешают друг другу?
+ это локальные имена (строчная буква в nm), компоновщик не сравнивает их между файлами
- компоновщик склеивает их в одну переменную
- static-переменные хранятся в стеке
```

## Упражнения

````task
id: tool-ex-1-1
title: Упражнение T1-1. Чтение вывода nm
---
На вход подаются пары «буква имя» из вывода `nm`, например `T _stack_pop U _printf b _count`. Для каждого имени программа печатает строку: имя без начального подчёркивания (если оно есть), дополненное пробелами до 16 знаков (`%-16s`), и через пробел — что это за имя:

| Буква | Текст |
|---|---|
| `T` | `function, other files can call it` |
| `t` | `function, this file only` |
| `D` | `initialised variable, global` |
| `d` | `initialised variable, this file only` |
| `B` | `zero-filled variable, global` |
| `b` | `zero-filled variable, this file only` |
| `R`, `r` | `read-only data` |
| `U` | `undefined: the linker must find it` |
| другая | `unknown` |

Имена секций (начинаются с точки: `.text`, `.bss`) пропускаются. В конце — строка `defined N, undefined M`: сколько имён определено в файле, а сколько нужно найти в других.
---starter
#include <stdio.h>
#include <string.h>

/* Returns a description of an nm symbol type letter. */
static const char *describe(char type)
{
    (void)type;
    return "unknown";
}

int main(void)
{
    char type[4], name[64];

    while (scanf("%3s %63s", type, name) == 2) {
        printf("%-16s %s\n", name, describe(type[0]));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/* Returns a description of an nm symbol type letter. */
static const char *describe(char type)
{
    switch (type) {
    case 'T': return "function, other files can call it";
    case 't': return "function, this file only";
    case 'D': return "initialised variable, global";
    case 'd': return "initialised variable, this file only";
    case 'B': return "zero-filled variable, global";
    case 'b': return "zero-filled variable, this file only";
    case 'R': case 'r': return "read-only data";
    case 'U': return "undefined: the linker must find it";
    default:  return "unknown";
    }
}

int main(void)
{
    char type[4], name[64];
    int defined = 0, undefined = 0;

    while (scanf("%3s %63s", type, name) == 2) {
        const char *shown = name;

        if (name[0] == '.') {               /* section names: .text, .bss ... */
            continue;
        }
        if (shown[0] == '_') {              /* 32-bit Windows adds '_' to C names */
            shown++;
        }
        printf("%-16s %s\n", shown, describe(type[0]));
        if (type[0] == 'U') {
            undefined++;
        } else {
            defined++;
        }
    }
    printf("defined %d, undefined %d\n", defined, undefined);
    return 0;
}
---tests
stdin: b .bss d .data t .text b _count b _items T _stack_pop T _stack_push T _stack_size
stdout:
count            zero-filled variable, this file only
items            zero-filled variable, this file only
stack_pop        function, other files can call it
stack_push       function, other files can call it
stack_size       function, other files can call it
defined 5, undefined 0
===
stdin: t .text U ___main U ___mingw_vprintf T _main t _printf U _stack_pop U _stack_push D _version R _banner
stdout:
__main           undefined: the linker must find it
__mingw_vprintf  undefined: the linker must find it
main             function, other files can call it
printf           function, this file only
stack_pop        undefined: the linker must find it
stack_push       undefined: the linker must find it
version          initialised variable, global
banner           read-only data
defined 4, undefined 4
===
stdin: d _table t _helper B _errors W _weak
stdout:
table            initialised variable, this file only
helper           function, this file only
errors           zero-filled variable, global
weak             unknown
defined 4, undefined 0
---hint
Подчёркивание снимается одно: `___main` превращается в `__main`. Чтобы не портить исходную строку, заведите указатель `shown = name` и сдвиньте его на один знак.
````

````task
id: tool-ex-1-2
title: Упражнение T1-2. Компоновщик в миниатюре
---
Модель компоновщика. На вход подаётся список объектных файлов и их имён: слово, которое кончается на `.o`, начинает новый файл, а за ним идут имена вида `вид:имя`. Виды — как в `nm`: `T`, `D`, `B` — глобальное определение, `t`, `d`, `b` — локальное (`static`), `U` — имя, которое нужно найти. Пример: `main.o T:main U:stack_push stack.o T:stack_push b:count`.

Программа ищет ошибки в том же порядке, что и `ld`:

1. Для каждого глобального определения, кроме первого с таким именем: `файл: multiple definition of `имя' (first defined in файл_первого)`.
2. Для каждого `U`, у которого нет глобального определения и которого нет в библиотеке Си (`printf`, `puts`, `malloc`, `free`, `strlen`, `memcpy`): `файл: undefined reference to `имя'`. Сообщение печатается на каждый `U`, в порядке ввода.
3. Если нигде нет глобального `main`: `undefined reference to `main'`.

В конце — `link failed: N error(s)` или, если ошибок нет, `link ok: K objects` (K — сколько файлов на входе). Локальные имена не конфликтуют друг с другом и не удовлетворяют `U`.

Чтение входа уже написано.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_SYMS 64

struct symbol {
    char obj[16];       /* object file it came from */
    char kind;          /* T, D, B: global definition; t, d, b: static; U: needed */
    char name[32];
};

static struct symbol syms[MAX_SYMS];
static int nsyms;

/* Names the C library provides (the linker adds it last). */
static const char *const libc[] = { "printf", "puts", "malloc", "free", "strlen", "memcpy" };

/* Reads "main.o T:main U:printf stack.o T:stack_push ..." into syms. */
static void read_objects(void)
{
    char tok[48], obj[16] = "";

    while (nsyms < MAX_SYMS && scanf("%47s", tok) == 1) {
        size_t len = strlen(tok);

        if (len > 2 && strcmp(tok + len - 2, ".o") == 0) {
            strncpy(obj, tok, sizeof obj - 1);
        } else if (len > 2 && tok[1] == ':') {
            strcpy(syms[nsyms].obj, obj);
            syms[nsyms].kind = tok[0];
            strncpy(syms[nsyms].name, tok + 2, sizeof syms[nsyms].name - 1);
            nsyms++;
        }
    }
}

int main(void)
{
    read_objects();
    (void)libc;
    /* check the symbols here */
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_SYMS 64

struct symbol {
    char obj[16];       /* object file it came from */
    char kind;          /* T, D, B: global definition; t, d, b: static; U: needed */
    char name[32];
};

static struct symbol syms[MAX_SYMS];
static int nsyms;

/* Names the C library provides (the linker adds it last). */
static const char *const libc[] = { "printf", "puts", "malloc", "free", "strlen", "memcpy" };

/* Reads "main.o T:main U:printf stack.o T:stack_push ..." into syms. */
static void read_objects(void)
{
    char tok[48], obj[16] = "";

    while (nsyms < MAX_SYMS && scanf("%47s", tok) == 1) {
        size_t len = strlen(tok);

        if (len > 2 && strcmp(tok + len - 2, ".o") == 0) {
            strncpy(obj, tok, sizeof obj - 1);
        } else if (len > 2 && tok[1] == ':') {
            strcpy(syms[nsyms].obj, obj);
            syms[nsyms].kind = tok[0];
            strncpy(syms[nsyms].name, tok + 2, sizeof syms[nsyms].name - 1);
            nsyms++;
        }
    }
}

static int is_global_def(char kind)
{
    return kind == 'T' || kind == 'D' || kind == 'B';
}

/* Index of the first global definition of name, or -1. */
static int find_def(const char *name)
{
    int i;

    for (i = 0; i < nsyms; i++) {
        if (is_global_def(syms[i].kind) && strcmp(syms[i].name, name) == 0) {
            return i;
        }
    }
    return -1;
}

static int in_libc(const char *name)
{
    size_t i;

    for (i = 0; i < sizeof libc / sizeof libc[0]; i++) {
        if (strcmp(libc[i], name) == 0) {
            return 1;
        }
    }
    return 0;
}

int main(void)
{
    int i, errors = 0, objects = 0;
    char last[16] = "";

    read_objects();
    for (i = 0; i < nsyms; i++) {
        if (strcmp(syms[i].obj, last) != 0) {        /* a new object file starts */
            objects++;
            strcpy(last, syms[i].obj);
        }
        if (is_global_def(syms[i].kind)) {
            int first = find_def(syms[i].name);

            if (first != i) {
                printf("%s: multiple definition of `%s' (first defined in %s)\n",
                       syms[i].obj, syms[i].name, syms[first].obj);
                errors++;
            }
        }
    }
    for (i = 0; i < nsyms; i++) {
        if (syms[i].kind == 'U' && find_def(syms[i].name) < 0 && !in_libc(syms[i].name)) {
            printf("%s: undefined reference to `%s'\n", syms[i].obj, syms[i].name);
            errors++;
        }
    }
    if (find_def("main") < 0) {
        printf("undefined reference to `main'\n");
        errors++;
    }
    if (errors > 0) {
        printf("link failed: %d error(s)\n", errors);
    } else {
        printf("link ok: %d objects\n", objects);
    }
    return 0;
}
---tests
stdin: main.o T:main U:stack_push U:stack_pop U:printf stack.o T:stack_push T:stack_pop b:count
stdout:
link ok: 2 objects
===
stdin: main.o T:main U:stack_push U:stack_size stack.o T:stack_push T:stack_size b:count extra.o T:stack_size b:count
stdout:
extra.o: multiple definition of `stack_size' (first defined in stack.o)
link failed: 1 error(s)
===
stdin: util.o T:helper U:strlen U:log_line U:log_line t:local main.o U:local U:helper
stdout:
util.o: undefined reference to `log_line'
util.o: undefined reference to `log_line'
main.o: undefined reference to `local'
undefined reference to `main'
link failed: 4 error(s)
===
stdin: a.o D:total T:main b.o D:total B:total
stdout:
b.o: multiple definition of `total' (first defined in a.o)
b.o: multiple definition of `total' (first defined in a.o)
link failed: 2 error(s)
---hint
Удобно завести функцию `find_def(name)`, которая возвращает номер **первого** глобального определения. Тогда определение `i` лишнее, если `find_def(syms[i].name) != i`, а `U` не найдено, если `find_def` вернула −1. Число файлов можно считать, сравнивая поле `obj` соседних записей.
````
