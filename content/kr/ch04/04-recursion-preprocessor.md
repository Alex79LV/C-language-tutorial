---
id: kr-4-4
title: Рекурсия и препроцессор
summary: Функции, вызывающие сами себя: печать числа и быстрая сортировка. Препроцессор: #include, макросы и их ловушки, операции # и ##, условная компиляция. Разделы 4.10–4.11, упражнения 4-12…4-14.
sources: K&R 2nd ed., гл. 4.10–4.11; Керниган, Ритчи (2001), гл. 4.10–4.11; Тондо, Гимпел «Книга ответов», упр. 4-12…4-14; стандарт C11 (n1570), 6.10 «Preprocessing directives»
---

## 4.10. Рекурсия

Функции в Си могут вызывать сами себя, прямо или через другие функции. Пример: напечатать целое число как строку цифр. Цифры легко получать с конца (`n % 10`), а печатать нужно с начала. Функция `itoa` из главы 3 решала это так: записывала цифры в массив и переворачивала его. Рекурсия позволяет обойтись без массива: «чтобы напечатать 123, сначала напечатай 12, а потом 3».

```c debug
#include <stdio.h>

/* printd: print n in decimal */
void printd(int n)
{
    if (n < 0) {
        putchar('-');
        n = -n;
    }
    if (n / 10)
        printd(n / 10);
    putchar(n % 10 + '0');
}

int main(void)
{
    printd(123);
    putchar('\n');
    return 0;
}
```

Нажимайте **Step** и смотрите на стек вызовов. При каждом вызове появляется новый кадр `printd` со **своей** копией `n`: 123, потом 12, потом 1. Затем кадры снимаются в обратном порядке, и каждый печатает свою последнюю цифру.

Второй пример — **быстрая сортировка** (*quicksort*, Ч. Хоар, 1962). Выбирается один элемент («разделитель»). Остальные делятся на две группы: меньше разделителя и не меньше. Затем каждая группа сортируется **тем же** способом. Когда в группе меньше двух элементов, она уже отсортирована, и рекурсия останавливается.

```c debug
#include <stdio.h>

void swap(int v[], int i, int j)
{
    int temp = v[i];
    v[i] = v[j];
    v[j] = temp;
}

/* quick_sort: sort v[left]...v[right] into increasing order */
void quick_sort(int v[], int left, int right)
{
    int last;

    if (left >= right)          /* fewer than two elements: nothing to do */
        return;
    swap(v, left, (left + right) / 2);  /* move the partition element to v[left] */
    last = left;
    for (int i = left + 1; i <= right; i++)     /* partition */
        if (v[i] < v[left])
            swap(v, ++last, i);
    swap(v, left, last);        /* restore the partition element */
    quick_sort(v, left, last - 1);
    quick_sort(v, last + 1, right);
}

int main(void)
{
    int v[] = {5, 2, 9, 1, 7, 3, 8};
    int n = sizeof v / sizeof v[0];

    quick_sort(v, 0, n - 1);
    for (int i = 0; i < n; i++)
        printf("%d ", v[i]);
    printf("\n");
    return 0;
}
```

`swap` вынесена в отдельную функцию, потому что используется трижды. В стандартной библиотеке есть универсальная `qsort` из `<stdlib.h>`. Она сортирует массив любого типа, но для этого нужны указатели на функции (глава 5).

Рекурсия не экономит память: где-то должен храниться стек значений, а у каждого кадра свои переменные. Не бывает она и быстрее цикла. Зато рекурсивный код короче и часто понятнее, особенно для **рекурсивно определённых данных**, таких как деревья (глава 6).

> [!WARNING]
> Каждый вызов занимает место в стеке, а стек конечен: обычно 1–8 МБ на ПК и всего несколько сотен байт на маленьком микроконтроллере. Рекурсия без правильного условия остановки или слишком глубокая рекурсия приводит к **переполнению стека**. Учебная машина остановит программу с понятным сообщением. Поэтому стандарты для встраиваемых систем (MISRA C) рекурсию запрещают.

## 4.11. Препроцессор

Препроцессор — первый этап компиляции. Он обрабатывает строки, начинающиеся с `#`, и работает с **текстом** программы, ничего не зная о Си.

### 4.11.1. Включение файлов

`#include "имя"` или `#include <имя>` заменяется содержимым файла. Если изменить заголовок, все файлы, которые его подключают, нужно перекомпилировать. Утилита `make` отслеживает это автоматически.

### 4.11.2. Макроподстановка

`#define имя текст` заменяет каждое последующее вхождение **имени-лексемы** (не внутри строк и не внутри других слов) на текст. Макрос может иметь параметры:

