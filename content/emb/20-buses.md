---
id: emb-4-2
title: Шины I2C и SPI
summary: Синхронная передача, SPI — сдвиговые регистры, выбор устройства и режимы, I2C — адреса, подтверждение, запись номера регистра и повторный старт, поиск устройств, порядок байтов и знак в регистрах датчика, тайм-ауты и освобождение зависшей шины, драйвер поверх подменяемой шины.
sources: «Embedded Software Development with C», гл. 6 («Serial Communications»: Serial vs. Parallel, Asynchronous vs. Synchronous); Тарасов А. «Си для встраиваемых систем» (2019), «Коммуникация»; «Design Patterns for Embedded Systems in C», гл. 3.2–3.3 («Hardware Proxy Pattern», «Hardware Adapter Pattern»)
---

## Синхронные шины

UART (урок [Последовательный порт](#/l/uart-protocol)) — **асинхронный**: стороны заранее договорились о скорости и сверяют время по стартовому биту. У I2C и SPI есть отдельный **тактовый** провод: ведущий (*master*, обычно микроконтроллер) сам задаёт каждый бит, и скорость может быть любой, хоть с паузами. Ведомые (*slave*) — датчики, память, дисплеи, преобразователи.

| | SPI | I2C |
|---|---|---|
| провода | SCK, MOSI, MISO и CS на каждое устройство | SCL и SDA на всех |
| выбор устройства | своим проводом CS | адресом в начале передачи |
| скорость | единицы и десятки МГц | 100 кГц, 400 кГц, 1 МГц |
| подтверждение | нет | после каждого байта |
| направление | в обе стороны одновременно | по очереди |

## SPI

Внутри SPI — два **сдвиговых регистра**, соединённых в кольцо. На каждый такт ведущий выдвигает бит на MOSI, ведомый — на MISO, и оба вдвигают принятый бит. Через восемь тактов они **обменялись** байтами:

```c debug
#include <stdio.h>
#include <stdint.h>

static uint8_t slave_reg = 0x3Cu;           /* what the slave is going to send */

/* One clock on the slave side: it gives its top bit and takes the master's bit. */
static uint32_t slave_clock(uint32_t mosi)
{
    uint32_t miso = ((uint32_t)slave_reg >> 7) & 1u;

    slave_reg = (uint8_t)((((uint32_t)slave_reg << 1) | mosi) & 0xFFu);
    return miso;
}

/* Exchanges one byte, the most significant bit first. */
static uint8_t spi_transfer(uint8_t out)
{
    uint32_t in = 0u;

    for (uint32_t i = 0u; i < 8u; i++) {
        uint32_t mosi = ((uint32_t)out >> (7u - i)) & 1u;   /* set MOSI while the clock is low */
        uint32_t miso = slave_clock(mosi);                  /* the clock edge: both sides take a bit */

        in = (in << 1) | miso;
        printf("%u%u ", (unsigned)mosi, (unsigned)miso);
    }
    printf("\n");
    return (uint8_t)in;
}

int main(void)
{
    uint8_t got = spi_transfer(0xA5u);

    printf("master got 0x%02X, slave got 0x%02X\n", (unsigned)got, (unsigned)slave_reg);
    return 0;
}
```

Отсюда правила SPI:

- Чтобы **прочитать** байт, надо что-то **отправить** — обычно 0x00 или 0xFF.
- Передача начинается, когда ведущий опускает CS нужного устройства, и заканчивается, когда поднимает. По подъёму CS устройство выполняет команду; поднять CS посреди команды — значит её отменить.
- Обычная команда: байт кода, адрес, данные. Ответ на код приходит **со следующего** байта: на первом такте устройство ещё не знает, что от него хотят.
- **Режим** (0…3) — какой уровень у такта в покое и по какому фронту берётся бит. Он должен совпадать с описанием устройства; неверный режим даёт сдвинутые на бит данные.

## I2C

Два провода на всех. Каждое устройство отвечает на свой 7-битный **адрес**. Передача:

```text
S | address + W | A | register | A | Sr | address + R | A | data | A | data | N | P
```

- `S` — старт, `P` — стоп, `Sr` — повторный старт без отпускания шины;
- после каждого байта принимающий отвечает битом подтверждения: `A` (*ACK*) — принял, `N` (*NACK*) — нет;
- чтение регистра — это **запись** его номера, повторный старт и чтение; указатель регистра внутри устройства сам переходит к следующему, поэтому несколько байтов читают одним заходом;
- последний принятый байт ведущий подтверждает `N`: «больше не надо».

Если по адресу никого нет, первый же байт останется без подтверждения. На этом построен **поиск устройств** на шине:

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>

typedef enum { I2C_OK, I2C_NACK } i2c_status_t;

typedef struct {
    uint8_t address;
    uint8_t regs[4];
} device_t;

/* The "world": two devices on the bus. */
static const device_t devices[] = {
    { 0x48u, { 0x19u, 0x80u, 0x60u, 0x00u } },  /* a temperature sensor */
    { 0x68u, { 0x30u, 0x15u, 0x07u, 0x00u } }   /* a real-time clock */
};

static const device_t *find(uint8_t address)
{
    const device_t *found = NULL;

    for (size_t i = 0u; i < (sizeof devices / sizeof devices[0]); i++) {
        if (devices[i].address == address) {
            found = &devices[i];
        }
    }
    return found;
}

/* Writes the register number, then a repeated start and reads count bytes. */
static i2c_status_t i2c_read(uint8_t address, uint8_t reg, uint8_t data[], uint32_t count)
{
    const device_t *dev = find(address);
    i2c_status_t status = I2C_NACK;

    if (dev != NULL) {
        for (uint32_t i = 0u; i < count; i++) {
            data[i] = dev->regs[(reg + i) % 4u];     /* the register pointer moves on by itself */
        }
        status = I2C_OK;
    }
    return status;
}

int main(void)
{
    uint8_t data[2];

    printf("found:");
    for (uint32_t a = 0x08u; a < 0x78u; a++) {     /* the addresses outside are reserved */
        if (i2c_read((uint8_t)a, 0u, data, 1u) == I2C_OK) {
            printf(" 0x%02X", (unsigned)a);
        }
    }
    printf("\n");
    if (i2c_read(0x48u, 0u, data, 2u) == I2C_OK) {
        printf("temperature registers: %02X %02X\n", (unsigned)data[0], (unsigned)data[1]);
    }
    return 0;
}
```

Провода I2C устройства только **притягивают к нулю**, единицу дают резисторы подтяжки. Поэтому два устройства, выдающие разное, не сгорят — «победит» ноль. Без резисторов шина не работает вовсе.

## Байты в число

Датчик отдаёт значения байтами, и в его описании сказано, в каком порядке и сколько битов значат. Типичный случай — 16-битное число со знаком, старший байт первым:

```c
#include <stdio.h>
#include <stdint.h>

/* Two bytes, the high one first, a 16-bit two's complement number. */
static int32_t from_be16(uint8_t high, uint8_t low)
{
    int32_t value = (int32_t)(((uint32_t)high << 8) | (uint32_t)low);

    if (value >= 32768) {
        value -= 65536;                     /* the sign bit was set */
    }
    return value;
}

int main(void)
{
    printf("%d %d %d\n", (int)from_be16(0x01u, 0x2Cu), (int)from_be16(0xFFu, 0x38u), (int)from_be16(0x80u, 0x00u));
    return 0;
}
```

Короче было бы `(int16_t)((high << 8) | low)`, но приведение числа больше 32 767 к `int16_t` зависит от компилятора (урок [Типы MISRA](#/l/emb-1-2)). Вычитание работает везде.

Бывает и 12 или 10 битов, прижатых к старшему краю, — тогда число сначала сдвигают вправо, а знаковый бит ищут уже в 12-битном значении.

## Ожидание и ошибки

Аппаратный блок I2C сообщает о конце байта флагом. Ждать флага бесконечно нельзя: устройство может отсутствовать, а шина — зависнуть. Каждое ожидание ограничивают:

```c norun
uint32_t limit = I2C_WAIT_LIMIT;

while (((I2C->STATUS & I2C_DONE) == 0u) && (limit > 0u)) {
    limit--;
}
if (limit == 0u) {
    status = I2C_TIMEOUT;               /* not a hang, but an error code */
}
```

Классическая беда I2C — **зависшая шина**. Микроконтроллер перезапустился посреди чтения, а датчик продолжает выдавать байт и держит SDA в нуле. Ведущий видит «шина занята» и не может начать передачу. Лечение: подать на SCL до девяти тактов вручную, пока датчик не допишет байт и не отпустит SDA, затем стоп. Эту процедуру выполняют при запуске и после тайм-аута.

Что ещё делает драйвер шины:

- после NACK или тайм-аута повторяет операцию ограниченное число раз;
- проверяет правдоподобие данных: значения 0x00 и 0xFF во всех байтах часто значат «устройство не ответило»;
- не вызывается из двух мест одновременно: шина одна, а задач, которым нужны датчики, несколько (урок [Задачи и ОСРВ](#/l/emb-4-6)).

## Драйвер над подменяемой шиной

Драйвер датчика не должен трогать регистры I2C сам. Он вызывает функцию «прочитать регистры устройства», а её реализация — для настоящей шины или для **подставной** с записанными ответами. Тогда драйвер, вместе с повторами и разбором байтов, проверяют на компьютере (уроки [Драйверы и HAL](#/l/drivers-hal) и [Испытания](#/l/emb-3-6)).

```quiz
? Как по SPI прочитать байт из устройства?
+ отправить ему любой байт: обмен идёт одновременно
- подать на MISO единицу
- дождаться, пока устройство отправит его само

? Что означает NACK после адреса I2C?
+ по этому адресу никто не ответил
- устройство приняло адрес
- шина свободна

? Сколько бит в обычном адресе I2C?
= 7

? Байты 0xFF 0x38 — это 16-битное число со знаком, старший байт первым. Чему оно равно?
= -200

? Датчик держит SDA в нуле после сброса микроконтроллера. Что делают?
+ подают на SCL несколько тактов, пока он не отпустит SDA, и стоп
- ждут, пока датчик сам отпустит шину, без ограничения
- переключают SDA на выход и подают единицу
```

## Упражнения

````task
id: emb-ex-4-3
title: Упражнение E4-3. Показания датчика
---
Датчик температуры отдаёт два байта: старший и младший. Значение 12-битное, со знаком (дополнительный код), прижато к старшему краю: биты 15…4, младшие 4 бита не используются. Цена единицы — 1/16 градуса.

Напишите `int32_t temp_hundredths(uint8_t high, uint8_t low)` — температура в сотых долях градуса, дробная часть отбрасывается к нулю. Без вещественных чисел.

Ввод: пары байтов в шестнадцатеричном виде. Вывод — градусы с двумя знаками.
---starter
#include <stdio.h>
#include <stdint.h>

int32_t temp_hundredths(uint8_t high, uint8_t low)
{
    return 0;
}

int main(void)
{
    unsigned high, low;

    while (scanf("%x %x", &high, &low) == 2) {
        int32_t t = temp_hundredths((uint8_t)high, (uint8_t)low);
        int32_t a = (t < 0) ? -t : t;

        printf("%s%d.%02d\n", (t < 0) ? "-" : "", (int)(a / 100), (int)(a % 100));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

int32_t temp_hundredths(uint8_t high, uint8_t low)
{
    int32_t raw = (int32_t)(((uint32_t)high << 4) | ((uint32_t)low >> 4));     /* bits 15..4 -> 11..0 */

    if (raw >= 2048) {
        raw -= 4096;                        /* the 12-bit sign */
    }
    return (raw * 100) / 16;                /* C rounds the division toward zero */
}

int main(void)
{
    unsigned high, low;

    while (scanf("%x %x", &high, &low) == 2) {
        int32_t t = temp_hundredths((uint8_t)high, (uint8_t)low);
        int32_t a = (t < 0) ? -t : t;

        printf("%s%d.%02d\n", (t < 0) ? "-" : "", (int)(a / 100), (int)(a % 100));
    }
    return 0;
}
---rules
forbid /\b(float|double)\b/ Без вещественных чисел.
---tests
stdin: 19 80\n00 00\n19 8F\n7F F0
stdout:
25.50
0.00
25.50
127.93
===
stdin: FF 00\nFF F0\n80 00\nE7 00
stdout:
-1.00
-0.06
-128.00
-25.00
---hint
Соберите 12 бит: старший байт сдвиньте на 4 влево, младший — на 4 вправо. Если получилось 2048 и больше, вычтите 4096.
````

````task
id: emb-ex-4-4
title: Упражнение E4-4. Чтение с повтором
---
Шина подставная: `bus_read` берёт следующий ответ из ввода (`ok XX`, `nack` или `timeout`; ответы кончились — тайм-аут), `bus_recover` освобождает шину и печатает `recover`.

Напишите `bool sensor_read(uint8_t *value)`:

- не больше **трёх** попыток;
- после каждого тайм-аута — `bus_recover()`, затем следующая попытка (если она есть);
- значение 0xFF значит «датчик не готов» — это тоже неудачная попытка;
- успех — записать значение и вернуть `true`; три неудачи — вернуть `false`, значение не трогать.

Ввод: число чтений, затем ответы шины.
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

typedef enum { BUS_OK, BUS_NACK, BUS_TIMEOUT } bus_status_t;

/* The fake bus: the next answer comes from the input. */
static bus_status_t bus_read(uint8_t *value)
{
    char word[16];
    unsigned v;
    bus_status_t status = BUS_TIMEOUT;

    if (scanf("%15s", word) == 1) {
        if (strcmp(word, "ok") == 0 && scanf("%x", &v) == 1) {
            *value = (uint8_t)v;
            status = BUS_OK;
        } else if (strcmp(word, "nack") == 0) {
            status = BUS_NACK;
        }
    }
    return status;
}

static void bus_recover(void)
{
    printf("  recover\n");
}

bool sensor_read(uint8_t *value)
{
    return false;
}

int main(void)
{
    unsigned reads;
    uint8_t value = 0u;

    if (scanf("%u", &reads) != 1) {
        return 1;
    }
    for (unsigned i = 1u; i <= reads; i++) {
        if (sensor_read(&value)) {
            printf("read %u: 0x%02X\n", i, (unsigned)value);
        } else {
            printf("read %u: failed\n", i);
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

typedef enum { BUS_OK, BUS_NACK, BUS_TIMEOUT } bus_status_t;

/* The fake bus: the next answer comes from the input. */
static bus_status_t bus_read(uint8_t *value)
{
    char word[16];
    unsigned v;
    bus_status_t status = BUS_TIMEOUT;

    if (scanf("%15s", word) == 1) {
        if (strcmp(word, "ok") == 0 && scanf("%x", &v) == 1) {
            *value = (uint8_t)v;
            status = BUS_OK;
        } else if (strcmp(word, "nack") == 0) {
            status = BUS_NACK;
        }
    }
    return status;
}

static void bus_recover(void)
{
    printf("  recover\n");
}

#define ATTEMPTS  3u
#define NOT_READY 0xFFu

bool sensor_read(uint8_t *value)
{
    bool done = false;

    for (uint32_t attempt = 0u; (attempt < ATTEMPTS) && !done; attempt++) {
        uint8_t v = 0u;
        bus_status_t status = bus_read(&v);

        if (status == BUS_TIMEOUT) {
            bus_recover();
        } else if ((status == BUS_OK) && (v != NOT_READY)) {
            *value = v;
            done = true;
        } else {
            /* NACK or not ready: just try again */
        }
    }
    return done;
}

int main(void)
{
    unsigned reads;
    uint8_t value = 0u;

    if (scanf("%u", &reads) != 1) {
        return 1;
    }
    for (unsigned i = 1u; i <= reads; i++) {
        if (sensor_read(&value)) {
            printf("read %u: 0x%02X\n", i, (unsigned)value);
        } else {
            printf("read %u: failed\n", i);
        }
    }
    return 0;
}
---tests
stdin: 3 ok 2A nack ok 2B timeout ok FF ok 2C
stdout:
read 1: 0x2A
read 2: 0x2B
  recover
read 3: 0x2C
===
stdin: 2 nack nack nack ok 10
stdout:
read 1: failed
read 2: 0x10
===
stdin: 1 timeout timeout
stdout:
  recover
  recover
  recover
read 1: failed
---hint
Цикл по попыткам с флагом «готово». Тайм-аут — освободить шину, NACK и 0xFF — просто следующая попытка.
````
