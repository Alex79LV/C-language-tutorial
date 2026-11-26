---
id: string-numbers
title: Строки и числа
summary: Преобразование строки в число своими руками, atoi и её недостаток, strtol с полной проверкой, strtod, sscanf, обратное преобразование через snprintf.
sources: Прата, гл. 11 («String-to-Number Conversions»); Кочан, гл. 10; King, гл. 26.2; Seacord «Effective C», гл. 3; SEI CERT C (ERR34-C)
---

## Строка "123" — не число

`"123"` — четыре байта: коды цифр и ноль. Чтобы считать, строку нужно **преобразовать**. Как это делается, полезно написать самому:

```c debug stdin="4729"
#include <stdio.h>

int to_number(const char *s)
{
    int n = 0;

    while (*s >= '0' && *s <= '9') {
        n = n * 10 + (*s - '0');
        s++;
    }
    return n;
}

int main(void)
{
    char text[20];

    scanf("%19s", text);
    printf("%d\n", to_number(text) + 1);
    return 0;
}
```

Код цифры минус код нуля — её значение. Каждая новая цифра сдвигает число на разряд.

## atoi: просто, но вслепую

`atoi(s)` из `<stdlib.h>` делает то же, понимает знак и пробелы в начале. Беда в том, что она **не сообщает об ошибках**:

```c
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    printf("%d %d %d %d\n", atoi("42"), atoi("  -7"), atoi("12abc"), atoi("hello"));
    return 0;
}
```

Для `"hello"` получился ноль — как и для настоящего `"0"`. А число, которое не помещается в `int`, даёт неопределённое поведение. `atoi` годится, только если строка заведомо правильная.

## strtol: с проверкой

`strtol(s, &end, основание)` возвращает `long`, а в `end` записывает указатель на **первый непрочитанный** символ. По нему видно всё:

```c debug stdin="42 12abc hello -8"
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    char text[50];

    while (scanf("%49s", text) == 1) {
        char *end;
        long value = strtol(text, &end, 10);

        if (end == text)
            printf("%s: not a number\n", text);
        else if (*end != '\0')
            printf("%s: %ld, then \"%s\"\n", text, value, end);
        else
            printf("%s: %ld\n", text, value);
    }
    return 0;
}
```

- `end == text` — не прочитано ни одной цифры;
- `*end != '\0'` — после числа остались лишние символы;
- `end` — указатель, поэтому функция получает его **адрес**: `&end`.

### Слишком большое число

Если число не помещается в `long`, функция возвращает границу типа и записывает `ERANGE` в переменную `errno` из `<errno.h>`. Перед вызовом `errno` обнуляют:

```c stdin="2147483647 99999999999"
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(void)
{
    char text[50];

    while (scanf("%49s", text) == 1) {
        errno = 0;
        long value = strtol(text, NULL, 10);

        if (errno == ERANGE)
            printf("%s is out of range\n", text);
        else
            printf("%ld\n", value);
    }
    return 0;
}
```

Если `end` не нужен, передают `NULL`. Сколько это «слишком большое», зависит от платформы: на 64-разрядном Linux `long` вмещает и второе число.

### Другие системы счисления

Третий параметр — основание. Основание 0 определяет систему по приставке: `0x` — шестнадцатеричная, `0` — восьмеричная.

```c
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    printf("%ld %ld %ld\n", strtol("ff", NULL, 16), strtol("1011", NULL, 2), strtol("0x1A", NULL, 0));
    return 0;
}
```

Для вещественных чисел есть `strtod(s, &end)`, для беззнаковых — `strtoul`, для `long long` — `strtoll`.

## Готовая функция

Все проверки удобно собрать один раз:

```c stdin="15 -3 7x 99999999999 +20"
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
#include <errno.h>
#include <limits.h>

/* parse_int: convert the whole string; return false if it is not an int */
bool parse_int(const char *s, int *result)
{
    char *end;

    errno = 0;
    long value = strtol(s, &end, 10);
    if (end == s || *end != '\0' || errno == ERANGE || value < INT_MIN || value > INT_MAX) {
        return false;
    }
    *result = (int)value;
    return true;
}

int main(void)
{
    char text[50];
    int n;

    while (scanf("%49s", text) == 1) {
        if (parse_int(text, &n))
            printf("ok %d\n", n);
        else
            printf("bad \"%s\"\n", text);
    }
    return 0;
}
```

## sscanf: разбор по шаблону

`sscanf` удобна, когда в строке несколько значений в известном порядке:

```c
#include <stdio.h>

int main(void)
{
    const char *line = "2024-11-25 sensor=temp value=21.5";
    int y, m, d;
    char name[20];
    double value;

    int n = sscanf(line, "%d-%d-%d sensor=%19s value=%lf", &y, &m, &d, name, &value);
    printf("%d fields: %02d.%02d.%d %s %.1f\n", n, d, m, y, name, value);
    return 0;
}
```

Она возвращает число прочитанных полей. Лишнего в конце строки `sscanf` не замечает, а переполнение числа не проверяет.

## Число в строку

Обратное преобразование — `snprintf`:

