---
id: warmup-3
title: Разминка: условия и циклы
summary: Шесть коротких задач — чётность, три состояния, сумма от 1 до N, счётчик, ошибка на единицу и лесенка. Памятка: три заготовки циклов, из которых собирается почти всё.
sources: Задачи составлены для этого учебника
---

Перед практикумом — шесть задач попроще. В них хватает трёх заготовок.

**Повторить N раз:**

```c
#include <stdio.h>

int main(void)
{
    for (int i = 1; i <= 3; i++) {
        printf("step %d\n", i);
    }
    return 0;
}
```

**Накопить сумму.** Переменная для суммы создаётся **до** цикла и начинается с нуля:

```c
#include <stdio.h>

int main(void)
{
    int sum = 0;
    for (int i = 0; i < 4; i++) {
        sum += 10;
    }
    printf("%d\n", sum);
    return 0;
}
```

**Посчитать подходящие.** Счётчик растёт только внутри `if`:

```c stdin="5 -2 7"
#include <stdio.h>

int main(void)
{
    int count = 0;
    for (int i = 0; i < 3; i++) {
        int x;
        scanf("%d", &x);
        if (x > 0) {
            count++;
        }
    }
    printf("positive: %d\n", count);
    return 0;
}
```

> [!TIP]
> Цикл ведёт себя странно? Нажмите **Debug** и пройдите его по шагам: сразу видно, сколько раз он выполнился и чему равна переменная.

## Задачи

````task
id: warm-3-1
title: Разминка 1. Чётное или нечётное
---
Программа читает целое число. Напечатайте `even`, если оно чётное, и `odd`, если нечётное. Число может быть отрицательным.
---starter
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    if (n % 2 == 0) {
        printf("even\n");
    } else {
        printf("odd\n");
    }
    return 0;
}
---tests
stdin: 4
stdout:
even
===
stdin: 7
stdout:
odd
===
stdin: 0
stdout:
even
===
stdin: -3
stdout:
odd
---hint
Чётное число делится на 2 без остатка: `n % 2 == 0`. Сравнивать с единицей не стоит: у −3 остаток равен −1.
````

````task
id: warm-3-2
title: Разминка 2. Температура шкафа
---
Программа читает температуру в шкафу управления (целое число) и печатает одно слово:

- меньше 5 — `cold`;
- от 5 до 40 включительно — `ok`;
- больше 40 — `hot`.
---starter
#include <stdio.h>

int main(void)
{
    int t;

    scanf("%d", &t);

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int t;

    scanf("%d", &t);
    if (t < 5) {
        printf("cold\n");
    } else if (t <= 40) {
        printf("ok\n");
    } else {
        printf("hot\n");
    }
    return 0;
}
---tests
stdin: 25
stdout:
ok
===
stdin: 4
stdout:
cold
===
stdin: 5
stdout:
ok
===
stdin: 40
stdout:
ok
===
stdin: 41
stdout:
hot
---hint
Цепочка `if … else if … else`. Во второй проверке достаточно `t <= 40`: про числа меньше 5 уже всё решено.
````

````task
id: warm-3-3
title: Разминка 3. Сумма от 1 до N
---
Программа читает `n` (от 0 до 1000) и печатает сумму `1 + 2 + … + n`. Для `n = 5` это `15`, для `n = 0` — `0`.
---starter
#include <stdio.h>

int main(void)
{
    int n;
    int sum = 0;

    scanf("%d", &n);
    // add a loop here

    printf("%d\n", sum);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;
    int sum = 0;

    scanf("%d", &n);
    for (int i = 1; i <= n; i++) {
        sum += i;
    }
    printf("%d\n", sum);
    return 0;
}
---tests
stdin: 5
stdout:
15
===
stdin: 1
stdout:
1
===
stdin: 0
stdout:
0
===
stdin: 100
stdout:
5050
---hint
Возьмите вторую заготовку, но прибавляйте не 10, а `i`. Цикл должен дойти до самого `n`: условие `i <= n`.
````

````task
id: warm-3-4
title: Разминка 4. Сколько бракованных
---
Программа читает число деталей `n`, а затем `n` длин в миллиметрах (целые числа). Деталь годная, если её длина от 98 до 102 включительно. Напечатайте, сколько деталей бракованных:

```text
rejected: 2
```

(для ввода `5 100 97 102 110 98`).
---starter
#include <stdio.h>

int main(void)
{
    int n;
    int rejected = 0;

    scanf("%d", &n);

    printf("rejected: %d\n", rejected);
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;
    int rejected = 0;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        int length;
        scanf("%d", &length);
        if (length < 98 || length > 102) {
            rejected++;
        }
    }
    printf("rejected: %d\n", rejected);
    return 0;
}
---tests
stdin: 5 100 97 102 110 98
stdout:
rejected: 2
===
stdin: 3 98 100 102
stdout:
rejected: 0
===
stdin: 2 0 200
stdout:
rejected: 2
===
stdin: 0
stdout:
rejected: 0
---hint
Третья заготовка. Брак — это «меньше 98 **или** больше 102»: `||`. Читать длину нужно внутри цикла.
````

````task
id: warm-3-5
title: Разминка 5. Почините квадраты
---
Программа должна печатать квадраты чисел от 1 до `n`. Для `n = 3`:

```text
1 -> 1
2 -> 4
3 -> 9
```

Она печатает не те строки. Исправьте заголовок цикла.
---starter
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        printf("%d -> %d\n", i, i * i);
    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    for (int i = 1; i <= n; i++) {
        printf("%d -> %d\n", i, i * i);
    }
    return 0;
}
---tests
stdin: 3
stdout:
1 -> 1
2 -> 4
3 -> 9
===
stdin: 1
stdout:
1 -> 1
===
stdin: 5
stdout:
1 -> 1
2 -> 4
3 -> 9
4 -> 16
5 -> 25
---hint
Посмотрите, с какого числа цикл начинает и на каком останавливается. Исправить надо оба места.
````

````task
id: warm-3-6
title: Разминка 6. Лесенка любой высоты
---
Помните лесенку из первой части? Теперь высоту вводит пользователь. Для `3`:

```text
#
##
###
```
---starter
#include <stdio.h>

int main(void)
{
    int height;

    scanf("%d", &height);
    for (int row = 1; row <= height; row++) {
        // print row characters '#'

        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    int height;

    scanf("%d", &height);
    for (int row = 1; row <= height; row++) {
        for (int i = 0; i < row; i++) {
            printf("#");
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 3
stdout:
#
##
###
===
stdin: 1
stdout:
#
===
stdin: 6
stdout:
#
##
###
####
#####
######
---hint
Нужен второй цикл внутри первого. Он печатает `#` без `\n` ровно `row` раз.
````
