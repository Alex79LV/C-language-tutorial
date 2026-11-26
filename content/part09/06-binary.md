---
id: binary-files
title: Двоичные файлы
summary: Текстовый и двоичный файл, режимы rb и wb, fwrite и fread, запись структуры целиком и её опасности, побайтовая запись чисел, заголовок файла и контрольная сумма, шестнадцатеричный просмотр.
sources: Прата, гл. 13 («The Text Mode and the Binary Mode», «Binary I/O: fread() and fwrite()»); King, гл. 22.1 («Text Files versus Binary Files»), 22.6 («Block I/O»); Шилдт, гл. 9; Reek «Pointers on C», гл. 15
---

## Текст и двоичные данные

Число 1000000 можно записать двумя способами:

| | Текст | Двоичный вид (`int`, 4 байта) |
|---|---|---|
| байты | `31 30 30 30 30 30 30` | `40 42 0F 00` |
| размер | зависит от числа | всегда 4 |
| читает человек | да | нет |
| разбор при чтении | нужен | не нужен |
| найти N-е число | читать всё подряд | сразу: смещение N · 4 |

```c
#include <stdio.h>

int main(void)
{
    int x = 1000000;
    FILE *t = fopen("number.txt", "w");
    FILE *b = fopen("number.bin", "wb");

    if (t != NULL && b != NULL) {
        fprintf(t, "%d", x);
        fwrite(&x, sizeof x, 1, b);
    }
    if (t != NULL) {
        fclose(t);
    }
    if (b != NULL) {
        fclose(b);
    }
    return 0;
}
```

Посмотрите на байты обоих файлов. В `number.bin` младший байт стоит первым — так `int` лежит в памяти этого процессора.

## Буква b

В Windows текстовый поток **меняет данные**: `\n` записывается двумя байтами `0D 0A`, при чтении они снова становятся одним, а байт `1A` считается концом файла. Для текста это удобно, двоичный файл это испортит. Буква `b` (`"rb"`, `"wb"`, `"r+b"`) отключает преобразования. В Linux разницы нет, но букву ставят всегда.

> [!NOTE]
> В учебнике и «Browser VM», и gcc настроены так, что `\n` — всегда один байт, как в Linux. На своём компьютере в Windows вы увидите размер текстового файла на один байт больше за каждую строку.

## fwrite и fread

```c norun
size_t fwrite(const void *data, size_t size, size_t count, FILE *f);
size_t fread(void *data, size_t size, size_t count, FILE *f);
```

Обе функции работают с массивом из `count` элементов по `size` байтов и возвращают, сколько **элементов** записано или прочитано:

```c
#include <stdio.h>

#define ARRAY_SIZE(a) (sizeof(a) / sizeof((a)[0]))

int main(void)
{
    short out[] = { 1, 2, 300, -1 };
    short in[10];
    size_t n = 0;
    FILE *f = fopen("data.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    if (fwrite(out, sizeof out[0], ARRAY_SIZE(out), f) != ARRAY_SIZE(out)) {
        printf("write error\n");
    }
    fclose(f);

    f = fopen("data.bin", "rb");
    if (f == NULL) {
        return 1;
    }
    n = fread(in, sizeof in[0], ARRAY_SIZE(in), f);     /* asks for 10 */
    fclose(f);
    printf("%d numbers:", (int)n);
    for (size_t i = 0; i < n; i++) {
        printf(" %d", in[i]);
    }
    printf("\n");
    return 0;
}
```

Просили 10, прочитали 4: файл кончился. Это не ошибка — результат `fread` **всегда** сравнивают с тем, что нужно.

Файл удобно копировать блоками: `fread` в массив, `fwrite` ровно столько, сколько прочитано.

```c norun
unsigned char buf[4096];
size_t n;

while ((n = fread(buf, 1, sizeof buf, in)) > 0) {
    fwrite(buf, 1, n, out);
}
```

## Структура целиком

