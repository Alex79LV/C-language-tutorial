---
id: rev-1-1
title: Первый взгляд на файл
summary: Что такое реверс-инжиниринг и когда он нужен, что можно исследовать; порядок первичного разбора — сигнатура, шестнадцатеричный дамп, строки, энтропия; учебная программа lock.exe.
sources: Юричев Д. «Reverse Engineering для начинающих» (2020), разделы «Идентификация исполняемых файлов», «Строки», «Информационная энтропия»; Andriesse D. «Practical Binary Analysis» (2019), гл. 5 «Basic Binary Analysis in Linux» (Resolving Identity Crises Using file, Viewing File Contents with xxd, Looking for Hints with strings); документация GNU binutils (strings, objdump)
---

**Реверс-инжиниринг** — восстановление того, как устроена вещь, по самой вещи. У программиста это почти всегда файл без исходника: прошивка старого контроллера, программа станка, производитель которого закрылся, формат данных без описания, собственная библиотека, исходник которой потерян. Цель — не «взломать», а **понять**: прочитать данные, найти причину аварии, написать совместимую замену.

> [!WARNING]
> Исследуйте своё или то, на что у вас есть разрешение владельца. Законы разных стран и лицензии программ относятся к разбору кода по-разному, поэтому перед работой с чужой программой прочитайте её лицензию. В этой части все опыты — на программах, которые мы сами написали и собрали. И всегда работайте с **копией** файла: оригинал не меняют.

## Подопытный

Маленькая программа `lock.c` сравнивает слово из командной строки с заданным. Мы собрали её как обычно, а потом сделаем вид, что исходника нет:

```text
$ gcc -std=c11 -O0 -s lock.c -o lock.exe
$ lock.exe test
Access denied
```

Ключ `-s` убирает из файла таблицу имён. Имён функций и переменных в нём больше нет — так выглядит почти любая программа, попавшая вам в руки. Узнать придётся всё: чем собрана программа, где в файле код, а где данные. Этим и займёмся.

## Сигнатура

Расширению файла верить нельзя: его меняют одним движением. Верят **содержимому**. Большинство форматов начинается с постоянных байтов — **сигнатуры** (magic number):

| Первые байты | Как текст | Что это |
|---|---|---|
| `4D 5A` | `MZ` | программа или DLL для Windows и DOS |
| `7F 45 4C 46` | `.ELF` | программа Linux, а также файл `.elf` от компилятора для микроконтроллера |
| `50 4B 03 04` | `PK..` | архив zip; `.docx`, `.xlsx`, `.jar`, `.apk` — тоже zip |
| `25 50 44 46` | `%PDF` | документ PDF |
| `89 50 4E 47` | `.PNG` | картинка PNG |
| `1F 8B` | `..` | сжатие gzip |
| `3A` | `:` | возможно, Intel HEX — прошивка текстом |

Чем короче сигнатура, тем слабее доказательство. Двоеточие в начале бывает у любого текста, а «сырой» образ прошивки (`.bin`) не имеет сигнатуры вовсе.

## Дамп

**Шестнадцатеричный дамп** показывает файл как есть: смещение, байты, те же байты как символы. Начало нашей программы:

```text
$ xxd -l 32 lock.exe
00000000: 4d5a 9000 0300 0000 0400 0000 ffff 0000  MZ..............
00000010: b800 0000 0000 0000 4000 0000 0000 0000  ........@.......
```

Непечатаемые байты в правой колонке заменены точкой. Написать такую утилиту — десяток строк:

```c
#include <stdio.h>

/* Prints size bytes, 16 per line: offset, hex, text. */
static void dump(const unsigned char *data, unsigned size)
{
    for (unsigned pos = 0; pos < size; pos += 16) {
        printf("%08x: ", pos);
        for (unsigned i = 0; i < 16; i++) {
            if (pos + i < size)
                printf("%02x ", data[pos + i]);
            else
                printf("   ");
        }
        for (unsigned i = 0; i < 16 && pos + i < size; i++) {
            unsigned char c = data[pos + i];
            putchar(c >= 0x20 && c <= 0x7E ? c : '.');
        }
        putchar('\n');
    }
}

int main(void)
{
    static const unsigned char file[] = {
        0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0xFF, 0xFF, 0x00, 0x00,
        'H', 'e', 'l', 'l', 'o', 0x0D, 0x0A
    };
    dump(file, sizeof file);
    return 0;
}
```

