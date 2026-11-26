---
id: undefined-behavior
title: Неопределённое поведение
summary: Определённое, зависящее от реализации, неуказанное и неопределённое поведение; список самых частых случаев, почему «у меня работает» ничего не значит, что делает оптимизатор, строгая псевдонимность, порядок вычисления, предупреждения, санитайзеры и анализаторы.
sources: Сикорд «Эффективный C», гл. 1 («Переносимость»), 4 («Порядок вычисления») и 11; Gustedt «Modern C», гл. 5.1, 15; Прата, прил. B; MISRA C:2012, правило 1.3; CERT C
---

## Четыре вида поведения

| Вид | Что значит | Пример |
|---|---|---|
| определённое | результат задан стандартом | `5u - 6u` |
| зависит от реализации | компилятор выбирает и **описывает** выбор | размер `int`, `-5 >> 1` |
| неуказанное | один из вариантов, какой — неизвестно | порядок вычисления аргументов |
| **неопределённое** | может быть **что угодно** | деление на ноль |

Неопределённое поведение (*undefined behavior*, UB) — это не «случайный результат». Стандарт не накладывает на программу **никаких** требований: она может упасть, напечатать ерунду, испортить другие данные или работать правильно — сегодня, с этим компилятором, с этими ключами.

## Самые частые случаи

