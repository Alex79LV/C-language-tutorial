---
id: tool-3-3
title: Точки останова с условием и точки наблюдения
summary: break … if и condition; tbreak; ignore и счётчик попаданий; info breakpoints, disable, delete; display; until для выхода из цикла; watch — остановка, когда меняется переменная; аппаратные точки наблюдения; как watch находит выход за границу массива.
sources: Zhirkov I. «Low-Level Programming» (2017), прил. A «Using gdb»; Jones L. «Mastering System Programming with C» (2024), 10.2 «Using gdb for Interactive Debugging»; руководство «Debugging with GDB», гл. «Stopping and Continuing» (Breakpoints, Watchpoints, Break Conditions)
---

Простая точка останова плоха в цикле: ошибка проявляется на тысячном витке, а останавливаться приходится на каждом. В этом уроке — способы остановиться **ровно там, где нужно**.

Пример — усреднение показаний АЦП:

```c norun
//// data.c
#include <stdio.h>
#include <stdint.h>

struct reading {
    uint16_t raw;
    int8_t offset;
    float volts;
};

static float convert(struct reading *r)
{
    r->volts = (r->raw + r->offset) * 3.3f / 4095.0f;
    return r->volts;
}

int main(void)
{
    struct reading log[5] = {{100, 0, 0}, {2048, -3, 0}, {4095, 0, 0}, {512, 2, 0}, {0, 1, 0}};
    int i;
    float sum = 0;

    for (i = 0; i < 5; i++) {
        sum += convert(&log[i]);
    }
    printf("average %.3f V\n", sum / 5);
    return 0;
}
```

## Условие, временная точка, display

```text
(gdb) break convert if r->raw > 4000
Breakpoint 1 at 0x40148f: file data.c, line 12.
(gdb) tbreak 25
Temporary breakpoint 2 at 0x401577: file data.c, line 25.
(gdb) run

Breakpoint 1, convert (r=0x61ff00) at data.c:12
12	    r->volts = (r->raw + r->offset) * 3.3f / 4095.0f;
(gdb) print *r
$1 = {raw = 4095, offset = 0 '\000', volts = 0}
(gdb) up
#1  0x00401561 in main () at data.c:23
23	        sum += convert(&log[i]);
(gdb) print i
$2 = 2
```

- `break … if условие` останавливает, только когда условие истинно. Первые два вызова `convert` прошли мимо; остановка — на третьем, где `raw` равно 4095. Условие пишется на Си и вычисляется в кадре точки останова. Добавить условие к уже поставленной точке можно командой `condition 1 r->raw > 4000`, снять — `condition 1`.
- `tbreak` — **временная** точка: после первой остановки она удаляется сама.

```text
(gdb) display sum
(gdb) info breakpoints
Num     Type           Disp Enb Address    What
1       breakpoint     keep y   0x0040148f in convert at data.c:12
	stop only if r->raw > 4000
	breakpoint already hit 1 time
2       breakpoint     del  y   0x00401577 in main at data.c:25
(gdb) continue

Temporary breakpoint 2, main () at data.c:25
25	    printf("average %.3f V\n", sum / 5);
1: sum = 5.44358921
(gdb) print sum / 5
$3 = 1.08871782
```

- `display выражение` — показывать значение при **каждой** остановке (строка `1: sum = …`). Убрать — `undisplay 1`.
- `info breakpoints` — таблица точек: номер, тип, `Disp` (`keep` — остаётся, `del` — удалится после остановки), `Enb` (включена ли), место, условие и сколько раз в неё попадали.
- `disable 1` и `enable 1` выключают и включают точку, не удаляя её. `delete 1` удаляет, `delete` без номера — все.

## Пропустить N попаданий

`ignore номер N` велит пропустить следующие N попаданий. Это удобно, когда ошибка появляется на известном витке. Пропущенные попадания **считаются**: после двух пропусков и двух остановок gdb пишет `already hit 4 times`. Проверено на `sum.c` из урока 1, точка на строке 9 (тело цикла):