Границы `0x20` и `0x7E` — печатаемые символы ASCII. Тип `unsigned char` здесь обязателен: со знаковым `char` байт `0xFF` стал бы числом −1 и напечатался бы как `ffffffff`.

## Строки

Утилита `strings` ищет в файле цепочки печатаемых символов. Ключ `-n 8` — не короче восьми, `-t x` — показать смещение:

```text
$ strings -t x -n 8 lock.exe
     4d !This program cannot be run in DOS mode.
    1ee 0@.eh_fram
   1fa8 <}t	<,u@
   2286 </t&<\t"
   3400 libgcc_s_dw2-1.dll
   3413 __register_frame_info
   3429 __deregister_frame_info
   3441 libgcj-16.dll
   344f _Jv_RegisterClasses
   3464 Access granted
   3473 Access denied
   3488 Mingw runtime failure:
```

(вывод сокращён). За одну команду мы узнали очень много:

- `libgcc`, `Mingw runtime` — программу собрал gcc MinGW;
- `Access granted` и `Access denied` лежат рядом, по смещениям `0x3464` и `0x3473`. Место в коде, которое берёт эти адреса, и есть место, где принимается решение;
- строки вроде `<}t	<,u@` — мусор: случайно печатаемые байты машинного кода.

> [!TIP]
> Чего в выводе **нет**, тоже важно, но выводы делайте осторожно: обычный `strings` ищет только однобайтовые символы. Строки Windows в UTF-16 (`char` через ноль: `41 00 78 00`) он найдёт только с ключом `-e l`.

## Энтропия

**Энтропия** показывает, насколько байты похожи на случайные: 0 — все одинаковы, 8 бит на байт — все 256 значений встречаются поровну. Её считают по частотам: сумма `-p * log2(p)` по всем значениям байта.

```c
#include <stdio.h>
#include <math.h>

/* Shannon entropy of a buffer, bits per byte: 0.0 ... 8.0. */
static double entropy(const unsigned char *data, unsigned size)
{
    unsigned count[256] = { 0 };
    double h = 0.0;

    for (unsigned i = 0; i < size; i++)
        count[data[i]]++;
    for (int v = 0; v < 256; v++) {
        if (count[v] > 0) {
            double p = (double)count[v] / size;
            h -= p * log2(p);
        }
    }
    return h;
}

int main(void)
{
    unsigned char zeros[256] = { 0 }, two[256], all[256];

    for (int i = 0; i < 256; i++) {
        two[i] = (unsigned char)(i % 2 ? 0xFF : 0x00);
        all[i] = (unsigned char)i;
    }
    printf("zeros      %.2f\n", entropy(zeros, sizeof zeros) + 0.0);
    printf("two values %.2f\n", entropy(two, sizeof two));
    printf("all values %.2f\n", entropy(all, sizeof all));
    return 0;
}
```

Измерения на нашем файле:

| Что | Энтропия |
|---|---|
| исходный текст `lock.c` | 4.62 |
| данные со строками (`.rdata`) | 4.81 |
| машинный код x86 (`.text`) | 6.20 |
| тот же код, сжатый zlib | 7.97 |
| 4096 случайных байтов | 7.95 |

Отсюда правило: около 8 — данные **сжаты или зашифрованы**, и искать в них строки и команды бесполезно, сначала нужна распаковка. По одной энтропии сжатие от шифрования не отличить. На маленьких кусках число занижено: у 16 байтов оно не может быть больше 4.

## Порядок первичного разбора

