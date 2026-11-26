---
id: ptr-3-2
title: void * и приведение указателей
summary: Указатель без типа, неявные преобразования в void * и обратно, обобщённые функции с memcpy, просмотр байтов объекта через unsigned char *, порядок байтов, правило строгого псевдонима (strict aliasing).
sources: Mailund «Pointers in C Programming» (2021), гл. 4 «Pointers and Types» («Casting Between Pointers of Different Types», «Void Pointers») и гл. 10; James «Deep C Dives», Dive 3 «Type Casting» и Dive 7 «Into the Void»; Reek «Pointers on C», гл. 6.2; Seacord «Effective C», 2nd ed., гл. 2
---

## Указатель на «что угодно»

`void *` — указатель без типа объекта: просто адрес. Любой указатель на объект неявно преобразуется в `void *` и обратно, без приведения. Поэтому `malloc` возвращает `void *`, а `memcpy` и `qsort` принимают `void *`.

Разыменовать `void *` нельзя (неизвестно, сколько байт читать), и адресная арифметика с ним в стандартном Си запрещена (gcc разрешает её как расширение, считая шаг равным 1). Чтобы работать с данными, `void *` преобразуют обратно в указатель на конкретный тип:

```c
#include <stdio.h>

void print_value(const void *p, char type)
{
    switch (type) {
    case 'i': printf("int %d\n", *(const int *)p); break;
    case 'd': printf("double %g\n", *(const double *)p); break;
    case 's': printf("string %s\n", (const char *)p); break;
    }
}

int main(void)
{
    int i = 42;
    double d = 2.75;

    print_value(&i, 'i');
    print_value(&d, 'd');
    print_value("text", 's');
    return 0;
}
```

Тип теряется при преобразовании в `void *`, и восстановить правильный тип — ответственность программиста. Компилятор не заметит, если `&i` передать с меткой `'d'`.

## Обобщённые функции

Стандартный способ написать функцию «для любого типа» — работать с объектами как с **последовательностью байтов** известного размера. Так устроены `memcpy`, `memcmp`, `qsort`, `bsearch`. Например, обобщённый обмен:

```c debug
#include <stdio.h>
#include <string.h>

/* swap_any: exchange two objects of size bytes each */
void swap_any(void *a, void *b, size_t size)
{
    unsigned char tmp[64];          /* enough for the objects in this example */
    if (size > sizeof tmp)
        return;
    memcpy(tmp, a, size);
    memcpy(a, b, size);
    memcpy(b, tmp, size);
}

struct point { int x, y; };

int main(void)
{
    int i = 1, j = 2;
    double d = 1.5, e = -3.0;
    struct point p = {1, 2}, q = {30, 40};

    swap_any(&i, &j, sizeof i);
    swap_any(&d, &e, sizeof d);
    swap_any(&p, &q, sizeof p);
    printf("%d %d | %g %g | (%d,%d) (%d,%d)\n", i, j, d, e, p.x, p.y, q.x, q.y);
    return 0;
}
```

Чтобы двигаться по массиву неизвестного типа, указатель приводят к `char *` или `unsigned char *` и сдвигают на `i * size` байт. Так `qsort` добирается до `i`-го элемента: `(char *)base + i * size`.

## Байты объекта

Любой объект можно рассматривать как массив `unsigned char`. Это разрешено стандартом явно, и это единственный переносимый способ увидеть внутреннее представление:

```c debug
#include <stdio.h>

void dump(const char *name, const void *obj, size_t size)
{
    const unsigned char *b = obj;

    printf("%-8s", name);
    for (size_t i = 0; i < size; i++)
        printf(" %02X", b[i]);
    printf("\n");
}

int main(void)
{
    int i = 0x12345678;
    short s = -2;
    float f = 1.0f;
    char str[] = "Hi!";

    dump("int", &i, sizeof i);
    dump("short", &s, sizeof s);
    dump("float", &f, sizeof f);
    dump("char[]", str, sizeof str);
    return 0;
}
```

