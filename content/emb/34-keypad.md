---
id: emb-6-1
title: Матричная клавиатура
summary: Шестнадцать кнопок на восьми выводах: сканирование строк, подтяжка столбцов, таблица символов, ложные нажатия при трёх клавишах и диоды против них, подавление дребезга для каждой клавиши.
sources: White E. «Making Embedded Systems», 2-е изд. (2024), гл. 8 «Putting Together a System» (Key Matrices); Jiménez M., Palomera R., Couvertier I. «Introduction to Embedded Systems Using Microcontrollers and the MSP430» (2014), 8.3.11 «Interfacing Keypads»
---

Эта часть — о внешних устройствах, которые встречаются почти в каждом приборе: клавиатура, семисегментный индикатор, энкодер, шаговый двигатель, символьный дисплей. Нужны урок [Регистры и выводы](#/l/gpio-registers) (вывод, ввод, дребезг) и трек «Работа с битами». Как и в части 5, каждое устройство здесь — **модель на Си** внутри программы: функция, которая ведёт себя как микросхема или кнопки на плате. Ваш код обращается к ней так же, как обращался бы к регистрам, поэтому программы выполняются и в браузере, и в gcc.

## Восемь выводов на шестнадцать кнопок

Если каждую кнопку подключить к своему выводу, клавиатура 4×4 займёт 16 выводов. В **матрице** кнопки стоят на пересечениях четырёх строк и четырёх столбцов: нажатая кнопка соединяет свою строку со своим столбцом. Выводов нужно `M + N = 8`, а для клавиатуры 8×8 — 16 вместо 64.

Столбцы — входы с подтяжкой к питанию: без нажатия они читаются как 1. Строки — выходы. Программа по очереди **опускает одну строку в 0** и читает столбцы: если в столбце 0, значит, нажата кнопка на пересечении этой строки и этого столбца.

```
          col0  col1  col2  col3      (inputs, pulled up to 1)
           |     |     |     |
row0 ------1-----2-----3-----A
row1 ------4-----5-----6-----B
row2 ------7-----8-----9-----C
row3 ------*-----0-----#-----D
(outputs: one row is driven to 0, the others are switched to inputs)
```

Остальные строки на время опроса переводят во вход — в «третье состояние». Если оставить их выходами с единицей, то две нажатые кнопки одного столбца замкнут выход с нулём на выход с единицей.

## Сканирование

В программе ниже `hw_keys` и `read_cols` — это «железо»: какие кнопки нажаты и что увидит порт столбцов, когда опущена одна строка. Остальное — драйвер, как на настоящей плате.

```c
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: a 4x4 keypad without diodes */
static uint16_t hw_keys;                /* bit r*4+c: the key in row r, column c is pressed */

/* Column inputs while row `row` is driven low and the other rows float.
   A pressed key connects its row and its column; current can also go
   through several pressed keys. Returns 4 bits, 0 = the column is low. */
static uint8_t read_cols(unsigned row)
{
    unsigned rows = 1u << row, cols = 0u;

    for (unsigned pass = 0u; pass < 4u; pass++) {
        for (unsigned r = 0u; r < 4u; r++) {
            if ((rows & (1u << r)) != 0u) {
                cols |= (hw_keys >> (r * 4u)) & 0xFu;
            }
        }
        for (unsigned r = 0u; r < 4u; r++) {
            if (((hw_keys >> (r * 4u)) & cols) != 0u) {
                rows |= 1u << r;
            }
        }
    }
    return (uint8_t)(~cols & 0xFu);
}

/* ---- the driver */
static const char keymap[17] = "123A456B789C*0#D";

/* Scans all rows; returns bit r*4+c for every key seen pressed. */
static uint16_t scan(void)
{
    uint16_t seen = 0u;

    for (unsigned r = 0u; r < 4u; r++) {
        uint8_t cols = read_cols(r);    /* on real hardware: wait a few us first */

        for (unsigned c = 0u; c < 4u; c++) {
            if ((cols & (1u << c)) == 0u) {
                seen |= (uint16_t)(1u << (r * 4u + c));
            }
        }
    }
    return seen;
}

static void show(const char *pressed)
{
    uint16_t seen;

    hw_keys = 0u;
    for (const char *p = pressed; *p != '\0'; p++) {
        for (unsigned k = 0u; k < 16u; k++) {
            if (keymap[k] == *p) {
                hw_keys |= (uint16_t)(1u << k);
            }
        }
    }
    seen = scan();
    printf("pressed %-4s seen ", pressed);
    for (unsigned k = 0u; k < 16u; k++) {
        if ((seen & (1u << k)) != 0u) {
            putchar(keymap[k]);
        }
    }
    putchar('\n');
}

int main(void)
{
    show("5");
    show("1D");
    show("12");
    show("125");                        /* three corners of a rectangle */
    return 0;
}
```

Одна и две кнопки читаются верно, а три кнопки `1`, `2`, `5` дают лишнюю `4` — **ложное нажатие** (*ghosting*). Когда опущена строка 1, ток идёт от неё через `5` в столбец 1, через `2` в строку 0, через `1` в столбец 0. Столбец 0 становится нулём, и программа «видит» кнопку на пересечении строки 1 и столбца 0 — это `4`.

Обратите внимание на комментарий в `scan()`: после переключения строки линиям нужно несколько микросекунд, чтобы перезарядить ёмкость проводов. На настоящей плате между записью строки и чтением столбцов делают короткую паузу, иначе прочитается прошлое состояние.

## Диоды и запрет прямоугольников

Ложное нажатие появляется, когда нажаты **три угла прямоугольника** строк и столбцов: четвёртый угол программа увидит, даже если он не нажат. Есть два выхода.

- **Диод последовательно с каждой кнопкой.** Ток идёт только от столбца к опущенной строке и не может вернуться через другую кнопку обратно. Так устроены игровые и музыкальные клавиатуры, где важны любые сочетания клавиш (*N-key rollover*).
- **Запрет в программе.** Если в результате сканирования есть прямоугольник с тремя или четырьмя нажатыми углами, программа не знает, какие из них настоящие, и не меняет состояние клавиш, пока прямоугольник не исчезнет. Так делают дешёвые клавиатуры: две любые клавиши читаются верно, три — не всегда.

Для числового пульта прибора обычно хватает простого правила: **принимать только одну клавишу**. Если нажато больше, ничего не делать.

## Дребезг для каждой клавиши

Контакт кнопки дребезжит несколько миллисекунд (урок [Регистры и выводы](#/l/gpio-registers)). В матрице дребезг подавляют для **каждой клавиши отдельно**: клавиатуру сканируют по таймеру раз в 5–10 мс, и клавиша считается нажатой, когда она видна в нескольких сканированиях подряд. Удобно хранить счётчик на клавишу:

```c
#include <stdio.h>
#include <stdint.h>

#define STABLE 3u                       /* scans in a row */

static uint8_t count[16];               /* scans in a row that disagree with `state` */
static uint16_t state;                  /* debounced: bit k = key k is down */

/* Feeds one raw scan; returns the keys whose debounced state changed. */
static uint16_t debounce(uint16_t raw)
{
    uint16_t changed = 0u;

    for (unsigned k = 0u; k < 16u; k++) {
        uint16_t bit = (uint16_t)(1u << k);

        if (((unsigned)(raw ^ state) & bit) == 0u) {
            count[k] = 0u;              /* agrees: nothing to do */
        } else if (++count[k] >= STABLE) {
            count[k] = 0u;
            state ^= bit;
            changed |= bit;
        }
    }
    return changed;
}

int main(void)
{
    /* key 5 (bit 5) bounces, then stays down, then is released */
    static const uint16_t raw[] = { 0x0000u, 0x0020u, 0x0000u, 0x0020u, 0x0020u,
                                    0x0020u, 0x0020u, 0x0000u, 0x0000u, 0x0000u };

    for (unsigned t = 0u; t < sizeof raw / sizeof raw[0]; t++) {
        uint16_t changed = debounce(raw[t]);

        if ((changed & 0x0020u) != 0u) {
            printf("scan %u: key 5 %s\n", t, (state & 0x0020u) != 0u ? "down" : "up");
        }
    }
    return 0;
}
```

Кнопка дважды мелькнула в сканированиях 1 и 3, но нажатием считается только с пятого сканирования, когда она видна три раза подряд. Задержка реакции — `STABLE` периодов сканирования: при 5 мс это 15 мс, человек её не замечает.

Ещё две вещи, которые ожидает пользователь:

- **Автоповтор**: если клавиша держится дольше 500 мс, она «нажимается» снова каждые 100 мс. Это ещё один счётчик времени удержания.
- **Событие, а не состояние**: прикладной код получает «нажата 5», «отпущена 5» через очередь (урок [Очереди](#/l/emb-5-5)), а не опрашивает матрицу сам.

```quiz
? Сколько выводов нужно матричной клавиатуре 3×4?
+ 7
- 12
- 4

? Почему не опрашиваемые строки переводят во вход, а не держат в единице?
+ чтобы две нажатые кнопки одного столбца не замкнули выход 0 на выход 1
- чтобы сэкономить энергию
- так быстрее читать столбцы

? При каком сочетании нажатых клавиш матрица без диодов покажет лишнюю?
+ три угла прямоугольника из двух строк и двух столбцов
- две клавиши в одной строке
- две клавиши в разных строках и разных столбцах

? Как подавляют дребезг в матрице?
+ для каждой клавиши отдельно: она должна быть видна в нескольких сканированиях подряд
- одной задержкой после любого изменения
- конденсатором на каждом столбце, программно ничего не делают
```

## Упражнения

````task
id: emb-ex-6-1
title: Упражнение E6-1. Опрос клавиатуры
---
Клавиатура 4×4 из урока сканируется раз в тик. Ввод: число тиков `N` (до 60), затем `N` слов — что нажато на этом тике: символы клавиш (`5`, `12`, `*#`) или `-`, если ничего не нажато.

Напишите `scan()`, который опрашивает все строки через `read_cols()`, и подавление дребезга: клавиша меняет состояние, когда новое состояние видно в **трёх** сканированиях подряд. Печатайте каждое изменение строкой `T: down K` или `T: up K` (`T` — тик с нуля, `K` — символ клавиши); если на одном тике меняется несколько клавиш, печатайте их в порядке `keymap`.

Модель клавиатуры (`hw_keys`, `read_cols`) и разбор ввода уже написаны. Клавиатура в этом упражнении с диодами: ложных нажатий нет.
---starter
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: a 4x4 keypad with diodes */
static uint16_t hw_keys;                /* bit r*4+c: the key in row r, column c is pressed */

/* Column inputs while row `row` is driven low; 0 = a key connects the column to this row. */
static uint8_t read_cols(unsigned row)
{
    return (uint8_t)(~(hw_keys >> (row * 4u)) & 0xFu);
}

static const char keymap[17] = "123A456B789C*0#D";

/* Scans the rows with read_cols(); returns bit r*4+c for every key seen. */
static uint16_t scan(void)
{
    return 0u;                          /* your code */
}

int main(void)
{
    unsigned n;
    char word[20];

    if (scanf("%u", &n) != 1) {
        return 1;
    }
    for (unsigned t = 0u; t < n && scanf("%19s", word) == 1; t++) {
        hw_keys = 0u;
        for (const char *p = word; *p != '\0'; p++) {
            for (unsigned k = 0u; k < 16u; k++) {
                if (keymap[k] == *p) {
                    hw_keys |= (uint16_t)(1u << k);
                }
            }
        }
        (void)scan();                   /* your code: debounce and print the changes */
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: a 4x4 keypad with diodes */
static uint16_t hw_keys;                /* bit r*4+c: the key in row r, column c is pressed */

/* Column inputs while row `row` is driven low; 0 = a key connects the column to this row. */
static uint8_t read_cols(unsigned row)
{
    return (uint8_t)(~(hw_keys >> (row * 4u)) & 0xFu);
}

static const char keymap[17] = "123A456B789C*0#D";

#define STABLE 3u

static uint8_t count[16];
static uint16_t state;

/* Scans the rows with read_cols(); returns bit r*4+c for every key seen. */
static uint16_t scan(void)
{
    uint16_t seen = 0u;

    for (unsigned r = 0u; r < 4u; r++) {
        uint8_t cols = read_cols(r);

        for (unsigned c = 0u; c < 4u; c++) {
            if ((cols & (1u << c)) == 0u) {
                seen |= (uint16_t)(1u << (r * 4u + c));
            }
        }
    }
    return seen;
}

/* Feeds one scan; prints the keys whose debounced state changed. */
static void debounce(unsigned t, uint16_t raw)
{
    for (unsigned k = 0u; k < 16u; k++) {
        uint16_t bit = (uint16_t)(1u << k);

        if (((unsigned)(raw ^ state) & bit) == 0u) {
            count[k] = 0u;
        } else if (++count[k] >= STABLE) {
            count[k] = 0u;
            state ^= bit;
            printf("%u: %s %c\n", t, ((unsigned)state & bit) != 0u ? "down" : "up", keymap[k]);
        }
    }
}

int main(void)
{
    unsigned n;
    char word[20];

    if (scanf("%u", &n) != 1) {
        return 1;
    }
    for (unsigned t = 0u; t < n && scanf("%19s", word) == 1; t++) {
        hw_keys = 0u;
        for (const char *p = word; *p != '\0'; p++) {
            for (unsigned k = 0u; k < 16u; k++) {
                if (keymap[k] == *p) {
                    hw_keys |= (uint16_t)(1u << k);
                }
            }
        }
        debounce(t, scan());
    }
    return 0;
}
---rules
require /read_cols\s*\(\s*\w+\s*\)/ Read the columns with read_cols() for every row
forbid /hw_keys\s*&|&\s*hw_keys/ Do not look at hw_keys directly: scan the matrix
---tests
stdin: 10 - 5 - 5 5 5 5 - - -
stdout:
5: down 5
9: up 5
===
stdin: 12 1 1 12 12 12 2 2 2 - - - -
stdout:
2: down 1
4: down 2
7: up 1
10: up 2
===
stdin: 9 *# *# *# # *# # # - #
stdout:
2: down *
2: down #
7: up *
---hint
`scan()` — два вложенных цикла: по строкам вызывайте `read_cols(r)`, по столбцам проверяйте нулевые биты. Для дребезга заведите счётчик на каждую из 16 клавиш: если бит скана совпадает с состоянием — обнулить счётчик, иначе увеличить и на третьем разе переключить состояние и напечатать.
````

````task
id: emb-ex-6-2
title: Упражнение E6-2. Запрет прямоугольников
---
Клавиатура без диодов, как в уроке. Ввод: несколько слов — наборы нажатых клавиш (`5`, `125`, `-` — ничего).

Для каждого набора программа сканирует матрицу (`scan()` уже написан) и печатает одну строку:

- `ambiguous` — если в результате сканирования есть прямоугольник: две строки и два столбца, у которых нажаты **три или четыре** угла;
- иначе символы увиденных клавиш в порядке `keymap`, или `none`, если не видно ничего.

Напишите `ambiguous(mask)`, которая ищет такие прямоугольники в 16-битной маске сканирования.
---starter
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: a 4x4 keypad without diodes */
static uint16_t hw_keys;

static uint8_t read_cols(unsigned row)
{
    unsigned rows = 1u << row, cols = 0u;

    for (unsigned pass = 0u; pass < 4u; pass++) {
        for (unsigned r = 0u; r < 4u; r++) {
            if ((rows & (1u << r)) != 0u) {
                cols |= (hw_keys >> (r * 4u)) & 0xFu;
            }
        }
        for (unsigned r = 0u; r < 4u; r++) {
            if (((hw_keys >> (r * 4u)) & cols) != 0u) {
                rows |= 1u << r;
            }
        }
    }
    return (uint8_t)(~cols & 0xFu);
}

static const char keymap[17] = "123A456B789C*0#D";

static uint16_t scan(void)
{
    uint16_t seen = 0u;

    for (unsigned r = 0u; r < 4u; r++) {
        uint8_t cols = read_cols(r);

        for (unsigned c = 0u; c < 4u; c++) {
            if ((cols & (1u << c)) == 0u) {
                seen |= (uint16_t)(1u << (r * 4u + c));
            }
        }
    }
    return seen;
}

/* 1 if two rows and two columns of `mask` have three or four corners set. */
static int ambiguous(uint16_t mask)
{
    (void)mask;
    return 0;                           /* your code */
}

int main(void)
{
    char word[20];

    while (scanf("%19s", word) == 1) {
        uint16_t seen;

        hw_keys = 0u;
        for (const char *p = word; *p != '\0'; p++) {
            for (unsigned k = 0u; k < 16u; k++) {
                if (keymap[k] == *p) {
                    hw_keys |= (uint16_t)(1u << k);
                }
            }
        }
        seen = scan();
        if (ambiguous(seen)) {
            printf("%s: ambiguous\n", word);
        } else {
            printf("%s: ", word);
            if (seen == 0u) {
                printf("none");
            }
            for (unsigned k = 0u; k < 16u; k++) {
                if ((seen & (1u << k)) != 0u) {
                    putchar(keymap[k]);
                }
            }
            putchar('\n');
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

/* ---- the hardware model: a 4x4 keypad without diodes */
static uint16_t hw_keys;

static uint8_t read_cols(unsigned row)
{
    unsigned rows = 1u << row, cols = 0u;

    for (unsigned pass = 0u; pass < 4u; pass++) {
        for (unsigned r = 0u; r < 4u; r++) {
            if ((rows & (1u << r)) != 0u) {
                cols |= (hw_keys >> (r * 4u)) & 0xFu;
            }
        }
        for (unsigned r = 0u; r < 4u; r++) {
            if (((hw_keys >> (r * 4u)) & cols) != 0u) {
                rows |= 1u << r;
            }
        }
    }
    return (uint8_t)(~cols & 0xFu);
}

static const char keymap[17] = "123A456B789C*0#D";

static uint16_t scan(void)
{
    uint16_t seen = 0u;

    for (unsigned r = 0u; r < 4u; r++) {
        uint8_t cols = read_cols(r);

        for (unsigned c = 0u; c < 4u; c++) {
            if ((cols & (1u << c)) == 0u) {
                seen |= (uint16_t)(1u << (r * 4u + c));
            }
        }
    }
    return seen;
}

/* 1 if two rows and two columns of `mask` have three or four corners set. */
static int ambiguous(uint16_t mask)
{
    for (unsigned r1 = 0u; r1 < 4u; r1++) {
        for (unsigned r2 = r1 + 1u; r2 < 4u; r2++) {
            unsigned a = (mask >> (r1 * 4u)) & 0xFu;
            unsigned b = (mask >> (r2 * 4u)) & 0xFu;

            for (unsigned c1 = 0u; c1 < 4u; c1++) {
                for (unsigned c2 = c1 + 1u; c2 < 4u; c2++) {
                    unsigned corners = ((a >> c1) & 1u) + ((a >> c2) & 1u)
                                     + ((b >> c1) & 1u) + ((b >> c2) & 1u);

                    if (corners >= 3u) {
                        return 1;
                    }
                }
            }
        }
    }
    return 0;
}

int main(void)
{
    char word[20];

    while (scanf("%19s", word) == 1) {
        uint16_t seen;

        hw_keys = 0u;
        for (const char *p = word; *p != '\0'; p++) {
            for (unsigned k = 0u; k < 16u; k++) {
                if (keymap[k] == *p) {
                    hw_keys |= (uint16_t)(1u << k);
                }
            }
        }
        seen = scan();
        if (ambiguous(seen)) {
            printf("%s: ambiguous\n", word);
        } else {
            printf("%s: ", word);
            if (seen == 0u) {
                printf("none");
            }
            for (unsigned k = 0u; k < 16u; k++) {
                if ((seen & (1u << k)) != 0u) {
                    putchar(keymap[k]);
                }
            }
            putchar('\n');
        }
    }
    return 0;
}
---tests
stdin: 5 1D 12 125 -
stdout:
5: 5
1D: 1D
12: 12
125: ambiguous
-: none
===
stdin: 159 *D 7C 14 147 23 2356
stdout:
159: 159
*D: *D
7C: 7C
14: 14
147: 147
23: 23
2356: ambiguous
---hint
Переберите все пары строк `r1 < r2` и пары столбцов `c1 < c2` — это 6 × 6 = 36 прямоугольников. Для каждого сложите четыре бита углов: `(mask >> (r * 4 + c)) & 1`. Если сумма 3 или 4 — набор неоднозначный.
````
