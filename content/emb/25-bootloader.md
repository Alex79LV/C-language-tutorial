---
id: emb-4-7
title: Загрузчик и обновление
summary: Зачем загрузчик, карта памяти, заголовок образа и его проверка, переход к приложению и таблица векторов, приём образа по блокам с подтверждением, два слота и откат после неудачного запуска, подпись и запрет старых версий. Три итоговые задачи части.
sources: Тарасов А. «Си для встраиваемых систем» (2019), «Загрузчик»; AVR-LIBC в журнале «Программирование на Си для AVR», статья 14 (boot.h: запись страниц памяти программы из загрузчика); AVR-LIBC, статья 15 (crc16.h)
---

## Зачем

Ошибки находят и после выпуска прибора, а программатор у пользователя не подключишь. **Загрузчик** (*bootloader*) — маленькая программа, которая запускается первой после сброса и решает: запустить приложение или сначала принять и записать новую прошивку. Прошивку он берёт по UART, USB, CAN, радио или из внешней флеш-памяти.

Главное свойство загрузчика: он **не должен сломаться**. Приложение можно испортить неудачным обновлением — загрузчик всё равно запустится и примет прошивку снова. Поэтому загрузчик обычно не обновляют, держат маленьким и проверяют тщательнее всего остального.

## Карта памяти

```text
0x08000000  bootloader, 16 KB        never rewritten, often write-protected
0x08004000  slot A: header + image
0x08022000  slot B: header + image   the new version is written here
0x0803F800  one page of flags        which slot, how many attempts
```