`0x12345678` хранится как `78 56 34 12`: младший байт лежит по младшему адресу. Это **little-endian** — порядок байтов процессоров x86 и большинства ARM. В сетевых протоколах принят обратный порядок, **big-endian**. Подробно о порядке байтов — в треке «Биты».

## Строгий псевдоним (strict aliasing)

Хочется прочитать `float` как `unsigned int` через приведение указателя:

```c norun
float f = 1.0f;
unsigned u = *(unsigned *)&f;       /* undefined behavior! */
```

Это **нарушает правило строгого псевдонима**: к объекту можно обращаться только через его собственный тип (с точностью до `signed`/`unsigned` и квалификаторов) или через символьный тип. Оптимизатор gcc при `-O2` полагается на это правило и может выдать неожиданный код. Правильные способы:

- `memcpy(&u, &f, sizeof u);` — компилятор превращает его в одну инструкцию;
- `union` с полями `float` и `unsigned` — в Си (в отличие от C++) так делать разрешено;
- просмотр через `unsigned char *`, как в `dump`.

> [!EMBEDDED]
> Во встраиваемом коде приведение целого числа к указателю — обычное дело: `(volatile uint32_t *)0x40021018` — это адрес регистра периферии. Стандарт называет такое преобразование «определяемым реализацией», и компиляторы для микроконтроллеров его поддерживают. А вот разбирать принятый пакет приведением `(struct header *)buffer` опасно: выравнивание, заполнители и псевдонимы. Безопаснее собирать поля из байтов.

```quiz
? Можно ли разыменовать `void *p`?
+ нет, сначала нужно привести к указателю на конкретный тип
- да, получится `int`
- да, получится `char`

? Нужен ли явный `(int *)` в `int *a = malloc(10 * sizeof *a);` в Си?
+ нет, `void *` неявно преобразуется в любой указатель на объект
- да, иначе ошибка компиляции
> В C++ приведение нужно, в Си нет. Многие стандарты советуют его не писать: оно может скрыть забытый `#include <stdlib.h>`.

? В каком порядке лежат байты `int x = 0x0A0B0C0D` на little-endian машине?
+ `0D 0C 0B 0A`
- `0A 0B 0C 0D`
- `0B 0A 0D 0C`

