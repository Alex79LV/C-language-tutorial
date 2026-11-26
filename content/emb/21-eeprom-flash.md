---
id: emb-4-3
title: EEPROM и флеш-память
summary: Энергонезависимая память — EEPROM, флеш, внешние микросхемы, почему во флеш биты меняются только из 1 в 0 и стирают страницу, время записи, ресурс перезаписи и расчёт срока, запись только изменившегося, журнал по кругу с номерами, выход питания посреди записи и порядок записи, настройки во флеш-странице.
sources: AVR-LIBC в журнале «Программирование на Си для AVR», статья 14 (eeprom.h: eeprom_read_byte, eeprom_update_byte, EEMEM; boot.h); Ward H. «Intermediate C Programming for the PIC Microcontroller» (2020), гл. 7 («Using the EEPROM Inside the 18f4525»); Тарасов А. «Си для встраиваемых систем» (2019), «Где хранить настройки?»
---

## Где хранить то, что переживёт выключение

ОЗУ теряет содержимое без питания. Настройки, калибровку, счётчик моточасов и журнал отказов держат в **энергонезависимой** памяти:

| Память | Стирание | Запись | Ресурс | Где |
|---|---|---|---|---|
| EEPROM | по байту | миллисекунды на байт | около 100 000 циклов | внутри старых МК, отдельные микросхемы I2C и SPI |
| флеш | страницами по 1–2 КБ | десятки микросекунд на слово | около 10 000 циклов | память программы любого МК |
| FRAM | не нужно | как ОЗУ | практически без предела | отдельные микросхемы, дороже |
| ОЗУ с батарейкой | не нужно | как ОЗУ | без предела | несколько резервных регистров часов |

В современных микроконтроллерах EEPROM часто **нет**, и настройки кладут в отдельные страницы флеш-памяти программы. На странице, где лежит код, держать их нельзя: стирание уничтожит и код.

## Только из 1 в 0

Флеш стирают **страницей**, после стирания все биты равны 1 (байт 0xFF). Запись умеет только сбрасывать биты в 0. Записать в ячейку другое значение без стирания нельзя — получится побитовое «и» старого и нового:

```c debug
#include <stdio.h>
#include <stdint.h>

#define PAGE_SIZE 4u

static uint8_t page[PAGE_SIZE];

static void flash_erase(void)
{
    for (uint32_t i = 0u; i < PAGE_SIZE; i++) {
        page[i] = 0xFFu;
    }
}

/* Programming can only clear bits. */
static void flash_program(uint32_t address, uint8_t value)
{
    page[address] &= value;
}

int main(void)
{
    flash_erase();
    flash_program(0u, 0x5Au);
    printf("after 0x5A: 0x%02X\n", (unsigned)page[0]);
    flash_program(0u, 0xA5u);
    printf("after 0xA5: 0x%02X\n", (unsigned)page[0]);
    flash_erase();
    flash_program(0u, 0xA5u);
    printf("erased, then 0xA5: 0x%02X\n", (unsigned)page[0]);
    return 0;
}
```

Отсюда два следствия. Стёртая ячейка узнаётся по значению 0xFF (0xFFFF, 0xFFFFFFFF), поэтому такое значение не должно быть **настоящими** данными. А одну ячейку можно дописывать несколько раз, если только сбрасывать биты: так делают флаги «запись завершена» и «запись устарела».

## Ресурс

Каждое стирание чуть-чуть изнашивает ячейки. Ресурс — тысячи или сотни тысяч циклов, и это **мало**, если писать часто:

```c
#include <stdio.h>
#include <stdint.h>

#define CYCLES        100000u           /* erase cycles of the memory */
#define SAVES_PER_DAY 1440u             /* once a minute */

int main(void)
{
    static const uint32_t slots[] = { 1u, 8u, 64u };

    for (uint32_t i = 0u; i < 3u; i++) {
        uint32_t days = (CYCLES * slots[i]) / SAVES_PER_DAY;

        printf("%2u slots: %6u days\n", (unsigned)slots[i], (unsigned)days);
    }
    return 0;
}
```

Если раз в минуту писать в одну и ту же ячейку, память кончится за два с небольшим месяца. Что с этим делают:

- **не писать одинаковое**: перед записью сравнить с тем, что уже лежит (в avr-libc для этого есть `eeprom_update_byte`, в отличие от `eeprom_write_byte`);
- **писать реже**: держать значение в ОЗУ и сохранять по событию — при изменении настроек пользователем, при падении напряжения питания, раз в час;
- **размазать** записи по многим ячейкам — журнал по кругу.

## Журнал по кругу

Вместо одной ячейки берут область из многих **записей**. Новая запись идёт в следующую свободную, а когда место кончилось, стирают страницу и начинают заново. Каждая запись несёт **номер** — после запуска программа находит запись с наибольшим номером:

```c debug
#include <stdio.h>
#include <stdint.h>

#define SLOTS  6u
#define ERASED 0xFFFFFFFFu

typedef struct {
    uint32_t seq;                       /* grows with every save */
    uint32_t value;
    uint32_t check;                     /* ~value: catches a half-written record */
} record_t;

/* The state of the area after a reset: three saves, the third one was cut by a power loss. */
static const record_t area[SLOTS] = {
    { 41u, 500u, ~500u },
    { 42u, 510u, ~510u },
    { 43u, 520u, 0xFFFFFFFFu },
    { ERASED, ERASED, ERASED },
    { ERASED, ERASED, ERASED },
    { ERASED, ERASED, ERASED }
};

int main(void)
{
    int32_t latest = -1;

    for (uint32_t i = 0u; i < SLOTS; i++) {
        const record_t *r = &area[i];

        if ((r->seq != ERASED) && (r->check == ~r->value)) {
            if ((latest < 0) || (r->seq > area[latest].seq)) {
                latest = (int32_t)i;
            }
        } else if (r->seq != ERASED) {
            printf("slot %u is damaged\n", (unsigned)i);
        } else {
            /* free */
        }
    }
    if (latest >= 0) {
        printf("value %u from slot %d\n", (unsigned)area[latest].value, (int)latest);
    }
    return 0;
}
```

