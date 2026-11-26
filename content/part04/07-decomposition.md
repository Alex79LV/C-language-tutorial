---
id: decomposition
title: Как разбить программу на функции
summary: Проектирование сверху вниз на примере календаря, признаки хорошей функции, чистые функции, проверка функций по отдельности и заглушки.
sources: Кочан, гл. 8 («Top-Down Programming»); Прата, гл. 9; King, гл. 10.5; «Test Driven Development for Embedded C»; Barr Group «Embedded C Coding Standard», правило 6.2
---

## Сверху вниз

Большую задачу решают **по частям**. Сначала пишут `main` так, будто все нужные функции уже существуют, а потом пишут сами функции тем же способом. Это проектирование **сверху вниз** (*top-down*).

Задача: напечатать календарь на месяц. Записываем план словами:

1. прочитать месяц и год;
2. узнать, на какой день недели приходится первое число;
3. узнать, сколько в месяце дней;
4. напечатать заголовок и числа.

Каждый пункт становится функцией:

```c debug stdin="2 2024"
#include <stdio.h>
#include <stdbool.h>

bool is_leap(int year);
int days_in_month(int month, int year);
int day_of_week(int day, int month, int year);
void print_month(int month, int year);

int main(void)
{
    int month, year;

    if (scanf("%d %d", &month, &year) != 2 || month < 1 || month > 12 || year < 1) {
        printf("bad date\n");
        return 1;
    }
    print_month(month, year);
    return 0;
}

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int days_in_month(int month, int year)
{
    switch (month) {
    case 2:
        return is_leap(year) ? 29 : 28;
    case 4: case 6: case 9: case 11:
        return 30;
    default:
        return 31;
    }
}

/* day_of_week: 0 is Monday, 6 is Sunday */
int day_of_week(int day, int month, int year)
{
    int days = day - 1;                             /* days since January 1 of year 1 */

    days += (year - 1) * 365 + (year - 1) / 4 - (year - 1) / 100 + (year - 1) / 400;
    for (int m = 1; m < month; m++) {
        days += days_in_month(m, year);
    }
    return days % 7;
}

void print_month(int month, int year)
{
    int weekday = day_of_week(1, month, year);

    printf("Mo Tu We Th Fr Sa Su\n");
    for (int i = 0; i < weekday; i++) {
        printf("   ");
    }
    for (int day = 1; day <= days_in_month(month, year); day++) {
        printf("%2d", day);
        weekday++;
        if (weekday == 7) {
            printf("\n");
            weekday = 0;
        } else {
            printf(" ");
        }
    }
    printf("\n");
}
```

`main` читается как план задачи. Чтобы понять программу в целом, не нужно знать, как вычисляется день недели. А чтобы проверить `is_leap`, не нужен календарь.

## Признаки хорошей функции

- **Делает одно дело**, и это дело можно назвать. Если в названии просится «и» (`read_and_print`), это две функции.
- **Короткая.** Несколько строк — нормально. Не помещается на экран — пора делить.
- **Понятна по прототипу**: имя, параметры и результат объясняют её без чтения тела.
- **Не зависит от скрытого**: всё нужное получает параметрами.
- **Один уровень подробностей.** В `print_month` неуместны вычисления високосного года.

### Чистые функции

Функция **чистая**, если её результат зависит только от аргументов и она ничего не меняет вокруг: не печатает, не читает ввод, не трогает глобальные переменные. `is_leap`, `days_in_month` и `day_of_week` — чистые. Такие функции проще всего понимать, проверять и использовать повторно. Старайтесь, чтобы их было большинство, а ввод и вывод собирайте в немногих местах.

## Проверка по отдельности

Чистую функцию легко проверить: сравнить результат с заранее известным ответом. `assert` из прошлого урока превращает это в автоматический **тест**:

```c
#include <stdio.h>
#include <stdbool.h>
#include <assert.h>

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

void test_is_leap(void)
{
    assert(is_leap(2024));
    assert(!is_leap(2023));
    assert(!is_leap(1900));         /* the tricky cases */
    assert(is_leap(2000));
}

int main(void)
{
    test_is_leap();
    printf("all tests passed\n");
    return 0;
}
```

Если кто-нибудь случайно испортит `is_leap`, тест сразу это покажет. Выбирайте обычный случай, **границы** и особые случаи — как в задачах этого учебника.

### Заглушки

Пока функция не написана, вместо неё ставят **заглушку** (*stub*) — простейшее тело, которое позволяет собрать и запустить остальное:

```c norun
int day_of_week(int day, int month, int year)
{
    return 0;               /* TODO: always Monday for now */
}
```

Программу при этом можно проверять с первого дня. Заготовки задач с `return 0;` — тоже заглушки.

> [!EMBEDDED]
> Код для микроконтроллера трудно проверять прямо на плате. Поэтому логику отделяют от доступа к железу: чистые функции проверяют на компьютере, а функции чтения датчиков заменяют заглушками. Этому посвящена книга «Test Driven Development for Embedded C» из библиотеки.

```quiz
? Что такое проектирование сверху вниз?
+ сначала план из крупных шагов, затем подробности каждого
- функции пишут в порядке их номеров
- сначала самые мелкие функции

? Какая функция чистая?
+ `int square(int x) { return x * x; }`
- `void hello(void) { printf("hi"); }`
- `int next(void) { static int n; return ++n; }`
> Вторая печатает, третья зависит от прошлых вызовов.

? Что подсказывает имя `read_and_sort_and_print`?
+ функцию стоит разделить
- имя слишком короткое
- функция чистая

? Зачем нужна заглушка?
+ чтобы собрать и проверить программу, пока функция не написана
- чтобы ускорить программу
- чтобы скрыть ошибку
```

