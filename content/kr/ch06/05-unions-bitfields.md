---
id: kr-6-5
title: Объединения и битовые поля
summary: union — одна область памяти для значений разных типов, таблица символов с тегом типа. Флаги через маски и через битовые поля, зависимость их размещения от компилятора, регистры микроконтроллера. Разделы 6.8–6.9.
sources: K&R 2nd ed., гл. 6.8–6.9; Керниган, Ритчи (2001), гл. 6.8–6.9; Barr Group «Embedded C Coding Standard», правила о битовых полях; «Design Patterns for Embedded Systems in C» (библиотека)
---

## 6.8. Объединения

**Объединение** (`union`) — переменная, которая в разные моменты хранит значения **разных типов**, причём в **одной и той же** памяти. Синтаксис как у структуры:

```c norun
union u_tag {
    int ival;
    float fval;
    char *sval;
} u;
```

Объединение достаточно велико, чтобы вместить самое большое из полей. Все поля начинаются с **одного адреса**. Программист сам следит, что в объединении лежит сейчас: читать нужно то поле, которое записали последним.

Книга приводит пример — таблицу символов компилятора. Константа может быть `int`, `float` или строкой. Хранить её удобно в одной ячейке, а тип помечать отдельным **тегом**:

```c debug
#include <stdio.h>

enum { INT, FLOAT, STRING };

struct symbol {
    const char *name;
    int utype;              /* what is stored in u right now */
    union {
        int ival;
        float fval;
        const char *sval;
    } u;
};

void print_symbol(const struct symbol *s)
{
    printf("%-6s = ", s->name);
    switch (s->utype) {
    case INT:    printf("%d\n", s->u.ival); break;
    case FLOAT:  printf("%g\n", s->u.fval); break;
    case STRING: printf("\"%s\"\n", s->u.sval); break;
    default:     printf("bad type %d\n", s->utype); break;
    }
}

int main(void)
{
    struct symbol table[3];

    table[0].name = "count"; table[0].utype = INT;    table[0].u.ival = 42;
    table[1].name = "pi";    table[1].utype = FLOAT;  table[1].u.fval = 3.14159f;
    table[2].name = "msg";   table[2].utype = STRING; table[2].u.sval = "hello";

    for (int i = 0; i < 3; i++)
        print_symbol(&table[i]);
    printf("sizeof union = %zu, sizeof struct symbol = %zu\n", sizeof table[0].u, sizeof table[0]);
    return 0;
}
```

В отладчике раскройте `table[0].u`: у полей `.ival`, `.fval` и `.sval` **один и тот же адрес**. Когда записано целое 42, `.fval` показывает бессмысленное вещественное число, а `.sval` — «указатель» 0x0000002A. Это те же 4 байта, прочитанные как другой тип.

- К полям обращаются так же, как в структуре: `u.ival`, `p->u.fval`.
- Объединение можно инициализировать только значением **первого** поля (C99 позволяет указать поле: `{ .fval = 1.5f }`).
- Такая пара «тег + объединение» называется **размеченным объединением** (*tagged union*). Это стандартный способ хранить «значение одного из нескольких типов». Так устроены, например, значения в интерпретаторах Python и Lua.

### Объединение как взгляд на байты

Объединения часто используют, чтобы посмотреть на представление значения в памяти. Например, на биты числа `float`:

```c
#include <stdio.h>
#include <stdint.h>

union float_bits {
    float f;
    uint32_t u;
    uint8_t bytes[4];
};

int main(void)
{
    union float_bits v;
    v.f = -1.5f;
    printf("bits: %08x\n", (unsigned)v.u);
    printf("sign %u, exponent %u, fraction %06x\n",
           (unsigned)(v.u >> 31), (unsigned)((v.u >> 23) & 0xFF), (unsigned)(v.u & 0x7FFFFF));
    printf("bytes in memory: %02x %02x %02x %02x\n", v.bytes[0], v.bytes[1], v.bytes[2], v.bytes[3]);
    return 0;
}
```

Число −1,5 в формате IEEE 754: знак 1, порядок 127 (то есть 2⁰), дробная часть 0,5 — старший бит мантиссы. А байты в памяти идут «задом наперёд»: младший байт первым (little-endian).

> [!NOTE]
> Чтение не того поля, которое записали последним, книга называет результатом, зависящим от реализации. C99 и C11 явно разрешают так «переинтерпретировать» байты через объединение. В C++ это неопределённое поведение, там используют `memcpy`.

## 6.9. Битовые поля

Когда память на счету, несколько однобитовых **флагов** упаковывают в одно целое. Классический способ — **маски**:

