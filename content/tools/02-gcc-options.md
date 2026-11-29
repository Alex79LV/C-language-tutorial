---
id: tool-1-2
title: Ключи gcc
summary: Стандарт языка (-std, -pedantic), предупреждения (-Wall, -Wextra, -Werror, -Wno-…), почему -O2 находит больше ошибок, уровни оптимизации, отладочные сведения -g, макросы из командной строки (-D, -U, NDEBUG), пути к заголовкам (-I), ключи для микроконтроллера.
sources: документация GCC, разделы «Options Controlling C Dialect», «Options to Request or Suppress Warnings», «Options That Control Optimization», «Options for Debugging Your Program», «Options Controlling the Preprocessor»; Jones L. «Mastering System Programming with C» (2024), 1.4 «Compiling and Linking C Programs»; Seacord R. «Effective C», 2-е изд. (2025), гл. 11 «Debugging, Testing, and Analysis» (Compiler Settings and Flags)
---

У gcc больше тысячи ключей, но в обычной работе нужны два десятка. Учебник сам собирает каждую программу так:

```text
gcc -std=c11 -Wall -Wextra -g -fno-common -o program main.c ... -lm
```

В этом уроке разобрано, что значит каждый из этих ключей и какие ещё стоит знать.

## Какой язык: -std и -pedantic

`-std=` выбирает стандарт: `c90`, `c99`, `c11`, `c17`, `c23` (`c2x` в gcc 9–13; у gcc 6 нет ни того, ни другого). Вариант с `gnu` (`gnu11`) разрешает ещё и расширения GNU. Без ключа gcc 6 работает в режиме `gnu11`, новые версии — в `gnu17` и `gnu23`.

Расширения GNU удобны, но такую программу другой компилятор (IAR, Keil, MSVC) может не собрать:

```c norun
#include <stdio.h>

int main(void)
{
    int empty[0];                           /* zero-length array: GNU only */
    int n = ({ int t = 3; t * 2; });        /* statement expression: GNU only */

    printf("%d %u\n", n, (unsigned)sizeof empty);
    return 0;
}
```

`gcc ext.c` молча собирает её и печатает `6 0`. С ключом `-pedantic` gcc предупреждает о каждом отступлении от стандарта:

```text
$ gcc -std=c11 -pedantic ext.c -o ext
ext.c: In function 'main':
ext.c:5:9: warning: ISO C forbids zero-size array 'empty' [-Wpedantic]
     int empty[0];
         ^~~~~
ext.c:6:13: warning: ISO C forbids braced-groups within expressions [-Wpedantic]
     int n = ({ int t = 3; t * 2; });
             ^
```