## Практика

````task
id: date-functions
title: Завтрашний день
---
Напишите функции для работы с датами:

- `is_valid(day, month, year)` — существует ли такая дата (год не меньше 1, месяц от 1 до 12, день — в пределах месяца);
- `days_in_month(month, year)` — сколько дней в месяце;
- `print_tomorrow(day, month, year)` — напечатать следующую дату в виде `01.03.2024`.

Программа читает даты `день месяц год` и печатает следующую или `invalid`. Функция `is_leap` дана.
---starter
#include <stdio.h>
#include <stdbool.h>

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int days_in_month(int month, int year)
{
    return 30;
}

bool is_valid(int day, int month, int year)
{
    return true;
}

void print_tomorrow(int day, int month, int year)
{

}

int main(void)
{
    int day, month, year;

    while (scanf("%d %d %d", &day, &month, &year) == 3) {
        if (is_valid(day, month, year)) {
            print_tomorrow(day, month, year);
        } else {
            printf("invalid\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

bool is_leap(int year)
{
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

int days_in_month(int month, int year)
{
    switch (month) {
    case 2:
        return is_leap(year) ? 29 : 28;
    case 4: case 6: case 9: case 11:
        return 30;
    default:
        return 31;
    }
}

bool is_valid(int day, int month, int year)
{
    if (year < 1 || month < 1 || month > 12) {
        return false;
    }
    return day >= 1 && day <= days_in_month(month, year);
}

void print_tomorrow(int day, int month, int year)
{
    day++;
    if (day > days_in_month(month, year)) {
        day = 1;
        month++;
    }
    if (month > 12) {
        month = 1;
        year++;
    }
    printf("%02d.%02d.%04d\n", day, month, year);
}

int main(void)
{
    int day, month, year;

    while (scanf("%d %d %d", &day, &month, &year) == 3) {
        if (is_valid(day, month, year)) {
            print_tomorrow(day, month, year);
        } else {
            printf("invalid\n");
        }
    }
    return 0;
}
---tests
stdin: 28 2 2024 28 2 2023 31 12 2023
stdout:
29.02.2024
01.03.2023
01.01.2024
===
stdin: 29 2 2023 31 4 2024 0 1 2024 5 13 2024 1 0 2024
stdout:
invalid
invalid
invalid
invalid
invalid
===
stdin: 29 2 2000 30 6 2024 15 8 2024
stdout:
01.03.2000
01.07.2024
16.08.2024
---hint
Увеличьте день. Если он вышел за месяц — первый день следующего месяца. Если месяц стал 13 — январь следующего года.
---hint
В `is_valid` сначала проверьте месяц: `days_in_month` имеет смысл только для правильного месяца.
````

````task
id: split-main
title: Разделите main
---
Программа ниже работает, но вся логика в `main`. Разбейте её на функции, не меняя вывода:

- `int cost(int kwh)` — стоимость электроэнергии в копейках;
- `void print_money(int kopecks)` — печать суммы в виде `12.05`, без перевода строки;
- `char level(int kwh)` — уровень расхода: `L`, `M` или `H`.

`main` должна только читать ввод и вызывать функции.
---starter
#include <stdio.h>

int main(void)
{
    int kwh;

    while (scanf("%d", &kwh) == 1) {
        int kopecks;
        if (kwh <= 100) {
            kopecks = kwh * 350;
        } else {
            kopecks = 100 * 350 + (kwh - 100) * 500;
        }
        char c;
        if (kwh < 50) {
            c = 'L';
        } else if (kwh <= 200) {
            c = 'M';
        } else {
            c = 'H';
        }
        printf("%d.%02d %c\n", kopecks / 100, kopecks % 100, c);
    }
    return 0;
}
---solution
#include <stdio.h>

#define LIMIT      100
#define BASE_PRICE 350
#define HIGH_PRICE 500

int cost(int kwh)
{
    if (kwh <= LIMIT) {
        return kwh * BASE_PRICE;
    }
    return LIMIT * BASE_PRICE + (kwh - LIMIT) * HIGH_PRICE;
}

char level(int kwh)
{
    if (kwh < 50) {
        return 'L';
    }
    return kwh <= 200 ? 'M' : 'H';
}

void print_money(int kopecks)
{
    printf("%d.%02d", kopecks / 100, kopecks % 100);
}

int main(void)
{
    int kwh;

    while (scanf("%d", &kwh) == 1) {
        print_money(cost(kwh));
        printf(" %c\n", level(kwh));
    }
    return 0;
}
---rules
require /\bint\s+cost\s*\(\s*int\b/ Есть функция `int cost(int kwh)`.
require /\bvoid\s+print_money\s*\(\s*int\b/ Есть функция `void print_money(int kopecks)`.
require /\bchar\s+level\s*\(\s*int\b/ Есть функция `char level(int kwh)`.
---tests
stdin: 30 100 101 250
stdout:
105.00 L
350.00 M
355.00 M
1100.00 H
===
stdin: 0 50 49 200 201
stdout:
0.00 L
175.00 M
171.50 L
850.00 M
855.00 H
---hint
Каждый `if` из `main` целиком переезжает в свою функцию, а присваивание в нём заменяется на `return`.
````
