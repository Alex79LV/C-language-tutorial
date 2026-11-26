---
id: function-basics
title: Зачем нужны функции
summary: Определение и вызов функции, функции без результата, параметры, порядок выполнения программы. Как функции избавляют от повторов и дают имена действиям.
sources: Прата, гл. 9 («Reviewing Functions», «Function Arguments»); Кочан, гл. 8; King, гл. 9.1; Шилдт «Полный справочник по C», гл. 6
---

## Повторяющийся код

Представьте программу, которая трижды печатает разделительную линию из 20 звёздочек. Цикл пришлось бы написать трижды, а если линия должна стать длиннее — трижды исправить. **Функция** — фрагмент программы с именем: его пишут один раз и вызывают сколько угодно.

```c debug
#include <stdio.h>

void print_line(void)
{
    for (int i = 0; i < 20; i++) {
        putchar('*');
    }
    putchar('\n');
}

int main(void)
{
    print_line();
    printf("  Report\n");
    print_line();
    printf("  The end\n");
    print_line();
    return 0;
}
```

Вы уже пользовались функциями: `printf`, `scanf`, `sqrt`, `toupper`. И `main` — тоже функция, с неё начинается программа.

## Устройство определения

```c norun
void print_line(void)       /* result type, name, parameters */
{
    /* body */
}
```

- **тип результата**: `void` означает «функция ничего не возвращает»;
- **имя** — по тем же правилам, что у переменных. Хорошее имя — глагол: `print_line`, `read_number`, `count_digits`;
- **параметры** в скобках; `void` означает «параметров нет»;
- **тело** в фигурных скобках.

Функции пишут одну за другой. Определить функцию **внутри** другой в Си нельзя.

Вызов — имя и круглые скобки: `print_line();`. Скобки обязательны, даже если они пустые: запись `print_line;` — законная инструкция, которая **ничего не делает**. Компилятор о ней предупредит: `statement with no effect`.

## Как это выполняется

При вызове выполнение **переходит** в тело функции, а после её закрывающей скобки возвращается в точку вызова. Нажмите **Debug** и пройдите первый пример кнопкой **Step**. Потом попробуйте **Step over**: она выполняет вызов целиком, не заходя внутрь.

Функции могут вызывать друг друга:

```c debug
#include <stdio.h>

void print_stars(void)
{
    printf("*****\n");
}

void print_box(void)
{
    print_stars();
    printf("*   *\n");
    print_stars();
}

int main(void)
{
    print_box();
    printf("done\n");
    return 0;
}
```

## Параметры

Линия всегда из 20 звёздочек — слишком жёстко. Пусть вызывающий сам решает, какой она будет. Для этого у функции есть **параметры** — переменные, которые получают значения при вызове:

```c debug
#include <stdio.h>

void print_line(char symbol, int length)
{
    for (int i = 0; i < length; i++) {
        putchar(symbol);
    }
    putchar('\n');
}

int main(void)
{
    print_line('*', 20);
    print_line('-', 10);
    int width = 5;
    print_line('=', width * 3);         /* any expression will do */
    return 0;
}
```

Значения в вызове — `'*'` и `20` — называют **аргументами**. Первый аргумент попадает в первый параметр, второй во второй. Число и порядок должны совпадать с определением.

У каждого параметра свой тип: `(int a, int b)`, а не `(int a, b)`.

## Что дают функции

- **Нет повторов.** Исправление делается в одном месте.
- **Имя объясняет смысл.** `print_line('-', 10)` понятнее цикла, который рисует линию.
- **Можно думать по частям.** Написав и проверив функцию, забываете, как она устроена, и помните только, что она делает. Прата называет это взглядом на функцию как на «чёрный ящик».
- **Повторное использование.** Удачную функцию переносят в другую программу.

> [!EMBEDDED]
> Barr Group (правило 6.2) ограничивает функцию одной печатной страницей, самое большее 100 строками. Длинную функцию трудно прочитать и ещё труднее проверить.