```c addr
#include <stdio.h>

typedef struct {
    char kind;
    int value;
    short flags;
} item_t;

int main(void)
{
    item_t a = { 'A', 1, 2 };
    FILE *f = fopen("item.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    fwrite(&a, sizeof a, 1, f);
    fclose(f);
    printf("%d bytes in the struct, %d in the members\n",
           (int)sizeof a, (int)(sizeof a.kind + sizeof a.value + sizeof a.flags));
    return 0;
}
```

Посмотрите на байты файла и сравните «Browser VM» с gcc: настоящая программа оставила в дырах между полями мусор, у машины там нули.

Быстро, но у такого файла есть недостатки:

- **дыры**: между полями есть неиспользуемые байты, и в них попадает мусор;
- **размеры**: на другом процессоре `int` и `long` могут быть другими;
- **порядок байтов**: на процессоре big-endian число прочитается иначе;
- **указатели** записывать бессмысленно: после перезапуска адрес ни на что не указывает.

Записывать структуру целиком можно во временный файл, который прочитает **та же самая** программа. Для всего остального — по полям.

## По байтам

Формат, не зависящий от процессора, задают явно: «число занимает 4 байта, младший первым». Записать его можно арифметикой:

```c
#include <stdio.h>

static void put_u32(unsigned long x, FILE *f)
{
    for (int i = 0; i < 4; i++) {
        fputc((int)(x % 256), f);           /* the low byte first */
        x /= 256;
    }
}

static int get_u32(unsigned long *x, FILE *f)
{
    unsigned long place = 1;

    *x = 0;
    for (int i = 0; i < 4; i++) {
        int c = fgetc(f);

        if (c == EOF) {
            return 0;
        }
        *x += (unsigned long)c * place;
        place *= 256;
    }
    return 1;
}

int main(void)
{
    unsigned long x;
    FILE *f = fopen("values.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    put_u32(1000000, f);
    put_u32(258, f);
    fclose(f);

    f = fopen("values.bin", "rb");
    if (f == NULL) {
        return 1;
    }
    while (get_u32(&x, f)) {
        printf("%lu\n", x);
    }
    fclose(f);
    return 0;
}
```

Остаток и деление на 256 — то же, что выделение байта битовыми операциями; о них — в части 10 и на вкладке Bits.

## Заголовок

Любой серьёзный двоичный формат начинается с **подписи**: по ней видно, что это тот самый файл. У PNG это `89 50 4E 47`, у ZIP — `50 4B`. Дальше идут версия, число записей, часто **контрольная сумма**: по ней замечают испорченный файл.

```c
#include <stdio.h>
#include <string.h>

static unsigned sum_of(const unsigned char *data, size_t n)
{
    unsigned sum = 0;

    for (size_t i = 0; i < n; i++) {
        sum = (sum + data[i]) % 256;
    }
    return sum;
}

int main(void)
{
    unsigned char data[5] = { 10, 20, 30, 250, 7 };
    char magic[4];
    unsigned char in[5];
    FILE *f = fopen("pack.bin", "wb");

    if (f == NULL) {
        return 1;
    }
    fwrite("PCK1", 1, 4, f);                /* the signature */
    fwrite(data, 1, sizeof data, f);
    fputc((int)sum_of(data, sizeof data), f);
    fclose(f);

    f = fopen("pack.bin", "rb");
    if (f == NULL) {
        return 1;
    }
    if (fread(magic, 1, 4, f) != 4 || memcmp(magic, "PCK1", 4) != 0) {
        printf("not a pack file\n");
    } else if (fread(in, 1, sizeof in, f) != sizeof in || fgetc(f) != (int)sum_of(in, sizeof in)) {
        printf("the file is damaged\n");
    } else {
        printf("ok, checksum %u\n", sum_of(in, sizeof in));
    }
    fclose(f);
    return 0;
}
```

Подпись — не строка: нулевого символа в конце нет, поэтому сравнивает её `memcmp`, а не `strcmp`.

> [!EMBEDDED]
> Точно так же устроены пакеты последовательного порта и образы прошивок: подпись, длина, данные, контрольная сумма. Вместо простой суммы чаще берут CRC — она замечает больше ошибок.

