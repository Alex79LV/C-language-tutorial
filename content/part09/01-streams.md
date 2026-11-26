---
id: files-intro
title: Потоки и файлы
summary: Что такое файл и поток, тип FILE, fopen и режимы, проверка на NULL, запись через fprintf, fclose, три стандартных потока, имена и пути файлов.
sources: Прата, гл. 13 («Communicating with Files», «Standard I/O»); Кочан, гл. 16 («Special Functions for Working with Files»); Шилдт «Полный справочник по C», гл. 9; King, гл. 22.1–22.2; K&R, разд. 7.5
---

## Зачем файлы

Переменные исчезают, когда программа завершается. **Файл** хранит данные на диске: настройки, таблицы рекордов, измерения. Другая программа или другой запуск прочитает их позже.

Для Си файл — просто **последовательность байтов**. Что они значат, решает программа.

## Поток

С файлом работают через **поток** — переменную типа `FILE *`. Порядок всегда один:

1. открыть — `fopen`;
2. проверить, что получилось;
3. читать или писать;
4. закрыть — `fclose`.

```c
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("scores.txt", "w");

    if (f == NULL) {
        printf("cannot open the file\n");
        return 1;
    }
    fprintf(f, "Anna %d\n", 120);
    fprintf(f, "Boris %d\n", 95);
    fclose(f);
    printf("done\n");
    return 0;
}
```

Под выводом программы учебник показывает файлы, которые она записала. Кнопка **Hex** показывает их байты: `0A` в конце строки — это `\n`.

