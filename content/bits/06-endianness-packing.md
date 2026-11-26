---
id: bits-2-3
title: Порядок байтов, упаковка и контрольные суммы
summary: Little-endian и big-endian, как узнать порядок байтов машины, переносимое чтение и запись многобайтовых чисел через сдвиги, перестановка байтов, упаковка полей в буфер протокола, контрольная сумма XOR и CRC-8.
sources: James «Deep C Dives» (2024), Dive 5 («Significant Bits», «Endianism»); Mailund «Pointers in C Programming» (2021), гл. 4; Barr Group «Embedded C Coding Standard», правило 5.5; Seacord «Effective C», 2nd ed., гл. 4
---

## Два порядка байтов

32-разрядное число `0x12345678` занимает 4 байта. В каком порядке они лежат в памяти, решает процессор:

```
address:         +0  +1  +2  +3
little-endian:   78  56  34  12     x86, most ARM, RISC-V, AVR
big-endian:      12  34  56  78     network protocols, Motorola 68k, many file formats
```

**Little-endian** («остроконечный») кладёт по младшему адресу младший байт, **big-endian** — старший. Названия взяты из «Путешествий Гулливера», где лилипуты воевали из-за того, с какого конца разбивать яйцо.

Внутри процессора порядка байтов нет: `x >> 8` всегда даёт следующий по старшинству байт. Порядок важен только тогда, когда число **в памяти** рассматривается как последовательность байтов — при записи в файл, передаче по сети или шине, приведении указателей.

```c addr
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint32_t x = 0x12345678u;
    const unsigned char *b = (const unsigned char *)&x;

    printf("bytes in memory:");
    for (size_t i = 0; i < sizeof x; i++)
        printf(" %02X (at %p)", b[i], (void *)(b + i));
    printf("\nthis machine is %s-endian\n", b[0] == 0x78 ? "little" : "big");
    return 0;
}
```

## Переносимый код не зависит от порядка

Плохой способ записать число в буфер — скопировать его байты через `memcpy` или приведение указателя. Результат будет разным на разных машинах. Хороший способ — **явно разложить число на байты сдвигами**. Сдвиги работают со значением, а не с памятью, поэтому результат везде одинаков:

```c debug
#include <stdio.h>
#include <stdint.h>

/* put_be32: store x into p[0..3], most significant byte first */
void put_be32(uint8_t *p, uint32_t x)
{
    p[0] = (uint8_t)(x >> 24);
    p[1] = (uint8_t)(x >> 16);
    p[2] = (uint8_t)(x >> 8);
    p[3] = (uint8_t)x;
}

uint32_t get_be32(const uint8_t *p)
{
    return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | p[3];
}

void put_le16(uint8_t *p, uint16_t x)
{
    p[0] = (uint8_t)x;
    p[1] = (uint8_t)(x >> 8);
}

uint16_t get_le16(const uint8_t *p)
{
    return (uint16_t)(p[0] | (p[1] << 8));
}

int main(void)
{
    uint8_t buf[6];

    put_be32(buf, 0xCAFEBABEu);
    put_le16(buf + 4, 0x1234);
    for (int i = 0; i < 6; i++)
        printf("%02X ", buf[i]);
    printf("\nread back: 0x%08X 0x%04X\n", (unsigned)get_be32(buf), (unsigned)get_le16(buf + 4));
    return 0;
}
```

Приведение `(uint32_t)p[0] << 24` обязательно: без него `p[0]` расширился бы до `int`, и сдвиг `0xCA << 24` попал бы в знаковый бит.

## Перестановка байтов

Если 32-битное число уже прочитано «не в том» порядке, его байты переставляют (*byte swap*). В сетевом программировании для этого есть `htonl`/`ntohl` (host to network long), в gcc — `__builtin_bswap32`. Сама операция — те же сдвиги и маски:

```c
#include <stdio.h>
#include <stdint.h>

uint32_t bswap32(uint32_t x)
{
    return (x >> 24) | ((x >> 8) & 0x0000FF00u) | ((x << 8) & 0x00FF0000u) | (x << 24);
}

uint16_t bswap16(uint16_t x)
{
    return (uint16_t)((x >> 8) | (x << 8));
}

int main(void)
{
    printf("0x%08X -> 0x%08X\n", 0x12345678u, (unsigned)bswap32(0x12345678u));
    printf("0x%04X -> 0x%04X\n", 0xABCDu, (unsigned)bswap16(0xABCD));
    return 0;
}
```

## Упаковка полей

Протоколы описывают сообщение как последовательность полей фиксированного размера. Пусть пакет датчика устроен так (big-endian):

| Смещение | Размер | Поле |
|---|---|---|
| 0 | 1 | тип сообщения |
| 1 | 2 | номер датчика |
| 3 | 4 | время, мс |
| 7 | 2 | значение, знаковое |
| 9 | 1 | контрольная сумма — XOR байтов 0–8 |

