---
id: emb-4-4
title: Сон и экономия энергии
summary: Куда уходит энергия, режимы сна и что в них работает, источники пробуждения, средний ток и срок работы от батареи, «сделать быстро и уснуть», гонка между проверкой флага и засыпанием, сон без системного тика, выводы и периферия, глубокий сон как сброс.
sources: AVR-LIBC в журнале «Программирование на Си для AVR», статья 15 (sleep.h: set_sleep_mode, sleep_enable, sleep_cpu, пример с sei; power.h); Тарасов А. «Си для встраиваемых систем» (2019), «Энергосберегающий режим»
---

## Куда уходит энергия

Логика КМОП тратит энергию в основном на **переключения**: ток растёт вместе с частотой. Работающий микроконтроллер берёт миллиамперы, спящий — микроамперы, разница в тысячу раз. Прибор на батарейке почти всё время **спит** и просыпается на миллисекунды: измерить, отправить, обновить экран.

## Режимы сна

Названия у производителей разные, смысл похожий:

| Режим | Что стоит | Что работает | Чем разбудить | Сколько просыпается |
|---|---|---|---|---|
| ожидание (*idle*, *sleep*) | ядро | тактирование, таймеры, UART, АЦП | любое прерывание | такты |
| остановка (*stop*, *power-down*) | основной генератор | ОЗУ и регистры сохранены, часы реального времени | вывод, часы, некоторые интерфейсы | микросекунды — миллисекунды |
| дежурный (*standby*, *deep sleep*) | почти всё, ОЗУ без питания | часы, несколько резервных регистров | вывод пробуждения, часы | как после **сброса** |