```c
#include <stdio.h>

#define max(A, B)   ((A) > (B) ? (A) : (B))
#define square(x)   x * x               /* WRONG: no parentheses */
#define square2(x)  ((x) * (x))         /* right */

int main(void)
{
    int i = 3, j = 5;

    printf("%d\n", max(i, j));
    printf("%d %d\n", square(i + 1), square2(i + 1));   /* 7 and 16 */
    printf("%d\n", max(i++, j++));      /* the larger one is incremented twice! */
    printf("i = %d, j = %d\n", i, j);
    return 0;
}
```

Это текстовая замена, а не вызов функции. Отсюда три классические ловушки:

1. **Скобки.** `square(i + 1)` превращается в `i + 1 * i + 1`, то есть 3 + 3 + 1 = 7. Каждый параметр и всё тело макроса берите в скобки.
2. **Повторное вычисление.** В `max(i++, j++)` больший аргумент вычисляется дважды: один раз при сравнении, второй раз как результат. Поэтому `j` увеличилась на 2.
3. **Нет проверки типов.** Зато `max` работает с любыми типами: `int`, `double`, `char`.

Зачем вообще макросы? Раньше они избавляли от затрат на вызов функции. Сегодня для этого есть `static inline` функции (C99), и они безопаснее. Макросы остались для того, что функцией не сделать: операции `#` и `##` и условная компиляция.

`#undef имя` отменяет определение. Так часто поступают, чтобы гарантированно получить настоящую функцию, а не одноимённый макрос: `#undef getchar`.

### Операция # и ##

`#` перед параметром в теле макроса превращает аргумент в **строку**. Вместе со склеиванием соседних строковых констант это даёт удобный отладочный макрос:

```c
#include <stdio.h>

#define dprint(expr)  printf(#expr " = %g\n", (double)(expr))
#define paste(front, back)  front ## back

int main(void)
{
    double x = 7.0, y = 2.0;
    int var12 = 42;

    dprint(x / y);          /* printf("x / y" " = %g\n", (double)(x / y)); */
    dprint(x * x - y);
    printf("%d\n", paste(var, 12));     /* the token var12 */
    return 0;
}
```

`##` склеивает две лексемы в одну: `paste(var, 12)` превращается в имя `var12`.

### 4.11.3. Условная компиляция

`#if`, `#elif`, `#else`, `#endif`, `#ifdef`, `#ifndef` включают или исключают части текста в зависимости от условий, которые вычисляются при компиляции. Главное применение — **защита от повторного включения** заголовка:

```c norun
/* calc.h */
#ifndef CALC_H
#define CALC_H

/* ... contents of the header ... */

#endif
```

При первом включении `CALC_H` ещё не определено: текст включается, и одновременно определяется `CALC_H`. При повторных включениях всё содержимое пропускается. Так заголовок можно подключать сколько угодно раз и из каких угодно файлов.

Другое применение — код для разных платформ и режимов:

```c
#include <stdio.h>

#define DEBUG 1

int main(void)
{
#if DEBUG
    printf("debug build\n");
#endif

#if defined(_WIN32)
    printf("compiled for Windows\n");
#elif defined(__linux__)
    printf("compiled for Linux\n");
#else
    printf("compiled for something else\n");
#endif
    return 0;
}
```

> [!EMBEDDED]
> В прошивках условная компиляция выбирает плату и периферию: `#if defined(__AVR_ATmega328P__)`, а также включает или выключает отладку (`#ifdef NDEBUG`). Один исходный код собирается для нескольких устройств.

```quiz
? Что напечатает `printf("%d", square(2 + 3));` при `#define square(x) x * x`?
= 11
> Получится `2 + 3 * 2 + 3` = 2 + 6 + 3 = 11. Правильно: `((x) * (x))`.

? Сколько кадров `printd` одновременно лежит в стеке при печати числа 4567 в самый глубокий момент?
= 4
> По одному на каждую цифру: 4567, 456, 45, 4.

? Во что превратится `dprint(a + b)` при `#define dprint(e) printf(#e " = %d\n", e)`?
+ `printf("a + b" " = %d\n", a + b)`
- `printf("e = %d\n", a + b)`
- `printf(a + b " = %d\n", a + b)`
> `#e` превращает аргумент в строку `"a + b"`, а соседние строки склеиваются.

