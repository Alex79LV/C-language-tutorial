---
id: rev-1-3
title: От машинного кода к Си
summary: Как прочитать функцию без исходника — границы функции, пролог и кадр, аргументы [ebp+8] и локальные [ebp-4]; цикл и if по переходам назад и вперёд; порядок восстановления в четыре прохода и проверка результата; линейный дизассемблер и относительные переходы.
sources: Юричев Д. «Reverse Engineering для начинающих» (2020), разделы «Пролог и эпилог функций», «Доступ к переданным аргументам», «Условные переходы», «Циклы»; Касперски К., Язев Ю. «Фундаментальные основы хакерства» (2023), главы об условных операторах и циклах в двоичном коде; Dang B. и др. «Practical Reverse Engineering» (2014), гл. 1 «x86 and x64» (Walk-Through); Andriesse D. «Practical Binary Analysis» (2019), гл. 6 (Static Disassembly)
---

В треке «Ассемблер» мы шли от Си к командам: [выражения](#/l/asm-2-1), [функции](#/l/asm-2-2), [управление](#/l/asm-2-3). Теперь обратная дорога. Она труднее: компилятор выбросил имена, типы и комментарии. Но он работает по шаблонам, и шаблоны узнаются.

## Подопытная функция

Вот функция, собранная gcc 6.3 с `-O0`. Имён нет, есть только адрес начала. Левые колонки с адресом и байтами оставлены: они понадобятся.

```text
401489: 55                    push   ebp
40148a: 89 e5                 mov    ebp,esp
40148c: 83 ec 10              sub    esp,0x10
40148f: c7 45 f8 00 00 00 00  mov    DWORD PTR [ebp-0x8],0x0
401496: c7 45 fc 00 00 00 00  mov    DWORD PTR [ebp-0x4],0x0
40149d: eb 31                 jmp    4014d0
40149f: 8b 45 fc              mov    eax,DWORD PTR [ebp-0x4]
4014a2: 8d 14 c5 00 00 00 00  lea    edx,[eax*8+0x0]
4014a9: 8b 45 08              mov    eax,DWORD PTR [ebp+0x8]
4014ac: 01 d0                 add    eax,edx
4014ae: 8b 10                 mov    edx,DWORD PTR [eax]
4014b0: 8b 45 fc              mov    eax,DWORD PTR [ebp-0x4]
4014b3: 8d 0c c5 00 00 00 00  lea    ecx,[eax*8+0x0]
4014ba: 8b 45 08              mov    eax,DWORD PTR [ebp+0x8]
4014bd: 01 c8                 add    eax,ecx
4014bf: 0f b7 40 04           movzx  eax,WORD PTR [eax+0x4]
4014c3: 98                    cwde
4014c4: 39 c2                 cmp    edx,eax
4014c6: 7e 04                 jle    4014cc
4014c8: 83 45 f8 01           add    DWORD PTR [ebp-0x8],0x1
4014cc: 83 45 fc 01           add    DWORD PTR [ebp-0x4],0x1
4014d0: 8b 45 fc              mov    eax,DWORD PTR [ebp-0x4]
4014d3: 3b 45 0c              cmp    eax,DWORD PTR [ebp+0xc]
4014d6: 7c c7                 jl     40149f
4014d8: 8b 45 f8              mov    eax,DWORD PTR [ebp-0x8]
4014db: c9                    leave
4014dc: c3                    ret
```

Не читайте её строка за строкой сверху вниз: утонете. Идите **проходами**.

## Проход 1: кадр

`push ebp` / `mov ebp,esp` — пролог, `leave` / `ret` — эпилог. Это границы функции. Между ними выпишите все обращения через `ebp`:

| Обращение | Что это | Рабочее имя |
|---|---|---|
| `[ebp+0x8]` | первый аргумент | `arg1` |
| `[ebp+0xc]` | второй аргумент | `arg2` |
| `[ebp-0x4]` | локальная переменная | `v4` |
| `[ebp-0x8]` | локальная переменная | `v8` |

`[ebp+0]` — сохранённый `ebp`, `[ebp+4]` — адрес возврата, поэтому аргументы начинаются с `+8`. Возвращаемое значение — то, что лежит в `eax` перед выходом: здесь `v8`.

## Проход 2: переходы

Теперь смотрим только на переходы:

- `jmp 4014d0` вперёд, к проверке; `jl 40149f` **назад** — это цикл. Условие в конце, вход прыжком на него — почерк `for` и `while` у gcc без оптимизации;
- `jle 4014cc` **вперёд** через одну команду — это `if` без `else`.

Условие в коде **обратное** исходному: `jle` *перепрыгивает* тело, если «меньше или равно», значит, в исходнике стояло «больше».

```text
v8 = 0; v4 = 0;
while (v4 < arg2) {
    if (??? > ???)
        v8++;
    v4++;
}
return v8;
```

`v4` растёт на единицу и сравнивается с `arg2`: это счётчик `i` и длина `n`. `v8` — счётчик найденного.

## Проход 3: данные

Осталось понять, что сравнивается. `arg1 + i*8` — адрес, значит, `arg1` — указатель на элементы **по 8 байтов**. Из элемента читают:

- `[eax]` — `DWORD`, 4 байта по смещению 0;
- `[eax+4]` — `WORD`, 2 байта по смещению 4; `cwde` расширяет со знаком, значит, тип `short`.

Два поля разного размера внутри элемента — не массив, а **структура**. Использовано 6 байтов из 8; о последних двух функция ничего не сообщает: там может быть поле, которое она не читает, или заполнитель.

Знак виден и по переходам: `jl`, `jle`, `jg`, `jge` — сравнение **со знаком**, `jb`, `jbe`, `ja`, `jae` — **без знака**. Это надёжная подсказка о типе.

## Проход 4: имена и проверка

```c
#include <stdio.h>

struct item {
    int f0;
    short f4;
    char unknown[2];      /* never read by the function */
};

/* Counts elements with f0 > f4. */
static int count_over(const struct item *a, int n)
{
    int count = 0;
    for (int i = 0; i < n; i++) {
        if (a[i].f0 > a[i].f4)
            count++;
    }
    return count;
}

int main(void)
{
    struct item data[] = { { 620, 500, "" }, { -40, 300, "" }, { 300, 300, "" }, { 0, -1, "" } };
    printf("size %u, over %d\n", (unsigned)sizeof data[0], count_over(data, 4));
    return 0;
}
```

А вот что было в исходнике. Сравните:

```c norun
struct axis { int pos; short limit; char id; };

int over(struct axis *a, int n)
{
    int i, count = 0;
    for (i = 0; i < n; i++) {
        if (a[i].pos > a[i].limit)
            count++;
    }
    return count;
}
```

Логика восстановлена точно, а слова `pos` и `limit` — нет: их в файле не было. Было и третье поле `id`, которое эта функция не трогает. Имена даёт **контекст**: кто вызывает функцию, что печатается рядом, какие значения бывают в данных.

Проверка восстановленного кода — не «похоже», а сравнение:

1. скомпилировать своё тем же компилятором с тем же ключом и сравнить листинги;
2. подать обеим функциям одинаковые входы, в том числе граничные (равенство, ноль, минус), и сравнить ответы.

> [!TIP]
> Декомпилятор (Ghidra, IDA) делает первые проходы сам и сразу показывает подобие Си. Имена там будут `param_1` и `iVar2`, а структура — `*(short *)(param_1 + 4 + iVar2 * 8)`. Чтобы проверить такой вывод и дать ему смысл, нужно ровно то умение, которое мы сейчас тренируем.

## Как дизассемблер находит команды

Команды x86 разной длины: `55` — один байт, `c7 45 f8 00 00 00 00` — семь. **Линейный** дизассемблер, как `objdump`, идёт подряд: разобрал команду, прибавил её длину, взялся за следующую. Если между функциями лежат данные, он честно «разберёт» и их, получит бессмыслицу и может собьётся на несколько команд. **Рекурсивный** (Ghidra, IDA) идёт по переходам и вызовам и данные обычно обходит, зато может не найти функцию, которую вызывают только по указателю.

Переходы хранят не адрес, а **расстояние от конца команды**. Проверим `7e 04` по адресу `4014c6`: длина 2, конец — `4014c8`, плюс 4 — `4014cc`. А `7c c7` по адресу `4014d6`: `c7` со знаком — это −57, `4014d8 − 57 = 40149f`. Назад — цикл.

```c
#include <stdio.h>
#include <stdint.h>

/* Target of a two-byte jump: the distance is signed and counts from the end. */
static uint32_t target(uint32_t addr, uint8_t dist)
{
    return addr + 2u + (uint32_t)(int32_t)(int8_t)dist;
}

int main(void)
{
    printf("%x\n", (unsigned)target(0x4014c6, 0x04));
    printf("%x\n", (unsigned)target(0x4014d6, 0xc7));
    printf("%x\n", (unsigned)target(0x40149d, 0x31));
    return 0;
}
```

```quiz
? В функции с обычным прологом первый аргумент (32-битный cdecl) — это
+ [ebp+8]
- [ebp+4]
- [ebp-4]
- [ebp]

? После `cmp eax,5` стоит `jne`, который перепрыгивает тело. Какое условие было в `if`?
+ x == 5
- x != 5
- x > 5

? В коде условный переход на меньший адрес. Скорее всего, это
+ цикл
- if без else
- возврат из функции

? После сравнения стоит `ja`. Что это говорит о переменных?
+ сравнение без знака: типы `unsigned` или адреса
- это числа с плавающей точкой
- сравнение со знаком

? Команда `eb 10` лежит по адресу `401000`. Куда она переходит? (шестнадцатеричное число без 0x)
= 401012
```

## Упражнения

````task
id: rev-ex-1-5
title: Упражнение R1-5. Восстановите функцию
---
Функция `f` собрана gcc 6.3 с `-O0`. Восстановите её на Си: сигнатуру вы видите в заготовке, поведение должно совпадать на всех входах.

```text
 0: push   ebp
 1: mov    ebp,esp
 3: sub    esp,0x10
 6: mov    DWORD PTR [ebp-0x4],0x0
 d: mov    DWORD PTR [ebp-0x8],0x0
14: jmp    4c
16: mov    eax,DWORD PTR [ebp-0x8]
19: lea    edx,[eax*4+0x0]
20: mov    eax,DWORD PTR [ebp+0x8]
23: add    eax,edx
25: mov    eax,DWORD PTR [eax]
27: and    eax,0x1
2a: test   eax,eax
2c: je     44
2e: mov    eax,DWORD PTR [ebp-0x8]
31: lea    edx,[eax*4+0x0]
38: mov    eax,DWORD PTR [ebp+0x8]
3b: add    eax,edx
3d: mov    eax,DWORD PTR [eax]
3f: add    DWORD PTR [ebp-0x4],eax
42: jmp    48
44: sub    DWORD PTR [ebp-0x4],0x1
48: add    DWORD PTR [ebp-0x8],0x1
4c: mov    eax,DWORD PTR [ebp-0x8]
4f: cmp    eax,DWORD PTR [ebp+0xc]
52: jl     16
54: mov    eax,DWORD PTR [ebp-0x4]
57: leave
58: ret
```

Программа читает число элементов и элементы и печатает результат `f`.
---starter
#include <stdio.h>

/* TODO: restore the function from the listing */
static int f(const int *a, int n)
{
    (void)a;
    return n;
}

int main(void)
{
    int a[32], n;

    while (scanf("%d", &n) == 1 && n >= 0 && n <= 32) {
        for (int i = 0; i < n; i++) {
            if (scanf("%d", &a[i]) != 1)
                return 1;
        }
        printf("%d\n", f(a, n));
    }
    return 0;
}
---solution
#include <stdio.h>

/* Sums odd elements; every even element subtracts one. */
static int f(const int *a, int n)
{
    int s = 0;
    for (int i = 0; i < n; i++) {
        if (a[i] & 1)
            s += a[i];
        else
            s -= 1;
    }
    return s;
}

int main(void)
{
    int a[32], n;

    while (scanf("%d", &n) == 1 && n >= 0 && n <= 32) {
        for (int i = 0; i < n; i++) {
            if (scanf("%d", &a[i]) != 1)
                return 1;
        }
        printf("%d\n", f(a, n));
    }
    return 0;
}
---tests
stdin: 5 1 2 3 4 5\n1 7\n1 8\n0
stdout:
7
7
-1
0
===
stdin: 4 -1 -2 -3 0\n6 100 101 200 201 300 301\n3 -7 7 -8
stdout:
-6
600
-1
---hint
Два перехода вперёд: `je 44` пропускает первую ветку, `jmp 48` — вторую. Это `if` с `else`. `and eax,1` проверяет младший бит, и у отрицательных нечётных чисел он тоже равен 1.
````

````task
id: rev-ex-1-6
title: Упражнение R1-6. Маленький дизассемблер
---
Напишите линейный дизассемблер для нескольких команд x86. Вход: адрес первого байта и байты кода, все числа шестнадцатеричные. Команды:

| Байты | Печатать |
|---|---|
| `55` | `push ebp` |
| `89 e5` | `mov ebp,esp` |
| `c9` | `leave` |
| `c3` | `ret` |
| `90` | `nop` |
| `eb d8` | `jmp АДРЕС` (расстояние — 1 байт со знаком) |
| `74 d8`, `75 d8`, `7c d8`, `7e d8` | `je`, `jne`, `jl`, `jle` и адрес |
| `e8 d32` | `call АДРЕС` (расстояние — 4 байта, младший первым) |

Всё остальное, в том числе команда, которой не хватило байтов, — `db 0x..` на один байт, и разбор идёт со следующего.

Формат строки: `%x: ` и текст, адрес перехода — тоже `%x`. Расстояние отсчитывается от **конца** команды.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    static uint8_t code[128];
    unsigned base, v, size = 0, pos = 0;

    if (scanf("%x", &base) != 1)
        return 1;
    while (size < sizeof code && scanf("%x", &v) == 1)
        code[size++] = (uint8_t)v;

    while (pos < size) {
        printf("%x: ", base + pos);
        if (code[pos] == 0x55) {
            printf("push ebp\n");
            pos += 1;
        } else {
            /* TODO: other instructions */
            printf("db 0x%02x\n", (unsigned)code[pos]);
            pos += 1;
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

static uint8_t code[128];
static unsigned size;

/* Name of a two-byte jump, or a null pointer. */
static const char *short_jump(uint8_t op)
{
    switch (op) {
    case 0xEB: return "jmp";
    case 0x74: return "je";
    case 0x75: return "jne";
    case 0x7C: return "jl";
    case 0x7E: return "jle";
    default:   return NULL;
    }
}

/* Prints one instruction at pos and returns its length. */
static unsigned decode(unsigned pos, unsigned addr)
{
    unsigned left = size - pos;
    uint8_t op = code[pos];

    switch (op) {
    case 0x55: printf("push ebp\n"); return 1;
    case 0xC9: printf("leave\n");    return 1;
    case 0xC3: printf("ret\n");      return 1;
    case 0x90: printf("nop\n");      return 1;
    default: break;
    }
    if (op == 0x89 && left >= 2 && code[pos + 1] == 0xE5) {
        printf("mov ebp,esp\n");
        return 2;
    }
    if (short_jump(op) != NULL && left >= 2) {
        int dist = (int8_t)code[pos + 1];
        printf("%s %x\n", short_jump(op), addr + 2u + (unsigned)dist);
        return 2;
    }
    if (op == 0xE8 && left >= 5) {
        unsigned dist = code[pos + 1] | (unsigned)code[pos + 2] << 8 |
                        (unsigned)code[pos + 3] << 16 | (unsigned)code[pos + 4] << 24;
        printf("call %x\n", addr + 5u + dist);
        return 5;
    }
    printf("db 0x%02x\n", (unsigned)op);
    return 1;
}

int main(void)
{
    unsigned base, v, pos = 0;

    if (scanf("%x", &base) != 1)
        return 1;
    while (size < sizeof code && scanf("%x", &v) == 1)
        code[size++] = (uint8_t)v;

    while (pos < size) {
        printf("%x: ", base + pos);
        pos += decode(pos, base + pos);
    }
    return 0;
}
---tests
stdin: 401460 55 89 e5 eb 1e 75 d8 c9 c3
stdout:
401460: push ebp
401461: mov ebp,esp
401463: jmp 401483
401465: jne 40143f
401467: leave
401468: ret
===
stdin: 4014c5 e8 96 ff ff ff 85 c0 74 0e 90 90 e8 e6 25 00 00
stdout:
4014c5: call 401460
4014ca: db 0x85
4014cb: db 0xc0
4014cc: je 4014dc
4014ce: nop
4014cf: nop
4014d0: call 403abb
===
stdin: 1000 7e fe 7c 7f 89 e5 89 c1 eb
stdout:
1000: jle 1000
1002: jl 1083
1004: mov ebp,esp
1006: db 0x89
1007: db 0xc1
1008: db 0xeb
===
stdin: 2000 c3 e8 01 00 00
stdout:
2000: ret
2001: db 0xe8
2002: db 0x01
2003: db 0x00
2004: db 0x00
---hint
Байт расстояния приведите к `int8_t`: `0xd8` — это −40. Для `e8` соберите 32-битное беззнаковое число и сложите с адресом: переполнение беззнаковой суммы само даст переход назад. Перед чтением второго байта проверьте, что он есть.
````
