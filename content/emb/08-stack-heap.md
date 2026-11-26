---
id: emb-2-2
title: Стек и память под контролем
summary: Что лежит в стеке, почему его переполнение опасно и как выбрать место для стека, расчёт наибольшей глубины по дереву вызовов, закраска стека и отметка уровня, экономия ОЗУ, почему обходятся без кучи.
sources: IAR «C/C++ Compiler User Guide for 8051», «The stack», «Dynamic memory on the heap», «Stack considerations», «Saving stack space and RAM memory»; MISRA C:2012 Dir 4.12, Rules 17.2, 18.8, 21.3; Barr Group, правило 1.8
---

## Что лежит в стеке

- локальные переменные и параметры, которым не хватило регистров;
- промежуточные результаты выражений;
- адреса возврата и сохранённые регистры;
- состояние процессора на время **прерываний**.

Последний пункт легко забыть. Прерывание может прийти в самый неудачный момент — в самой глубокой функции, и добавит свой кадр сверху.

## Переполнение

На ПК переполнение стека останавливает программу. На микроконтроллере проверки обычно нет, и дальше всё зависит от того, что лежит рядом:

- **переменные** — они молча портятся, и программа ведёт себя странно в случайном месте;
- **конец ОЗУ** — обращение за его пределы вызывает аппаратную ошибку.

Второе намного лучше: ошибка видна сразу. Поэтому руководство IAR советует располагать стек так, чтобы он рос **к краю ОЗУ**, а не в сторону переменных.

```
bad:    [ .data .bss ][ <---------- stack ]      stack grows into variables
good:   [ <---------- stack ][ .data .bss ]      stack grows into the end of RAM
```

## Сколько нужно

Если рекурсии нет (MISRA 17.2), наибольшая глубина **вычислима**. Для каждой функции:

```
depth(f) = frame(f) + max( depth(g) for every g called by f )
```

А для всей программы: глубина `main` плюс самый глубокий обработчик прерывания (если прерывания не вкладываются; иначе — сумма по уровням приоритета).

Размер кадра сообщает компилятор: у gcc — ключ `-fstack-usage`, у других — файл карты памяти. Вызов через указатель на функцию автоматический расчёт ломает: неизвестно, кто именно будет вызван. Массив переменной длины — тоже (его запрещает правило 18.8).

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    const char *name;
    uint16_t frame;
    int8_t calls[2];        /* indexes of called functions, -1 = none */
} func_t;

/* callees come before callers, so one pass is enough */
static const func_t funcs[4] = {
    { "crc8",     12u, { -1, -1 } },
    { "send",     20u, {  0, -1 } },
    { "measure",  48u, { -1, -1 } },
    { "main",     16u, {  1,  2 } },
};

int main(void)
{
    uint16_t depth[4];

    for (int32_t i = 0; i < 4; i++) {
        uint16_t deepest = 0u;

        for (int32_t k = 0; k < 2; k++) {
            int8_t callee = funcs[i].calls[k];
            if ((callee >= 0) && (depth[callee] > deepest)) {
                deepest = depth[callee];
            }
        }
        depth[i] = (uint16_t)(funcs[i].frame + deepest);
        printf("%-8s %3u bytes\n", funcs[i].name, (unsigned)depth[i]);
    }
    return 0;
}
```

## Закраска стека

Расчёт проверяют измерением. До начала работы весь стек заполняют известным байтом, например `0xA5`. Позже считают, сколько байтов с дальнего конца остались нетронутыми: это **отметка уровня** (*high-water mark*).

```c debug
#include <stdio.h>
#include <stdint.h>

#define STACK_SIZE 24u
#define PAINT      0xA5u

static uint8_t stack[STACK_SIZE];
static uint32_t sp = STACK_SIZE;        /* grows down */

static void push(uint32_t bytes)
{
    for (uint32_t i = 0u; i < bytes; i++) {
        sp--;
        stack[sp] = (uint8_t)(i + 1u);
    }
}

static void pop(uint32_t bytes)
{
    sp += bytes;                        /* the data stays in memory */
}

static uint32_t never_used(void)
{
    uint32_t n = 0u;

    while ((n < STACK_SIZE) && (stack[n] == PAINT)) {
        n++;
    }
    return n;
}

int main(void)
{
    for (uint32_t i = 0u; i < STACK_SIZE; i++) {
        stack[i] = PAINT;
    }
    push(6u);
    push(10u);                          /* the deepest moment */
    pop(10u);
    push(4u);

    printf("in use now:  %u\n", (unsigned)(STACK_SIZE - sp));
    printf("worst so far: %u\n", (unsigned)(STACK_SIZE - never_used()));
    return 0;
}
```

Сейчас занято 10 байт, но закраска помнит, что было 16. Измерение показывает худший случай **из тех, что произошли**. Поэтому оставляют запас и обязательно провоцируют редкие ветки: ошибки связи, прерывания одно за другим.

> [!WARNING]
> Байт данных может случайно совпасть с `0xA5`. Поэтому считают нетронутые байты **подряд от дальнего конца**, а не все байты с этим значением.

## Экономия

- **Без длинных цепочек вызовов и рекурсии.**
- **Структуры — по указателю.** Параметр-структура копируется целиком:

```c
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint8_t samples[64];
    uint8_t count;
} block_t;

