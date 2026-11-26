---
id: kr-2-3
title: Инкремент, декремент и битовые операции
summary: Префиксные и постфиксные ++ и --, функции squeeze и strcat; операции над битами, маски и getbits. Разделы 2.8–2.9, упражнения 2-4…2-8.
sources: K&R 2nd ed., гл. 2.8–2.9; Керниган, Ритчи (2001), гл. 2.8–2.9; Bit Manipulation Cheat Sheet.pdf и C Microcontroller Bit Manipulations Explained.pdf (корень библиотеки)
---

## 2.8. Инкремент и декремент

`++n` увеличивает `n` **до** того, как значение используется, `n++` — **после**. Если значение не используется (`n++;` отдельной инструкцией), разницы нет. Применять `++` и `--` можно только к переменным: `(i + j)++` — ошибка.

Компактный стиль Си во многом держится на постфиксном `++`. Функция `squeeze` удаляет из строки все вхождения символа:

```c debug
#include <stdio.h>

/* squeeze: delete all c from s */
void squeeze(char s[], int c)
{
    int i, j;

    for (i = j = 0; s[i] != '\0'; i++)
        if (s[i] != c)
            s[j++] = s[i];
    s[j] = '\0';
}

int main(void)
{
    char text[] = "bananas";
    squeeze(text, 'a');
    printf("%s\n", text);
    return 0;
}
```

В отладчике видно, как работают два индекса. `i` пробегает всю строку, а `j` растёт, только когда символ сохраняется. Запись `s[j++] = s[i];` — это `s[j] = s[i]; j++;` в одной строке.

Ещё один пример — своя версия `strcat`, которая приписывает строку `t` в конец `s`:

```c
#include <stdio.h>

/* strcat_kr: concatenate t to end of s; s must be big enough */
void strcat_kr(char s[], const char t[])
{
    int i = 0, j = 0;

    while (s[i] != '\0')        /* find end of s */
        i++;
    while ((s[i++] = t[j++]) != '\0')   /* copy t */
        ;
}

int main(void)
{
    char buf[32] = "Kernighan";
    strcat_kr(buf, " & ");
    strcat_kr(buf, "Ritchie");
    printf("%s\n", buf);
    return 0;
}
```

Попробуйте уменьшить `buf` до `[16]`. Учебная машина остановит программу на выходе за границы массива, а настоящая программа молча испортит соседнюю память. Именно поэтому в книге написано «s must be big enough».

## 2.9. Битовые операции

Шесть операций работают с отдельными битами целых чисел (только целых, со знаком или без):

| Операция | Смысл | Типичное применение |
|---|---|---|
| `&` | И (бит = 1, если 1 в обоих) | **сбросить** биты маской, проверить бит |
| `\|` | ИЛИ (бит = 1, если 1 хотя бы в одном) | **установить** биты |
| `^` | исключающее ИЛИ (1, если биты разные) | **переключить** биты |
| `<<` | сдвиг влево (освободившиеся биты = 0) | умножение на 2ⁿ, построение масок |
| `>>` | сдвиг вправо | деление на 2ⁿ, извлечение битов |
| `~` | дополнение (все биты наоборот) | инвертирование маски |

Чтобы увидеть биты, напишем функцию печати в двоичном виде. Здесь `unsigned` используется намеренно: с ним сдвиги и маски определены строго.

```c
#include <stdio.h>

/* print the low 'width' bits of x, most significant first */
void print_bits(unsigned x, int width)
{
    for (int i = width - 1; i >= 0; i--)
        putchar((x >> i) & 1 ? '1' : '0');
    putchar('\n');
}

int main(void)
{
    unsigned a = 0xCA, b = 0x0F;    /* 11001010 and 00001111 */

    print_bits(a, 8);
    print_bits(b, 8);
    print_bits(a & b, 8);       /* clear the high nibble */
    print_bits(a | b, 8);       /* set the low nibble */
    print_bits(a ^ b, 8);       /* flip the low nibble */
    print_bits(a << 2, 10);
    print_bits(a >> 3, 8);
    print_bits(~a, 8);
    return 0;
}
```

