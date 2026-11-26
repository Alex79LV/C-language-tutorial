---
id: arrays-practice
title: Практикум: массивы в деле
summary: Кольцевой буфер и скользящее среднее, решето Эратосфена, стек на массиве, типичные ошибки и задачи на всю часть 5.
sources: Кочан, гл. 7, 8 и 11 (примеры и упражнения); Прата, гл. 10 (упражнения); King, гл. 8, 10 и 12 (проекты); «Design Patterns for Embedded Systems in C»
---

## Кольцевой буфер

Датчик присылает значения без остановки, а нам нужны только **последние** N. Сдвигать массив при каждом новом значении расточительно. Вместо этого записываем по кругу: дойдя до конца, возвращаемся к началу. Остаток от деления делает это одной операцией.

```c debug stdin="10 20 30 40 50 60"
#include <stdio.h>

#define SIZE 4

int buffer[SIZE];
int head = 0;               /* where the next value goes */
int count = 0;              /* how many values are stored */

void put(int x)
{
    buffer[head] = x;
    head = (head + 1) % SIZE;
    if (count < SIZE) {
        count++;
    }
}

/* average of the stored values */
double average(void)
{
    double sum = 0.0;

    for (int i = 0; i < count; i++) {
        sum += buffer[i];
    }
    return sum / count;
}

int main(void)
{
    int x;

    while (scanf("%d", &x) == 1) {
        put(x);
        printf("%d: average of the last %d is %.1f\n", x, count, average());
    }
    return 0;
}
```

Пройдите пример в отладчике: пятое значение затирает первое. Такое среднее называют **скользящим**, оно сглаживает шум измерений.

> [!EMBEDDED]
> Кольцевой буфер — одна из главных структур встраиваемых программ. Через него обработчик прерывания UART передаёт принятые байты главному циклу, через него же идут очереди событий и записи звука.

## Решето Эратосфена

Чтобы найти все простые числа до N, вычёркивают кратные: двойке, тройке и так далее. То, что осталось, — простые. Индекс массива здесь — само число:

```c debug
#include <stdio.h>
#include <stdbool.h>

#define LIMIT 50

int main(void)
{
    bool composite[LIMIT + 1] = {false};

    for (int p = 2; p * p <= LIMIT; p++) {
        if (composite[p]) {
            continue;
        }
        for (int k = p * p; k <= LIMIT; k += p) {
            composite[k] = true;
        }
    }
    for (int n = 2; n <= LIMIT; n++) {
        if (!composite[n]) {
            printf("%d ", n);
        }
    }
    printf("\n");
    return 0;
}
```

Ни одного деления — поэтому решето намного быстрее проверки каждого числа. Вариант, где каждое число занимает один бит, — в треке «Биты».

## Стек на массиве

**Стек** — структура, где последним пришёл, первым ушёл. Нужны массив и счётчик: он же индекс следующего свободного места.

```c debug stdin="3 8 5"
#include <stdio.h>
#include <stdbool.h>

#define CAPACITY 10

int stack[CAPACITY];
int size = 0;

bool push(int x)
{
    if (size == CAPACITY) {
        return false;               /* full */
    }
    stack[size++] = x;
    return true;
}

bool pop(int *x)
{
    if (size == 0) {
        return false;               /* empty */
    }
    *x = stack[--size];
    return true;
}

int main(void)
{
    int x;

    while (scanf("%d", &x) == 1) {
        if (!push(x)) {
            printf("stack is full\n");
        }
    }
    while (pop(&x)) {
        printf("%d ", x);
    }
    printf("\n");
    return 0;
}
```

`pop` возвращает признак успеха, а значение отдаёт через указатель — приём из урока 5.6.

## Типичные ошибки

- **Индекс от 1 до n** вместо от 0 до n − 1.
- **Не проверен размер** при вводе: сто первое число запишется за границу.
- **Индекс из ввода не проверен** перед обращением.
- **`sizeof` массива внутри функции** — это размер указателя.
- **Массив без начальных нулей** использован как счётчики.
- **Указатель без адреса** использован как массив.

```quiz
? Чему равно `(head + 1) % 8` при `head == 7`?
= 0

? Какой элемент затирает новое значение в полном кольцевом буфере?
+ самый старый
- самый новый
- нулевой всегда

? Порядок значений на выходе из стека после `push(1) push(2) push(3)`?
+ 3 2 1
- 1 2 3

? Что не так?
| int count[10];
| for (int i = 0; i < n; i++)
|     count[a[i]]++;
+ `count` не обнулён, и `a[i]` не проверен
- нужно `count[i]++`
- всё верно
```

## Задачи

````task
id: moving-average
title: Скользящее среднее
---
Прочитайте размер окна `w` (от 1 до 10), затем числа до конца ввода. После каждого числа печатайте среднее последних `w` чисел (или всех, если их пока меньше) с двумя знаками.