```c norun
#define KEYWORD  01     /* bit 0 */
#define EXTERNAL 02     /* bit 1 */
#define STATIC   04     /* bit 2 */
/* or: enum { KEYWORD = 01, EXTERNAL = 02, STATIC = 04 }; */

flags |= EXTERNAL | STATIC;             /* turn bits on */
flags &= ~(EXTERNAL | STATIC);          /* turn them off */
if ((flags & (EXTERNAL | STATIC)) == 0) /* both are off */
```

Си предлагает и другой способ — **битовые поля**: поля структуры заданной ширины в битах.

```c debug
#include <stdio.h>

struct flags {
    unsigned int is_keyword : 1;
    unsigned int is_extern  : 1;
    unsigned int is_static  : 1;
    unsigned int level      : 3;    /* 0..7 */
};

int main(void)
{
    struct flags f = {0};

    f.is_extern = f.is_static = 1;
    f.level = 5;
    printf("%u %u %u %u\n", f.is_keyword, f.is_extern, f.is_static, f.level);
    f.level = 9;                    /* only 3 bits: 9 = 1001 keeps 001 */
    printf("level = %u, sizeof = %zu\n", f.level, sizeof f);
    return 0;
}
```

Включите **bytes** в отладчике: вся структура — одна 4-байтовая ячейка. После присваиваний её младший байт равен `0x2E`: бит 1 (`is_extern`), бит 2 (`is_static`) и биты 3–5 (`level` = 5). Поля в отладчике подписаны с шириной, например `unsigned int : 3`.

Правила книги:

- Поле объявляется с типом `unsigned int`, `int` или (с C99) `_Bool`. Знаковость простого `int` в битовом поле зависит от реализации, поэтому пишите `unsigned`.
- Обращение такое же, как к обычному полю: `f.level = 5`. Компилятор сам сгенерирует сдвиги и маски.
- Поле без имени (`unsigned : 4;`) — пропуск битов. Поле нулевой ширины (`unsigned : 0;`) переносит следующее поле в новую ячейку.
- **У битового поля нет адреса**: `&f.level` — ошибка. Значит, его нельзя прочитать через `scanf("%u", &f.level)`.
- Почти всё в их размещении **зависит от реализации**: идут ли поля справа налево или слева направо, может ли поле пересекать границу ячейки, какого размера ячейка.

### Размещение зависит от компилятора

Последний пункт не теоретический. Вот одна и та же программа:

```c
#include <stdio.h>

struct s1 { unsigned char c; unsigned x : 4; };
struct s2 { char c; unsigned short s : 3; unsigned x : 5; };

int main(void)
{
    printf("%zu %zu\n", sizeof(struct s1), sizeof(struct s2));
    return 0;
}
```

Учебная машина и gcc под Windows (MinGW) печатают `8 8`. gcc под Linux печатает `4 4`. MinGW по умолчанию раскладывает битовые поля по правилам компилятора Microsoft (`-mms-bitfields`): поле другого типа начинает новую ячейку своего размера. Структура с битовыми полями, записанная в файл на одной системе, может не прочитаться на другой.

> [!EMBEDDED]
> Битовые поля выглядят идеальными для регистров: `struct { unsigned enable : 1; unsigned mode : 2; unsigned : 5; unsigned prescaler : 8; } TIMER_CR;`. Многие производители так и описывают регистры в заголовках (например, Microchip для PIC). Но из-за зависимости от компилятора стандарт Barr Group запрещает битовые поля для доступа к железу. Кроме того, запись в битовое поле — это чтение всего регистра, изменение и запись обратно (*read-modify-write*). Для регистров с побочными эффектами чтения это опасно. Переносимый способ — маски и сдвиги на `volatile uint32_t`, как в CMSIS: `TIM2->CR1 |= TIM_CR1_CEN;`.

```quiz
? Какой размер у `union { char c; int i; double d; }`?
+ 8 — размер самого большого поля
- 13 — сумма размеров
- 1 — размер первого поля
> Все поля лежат по одному адресу, места должно хватить самому большому.

? Что напечатает этот код?
| struct { unsigned v : 2; } b;
| b.v = 7;
| printf("%u", b.v);
= 3
> 7 = 111₂. В двух битах помещается 11₂ = 3.

? Почему `scanf("%u", &f.level)` не работает, если `level` — битовое поле?
+ у битового поля нет адреса
- `scanf` не знает ширину поля
- нужно писать `%b`
> Битовое поле занимает часть байта, а адреса есть только у целых байтов.

? Почему для регистров периферии часто используют маски, а не битовые поля?
+ размещение битовых полей зависит от компилятора, а маски дают точный контроль над каждым битом
- битовые поля медленнее масок
- маски занимают меньше памяти
> Скорость и размер обычно одинаковы. Дело в переносимости и предсказуемости.
```

## Задача

