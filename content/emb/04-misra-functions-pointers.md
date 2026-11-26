---
id: emb-1-4
title: MISRA. Функции и указатели
summary: Запрет рекурсии и замена её циклом, проверка возвращаемых значений, коды ошибок, const у указателей-параметров, static для внутренних функций, адрес локальной переменной, арифметика указателей, уровни косвенности, приведения указателей.
sources: IAR «C-STAT Static Analysis Guide» — MISRA C:2012 Dir 4.7, Rules 8.2, 8.7, 8.13, 11.3–11.8, 17.1–17.4, 17.7, 17.8, 18.1–18.6; IAR «MISRA C:2004 Reference Guide» — Rules 16.1, 16.2, 16.7, 16.8, 16.10, 17.1–17.6; IAR «C/C++ Compiler Guide», глава «Efficient coding» («Saving stack space and RAM memory»); Barr Group, правила 1.8, 6.2
---

## Без рекурсии

Правило 17.2: функция не вызывает сама себя ни прямо, ни через другие функции. Причина — стек. На микроконтроллере под него отведены сотни байт или единицы килобайт, проверки переполнения обычно нет, и лишний вызов молча затирает чужие данные. Без рекурсии наибольшую глубину стека можно **посчитать заранее** по дереву вызовов. С рекурсией она зависит от данных.

Линейную рекурсию заменяет цикл:

```c
#include <stdio.h>
#include <stdint.h>

static uint32_t power(uint32_t base, uint32_t exponent)
{
    uint32_t result = 1u;

    for (uint32_t i = 0u; i < exponent; i++) {
        result *= base;
    }
    return result;
}

int main(void)
{
    printf("%u %u\n", (unsigned)power(2u, 10u), (unsigned)power(7u, 0u));
    return 0;
}
```