```text
(gdb) break 9
Breakpoint 1 at 0x40149f: file sum.c, line 9.
(gdb) ignore 1 2
Will ignore next 2 crossings of breakpoint 1.
(gdb) info breakpoints
Num     Type           Disp Enb Address    What
1       breakpoint     keep y   0x0040149f in sum_to at sum.c:9
	ignore next 2 hits
(gdb) run

Breakpoint 1, sum_to (n=4) at sum.c:9
9	        total += i;
(gdb) continue

Breakpoint 1, sum_to (n=4) at sum.c:9
9	        total += i;
(gdb) info breakpoints
Num     Type           Disp Enb Address    What
1       breakpoint     keep y   0x0040149f in sum_to at sum.c:9
	breakpoint already hit 4 times
```

Первая остановка — на третьем витке (`i = 3`), вторая — на четвёртом.

Счётчик помогает и наоборот: поставьте точку с `ignore 1 100000`, дождитесь падения и посмотрите `info breakpoints`. Если там `already hit 731 times`, то перезапустите с `ignore 1 730`, и программа остановится прямо на роковом витке.

## Выйти из цикла: until

```text
(gdb) break 8
Breakpoint 1 at 0x401496: file sum.c, line 8.
(gdb) run

Breakpoint 1, sum_to (n=4) at sum.c:8
8	    for (i = 1; i <= n; i++) {
(gdb) next
9	        total += i;
(gdb) next
8	    for (i = 1; i <= n; i++) {
(gdb) until
11	    return total;
(gdb) print i
$1 = 5
(gdb) print total
$2 = 10
```

На заголовке цикла после витка `next` пошёл бы на следующий виток. `until` выполняет программу, пока она не дойдёт до строки **ниже** текущей: остаток цикла пролетает целиком. `until 11` — то же, но до указанной строки.

## Точка наблюдения: watch

Самые неприятные ошибки — когда переменная меняется «сама». Кто-то пишет мимо массива, через висячий указатель или по неверному индексу. Искать такое место точками останова долго. **Точка наблюдения** останавливает программу в момент, когда меняется значение выражения:

```c norun
//// watch.c
#include <stdio.h>

int main(void)
{
    int limit = 100;
    int samples[4];
    int i;

    for (i = 0; i <= 4; i++) {
        samples[i] = i * 10;
    }
    printf("limit %d\n", limit);
    return 0;
}
```

Программа печатает `limit 40`, хотя `limit` нигде не меняется.

```text
(gdb) break 9
Breakpoint 1 at 0x40149f: file watch.c, line 9.
(gdb) run

Breakpoint 1, main () at watch.c:9
9	    for (i = 0; i <= 4; i++) {
(gdb) print limit
$1 = 100
(gdb) print &limit
$2 = (int *) 0x61ff18
(gdb) print &samples[4]
$3 = (int *) 0x61ff18
(gdb) watch limit
Hardware watchpoint 2: limit
(gdb) continue
Hardware watchpoint 2: limit

Old value = 100
New value = 40
main () at watch.c:9
9	    for (i = 0; i <= 4; i++) {
(gdb) print i
$4 = 4
(gdb) print samples
$5 = {0, 10, 20, 30}
```

Остановка случилась сразу после записи, при `i = 4`. gdb показывает следующую строку (9): запись `samples[i] = …` в строке 10 уже выполнена. Ответ виден и в адресах: `&samples[4]` совпадает с `&limit`. Пятый элемент массива из четырёх — это переменная, которая лежит в стеке сразу за ним. Условие цикла `i <= 4` должно быть `i < 4`. Учебная машина нашла бы ту же ошибку сразу: она не даёт выйти за границы массива.

