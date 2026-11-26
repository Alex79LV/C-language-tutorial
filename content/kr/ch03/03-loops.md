---
id: kr-3-3
title: Циклы while, for и do-while
summary: Эквивалентность while и for, atoi с пробелами и знаком, сортировка Шелла, операция «запятая», reverse и itoa. Разделы 3.5–3.6, упражнения 3-3…3-6.
sources: K&R 2nd ed., гл. 3.5–3.6; Керниган, Ритчи (2001), гл. 3.5–3.6; Тондо, Гимпел «Книга ответов», упр. 3-3…3-6
---

## 3.5. Циклы while и for

```c norun
for (expr1; expr2; expr3)       expr1;
    statement                   while (expr2) {
                                    statement
                                    expr3;
                                }
```

Эти два цикла эквивалентны. Есть одно исключение — `continue`, о нём в следующем уроке. Любую из трёх частей `for` можно опустить, но точки с запятой остаются. Если опустить условие, оно считается всегда истинным: `for (;;) { … }` — бесконечный цикл, из которого выходят через `break` или `return`.

Когда что выбирать:

- `while` — когда нет естественной инициализации и приращения: `while ((c = getchar()) == ' ' || c == '\n' || c == '\t') ;` пропускает пробелы;
- `for` — когда они есть и логически связаны: `for (i = 0; i < n; i++)`. Всё управление циклом видно в одной строке.

### atoi, вторая версия

Эта версия пропускает пробелы в начале и понимает знак `+` или `-`. Функции `isspace` и `isdigit` из `<ctype.h>` не зависят от кодировки:

```c
#include <stdio.h>
#include <ctype.h>

/* atoi_kr: convert s to integer; version 2 */
int atoi_kr(const char s[])
{
    int i, n, sign;

    for (i = 0; isspace((unsigned char)s[i]); i++)   /* skip white space */
        ;
    sign = (s[i] == '-') ? -1 : 1;
    if (s[i] == '+' || s[i] == '-')     /* skip sign */
        i++;
    for (n = 0; isdigit((unsigned char)s[i]); i++)
        n = 10 * n + (s[i] - '0');
    return sign * n;
}

int main(void)
{
    printf("%d %d %d %d\n", atoi_kr("  42"), atoi_kr("-17abc"), atoi_kr("+8"), atoi_kr("x1"));
    return 0;
}
```

Книга отмечает: структура программы хорошо видна, когда каждый шаг — отдельный цикл. Пропустить пробелы, обработать знак, собрать цифры. В стандартной библиотеке есть более полная функция `strtol` (глава 7 и приложение B).

### Сортировка Шелла

Пример посложнее — алгоритм Д. Л. Шелла (1959). Сначала сравниваются и переставляются элементы, далеко отстоящие друг от друга. Это быстро убирает грубый беспорядок. Затем расстояние (`gap`) уменьшается вдвое, и в конце, при `gap = 1`, работает обычная сортировка соседей:

```c debug
#include <stdio.h>

/* shellsort: sort v[0]...v[n-1] into increasing order */
void shellsort(int v[], int n)
{
    int gap, i, j, temp;

    for (gap = n / 2; gap > 0; gap /= 2)
        for (i = gap; i < n; i++)
            for (j = i - gap; j >= 0 && v[j] > v[j + gap]; j -= gap) {
                temp = v[j];
                v[j] = v[j + gap];
                v[j + gap] = temp;
            }
}

int main(void)
{
    int v[] = {38, 27, 43, 3, 9, 82, 10, 5};
    int n = sizeof v / sizeof v[0];

    shellsort(v, n);
    for (int i = 0; i < n; i++)
        printf("%d ", v[i]);
    printf("\n");
    return 0;
}
```

Три вложенных цикла `for`, и всё управление каждым видно в его заголовке. В отладчике раскройте массив `v` и посмотрите, как на первых проходах далёкие элементы меняются местами. Выражение `sizeof v / sizeof v[0]` вычисляет число элементов массива. Это идиома, она работает, только пока `v` — настоящий массив, а не параметр функции.

