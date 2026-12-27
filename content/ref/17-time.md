---
id: time
title: <time.h>
group: Time and locale
summary: Текущее время, календарная дата, форматирование дат и замер времени работы программы.
---

Время в Си хранится двумя способами. `time_t` — число (обычно секунды с 1 января 1970 года по UTC), с ним удобно считать. `struct tm` — дата, разложенная на части, с ней удобно работать человеку:

```c norun
struct tm {
    int tm_sec;    /* 0-60 (60 for a leap second) */
    int tm_min;    /* 0-59 */
    int tm_hour;   /* 0-23 */
    int tm_mday;   /* day of month, 1-31 */
    int tm_mon;    /* month, 0-11: January is 0! */
    int tm_year;   /* years since 1900: 2026 is 126 */
    int tm_wday;   /* day of week, 0-6, Sunday is 0 */
    int tm_yday;   /* day of year, 0-365 */
    int tm_isdst;  /* daylight saving: >0 yes, 0 no, <0 unknown */
};
```

Две частые ошибки: забыть, что месяцы считаются с нуля, и забыть прибавить 1900 к году.

## time, difftime — текущее время {#time}

```c norun
time_t time(time_t *t);
double difftime(time_t end, time_t start);
```

`time` **возвращает** текущее календарное время и, если `t` не `NULL`, записывает его ещё и в `*t`. При ошибке — `(time_t)-1`. `difftime` **возвращает** разность в секундах как `double`; вычитать `time_t` напрямую переносимо нельзя, хотя почти везде это тоже секунды.

```c addr
#include <stdio.h>
#include <time.h>

int main(void) {
    time_t now = time(NULL);
    printf("seconds since 1970: %ld\n", (long)now);
    printf("days since 1970: %ld\n", (long)(difftime(now, 0) / 86400));
    return 0;
}
```

## clock, CLOCKS_PER_SEC — процессорное время {#clock}

```c norun
clock_t clock(void);
#define CLOCKS_PER_SEC 1000     /* 1000000 in POSIX */
```

**Возвращает** процессорное время, затраченное программой, в «тиках»; в секунды переводит деление на `CLOCKS_PER_SEC`. Годится для замера скорости участка кода: значение в начале вычитают из значения в конце. Ожидание ввода или `sleep` процессорного времени почти не тратят.

```c addr
#include <stdio.h>
#include <time.h>

int main(void) {
    clock_t start = clock();
    volatile double x = 0;
    for (long i = 1; i <= 200000; i++)
        x += 1.0 / i;
    double seconds = (double)(clock() - start) / CLOCKS_PER_SEC;
    printf("harmonic sum %.4f in %.3f s\n", x, seconds);
    return 0;
}
```

## gmtime, localtime — разложить время на части {#gmtime}

```c norun
struct tm *gmtime(const time_t *t);      /* UTC */
struct tm *localtime(const time_t *t);   /* local time zone */
```

Превращают `time_t` в `struct tm`: `gmtime` — для всемирного времени UTC, `localtime` — с учётом часового пояса и летнего времени компьютера. **Возвращают** указатель на **общую статическую** структуру, которую следующий вызов перезапишет; если результат нужен надолго, его копируют: `struct tm t = *localtime(&now);`.

```c
#include <stdio.h>
#include <time.h>

int main(void) {
    time_t t = 1000000000;                       /* a fixed moment */
    struct tm u = *gmtime(&t);
    printf("%04d-%02d-%02d %02d:%02d:%02d UTC\n", u.tm_year + 1900, u.tm_mon + 1, u.tm_mday,
           u.tm_hour, u.tm_min, u.tm_sec);
    static const char *days[] = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
    printf("weekday %s, day of year %d\n", days[u.tm_wday], u.tm_yday + 1);
    return 0;
}
```

## mktime — собрать время из частей {#mktime}

```c norun
time_t mktime(struct tm *tm);
```

Обратна `localtime`: превращает местную дату из `struct tm` в `time_t`. Попутно **нормализует** структуру: поля вне диапазона переносятся (`tm_mday = 32` января становится 1 февраля), а `tm_wday` и `tm_yday` вычисляются. Так удобно прибавлять дни к дате и узнавать день недели. **Возвращает** `(time_t)-1`, если дату нельзя представить.