```c
#include <stdio.h>

int main(void)
{
    char text[20];

    snprintf(text, sizeof text, "%05d", 42);
    printf("[%s]\n", text);
    snprintf(text, sizeof text, "%.2f kg", 3.14159);
    printf("[%s]\n", text);
    snprintf(text, sizeof text, "0x%04X", 2748);
    printf("[%s]\n", text);
    return 0;
}
```

> [!EMBEDDED]
> `printf` и `sscanf` с вещественными числами занимают десятки килобайт флеш-памяти. На маленьких микроконтроллерах пишут свои преобразования целых, а температуру хранят в десятых долях градуса и печатают как `%d.%d`.

```quiz
? Чему равно `'7' - '0'`?
= 7

? Что вернёт `atoi("abc")`?
= 0

? Что означает `end == s` после `strtol(s, &end, 10)`?
+ ни одной цифры не прочитано
- прочитана вся строка
- число слишком большое

? Чему равно `strtol("101", NULL, 2)`?
= 5

? Как записать число в строку безопасно?
+ `snprintf(s, sizeof s, "%d", n)`
- `s = n`
- `sprintf(s, "%d", n)`
> `sprintf` не проверяет размер массива.
```

## Практика

````task
id: sum-valid
title: Сумма правильных чисел
---
Прочитайте слова до конца ввода. Слова, которые целиком являются целыми числами (возможно, со знаком), складываются, остальные считаются неправильными. Напечатайте `sum 15, bad 2`. Числа помещаются в `int`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

bool parse_int(const char *s, int *result)
{
    return false;
}

int main(void)
{
    char word[50];
    int n, sum = 0, bad = 0;

    while (scanf("%49s", word) == 1) {
        if (parse_int(word, &n)) {
            sum += n;
        } else {
            bad++;
        }
    }
    printf("sum %d, bad %d\n", sum, bad);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

bool parse_int(const char *s, int *result)
{
    char *end;
    long value = strtol(s, &end, 10);

    if (end == s || *end != '\0') {
        return false;
    }
    *result = (int)value;
    return true;
}

int main(void)
{
    char word[50];
    int n, sum = 0, bad = 0;

    while (scanf("%49s", word) == 1) {
        if (parse_int(word, &n)) {
            sum += n;
        } else {
            bad++;
        }
    }
    printf("sum %d, bad %d\n", sum, bad);
    return 0;
}
---tests
stdin: 10 abc 5 7x
stdout:
sum 15, bad 2
===
stdin: -3 +3 - 0 1.5
stdout:
sum 0, bad 2
===
stdin: 100
stdout:
sum 100, bad 0
---hint
После `strtol` проверьте две вещи: прочитана хотя бы одна цифра и строка прочитана до конца.
````

````task
id: hex-bytes
title: Шестнадцатеричная строка
---
Напишите `int parse_hex(const char *s, unsigned char out[], int max)`: строка вида `1fA0` — пары шестнадцатеричных цифр. Функция записывает байты в `out` и возвращает их количество, а при ошибке (нечётная длина, посторонний символ, больше `max` байт) — −1. Программа печатает количество байт и их сумму по модулю 256.

Цифру удобно преобразовывать отдельной функцией.
---starter
#include <stdio.h>

#define MAX 16

int parse_hex(const char *s, unsigned char out[], int max)
{
    return -1;
}

int main(void)
{
    char text[100];
    unsigned char bytes[MAX];

    while (scanf("%99s", text) == 1) {
        int n = parse_hex(text, bytes, MAX);

        if (n < 0) {
            printf("error\n");
        } else {
            unsigned sum = 0;

            for (int i = 0; i < n; i++) {
                sum += bytes[i];
            }
            printf("%d bytes, sum %u\n", n, sum % 256);
        }
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX 16

/* hex_digit: the value of a hexadecimal digit, or -1 */
int hex_digit(char c)
{
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    if (c >= 'a' && c <= 'f') {
        return c - 'a' + 10;
    }
    if (c >= 'A' && c <= 'F') {
        return c - 'A' + 10;
    }
    return -1;
}

int parse_hex(const char *s, unsigned char out[], int max)
{
    int n = 0;

    while (*s != '\0') {
        int high = hex_digit(s[0]);
        int low = high >= 0 ? hex_digit(s[1]) : -1;     /* s[1] may be '\0' */

        if (low < 0 || n == max) {
            return -1;
        }
        out[n++] = (unsigned char)(high * 16 + low);
        s += 2;
    }
    return n;
}

int main(void)
{
    char text[100];
    unsigned char bytes[MAX];

    while (scanf("%99s", text) == 1) {
        int n = parse_hex(text, bytes, MAX);

        if (n < 0) {
            printf("error\n");
        } else {
            unsigned sum = 0;

            for (int i = 0; i < n; i++) {
                sum += bytes[i];
            }
            printf("%d bytes, sum %u\n", n, sum % 256);
        }
    }
    return 0;
}
---tests
stdin: 01ff 1fA0 00
stdout:
2 bytes, sum 0
2 bytes, sum 191
1 bytes, sum 0
===
stdin: abc xy 0g 000102030405060708090a0b0c0d0e0f 000102030405060708090a0b0c0d0e0f10
stdout:
error
error
error
16 bytes, sum 120
error
---hint
Берите символы парами. При нечётной длине второй символ последней пары — `'\0'`, и он не цифра.
````