### Операция «запятая»

`expr1, expr2` вычисляет сначала `expr1`, потом `expr2`. Значение и тип всего выражения — значение и тип `expr2`. Чаще всего запятая встречается в `for`, когда нужно вести несколько индексов сразу:

```c
#include <stdio.h>
#include <string.h>

/* reverse: reverse string s in place */
void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

int main(void)
{
    char s[] = "Brian Kernighan";
    reverse(s);
    printf("%s\n", s);
    return 0;
}
```

> [!WARNING]
> Запятые, которые разделяют аргументы функции или переменные в объявлении, — **не** операция «запятая». Для них порядок вычисления не гарантирован. Книга советует использовать запятую экономно: там, где действия действительно связаны, как `i++, j--`.

## 3.6. Цикл do-while

`while` и `for` проверяют условие **до** тела. `do-while` — **после**, поэтому тело выполняется хотя бы один раз:

```c norun
do
    statement
while (expression);
```

Книга признаёт, что `do-while` нужен реже других циклов. Но иногда он подходит идеально. Функция `itoa` превращает число в строку. Цифры удобно получать с конца (`n % 10`), а хотя бы одну цифру нужно записать **всегда**, даже для `n = 0`:

```c debug
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

/* itoa: convert n to characters in s */
void itoa(int n, char s[])
{
    int i, sign;

    if ((sign = n) < 0)     /* record sign */
        n = -n;             /* make n positive */
    i = 0;
    do {                    /* generate digits in reverse order */
        s[i++] = n % 10 + '0';
    } while ((n /= 10) > 0);
    if (sign < 0)
        s[i++] = '-';
    s[i] = '\0';
    reverse(s);
}

int main(void)
{
    char buf[20];
    itoa(-1988, buf);
    printf("%s\n", buf);
    itoa(0, buf);
    printf("%s\n", buf);
    return 0;
}
```

Фигурные скобки вокруг единственной инструкции тела не обязательны, но книга ставит их, чтобы читатель не принял `while` в конце за начало нового цикла.

> [!NOTE]
> Функции `itoa` нет в стандартной библиотеке Си. Для этого используют `sprintf(s, "%d", n)` или, безопаснее, `snprintf`. В некоторых компиляторах для Windows нестандартная `itoa` всё-таки есть. Если ваша программа с собственной `itoa` не собирается, переименуйте функцию.

```quiz
? Сколько раз выполнится тело `do { … } while (0);`?
= 1
> Условие проверяется после тела, поэтому одна итерация выполняется всегда.

? Чему равно значение выражения `(a = 1, b = a + 1, b * 10)`?
= 20
> Части вычисляются слева направо, значение — последняя часть: b = 2, 2 * 10 = 20.

? Какой цикл бесконечен?
+ `for (;;) ;`
- `for (i = 0; i < 10; i++) ;`
- `while (0) ;`
> Пустое условие в `for` считается истинным.

? Что вернёт `atoi_kr("   -0012x")`?
= -12
> Пробелы пропущены, знак учтён, ведущие нули не мешают, `x` останавливает чтение.
```

## Упражнения

````task
id: kr-ex-3-3
title: Упражнение 3-3. expand
---
Напишите `expand(s1, s2)`, которая раскрывает сокращения вида `a-z` в строке `s1` в полную последовательность `abc…xyz` в `s2`.

Правила:

- диапазон `x-y` раскрывается, если `x` и `y` — оба строчные буквы, оба заглавные или оба цифры, и `x <= y`;
- цепочки работают: `a-c-e` → `abcde`;
- во всех остальных случаях `-` остаётся как есть: в начале и в конце строки (`-a-c` → `-abc`, `a-` → `a-`), между символами разных видов (`a-Z` → `a-Z`) и при обратном порядке (`z-a` → `z-a`).

Программа раскрывает каждую строку ввода.
---starter
#include <stdio.h>
#include <string.h>