- `x = x & ~077` сбрасывает шесть младших битов. Книга подчёркивает, что запись с `~077` **переносима**: она не зависит от размера `int`, в отличие от `x & 0177700`, которая предполагает 16-битные числа. Выражение `~077` компилятор вычисляет сам, поэтому оно ничего не стоит.
- Не путайте битовые `& |` с логическими `&& ||`. При `x = 1`, `y = 2` выражение `x & y` равно 0, а `x && y` равно 1.
- Сдвиг вправо **знакового** отрицательного числа зависит от реализации: слева могут вдвигаться и единицы (арифметический сдвиг), и нули. Для работы с битами берите `unsigned`.

### getbits

Функция из книги возвращает `n` битов `x`, начиная с позиции `p` (биты нумеруются справа, с нуля), выровненные вправо:

```c debug
#include <stdio.h>

/* getbits: get n bits from position p */
unsigned getbits(unsigned x, int p, int n)
{
    return (x >> (p + 1 - n)) & ~(~0u << n);
}

int main(void)
{
    unsigned x = 0xB6;          /* 1011 0110 */
    printf("%u\n", getbits(x, 4, 3));   /* bits 4..2: 101 = 5 */
    return 0;
}
```

Разберём выражение по частям:

1. `x >> (p + 1 - n)` сдвигает нужные биты к правому краю;
2. `~0u` — все единицы, `~0u << n` — единицы везде, кроме `n` младших битов, `~(~0u << n)` — **маска** из `n` единиц справа;
3. `&` с маской оставляет только `n` младших битов.

> [!EMBEDDED]
> Это хлеб насущный во встраиваемых системах. Регистры периферии — наборы битовых полей. `PORTB |= (1u << 5);` включает вывод 5, `PORTB &= ~(1u << 5);` выключает его, `PORTB ^= (1u << 5);` переключает, а `if (PINB & (1u << 2))` проверяет кнопку. В библиотеке есть шпаргалки `Bit Manipulation Cheat Sheet.pdf` и `C Microcontroller Bit Manipulations Explained.pdf`.

```quiz
? Чему равно `0x0F & 0x3C`?
+ `0x0C`
- `0x3F`
- `0x33`
> 00001111 & 00111100 = 00001100.

? Как установить бит 3 переменной `x`, не меняя остальные?
+ `x |= 1u << 3;`
- `x &= 1u << 3;`
- `x = 1u << 3;`
> ИЛИ с маской, в которой единица только в бите 3.

? Чему равно `1 & 2` и чему `1 && 2`?
- 0 и 0
+ 0 и 1
- 1 и 1
> 01 & 10 = 00. А `&&` смотрит только на «ноль или не ноль»: оба ненулевые, результат 1.

? Что напечатает этот код?
| int i = 5;
| int a = i++;
| int b = ++i;
| printf("%d %d %d", a, b, i);
= 5 7 7
> `a` получает старое значение 5, потом i = 6. `++i` сначала делает i = 7, затем b = 7.

? Что вернёт `getbits(0xFF, 7, 4)`?
= 15
> Биты 7..4 числа 11111111 — это 1111 = 15.
```

## Упражнения

````task
id: kr-ex-2-4
title: Упражнение 2-4. squeeze(s1, s2)
---
Напишите вариант `squeeze(s1, s2)`, который удаляет из `s1` **все** символы, встречающиеся в строке `s2`.

Программа читает две строки: первая — `s1`, вторая — `s2`. Печатает результат.

Ввод `hello, world` и `lo` → вывод `he, wrd`.
---starter
#include <stdio.h>
#include <string.h>

void squeeze2(char s1[], const char s2[])
{

}