1. Копия файла и её контрольная сумма: всегда видно, что исследуется тот самый файл.
2. Сигнатура: формат, а значит, готовый инструмент.
3. Строки: компилятор, версии, сообщения, имена файлов.
4. Энтропия по частям файла: где код, где данные, где упакованное.
5. Только теперь — структура файла и код.

Каждую догадку записывайте вместе с **доказательством**: «по `0x3464` текст успеха — видно в `strings`». Через неделю догадка без доказательства неотличима от факта.

```quiz
? Файл `report.pdf` начинается с байтов `50 4B 03 04`. Что это?
+ архив zip или формат на его основе, расширение неверное
- документ PDF
- программа Windows
- повреждённый файл

? Энтропия большого куска прошивки — 7.98. Что из этого следует?
+ данные сжаты или зашифрованы
- это машинный код
- это текст
- прошивка пустая

? Какой ключ gcc убирает из программы имена функций?
= -s

? Почему в функции дампа байты имеют тип `unsigned char`?
+ знаковый `char` превратит байты от `0x80` в отрицательные числа, и `%02x` напечатает `ffffff..`
- `char` занимает два байта
- `printf` не умеет печатать `char`

? `strings` не нашла в программе нужного текста. Что это значит?
+ только то, что его нет в виде обычного однобайтового текста
- такого текста в программе нет
- программа зашифрована
```

## Упражнения

````task
id: rev-ex-1-1
title: Упражнение R1-1. Что за файл
---
Программа читает файлы в виде шестнадцатеричных байтов: в каждой строке — число байтов и сами байты. Для каждого напечатайте формат по сигнатуре:

| Байты | Ответ |
|---|---|
| `4D 5A` | `exe` |
| `7F 45 4C 46` | `elf` |
| `50 4B 03 04` | `zip` |
| `25 50 44 46` | `pdf` |
| `1F 8B` | `gzip` |

Если сигнатура не подошла: все байты печатаемые (`0x20`…`0x7E`, а также `0x09`, `0x0A`, `0x0D`) — `text`, иначе `data`. Файл короче сигнатуры ей не соответствует. Файл без байтов — `empty`.

Чтение входа уже написано.
---starter
#include <stdio.h>
#include <string.h>

/* Returns the name of the file format. */
static const char *identify(const unsigned char *data, unsigned size)
{
    if (data[0] == 'M' && data[1] == 'Z')
        return "exe";
    return "data";
}