#define MAX 1000

void expand(const char s1[], char s2[])
{

}

int main(void)
{
    char line[MAX], out[30 * MAX];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        expand(line, out);
        printf("%s\n", out);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <ctype.h>

#define MAX 1000

static int same_kind(int a, int b)
{
    return (islower(a) && islower(b)) || (isupper(a) && isupper(b)) ||
           (isdigit(a) && isdigit(b));
}

void expand(const char s1[], char s2[])
{
    int i = 0, j = 0;

    while (s1[i] != '\0') {
        if (s1[i + 1] == '-' && s1[i + 2] != '\0' &&
            same_kind((unsigned char)s1[i], (unsigned char)s1[i + 2]) && s1[i] <= s1[i + 2]) {
            for (int c = s1[i]; c < s1[i + 2]; c++)
                s2[j++] = c;
            i += 2;     /* the end of the range is copied on the next step */
        } else
            s2[j++] = s1[i++];
    }
    s2[j] = '\0';
}

int main(void)
{
    char line[MAX], out[30 * MAX];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        expand(line, out);
        printf("%s\n", out);
    }
    return 0;
}
---tests
stdin: a-z\n0-9\nA-F0-3
stdout:
abcdefghijklmnopqrstuvwxyz
0123456789
ABCDEF0123
===
stdin: a-c-e\n-a-c\na-\na-Z\nz-a\nx-x
stdout:
abcde
-abc
a-
a-Z
z-a
x
---hint
Смотрите на тройку символов `s1[i]`, `s1[i+1]`, `s1[i+2]`. Если посередине `-`, а края подходят, запишите символы от `s1[i]` до `s1[i+2]`, не включая его, и перейдите к `i + 2`. Конец диапазона станет началом следующего, так работают цепочки.
````

### Упражнение 3-4

> В представлении чисел дополнительным кодом наша `itoa` не справляется с наибольшим по модулю отрицательным числом, то есть с `n = -2^(wordsize-1)`. Объясните почему и исправьте функцию.

Почему: для 32-битного `int` диапазон от −2 147 483 648 до 2 147 483 647. Число `-n` для `n = INT_MIN` не помещается в `int`. Это переполнение, то есть неопределённое поведение. На практике `n` остаётся отрицательным, `n % 10` даёт отрицательную цифру, и `'0' + (-8)` — уже не цифра. Запустите старую версию с `INT_MIN` в учебной машине: она сообщит о переполнении.

````task
id: kr-ex-3-4
title: Упражнение 3-4. itoa для INT_MIN
---
Исправьте `itoa`, чтобы она работала для **всех** значений `int`, включая `INT_MIN`. Не используйте более широкие типы (`long long`) — решите задачу «честно».

Программа читает числа до конца ввода и для каждого печатает результат `itoa`.
---starter
#include <stdio.h>
#include <string.h>
#include <limits.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

void itoa(int n, char s[])
{
    int i, sign;

    if ((sign = n) < 0)
        n = -n;
    i = 0;
    do {
        s[i++] = n % 10 + '0';
    } while ((n /= 10) > 0);
    if (sign < 0)
        s[i++] = '-';
    s[i] = '\0';
    reverse(s);
}