static uint16_t sum_by_value(block_t b)             /* 65 bytes on the stack */
{
    uint16_t s = 0u;
    for (uint8_t i = 0u; i < b.count; i++) {
        s = (uint16_t)(s + b.samples[i]);
    }
    return s;
}

static uint16_t sum_by_pointer(const block_t *b)    /* one address */
{
    uint16_t s = 0u;
    for (uint8_t i = 0u; i < b->count; i++) {
        s = (uint16_t)(s + b->samples[i]);
    }
    return s;
}

int main(void)
{
    block_t b = { { 10u, 20u, 30u }, 3u };

    printf("%u %u, parameter: %u vs %u bytes\n", (unsigned)sum_by_value(b), (unsigned)sum_by_pointer(&b),
           (unsigned)sizeof(block_t), (unsigned)sizeof(const block_t *));
    return 0;
}
```

- **Наименьшие типы** для массивов и полей структур. Поля — от больших к меньшим, чтобы не было пустот.
- **Локальные вместо глобальных** для временных данных: их место используется снова.
- **Но большие буферы — статические.** `uint8_t frame[512]` внутри функции может в одиночку переполнить стек. Со `static` он виден в карте памяти и учтён при сборке.
- **Таблицы — `static const`**, чтобы остались во флеш-памяти.

## Без кучи

Куча на малой памяти плоха сразу по нескольким причинам: служебные байты на каждый блок, **фрагментация** (свободно много, но кусками), непредсказуемое время и вопрос, на который нет ответа: что делать прибору, когда `malloc` вернул `NULL` на третий месяц работы? Руководство IAR советует долго работающим программам кучу не использовать, а MISRA запрещает её (Dir 4.12, 21.3). Замена — пул блоков из урока [MISRA. Препроцессор и библиотека](#/l/emb-1-5).

> [!EMBEDDED]
> Карта памяти (*map file*) — первый файл, который открывают при нехватке ОЗУ. В ней все секции и переменные с размерами. У gcc её создаёт ключ `-Wl,-Map=firmware.map`, а сводку печатает `size firmware.elf`: столбцы `text` и `data` занимают флеш, `data` и `bss` — ОЗУ.

```quiz
? Почему стек лучше направить к краю ОЗУ?
+ переполнение даст аппаратную ошибку, а не испорченные переменные
- так он работает быстрее
- так его размер можно не задавать

? Функции: `main` (16 байт) вызывает `a` (40) и `b` (10); `b` вызывает `c` (50). Обработчик прерывания — 24. Сколько нужно стека?
= 100
> max(40, 10 + 50) = 60; 16 + 60 + 24 = 100.

? Что показывает закраска стека?
+ наибольшее использование за время работы
- использование в текущий момент
- теоретический предел

? Буфер на 512 байт нужен внутри одной функции. Как лучше?
+ `static uint8_t buf[512];` — виден в карте памяти
- `uint8_t buf[512];` — память освободится после возврата
- `malloc(512)`