`Hardware watchpoint` — gdb поручил слежку **отладочным регистрам** процессора: процессор сам останавливается при записи по адресу, и программа работает с обычной скоростью. Таких регистров мало (у x86 — четыре, у Cortex-M — тоже единицы; об этом в уроке 5). Если регистров не хватает, gdb переходит на программную точку наблюдения: выполняет программу по одной команде и сравнивает значение. Это работает в сотни раз медленнее.

Когда функция, где живёт переменная, заканчивается, точка наблюдения удаляется сама:

```text
Watchpoint 2 deleted because the program has left the block in
which its expression is valid.
```

Есть ещё `rwatch` — остановка при чтении и `awatch` — при любом доступе. За глобальной переменной или за ячейкой по адресу можно следить всё время: `watch *(int *)0x61ff18`.

> [!EMBEDDED]
> На микроконтроллере точка наблюдения часто единственный способ поймать порчу памяти. Кто затёр флаг, обработчик прерывания или основной цикл? Ставят `watch flag` и запускают: отладчик остановится на той команде, которая писала. Слежка идёт силами самого процессора (блок DWT у Cortex-M), поэтому скорость программы и тайминги прерываний не страдают.

```quiz
? Как остановиться в `convert` только для показания больше 4000?
+ break convert if r->raw > 4000
- break convert 4000
- watch r->raw > 4000
- tbreak convert

? Точка останова с `ignore 1 3` попала в цикл пять раз. Что покажет `info breakpoints`?
+ already hit 5 times: пропущенные попадания тоже считаются
- already hit 2 times
- already hit 3 times

? Что делает `watch limit`?
+ останавливает программу в момент, когда значение limit меняется
- печатает limit при каждой остановке
- запрещает менять limit

? Чем `tbreak` отличается от `break`?
+ после первой остановки точка удаляется
- останавливает только при условии
- работает только в циклах
```

## Упражнения

````task
id: tool-ex-3-5
title: Упражнение T3-5. Модель точек останова
---
Модель того, как gdb обрабатывает точки останова. Вход — команды до слова `run`, затем номера строк, через которые проходит программа (по порядку):

- `break L` и `tbreak L` создают точку на строке L. Номера точек — 1, 2, … в порядке создания, как в gdb (номер удалённой точки не переиспользуется);
- `ignore N K` — пропустить следующие K попаданий в точку N; `disable N`, `enable N`, `delete N`;
- если точки N нет (или она удалена): `No breakpoint number N.`

Проход строки, на которой стоит включённая точка (на строке не больше одной точки): попадание считается, даже если оно пропущено по `ignore`. Если пропускать больше нечего, программа останавливается: `Breakpoint N, line L` или `Temporary breakpoint N, line L` (временная после этого удаляется).

В конце: `exited normally after S stops` (`1 stop` в единственном числе) и таблица оставшихся точек по номерам: `N keep|del  y|n line L` (у временной вместо `keep` — `del ` с пробелом, чтобы столбцы совпадали), под ней, если были попадания, `\tbreakpoint already hit K time` (`times`, если K не равно 1), и, если пропуски остались, `\tignore next K hits`. Если точек не осталось: `No breakpoints or watchpoints.`
---starter
#include <stdio.h>
#include <string.h>

#define MAX_BP 16

struct breakpoint {
    int line;
    int temporary;          /* tbreak: deleted after the first stop */
    int enabled;
    int ignore;             /* crossings still to skip */
    int hits;
    int deleted;
};

static struct breakpoint bps[MAX_BP + 1];   /* numbers start at 1, like in gdb */
static int nbps;