```quiz
? Сколько байтов займёт число 7, записанное `fwrite(&x, sizeof x, 1, f)`, если `x` — `int`?
= 4

? Что возвращает `fread`?
+ число прочитанных элементов
- число прочитанных байтов всегда
- 0 при успехе

? Зачем буква `b` в режиме?
+ чтобы Windows не преобразовывала `\n` и не искала байт 1A
- чтобы файл стал меньше
- чтобы разрешить `fwrite`

? Почему структуру лучше не записывать целиком?
+ в ней бывают дыры, а размеры и порядок байтов зависят от процессора
- `fwrite` не умеет структуры
- файл станет текстовым

? Чем сравнить 4-байтовую подпись файла?
+ `memcmp`
- `strcmp`
- `==`
```

## Практика

````task
id: hex-view
title: Шестнадцатеричный просмотр
---
Программа печатает файл (имя — аргумент) байтами: в строке смещение из четырёх шестнадцатеричных цифр, двоеточие, до 8 байтов по две цифры через пробел, выравнивание и символы в конце; непечатаемые заменяются точкой.

```
0000: 48 65 6C 6C 6F 0A        Hello.
```

Байты занимают 8 полей по 3 позиции (` 48`), потом два пробела и символы. Для пустого файла ничего не печатается.
---starter
#include <stdio.h>
#include <ctype.h>

int main(int argc, char *argv[])
{
    FILE *f;

    if (argc != 2 || (f = fopen(argv[1], "rb")) == NULL) {
        return 1;
    }

    fclose(f);
    return 0;
}
---file hello.txt
Hello
---file long.txt
0123456789	tab
~
---file empty.txt
---solution
#include <stdio.h>
#include <ctype.h>

#define ROW 8

int main(int argc, char *argv[])
{
    unsigned char row[ROW];
    size_t n;
    unsigned offset = 0;
    FILE *f;

    if (argc != 2 || (f = fopen(argv[1], "rb")) == NULL) {
        return 1;
    }
    while ((n = fread(row, 1, ROW, f)) > 0) {
        printf("%04X:", offset);
        for (size_t i = 0; i < ROW; i++) {
            if (i < n) {
                printf(" %02X", row[i]);
            } else {
                printf("   ");
            }
        }
        printf("  ");
        for (size_t i = 0; i < n; i++) {
            putchar(isprint(row[i]) ? row[i] : '.');
        }
        printf("\n");
        offset += (unsigned)n;
    }
    fclose(f);
    return 0;
}
---tests
args: hello.txt
stdout:
0000: 48 65 6C 6C 6F 0A        Hello.
===
args: long.txt
stdout:
0000: 30 31 32 33 34 35 36 37  01234567
0008: 38 39 09 74 61 62 0A 7E  89.tab.~
0010: 0A                       .
===
args: empty.txt
stdout:

---hint
`fread(row, 1, 8, f)` возвращает, сколько байтов в строке на самом деле. Вместо недостающих байтов печатайте три пробела.
````

````task
id: samples-binary
title: Измерения в двоичном файле
---
Программа читает со стандартного ввода измерения (целые от 0 до 65535) и записывает их в `samples.bin`: подпись `SMP1`, число измерений (2 байта, младший первым), сами измерения (по 2 байта, младший первым), контрольная сумма — сумма всех байтов измерений по модулю 256.

Затем она открывает файл снова, проверяет подпись, длину и сумму и печатает `N samples, max M` (для пустого набора `0 samples`) или `damaged`. Измерений не больше 100. Функции записи и чтения — отдельные; `main` готов.
---starter
#include <stdio.h>
#include <string.h>

#define MAX 100

int save(const char *name, const unsigned *a, int n)
{
    return 0;
}

/* Returns the number of samples or -1. */
int load(const char *name, unsigned *a, int max)
{
    return -1;
}