? Что ломает автоматический расчёт глубины стека?
+ вызов через указатель на функцию
- цикл `for`
- параметр с `const`
```

## Упражнения

````task
id: emb-ex-2-3
title: Упражнение E2-3. Отметка уровня
---
Программа получает снимок стека: в первой строке порог в процентах, дальше байты в шестнадцатеричной записи, от младшего адреса к старшему. Стек растёт вниз, закраска — `A5`. Нетронутая часть — байты `A5` **подряд от начала**.

Напечатайте `used U of T`, затем `free F%` (целая часть), и если свободная доля меньше порога — `warning`. Сравнение точное, без округления: `free * 100 < порог * total`. Если снимок пуст, напечатайте `no data`. Байтов не больше 256.
---starter
#include <stdio.h>
#include <stdint.h>

static uint32_t free_bytes(const uint8_t *stack, uint32_t size)
{
    return 0u;
}

int main(void)
{
    unsigned limit = 0u, b;
    uint8_t stack[256];
    uint32_t size = 0u;

    if (scanf("%u", &limit) == 1) {
        while ((size < 256u) && (scanf("%x", &b) == 1)) {
            stack[size] = (uint8_t)b;
            size++;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define PAINT 0xA5u

static uint32_t free_bytes(const uint8_t *stack, uint32_t size)
{
    uint32_t n = 0u;

    while ((n < size) && (stack[n] == PAINT)) {
        n++;
    }
    return n;
}

int main(void)
{
    unsigned limit = 0u, b;
    uint8_t stack[256];
    uint32_t size = 0u;

    if (scanf("%u", &limit) == 1) {
        while ((size < 256u) && (scanf("%x", &b) == 1)) {
            stack[size] = (uint8_t)b;
            size++;
        }
    }
    if (size == 0u) {
        printf("no data\n");
    } else {
        uint32_t unused = free_bytes(stack, size);

        printf("used %u of %u\n", (unsigned)(size - unused), (unsigned)size);
        printf("free %u%%\n", (unsigned)((unused * 100u) / size));
        if ((unused * 100u) < (limit * size)) {
            printf("warning\n");
        }
    }
    return 0;
}
---tests
stdin: 25\nA5 A5 A5 A5 01 02 A5 03
stdout:
used 4 of 8
free 50%
===
stdin: 40\nA5 A5 A5 00 A5 A5 A5 A5
stdout:
used 5 of 8
free 37%
warning
===
stdin: 20
stdout:
no data
===
stdin: 10\n00 A5 A5
stdout:
used 3 of 3
free 0%
warning
---hint
Считайте от начала массива, пока байт равен `0xA5` и индекс меньше размера. Порядок условий в `while` важен.
````

````task
id: emb-ex-2-4
title: Упражнение E2-4. Расчёт стека
---
Каждая строка описывает функцию: имя, размер кадра и имена вызываемых функций (до пяти). Вызываемые функции описаны **раньше** вызывающих. Функции, имена которых кончаются на `_isr`, — обработчики прерываний; они не вкладываются друг в друга.

Для каждой функции напечатайте `имя: глубина`. Если вызвана функция, которой ещё нет в таблице, напечатайте `имя: unknown callee` и считайте неизвестную глубину нулём. В конце напечатайте `total: N` — глубина `main` плюс самый глубокий обработчик.

Функций не больше 20, имена короче 16 символов. Рекурсии в вашей программе быть не должно — таблица заполняется за один проход.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdbool.h>

#define MAX_FUNCS 20

typedef struct {
    char name[16];
    uint32_t depth;
} entry_t;

static int find(const entry_t *table, int count, const char *name)
{
    int found = -1;

    return found;
}

int main(void)
{
    entry_t table[MAX_FUNCS];
    int count = 0;
    char line[200];

    while ((count < MAX_FUNCS) && (fgets(line, sizeof line, stdin) != NULL)) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <stdbool.h>
#include <stdlib.h>

#define MAX_FUNCS 20

typedef struct {
    char name[16];
    uint32_t depth;
} entry_t;

static int find(const entry_t *table, int count, const char *name)
{
    int found = -1;

    for (int i = 0; (i < count) && (found < 0); i++) {
        if (strcmp(table[i].name, name) == 0) {
            found = i;
        }
    }
    return found;
}

static bool is_isr(const char *name)
{
    size_t n = strlen(name);

    return (n >= 4u) && (strcmp(&name[n - 4u], "_isr") == 0);
}

int main(void)
{
    entry_t table[MAX_FUNCS];
    int count = 0;
    char line[200];
    uint32_t main_depth = 0u, isr_depth = 0u;

    while ((count < MAX_FUNCS) && (fgets(line, sizeof line, stdin) != NULL)) {
        char *name = strtok(line, " \n");
        char *size = strtok(NULL, " \n");

        if ((name != NULL) && (size != NULL)) {
            uint32_t frame = (uint32_t)strtoul(size, NULL, 10);
            uint32_t deepest = 0u;

            for (char *callee = strtok(NULL, " \n"); callee != NULL; callee = strtok(NULL, " \n")) {
                int k = find(table, count, callee);

                if (k < 0) {
                    printf("%s: unknown callee\n", callee);
                } else if (table[k].depth > deepest) {
                    deepest = table[k].depth;
                } else {
                    /* not the deepest one */
                }
            }
            strcpy(table[count].name, name);
            table[count].depth = frame + deepest;
            printf("%s: %u\n", name, (unsigned)table[count].depth);
            if (strcmp(name, "main") == 0) {
                main_depth = table[count].depth;
            } else if (is_isr(name) && (table[count].depth > isr_depth)) {
                isr_depth = table[count].depth;
            } else {
                /* an ordinary function */
            }
            count++;
        }
    }
    printf("total: %u\n", (unsigned)(main_depth + isr_depth));
    return 0;
}
---tests
stdin: c 50\nb 10 c\na 40\nmain 16 a b\ntimer_isr 24
stdout:
c: 50
b: 60
a: 40
main: 76
timer_isr: 24
total: 100
===
stdin: crc 8\nput 4\nuart_isr 12 put\nadc_isr 20\nlog 100 printf put\nmain 30 crc log
stdout:
crc: 8
put: 4
uart_isr: 16
adc_isr: 20
printf: unknown callee
log: 104
main: 134
total: 154
---hint
Глубина — кадр плюс наибольшая глубина среди вызываемых: найдите её в таблице функцией `find`. Разбор строки удобно сделать через `strtok`. Наибольшие глубины `main` и обработчиков запоминайте по ходу.
````