Границы проходят по **страницам** флеш-памяти: стереть можно только страницу целиком (урок [EEPROM и флеш](#/l/emb-4-3)). Если загрузчик занимает 1025 байт, а страница — 1 КБ, под него уходит две страницы.

## Заголовок образа

Перед запуском загрузчик проверяет, что приложение **целое**. Для этого к образу при сборке добавляют заголовок: признак, версию, размер и контрольную сумму. Его заполняет программа на компьютере после компоновки.

```c debug
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

#define IMAGE_MAGIC 0xB007C0DEu

typedef struct {
    uint32_t magic;
    uint32_t version;
    uint32_t size;                      /* bytes after the header */
    uint16_t crc;                       /* CRC-16/CCITT of those bytes */
} header_t;

/* CRC-16/CCITT: polynomial 0x1021, start 0xFFFF, the most significant bit first. */
static uint16_t crc16(const uint8_t data[], uint32_t length)
{
    uint16_t crc = 0xFFFFu;

    for (uint32_t i = 0u; i < length; i++) {
        crc ^= (uint16_t)((uint32_t)data[i] << 8);
        for (uint32_t bit = 0u; bit < 8u; bit++) {
            crc = ((crc & 0x8000u) != 0u) ? (uint16_t)(((uint32_t)crc << 1) ^ 0x1021u) : (uint16_t)((uint32_t)crc << 1);
        }
    }
    return crc;
}

static bool image_ok(const header_t *h, const uint8_t body[], uint32_t room)
{
    return (h->magic == IMAGE_MAGIC) && (h->size > 0u) && (h->size <= room) && (crc16(body, h->size) == h->crc);
}

int main(void)
{
    uint8_t body[16] = { 0x00u, 0x50u, 0x00u, 0x20u, 0x09u, 0x41u, 0x00u, 0x08u, 0x12u, 0x34u };
    header_t h = { IMAGE_MAGIC, 7u, 10u, 0u };

    h.crc = crc16(body, h.size);        /* done by the build tool */
    printf("as built: %s\n", image_ok(&h, body, sizeof body) ? "ok" : "bad");
    body[5] ^= 0x04u;                   /* one bit flipped in flash */
    printf("one bit off: %s\n", image_ok(&h, body, sizeof body) ? "ok" : "bad");
    return 0;
}
```

Проверка размера идёт **до** контрольной суммы: испорченный заголовок с огромным `size` иначе заставит читать за концом слота. Признак `magic` отличает записанный образ от стёртой памяти, где все байты 0xFF.

## Переход к приложению

В начале образа для Cortex-M лежит **таблица векторов** (уроки [Запуск](#/l/emb-2-1) и [Прерывания](#/l/emb-2-3)): первое слово — начальное значение указателя стека, второе — адрес обработчика сброса. Загрузчик берёт их и «прыгает»:

```c norun
typedef void (*entry_t)(void);

static void start_application(uint32_t address)
{
    const volatile uint32_t *vectors = (const volatile uint32_t *)address;
    entry_t reset = (entry_t)vectors[1];

    __disable_irq();
    stop_peripherals();                 /* timers, UART, DMA: the application starts them itself */
    SCB->VTOR = address;                /* interrupts now go to the application's table */
    __set_MSP(vectors[0]);              /* the application's stack */
    reset();                            /* never returns */
}
```

Если не остановить периферию загрузчика, приложение получит прерывание от таймера, о котором ничего не знает, — и попадёт в обработчик по умолчанию. Если не перенести таблицу векторов, прерывания уйдут в обработчики **загрузчика**.

Приложение собирают под свой адрес: в скрипте компоновщика начало памяти программы сдвинуто на размер загрузчика.

## Приём образа

Образ приходит **блоками**: номер блока, данные, контрольная сумма. На каждый блок загрузчик отвечает:

- `ACK` — принят и записан;
- `NAK` — сумма не сошлась, пришлите этот блок ещё раз;
- повтор уже принятого блока (компьютер не получил наш `ACK`) — ответить `ACK` снова, но второй раз **не записывать**;
- блок не по порядку или за пределами слота — прервать приём.

Запись идёт по страницам: перед первой записью в страницу её стирают. Только когда пришли все блоки и сошлась сумма **всего** образа, загрузчик отмечает его годным. До этого старая прошивка не тронута.

> [!WARNING]
> Загрузчик сам никогда не пишет в свои страницы и проверяет каждый адрес записи. Ошибка в номере блока не должна превращаться в запись поверх загрузчика.

## Два слота и откат

Новый образ может оказаться целым, но **неработающим**: зависает, не находит датчик, не связывается с сервером. Поэтому хранят два слота:

1. Новый образ пишется в **неактивный** слот, старый остаётся.
2. Загрузчик запускает новый образ в режиме **пробы** и считает попытки.
3. Приложение после самопроверки (урок [Самопроверка](#/l/emb-3-4)) **подтверждает** себя — пишет флаг. Теперь этот слот основной.
4. Если подтверждения нет за несколько запусков (сторожевой таймер перезапускает зависшее приложение), загрузчик **откатывается** к старому слоту.

Флаги пишут во флеш по правилам предыдущих уроков: журнал по кругу, запись с проверкой, последней — отметка готовности.

## Безопасность

Контрольная сумма защищает от **ошибок**, но не от злоумышленника: поддельный образ просто придёт с правильной суммой. Поэтому образ **подписывают** закрытым ключом производителя, а загрузчик проверяет подпись открытым ключом, зашитым в него самого. Ещё две меры:

- **запрет старых версий** (*anti-rollback*): иначе можно установить старую прошивку с известной уязвимостью;
- **защита от чтения**: отладочный порт закрывают, чтобы прошивку нельзя было скопировать.

## Что дальше

Часть 4 добавила к надёжной прошивке периферию и задачи: ШИМ, шины, энергонезависимую память, сон, регулятор, многозадачность и обновление. Дальше — настоящая плата: описание (*reference manual*) вашего микроконтроллера, его библиотека HAL (урок [Драйверы и HAL](#/l/drivers-hal)) и FreeRTOS. Модели из этих уроков помогут проверять логику на компьютере до того, как она попадёт в железо.

```quiz
? Почему загрузчик обычно не обновляют?
+ если обновление сорвётся, прибор нельзя будет восстановить
- он не помещается в память
- его нельзя скомпилировать

? Что лежит в первых двух словах образа для Cortex-M?
+ начальный указатель стека и адрес обработчика сброса
- версия и размер
- контрольная сумма и признак

? Блок пришёл повторно — компьютер не получил ответ. Что делать загрузчику?
+ ответить ACK и не записывать второй раз
- прервать приём
- записать его ещё раз

? Новый образ запустили на пробу, но подтверждения нет после всех попыток. Что сделает загрузчик?
+ откатится к прошлому слоту
- сотрёт оба слота
- будет запускать новый образ дальше

? От чего защищает подпись образа, но не CRC?
+ от подделки образа
- от сбоя при передаче
- от износа флеш
```

## Упражнения

````task
id: emb-ex-4-13
title: Упражнение E4-13. Проверка образа
---
Образ — заголовок из 10 байтов и тело. Все числа заголовка — младшим байтом вперёд:

| Байты | Поле |
|---|---|
| 0–3 | признак 0xB007C0DE |
| 4–5 | версия |
| 6–7 | размер тела |
| 8–9 | CRC-16/CCITT тела (многочлен 0x1021, начальное 0xFFFF, старший бит первым) |

Ввод: установленная версия (десятичная), затем байты образа (шестнадцатеричные, до 256). Проверьте по порядку и выведите первую ошибку:

1. меньше 10 байтов — `short`;
2. неверный признак — `bad magic`;
3. размер 0 или больше, чем байтов после заголовка, — `bad size` (лишние байты после тела допустимы);
4. сумма тела не совпала — `bad crc`;
5. версия не больше установленной — `old version`.

Всё верно — `ok version V size S`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    uint8_t image[256];
    unsigned installed, b;
    uint32_t n = 0u;

    if (scanf("%u", &installed) != 1) {
        return 1;
    }
    while (n < 256u && scanf("%x", &b) == 1) {
        image[n++] = (uint8_t)b;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define HEADER 10u
#define MAGIC  0xB007C0DEu

static uint16_t crc16(const uint8_t data[], uint32_t length)
{
    uint16_t crc = 0xFFFFu;

    for (uint32_t i = 0u; i < length; i++) {
        crc ^= (uint16_t)((uint32_t)data[i] << 8);
        for (uint32_t bit = 0u; bit < 8u; bit++) {
            crc = ((crc & 0x8000u) != 0u) ? (uint16_t)(((uint32_t)crc << 1) ^ 0x1021u) : (uint16_t)((uint32_t)crc << 1);
        }
    }
    return crc;
}

/* A little-endian number of count bytes. */
static uint32_t le(const uint8_t p[], uint32_t count)
{
    uint32_t value = 0u;

    for (uint32_t i = count; i > 0u; i--) {
        value = (value << 8) | p[i - 1u];
    }
    return value;
}

int main(void)
{
    uint8_t image[256];
    unsigned installed, b;
    uint32_t n = 0u;

    if (scanf("%u", &installed) != 1) {
        return 1;
    }
    while (n < 256u && scanf("%x", &b) == 1) {
        image[n++] = (uint8_t)b;
    }
    if (n < HEADER) {
        printf("short\n");
    } else if (le(&image[0], 4u) != MAGIC) {
        printf("bad magic\n");
    } else {
        uint32_t version = le(&image[4], 2u), size = le(&image[6], 2u), crc = le(&image[8], 2u);

        if ((size == 0u) || (size > (n - HEADER))) {
            printf("bad size\n");
        } else if (crc16(&image[HEADER], size) != crc) {
            printf("bad crc\n");
        } else if (version <= installed) {
            printf("old version\n");
        } else {
            printf("ok version %u size %u\n", (unsigned)version, (unsigned)size);
        }
    }
    return 0;
}
---tests
stdin: 3\nDE C0 07 B0 04 00 05 00 04 93 01 02 03 04 05
stdout:
ok version 4 size 5
===
stdin: 3\nDE C0 07 B0 04 00 05 00 05 93 01 02 03 04 05
stdout:
bad crc
===
stdin: 3\nDE C0 07 B1 04 00 05 00 04 93 01 02 03 04 05
stdout:
bad magic
===
stdin: 4\nDE C0 07 B0 04 00 05 00 04 93 01 02 03 04 05
stdout:
old version
===
stdin: 3\nDE C0 07 B0 05 00 06 00 04 93 01 02 03 04 05
stdout:
bad size
===
stdin: 1\nDE C0
stdout:
short
===
stdin: 2\nDE C0 07 B0 07 00 03 00 4A BF 10 20 30 FF FF FF
stdout:
ok version 7 size 3
---hint
Число младшим байтом вперёд собирают с конца: `value = (value << 8) | p[i]` для `i` от старшего байта к младшему. Для проверки CRC: от байтов `31 32 33 34 35 36 37 38 39` (строка "123456789") должно получиться 0x29B1.
````

````task
id: emb-ex-4-14
title: Упражнение E4-14. Приём по блокам
---
Загрузчик принимает образ размером `size` байт (до 64) блоками `номер длина байт… сумма`, все числа десятичные; `сумма` — сумма байтов блока по модулю 256. Блоки нумеруются с 0. Ответ на каждый блок:

- сумма не сошлась — `NAK n`;
- блок с ожидаемым номером — записать его байты в образ подряд и `ACK n`; если байты вышли бы за `size` — `ABORT` и конец приёма;
- повтор последнего принятого блока (номер на 1 меньше ожидаемого) — `ACK n` без записи;
- любой другой номер — `ABORT` и конец приёма.

Как только принято ровно `size` байт — `DONE` и байты образа в шестнадцатеричном виде, приём окончен. Если ввод кончился раньше — `INCOMPLETE получено/size`.

Ввод: `size`, затем блоки.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned size;

    if (scanf("%u", &size) != 1 || size > 64u) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

int main(void)
{
    uint8_t image[64], block[256];
    unsigned size, number, length, sum, b;
    uint32_t received = 0u, expected = 0u;
    bool finished = false;

    if (scanf("%u", &size) != 1 || size > 64u) {
        return 1;
    }
    while (!finished && scanf("%u %u", &number, &length) == 2 && length <= 256u) {
        uint32_t total = 0u;
        bool complete = true;

        for (uint32_t i = 0u; (i < length) && complete; i++) {
            complete = scanf("%u", &b) == 1;
            block[i] = (uint8_t)b;
            total += b;
        }
        if (!complete || scanf("%u", &sum) != 1) {
            break;
        }
        if ((total & 0xFFu) != sum) {
            printf("NAK %u\n", number);
        } else if ((number == expected) && ((received + length) <= size)) {
            for (uint32_t i = 0u; i < length; i++) {
                image[received + i] = block[i];
            }
            received += length;
            expected++;
            printf("ACK %u\n", number);
        } else if ((expected > 0u) && (number == (expected - 1u))) {
            printf("ACK %u\n", number);         /* our ACK was lost: do not write it twice */
        } else {
            printf("ABORT\n");
            finished = true;
        }
        if (!finished && (received == size)) {
            printf("DONE");
            for (uint32_t i = 0u; i < size; i++) {
                printf(" %02X", (unsigned)image[i]);
            }
            printf("\n");
            finished = true;
        }
    }
    if (!finished) {
        printf("INCOMPLETE %u/%u\n", (unsigned)received, size);
    }
    return 0;
}
---tests
stdin: 6\n0 3 1 2 3 6\n1 3 4 5 6 99\n1 3 4 5 6 15
stdout:
ACK 0
NAK 1
ACK 1
DONE 01 02 03 04 05 06
===
stdin: 5\n0 2 10 20 30\n0 2 10 20 30\n1 2 30 40 70\n2 1 50 50
stdout:
ACK 0
ACK 0
ACK 1
ACK 2
DONE 0A 14 1E 28 32
===
stdin: 4\n0 2 1 1 2\n2 2 5 5 10
stdout:
ACK 0
ABORT
===
stdin: 4\n0 3 1 1 1 3\n1 3 2 2 2 6
stdout:
ACK 0
ABORT
===
stdin: 8\n0 4 255 255 1 1 0
stdout:
ACK 0
INCOMPLETE 4/8
---hint
Храните два числа: сколько байт уже записано и какой номер блока ожидается. Проверка суммы — первой: блок с ошибкой ничего не значит, даже его номер.
````

````task
id: emb-ex-4-15
title: Упражнение E4-15. Два слота и откат
---
Загрузчик с двумя слотами, 0 (A) и 1 (B). В начале: A годен, версия 1, основной; B пуст; пробного слота нет. Напишите четыре функции:

- `on_install(slot, version)`: слот основной — `refused`; версия не больше версии основного — `old version`; иначе слот годен, его версия — `version`, он становится пробным, счётчик попыток 0, вывод `installed X vV`.
- `on_corrupt(slot)`: слот больше не годен; вывода нет.
- `on_boot()`: если есть пробный слот, он годен и попыток меньше 3 — счётчик +1, запустить его: `boot X (try N)`. Иначе, если пробный слот есть, — `rollback` и пробного больше нет. Затем: основной годен — `boot X`; иначе годен другой — он становится основным, `boot X (fallback)`; иначе `halt` и ничего не запущено.
- `on_confirm()`: запущен пробный слот — он становится основным, пробного нет, `confirmed X`; иначе `nothing to confirm`.
---starter
#include <stdio.h>
#include <string.h>

void on_install(int slot, unsigned version)
{
}

void on_corrupt(int slot)
{
}

void on_boot(void)
{
}

void on_confirm(void)
{
}

int main(void)
{
    char cmd[16], name;
    unsigned version;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "install") == 0 && scanf(" %c %u", &name, &version) == 2) {
            on_install(name - 'A', version);
        } else if (strcmp(cmd, "corrupt") == 0 && scanf(" %c", &name) == 1) {
            on_corrupt(name - 'A');
        } else if (strcmp(cmd, "boot") == 0) {
            on_boot();
        } else if (strcmp(cmd, "confirm") == 0) {
            on_confirm();
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

#define NONE      (-1)
#define MAX_TRIES 3u

static bool valid[2] = { true, false };
static unsigned version_of[2] = { 1u, 0u };
static int active = 0;                  /* the confirmed slot */
static int trial = NONE;                /* the slot on probation */
static unsigned tries;
static int running = NONE;              /* what the last boot started */

static char letter(int slot)
{
    return (char)('A' + slot);
}

void on_install(int slot, unsigned version)
{
    if (slot == active) {
        printf("refused\n");
    } else if (version <= version_of[active]) {
        printf("old version\n");        /* anti-rollback */
    } else {
        valid[slot] = true;
        version_of[slot] = version;
        trial = slot;
        tries = 0u;
        printf("installed %c v%u\n", letter(slot), version);
    }
}

void on_corrupt(int slot)
{
    valid[slot] = false;
}

void on_boot(void)
{
    if ((trial != NONE) && valid[trial] && (tries < MAX_TRIES)) {
        tries++;
        running = trial;
        printf("boot %c (try %u)\n", letter(trial), tries);
    } else {
        if (trial != NONE) {
            printf("rollback\n");
            trial = NONE;
        }
        if (valid[active]) {
            running = active;
            printf("boot %c\n", letter(active));
        } else if (valid[1 - active]) {
            active = 1 - active;
            running = active;
            printf("boot %c (fallback)\n", letter(active));
        } else {
            running = NONE;
            printf("halt\n");
        }
    }
}

void on_confirm(void)
{
    if ((running != NONE) && (running == trial)) {
        active = trial;
        trial = NONE;
        printf("confirmed %c\n", letter(active));
    } else {
        printf("nothing to confirm\n");
    }
}

int main(void)
{
    char cmd[16], name;
    unsigned version;

    while (scanf("%15s", cmd) == 1) {
        if (strcmp(cmd, "install") == 0 && scanf(" %c %u", &name, &version) == 2) {
            on_install(name - 'A', version);
        } else if (strcmp(cmd, "corrupt") == 0 && scanf(" %c", &name) == 1) {
            on_corrupt(name - 'A');
        } else if (strcmp(cmd, "boot") == 0) {
            on_boot();
        } else if (strcmp(cmd, "confirm") == 0) {
            on_confirm();
        }
    }
    return 0;
}
---tests
stdin: boot\ninstall B 2\nboot\nconfirm\nboot\ninstall A 3\nboot
stdout:
boot A
installed B v2
boot B (try 1)
confirmed B
boot B
installed A v3
boot A (try 1)
===
stdin: install A 5\ninstall B 1\ninstall B 2\nboot\nboot\nboot\nboot\nconfirm\nboot
stdout:
refused
old version
installed B v2
boot B (try 1)
boot B (try 2)
boot B (try 3)
rollback
boot A
nothing to confirm
boot A
===
stdin: install B 2\ncorrupt B\nboot\ncorrupt A\nboot\nconfirm
stdout:
installed B v2
rollback
boot A
halt
nothing to confirm
===
stdin: install B 2\nboot\nconfirm\ncorrupt B\nboot
stdout:
installed B v2
boot B (try 1)
confirmed B
boot A (fallback)
---hint
Достаточно пяти переменных: годность и версия слотов, основной слот, пробный слот (или «нет»), счётчик попыток и запущенный слот. Откат — это просто «пробного больше нет», дальше обычный выбор основного.
````