```quiz
? Сколько строк напечатает программа?
| void hello(void) { printf("hi\n"); }
| int main(void)
| {
|     hello();
|     hello();
|     return 0;
| }
= 2

? С какой функции начинается выполнение программы?
+ с `main`
- с первой в файле
- с последней в файле

? Что означает `void` перед именем функции?
+ функция не возвращает результат
- у функции нет параметров
- функция пустая

? Что делает инструкция `print_line;` без скобок?
+ ничего
- вызывает функцию
- определяет функцию

? Как называются значения, которые передают при вызове?
+ аргументы
- прототипы
- результаты
```

## Практика

````task
id: greeting-function
title: Приветствие
---
Напишите функцию `greet(int hour)`, которая печатает приветствие по часу: `Good morning` (с 5 до 11 включительно), `Good afternoon` (с 12 до 17), `Good evening` (с 18 до 22), иначе `Good night`. Функция `main` уже готова.
---starter
#include <stdio.h>

void greet(int hour)
{

}

int main(void)
{
    int hour;

    while (scanf("%d", &hour) == 1) {
        greet(hour);
    }
    return 0;
}
---solution
#include <stdio.h>

void greet(int hour)
{
    if (hour >= 5 && hour <= 11) {
        printf("Good morning\n");
    } else if (hour >= 12 && hour <= 17) {
        printf("Good afternoon\n");
    } else if (hour >= 18 && hour <= 22) {
        printf("Good evening\n");
    } else {
        printf("Good night\n");
    }
}

int main(void)
{
    int hour;

    while (scanf("%d", &hour) == 1) {
        greet(hour);
    }
    return 0;
}
---tests
stdin: 8 12 20 2
stdout:
Good morning
Good afternoon
Good evening
Good night
===
stdin: 5 11 17 18 22 23 0 4
stdout:
Good morning
Good morning
Good afternoon
Good evening
Good evening
Good night
Good night
Good night
---hint
Цепочка `else if` внутри функции работает так же, как в `main`. Проверьте границы.
````

````task
id: draw-rectangle
title: Прямоугольник из строк
---
Программа рисует прямоугольники, но весь код повторяется. Перенесите повторы в две функции:

- `repeat(char symbol, int count)` — напечатать символ `count` раз, **без** перевода строки;
- `rectangle(int width, int height)` — нарисовать прямоугольник: в первой и последней строке `+`, затем `width - 2` знаков `-`, затем `+`; в остальных строках по краям `|`, внутри пробелы. Ширина и высота не меньше 2. Используйте в ней `repeat`.

Программа читает пары `ширина высота` до конца ввода и рисует каждый прямоугольник.
---starter
#include <stdio.h>

int main(void)
{
    int width, height;

    while (scanf("%d %d", &width, &height) == 2) {
        putchar('+');
        for (int i = 0; i < width - 2; i++) {
            putchar('-');
        }
        putchar('+');
        putchar('\n');
    }
    return 0;
}
---solution
#include <stdio.h>

void repeat(char symbol, int count)
{
    for (int i = 0; i < count; i++) {
        putchar(symbol);
    }
}

void border(int width)
{
    putchar('+');
    repeat('-', width - 2);
    printf("+\n");
}

void rectangle(int width, int height)
{
    border(width);
    for (int row = 0; row < height - 2; row++) {
        putchar('|');
        repeat(' ', width - 2);
        printf("|\n");
    }
    border(width);
}

int main(void)
{
    int width, height;

    while (scanf("%d %d", &width, &height) == 2) {
        rectangle(width, height);
    }
    return 0;
}
---rules
require /\bvoid\s+repeat\s*\(\s*char\b/ Есть функция `repeat(char symbol, int count)`.
require /\bvoid\s+rectangle\s*\(/ Есть функция `rectangle(int width, int height)`.
---tests
stdin: 6 4
stdout:
+----+
|    |
|    |
+----+
===
stdin: 2 2 3 3
stdout:
++
++
+-+
| |
+-+
---hint
`repeat` — это цикл с `putchar`. Она работает и для нуля повторений, поэтому узкий прямоугольник не требует особого случая.
---hint
Верхняя и нижняя строки одинаковы: вынесите их в третью функцию.
````