? Какой способ прочитать биты `float` как `uint32_t` корректен?
+ `memcpy(&u, &f, sizeof u)`
- `u = *(uint32_t *)&f`
- `u = (uint32_t)f`
> `(uint32_t)f` преобразует значение (1.0 станет 1), а не биты.
```

## Упражнения

````task
id: ptr-ex-3-3
title: Упражнение P3-3. Обобщённый разворот массива
---
Напишите `void reverse_any(void *base, size_t n, size_t size)`, которая переворачивает массив из `n` элементов по `size` байт любого типа. Меняйте элементы местами побайтно, без вспомогательного буфера.

Проверочная программа переворачивает массивы `int`, `double` и структур.
---starter
#include <stdio.h>

void reverse_any(void *base, size_t n, size_t size)
{

}

struct item { char name[8]; int qty; };

int main(void)
{
    int a[] = {1, 2, 3, 4, 5};
    double d[] = {0.5, 1.5, 2.5, 3.5};
    struct item s[] = {{"apple", 3}, {"pear", 7}, {"plum", 1}};

    reverse_any(a, 5, sizeof a[0]);
    reverse_any(d, 4, sizeof d[0]);
    reverse_any(s, 3, sizeof s[0]);
    for (int i = 0; i < 5; i++) printf("%d ", a[i]);
    printf("\n");
    for (int i = 0; i < 4; i++) printf("%.1f ", d[i]);
    printf("\n");
    for (int i = 0; i < 3; i++) printf("%s:%d ", s[i].name, s[i].qty);
    printf("\n");
    reverse_any(a, 0, sizeof a[0]);     /* must not crash */
    return 0;
}
---solution
#include <stdio.h>

void reverse_any(void *base, size_t n, size_t size)
{
    unsigned char *lo = base;
    unsigned char *hi;

    if (n < 2)
        return;
    hi = lo + (n - 1) * size;
    while (lo < hi) {
        for (size_t k = 0; k < size; k++) {     /* swap two elements byte by byte */
            unsigned char t = lo[k];
            lo[k] = hi[k];
            hi[k] = t;
        }
        lo += size;
        hi -= size;
    }
}

struct item { char name[8]; int qty; };

int main(void)
{
    int a[] = {1, 2, 3, 4, 5};
    double d[] = {0.5, 1.5, 2.5, 3.5};
    struct item s[] = {{"apple", 3}, {"pear", 7}, {"plum", 1}};

    reverse_any(a, 5, sizeof a[0]);
    reverse_any(d, 4, sizeof d[0]);
    reverse_any(s, 3, sizeof s[0]);
    for (int i = 0; i < 5; i++) printf("%d ", a[i]);
    printf("\n");
    for (int i = 0; i < 4; i++) printf("%.1f ", d[i]);
    printf("\n");
    for (int i = 0; i < 3; i++) printf("%s:%d ", s[i].name, s[i].qty);
    printf("\n");
    reverse_any(a, 0, sizeof a[0]);     /* must not crash */
    return 0;
}
---tests
stdout:
5 4 3 2 1
3.5 2.5 1.5 0.5
plum:1 pear:7 apple:3
---hint
Приведите `base` к `unsigned char *`. Указатель на последний элемент — `lo + (n - 1) * size`. Осторожно с `n == 0`: `n - 1` для `size_t` даёт огромное число.
````

````task
id: ptr-ex-3-4
title: Упражнение P3-4. Шестнадцатеричный дамп
---
Напишите `void hexdump(const void *data, size_t n)` в стиле утилиты `hexdump -C`. По 8 байт в строке: смещение (4 шестнадцатеричные цифры), байты через пробел и в конце символы в `|...|`, где непечатаемые (`isprint` ложно) заменены точкой. Последняя строка может быть короче. Байты неполной строки дополняются пробелами, чтобы `|` стоял в той же колонке.

Программа выводит дамп строки, которую прочитала из ввода, вместе с её `'\0'`, а затем дамп `int` со значением 258.
---starter
#include <stdio.h>
#include <ctype.h>
#include <string.h>

void hexdump(const void *data, size_t n)
{

}

int main(void)
{
    char line[100];
    int x = 258;

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    line[strcspn(line, "\n")] = '\0';
    hexdump(line, strlen(line) + 1);
    hexdump(&x, sizeof x);
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>
#include <string.h>

void hexdump(const void *data, size_t n)
{
    const unsigned char *b = data;

    for (size_t off = 0; off < n; off += 8) {
        printf("%04zx ", off);
        for (size_t i = off; i < off + 8; i++) {
            if (i < n)
                printf(" %02x", b[i]);
            else
                printf("   ");
        }
        printf("  |");
        for (size_t i = off; i < off + 8 && i < n; i++)
            putchar(isprint(b[i]) ? b[i] : '.');
        printf("|\n");
    }
}

int main(void)
{
    char line[100];
    int x = 258;

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    line[strcspn(line, "\n")] = '\0';
    hexdump(line, strlen(line) + 1);
    hexdump(&x, sizeof x);
    return 0;
}
---tests
stdin: Hello, C!
stdout:
0000  48 65 6c 6c 6f 2c 20 43  |Hello, C|
0008  21 00                    |!.|
0000  02 01 00 00              |....|
===
stdin: pointer
stdout:
0000  70 6f 69 6e 74 65 72 00  |pointer.|
0000  02 01 00 00              |....|
---hint
Формат строки: `printf("%04zx ", off)`, затем для каждой из 8 позиций либо `" %02x"`, либо три пробела, затем `"  |"`, символы и `"|\n"`.
````