/* Reads commands, then "run" and the lines the program crosses, one by one. */
int main(void)
{
    char cmd[16];
    int a, b;

    while (scanf("%15s", cmd) == 1 && strcmp(cmd, "run") != 0) {
        if ((strcmp(cmd, "break") == 0 || strcmp(cmd, "tbreak") == 0) && scanf("%d", &a) == 1
            && nbps < MAX_BP) {
            nbps++;
            bps[nbps].line = a;
            bps[nbps].enabled = 1;
            bps[nbps].temporary = cmd[0] == 't';
        } else if (strcmp(cmd, "ignore") == 0 && scanf("%d %d", &a, &b) == 2) {
            bps[a].ignore = b;
        }
    }
    while (scanf("%d", &a) == 1) {
        /* a line is crossed */
    }
    printf("exited normally after 0 stops\n");
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_BP 16

struct breakpoint {
    int line;
    int temporary;          /* tbreak: deleted after the first stop */
    int enabled;
    int ignore;             /* crossings still to skip */
    int hits;
    int deleted;
};

static struct breakpoint bps[MAX_BP + 1];   /* numbers start at 1, like in gdb */
static int nbps;

/* Number of a live breakpoint, or 0 with a message. */
static int existing(int n)
{
    if (n < 1 || n > nbps || bps[n].deleted) {
        printf("No breakpoint number %d.\n", n);
        return 0;
    }
    return n;
}

/* One crossing of a source line: returns 1 if the program stops here. */
static int cross(int line)
{
    int n;

    for (n = 1; n <= nbps; n++) {
        struct breakpoint *b = &bps[n];

        if (b->deleted || !b->enabled || b->line != line) {
            continue;
        }
        b->hits++;                              /* ignored crossings count too */
        if (b->ignore > 0) {
            b->ignore--;
            return 0;
        }
        printf("%s %d, line %d\n", b->temporary ? "Temporary breakpoint" : "Breakpoint", n, line);
        if (b->temporary) {
            b->deleted = 1;
        }
        return 1;
    }
    return 0;
}

static void info_breakpoints(void)
{
    int n, any = 0;

    for (n = 1; n <= nbps; n++) {
        const struct breakpoint *b = &bps[n];

        if (b->deleted) {
            continue;
        }
        any = 1;
        printf("%d %s %c line %d\n", n, b->temporary ? "del " : "keep", b->enabled ? 'y' : 'n', b->line);
        if (b->hits > 0) {
            printf("\tbreakpoint already hit %d time%s\n", b->hits, b->hits == 1 ? "" : "s");
        }
        if (b->ignore > 0) {
            printf("\tignore next %d hits\n", b->ignore);
        }
    }
    if (!any) {
        printf("No breakpoints or watchpoints.\n");
    }
}

/* Reads commands, then "run" and the lines the program crosses, one by one. */
int main(void)
{
    char cmd[16];
    int a, b, stops = 0;

    while (scanf("%15s", cmd) == 1 && strcmp(cmd, "run") != 0) {
        if ((strcmp(cmd, "break") == 0 || strcmp(cmd, "tbreak") == 0) && scanf("%d", &a) == 1
            && nbps < MAX_BP) {
            nbps++;
            bps[nbps].line = a;
            bps[nbps].enabled = 1;
            bps[nbps].temporary = cmd[0] == 't';
        } else if (strcmp(cmd, "ignore") == 0 && scanf("%d %d", &a, &b) == 2 && existing(a)) {
            bps[a].ignore = b;
        } else if (strcmp(cmd, "disable") == 0 && scanf("%d", &a) == 1 && existing(a)) {
            bps[a].enabled = 0;
        } else if (strcmp(cmd, "enable") == 0 && scanf("%d", &a) == 1 && existing(a)) {
            bps[a].enabled = 1;
        } else if (strcmp(cmd, "delete") == 0 && scanf("%d", &a) == 1 && existing(a)) {
            bps[a].deleted = 1;
        }
    }
    while (scanf("%d", &a) == 1) {
        stops += cross(a);
    }
    printf("exited normally after %d stop%s\n", stops, stops == 1 ? "" : "s");
    info_breakpoints();
    return 0;
}
---tests
stdin: break 9 tbreak 11 break 5 ignore 1 2 run 5 8 9 8 9 8 9 8 9 8 11
stdout:
Breakpoint 3, line 5
Breakpoint 1, line 9
Breakpoint 1, line 9
Temporary breakpoint 2, line 11
exited normally after 4 stops
1 keep y line 9
	breakpoint already hit 4 times
3 keep y line 5
	breakpoint already hit 1 time
===
stdin: break 9 tbreak 11 break 8 ignore 3 2 disable 1 run 5 8 9 8 9 8 9 8 11
stdout:
Breakpoint 3, line 8
Breakpoint 3, line 8
Temporary breakpoint 2, line 11
exited normally after 3 stops
1 keep n line 9
3 keep y line 8
	breakpoint already hit 4 times
===
stdin: tbreak 3 run 3 3
stdout:
Temporary breakpoint 1, line 3
exited normally after 1 stop
No breakpoints or watchpoints.
===
stdin: break 4 delete 1 ignore 1 1 break 4 ignore 2 5 run 4 4 4
stdout:
No breakpoint number 1.
exited normally after 0 stops
2 keep y line 4
	breakpoint already hit 3 times
	ignore next 2 hits
===
stdin: run 1 2 3
stdout:
exited normally after 0 stops
No breakpoints or watchpoints.
---hint
Порядок в `cross` важен: сначала `hits++`, потом проверка `ignore`. Так пропущенные попадания попадают в счётчик, как в настоящем gdb. Временная точка после остановки помечается `deleted` и больше не срабатывает и не печатается.
````

````task
id: tool-ex-3-6
title: Упражнение T3-6. Кто испортил порог
---
Программа читает четыре показания датчика и печатает те, что выше порога (`alarm: X`), а в конце — сам порог: `threshold T`. Порог задан один раз и нигде не меняется, но в настоящей программе после цикла он «сам» становится другим, а учебная машина останавливает заготовку с ошибкой. Найдите и исправьте ошибку. В gdb её поймал бы `watch threshold`; в учебнике — кнопка **Debug** и сообщение машины.

На вход подаётся больше четырёх чисел — лишние программа не читает.
---starter
#include <stdio.h>

#define COUNT 4

int main(void)
{
    int threshold = 50;
    int samples[COUNT];
    int i;

    for (i = 0; i <= COUNT; i++) {
        if (scanf("%d", &samples[i]) != 1) {
            samples[i] = 0;
        }
    }
    for (i = 0; i < COUNT; i++) {
        if (samples[i] > threshold) {
            printf("alarm: %d\n", samples[i]);
        }
    }
    printf("threshold %d\n", threshold);
    return 0;
}
---solution
#include <stdio.h>

#define COUNT 4

int main(void)
{
    int threshold = 50;
    int samples[COUNT];
    int i;

    for (i = 0; i < COUNT; i++) {
        if (scanf("%d", &samples[i]) != 1) {
            samples[i] = 0;
        }
    }
    for (i = 0; i < COUNT; i++) {
        if (samples[i] > threshold) {
            printf("alarm: %d\n", samples[i]);
        }
    }
    printf("threshold %d\n", threshold);
    return 0;
}
---rules
forbid /<=\s*COUNT/ цикл по массиву из COUNT элементов идёт до i < COUNT
---tests
stdin: 10 60 50 99 7
stdout:
alarm: 60
alarm: 99
threshold 50
===
stdin: 51 52 53 54 1000
stdout:
alarm: 51
alarm: 52
alarm: 53
alarm: 54
threshold 50
===
stdin: 1 2
stdout:
threshold 50
---hint
Массив из `COUNT` элементов имеет индексы `0 … COUNT-1`. Условие `i <= COUNT` делает лишний, пятый виток, и `scanf` пишет пятое число туда, где лежит соседняя переменная. Какая именно, решает компилятор, поэтому в gcc такую ошибку и находят по `watch`.
````