int main(void)
{
    unsigned size;

    while (scanf("%u", &size) == 1 && size <= 64) {
        unsigned char data[64] = { 0 };
        for (unsigned i = 0; i < size; i++) {
            unsigned v;
            if (scanf("%x", &v) != 1)
                return 1;
            data[i] = (unsigned char)v;
        }
        printf("%s\n", identify(data, size));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

struct magic {
    const char *name;
    unsigned size;
    unsigned char bytes[4];
};

static const struct magic table[] = {
    { "exe", 2, { 0x4D, 0x5A } },
    { "elf", 4, { 0x7F, 0x45, 0x4C, 0x46 } },
    { "zip", 4, { 0x50, 0x4B, 0x03, 0x04 } },
    { "pdf", 4, { 0x25, 0x50, 0x44, 0x46 } },
    { "gzip", 2, { 0x1F, 0x8B } },
};

/* Returns the name of the file format. */
static const char *identify(const unsigned char *data, unsigned size)
{
    if (size == 0)
        return "empty";
    for (unsigned i = 0; i < sizeof table / sizeof table[0]; i++) {
        if (size >= table[i].size && memcmp(data, table[i].bytes, table[i].size) == 0)
            return table[i].name;
    }
    for (unsigned i = 0; i < size; i++) {
        unsigned char c = data[i];
        int text = (c >= 0x20 && c <= 0x7E) || c == '\t' || c == '\n' || c == '\r';
        if (!text)
            return "data";
    }
    return "text";
}

int main(void)
{
    unsigned size;

    while (scanf("%u", &size) == 1 && size <= 64) {
        unsigned char data[64] = { 0 };
        for (unsigned i = 0; i < size; i++) {
            unsigned v;
            if (scanf("%x", &v) != 1)
                return 1;
            data[i] = (unsigned char)v;
        }
        printf("%s\n", identify(data, size));
    }
    return 0;
}
---tests
stdin: 4 4d 5a 90 00\n5 7f 45 4c 46 01\n4 50 4b 03 04\n6 25 50 44 46 2d 31\n3 1f 8b 08
stdout:
exe
elf
zip
pdf
gzip
===
stdin: 0\n1 4d\n3 50 4b 03\n2 50 4b\n4 48 69 0d 0a\n4 00 20 00 08\n1 7f\n2 09 7e
stdout:
empty
text
data
text
text
data
data
text
---hint
Соберите сигнатуры в таблицу: имя, длина, байты. Перед `memcmp` проверьте, что в файле не меньше байтов, чем в сигнатуре: `50 4B` — это просто текст `PK`.
````

````task
id: rev-ex-1-2
title: Упражнение R1-2. Своя утилита strings
---
Напишите поиск строк как у `strings -t x -n N`. Вход: наименьшая длина `N`, затем байты файла (шестнадцатеричные) до конца входа. Строка — цепочка подряд идущих печатаемых символов (`0x20`…`0x7E` и табуляция `0x09`) длиной не меньше `N`; завершающий ноль не требуется.

Для каждой строки напечатайте смещение её начала форматом `%7x`, пробел и текст. Если строк нет — `no strings`.

Заготовка теряет строку, которая доходит до самого конца файла.
---starter
#include <stdio.h>

#define MAX_SIZE 256

static int printable(unsigned char c)
{
    return (c >= 0x20 && c <= 0x7E) || c == '\t';
}

int main(void)
{
    static unsigned char data[MAX_SIZE];
    unsigned min_len, size = 0, v, start = 0;

    if (scanf("%u", &min_len) != 1)
        return 1;
    while (size < MAX_SIZE && scanf("%x", &v) == 1)
        data[size++] = (unsigned char)v;

    for (unsigned i = 0; i < size; i++) {
        if (!printable(data[i])) {
            if (i - start >= min_len)
                printf("%7x %.*s\n", start, (int)(i - start), (const char *)&data[start]);
            start = i + 1;
        }
    }
    return 0;
}
---solution
#include <stdio.h>

#define MAX_SIZE 256

static int printable(unsigned char c)
{
    return (c >= 0x20 && c <= 0x7E) || c == '\t';
}

int main(void)
{
    static unsigned char data[MAX_SIZE];
    unsigned min_len, size = 0, v, start = 0, found = 0;

    if (scanf("%u", &min_len) != 1)
        return 1;
    while (size < MAX_SIZE && scanf("%x", &v) == 1)
        data[size++] = (unsigned char)v;

    /* One step past the end closes a string that reaches the end of the file. */
    for (unsigned i = 0; i <= size; i++) {
        if (i == size || !printable(data[i])) {
            if (i > start && i - start >= min_len) {
                printf("%7x %.*s\n", start, (int)(i - start), (const char *)&data[start]);
                found++;
            }
            start = i + 1;
        }
    }
    if (found == 0)
        printf("no strings\n");
    return 0;
}
---tests
stdin: 4 00 01 41 78 69 73 00 4f 4b 00 ff 45 72 72 6f 72 00
stdout:
      2 Axis
      b Error
===
stdin: 3 90 90 45 4e 44
stdout:
      2 END
===
stdin: 4 41 42 43 00 44 45 46 00
stdout:
no strings
===
stdin: 2 41 00 42 00 43 00 58 3d 09 31 0a 7e 7e
stdout:
      6 X=	1
      b ~~
---hint
Пройдите на один шаг дальше последнего байта и считайте этот шаг концом строки. Проверяйте `i == size` раньше, чем обращаетесь к `data[i]`.
````