С 32-битным номером переполнения можно не бояться. С 8- или 16-битным номер рано или поздно перейдёт через ноль — тогда «новее» значит «разность номеров по модулю меньше половины диапазона», как при сравнении времени в уроке [Время и главный цикл](#/l/emb-2-6).

## Питание пропало посреди записи

Запись — не мгновенная операция, и питание может исчезнуть в любой её точке. Последствия: наполовину записанная запись или стёртая страница без нового содержимого. Правила:

1. **Сначала данные, потом отметка.** Запись считается действительной, только если в ней сошлась контрольная сумма (урок [Защита данных](#/l/emb-3-2)) или стоит флаг «готово», который пишут последним.
2. **Старое не трогают, пока новое не записано.** Две страницы по очереди: новая копия пишется в другую страницу, и только после проверки стирается старая. Тогда при любом сбое одна из копий цела (урок [Надёжность](#/l/firmware-reliability)).
3. **Проверка после записи.** Прочитать записанное и сравнить: ячейки изношенной памяти перестают держать значение.
4. **Запас энергии.** Если сохранение идёт по сигналу «питание падает», конденсатора должно хватить на всю запись — время записи берут из описания микросхемы с запасом.

## Время записи

Запись байта EEPROM занимает несколько миллисекунд, стирание страницы флеш — десятки. Всё это время память занята, а у многих МК во время записи во флеш **останавливается** и выполнение кода из неё. Поэтому:

- запись не делают в обработчике прерывания;
- блок настроек сохраняют по частям из главного цикла, проверяя флаг готовности, а не ждут в цикле;
- сторожевой таймер учитывает самое долгое стирание.

```c norun
/* avr-libc: the variable is placed in EEPROM, reading and writing go through functions. */
#include <avr/eeprom.h>

EEMEM uint16_t saved_limit;                      /* an address in EEPROM, not in RAM */

uint16_t limit = eeprom_read_word(&saved_limit);
eeprom_update_word(&saved_limit, limit);         /* writes only if the value differs */
```

```quiz
? Чему равен байт стёртой флеш-памяти?
+ 0xFF
- 0x00
- случайному значению

? Во флеш записано 0xF0, затем без стирания записывают 0x3C. Что будет в ячейке? Ответ в шестнадцатеричном виде, как 0x..
= 0x30

? Ресурс 10 000 стираний, запись раз в 10 минут в одну страницу. Сколько примерно дней она проживёт?
= 69

? Почему флаг «запись готова» пишут последним?
+ если питание пропадёт раньше, неполная запись не будет принята за верную
- так быстрее
- флаг нельзя записать до данных

? Зачем перед записью сравнивать новое значение с сохранённым?
+ чтобы не тратить ресурс на одинаковое
- запись без этого невозможна
- чтобы проверить контрольную сумму
```

## Упражнения

````task
id: emb-ex-4-5
title: Упражнение E4-5. Последняя запись в кольце
---
Область журнала — до 16 записей `seq value check` (16-битные числа). Номер `seq` растёт на 1 при каждом сохранении и после 65535 переходит в 0, а записи идут по кругу. Запись **верна**, если `check == (seq + value) % 65536`. Стёртая ячейка — три числа 65535.

Напишите `int find_latest(const record_t r[], int n)` — номер самой новой верной записи или −1. Запись `a` новее `b`, если `(uint16_t)(a.seq − b.seq)` от 1 до 32767.

Ввод: число записей и записи. Вывод: `slot N: value V` или `empty`.
---starter
#include <stdio.h>
#include <stdint.h>

typedef struct {
    uint16_t seq, value, check;
} record_t;

int find_latest(const record_t r[], int n)
{
    return -1;
}

int main(void)
{
    record_t r[16];
    unsigned seq, value, check;
    int n;

    if (scanf("%d", &n) != 1 || n < 1 || n > 16) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%u %u %u", &seq, &value, &check) != 3) {
            return 1;
        }
        r[i].seq = (uint16_t)seq;
        r[i].value = (uint16_t)value;
        r[i].check = (uint16_t)check;
    }
    int k = find_latest(r, n);

    if (k < 0) {
        printf("empty\n");
    } else {
        printf("slot %d: value %u\n", k, (unsigned)r[k].value);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

typedef struct {
    uint16_t seq, value, check;
} record_t;

static bool is_valid(const record_t *r)
{
    return r->check == (uint16_t)((uint32_t)r->seq + (uint32_t)r->value);
}

/* a is newer than b: the difference modulo 65536 is in 1..32767. */
static bool is_newer(uint16_t a, uint16_t b)
{
    uint16_t d = (uint16_t)(a - b);

    return (d != 0u) && (d < 32768u);
}

int find_latest(const record_t r[], int n)
{
    int latest = -1;

    for (int i = 0; i < n; i++) {
        if (is_valid(&r[i]) && ((latest < 0) || is_newer(r[i].seq, r[latest].seq))) {
            latest = i;
        }
    }
    return latest;
}

int main(void)
{
    record_t r[16];
    unsigned seq, value, check;
    int n;

    if (scanf("%d", &n) != 1 || n < 1 || n > 16) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%u %u %u", &seq, &value, &check) != 3) {
            return 1;
        }
        r[i].seq = (uint16_t)seq;
        r[i].value = (uint16_t)value;
        r[i].check = (uint16_t)check;
    }
    int k = find_latest(r, n);

    if (k < 0) {
        printf("empty\n");
    } else {
        printf("slot %d: value %u\n", k, (unsigned)r[k].value);
    }
    return 0;
}
---tests
stdin: 5\n7 100 107\n8 105 113\n9 111 999\n65535 65535 65535\n6 90 96
stdout:
slot 1: value 105
===
stdin: 4\n1 4 5\n2 9 11\n65534 1 65535\n65535 2 1
stdout:
slot 1: value 9
===
stdin: 3\n65535 65535 65535\n65535 65535 65535\n65535 65535 65535
stdout:
empty
===
stdin: 1\n500 20 520
stdout:
slot 0: value 20
---hint
Сравнивать номера обычным `>` нельзя: после перехода через ноль 1 новее 65535. Вычислите разность в `uint16_t` и посмотрите, меньше ли она половины диапазона.
````

````task
id: emb-ex-4-6
title: Упражнение E4-6. Настройка во флеш-странице
---
Страница флеш-памяти из 8 ячеек по 16 бит; стёртая ячейка — 0xFFFF; модель страницы дана. Храним одно значение (0…65534).

- `uint16_t settings_load(void)` — значение из **последней** записанной ячейки; страница пуста — 0.
- `int settings_save(uint16_t value)` — если значение равно сохранённому, ничего не писать и вернуть −1. Иначе записать в первую стёртую ячейку и вернуть её номер. Свободных нет — стереть страницу и записать в ячейку 0.

Свободную ячейку ищите в самой странице: после перезапуска переменных в ОЗУ не будет.
---starter
#include <stdio.h>
#include <stdint.h>

#define SLOTS  8
#define ERASED 0xFFFFu

static uint16_t page[SLOTS] = { ERASED, ERASED, ERASED, ERASED, ERASED, ERASED, ERASED, ERASED };
static unsigned erases;

static void flash_erase(void)
{
    for (int i = 0; i < SLOTS; i++) {
        page[i] = ERASED;
    }
    erases++;
}

static void flash_write(int slot, uint16_t value)
{
    if (page[slot] != ERASED) {
        printf("ERROR: slot %d is not erased\n", slot);
    }
    page[slot] &= value;
}

uint16_t settings_load(void)
{
    return 0u;
}

int settings_save(uint16_t value)
{
    return -1;
}

int main(void)
{
    unsigned value;

    while (scanf("%u", &value) == 1) {
        int slot = settings_save((uint16_t)value);

        printf("%u: slot %d, erases %u, load %u\n", value, slot, erases, (unsigned)settings_load());
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define SLOTS  8
#define ERASED 0xFFFFu

static uint16_t page[SLOTS] = { ERASED, ERASED, ERASED, ERASED, ERASED, ERASED, ERASED, ERASED };
static unsigned erases;

static void flash_erase(void)
{
    for (int i = 0; i < SLOTS; i++) {
        page[i] = ERASED;
    }
    erases++;
}

static void flash_write(int slot, uint16_t value)
{
    if (page[slot] != ERASED) {
        printf("ERROR: slot %d is not erased\n", slot);
    }
    page[slot] &= value;
}

/* The number of written slots: they are filled from the start, so it is also the first free one. */
static int used_slots(void)
{
    int used = 0;

    while ((used < SLOTS) && (page[used] != ERASED)) {
        used++;
    }
    return used;
}

uint16_t settings_load(void)
{
    int used = used_slots();

    return (used == 0) ? 0u : page[used - 1];
}

int settings_save(uint16_t value)
{
    int slot = -1;

    if (value != settings_load()) {
        slot = used_slots();
        if (slot == SLOTS) {
            flash_erase();
            slot = 0;
        }
        flash_write(slot, value);
    }
    return slot;
}

int main(void)
{
    unsigned value;

    while (scanf("%u", &value) == 1) {
        int slot = settings_save((uint16_t)value);

        printf("%u: slot %d, erases %u, load %u\n", value, slot, erases, (unsigned)settings_load());
    }
    return 0;
}
---tests
stdin: 5 5 7 7 7 9
stdout:
5: slot 0, erases 0, load 5
5: slot -1, erases 0, load 5
7: slot 1, erases 0, load 7
7: slot -1, erases 0, load 7
7: slot -1, erases 0, load 7
9: slot 2, erases 0, load 9
===
stdin: 1 2 3 4 5 6 7 8 9 10 10 11
stdout:
1: slot 0, erases 0, load 1
2: slot 1, erases 0, load 2
3: slot 2, erases 0, load 3
4: slot 3, erases 0, load 4
5: slot 4, erases 0, load 5
6: slot 5, erases 0, load 6
7: slot 6, erases 0, load 7
8: slot 7, erases 0, load 8
9: slot 0, erases 1, load 9
10: slot 1, erases 1, load 10
10: slot -1, erases 1, load 10
11: slot 2, erases 1, load 11
===
stdin: 0 300
stdout:
0: slot -1, erases 0, load 0
300: slot 0, erases 0, load 300
---hint
Ячейки заполняются подряд, поэтому число записанных ячеек — это и номер первой свободной, и (минус один) номер последней записанной.
````