В этом разделе книги упражнений нет. Вот задача по теме встраиваемых систем: одну и ту же «запись регистра» нужно сделать двумя способами.

````task
id: kr-ex-6-x
title: Регистр управления: маски и битовые поля
---
8-битный регистр управления таймером устроен так (бит 0 — младший):

| Биты | Поле | Значения |
|---|---|---|
| 0 | `EN` | 1 — таймер включён |
| 1–2 | `MODE` | 0…3 |
| 3–6 | `PRESC` | делитель 0…15 |
| 7 | `IRQ` | 1 — прерывание разрешено |

Программа читает команды и меняет значение регистра (сначала 0):

- `en 0|1`, `mode N`, `presc N`, `irq 0|1` — записать поле (значение берётся по модулю ширины поля);
- `show` — напечатать регистр: `0xNN EN=… MODE=… PRESC=… IRQ=…`.

Реализуйте функции `set_field` и `get_field` **через маски и сдвиги** над `uint8_t`. Для сравнения в заготовке есть описание того же регистра битовыми полями. Его поведение на нашей платформе совпадает, но решение не должно от него зависеть.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* the same register as bit-fields: layout is implementation-defined! */
struct timer_cr {
    unsigned char en    : 1;
    unsigned char mode  : 2;
    unsigned char presc : 4;
    unsigned char irq   : 1;
};

/* set the field of 'width' bits at bit position 'pos' to value v */
uint8_t set_field(uint8_t reg, int pos, int width, unsigned v)
{

}

unsigned get_field(uint8_t reg, int pos, int width)
{

}

int main(void)
{
    uint8_t reg = 0;
    char cmd[16];
    unsigned v;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "show") == 0) {
            printf("0x%02X EN=%u MODE=%u PRESC=%u IRQ=%u\n", reg,
                   get_field(reg, 0, 1), get_field(reg, 1, 2), get_field(reg, 3, 4), get_field(reg, 7, 1));
            continue;
        }
        if (scanf("%u", &v) != 1)
            break;
        if (strcmp(cmd, "en") == 0)         reg = set_field(reg, 0, 1, v);
        else if (strcmp(cmd, "mode") == 0)  reg = set_field(reg, 1, 2, v);
        else if (strcmp(cmd, "presc") == 0) reg = set_field(reg, 3, 4, v);
        else if (strcmp(cmd, "irq") == 0)   reg = set_field(reg, 7, 1, v);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* the same register as bit-fields: layout is implementation-defined! */
struct timer_cr {
    unsigned char en    : 1;
    unsigned char mode  : 2;
    unsigned char presc : 4;
    unsigned char irq   : 1;
};

/* set the field of 'width' bits at bit position 'pos' to value v */
uint8_t set_field(uint8_t reg, int pos, int width, unsigned v)
{
    unsigned mask = ((1u << width) - 1u) << pos;
    return (uint8_t)((reg & ~mask) | ((v << pos) & mask));
}

unsigned get_field(uint8_t reg, int pos, int width)
{
    return (reg >> pos) & ((1u << width) - 1u);
}

int main(void)
{
    uint8_t reg = 0;
    char cmd[16];
    unsigned v;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "show") == 0) {
            printf("0x%02X EN=%u MODE=%u PRESC=%u IRQ=%u\n", reg,
                   get_field(reg, 0, 1), get_field(reg, 1, 2), get_field(reg, 3, 4), get_field(reg, 7, 1));
            continue;
        }
        if (scanf("%u", &v) != 1)
            break;
        if (strcmp(cmd, "en") == 0)         reg = set_field(reg, 0, 1, v);
        else if (strcmp(cmd, "mode") == 0)  reg = set_field(reg, 1, 2, v);
        else if (strcmp(cmd, "presc") == 0) reg = set_field(reg, 3, 4, v);
        else if (strcmp(cmd, "irq") == 0)   reg = set_field(reg, 7, 1, v);
    }
    return 0;
}
---tests
stdin: show\nen 1\nshow\nmode 2\npresc 11\nshow\nirq 1\nen 0\nshow\nmode 7\npresc 20\nshow
stdout:
0x00 EN=0 MODE=0 PRESC=0 IRQ=0
0x01 EN=1 MODE=0 PRESC=0 IRQ=0
0x5D EN=1 MODE=2 PRESC=11 IRQ=0
0xDC EN=0 MODE=2 PRESC=11 IRQ=1
0xA6 EN=0 MODE=3 PRESC=4 IRQ=1
---hint
Маска поля из `width` бит на позиции `pos`: `((1u << width) - 1u) << pos`. Чтобы записать поле, сначала обнулите его биты (`reg & ~mask`), потом добавьте новое значение (`(v << pos) & mask`).
````