int main(void)
{
    int n;
    char buf[32];

    while (scanf("%d", &n) == 1) {
        itoa(n, buf);
        printf("%s\n", buf);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <limits.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

/* itoa: works for every int; digits are taken from the (possibly negative) n */
void itoa(int n, char s[])
{
    int i = 0, sign = n;

    do {
        int d = n % 10;             /* in C99 d has the sign of n */
        s[i++] = (d < 0 ? -d : d) + '0';
    } while ((n /= 10) != 0);
    if (sign < 0)
        s[i++] = '-';
    s[i] = '\0';
    reverse(s);
}

int main(void)
{
    int n;
    char buf[32];

    while (scanf("%d", &n) == 1) {
        itoa(n, buf);
        printf("%s\n", buf);
    }
    return 0;
}
---tests
stdin: -2147483648 2147483647 0 -7 1988
stdout:
-2147483648
2147483647
0
-7
1988
---hint
Не меняйте знак у `n`. Берите цифры прямо из отрицательного числа: `n % 10` будет от −9 до 0, а её модуль — нужная цифра.
---hint
Условие цикла должно стать `(n /= 10) != 0`: для отрицательных `n` проверка `> 0` сразу остановит цикл.
````

````task
id: kr-ex-3-5
title: Упражнение 3-5. itob
---
Напишите `itob(n, s, b)`, которая переводит целое `n` в запись по основанию `b` (от 2 до 36) в строке `s`. Цифры больше 9 обозначаются строчными буквами: `a` = 10, …, `z` = 35. Отрицательные числа записываются со знаком минус.

Программа читает пары `n b` и печатает результат.

`255 16` → `ff`, `-5 2` → `-101`.
---starter
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

void itob(int n, char s[], int b)
{

}

int main(void)
{
    int n, b;
    char buf[40];

    while (scanf("%d %d", &n, &b) == 2) {
        itob(n, buf, b);
        printf("%s\n", buf);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

void itob(int n, char s[], int b)
{
    const char digits[] = "0123456789abcdefghijklmnopqrstuvwxyz";
    int i = 0, sign = n;

    do {
        int d = n % b;
        s[i++] = digits[d < 0 ? -d : d];
    } while ((n /= b) != 0);
    if (sign < 0)
        s[i++] = '-';
    s[i] = '\0';
    reverse(s);
}

int main(void)
{
    int n, b;
    char buf[40];

    while (scanf("%d %d", &n, &b) == 2) {
        itob(n, buf, b);
        printf("%s\n", buf);
    }
    return 0;
}
---tests
stdin: 255 16\n-5 2\n0 7\n1988 8\n35 36\n2147483647 2\n-2147483648 16
stdout:
ff
-101
0
3704
z
1111111111111111111111111111111
-80000000
---hint
Это `itoa`, где 10 заменено на `b`. Цифру удобно брать из строки `"0123456789abcdef…z"` по индексу.
````

````task
id: kr-ex-3-6
title: Упражнение 3-6. itoa с шириной поля
---
Напишите вариант `itoa(n, s, w)` с третьим аргументом — **минимальной шириной поля**. Если число короче `w` символов, слева добавляются пробелы.

Программа читает пары `n w` и печатает результат в квадратных скобках.

`42 5` → `[   42]`, `-1988 3` → `[-1988]`.
---starter
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

void itoa_w(int n, char s[], int w)
{

}

int main(void)
{
    int n, w;
    char buf[64];

    while (scanf("%d %d", &n, &w) == 2) {
        itoa_w(n, buf, w);
        printf("[%s]\n", buf);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void reverse(char s[])
{
    int c, i, j;

    for (i = 0, j = (int)strlen(s) - 1; i < j; i++, j--) {
        c = s[i];
        s[i] = s[j];
        s[j] = c;
    }
}

void itoa_w(int n, char s[], int w)
{
    int i = 0, sign = n;

    do {
        int d = n % 10;
        s[i++] = (d < 0 ? -d : d) + '0';
    } while ((n /= 10) != 0);
    if (sign < 0)
        s[i++] = '-';
    while (i < w)           /* pad on the left (we are building backwards) */
        s[i++] = ' ';
    s[i] = '\0';
    reverse(s);
}

int main(void)
{
    int n, w;
    char buf[64];

    while (scanf("%d %d", &n, &w) == 2) {
        itoa_w(n, buf, w);
        printf("[%s]\n", buf);
    }
    return 0;
}
---tests
stdin: 42 5\n-1988 3\n0 1\n-7 4\n123 0
stdout:
[   42]
[-1988]
[0]
[  -7]
[123]
---hint
Строка строится задом наперёд, а потом переворачивается. Значит, пробелы нужно дописать в **конец** перед вызовом `reverse`, тогда они окажутся слева.
````