```c
#include <stdio.h>
#include <time.h>

int main(void) {
    struct tm d = {0};
    d.tm_year = 2026 - 1900;
    d.tm_mon = 11;          /* December */
    d.tm_mday = 31 + 45;    /* 45 days after December 31 */
    d.tm_hour = 12;
    d.tm_isdst = -1;        /* let the library decide */
    if (mktime(&d) == (time_t)-1) return 1;
    static const char *days[] = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
    printf("%04d-%02d-%02d, %s\n", d.tm_year + 1900, d.tm_mon + 1, d.tm_mday, days[d.tm_wday]);
    return 0;
}
```

## strftime — дата в текст по формату {#strftime}

```c norun
size_t strftime(char *s, size_t max, const char *format, const struct tm *tm);
```

Работает как `snprintf` для дат: спецификации `%…` заменяются частями даты. **Возвращает** длину результата без `'\0'` или `0`, если не поместилось. Названия месяцев и дней зависят от локали (`LC_TIME`).

| Спецификация | Значение | Спецификация | Значение |
|---|---|---|---|
| `%Y` | год, `2026` | `%H` | час 00–23 |
| `%m` | месяц 01–12 | `%M` | минуты |
| `%d` | день 01–31 | `%S` | секунды |
| `%j` | день года 001–366 | `%p` | AM или PM |
| `%a`, `%A` | день недели, кратко и полностью | `%I` | час 01–12 |
| `%b`, `%B` | месяц, кратко и полностью | `%%` | знак `%` |

В C99 добавлены `%F` (`%Y-%m-%d`) и `%T` (`%H:%M:%S`), но библиотека Windows понимает их не везде; надёжнее писать полную форму.

```c
#include <stdio.h>
#include <time.h>

int main(void) {
    time_t t = 1000000000;
    struct tm u = *gmtime(&t);
    char buf[64];
    strftime(buf, sizeof buf, "%Y-%m-%d %H:%M:%S", &u);
    printf("%s\n", buf);
    strftime(buf, sizeof buf, "%A, %d %B %Y, day %j", &u);
    printf("%s\n", buf);
    strftime(buf, sizeof buf, "%I:%M %p", &u);
    printf("%s\n", buf);
    return 0;
}
```

## asctime, ctime — дата одной строкой {#asctime}

```c norun
char *asctime(const struct tm *tm);
char *ctime(const time_t *t);     /* asctime(localtime(t)) */
```

**Возвращают** дату в фиксированном формате `"Sun Sep 09 01:46:40 2001\n"` — с переводом строки в конце — в общем статическом буфере. День меньше десяти стандарт дополняет пробелом (`Sep  9`), библиотека Windows — нулём (`Sep 09`). Формат не настраивается, поэтому в новом коде пользуются `strftime`. В C23 обе объявлены устаревшими.

```c
#include <stdio.h>
#include <time.h>

int main(void) {
    time_t t = 1000000000;
    printf("%s", asctime(gmtime(&t)));
    return 0;
}
```

## timespec_get, struct timespec — время с наносекундами {#timespec_get}

```c norun
struct timespec {
    time_t tv_sec;     /* whole seconds */
    long   tv_nsec;    /* nanoseconds, 0-999999999 */
};
int timespec_get(struct timespec *ts, int base);    /* C11 */
#define TIME_UTC 1
```

Записывает в `*ts` текущее время UTC с долями секунды. **Возвращает** `base` при успехе и `0` при ошибке. Настоящая точность зависит от системы и обычно хуже наносекунды. Это календарные часы: их могут перевести, поэтому промежутки надёжнее мерить монотонными часами системы (`clock_gettime` с `CLOCK_MONOTONIC` в POSIX, `QueryPerformanceCounter` в Windows).

В MinGW 6.3 и в браузерной машине этой функции нет.

```c norun
#include <stdio.h>
#include <time.h>

int main(void) {
    struct timespec ts;
    if (timespec_get(&ts, TIME_UTC) == 0) return 1;
    printf("%lld.%09ld\n", (long long)ts.tv_sec, ts.tv_nsec);
    return 0;
}
```