`fprintf` — тот же `printf`, только первым аргументом идёт поток. Поля структуры `FILE` знать не нужно: это непрозрачный тип из урока [Модули](#/l/modules).

## Чтение

У этого урока есть файл. Его можно поправить прямо на странице.

```file cities.txt
London 14
Paris 17
Oslo 6
```

```c debug
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("cities.txt", "r");
    char name[20];
    int t, n = 0, sum = 0;

    if (f == NULL) {
        printf("cannot open the file\n");
        return 1;
    }
    while (fscanf(f, "%19s %d", name, &t) == 2) {
        printf("%-8s %3d\n", name, t);
        sum += t;
        n++;
    }
    fclose(f);
    if (n > 0) {
        printf("average %.1f\n", (double)sum / n);
    }
    return 0;
}
```

Выполните программу по шагам. В разделе **Open files** видно, как растёт **позиция** в файле: каждое чтение начинается там, где закончилось предыдущее.

## Режимы

| Режим | Чтение | Запись | Если файла нет | Если файл есть |
|---|---|---|---|---|
| `"r"` | да | — | ошибка, `NULL` | читается с начала |
| `"w"` | — | да | создаётся | **содержимое стирается** |
| `"a"` | — | да, в конец | создаётся | сохраняется |
| `"r+"` | да | да | ошибка, `NULL` | сохраняется |
| `"w+"` | да | да | создаётся | **содержимое стирается** |
| `"a+"` | да | да, в конец | создаётся | сохраняется |

Буква `b` (`"rb"`, `"wb"`) означает двоичный файл. О ней — в уроке [Двоичные файлы](#/l/binary-files).

> [!WARNING]
> `fopen(name, "w")` стирает файл **сразу**, ещё до первой записи. Открыть на запись вместо чтения — самый простой способ потерять данные.

## fopen может не получиться

Файла нет, имя написано с ошибкой, нет прав, диск переполнен. Тогда `fopen` возвращает `NULL`, и пользоваться потоком нельзя:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    FILE *f = fopen("citys.txt", "r");      /* a typo in the name */
    int c = fgetc(f);                       /* f is NULL */

    printf("%d\n", c);
    return 0;
}
```

Настоящая программа здесь аварийно завершится. Проверяйте результат `fopen` **всегда**.

## Стандартные потоки

Три потока открыты с самого начала:

| Поток | Что это | Кто пользуется |
|---|---|---|
| `stdin` | ввод | `scanf`, `getchar` |
| `stdout` | вывод | `printf`, `puts` |
| `stderr` | сообщения об ошибках | `perror`, `fprintf(stderr, …)` |

`printf("hi\n")` — то же, что `fprintf(stdout, "hi\n")`. Поэтому функция, которая принимает `FILE *`, умеет писать и в файл, и на экран:

```c
#include <stdio.h>

static void print_table(FILE *out)
{
    for (int i = 1; i <= 3; i++) {
        fprintf(out, "%d %d\n", i, i * i);
    }
}

int main(void)
{
    FILE *f = fopen("table.txt", "w");

    print_table(stdout);
    if (f != NULL) {
        print_table(f);
        fclose(f);
    }
    return 0;
}
```

## Имена файлов

`"data.txt"` ищется в **текущей папке** — там, откуда запустили программу. Можно указать путь: `"logs/today.txt"` или `"C:\\data\\log.txt"`. Обратная косая черта в строке удваивается. Прямая годится и в Windows, с ней проще.

> [!EMBEDDED]
> На микроконтроллере файловой системы обычно нет. Для SD-карт есть библиотека FatFs с похожими функциями: `f_open`, `f_read`, `f_write`, `f_close`. А потоки `stdout` и `stderr` часто направляют в последовательный порт.

```quiz
? Что вернёт `fopen`, если открыть файл не удалось?
+ `NULL`
- `EOF`
- 0 байт
- пустой файл

? Что случится с существующим файлом при `fopen(name, "w")`?
+ содержимое сотрётся
- новые данные добавятся в конец
- ошибка

? Какой режим добавляет в конец файла?
= "a"
= a

? Куда пишет `fprintf(stdout, "x")`?
+ туда же, куда `printf`
- в файл `stdout.txt`
- никуда

? Где ищется файл `"data.txt"`?
+ в текущей папке программы
- рядом с файлом `.c`
- на рабочем столе
```

## Практика

````task
id: write-squares
title: Таблица в файл
---
Программа читает `n` и записывает в файл `squares.txt` числа от 1 до `n`: в каждой строке число, его квадрат и куб через пробел. На экран выводится `N lines written`. Если `n` меньше 1, файл не создаётся, печатается `nothing to write`.
---starter
#include <stdio.h>

int main(void)
{
    int n;

    if (scanf("%d", &n) != 1) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;
    FILE *f;

    if (scanf("%d", &n) != 1) {
        return 1;
    }
    if (n < 1) {
        printf("nothing to write\n");
        return 0;
    }
    f = fopen("squares.txt", "w");
    if (f == NULL) {
        printf("cannot open the file\n");
        return 1;
    }
    for (int i = 1; i <= n; i++) {
        fprintf(f, "%d %d %d\n", i, i * i, i * i * i);
    }
    fclose(f);
    printf("%d lines written\n", n);
    return 0;
}
---rules
require /==\s*NULL|!=\s*NULL|!\s*\w+\s*\)/ Результат `fopen` проверяется.
require /\bfclose\s*\(/ Файл закрывается.
---tests
stdin: 3
stdout:
3 lines written
outfile: squares.txt
1 1 1
2 4 8
3 9 27
===
stdin: 1
stdout:
1 lines written
outfile: squares.txt
1 1 1
===
stdin: 0
stdout:
nothing to write
---hint
Открывайте файл после проверки `n`: режим `"w"` создаёт файл сразу.
````

````task
id: best-score
title: Лучший результат
---
Имя файла передаётся программе аргументом. В строках файла — имя (до 19 символов) и очки. Напечатайте лучшего игрока и его очки через пробел; при равенстве — того, кто раньше. Для пустого файла — `no scores`, если файл не открылся — `cannot open ИМЯ`, и код завершения 1.
---starter
#include <stdio.h>

int main(int argc, char *argv[])
{
    if (argc != 2) {
        return 1;
    }

    return 0;
}
---file game.txt
Anna 120
Boris 95
Clara 120
Denis 7
---file losers.txt
Tom -5
Ann -20
---file empty.txt
---solution
#include <stdio.h>
#include <string.h>

int main(int argc, char *argv[])
{
    char name[20], best_name[20] = "";
    int score, best = 0, n = 0;
    FILE *f;

    if (argc != 2) {
        return 1;
    }
    f = fopen(argv[1], "r");
    if (f == NULL) {
        printf("cannot open %s\n", argv[1]);
        return 1;
    }
    while (fscanf(f, "%19s %d", name, &score) == 2) {
        if (n == 0 || score > best) {
            best = score;
            strcpy(best_name, name);
        }
        n++;
    }
    fclose(f);
    if (n == 0) {
        printf("no scores\n");
    } else {
        printf("%s %d\n", best_name, best);
    }
    return 0;
}
---rules
require /\bfclose\s*\(/ Файл закрывается.
---tests
args: game.txt
stdout:
Anna 120
===
args: losers.txt
stdout:
Tom -5
===
args: empty.txt
stdout:
no scores
===
args: nothing.txt
stdout:
cannot open nothing.txt
---hint
Имя файла — `argv[1]`. Первый результат считается лучшим независимо от знака.
````
