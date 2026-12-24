---
id: rev-1-2
title: Исполняемый файл изнутри
summary: Устройство программы Windows (PE) по байтам — заголовок MZ и e_lfanew, сигнатура PE, таблица секций; .text, .rdata, .data, .bss, .idata; файловое смещение, RVA и виртуальный адрес и перевод между ними; таблица импорта; как безопасно разбирать чужой заголовок.
sources: Andriesse D. «Practical Binary Analysis» (2019), гл. 3 «The PE Format» (The MS-DOS Header and MS-DOS Stub; The PE Signature, File Header, and Optional Header; The Section Header Table); Юричев Д. «Reverse Engineering для начинающих» (2020), раздел «Win32 PE»; Бирюков А. «Реверсивный инжиниринг приложений под Windows» (2024), гл. «Забираемся в чужие EXE’шники»; документация Microsoft «PE Format»
---

Программа на диске — не просто поток команд. Впереди лежат заголовки: по ним Windows узнаёт, какие куски файла загрузить, по каким адресам и откуда начать. Нам они отвечают на первый вопрос реверса: **где код, а где данные**.

## Заголовки по порядку

Формат программ Windows называется **PE** (Portable Executable). В начале файла:

```text
offset 0x00   'MZ'            the old DOS header, 64 bytes
offset 0x3C   e_lfanew        32 bits: where the PE header is
...           DOS stub        "This program cannot be run in DOS mode."
e_lfanew      'PE\0\0'        the signature, 4 bytes
         +4   file header     20 bytes: machine, number of sections, ...
        +24   optional header its size is in the file header
              section table   40 bytes for every section
```

Кусок дампа `lock.exe`. По смещению `0x3C` лежит `80 00 00 00`, то есть `0x80`: там и начинается PE.

```text
00000030: 0000 0000 0000 0000 0000 0000 8000 0000  ................
...
00000080: 5045 0000 4c01 ....                      PE..L...
```

