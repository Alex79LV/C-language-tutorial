---
id: tool-3-1
title: Первый сеанс gdb
summary: Зачем отладчик, если есть printf; сборка с -g -O0; запуск gdb; list, break, run; next и step; print и info locals; finish и continue; как читать сообщения gdb; встроенный отладчик учебника и gdb — одно и то же.
sources: Zhirkov I. «Low-Level Programming» (2017), прил. A «Using gdb»; Jones L. «Mastering System Programming with C» (2024), 10.1 «Fundamentals of Debugging System Programs», 10.2 «Using gdb for Interactive Debugging»; Seacord R. «Effective C», 2-е изд. (2025), гл. 11 «Debugging, Testing, and Analysis» (Debugging); руководство «Debugging with GDB»
---

У каждого примера в этом учебнике есть кнопка **Debug**: программа идёт по строкам, а рядом видны переменные и память. На настоящем компьютере то же самое делает **отладчик**. В мире gcc это **gdb** — GNU Debugger. Его же, только с другой оболочкой, вызывают VS Code, CLion, Eclipse, STM32CubeIDE и почти любая среда для микроконтроллеров. Поэтому стоит один раз увидеть, что происходит под оболочкой.

Как и в двух прошлых частях, сеансы в уроках получены на настоящем инструменте: gdb 7.6 из MinGW (лежит рядом с gcc) на 32-битной программе. Строки `[New Thread …]`, которые gdb под Windows печатает при запуске, из листингов убраны. Адреса и номера процессов у вас будут другими.

## Зачем отладчик, если есть printf

`printf` в нужном месте — честный способ искать ошибки, и в уроке 5 он ещё появится. Но у него три недостатка:

- надо заранее знать, **что** печатать, а ошибка обычно там, где не ждали;
- каждый новый вопрос — правка, пересборка, новый запуск;
- после падения программы напечатанного может не остаться: вывод сидит в буфере.

Отладчик останавливает программу в любом месте и позволяет спросить что угодно: значение любой переменной, кто вызвал функцию, что лежит в памяти по адресу. Без единой правки исходника.

## Сборка для отладки