| Ошибка | Урок |
|---|---|
| выход за границы массива | [Массивы](#/l/pointers-arrays) |
| чтение неинициализированной переменной | часть 2 |
| разыменование `NULL` | часть 6 |
| использование после `free`, двойной `free` | [malloc](#/l/malloc-free) |
| адрес локальной переменной после выхода из функции | часть 6 |
| переполнение знакового целого | [Безопасные вычисления](#/l/safe-integers) |
| деление на ноль, `INT_MIN / -1` | там же |
| сдвиг на ширину типа и больше | [Сдвиги](#/l/bit-shifts) |
| изменение строкового литерала | часть 6 |
| неверный спецификатор в `printf` и `scanf` | часть 2 |
| два изменения переменной в одном выражении | ниже |
| чтение объекта через указатель на другой тип | ниже |

Учебная машина ловит почти всё из этого списка. Настоящая программа — нет:

```c error="runtime"
#include <stdio.h>

int main(void)
{
    int a[4] = { 1, 2, 3, 4 };
    int sum = 0;

    for (int i = 0; i <= 4; i++) {      /* one step too far */
        sum += a[i];
    }
    printf("%d\n", sum);
    return 0;
}
```

Запустите через gcc: скорее всего, он напечатает какое-то число, и ошибка останется незамеченной.

## Почему «у меня работает» — не довод

Компилятор **предполагает**, что неопределённого поведения в программе нет, и выбрасывает всё, что нужно только на этот случай:

```c norun
int check(int *p)
{
    int x = *p;             /* p is used: so it is not NULL */

    if (p == NULL) {        /* always false: the optimizer removes the check */
        return -1;
    }
    return x;
}

int overflows(int x)
{
    return x + 1 < x;       /* "never happens": returns 0 always */
}
```

Без оптимизации (`-O0`) такой код работает «как задумано», с `-O2` — нет. Отсюда легенды о «сломанном оптимизаторе».

## Порядок вычисления

Порядок, в котором вычисляются аргументы функции и операнды `+`, **не указан**:

```c norun
printf("%d %d\n", f(), g());    /* f first or g first? */
a[i] = i++;                     /* undefined: i is read and changed */
i = i++ + 1;                    /* undefined: i is changed twice */
x = f(&y) + y;                  /* unspecified: the old or the new y */
```

Порядок гарантируют: `;`, `&&`, `||`, `?:`, запятая-операция и вызов функции (аргументы вычислены до входа). Правило: **одно изменение переменной на инструкцию**.

## Строгая псевдонимность

Объект типа `float` нельзя читать через `int *`. Компилятор считает, что указатели на **разные** типы указывают на разные объекты, и не перечитывает память:

```c norun
float f = 1.0f;
unsigned u = *(unsigned *)&f;       /* undefined behavior */
```

Можно: через `unsigned char *` (побайтно), через `memcpy`, через `union`:

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    float f = 1.0f;
    unsigned u;

    memcpy(&u, &f, sizeof u);
    printf("0x%08X\n", u);
    return 0;
}
```

## Выравнивание

Указатель на `int` с нечётным адресом — тоже неопределённое поведение. x86 это прощает, многие ARM — нет: программа остановится с исключением. Так бывает, когда буфер байтов «накрывают» структурой: `(header_t *)(buffer + 1)`. Надёжно — собрать поля сдвигами или `memcpy`.

## Как находить

**Предупреждения** бесплатны:

```
gcc -std=c11 -Wall -Wextra -Wshadow -Wconversion -O2 program.c
```

Ключ `-O2` важен: часть предупреждений появляется только при оптимизации.

**Санитайзеры** вставляют проверки в программу (gcc и clang в Linux и macOS):

```
gcc -g -fsanitize=address,undefined program.c
```

AddressSanitizer находит выходы за границы и ошибки с памятью, UBSan — переполнения, сдвиги, выравнивание. Программа работает в 2–3 раза медленнее, поэтому их включают в тестах.

**Статические анализаторы** ищут ошибки, не запуская программу: `gcc -fanalyzer`, clang-tidy, cppcheck, PC-lint, IAR C-STAT.

**Тесты** — ещё один способ: санитайзер находит только то, что действительно выполнилось.

## Как не допускать

- инициализируйте переменные при объявлении;
- проверяйте индексы, указатели и делители **до** использования;
- проверяйте результаты функций;
- одна инструкция — одно изменение;
- для битов и размеров — беззнаковые типы;
- `assert` для того, что «не может случиться».

> [!EMBEDDED]
> MISRA C:2012 (правило 1.3) коротко требует: неопределённого поведения быть не должно. Почти все остальные правила MISRA — способы это обеспечить. В прошивке цена ошибки выше: отладчика у пользователя нет, а зависший прибор может управлять двигателем.

```quiz
? Что может сделать программа с неопределённым поведением?
+ что угодно, в том числе работать правильно
- только аварийно завершиться
- только напечатать мусор

? К какому виду относится размер `int`?
+ зависит от реализации
- неопределённое поведение
- определено стандартом: 4

? Почему проверка `p == NULL` после `*p` может исчезнуть?
+ компилятор решил, что `p` не `NULL`, раз он уже использован
- `NULL` нельзя сравнивать
- проверки удаляются при `-O0`

? Как прочитать биты `float` без неопределённого поведения?
+ `memcpy`
- `*(unsigned *)&f`
- `(unsigned)f`

? Что находит `-fsanitize=address`?
+ выходы за границы и ошибки с динамической памятью
- опечатки в именах
- медленный код
```

## Практика

````task
id: fix-undefined
title: Девять ошибок
---
В программе девять мест с неопределённым поведением или ошибкой границ. Исправьте их, не меняя замысла:

- `sum_range` складывает элементы с номерами от `from` до `to` включительно, лишние номера пропускает;
- `average` возвращает среднее (целое), для пустого массива — 0;
- `copy_text` копирует строку в массив размера `size`, обрезая лишнее;
- `make_label` возвращает строку `#n` (буфер передаёт вызывающий);
- `scale` умножает на 2 в степени `n`; если `n` вне 0–30 или результат не помещается в `int`, возвращает 0 (число неотрицательное).
---starter
#include <stdio.h>
#include <limits.h>

#define N 5

int sum_range(const int *a, int n, int from, int to)
{
    int sum;

    for (int i = from; i <= to; i++) {
        sum += a[i];
    }
    return sum;
}

int average(const int *a, int n)
{
    return sum_range(a, n, 0, n) / n;
}

void copy_text(char *to, const char *from, int size)
{
    int i = 0;

    while (from[i] != '\0') {
        to[i] = from[i++];
    }
    to[i] = '\0';
}

char *make_label(int n, char *buffer, int size)
{
    char text[8];

    sprintf(text, "#%d", n);
    return text;
}

int scale(int x, int n)
{
    return x << n;
}

int main(void)
{
    int a[N] = { 1, 2, 3, 4, 5 };
    char name[6], label[16], word[50];
    int x, y;

    printf("%d %d\n", average(a, N), average(a, 0));
    while (scanf("%d %d %49s", &x, &y, word) == 3) {
        copy_text(name, word, (int)sizeof name);
        printf("%d %s %s %d\n", sum_range(a, N, x, y), name, make_label(x, label, (int)sizeof label), scale(x, y));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <limits.h>

#define N 5

int sum_range(const int *a, int n, int from, int to)
{
    int sum = 0;

    if (from < 0) {
        from = 0;
    }
    for (int i = from; i <= to && i < n; i++) {
        sum += a[i];
    }
    return sum;
}

int average(const int *a, int n)
{
    return (n > 0) ? sum_range(a, n, 0, n - 1) / n : 0;
}

void copy_text(char *to, const char *from, int size)
{
    int i = 0;

    while (i < size - 1 && from[i] != '\0') {
        to[i] = from[i];
        i++;
    }
    to[i] = '\0';
}

char *make_label(int n, char *buffer, int size)
{
    snprintf(buffer, (size_t)size, "#%d", n);
    return buffer;
}

int scale(int x, int n)
{
    if (x < 0 || n < 0 || n > 30 || x > (INT_MAX >> n)) {
        return 0;
    }
    return (int)((unsigned)x << n);
}

int main(void)
{
    int a[N] = { 1, 2, 3, 4, 5 };
    char name[6], label[16], word[50];
    int x, y;

    printf("%d %d\n", average(a, N), average(a, 0));
    while (scanf("%d %d %49s", &x, &y, word) == 3) {
        copy_text(name, word, (int)sizeof name);
        printf("%d %s %s %d\n", sum_range(a, N, x, y), name, make_label(x, label, (int)sizeof label), scale(x, y));
    }
    return 0;
}
---rules
forbid /\bsprintf\s*\(/ `sprintf` без размера не используется.
forbid /=\s*from\[i\+\+\]/ В одном выражении переменная не читается и не меняется сразу.
---tests
stdin: 1 3 abc\n0 4 abcdefgh
stdout:
3 0
9 abc #1 8
15 abcde #0 0
===
stdin: 3 99 x\n-5 1 y\n4 40 zz\n2000000 12 q\n1 30 w
stdout:
3 0
9 x #3 0
3 y #-5 0
5 zz #4 0
0 q #2000000 0
14 w #1 1073741824
---hint
Проверьте: начальное значение `sum`, границы с двух сторон, деление на ноль, размер приёмника, порядок `i++`, адрес локального массива, допустимый сдвиг и переполнение.
````

````task
id: unaligned-parser
title: Разбор буфера без хитростей
---
В буфере байтов лежат записи: тип (1 байт), значение (4 байта, младший первым), длина имени (1 байт) и имя. Программа уже читает байты из шестнадцатеричного ввода. Напишите `const unsigned char *parse_record(const unsigned char *p, const unsigned char *end, record_t *r)`: заполняет запись и возвращает адрес следующей или `NULL`, если байтов не хватает. Приводить указатель к `uint32_t *` или к структуре нельзя.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    unsigned type;
    uint32_t value;
    char name[256];
} record_t;

const unsigned char *parse_record(const unsigned char *p, const unsigned char *end, record_t *r)
{
    return NULL;
}

int main(void)
{
    unsigned char data[200];
    size_t n = 0;
    unsigned x;
    const unsigned char *p = data;

    while (n < sizeof data && scanf("%x", &x) == 1) {
        data[n] = (unsigned char)x;
        n++;
    }
    while (p != NULL && p < data + n) {
        record_t r;

        p = parse_record(p, data + n, &r);
        if (p == NULL) {
            printf("truncated\n");
        } else {
            printf("%u %lu '%s'\n", r.type, (unsigned long)r.value, r.name);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define HEADER 6

typedef struct {
    unsigned type;
    uint32_t value;
    char name[256];
} record_t;

const unsigned char *parse_record(const unsigned char *p, const unsigned char *end, record_t *r)
{
    size_t length;

    if (end - p < HEADER) {
        return NULL;
    }
    r->type = p[0];
    r->value = (uint32_t)p[1] | ((uint32_t)p[2] << 8) | ((uint32_t)p[3] << 16) | ((uint32_t)p[4] << 24);
    length = p[5];
    p += HEADER;
    if ((size_t)(end - p) < length) {
        return NULL;
    }
    memcpy(r->name, p, length);
    r->name[length] = '\0';
    return p + length;
}

int main(void)
{
    unsigned char data[200];
    size_t n = 0;
    unsigned x;
    const unsigned char *p = data;

    while (n < sizeof data && scanf("%x", &x) == 1) {
        data[n] = (unsigned char)x;
        n++;
    }
    while (p != NULL && p < data + n) {
        record_t r;

        p = parse_record(p, data + n, &r);
        if (p == NULL) {
            printf("truncated\n");
        } else {
            printf("%u %lu '%s'\n", r.type, (unsigned long)r.value, r.name);
        }
    }
    return 0;
}
---rules
forbid /\(\s*(const\s+)?(uint32_t|uint16_t|record_t|int|unsigned)\s*\*\s*\)/ Указатель на байты не приводится к другому типу.
---tests
stdin: 01 10 00 00 00 02 61 62 07 FF FF FF FF 00
stdout:
1 16 'ab'
7 4294967295 ''
===
stdin: 02 01 02 03 04 03 78 79
stdout:
truncated
===
stdin: 05 00 01 00 00 01 7A 09 00 00
stdout:
5 256 'z'
truncated
---hint
Число соберите сдвигами с приведением каждого байта к `uint32_t`. Сравнивайте длины (`end - p`), а не адреса `p + length`.
````