После `PE\0\0` идут два байта `4C 01` — это `0x014C`, код процессора: 32-битный x86. У 64-битной программы здесь `0x8664`. Все числа в PE записаны **младшим байтом вперёд** ([Порядок байтов, упаковка и контрольные суммы](#/l/bits-2-3)).

> [!NOTE]
> «Optional header» обязателен для программы, несмотря на имя. Необязательный он только для объектных файлов.

## Секции

Файл разделён на **секции**. Их показывает `objdump -h` (строки с флагами опущены):

```text
$ objdump -h lock.exe
Idx Name          Size      VMA       LMA       File off  Algn
  0 .text         00002c04  00401000  00401000  00000400  2**4
  1 .data         0000001c  00404000  00404000  00003200  2**2
  2 .rdata        000002f0  00405000  00405000  00003400  2**2
  3 .eh_fram      000009c4  00406000  00406000  00003800  2**2
  4 .bss          00000070  00407000  00407000  00000000  2**2
  5 .idata        000005bc  00408000  00408000  00004200  2**2
  6 .CRT          00000018  00409000  00409000  00004800  2**2
  7 .tls          00000020  0040a000  0040a000  00004a00  2**2
```

| Секция | Что в ней |
|---|---|
| `.text` | машинный код |
| `.rdata` | константы: строковые литералы, таблицы `const`, таблицы переходов `switch` |
| `.data` | глобальные переменные с начальным значением |
| `.bss` | глобальные переменные, равные нулю: в файле места не занимают, поэтому смещение 0 |
| `.idata` | импорт: какие функции и из каких DLL нужны |

Имя секции — всего 8 байтов, и нуля в конце у восьмисимвольного имени нет: `.eh_frame` обрезалось до `.eh_fram`. Печатать такое поле можно только с ограничением: `%.8s`. Кроме того, имя ни к чему не обязывает: назвать секцию с кодом `.data` ничто не мешает, поэтому смотрят ещё и на флаги (код, запись, исполнение).

## Три адреса одного байта

Один и тот же байт имеет три «адреса», и путаница между ними — самая частая ошибка новичка:

- **смещение в файле** (file offset) — его показывают `xxd` и `strings`;
- **RVA** — смещение от начала программы в памяти;
- **виртуальный адрес** (VA) — RVA плюс базовый адрес загрузки (ImageBase). Его показывают дизассемблер и отладчик.

У нашей программы ImageBase равен `0x400000`. Строка `Access granted` найдена по смещению `0x3464`. Это внутри `.rdata`, которая занимает в файле место с `0x3400`, а в памяти — с `0x405000`:

```text
VA = section VA + (file offset - section file offset)
   = 0x405000   + (0x3464      - 0x3400)              = 0x405064
```

Теперь известно, что искать в коде: число `0x405064`. Обратный перевод нужен, когда байт найден в дизассемблере, а исправить его надо в файле.

```c
#include <stdio.h>

struct section {
    const char *name;
    unsigned va, size, file_off;
};

static const struct section sections[] = {
    { ".text",  0x401000, 0x2C04, 0x0400 },
    { ".data",  0x404000, 0x001C, 0x3200 },
    { ".rdata", 0x405000, 0x02F0, 0x3400 },
};

/* Prints the virtual address of a file offset. */
static void to_va(unsigned off)
{
    for (unsigned i = 0; i < sizeof sections / sizeof sections[0]; i++) {
        const struct section *s = &sections[i];
        if (off >= s->file_off && off - s->file_off < s->size) {
            printf("file 0x%04X -> %-6s VA 0x%06X\n", off, s->name, s->va + (off - s->file_off));
            return;
        }
    }
    printf("file 0x%04X -> not in a section\n", off);
}

int main(void)
{
    to_va(0x3464);
    to_va(0x3473);
    to_va(0x0400);
    to_va(0x0100);
    return 0;
}
```

Сравнение записано как `off - s->file_off < s->size`, а не `off < s->file_off + s->size`. Сумма двух чисел из чужого файла может переполниться и стать маленькой, а разность после проверки `off >= file_off` безопасна.

> [!NOTE]
> Многие современные программы собраны с ASLR: Windows загружает их каждый раз по новому адресу. Адреса в отладчике и в дизассемблере тогда отличаются на одну и ту же разницу, а RVA совпадают. Наш `lock.exe` собран старым gcc без перемещений и всегда лежит с `0x400000`.

## Импорт

Программа не содержит кода `puts` или `CreateFile`: он в DLL. Список нужных функций лежит в таблице импорта:

```text
$ objdump -p lock.exe
        DLL Name: KERNEL32.dll
        vma:  Hint/Ord Member-Name Bound-To
        8200      207  DeleteCriticalSection
        8218      236  EnterCriticalSection
        8230      279  ExitProcess
        ...
```

Импорт часто рассказывает о программе больше, чем строки. `CreateFile` с именем `COM3` — обмен по последовательному порту, `RegOpenKeyEx` — настройки в реестре, `connect` и `send` — сеть. Если же импорт почти пуст, а энтропия секций близка к 8, программа, вероятно, упакована и распакует себя при запуске.

## Чужой заголовок — недоверенный ввод

Программа, которая разбирает файл, читает числа, написанные неизвестно кем. `e_lfanew` может указывать за конец файла, число секций — равняться 65535. Поэтому каждое чтение проверяет границы, а число собирают из байтов, а не приводят указатель к `struct`: так нет проблем ни с выравниванием, ни с заполнителями, ни с порядком байтов.

```c
#include <stdio.h>

/* Reads a 32-bit little-endian number. Returns 0 when it does not fit in the file. */
static int read_u32(const unsigned char *file, unsigned size, unsigned off, unsigned *out)
{
    if (size < 4 || off > size - 4)
        return 0;
    *out = file[off] | (unsigned)file[off + 1] << 8 |
           (unsigned)file[off + 2] << 16 | (unsigned)file[off + 3] << 24;
    return 1;
}

int main(void)
{
    static const unsigned char file[] = { 0x80, 0x00, 0x00, 0x00, 'P', 'E', 0, 0 };
    unsigned offsets[] = { 0, 4, 5, 0xFFFFFFFF }, v;

    for (int i = 0; i < 4; i++) {
        if (read_u32(file, sizeof file, offsets[i], &v))
            printf("offset %u: 0x%08X\n", offsets[i], v);
        else
            printf("offset %u: outside the file\n", offsets[i]);
    }
    return 0;
}
```

> [!EMBEDDED]
> Файл `.elf` от компилятора для микроконтроллера устроен по тому же принципу: заголовок, таблица секций, у каждой адрес и место в файле. Смотрят его теми же командами `arm-none-eabi-objdump -h` и `-d`. А в «сыром» `.bin` заголовков нет: адрес загрузки надо знать из даташита или вычислить по таблице векторов ([таблица векторов Cortex-M](#/l/emb-7-1)).

```quiz
? По какому смещению в файле PE лежит число, указывающее на заголовок `PE\0\0`?
= 0x3C

? Секция `.rdata`: VA `0x405000`, смещение в файле `0x3400`. Какой виртуальный адрес у байта со смещением `0x3473`?
= 0x405073

? Почему у `.bss` нет места в файле?
+ там одни нули: достаточно записать размер, память обнулит загрузчик
- туда нельзя писать
- эта секция есть только в Linux

? Отладчик показывает адрес команды `0x401497`, а `xxd` — смещения. Что нужно, чтобы найти команду в файле?
+ таблица секций: VA и смещение секции `.text`
- только размер файла
- таблица импорта

? Почему поле имени секции нельзя печатать через `%s`?
+ у имени из 8 символов нет нуля в конце
- в нём могут быть заглавные буквы
- оно записано старшим байтом вперёд
```

## Упражнения

````task
id: rev-ex-1-3
title: Упражнение R1-3. Адрес и смещение
---
Программа получает таблицу секций и запросы. Первая строка — ImageBase (шестнадцатеричный) и число секций `n` (до 16). Затем `n` строк: имя, RVA, размер в памяти, смещение в файле, размер в файле — все числа шестнадцатеричные. Затем запросы до конца входа:

- `va X` — напечатать `<имя> file 0x…`. Если адрес в секции есть, а в файле этого байта нет (он за размером в файле), — `<имя> not in file`;
- `file X` — напечатать `<имя> va 0x…`. Байт за размером в памяти — это выравнивание секции, а не её содержимое.

Если адрес ни в одну секцию не попал — `no section`. Числа печатайте форматом `0x%X`. Адрес меньше ImageBase — тоже `no section`.
---starter
#include <stdio.h>
#include <string.h>

struct section {
    char name[9];
    unsigned rva, vsize, off, fsize;
};

int main(void)
{
    struct section s[16];
    unsigned base, n, x;
    char cmd[8];

    if (scanf("%x %u", &base, &n) != 2 || n > 16)
        return 1;
    for (unsigned i = 0; i < n; i++) {
        if (scanf("%8s %x %x %x %x", s[i].name, &s[i].rva, &s[i].vsize, &s[i].off, &s[i].fsize) != 5)
            return 1;
    }
    while (scanf("%7s %x", cmd, &x) == 2) {
        /* TODO: find the section and convert the address */
        printf("no section\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

struct section {
    char name[9];
    unsigned rva, vsize, off, fsize;
};

static void from_va(const struct section *s, unsigned n, unsigned base, unsigned va)
{
    for (unsigned i = 0; va >= base && i < n; i++) {
        unsigned rva = va - base;
        if (rva >= s[i].rva && rva - s[i].rva < s[i].vsize) {
            unsigned delta = rva - s[i].rva;
            if (delta < s[i].fsize)
                printf("%s file 0x%X\n", s[i].name, s[i].off + delta);
            else
                printf("%s not in file\n", s[i].name);
            return;
        }
    }
    printf("no section\n");
}

static void from_file(const struct section *s, unsigned n, unsigned base, unsigned off)
{
    for (unsigned i = 0; i < n; i++) {
        unsigned delta = off - s[i].off;
        if (off >= s[i].off && delta < s[i].fsize && delta < s[i].vsize) {
            printf("%s va 0x%X\n", s[i].name, base + s[i].rva + delta);
            return;
        }
    }
    printf("no section\n");
}

int main(void)
{
    struct section s[16];
    unsigned base, n, x;
    char cmd[8];

    if (scanf("%x %u", &base, &n) != 2 || n > 16)
        return 1;
    for (unsigned i = 0; i < n; i++) {
        if (scanf("%8s %x %x %x %x", s[i].name, &s[i].rva, &s[i].vsize, &s[i].off, &s[i].fsize) != 5)
            return 1;
    }
    while (scanf("%7s %x", cmd, &x) == 2) {
        if (strcmp(cmd, "va") == 0)
            from_va(s, n, base, x);
        else
            from_file(s, n, base, x);
    }
    return 0;
}
---tests
stdin: 400000 4\n.text 1000 2c04 400 2e00\n.data 4000 1c 3200 200\n.rdata 5000 2f0 3400 400\n.bss 7000 70 0 0\nfile 3464\nva 405073\nva 4014cc\nva 407010\nfile 100
stdout:
.rdata va 0x405064
.rdata file 0x3473
.text file 0x8CC
.bss not in file
no section
===
stdin: 400000 2\n.text 1000 2c04 400 2e00\n.data 4000 1c 3200 200\nfile 3003\nfile 3004\nfile 3200\nva 403c04\nva 403c03\nva 1000\nva 404000
stdout:
.text va 0x403C03
no section
.data va 0x404000
no section
.text file 0x3003
no section
.data file 0x3200
===
stdin: 10000000 1\n.data 2000 3000 600 200\nva 100021ff\nva 10002200\nva 10004fff\nva 10005000\nfile 7ff\nfile 800
stdout:
.data file 0x7FF
.data not in file
.data not in file
no section
.data va 0x100021FF
no section
---hint
Сначала проверьте, что адрес не меньше начала секции, потом сравните **разность** с размером. У `va` две проверки: размер в памяти решает, наша ли секция, а размер в файле — есть ли этот байт на диске.
````

````task
id: rev-ex-1-4
title: Упражнение R1-4. Разбор заголовка PE
---
Прочитайте начало программы Windows и напечатайте процессор и таблицу секций. Вход — байты файла (шестнадцатеричные), не больше 512. Раскладка:

- `0`: `MZ`; `0x3C`: 32-битное смещение заголовка PE (обозначим его `p`);
- `p`: `PE\0\0`; `p+4`: процессор, 16 битов (`0x14C` — `x86`, `0x8664` — `x64`, другое — `machine 0x…`);
- `p+6`: число секций, 16 битов; `p+20`: размер optional header, 16 битов;
- таблица секций начинается с `p + 24 + размер optional header`, запись — 40 байтов: имя (8 байтов), `+8` размер в памяти, `+12` RVA, `+16` размер в файле, `+20` смещение в файле (по 32 бита).

Вывод: процессор, затем для каждой секции `имя rva 0x… size 0x… file 0x…` (size — размер в памяти). Ошибки: нет `MZ` — `not an exe`; нет `PE\0\0` или его место за концом файла — `not a PE`; запись секции не помещается в файл — `truncated` и конец.

В тестах файлы укорочены: optional header маленький, а заголовок PE стоит сразу за `0x40`.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_SIZE 512

static unsigned char file[MAX_SIZE];
static unsigned size;

int main(void)
{
    unsigned v;

    while (size < MAX_SIZE && scanf("%x", &v) == 1)
        file[size++] = (unsigned char)v;
    if (file[0] != 'M' || file[1] != 'Z') {
        printf("not an exe\n");
        return 0;
    }
    /* TODO: find the PE header, print the machine and the sections */
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_SIZE 512

static unsigned char file[MAX_SIZE];
static unsigned size;

/* Is there room for count bytes at off? */
static int fits(unsigned off, unsigned count)
{
    return count <= size && off <= size - count;
}

static unsigned u16(unsigned off)
{
    return file[off] | (unsigned)file[off + 1] << 8;
}

static unsigned u32(unsigned off)
{
    return u16(off) | u16(off + 2) << 16;
}

int main(void)
{
    unsigned v;

    while (size < MAX_SIZE && scanf("%x", &v) == 1)
        file[size++] = (unsigned char)v;
    if (!fits(0, 2) || file[0] != 'M' || file[1] != 'Z') {
        printf("not an exe\n");
        return 0;
    }
    unsigned pe = fits(0x3C, 4) ? u32(0x3C) : MAX_SIZE;
    if (!fits(pe, 24) || memcmp(&file[pe], "PE\0\0", 4) != 0) {
        printf("not a PE\n");
        return 0;
    }
    unsigned machine = u16(pe + 4), count = u16(pe + 6);
    if (machine == 0x14C)
        printf("x86\n");
    else if (machine == 0x8664)
        printf("x64\n");
    else
        printf("machine 0x%X\n", machine);

    unsigned entry = pe + 24 + u16(pe + 20);
    for (unsigned i = 0; i < count; i++, entry += 40) {
        if (!fits(entry, 40)) {
            printf("truncated\n");
            break;
        }
        printf("%.8s rva 0x%X size 0x%X file 0x%X\n", (const char *)&file[entry],
               u32(entry + 12), u32(entry + 8), u32(entry + 20));
    }
    return 0;
}
---tests
stdin: 4d 5a 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 40 00 00 00 50 45 00 00 4c 01 02 00 00 00 00 00 00 00 00 00 00 00 00 00 04 00 07 01 0b 01 02 1c 2e 74 65 78 74 00 00 00 04 2c 00 00 00 10 00 00 00 2e 00 00 00 04 00 00 00 00 00 00 00 00 00 00 00 00 00 00 60 00 50 60 2e 65 68 5f 66 72 61 6d c4 09 00 00 00 60 00 00 00 0a 00 00 00 38 00 00 00 00 00 00 00 00 00 00 00 00 00 00 40 00 30 40
stdout:
x86
.text rva 0x1000 size 0x2C04 file 0x400
.eh_fram rva 0x6000 size 0x9C4 file 0x3800
===
stdin: 4d 5a 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 40 00 00 00 50 45 00 00 64 86 02 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 22 00 2e 64 61 74 61 00 00 00 10 00 00 00 00 30 00 00 00 02 00 00 00 1a 00 00 00 00 00 00 00 00 00 00 00 00 00 00 40 00 00 c0 2e 62 73 73
stdout:
x64
.data rva 0x3000 size 0x10 file 0x1A00
truncated
===
stdin: 4d 5a 90 00
stdout:
not a PE
===
stdin: 7f 45 4c 46 01
stdout:
not an exe
===
stdin: 4d 5a 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 f0 ff ff ff 50 45 00 00
stdout:
not a PE
---hint
Напишите `fits(off, count)`: помещается ли `count` байтов с места `off`. Сравнивайте `off <= size - count`, а не `off + count <= size`: у `0xFFFFFFF0` сумма переполнится. Имя секции печатайте через `%.8s`.
````