Чем глубже сон, тем меньше ток и тем дороже пробуждение. Из дежурного режима программа выходит через **сброс**: начинается с `main`, а причина сброса говорит, что это пробуждение (урок [Отказы](#/l/emb-3-1)). Всё нужное — в резервных регистрах или во флеш.

## Средний ток

Срок работы определяет **средний** ток. Пусть прибор раз в секунду просыпается на 20 мс и берёт 5 мА, а спит при 5 мкА:

```c
#include <stdio.h>
#include <stdint.h>

#define BATTERY_UAH 220000u             /* a CR2032 coin cell, 220 mAh */
#define ACTIVE_UA   5000u
#define SLEEP_UA    5u

/* Average current in nA and the battery life for one wake-up of active_ms every period_ms. */
static void estimate(uint32_t active_ms, uint32_t period_ms)
{
    uint32_t charge = (ACTIVE_UA * active_ms) + (SLEEP_UA * (period_ms - active_ms));   /* uA*ms per period */
    uint32_t average_na = (charge / period_ms) * 1000u + ((charge % period_ms) * 1000u) / period_ms;
    uint32_t hours = (BATTERY_UAH / average_na) * 1000u + ((BATTERY_UAH % average_na) * 1000u) / average_na;

    printf("%4u ms of %5u: %7u nA, %5u days\n", (unsigned)active_ms, (unsigned)period_ms,
           (unsigned)average_na, (unsigned)(hours / 24u));
}

int main(void)
{
    estimate(1000u, 1000u);             /* never sleeps */
    estimate(20u, 1000u);
    estimate(20u, 10000u);
    estimate(5u, 10000u);
    return 0;
}
```

Деление разбито на частное и остаток, чтобы промежуточное произведение не вышло за 32 бита.

Видно два рычага: просыпаться **реже** и работать **короче**. Отсюда правило «сделать быстро и уснуть» (*race to sleep*): часто выгоднее работать на высокой частоте и раньше уснуть, чем долго работать на низкой. Когда период становится длинным, главным становится ток **сна** — он и ограничивает срок.

## Что ещё ест ток

- **Висящие входы.** Вывод-вход без подтяжки ловит наводки, и входной каскад переключается без конца. Неиспользуемые выводы делают выходами с нулём или включают подтяжку.
- **Включённая периферия.** АЦП, компаратор, источник опорного напряжения, тактирование ненужных блоков — всё выключают перед сном (в avr-libc — функции `power.h`).
- **Внешние микросхемы.** Датчик питают от вывода микроконтроллера и включают только на время измерения. Не забудьте время его выхода на режим.
- **Отладка.** Подключённый отладчик часто не даёт уснуть по-настоящему; ток меряют без него.

## Гонка перед сном

Главный цикл спящего прибора выглядит так: есть событие — обработать, нет — уснуть до прерывания. Ошибка прячется в промежутке:

```c norun
while (!event_flag) {          /* the flag is 0 */
                               /* <- the interrupt comes HERE and sets the flag */
    __WFI();                   /* sleeps until the NEXT interrupt: the event waits */
}
```

Прерывание пришло после проверки, но до засыпания. Флаг установлен, а процессор спит — до следующего прерывания, может быть, через минуту. Ошибка редкая и плохо воспроизводимая.

Решение — проверять флаг при **запрещённых** прерываниях. Инструкции сна устроены так, что пробуждают и запрещённые, но ожидающие прерывания:

```c norun
/* ARM Cortex-M: WFI wakes up on a pending interrupt even when they are masked. */
__disable_irq();
while (!event_flag) {
    __WFI();
    __enable_irq();            /* the pending handler runs here */
    __disable_irq();
}
__enable_irq();

/* AVR (avr-libc): after sei the next instruction always runs before any interrupt. */
cli();
if (!event_flag) {
    sleep_enable();
    sei();
    sleep_cpu();               /* no interrupt can slip in between sei and sleep */
    sleep_disable();
}
sei();
```

## Сон без системного тика

Системный тик раз в миллисекунду будит процессор тысячу раз в секунду, даже если делать нечего. В приборах на батарейках тик убирают (*tickless*): планировщик смотрит, когда наступит **ближайший** срок задачи, и заводит таймер на это время.

```c
#include <stdio.h>
#include <stdint.h>

#define TASKS 3u

static const uint32_t period[TASKS] = { 10u, 250u, 1000u };     /* ms */

int main(void)
{
    uint32_t next[TASKS], now = 0u, wakeups = 0u;

    for (uint32_t i = 0u; i < TASKS; i++) {
        next[i] = period[i];
    }
    while (now < 1000u) {
        uint32_t earliest = next[0];

        for (uint32_t i = 1u; i < TASKS; i++) {
            earliest = (next[i] < earliest) ? next[i] : earliest;
        }
        now = earliest;                 /* the timer is set for this moment, the core sleeps */
        wakeups++;
        for (uint32_t i = 0u; i < TASKS; i++) {
            if (next[i] == now) {
                next[i] += period[i];   /* the task runs */
            }
        }
    }
    printf("1 s: %u wake-ups instead of 1000\n", (unsigned)wakeups);
    return 0;
}
```

Две тонкости. Таймер не умеет считать бесконечно долго — сон ограничен его разрядностью, и иногда процессор просыпается «впустую», только чтобы завести таймер снова. И время, проспанное без тика, надо **прибавить** к системным часам, иначе они отстанут.

> [!WARNING]
> Сторожевой таймер во сне либо останавливается, либо продолжает считать — смотрите описание МК. Во втором случае сон ограничивают сроком сторожа и кормят его при каждом пробуждении.

```quiz
? Прибор раз в секунду 10 мс работает при 3 мА, остальное время спит при 10 мкА. Средний ток в мкА, округлённый до целых?
= 40

? Почему перед `__WFI()` флаг проверяют при запрещённых прерываниях?
+ иначе прерывание между проверкой и сном останется необработанным до следующего
- WFI не работает при разрешённых прерываниях
- так меньше ток

? Что происходит при выходе из самого глубокого сна (standby)?
+ программа начинается как после сброса
- выполнение продолжается со следующей инструкции
- микроконтроллер ждёт команды отладчика

? Что делать с неиспользуемыми выводами перед сном?
+ сделать выходами или включить подтяжку
- оставить входами без подтяжки
- ничего, они не потребляют

? Зачем убирают системный тик в приборах на батарейке?
+ чтобы не просыпаться, когда делать нечего
- чтобы точнее считать время
- тик мешает прерываниям
```

## Упражнения

````task
id: emb-ex-4-7
title: Упражнение E4-7. Срок работы от батареи
---
Прибор работает циклами. Ввод: ёмкость батареи в мА·ч (до 10 000), длина цикла в мс (до 10 000), ток сна в мкА; затем активные участки цикла `ток_мкА длительность_мс` (ток до 100 000). Всё остальное время цикла прибор спит.

Выведите средний ток в мкА с одним знаком после запятой (лишнее отбрасывается) и срок работы: `days D, hours H`, где часы считаются как ёмкость (мкА·ч) / средний ток, с отбрасыванием. Без вещественных чисел; промежуточные значения не должны выходить за 32 бита без знака.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned capacity_mah, period_ms, sleep_ua, ua, ms;

    if (scanf("%u %u %u", &capacity_mah, &period_ms, &sleep_ua) != 3) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned capacity_mah, period_ms, sleep_ua, ua, ms;
    uint32_t charge = 0u, active_ms = 0u;          /* uA*ms per period */

    if (scanf("%u %u %u", &capacity_mah, &period_ms, &sleep_ua) != 3 || period_ms == 0u) {
        return 1;
    }
    while (scanf("%u %u", &ua, &ms) == 2) {
        charge += (uint32_t)ua * ms;
        active_ms += ms;
    }
    if (active_ms > period_ms) {
        return 1;
    }
    charge += (uint32_t)sleep_ua * (period_ms - active_ms);

    /* tenths of uA; the division is split so that charge * 10 never overflows */
    uint32_t tenths = (charge / period_ms) * 10u + ((charge % period_ms) * 10u) / period_ms;

    if (tenths == 0u) {
        return 1;
    }
    uint32_t hours = ((uint32_t)capacity_mah * 10000u) / tenths;   /* uAh * 10 / tenths of uA */

    printf("average %u.%u uA\n", (unsigned)(tenths / 10u), (unsigned)(tenths % 10u));
    printf("days %u, hours %u\n", (unsigned)(hours / 24u), (unsigned)(hours % 24u));
    return 0;
}
---rules
forbid /\b(float|double|long\s+long)\b/ Без вещественных чисел и long long.
---tests
stdin: 220 1000 5 5000 20
stdout:
average 104.9 uA
days 87, hours 9
===
stdin: 2400 10000 3 12000 50 80000 100 3000 200
stdout:
average 922.8 uA
days 108, hours 8
===
stdin: 1000 100 0 1000 100
stdout:
average 1000.0 uA
days 41, hours 16
---hint
Сумма «ток × время» за цикл помещается в 32 бита, а умноженная на 10 — уже нет. Разделите её на длину цикла в два приёма: целую часть и остаток.
````

````task
id: emb-ex-4-8
title: Упражнение E4-8. Сон до ближайшего срока
---
Планировщик без тика. Задачи (до 8, буквы A, B, C…) выполняются с периодами в мс; первый раз — в момент, равный периоду. Таймер сна умеет ждать **не больше 1000 мс**: если до ближайшей задачи дольше, процессор просыпается через 1000 мс, ничего не делает и засыпает снова.

Ввод: время моделирования `H`, затем периоды. Для каждого пробуждения в момент не позже `H` выведите `t: задачи` (буквы по порядку) или `t: -`. В конце — `wakeups N`.
---starter
#include <stdio.h>
#include <stdint.h>

int main(void)
{
    unsigned horizon, period[8];
    int n = 0;

    if (scanf("%u", &horizon) != 1) {
        return 1;
    }
    while (n < 8 && scanf("%u", &period[n]) == 1 && period[n] > 0u) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>

#define MAX_SLEEP 1000u

int main(void)
{
    unsigned horizon, period[8];
    uint32_t next[8], now = 0u, wakeups = 0u;
    int n = 0;

    if (scanf("%u", &horizon) != 1) {
        return 1;
    }
    while (n < 8 && scanf("%u", &period[n]) == 1 && period[n] > 0u) {
        next[n] = period[n];
        n++;
    }
    for (;;) {
        uint32_t wake = now + MAX_SLEEP;

        for (int i = 0; i < n; i++) {
            wake = (next[i] < wake) ? next[i] : wake;
        }
        if (wake > horizon) {
            break;
        }
        now = wake;
        wakeups++;
        printf("%u: ", (unsigned)now);
        int ran = 0;

        for (int i = 0; i < n; i++) {
            if (next[i] == now) {
                putchar('A' + i);
                next[i] += period[i];
                ran = 1;
            }
        }
        printf("%s\n", ran ? "" : "-");
    }
    printf("wakeups %u\n", (unsigned)wakeups);
    return 0;
}
---tests
stdin: 1000 300 450
stdout:
300: A
450: B
600: A
900: AB
wakeups 4
===
stdin: 3000 2500
stdout:
1000: -
2000: -
2500: A
wakeups 3
===
stdin: 100 20 50 100
stdout:
20: A
40: A
50: B
60: A
80: A
100: ABC
wakeups 6
===
stdin: 500
stdout:
wakeups 0
---hint
Момент пробуждения — наименьший из сроков задач и `now + 1000`. Если он позже `H`, моделирование кончено.
````
