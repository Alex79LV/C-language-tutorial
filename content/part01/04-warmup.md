---
id: warmup-1
title: Разминка: первые программы
summary: Три коротких задачи на печать текста. Памятка, с чего начать, если перед вами пустая программа.
sources: Задачи составлены для этого учебника
---

Здесь нет новой теории — только лёгкие задачи, чтобы набить руку. Если какая-то не получается сразу, это нормально: откройте подсказку, а решение посмотрите, когда своя попытка уже была.

## С чего начать

1. Прочитайте условие и найдите в нём **образец вывода**.
2. Напечатайте только первую строку образца и запустите программу (**Run**).
3. Сравните с образцом: совпали ли пробелы, знаки, большие буквы?
4. Добавьте следующую строку и снова запустите.

Маленькие шаги быстрее больших: если что-то сломалось, виновата последняя добавленная строка.

```c
#include <stdio.h>

int main(void)
{
    printf("Step 1 works\n");
    printf("Step 2 works too\n");
    return 0;
}
```

| Что видно | Чего не хватает |
|---|---|
| две строки слились в одну | `\n` в конце первой |
| `error: expected ';'` | точки с запятой в конце **предыдущей** строки |
| `missing terminating "` | закрывающей кавычки |
| задача не принимается, а на вид всё верно | сравните каждую букву и каждый пробел с образцом |

## Задачи

````task
id: warm-1-1
title: Разминка 1. Табличка на дверь
---
Напечатайте три строки:

```text
Workshop 3
Open: 8 - 17
Please knock!
```
---starter
#include <stdio.h>

int main(void)
{
    printf("Workshop 3\n");

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    printf("Workshop 3\n");
    printf("Open: 8 - 17\n");
    printf("Please knock!\n");
    return 0;
}
---tests
stdout:
Workshop 3
Open: 8 - 17
Please knock!
---hint
Скопируйте строку с `printf` ещё два раза и поменяйте текст в кавычках. Не забудьте `\n`.
````

````task
id: warm-1-2
title: Разминка 2. Лесенка
---
Напечатайте лесенку из решёток. В первой строке одна решётка, в каждой следующей — на одну больше:

```text
#
##
###
####
```
---starter
#include <stdio.h>

int main(void)
{
    // your code here

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    printf("#\n");
    printf("##\n");
    printf("###\n");
    printf("####\n");
    return 0;
}
---tests
stdout:
#
##
###
####
---hint
Четыре строки — четыре вызова `printf`. Как сделать это одним циклом для любой высоты, вы узнаете в третьей части.
````

````task
id: warm-1-3
title: Разминка 3. Почините вывод
---
Программа должна печатать:

```text
Pump: OK
Valve: OK
Motor: check the belt
```

Она запускается, но печатает не то. Исправьте три места.
---starter
#include <stdio.h>

int main(void)
{
    printf("Pump: OK");
    printf("Valve:OK\n");
    printf("motor: check the belt\n");
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    printf("Pump: OK\n");
    printf("Valve: OK\n");
    printf("Motor: check the belt\n");
    return 0;
}
---tests
stdout:
Pump: OK
Valve: OK
Motor: check the belt
---hint
Запустите программу и сравнивайте с образцом слева направо. Одна ошибка — в переводе строки, одна — в пробеле, одна — в большой букве.
````
