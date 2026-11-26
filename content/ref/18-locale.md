---
id: locale
title: <locale.h>
group: Time and locale
summary: Национальные настройки программы — десятичный разделитель, классы букв, порядок сортировки: `setlocale`, `localeconv`.
---

**Локаль** — набор правил языка и страны: какой символ отделяет дробную часть (`3.5` или `3,5`), какие символы считаются буквами, как сортировать строки, как называются месяцы. Каждая программа на Си начинает работу в локали `"C"` — правила английского языка и кодов ASCII, одинаковые везде. Другую локаль включают явно.

Категории — отдельные части правил, которые можно менять по одной:

| Категория | На что влияет |
|---|---|
| `LC_CTYPE` | `isalpha`, `toupper`, многобайтовые символы |
| `LC_NUMERIC` | десятичный разделитель в `printf`, `scanf`, `strtod` |
| `LC_COLLATE` | `strcoll`, `strxfrm` |
| `LC_TIME` | названия месяцев и дней в `strftime` |
| `LC_MONETARY` | денежные форматы в `localeconv` |
| `LC_ALL` | все сразу |

## setlocale — выбрать локаль

```c norun
char *setlocale(int category, const char *locale);
```

Меняет категорию `category` на локаль `locale` и **возвращает** имя установленной локали или `NULL`, если такой нет. Имена зависят от системы: `"ru_RU.UTF-8"` в Linux, `"Russian_Russia.1251"` или `"ru-RU"` в Windows. Пустая строка `""` — локаль, выбранная пользователем в системе. `setlocale(category, NULL)` ничего не меняет и только сообщает текущее имя.

Смена `LC_NUMERIC` на русскую ломает чтение чисел с точкой: `strtod("3.5")` прочитает только `3`. Поэтому программы, работающие с файлами данных, часто меняют лишь `LC_CTYPE` или вовсе остаются в `"C"`.

```c
#include <locale.h>
#include <stdio.h>

int main(void) {
    printf("start: %s\n", setlocale(LC_ALL, NULL));
    const char *r = setlocale(LC_ALL, "no-such-locale");
    printf("unknown locale: %s\n", r ? r : "NULL");
    printf("still: %s\n", setlocale(LC_ALL, NULL));
    return 0;
}
```

## localeconv, struct lconv — правила записи чисел {#localeconv}

```c norun
struct lconv *localeconv(void);
```

**Возвращает** указатель на структуру с правилами текущей локали: `decimal_point` (`"."` или `","`), `thousands_sep`, `currency_symbol` и другие поля. Структура общая, изменять её нельзя.

```c
#include <locale.h>
#include <stdio.h>

int main(void) {
    struct lconv *lc = localeconv();
    printf("decimal point in \"C\": \"%s\"\n", lc->decimal_point);
    return 0;
}
```