`-pedantic-errors` делает из этих предупреждений ошибки. Для кода, который будет собираться разными компиляторами, это хорошая проверка: такое требование есть и в [MISRA C](#/l/emb-1-1).

## Предупреждения

Без ключей gcc предупреждает лишь о немногом. В этой программе четыре недочёта, и одна настоящая ошибка, а gcc без ключей не скажет ни слова:

```c norun
#include <stdio.h>

static int average(int *values, unsigned n)
{
    int sum, i;

    for (i = 0; i < n; i++) {
        sum += values[i];
    }
    return sum / n;
}

int main(int argc, char *argv[])
{
    int data[3] = {4, 8, 15};
    int result;

    if (result = average(data, 3))
        printf("%d\n", result);
    return 0;
}
```

`-Wall` (несмотря на название — не «все», а «основные») находит одно место:

```text
$ gcc -std=c11 -Wall warn.c -o warn
warn.c: In function 'main':
warn.c:18:5: warning: suggest parentheses around assignment used as truth value [-Wparentheses]
     if (result = average(data, 3))
     ^~
```

`-Wextra` добавляет ещё три:

```text
warn.c:7:19: warning: comparison between signed and unsigned integer expressions [-Wsign-compare]
     for (i = 0; i < n; i++) {
                   ^
warn.c:13:14: warning: unused parameter 'argc' [-Wunused-parameter]
warn.c:13:26: warning: unused parameter 'argv' [-Wunused-parameter]
```

В квадратных скобках — имя предупреждения. По нему одно предупреждение можно выключить (`-Wno-parentheses`) или сделать ошибкой (`-Werror=parentheses`). `-Werror` превращает в ошибки все предупреждения сразу:

```text
$ gcc -std=c11 -Wall -Werror warn.c -o warn
warn.c:18:5: error: suggest parentheses around assignment used as truth value [-Werror=parentheses]
cc1.exe: all warnings being treated as errors
```

> [!TIP]
> Новый проект стоит начинать с `-Wall -Wextra` и не оставлять ни одного предупреждения: тогда новое сразу бросается в глаза. `-Werror` полезен на сервере сборки, но с ним новая версия компилятора, которая находит больше, может остановить сборку старого кода. Ещё несколько полезных ключей: `-Wshadow` (локальная переменная прячет внешнюю), `-Wconversion` (неявное сужение типа), `-Wstrict-prototypes` (объявление `int f();` без `void`).

## Почему -O2 находит больше

Главная ошибка программы — `sum` не инициализирована, — а ни `-Wall`, ни `-Wextra` её не нашли. Её находит оптимизация:

```text
$ gcc -std=c11 -Wall -Wextra -O2 warn.c -o warn
...
warn.c:8:13: warning: 'sum' is used uninitialized in this function [-Wuninitialized]
         sum += values[i];
         ~~~~^~~~~~~~~~~~
warn.c:5:9: note: 'sum' was declared here
     int sum, i;
         ^~~
```

Чтобы понять, откуда приходит значение переменной, нужен анализ потока данных. При `-O0` gcc его не делает, а при оптимизации делает. Поэтому код полезно собирать с предупреждениями и **на том уровне оптимизации, с которым он будет работать**. Учебная машина в браузере замечает её при выполнении и предупреждает: `use of uninitialized variable 'sum'`.

Есть и вторая ошибка, о которой не предупреждает даже `-O2`. Деление `sum / n` выполняется в `unsigned`: `int` приводится к типу `n`. Для отрицательной суммы результат получается огромным. Её показал бы ключ `-Wsign-conversion`.

## Оптимизация: -O

| Ключ | Что делает | Когда |
|---|---|---|
| `-O0` | ничего; каждая переменная живёт в памяти, строка Си ↔ свой кусок кода | отладка (по умолчанию) |
| `-O1` | простые оптимизации, без долгих | редко |
| `-O2` | почти всё, что не увеличивает код | выпуск программы |
| `-O3` | ещё и разворот циклов, векторизация; код растёт | вычисления |
| `-Os` | как `-O2`, но выбирается меньший код | микроконтроллеры |
| `-Og` | оптимизации, которые не мешают отладке | отладка оптимизированного кода |

Та же `stack_push` при `-O2` (сравните с листингом `-S` из прошлого урока):

```text
_stack_push:
	movl	_count, %eax
	cmpl	$7, %eax
	jg	L1
	leal	1(%eax), %edx
	movl	%edx, _count
	movl	4(%esp), %edx
	movl	%edx, _items(,%eax,4)
L1:
	rep ret
```

Кадр стека через `ebp` исчез: аргумент читается прямо от `esp`, а `count` загружается из памяти один раз. Что ещё умеет оптимизатор, показано в уроке [Что делает оптимизатор](#/l/asm-2-4). Там же объясняется, почему программа с неопределённым поведением при `-O2` может вести себя иначе, чем при `-O0`.

## Отладочные сведения: -g

`-g` записывает в объектный файл, какой строке исходника соответствует каждая команда, где лежит каждая переменная и какие у неё типы (формат DWARF). Код от этого **не меняется**: `size` показывает те же 252 байта для `stack.o`, а сам файл вырос с 1007 до 2186 байт. Эти сведения читает отладчик gdb (часть 3 трека). Убирает их `strip`.

`-g` и `-O2` можно использовать вместе: в прошивках так делают почти всегда. Только отладчик тогда иногда «прыгает» по строкам и пишет про переменную `<optimized out>`.

## Макросы из командной строки: -D и -U

`-DNAME` равносилен строке `#define NAME 1` в начале каждого файла, `-DNAME=value` — `#define NAME value`, а `-UNAME` отменяет макрос. Так одна и та же программа собирается в разных вариантах:

```c
#include <stdio.h>
#include <assert.h>

#ifndef LEVEL
#define LEVEL 1             /* default, a build may say -DLEVEL=3 */
#endif

int main(void)
{
    int n = 3;

    printf("level %d\n", LEVEL);
    assert(n < 5);
    return 0;
}
```

Самый известный такой макрос — `NDEBUG`: если он определён, `assert` превращается в пустое место. Сборка «для выпуска» обычно выглядит так: `gcc -O2 -DNDEBUG …`. Поэтому внутри `assert` нельзя писать ничего, что программа должна сделать в любом случае: `assert(fclose(f) == 0)` в выпуске файл не закроет.

```text
$ gcc dbg.c -o dbg && ./dbg
level 1
$ gcc -DNDEBUG -DLEVEL=3 dbg.c -o dbg && ./dbg
level 3
```

## Где искать заголовки: -I

`#include "stack.h"` gcc ищет сначала рядом с файлом, который его включает, потом в каталогах из `-I`, потом в системных. `#include <stdio.h>` — сразу в `-I` и системных. Если заголовки лежат в отдельной папке, нужен ключ:

```text
$ gcc -c main.c
main.c:2:19: fatal error: stack.h: No such file or directory
 #include "stack.h"
                   ^
compilation terminated.
$ gcc -Iinc -c main.c
```

Лучше писать `-Iinc` в команде сборки, чем `#include "../inc/stack.h"` в коде: тогда файлы можно переложить, не трогая исходники. Ключ `-L` для библиотек работает так же — о нём в следующем уроке.

> [!EMBEDDED]
> Прошивку для Cortex-M собирают с ключами вроде `arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -mfloat-abi=hard -Os -g -ffunction-sections -fdata-sections … -Wl,--gc-sections`. Первые три выбирают ядро, набор команд Thumb и работу с плавающей точкой. `-ffunction-sections -fdata-sections` кладут каждую функцию и переменную в свою секцию, а `-Wl,--gc-sections` (ключ `-Wl,` передаёт то, что после запятой, компоновщику) выбрасывает секции, которые никто не вызывает. Так из прошивки уходят неиспользуемые функции библиотек.

```quiz
? Программа собирается `gcc -Wall -Wextra` без единого предупреждения. Значит ли это, что неинициализированных переменных в ней нет?
+ нет: большую часть таких случаев gcc находит только при оптимизации (-O1 и выше)
- да, -Wextra включает все проверки
- да, если нет и -Werror
> Анализ потока данных выполняется только при оптимизации.

? Что делает ключ `-DNDEBUG`?
+ определяет макрос NDEBUG, и все assert исчезают
- включает отладочные сведения
- запрещает выход за границы массивов
- отключает предупреждения

? Почему опасно писать `assert(init_device() == 0);`?
+ при сборке с -DNDEBUG устройство не будет инициализировано
- assert нельзя вызывать с функцией
- init_device выполнится два раза

? Какой ключ записывает в объектный файл сведения для отладчика, не меняя код?
+ -g
- -O0
- -Og
- -DDEBUG

? Чем `-std=c11` отличается от `-std=gnu11`?
+ gnu11 — это C11 плюс расширения GNU, c11 — строгий режим
- ничем
- gnu11 — старый стандарт
```

## Упражнения

````task
id: tool-ex-1-3
title: Упражнение T1-3. Чистая сборка
---
Программа читает до 16 целых чисел и печатает их среднее (целая часть, как при делении `int`): `average N`. При сборке с `-Wall -Wextra` gcc выдаёт четыре предупреждения, а кроме того в ней две ошибки, о которых он молчит.

Исправьте программу:

- никаких предупреждений: присваивание из условия вынести, у `main` без параметров — `(void)`, счётчик и `n` одного знака;
- `sum` начинается с нуля;
- среднее отрицательных чисел должно быть отрицательным: для `-4 -8 3` — `average -3`;
- для пустого ввода — `no data`, а не деление на ноль.
---starter
#include <stdio.h>

static int average(const int *values, unsigned n)
{
    int sum, i;

    for (i = 0; i < n; i++) {
        sum += values[i];
    }
    return sum / n;
}

int main(int argc, char *argv[])
{
    int data[16], n = 0, result;

    while (n < 16 && scanf("%d", &data[n]) == 1) {
        n++;
    }
    if (result = average(data, n))
        printf("average %d\n", result);
    else
        printf("average 0\n");
    return 0;
}
---solution
#include <stdio.h>

/* Integer average of n values; n must be greater than zero. */
static int average(const int *values, int n)
{
    int sum = 0, i;

    for (i = 0; i < n; i++) {
        sum += values[i];
    }
    return sum / n;
}

int main(void)
{
    int data[16], n = 0;

    while (n < 16 && scanf("%d", &data[n]) == 1) {
        n++;
    }
    if (n == 0) {
        printf("no data\n");
        return 0;
    }
    printf("average %d\n", average(data, n));
    return 0;
}
---rules
forbid /if\s*\(\s*\w+\s*=[^=]/ присваивание внутри условия if
forbid /main\s*\(\s*int\s+argc/ у main остались неиспользуемые параметры argc и argv
forbid /unsigned\s+n/ n по-прежнему unsigned: деление идёт в беззнаковом типе
---tests
stdin: 4 8 15
stdout:
average 9
===
stdin: -4 -8 3
stdout:
average -3
===
stdin: 
stdout:
no data
===
stdin: 7
stdout:
average 7
---hint
Если оставить `unsigned n`, то в `sum / n` значение `sum` будет приведено к `unsigned`, и −9 превратится в 4294967287. Проще всего сделать `n` типа `int`: количество элементов здесь маленькое.
````

````task
id: tool-ex-1-4
title: Упражнение T1-4. Номер версии из командной строки
---
Номер версии программы задаётся тремя макросами: `VERSION_MAJOR`, `VERSION_MINOR`, `VERSION_PATCH`. По умолчанию это 1, 4 и 2, но при сборке их можно заменить ключами `-D`. Поэтому каждый определяется только под `#ifndef`.

Допишите:

- `VERSION_STRING` — строковый литерал `"1.4.2"`, который собирает **препроцессор** из трёх чисел (двухуровневый макрос со `#`, как в уроке [Операции # и ##](#/l/macro-tricks)); писать `"1.4.2"` в коде нельзя;
- `BUILD_KIND` — `"release"`, если определён `NDEBUG`, иначе `"debug"`;
- `STD_NAME` — `"C11"`, `"C99"` или `"C90"` по `__STDC_VERSION__`;
- проверку при компиляции: `VERSION_MINOR` меньше 100 (`_Static_assert`).

`main` уже готова: строки склеиваются с литералами, поэтому все три макроса должны быть строковыми литералами.
---starter
#include <stdio.h>

/* Defaults; a build can override them: gcc -DVERSION_MINOR=5 ... */
#define VERSION_MAJOR 1
#define VERSION_MINOR 4
#define VERSION_PATCH 2

#define VERSION_STRING "?"
#define BUILD_KIND "?"
#define STD_NAME "?"

int main(void)
{
    puts("version " VERSION_STRING);
    puts("kind " BUILD_KIND);
    puts("std " STD_NAME);
    printf("number %d\n", VERSION_MAJOR * 10000 + VERSION_MINOR * 100 + VERSION_PATCH);
    return 0;
}
---solution
#include <stdio.h>

/* Defaults; a build can override them: gcc -DVERSION_MINOR=5 ... */
#ifndef VERSION_MAJOR
#define VERSION_MAJOR 1
#endif
#ifndef VERSION_MINOR
#define VERSION_MINOR 4
#endif
#ifndef VERSION_PATCH
#define VERSION_PATCH 2
#endif

#define STR_(x) #x
#define STR(x) STR_(x)              /* expand x first, then make a string */

#define VERSION_STRING STR(VERSION_MAJOR) "." STR(VERSION_MINOR) "." STR(VERSION_PATCH)

#ifdef NDEBUG
#define BUILD_KIND "release"
#else
#define BUILD_KIND "debug"
#endif

#if __STDC_VERSION__ >= 201112L
#define STD_NAME "C11"
#elif __STDC_VERSION__ >= 199901L
#define STD_NAME "C99"
#else
#define STD_NAME "C90"
#endif

_Static_assert(VERSION_MINOR < 100, "minor version must fit in two digits");

int main(void)
{
    puts("version " VERSION_STRING);
    puts("kind " BUILD_KIND);
    puts("std " STD_NAME);
    printf("number %d\n", VERSION_MAJOR * 10000 + VERSION_MINOR * 100 + VERSION_PATCH);
    return 0;
}
---rules
require /#\s*ifndef\s+VERSION_MAJOR/ VERSION_MAJOR определён без #ifndef: ключ -D его не заменит
require /#\s*ifndef\s+VERSION_MINOR/ VERSION_MINOR определён без #ifndef
require /#\s*ifndef\s+VERSION_PATCH/ VERSION_PATCH определён без #ifndef
forbid /"\d+\.\d+\.\d+"/ строку версии должен собрать препроцессор, а не программист
require /#\s*ifdef\s+NDEBUG|#\s*if\s+defined\s*\(?\s*NDEBUG/ BUILD_KIND не зависит от NDEBUG
require /_Static_assert/ нет проверки VERSION_MINOR при компиляции
---tests
stdin: 
stdout:
version 1.4.2
kind debug
std C11
number 10402
---hint
Одного `#` мало: `#define STR(x) #x` превратит `STR(VERSION_MAJOR)` в `"VERSION_MAJOR"`. Нужен второй макрос, который сначала раскроет аргумент: `#define XSTR(x) STR(x)`. Соседние строковые литералы компилятор склеивает сам: `"1" "." "4"` — это `"1.4"`.
````