Храните **сумму** окна и обновляйте её: прибавляйте новое значение и вычитайте вытесненное. Тогда складывать всё окно заново не нужно.
---starter
#include <stdio.h>

#define MAX_WINDOW 10

int main(void)
{
    int window, x;

    scanf("%d", &window);
    while (scanf("%d", &x) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX_WINDOW 10

int main(void)
{
    int buffer[MAX_WINDOW] = {0};
    int window, x, head = 0, count = 0, sum = 0;

    scanf("%d", &window);
    while (scanf("%d", &x) == 1) {
        sum += x - buffer[head];        /* unused places hold zeros */
        buffer[head] = x;
        head = (head + 1) % window;
        if (count < window) {
            count++;
        }
        printf("%.2f\n", (double)sum / count);
    }
    return 0;
}
---tests
stdin: 3\n3 6 9 12 0
stdout:
3.00
4.50
6.00
9.00
7.00
===
stdin: 1\n5 -5
stdout:
5.00
-5.00
===
stdin: 4\n1 1 1 5 1 1
stdout:
1.00
1.00
1.00
2.00
2.00
2.00
---hint
Вытесняемое значение лежит в `buffer[head]` до записи нового. Если изначально буфер заполнен нулями, особый случай не нужен.
````

````task
id: brackets-stack
title: Правильные скобки
---
Для каждой строки ввода определите, правильно ли расставлены скобки `()`, `[]` и `{}`. Остальные символы не важны. Напечатайте `ok` или `wrong`. Открывающие скобки складывайте в стек, закрывающая должна соответствовать вершине. Вложенность не больше 100.
---starter
#include <stdio.h>
#include <stdbool.h>

#define CAPACITY 100

int main(void)
{
    int c;

    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define CAPACITY 100

char stack[CAPACITY];
int size = 0;

char opening(int c)
{
    switch (c) {
    case ')':
        return '(';
    case ']':
        return '[';
    case '}':
        return '{';
    default:
        return 0;
    }
}

int main(void)
{
    int c;
    bool ok = true;

    while ((c = getchar()) != EOF) {
        if (c == '\n') {
            printf("%s\n", ok && size == 0 ? "ok" : "wrong");
            ok = true;
            size = 0;
        } else if (c == '(' || c == '[' || c == '{') {
            if (size < CAPACITY) {
                stack[size++] = (char)c;
            } else {
                ok = false;
            }
        } else if (opening(c) != 0) {
            if (size > 0 && stack[size - 1] == opening(c)) {
                size--;
            } else {
                ok = false;
            }
        }
    }
    return 0;
}
---tests
stdin: (a + b) * [c]\n([)]\n{{}\n\n)(\nno brackets\n
stdout:
ok
wrong
wrong
ok
wrong
ok
===
stdin: {[()()]}\n((((\n]]\n
stdout:
ok
wrong
wrong
---hint
Строка правильная, если не было несоответствий **и** в конце стек пуст. Не забудьте очищать стек перед новой строкой.
````

````task
id: big-factorial
title: Большой факториал
---
Факториал 30 не помещается ни в один целый тип. Храните число в массиве **по цифрам**: `digit[0]` — единицы, `digit[1]` — десятки и так далее. Умножение на `k`: каждая цифра умножается на `k`, прибавляется перенос, остаток от деления на 10 остаётся, частное идёт в следующий разряд.

Прочитайте числа `n` (от 0 до 60) и для каждого напечатайте `n!`.
---starter
#include <stdio.h>

#define DIGITS 100

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {

    }
    return 0;
}
---solution
#include <stdio.h>

#define DIGITS 100

/* multiply: the number in digit[0..length-1] times k; returns the new length */
int multiply(int digit[], int length, int k)
{
    int carry = 0;

    for (int i = 0; i < length; i++) {
        int x = digit[i] * k + carry;
        digit[i] = x % 10;
        carry = x / 10;
    }
    while (carry > 0 && length < DIGITS) {
        digit[length++] = carry % 10;
        carry /= 10;
    }
    return length;
}

int main(void)
{
    int n;

    while (scanf("%d", &n) == 1) {
        int digit[DIGITS] = {1};
        int length = 1;

        for (int k = 2; k <= n; k++) {
            length = multiply(digit, length, k);
        }
        printf("%d! = ", n);
        for (int i = length - 1; i >= 0; i--) {
            printf("%d", digit[i]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 0 5 13 30
stdout:
0! = 1
5! = 120
13! = 6227020800
30! = 265252859812191058636308480000000
===
stdin: 20 60
stdout:
20! = 2432902008176640000
60! = 8320987112741390144276341183223364380754172606361245952449277696409600000000000000
---hint
Перенос после последней цифры может быть двузначным: разложите его на несколько новых цифр.
````

````task
id: matrix-multiply
title: Умножение матриц
---
Прочитайте `n` (от 1 до 5) и две квадратные матрицы `n × n`. Напечатайте их произведение: элемент на месте (r, c) равен сумме произведений элементов строки `r` первой матрицы на элементы столбца `c` второй. Оформите умножение функцией `void multiply(int a[][MAX], int b[][MAX], int result[][MAX], int n)`.
---starter
#include <stdio.h>

#define MAX 5

void multiply(int a[][MAX], int b[][MAX], int result[][MAX], int n)
{

}

void read_matrix(int m[][MAX], int n)
{
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            scanf("%d", &m[r][c]);
        }
    }
}

int main(void)
{
    int a[MAX][MAX], b[MAX][MAX], product[MAX][MAX] = {{0}};
    int n;

    scanf("%d", &n);
    read_matrix(a, n);
    read_matrix(b, n);
    multiply(a, b, product, n);
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            printf("%d ", product[r][c]);
        }
        printf("\n");
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX 5

void multiply(int a[][MAX], int b[][MAX], int result[][MAX], int n)
{
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            int sum = 0;
            for (int k = 0; k < n; k++) {
                sum += a[r][k] * b[k][c];
            }
            result[r][c] = sum;
        }
    }
}

void read_matrix(int m[][MAX], int n)
{
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            scanf("%d", &m[r][c]);
        }
    }
}

int main(void)
{
    int a[MAX][MAX], b[MAX][MAX], product[MAX][MAX] = {{0}};
    int n;

    scanf("%d", &n);
    read_matrix(a, n);
    read_matrix(b, n);
    multiply(a, b, product, n);
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) {
            printf("%d ", product[r][c]);
        }
        printf("\n");
    }
    return 0;
}
---tests
stdin: 2\n1 2\n3 4\n5 6\n7 8
stdout:
19 22
43 50
===
stdin: 3\n1 0 0\n0 1 0\n0 0 1\n4 5 6\n7 8 9\n1 2 3
stdout:
4 5 6
7 8 9
1 2 3
===
stdin: 1\n-3\n7
stdout:
-21
---hint
Нужны три вложенных цикла: по строке, по столбцу и по слагаемым. Сумму обнуляйте для каждого элемента результата.
````

````task
id: uart-queue
title: Очередь байтов
---
Обработчик прерывания кладёт принятые байты в **очередь**, а главный цикл забирает их в том же порядке (первым пришёл — первым ушёл). Реализуйте её кольцевым буфером на 4 элемента:

- `bool enqueue(int x)` — положить; если очередь полна, вернуть `false`;
- `bool dequeue(int *x)` — взять самый старый; если пуста, вернуть `false`.

Команды: `+ 5` — положить (при неудаче печатается `overflow`), `-` — взять (печатается значение или `empty`). В конце печатается, сколько элементов осталось: `left 2`.
---starter
#include <stdio.h>
#include <stdbool.h>

#define SIZE 4

int queue[SIZE];
int count = 0;

bool enqueue(int x)
{
    return false;
}

bool dequeue(int *x)
{
    return false;
}

int main(void)
{
    char command;
    int x;

    while (scanf(" %c", &command) == 1) {
        if (command == '+' && scanf("%d", &x) == 1) {
            if (!enqueue(x)) {
                printf("overflow\n");
            }
        } else if (command == '-') {
            if (dequeue(&x)) {
                printf("%d\n", x);
            } else {
                printf("empty\n");
            }
        }
    }
    printf("left %d\n", count);
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

#define SIZE 4

int queue[SIZE];
int first = 0;              /* the oldest element */
int count = 0;

bool enqueue(int x)
{
    if (count == SIZE) {
        return false;
    }
    queue[(first + count) % SIZE] = x;
    count++;
    return true;
}

bool dequeue(int *x)
{
    if (count == 0) {
        return false;
    }
    *x = queue[first];
    first = (first + 1) % SIZE;
    count--;
    return true;
}

int main(void)
{
    char command;
    int x;

    while (scanf(" %c", &command) == 1) {
        if (command == '+' && scanf("%d", &x) == 1) {
            if (!enqueue(x)) {
                printf("overflow\n");
            }
        } else if (command == '-') {
            if (dequeue(&x)) {
                printf("%d\n", x);
            } else {
                printf("empty\n");
            }
        }
    }
    printf("left %d\n", count);
    return 0;
}
---rules
require /%\s*SIZE/ Индексы идут по кругу: используется остаток `% SIZE`.
---tests
stdin: + 1 + 2 - + 3 - -
stdout:
1
2
3
left 0
===
stdin: + 1 + 2 + 3 + 4 + 5 - + 6 - - - - -
stdout:
overflow
1
2
3
4
6
empty
left 0
===
stdin: - + 9 + 8
stdout:
empty
left 2
---hint
Храните индекс самого старого элемента и количество. Место для нового — `(first + count) % SIZE`.
````