? Зачем в заголовочном файле пишут `#ifndef X_H` / `#define X_H` / `#endif`?
+ чтобы содержимое не включалось повторно, если файл подключён несколько раз
- чтобы ускорить выполнение программы
- чтобы заголовок можно было подключать только один раз
> Это «стражи включения» (*include guards*). Без них повторное определение типов вызвало бы ошибку компиляции.
```

## Упражнения

````task
id: kr-ex-4-12
title: Упражнение 4-12. Рекурсивная itoa
---
Используя идею `printd`, напишите **рекурсивную** версию `itoa`: функция записывает цифры числа в строку `s` с помощью рекурсивных вызовов, без `reverse`. Должна работать для отрицательных чисел (`INT_MIN` можно не поддерживать).

Подсказка по интерфейсу: удобно, чтобы функция возвращала индекс, с которого продолжать запись, например `int itoa_rec(int n, char s[], int i)`.

Программа читает числа и печатает результат.
---starter
#include <stdio.h>

/* write n into s starting at index i; return the index after the last digit */
int itoa_rec(int n, char s[], int i)
{

}

void itoa(int n, char s[])
{
    int end = itoa_rec(n, s, 0);
    s[end] = '\0';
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

/* write n into s starting at index i; return the index after the last digit */
int itoa_rec(int n, char s[], int i)
{
    if (n < 0) {
        s[i++] = '-';
        n = -n;
    }
    if (n / 10)
        i = itoa_rec(n / 10, s, i);
    s[i++] = n % 10 + '0';
    return i;
}

void itoa(int n, char s[])
{
    int end = itoa_rec(n, s, 0);
    s[end] = '\0';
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
stdin: 123 0 -45 2147483647 7
stdout:
123
0
-45
2147483647
7
---hint
Повторите структуру `printd`, но вместо `putchar(c)` пишите `s[i++] = c`. Рекурсивный вызов должен вернуть, сколько символов он записал, точнее — следующий свободный индекс.
````

````task
id: kr-ex-4-13
title: Упражнение 4-13. Рекурсивная reverse
---
Напишите **рекурсивную** версию `reverse(s)`, которая переворачивает строку на месте. Удобно сделать вспомогательную функцию `reverse_range(s, i, j)`: она меняет местами `s[i]` и `s[j]` и вызывает себя для `i + 1` и `j - 1`.

Программа переворачивает каждую строку ввода.
---starter
#include <stdio.h>
#include <string.h>

void reverse_range(char s[], int i, int j)
{

}

void reverse(char s[])
{
    reverse_range(s, 0, (int)strlen(s) - 1);
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        reverse(line);
        printf("%s\n", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void reverse_range(char s[], int i, int j)
{
    if (i >= j)
        return;
    char c = s[i];
    s[i] = s[j];
    s[j] = c;
    reverse_range(s, i + 1, j - 1);
}

void reverse(char s[])
{
    reverse_range(s, 0, (int)strlen(s) - 1);
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        reverse(line);
        printf("%s\n", line);
    }
    return 0;
}
---tests
stdin: hello\nab\nx\nrecursion is fun
stdout:
olleh
ba
x
nuf si noisrucer
---hint
Базовый случай: если `i >= j`, менять больше нечего. Иначе обменяйте `s[i]` и `s[j]` и сделайте рекурсивный вызов для внутренней части строки.
````

````task
id: kr-ex-4-14
title: Упражнение 4-14. Макрос swap
---
Определите макрос `swap(t, x, y)`, который меняет местами значения двух аргументов типа `t`. Используйте блок `{ … }` с временной переменной.

Проверочная программа меняет местами пары `int`, `double` и `char` и печатает результат.

Ввод `1 2 1.5 2.5 a b` → вывод:

```text
2 1
2.5 1.5
b a
```
---starter
#include <stdio.h>

/* define swap(t, x, y) here */

int main(void)
{
    int a, b;
    double x, y;
    char c, d;

    if (scanf("%d %d %lf %lf %c %c", &a, &b, &x, &y, &c, &d) != 6)
        return 1;
    swap(int, a, b);
    swap(double, x, y);
    swap(char, c, d);
    printf("%d %d\n%g %g\n%c %c\n", a, b, x, y, c, d);
    return 0;
}
---solution
#include <stdio.h>

#define swap(t, x, y) do { t swap_tmp_ = (x); (x) = (y); (y) = swap_tmp_; } while (0)

int main(void)
{
    int a, b;
    double x, y;
    char c, d;

    if (scanf("%d %d %lf %lf %c %c", &a, &b, &x, &y, &c, &d) != 6)
        return 1;
    swap(int, a, b);
    swap(double, x, y);
    swap(char, c, d);
    printf("%d %d\n%g %g\n%c %c\n", a, b, x, y, c, d);
    return 0;
}
---tests
stdin: 1 2 1.5 2.5 a b
stdout:
2 1
2.5 1.5
b a
===
stdin: -7 100 0.25 -3 Z q
stdout:
100 -7
-3 0.25
q Z
---hint
`#define swap(t, x, y) { t tmp = x; x = y; y = tmp; }` — уже работает. Подумайте, что будет, если одну из переменных назвать `tmp`.
---hint
Профессиональная форма — `do { … } while (0)`. Такой макрос ведёт себя как одна инструкция, и после него можно ставить `;` даже внутри `if … else`. А временной переменной дайте имя, которое вряд ли встретится в программе.
````