int main(void)
{
    unsigned a[MAX], b[MAX], max = 0;
    int n = 0, m;

    while (n < MAX && scanf("%u", &a[n]) == 1) {
        n++;
    }
    if (save("samples.bin", a, n) != 0) {
        printf("cannot save\n");
        return 1;
    }
    m = load("samples.bin", b, MAX);
    if (m != n) {
        printf("damaged\n");
        return 1;
    }
    for (int i = 0; i < m; i++) {
        if (a[i] != b[i]) {
            printf("damaged\n");
            return 1;
        }
        if (b[i] > max) {
            max = b[i];
        }
    }
    printf("%d samples", m);
    if (m > 0) {
        printf(", max %u", max);
    }
    printf("\n");

    FILE *f = fopen("samples.bin", "rb");       /* show the bytes */
    int c;
    while (f != NULL && (c = fgetc(f)) != EOF) {
        printf("%02X ", c);
    }
    printf("\n");
    if (f != NULL) {
        fclose(f);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX 100

static void put_u16(unsigned x, FILE *f)
{
    fputc((int)(x % 256), f);
    fputc((int)(x / 256 % 256), f);
}

static int get_u16(unsigned *x, FILE *f)
{
    int lo = fgetc(f), hi = fgetc(f);

    if (lo == EOF || hi == EOF) {
        return 0;
    }
    *x = (unsigned)lo + (unsigned)hi * 256;
    return 1;
}

static unsigned add_bytes(unsigned sum, unsigned x)
{
    return (sum + x % 256 + x / 256 % 256) % 256;
}

int save(const char *name, const unsigned *a, int n)
{
    unsigned sum = 0;
    FILE *f = fopen(name, "wb");

    if (f == NULL) {
        return -1;
    }
    fwrite("SMP1", 1, 4, f);
    put_u16((unsigned)n, f);
    for (int i = 0; i < n; i++) {
        put_u16(a[i], f);
        sum = add_bytes(sum, a[i]);
    }
    fputc((int)sum, f);
    return fclose(f);
}

/* Returns the number of samples or -1. */
int load(const char *name, unsigned *a, int max)
{
    char magic[4];
    unsigned n, sum = 0;
    int result = -1;
    FILE *f = fopen(name, "rb");

    if (f == NULL) {
        return -1;
    }
    if (fread(magic, 1, 4, f) != 4 || memcmp(magic, "SMP1", 4) != 0 || !get_u16(&n, f) || n > (unsigned)max) {
        goto done;
    }
    for (unsigned i = 0; i < n; i++) {
        if (!get_u16(&a[i], f)) {
            goto done;
        }
        sum = add_bytes(sum, a[i]);
    }
    if (fgetc(f) == (int)sum) {
        result = (int)n;
    }
done:
    fclose(f);
    return result;
}

int main(void)
{
    unsigned a[MAX], b[MAX], max = 0;
    int n = 0, m;

    while (n < MAX && scanf("%u", &a[n]) == 1) {
        n++;
    }
    if (save("samples.bin", a, n) != 0) {
        printf("cannot save\n");
        return 1;
    }
    m = load("samples.bin", b, MAX);
    if (m != n) {
        printf("damaged\n");
        return 1;
    }
    for (int i = 0; i < m; i++) {
        if (a[i] != b[i]) {
            printf("damaged\n");
            return 1;
        }
        if (b[i] > max) {
            max = b[i];
        }
    }
    printf("%d samples", m);
    if (m > 0) {
        printf(", max %u", max);
    }
    printf("\n");

    FILE *f = fopen("samples.bin", "rb");       /* show the bytes */
    int c;
    while (f != NULL && (c = fgetc(f)) != EOF) {
        printf("%02X ", c);
    }
    printf("\n");
    if (f != NULL) {
        fclose(f);
    }
    return 0;
}
---rules
require /\bfread\s*\(/ Подпись читается через `fread`.
require /\bmemcmp\s*\(/ Подпись сравнивается через `memcmp`.
---tests
stdin: 1 258 65535
stdout:
3 samples, max 65535
53 4D 50 31 03 00 01 00 02 01 FF FF 02 
===
stdin: 
stdout:
0 samples
53 4D 50 31 00 00 00 
===
stdin: 1000
stdout:
1 samples, max 1000
53 4D 50 31 01 00 E8 03 EB 
---hint
Сделайте `put_u16` и `get_u16`. Контрольная сумма не включает подпись и длину. Закрыть файл в `load` нужно на любом пути.
````