Если без стека не обойтись (обход дерева, вложенные скобки), берут **свой** стек — массив известного размера с проверкой переполнения. Задача с таким стеком (проверка скобок) есть в уроке [Практикум: массивы в деле](#/l/arrays-practice).

## Результат нужно проверить

- **17.7**: значение, которое вернула функция, должно быть использовано. Если оно намеренно не нужно, это показывают приведением: `(void)printf("...");`.
- **Директива 4.7**: если функция сообщает об ошибке, сообщение проверяют.
- **17.4** (Mandatory): в функции с результатом каждый путь заканчивается `return` со значением.

Удобная схема — функция возвращает **код**, а данные отдаёт через указатель:

```c
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>

typedef enum { ST_OK, ST_BAD_ARGUMENT, ST_OUT_OF_RANGE } status_t;

static status_t adc_to_millivolts(uint16_t raw, uint32_t *out)
{
    status_t status = ST_OK;

    if (out == NULL) {
        status = ST_BAD_ARGUMENT;
    } else if (raw > 1023u) {                   /* 10-bit converter */
        status = ST_OUT_OF_RANGE;
    } else {
        *out = ((uint32_t)raw * 5000u) / 1023u;
    }
    return status;
}

int main(void)
{
    const uint16_t samples[3] = { 512u, 1023u, 2000u };

    for (int i = 0; i < 3; i++) {
        uint32_t mv = 0u;
        status_t st = adc_to_millivolts(samples[i], &mv);

        if (st == ST_OK) {
            (void)printf("%u -> %u mV\n", (unsigned)samples[i], (unsigned)mv);
        } else {
            (void)printf("%u -> error %d\n", (unsigned)samples[i], (int)st);
        }
    }
    return 0;
}
```

## Объявления

- **8.2**: у функции полный прототип с именами параметров. Функция без параметров — `(void)`.
- **17.3** (Mandatory): функция объявлена до вызова.
- **8.7** (рекомендация): функция или переменная, нужная только одному файлу, объявлена `static`. То же требует Barr (1.8).
- **8.13** (рекомендация): указатель, через который не пишут, объявлен с `const`.
- **17.8** (рекомендация): параметр внутри функции не меняют. Копия в локальной переменной облегчает отладку: исходное значение остаётся на виду.
- **17.1**: функций с переменным числом аргументов (`<stdarg.h>`) нет. Типы таких аргументов никто не проверяет.

## Адрес, который пережил объект

Правило 18.6: адрес локальной переменной не должен сохраняться дольше, чем живёт она сама.

```c error="runtime"
#include <stdio.h>
#include <stdint.h>

static const uint8_t *make_packet(uint8_t command)
{
    uint8_t packet[2];

    packet[0] = 0xA5u;
    packet[1] = command;
    return packet;              /* Rule 18.6: the array dies here */
}

int main(void)
{
    const uint8_t *p = make_packet(7u);

    printf("%u\n", (unsigned)p[1]);
    return 0;
}
```

На настоящем процессоре такая программа часто «работает»: память ещё не затёрта. До первого прерывания, которое займёт тот же участок стека. Решение — буфер **вызывающей** стороны:

```c
#include <stdio.h>
#include <stdint.h>

static void make_packet(uint8_t packet[2], uint8_t command)
{
    packet[0] = 0xA5u;
    packet[1] = command;
}

int main(void)
{
    uint8_t packet[2];

    make_packet(packet, 7u);
    printf("%u %u\n", (unsigned)packet[0], (unsigned)packet[1]);
    return 0;
}
```

## Арифметика указателей

- **18.1**: указатель после арифметики остаётся внутри того же массива (или на элементе сразу за концом).
- **18.2, 18.3**: вычитать и сравнивать на «больше-меньше» можно только указатели внутри одного массива.
- **18.4** (рекомендация): операции `+`, `-`, `+=`, `-=` к указателям не применять, писать индексы. В MISRA C:2004 (17.4) индексы — единственная разрешённая форма.
- **18.5** (рекомендация): не больше двух уровней косвенности. `int **p` — можно, `int ***p` — нет.

`a[i]` и `*(a + i)` для компилятора одно и то же. Разница для читателя: индекс легко сравнить с границей.

## Приведения указателей

| Правило | Что запрещено или не советуется |
|---|---|
| 11.1 | превращать указатель на функцию в другой тип |
| 11.3 | превращать указатель на один тип в указатель на другой |
| 11.4 (рекомендация) | превращать число в указатель и обратно |
| 11.5 (рекомендация) | превращать `void *` в указатель на тип |
| 11.8 | убирать `const` или `volatile` |
| 11.9 | писать нулевой указатель иначе, чем `NULL` |

Главная опасность 11.3 — **выравнивание**. Указатель на байт из середины буфера не обязан быть кратным четырём, и чтение `*(uint32_t *)&buf[1]` на Cortex-M0 вызовет аппаратное исключение. Переносимый способ собрать число из байтов разобран в уроке [Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3).

> [!EMBEDDED]
> Руководство компилятора IAR добавляет к этому советы про стек: не строить длинных цепочек вызовов, не передавать большие структуры по значению, а давать указатель с `const`, и держать временные данные в локальных переменных: когда они больше не нужны, их место используется снова.

```quiz
? Почему MISRA запрещает рекурсию?
+ глубину стека нельзя посчитать заранее
- рекурсия медленнее цикла в десять раз
- рекурсии нет в C90

? Как показать, что результат функции не нужен намеренно?
+ `(void)f();`
- `f();`
- `f(void);`

? Функция только читает массив. Какой параметр правильный по 8.13?
+ `const uint8_t *data`
- `uint8_t *data`
- `uint8_t *const data`

? Где ошибка 18.6?
+ функция возвращает адрес своего локального массива
- функция возвращает адрес статического массива
- функция заполняет массив вызывающего

? Сколько уровней косвенности допускает правило 18.5?
= 2
```

## Упражнения

````task
id: emb-ex-1-7
title: Упражнение E1-7. Сумма цифр без рекурсии
---
Перепишите `digit_sum` без рекурсии (17.2). Параметр `n` внутри функции не меняйте (17.8): заведите локальную копию.
---starter
#include <stdio.h>
#include <stdint.h>

static uint32_t digit_sum(uint32_t n)
{
    if (n < 10u) {
        return n;
    }
    return (n % 10u) + digit_sum(n / 10u);
}

int main(void)
{
    unsigned n;

    while (scanf("%u", &n) == 1) {
        printf("%u\n", (unsigned)digit_sum(n));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static uint32_t digit_sum(uint32_t n)
{
    uint32_t rest = n;
    uint32_t sum = 0u;

    while (rest > 0u) {
        sum += rest % 10u;
        rest /= 10u;
    }
    return sum;
}

int main(void)
{
    unsigned n;

    while (scanf("%u", &n) == 1) {
        printf("%u\n", (unsigned)digit_sum(n));
    }
    return 0;
}
---rules
forbid /\bdigit_sum\s*\([^;{]*\)\s*\{[\s\S]*\bdigit_sum\s*\([\s\S]*\bint\s+main\b/ Функция `digit_sum` не вызывает сама себя (правило 17.2).
forbid /\bn\s*(\/=|%=|-=|\+=|=(?!=)|--|\+\+)/ Параметр `n` не меняется (правило 17.8).
---tests
stdin: 0 7 10 999
stdout:
0
7
1
27
===
stdin: 4294967295 1000000000 123456789
stdout:
57
1
45
---hint
`uint32_t rest = n;` и цикл: прибавить `rest % 10u`, разделить `rest` на 10.
````

````task
id: emb-ex-1-8
title: Упражнение E1-8. Кольцевой буфер с кодами
---
Допишите кольцевой буфер на 4 байта. Функции возвращают `true` при успехе:

- `rb_put` — кладёт байт; `false`, если буфер полон;
- `rb_get` — достаёт самый старый байт; `false`, если пусто;
- `rb_count` — число байтов; буфер она не меняет, поэтому параметр — указатель на `const`.

Команды программы: `p N` — положить, `g` — достать, `c` — число элементов. Арифметики указателей нет, только индексы.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define RB_SIZE 4u

typedef struct {
    uint8_t data[RB_SIZE];
    uint8_t head;           /* where the next byte goes */
    uint8_t count;
} ring_t;

static bool rb_put(ring_t *rb, uint8_t value)
{
    return false;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    return false;
}

int main(void)
{
    ring_t rb = { {0u}, 0u, 0u };
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'p') {
            unsigned v = 0u;
            if (scanf("%u", &v) == 1) {
                printf("%s\n", rb_put(&rb, (uint8_t)v) ? "ok" : "full");
            }
        } else if (cmd == 'g') {
            uint8_t v = 0u;
            if (rb_get(&rb, &v)) {
                printf("%u\n", (unsigned)v);
            } else {
                printf("empty\n");
            }
        } else {
            /* c: print the count */
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define RB_SIZE 4u

typedef struct {
    uint8_t data[RB_SIZE];
    uint8_t head;           /* where the next byte goes */
    uint8_t count;
} ring_t;

static bool rb_put(ring_t *rb, uint8_t value)
{
    bool done = false;

    if (rb->count < RB_SIZE) {
        rb->data[rb->head] = value;
        rb->head = (uint8_t)((rb->head + 1u) % RB_SIZE);
        rb->count++;
        done = true;
    }
    return done;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    bool done = false;

    if (rb->count > 0u) {
        uint8_t tail = (uint8_t)((rb->head + RB_SIZE - rb->count) % RB_SIZE);

        *out = rb->data[tail];
        rb->count--;
        done = true;
    }
    return done;
}

static uint8_t rb_count(const ring_t *rb)
{
    return rb->count;
}

int main(void)
{
    ring_t rb = { {0u}, 0u, 0u };
    char cmd;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 'p') {
            unsigned v = 0u;
            if (scanf("%u", &v) == 1) {
                printf("%s\n", rb_put(&rb, (uint8_t)v) ? "ok" : "full");
            }
        } else if (cmd == 'g') {
            uint8_t v = 0u;
            if (rb_get(&rb, &v)) {
                printf("%u\n", (unsigned)v);
            } else {
                printf("empty\n");
            }
        } else {
            printf("%u\n", (unsigned)rb_count(&rb));
        }
    }
    return 0;
}
---rules
require /\brb_count\s*\(\s*(const\s+ring_t|ring_t\s+const)\s*\*/ Функция `rb_count` принимает указатель на `const` (правило 8.13).
---tests
stdin: p 1 p 2 c g g g
stdout:
ok
ok
2
1
2
empty
===
stdin: p 10 p 20 p 30 p 40 p 50 c g p 60 g g g g g c
stdout:
ok
ok
ok
ok
full
4
10
ok
20
30
40
60
empty
0
---hint
Место самого старого байта — `(head + RB_SIZE - count) % RB_SIZE`. Прибавка `RB_SIZE` не даёт беззнаковой разности уйти «ниже нуля».
````