Записывать в буфер `struct` через `memcpy` нельзя: компилятор вставит заполнители после первого поля (урок «Память, объекты и адреса»), а порядок байтов зависит от машины. Barr Group (правило 5.5) требует принимать меры против заполнителей в структурах, которые передаются по шине или сети. Надёжнее всего собирать пакет по байтам:

```c debug
#include <stdio.h>
#include <stdint.h>

struct reading {
    uint8_t type;
    uint16_t sensor;
    uint32_t time_ms;
    int16_t value;
};

#define PACKET_SIZE 10

uint8_t xor_sum(const uint8_t *p, size_t n)
{
    uint8_t s = 0;
    while (n--)
        s ^= *p++;
    return s;
}

void pack(const struct reading *r, uint8_t *p)
{
    uint16_t v = (uint16_t)r->value;    /* two's complement bits of the signed value */

    p[0] = r->type;
    p[1] = (uint8_t)(r->sensor >> 8);
    p[2] = (uint8_t)r->sensor;
    p[3] = (uint8_t)(r->time_ms >> 24);
    p[4] = (uint8_t)(r->time_ms >> 16);
    p[5] = (uint8_t)(r->time_ms >> 8);
    p[6] = (uint8_t)r->time_ms;
    p[7] = (uint8_t)(v >> 8);
    p[8] = (uint8_t)v;
    p[9] = xor_sum(p, 9);
}

int main(void)
{
    struct reading r = {0x02, 513, 100000, -42};
    uint8_t pkt[PACKET_SIZE];

    pack(&r, pkt);
    printf("sizeof(struct reading) = %zu, packet = %d bytes\n", sizeof r, PACKET_SIZE);
    for (int i = 0; i < PACKET_SIZE; i++)
        printf("%02X ", pkt[i]);
    printf("\nchecksum ok: %d\n", xor_sum(pkt, PACKET_SIZE) == 0);
    return 0;
}
```

Структура занимает 12 байт, а пакет — 10. Проверка контрольной суммы на приёмной стороне проста: XOR всех 10 байт, включая саму сумму, должен дать 0.

## CRC-8

XOR-сумма не замечает перестановку байтов и двойные ошибки в одном бите. Надёжнее **CRC** (циклический избыточный код). Это остаток от «деления» сообщения на многочлен, где вместо вычитания используется XOR. Побитовый алгоритм короткий: для каждого бита, если старший бит регистра — 1, регистр сдвигается и XOR-ится с многочленом:

```c
#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* crc8: polynomial x^8 + x^2 + x + 1 (0x07), initial value 0 (CRC-8/SMBUS) */
uint8_t crc8(const uint8_t *p, size_t n)
{
    uint8_t crc = 0;

    while (n--) {
        crc ^= *p++;
        for (int i = 0; i < 8; i++)
            crc = (crc & 0x80u) ? (uint8_t)((crc << 1) ^ 0x07u) : (uint8_t)(crc << 1);
    }
    return crc;
}

int main(void)
{
    const char *check = "123456789";

    printf("crc8(\"%s\") = 0x%02X (the standard check value is 0xF4)\n", check,
           (unsigned)crc8((const uint8_t *)check, strlen(check)));
    return 0;
}
```

Строка `"123456789"` — стандартный тест: у каждого варианта CRC есть известное «проверочное значение» для неё. Если ваша реализация его даёт, она правильная.

> [!EMBEDDED]
> CRC-8 с многочленом `0x07` используется в шине SMBus; другие варианты CRC-8 — в датчиках Sensirion и 1-Wire. CRC-16 — в Modbus, CRC-32 — в Ethernet, ZIP и PNG. Многие микроконтроллеры (STM32 и другие) считают CRC аппаратно, а в программах обычно ускоряют расчёт таблицей на 256 значений.

```quiz
? Как лежит `uint16_t x = 0xA1B2` в памяти little-endian машины?
+ `B2 A1`
- `A1 B2`

? Почему `put_be32` со сдвигами переносима, а `memcpy(buf, &x, 4)` — нет?
+ сдвиги работают со значением, а `memcpy` копирует байты в порядке, принятом на данной машине
- `memcpy` медленнее
- `memcpy` не умеет копировать 4 байта

? Чему равен XOR всех байтов пакета вместе с правильной XOR-суммой?
= 0

? Что вернёт `bswap16(0x1234)`?
= 0x3412
```

## Упражнения

````task
id: bits-ex-2-5
title: Упражнение B2-5. Разбор пакета
---
Напишите обратную функцию к `pack` из урока:

```c
int unpack(const uint8_t *p, size_t n, struct reading *r);
```

Она возвращает 1 и заполняет `*r`, если `n == 10` и контрольная сумма верна. Иначе возвращает 0. Значение (`int16_t`) восстанавливается из двух байтов без неопределённого поведения.

