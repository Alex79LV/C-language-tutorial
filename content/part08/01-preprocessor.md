---
id: preprocessor-intro
title: Что делает препроцессор
summary: Этапы сборки, препроцессор как обработка текста, #include, #define для констант, почему макрос берут в скобки, #undef, предопределённые имена, константа через #define, const и enum.
sources: Прата, гл. 16 («Manifest Constants: #define», «File Inclusion: #include»); Кочан, гл. 13; Шилдт «Полный справочник по C», гл. 10; King, гл. 14.1–14.3
---

## До компилятора

Между текстом программы и готовым файлом несколько этапов. Первый — **препроцессор**. Он ничего не знает о типах и функциях Си и работает с текстом:

- выполняет строки, которые начинаются с `#`, — **директивы**;
- заменяет **макросы** их содержимым;
- удаляет комментарии.

Результат — чистый текст на Си, и только его видит компилятор. Посмотреть на него можно командой `gcc -E program.c`. Схема всех этапов — на карте [Build pipeline](#/flow/build).

Правила записи директив:

- `#` стоит первым в строке (перед ним могут быть пробелы);
- директива занимает **одну строку**, точки с запятой в конце нет;
- длинную директиву переносят, поставив в конце строки `\`.

## #include

`#include` заменяется **целым текстом** указанного файла:

```c norun
#include <stdio.h>      /* look in the system folders */
#include "config.h"     /* look next to the program first */
```

Внутри `stdio.h` лежат прототипы `printf`, `scanf` и других функций, тип `FILE`, константа `EOF`. Самих функций там нет: они в библиотеке, и подключает их компоновщик.

## Константы

```c
#include <stdio.h>

#define ROWS 2
#define COLS 3
#define CELLS (ROWS * COLS)         /* a macro may use other macros */
#define GREETING "table"

int main(void)
{
    int t[ROWS][COLS] = { { 1, 2, 3 }, { 4, 5, 6 } };

    printf("%s of %d cells\n", GREETING, CELLS);
    for (int r = 0; r < ROWS; r++) {
        for (int c = 0; c < COLS; c++) {
            printf("%d ", t[r][c]);
        }
        printf("\n");
    }
    printf("ROWS\n");               /* not replaced inside a string */
    return 0;
}
```

Замена идёт **по словам**: `ROWS` в строке `"ROWS"` и в имени `MAX_ROWS` не меняется.

## Скобки

Препроцессор подставляет текст и не думает о приоритетах:

```c
#include <stdio.h>

#define WRONG 2 + 3
#define RIGHT (2 + 3)

int main(void)
{
    printf("%d\n", WRONG * 10);     /* 2 + 3 * 10 */
    printf("%d\n", RIGHT * 10);     /* (2 + 3) * 10 */
    return 0;
}
```

Правило: **если в макросе есть операция, возьмите всё выражение в скобки**. Отрицательное число — тоже: `#define EMPTY (-1)`.

Другие частые ошибки:

```c norun
#define MAX 100;            /* the semicolon becomes part of the text */
#define LIMIT = 50          /* so does the equals sign */

int a[MAX];                 /* int a[100;]; */
int x = LIMIT;              /* int x = = 50; */
```

Сообщение компилятора укажет на строку **использования**, а не на `#define`. Если ошибка выглядит необъяснимой, проверьте макросы в этой строке.

## #undef и предопределённые имена

`#undef NAME` отменяет макрос. Несколько имён определены заранее:

```c
#include <stdio.h>

int main(void)
{
    printf("%s, line %d\n", __FILE__, __LINE__);
    printf("function %s\n", __func__);
#undef EOF
#define EOF_TEXT "end of file"
    printf("%s\n", EOF_TEXT);
    return 0;
}
```

| Имя | Значение |
|---|---|
| `__FILE__` | имя файла, строка |
| `__LINE__` | номер строки, число |
| `__DATE__`, `__TIME__` | когда файл скомпилирован |
| `__func__` | имя текущей функции (не макрос, а массив символов) |

Имена, которые начинаются с двух подчёркиваний или с подчёркивания и заглавной буквы, зарезервированы для компилятора. Своих таких не заводите.

## #define, const или enum

| | `#define N 10` | `const int n = 10;` | `enum { N = 10 };` |
|---|---|---|---|
| размер массива, `case` | да | нет | да |
| тип | нет: просто текст | есть | `int` |
| видно в отладчике | нет | да | да |
| область видимости | до конца файла | как у переменной | как у переменной |
| строки, вещественные | да | да | нет |

Практичный выбор: для группы связанных целых — `enum`, для размеров и настроек — `#define`, для остального — `const`.

> [!EMBEDDED]
> В прошивках через `#define` задают частоту процессора, номера ножек, размеры буферов. Barr Group и MISRA требуют скобок вокруг выражений в макросах: ошибка с приоритетами в расчёте делителя таймера незаметна до первого запуска на плате.

```quiz
? Когда работает препроцессор?
+ до компиляции
- во время выполнения
- после компоновки

? Что напечатает программа?
| #define SUM 1 + 4
| printf("%d", SUM * 2);
= 9

? Чему заменится `MAX` в `char s[] = "MAX";` после `#define MAX 10`?
+ ничему: внутри строки замены нет
- 10
- "10"

? Нужна ли точка с запятой после `#define N 5`?
+ нет: она станет частью текста
- да

? Где искать файл `#include "my.h"`?
+ сначала рядом с программой
- только в системных папках
- в интернете
```

## Практика

````task
id: fix-macros
title: Исправить макросы
---
Программа должна напечатать площадь рамки: внешний прямоугольник `WIDTH` на `HEIGHT` минус внутренний, который меньше на `BORDER` с каждой стороны. Сейчас ответ неверный. Исправьте **только строки `#define`**.
---starter
#include <stdio.h>

#define WIDTH 10 + 10
#define HEIGHT 10
#define BORDER 1 + 1
#define INNER_W WIDTH - 2 * BORDER
#define INNER_H HEIGHT - 2 * BORDER

int main(void)
{
    printf("%d\n", WIDTH * HEIGHT - INNER_W * INNER_H);
    return 0;
}
---solution
#include <stdio.h>

#define WIDTH (10 + 10)
#define HEIGHT 10
#define BORDER (1 + 1)
#define INNER_W (WIDTH - 2 * BORDER)
#define INNER_H (HEIGHT - 2 * BORDER)

int main(void)
{
    printf("%d\n", WIDTH * HEIGHT - INNER_W * INNER_H);
    return 0;
}
---rules
require /printf\(""\s*,\s*WIDTH \* HEIGHT - INNER_W \* INNER_H\)/ Строка с `printf` не изменена.
require /#define WIDTH \(?10 \+ 10/ Значение `WIDTH` по-прежнему `10 + 10`.
---tests
stdout:
104
---hint
Возьмите в скобки каждое определение, где есть операция. 20 · 10 − 16 · 6 = 104.
````

````task
id: config-macros
title: Настройки через макросы
---
Программа печатает линейку: `COUNT` делений, между ними `STEP` чёрточек, под ней номера. Сейчас все числа написаны прямо в коде. Заведите макросы `COUNT` (5) и `STEP` (4) и перепишите программу так, чтобы чисел 4 и 5 вне `#define` не осталось. Ширину номера задайте через `%*d`: ширина `STEP + 1`.

Вывод:

```
|----|----|----|----|
0    1    2    3    4
```
---starter
#include <stdio.h>

int main(void)
{
    printf("|----|----|----|----|\n");
    printf("0    1    2    3    4\n");
    return 0;
}
---solution
#include <stdio.h>

#define COUNT 5
#define STEP 4

int main(void)
{
    for (int i = 0; i < COUNT; i++) {
        printf("|");
        for (int j = 0; i < COUNT - 1 && j < STEP; j++) {
            printf("-");
        }
    }
    printf("\n0");
    for (int i = 1; i < COUNT; i++) {
        printf("%*d", STEP + 1, i);
    }
    printf("\n");
    return 0;
}
---rules
require /#define\s+COUNT\s+5\b/ Определён макрос `COUNT`.
require /#define\s+STEP\s+4\b/ Определён макрос `STEP`.
forbid /\bmain\b[\s\S]*[^\w][45]\b/ Чисел 4 и 5 в тексте функции нет.
---tests
stdout:
|----|----|----|----|
0    1    2    3    4
---hint
Внешний цикл по делениям, внутренний по чёрточкам; после последнего деления чёрточек нет. `%*d` берёт ширину из аргументов: `printf("%*d", STEP + 1, i)`.
````
