---
id: function-macros
title: Макросы с параметрами
summary: Макрос, похожий на функцию, скобки вокруг параметров, повторное вычисление аргумента, макрос из нескольких инструкций и do-while(0), макросы для массивов, inline-функции вместо макросов.
sources: Прата, гл. 16 («Using Arguments with #define», «Macro or Function?», «Inline Functions»); Кочан, гл. 13; King, гл. 14.3; K&R, разд. 4.11; Barr Group, правило 6.3
---

## Подстановка с аргументами

```c
#include <stdio.h>

#define SQUARE(x) ((x) * (x))
#define MAX(a, b) ((a) > (b) ? (a) : (b))

int main(void)
{
    printf("%d %d\n", SQUARE(5), SQUARE(2 + 3));
    printf("%d %.1f\n", MAX(3, 8), MAX(2.5, 1.5));
    return 0;
}
```

Между именем макроса и `(` **пробела быть не должно**: `#define SQUARE (x)` — макрос без параметров со значением `(x)`.

Макрос не знает типов, поэтому `MAX` годится и для `int`, и для `double`. В этом его сила и его опасность.

## Два правила скобок

1. Каждый **параметр** в скобках.
2. Всё **выражение** в скобках.

```c
#include <stdio.h>

#define BAD1(x) x * x
#define BAD2(x) (x) + (x)
#define GOOD(x) ((x) * (x))

int main(void)
{
    printf("%d\n", BAD1(2 + 3));        /* 2 + 3 * 2 + 3 */
    printf("%d\n", BAD2(5) * 10);       /* (5) + (5) * 10 */
    printf("%d\n", GOOD(2 + 3));
    return 0;
}
```

## Аргумент вычисляется несколько раз

Скобки не спасают от другой беды. Параметр в `SQUARE` встречается дважды — значит, и аргумент вычисляется дважды:

```c
#include <stdio.h>

#define SQUARE(x) ((x) * (x))

static int calls = 0;

int next(void)
{
    calls++;
    return calls * 10;
}

int main(void)
{
    int s = SQUARE(next());         /* next() * next() */

    printf("%d, calls: %d\n", s, calls);
    return 0;
}
```

`SQUARE(i++)` ещё хуже: переменная меняется дважды в одном выражении, а это неопределённое поведение. Поэтому имена макросов пишут **заглавными буквами** — как предупреждение: сюда нельзя передавать выражения с побочными эффектами.

## Несколько инструкций

Макрос из нескольких инструкций оборачивают в `do { … } while (0)`:

```c
#include <stdio.h>

#define SWAP_INT(a, b)          \
    do {                        \
        int tmp_ = (a);         \
        (a) = (b);              \
        (b) = tmp_;             \
    } while (0)

int main(void)
{
    int x = 1, y = 2;

    if (x < y)
        SWAP_INT(x, y);         /* exactly one statement */
    else
        printf("no swap\n");
    printf("%d %d\n", x, y);
    return 0;
}
```

Зачем цикл, который выполняется один раз? Получается **одна** инструкция, после которой естественно стоит `;`. С простыми фигурными скобками точка с запятой перед `else` дала бы ошибку компиляции.

## Макросы для массивов

Есть вещи, которые функция сделать не может. Например, узнать число элементов массива:

```c
#include <stdio.h>

#define ARRAY_SIZE(a) (sizeof(a) / sizeof((a)[0]))

int main(void)
{
    int data[] = { 5, 10, 15, 20 };

    for (size_t i = 0; i < ARRAY_SIZE(data); i++) {
        printf("%d ", data[i]);
    }
    printf("\n");
    return 0;
}
```

В функцию попал бы только указатель. По той же причине `ARRAY_SIZE` нельзя применять к параметру-«массиву»: внутри функции это указатель, и ответ будет неверным.

## Функция вместо макроса

Если макрос **можно** заменить функцией — замените. Короткую функцию компилятор встроит сам. Подсказать ему можно словом `inline`:

```c
#include <stdio.h>

static inline int square(int x)
{
    return x * x;
}

static inline int max_int(int a, int b)
{
    return (a > b) ? a : b;
}

int main(void)
{
    int i = 4;

    printf("%d\n", square(i++));        /* i++ happens once */
    printf("%d %d\n", i, max_int(i, 3));
    return 0;
}
```

| | Макрос | Функция |
|---|---|---|
| типы проверяются | нет | да |
| аргумент вычисляется | сколько раз встретился | один раз |
| отладчик может войти | нет | да |
| работает с любым типом | да | нет |
| сообщение об ошибке | непонятное | точное |

> [!EMBEDDED]
> Barr Group (6.3) запрещает макросы с параметрами там, где годится функция. Если макрос всё-таки нужен: скобки вокруг тела и каждого параметра, параметр встречается один раз, внутри нет `return`. Почему это важно при чтении датчиков — в уроке [MISRA. Препроцессор и библиотека](#/l/emb-1-5).

```quiz
? Что напечатает программа?
| #define DOUBLE(x) x + x
| printf("%d", 3 * DOUBLE(2));
= 8
> 3 * 2 + 2.

? Сколько раз вызовется `f()`?
| #define MAX(a, b) ((a) > (b) ? (a) : (b))
| int m = MAX(f(), 0);      // f() returns 5
= 2

? Зачем `do { … } while (0)`?
+ чтобы макрос из нескольких инструкций вёл себя как одна
- чтобы выполнить тело хотя бы раз
- для ускорения

? Чем плох `#define SQR (x) ((x)*(x))`?
+ пробел перед `(x)`: это макрос без параметров
- не хватает точки с запятой
- имя должно быть строчными буквами

? Что выбрать для возведения `int` в квадрат?
+ функцию `static inline`
- макрос
- глобальную переменную
```

## Практика

````task
id: safe-macros
title: Три макроса
---
Напишите макросы:

- `IS_EVEN(n)` — истина, если число чётное;
- `CLAMP(x, lo, hi)` — значение, ограниченное диапазоном;
- `ABS_DIFF(a, b)` — модуль разности.

Программа печатает результаты для своих проверок, и они должны совпасть. Тело `main` не меняйте.
---starter
#include <stdio.h>

#define IS_EVEN(n) 0
#define CLAMP(x, lo, hi) 0
#define ABS_DIFF(a, b) 0

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d %d ", !IS_EVEN(a + b), IS_EVEN(a | 1));
        printf("%d %d ", CLAMP(a + 1, 0, 10) * 2, 100 - CLAMP(b, a - 5, a + 5));
        printf("%d %d\n", ABS_DIFF(a, b) + 1, 2 * ABS_DIFF(a - 1, b + 1));
    }
    return 0;
}
---solution
#include <stdio.h>

#define IS_EVEN(n) ((n) % 2 == 0)
#define CLAMP(x, lo, hi) ((x) < (lo) ? (lo) : (x) > (hi) ? (hi) : (x))
#define ABS_DIFF(a, b) ((a) > (b) ? (a) - (b) : (b) - (a))

int main(void)
{
    int a, b;

    while (scanf("%d %d", &a, &b) == 2) {
        printf("%d %d ", !IS_EVEN(a + b), IS_EVEN(a | 1));
        printf("%d %d ", CLAMP(a + 1, 0, 10) * 2, 100 - CLAMP(b, a - 5, a + 5));
        printf("%d %d\n", ABS_DIFF(a, b) + 1, 2 * ABS_DIFF(a - 1, b + 1));
    }
    return 0;
}
---rules
require /#define\s+IS_EVEN\(/ `IS_EVEN` — макрос.
require /#define\s+CLAMP\(/ `CLAMP` — макрос.
require /#define\s+ABS_DIFF\(/ `ABS_DIFF` — макрос.
---tests
stdin: 3 8\n4 4
stdout:
1 0 8 92 6 14
0 0 10 96 1 4
===
stdin: -7 2\n20 0\n9 9
stdout:
1 0 0 102 10 22
0 0 20 85 21 36
0 0 20 91 1 4
---hint
Скобки вокруг каждого параметра и вокруг всего выражения. `!IS_EVEN(a + b)` без внешних скобок превратится в `!(a + b) % 2 == 0`.
````

````task
id: macro-to-function
title: Из макроса в функцию
---
Программа ищет наибольшее число до нуля, но `MAX` вычисляет аргумент дважды и теряет данные. Замените макрос функцией `static inline int max_int(int a, int b)`. Макросов с параметрами остаться не должно.
---starter
#include <stdio.h>

#define MAX(a, b) ((a) > (b) ? (a) : (b))

int read_number(void)
{
    int x = 0;

    if (scanf("%d", &x) != 1) {
        x = 0;
    }
    return x;
}

int main(void)
{
    int n = read_number();
    int best = read_number();

    for (int i = 1; i < n; i++) {
        best = MAX(best, read_number());
    }
    printf("%d\n", best);
    return 0;
}
---solution
#include <stdio.h>

static inline int max_int(int a, int b)
{
    return (a > b) ? a : b;
}

int read_number(void)
{
    int x = 0;

    if (scanf("%d", &x) != 1) {
        x = 0;
    }
    return x;
}

int main(void)
{
    int n = read_number();
    int best = read_number();

    for (int i = 1; i < n; i++) {
        best = max_int(best, read_number());
    }
    printf("%d\n", best);
    return 0;
}
---rules
forbid /#\s*define\s+\w+\(/ Макросов с параметрами нет.
require /\binline\b/ Функция объявлена `static inline`.
---tests
stdin: 4\n3 9 2 5
stdout:
9
===
stdin: 5\n-4 -2 -9 -1 -7
stdout:
-1
===
stdin: 1\n42
stdout:
42
---hint
Функция получает уже вычисленные значения, поэтому `read_number()` вызовется один раз.
````