Программа читает строки из шестнадцатеричных байтов через пробел и для каждой печатает `type 2 sensor 513 time 100000 value -42` или `bad packet`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

struct reading {
    uint8_t type;
    uint16_t sensor;
    uint32_t time_ms;
    int16_t value;
};

int unpack(const uint8_t *p, size_t n, struct reading *r)
{

}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin)) {
        uint8_t buf[32];
        size_t n = 0;
        struct reading r;
        for (char *t = strtok(line, " \n"); t && n < sizeof buf; t = strtok(NULL, " \n"))
            buf[n++] = (uint8_t)strtoul(t, NULL, 16);
        if (unpack(buf, n, &r))
            printf("type %u sensor %u time %lu value %d\n", (unsigned)r.type, (unsigned)r.sensor,
                   (unsigned long)r.time_ms, (int)r.value);
        else
            printf("bad packet\n");
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

struct reading {
    uint8_t type;
    uint16_t sensor;
    uint32_t time_ms;
    int16_t value;
};

int unpack(const uint8_t *p, size_t n, struct reading *r)
{
    uint8_t sum = 0;
    uint16_t v;

    if (n != 10)
        return 0;
    for (size_t i = 0; i < n; i++)
        sum ^= p[i];
    if (sum != 0)
        return 0;
    r->type = p[0];
    r->sensor = (uint16_t)((p[1] << 8) | p[2]);
    r->time_ms = ((uint32_t)p[3] << 24) | ((uint32_t)p[4] << 16) | ((uint32_t)p[5] << 8) | p[6];
    v = (uint16_t)((p[7] << 8) | p[8]);
    r->value = v < 0x8000u ? (int16_t)v : (int16_t)((int32_t)v - 0x10000);   /* no implementation-defined cast */
    return 1;
}

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin)) {
        uint8_t buf[32];
        size_t n = 0;
        struct reading r;
        for (char *t = strtok(line, " \n"); t && n < sizeof buf; t = strtok(NULL, " \n"))
            buf[n++] = (uint8_t)strtoul(t, NULL, 16);
        if (unpack(buf, n, &r))
            printf("type %u sensor %u time %lu value %d\n", (unsigned)r.type, (unsigned)r.sensor,
                   (unsigned long)r.time_ms, (int)r.value);
        else
            printf("bad packet\n");
    }
    return 0;
}
---tests
stdin: 02 02 01 00 01 86 A0 FF D6 0F\n02 02 01 00 01 86 A0 FF D6 0E\n01 00 07 00 00 00 00 7F FF 86\n02 02 01
stdout:
type 2 sensor 513 time 100000 value -42
bad packet
type 1 sensor 7 time 0 value 32767
bad packet
---hint
Проверка суммы: XOR всех 10 байт должен быть равен 0.
---hint
Значение: соберите `uint16_t v` из двух байтов. Если `v < 0x8000`, число неотрицательно; иначе это `v - 65536`. Вычисляйте в `int32_t`, чтобы не полагаться на поведение приведения к знаковому типу.
````

````task
id: bits-ex-2-6
title: Упражнение B2-6. CRC-16/CCITT
---
Обобщите CRC-8 из урока до **CRC-16/CCITT-FALSE**: регистр 16 бит, начальное значение `0xFFFF`, многочлен `0x1021`. Каждый байт XOR-ится в **старший** байт регистра (`crc ^= byte << 8`), затем 8 шагов: если бит 15 установлен, `crc = (crc << 1) ^ 0x1021`, иначе `crc <<= 1`. Регистр всё время держите в 16 битах.

Проверочное значение для `"123456789"` — `0x29B1`. Программа читает строки и печатает CRC каждой без `'\n'`.
---starter
#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t crc16_ccitt(const uint8_t *p, size_t n)
{

}

int main(void)
{
    char line[300];

    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        printf("%04X %s\n", (unsigned)crc16_ccitt((const uint8_t *)line, strlen(line)), line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t crc16_ccitt(const uint8_t *p, size_t n)
{
    uint16_t crc = 0xFFFF;

    while (n--) {
        crc ^= (uint16_t)(*p++ << 8);
        for (int i = 0; i < 8; i++)
            crc = (crc & 0x8000u) ? (uint16_t)((crc << 1) ^ 0x1021u) : (uint16_t)(crc << 1);
    }
    return crc;
}

int main(void)
{
    char line[300];

    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        printf("%04X %s\n", (unsigned)crc16_ccitt((const uint8_t *)line, strlen(line)), line);
    }
    return 0;
}
---tests
stdin: 123456789\nA\nHello, CRC!
stdout:
29B1 123456789
B915 A
CC97 Hello, CRC!
---hint
Приводите результат каждого сдвига к `uint16_t`: `crc << 1` выполняется в `int`, и без приведения в регистре накопятся лишние старшие биты.
````