Отладчику нужны сведения о строках и переменных — ключ `-g` (урок [Ключи gcc](#/l/tool-1-2)). А чтобы строки исходника и команды процессора шли один к одному, оптимизацию выключают: `-O0`. Что бывает при `-O2`, показано в уроке 4.

```c norun
//// sum.c
#include <stdio.h>

static int sum_to(int n)
{
    int total = 0;
    int i;

    for (i = 1; i <= n; i++) {
        total += i;
    }
    return total;
}

int main(void)
{
    int limit = 4;
    int result = sum_to(limit);

    printf("sum %d\n", result);
    return 0;
}
```

```text
$ gcc -std=c11 -g -O0 sum.c -o sum
$ gdb -q ./sum.exe
(gdb)
```

`-q` убирает заставку с лицензией. Приглашение `(gdb)` значит: программа загружена, но **ещё не запущена**.

## Первый сеанс

```text
(gdb) list sum_to
1	#include <stdio.h>
2	
3	static int sum_to(int n)
4	{
5	    int total = 0;
6	    int i;
7	
8	    for (i = 1; i <= n; i++) {
9	        total += i;
10	    }
(gdb) break main
Breakpoint 1 at 0x4014c4: file sum.c, line 16.
(gdb) run

Breakpoint 1, main () at sum.c:16
16	    int limit = 4;
```

- `list` показывает исходник вокруг функции или строки. gdb берёт его из файла `sum.c`: отладочные сведения хранят только путь к нему и номера строк.
- `break main` ставит **точку останова** — место, где программа остановится. gdb сразу сообщил адрес и строку: первая строка `main` после пролога функции.
- `run` запускает программу. Она дошла до точки останова и замерла **перед** строкой 16: `limit` ещё не присвоено.

Дальше по шагам:

```text
(gdb) next
17	    int result = sum_to(limit);
(gdb) step
sum_to (n=4) at sum.c:5
5	    int total = 0;
(gdb) next
8	    for (i = 1; i <= n; i++) {
(gdb) next
9	        total += i;
(gdb) info locals
total = 0
i = 1
```

- `next` выполняет одну строку; если в строке есть вызов функции, функция выполняется **целиком**.
- `step` тоже выполняет строку, но в вызов **заходит**. Строка 17 вызывает `sum_to` — gdb перешёл внутрь и показал аргумент `n=4`.
- `info locals` печатает все локальные переменные текущей функции.

Ещё виток цикла и вопросы:

```text
(gdb) next
8	    for (i = 1; i <= n; i++) {
(gdb) next
9	        total += i;
(gdb) print i
$1 = 2
(gdb) print total
$2 = 1
(gdb) print total * 2 + n
$3 = 6
```

`print` понимает выражения Си: арифметику, обращение к полям, разыменование, вызовы функций. Каждый результат получает номер `$1`, `$2`, …, и к нему можно обратиться позже: `print $1 + 1`.

## Выйти из функции и закончить

```text
(gdb) finish
0x004014d8 in main () at sum.c:17
17	    int result = sum_to(limit);
Value returned is $4 = 10
(gdb) next
19	    printf("sum %d\n", result);
(gdb) print result
$5 = 10
(gdb) continue
sum 10
[Inferior 1 (process 16308) exited normally]
```

- `finish` выполняет функцию до конца, возвращается к вызывающему и печатает **возвращённое значение**. В обычном сеансе перед этим ещё идёт строка `Run till exit from #0 …`.
- `continue` пускает программу дальше — до следующей точки останова или до конца. «Inferior» на языке gdb — отлаживаемая программа.
- `quit` (или `q`) выходит из gdb.

Пустая строка (просто Enter) повторяет прошлую команду: пять раз `next` — это `next` и четыре Enter. У команд есть короткие имена: `b` — break, `r` — run, `n` — next, `s` — step, `p` — print, `c` — continue, `l` — list.

| Задача | gdb | Кнопка учебника |
|---|---|---|
| остановиться в начале | `break main`, `run` | **Debug** |
| точка останова | `break 9` | щелчок по номеру строки |
| строка без захода в функции | `next` | **Step over** |
| строка с заходом | `step` | **Step** |
| выйти из функции | `finish` | **Step out** |
| до следующей остановки | `continue` | **Continue** |
| посмотреть переменные | `info locals`, `print` | панель переменных |

> [!TIP]
> Если программа читает ввод, его передают так же, как в командной строке: `run < input.txt` или `run arg1 arg2`. Аргументы можно задать и заранее: `gdb --args ./prog -n 5`.

```quiz
? Чем `step` отличается от `next`?
+ step заходит в вызываемую функцию, next выполняет её целиком
- step выполняет одну команду процессора
- next пропускает строку, не выполняя её
- ничем

? Программа остановилась на `Breakpoint 1, main () at sum.c:16`. Выполнена ли строка 16?
+ нет, программа стоит перед ней
- да, программа стоит после неё
- зависит от ключа -O0

? Что делает `finish`?
+ дорабатывает текущую функцию до возврата и печатает возвращённое значение
- завершает программу
- выходит из gdb
- удаляет точку останова

? Зачем при отладке ключ `-O0`?
+ чтобы каждая строка исходника соответствовала своему куску кода и переменные не исчезали
- без него gdb не запустится
- он включает отладочные сведения
> Отладочные сведения включает -g; -O0 выключает оптимизацию.
```

## Упражнения

В задачах этой части ошибку удобно искать кнопкой **Debug**: это та же работа, что в gdb, только без ввода команд. Сначала запустите заготовку и посмотрите на неверный вывод, потом пройдите подозрительную функцию по шагам.

````task
id: tool-ex-3-1
title: Упражнение T3-1. Слишком много гласных
---
Программа считает гласные (a, e, i, o, u в любом регистре) в каждом слове ввода, но для любого слова печатает его длину. Пройдите `count_vowels` по шагам и посмотрите, при каких буквах растёт `count`. Найдите и исправьте ошибку.
---starter
#include <stdio.h>
#include <ctype.h>

/* Counts the vowels a, e, i, o, u (either case) in a word. */
static int count_vowels(const char *word)
{
    int count = 0;

    for (; *word != '\0'; word++) {
        int c = tolower((unsigned char)*word);

        if (c == 'a' || 'e' || 'i' || 'o' || 'u') {
            count++;
        }
    }
    return count;
}

int main(void)
{
    char word[64];

    while (scanf("%63s", word) == 1) {
        printf("%s: %d\n", word, count_vowels(word));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

/* Counts the vowels a, e, i, o, u (either case) in a word. */
static int count_vowels(const char *word)
{
    int count = 0;

    for (; *word != '\0'; word++) {
        int c = tolower((unsigned char)*word);

        if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u') {
            count++;
        }
    }
    return count;
}

int main(void)
{
    char word[64];

    while (scanf("%63s", word) == 1) {
        printf("%s: %d\n", word, count_vowels(word));
    }
    return 0;
}
---rules
forbid /\|\|\s*'[a-z]'/ после || стоит голая буква: такое условие всегда истинно
---tests
stdin: debugger Breakpoint gdb
stdout:
debugger: 3
Breakpoint: 4
gdb: 0
===
stdin: rhythm AEIOU queue
stdout:
rhythm: 0
AEIOU: 5
queue: 4
===
stdin: 
stdout:

---hint
В Си `'e'` — это число 101, а любое ненулевое число — «истина». Поэтому `c == 'a' || 'e'` истинно для любой буквы. Каждое сравнение пишется полностью: `c == 'a' || c == 'e' || …` — или `strchr("aeiou", c)` с проверкой, что `c` не ноль.
````

````task
id: tool-ex-3-2
title: Упражнение T3-2. Проценты не те
---
Программа переводит показания 10-битного АЦП (0…1023; шумный датчик иногда выдаёт и за пределами) в проценты 0…100. Но для любого значения печатает 100 или 0. Остановитесь в `clamp` (кнопка **Step** на строке с `to_percent`, затем ещё раз — в `clamp`) и посмотрите, какие значения пришли в `lo` и `hi`. Исправьте ошибку, не меняя функцию `clamp`.
---starter
#include <stdio.h>

/* Limits value to the range lo..hi. */
static int clamp(int value, int lo, int hi)
{
    if (value < lo) {
        return lo;
    }
    if (value > hi) {
        return hi;
    }
    return value;
}

/* Converts a 10-bit ADC reading (0..1023, may be noisy) to percent 0..100. */
static int to_percent(int raw)
{
    return clamp(raw * 100 / 1023, 100, 0);
}

int main(void)
{
    int raw;

    while (scanf("%d", &raw) == 1) {
        printf("%d -> %d%%\n", raw, to_percent(raw));
    }
    return 0;
}
---solution
#include <stdio.h>

/* Limits value to the range lo..hi. */
static int clamp(int value, int lo, int hi)
{
    if (value < lo) {
        return lo;
    }
    if (value > hi) {
        return hi;
    }
    return value;
}

/* Converts a 10-bit ADC reading (0..1023, may be noisy) to percent 0..100. */
static int to_percent(int raw)
{
    return clamp(raw * 100 / 1023, 0, 100);
}

int main(void)
{
    int raw;

    while (scanf("%d", &raw) == 1) {
        printf("%d -> %d%%\n", raw, to_percent(raw));
    }
    return 0;
}
---rules
require /value\s*<\s*lo/ функцию clamp менять не нужно
---tests
stdin: 0 512 1023
stdout:
0 -> 0%
512 -> 50%
1023 -> 100%
===
stdin: -40 1100 100 1022
stdout:
-40 -> 0%
1100 -> 100%
100 -> 9%
1022 -> 99%
---hint
Отладчик показывает `clamp (value=50, lo=100, hi=0)`: границы переданы в обратном порядке. Такие ошибки компилятор не ловит — оба аргумента `int`. В больших программах от них спасают структуры или имена вроде `clamp_range(value, (struct range){0, 100})`.
````