int main(void)
{
    char s1[100], s2[100];

    if (fgets(s1, sizeof s1, stdin) == NULL || fgets(s2, sizeof s2, stdin) == NULL)
        return 1;
    s1[strcspn(s1, "\n")] = '\0';    /* remove the newline */
    s2[strcspn(s2, "\n")] = '\0';
    squeeze2(s1, s2);
    printf("%s\n", s1);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

void squeeze2(char s1[], const char s2[])
{
    int i, j, k;

    for (i = j = 0; s1[i] != '\0'; i++) {
        for (k = 0; s2[k] != '\0' && s2[k] != s1[i]; k++)
            ;
        if (s2[k] == '\0')      /* s1[i] not found in s2 */
            s1[j++] = s1[i];
    }
    s1[j] = '\0';
}

int main(void)
{
    char s1[100], s2[100];

    if (fgets(s1, sizeof s1, stdin) == NULL || fgets(s2, sizeof s2, stdin) == NULL)
        return 1;
    s1[strcspn(s1, "\n")] = '\0';    /* remove the newline */
    s2[strcspn(s2, "\n")] = '\0';
    squeeze2(s1, s2);
    printf("%s\n", s1);
    return 0;
}
---tests
stdin: hello, world\nlo
stdout:
he, wrd
===
stdin: The C Programming Language\naeiou
stdout:
Th C Prgrmmng Lngg
===
stdin: unchanged\nxyz
stdout:
unchanged
---hint
Возьмите `squeeze` из раздела 2.8. Вместо сравнения `s[i] != c` проверьте внутренним циклом, встречается ли `s1[i]` в `s2`.
````

````task
id: kr-ex-2-5
title: Упражнение 2-5. any(s1, s2)
---
Напишите функцию `any(s1, s2)`, которая возвращает **индекс** первого символа в `s1`, совпадающего с любым символом из `s2`, или −1, если такого нет. (Стандартная функция `strpbrk` делает то же, но возвращает указатель.)

Ввод — две строки; вывод — результат `any`.

Ввод `hello, world` и `wo` → `4` (буква `o` в слове hello).
---starter
#include <stdio.h>
#include <string.h>

int any(const char s1[], const char s2[])
{

}

int main(void)
{
    char s1[100], s2[100];

    if (fgets(s1, sizeof s1, stdin) == NULL || fgets(s2, sizeof s2, stdin) == NULL)
        return 1;
    s1[strcspn(s1, "\n")] = '\0';
    s2[strcspn(s2, "\n")] = '\0';
    printf("%d\n", any(s1, s2));
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int any(const char s1[], const char s2[])
{
    for (int i = 0; s1[i] != '\0'; i++)
        for (int k = 0; s2[k] != '\0'; k++)
            if (s1[i] == s2[k])
                return i;
    return -1;
}

int main(void)
{
    char s1[100], s2[100];

    if (fgets(s1, sizeof s1, stdin) == NULL || fgets(s2, sizeof s2, stdin) == NULL)
        return 1;
    s1[strcspn(s1, "\n")] = '\0';
    s2[strcspn(s2, "\n")] = '\0';
    printf("%d\n", any(s1, s2));
    return 0;
}
---tests
stdin: hello, world\nwo
stdout:
4
===
stdin: abcdef\nxyz
stdout:
-1
===
stdin: abcdef\nfa
stdout:
0
---hint
Два вложенных цикла: внешний по `s1`, внутренний по `s2`. Как только символы совпали — `return i`.
````

````task
id: kr-ex-2-6
title: Упражнение 2-6. setbits
---
Напишите функцию `setbits(x, p, n, y)`, которая возвращает `x`, в котором `n` битов, начиная с позиции `p`, заменены на `n` **младших** битов `y`. Остальные биты `x` не меняются. Биты нумеруются как в `getbits`: справа, с нуля; позиция `p` — старший из `n` битов.

Программа читает четвёрки чисел `x p n y` и печатает результат в шестнадцатеричном виде (`%#x`).

Пример: `x = 0xFF` (11111111), `p = 4`, `n = 3`, `y = 0` → биты 4..2 обнуляются: 11100011 = `0xe3`.
---starter
#include <stdio.h>

unsigned setbits(unsigned x, int p, int n, unsigned y)
{

}

int main(void)
{
    unsigned x, y;
    int p, n;

    while (scanf("%x %d %d %x", &x, &p, &n, &y) == 4)
        printf("%#x\n", setbits(x, p, n, y));
    return 0;
}
---solution
#include <stdio.h>

unsigned setbits(unsigned x, int p, int n, unsigned y)
{
    unsigned mask = ~(~0u << n) << (p + 1 - n);     /* n ones at p..p-n+1 */
    return (x & ~mask) | ((y << (p + 1 - n)) & mask);
}

int main(void)
{
    unsigned x, y;
    int p, n;

    while (scanf("%x %d %d %x", &x, &p, &n, &y) == 4)
        printf("%#x\n", setbits(x, p, n, y));
    return 0;
}
---tests
stdin: ff 4 3 0\n0 7 4 f\n12345678 15 8 ab\naaaa 3 4 5
stdout:
0xe3
0xf0
0x1234ab78
0xaaa5
---hint
Постройте маску из `n` единиц на нужном месте: `~(~0u << n) << (p + 1 - n)`.
---hint
Результат: биты `x` вне маски — `x & ~mask`, плюс сдвинутые биты `y` внутри маски — `(y << (p + 1 - n)) & mask`. Соедините их через `|`.
````

````task
id: kr-ex-2-7
title: Упражнение 2-7. invert
---
Напишите функцию `invert(x, p, n)`, которая возвращает `x`, в котором `n` битов, начиная с позиции `p`, **инвертированы** (1 → 0, 0 → 1). Остальные биты не меняются.

Ввод — тройки `x p n` (`x` в шестнадцатеричном виде), вывод — результат через `%#x`.

`x = 0xF0, p = 5, n = 4` → `0xcc`.
---starter
#include <stdio.h>

unsigned invert(unsigned x, int p, int n)
{

}

int main(void)
{
    unsigned x;
    int p, n;

    while (scanf("%x %d %d", &x, &p, &n) == 3)
        printf("%#x\n", invert(x, p, n));
    return 0;
}
---solution
#include <stdio.h>

unsigned invert(unsigned x, int p, int n)
{
    return x ^ (~(~0u << n) << (p + 1 - n));
}

int main(void)
{
    unsigned x;
    int p, n;

    while (scanf("%x %d %d", &x, &p, &n) == 3)
        printf("%#x\n", invert(x, p, n));
    return 0;
}
---tests
stdin: f0 5 4\n0 7 8\nff 0 1\n12345678 31 8
stdout:
0xcc
0xff
0xfe
0xed345678
---hint
Исключающее ИЛИ с единицей переворачивает бит, с нулём — оставляет. Значит, нужна маска из `n` единиц на позициях `p…p-n+1`.
---hint
Считайте, что `n` меньше разрядности `unsigned`: для 32-битного числа сдвиг `~0u << 32` — неопределённое поведение.
````

````task
id: kr-ex-2-8
title: Упражнение 2-8. rightrot
---
Напишите функцию `rightrot(x, n)`, которая возвращает `x`, **циклически** сдвинутый вправо на `n` позиций: биты, вышедшие справа, возвращаются слева.

Не предполагайте, что `unsigned` занимает 32 бита: вычислите разрядность в программе (например, через `sizeof(unsigned) * CHAR_BIT` из `<limits.h>`). `n` может быть больше разрядности.

Ввод — пары `x n`, вывод — `%#x`. На нашей платформе `rightrot(0x1, 1)` = `0x80000000`.
---starter
#include <stdio.h>
#include <limits.h>

unsigned rightrot(unsigned x, int n)
{

}

int main(void)
{
    unsigned x;
    int n;

    while (scanf("%x %d", &x, &n) == 2)
        printf("%#x\n", rightrot(x, n));
    return 0;
}
---solution
#include <stdio.h>
#include <limits.h>

unsigned rightrot(unsigned x, int n)
{
    int bits = (int)(sizeof(unsigned) * CHAR_BIT);

    n %= bits;
    if (n == 0)
        return x;
    return (x >> n) | (x << (bits - n));
}

int main(void)
{
    unsigned x;
    int n;

    while (scanf("%x %d", &x, &n) == 2)
        printf("%#x\n", rightrot(x, n));
    return 0;
}
---tests
stdin: 1 1\n12345678 8\nf0 4\nabcd 32\nabcd 36
stdout:
0x80000000
0x78123456
0xf
0xabcd
0xd0000abc
---hint
Правые `n` битов после сдвига `x >> n` теряются. Достаньте их сдвигом `x << (bits - n)` и соедините через `|`.
---hint
Случай `n` кратно разрядности нужно обработать отдельно: сдвиг на `bits` позиций или больше — неопределённое поведение.
````
