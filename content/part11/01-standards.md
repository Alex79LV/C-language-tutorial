---
id: c-standards
title: Стандарты языка
summary: Как менялся Си — K&R, C89, C99, C11, C17, C23; что из каждого стандарта вы уже использовали, ключ -std и расширения gcc, __STDC_VERSION__, что выбрать, необязательные части стандарта.
sources: Сикорд «Эффективный C» (2022), введение («Краткая история C», «Стандарт C») и гл. 1; Gustedt «Modern C» (2025); King, прил. B; Прата, гл. 1
---

## Краткая история

| Год | Название | Главное |
|---|---|---|
| 1978 | K&R C | язык из первой книги Кернигана и Ритчи |
| 1989 | C89 (C90) | первый стандарт: прототипы, `void`, `const`, стандартная библиотека |
| 1999 | C99 | `//`, `_Bool`, `long long`, `<stdint.h>`, объявление в `for`, массивы переменной длины, инициализация по именам, составные литералы, `inline`, `restrict` |
| 2011 | C11 | `_Static_assert`, `_Generic`, анонимные структуры, `_Alignas`, `_Noreturn`, потоки и атомарные типы, удалена `gets` |
| 2018 | C17 (C18) | только исправления |
| 2024 | C23 | `nullptr`, `constexpr`, `auto`, `typeof`, `bool` без заголовка, атрибуты, двоичные числа |

Новый стандарт почти ничего не ломает: программа на C89 за редкими исключениями собирается и сегодня.

## Вы уже пользовались

Этот курс с самого начала написан на C11. Всё это пришло не из K&R:

```c
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>

int main(void)                                  // C89: void in the list, C99: this comment
{
    int data[] = { 3, 1, 2 };
    uint8_t sum = 0;                            // C99: exact width
    bool big = false;                           // C99

    for (size_t i = 0; i < sizeof data / sizeof data[0]; i++) {     // C99: declared in for
        sum += (uint8_t)data[i];
    }
    big = sum > 5;                              // C99: statements and declarations may mix
    printf("%d %d\n", sum, big);
    return 0;
}
```

В C89 все переменные объявляли в начале блока, а счётчик цикла — до цикла. Такой код вы встретите в старых книгах и проектах.

## Какой стандарт выбран

```
gcc -std=c11 program.c
```

| Ключ | Что значит |
|---|---|
| `-std=c99`, `-std=c11`, `-std=c17`, `-std=c23` | стандарт без расширений |
| `-std=gnu11` и другие `gnu…` | стандарт и расширения gcc (так по умолчанию) |
| `-pedantic` | предупреждать обо всём, чего нет в стандарте |

Сам стандарт виден в программе через макрос:

```c
#include <stdio.h>

int main(void)
{
#if __STDC_VERSION__ >= 202311L
    printf("C23\n");
#elif __STDC_VERSION__ >= 201710L
    printf("C17\n");
#elif __STDC_VERSION__ >= 201112L
    printf("C11\n");
#elif __STDC_VERSION__ >= 199901L
    printf("C99\n");
#else
    printf("C89\n");
#endif
    return 0;
}
```

Этим пользуются заголовки библиотек, которые собирают разными компиляторами.

## Расширения

gcc понимает больше, чем стандарт: `__attribute__`, `__typeof__`, диапазоны в `case 1 ... 5`, вложенные функции. С ними программа **привязана** к компилятору. Правила:

- в переносимом коде — только стандарт (`-std=c11 -pedantic`);
- если без расширения не обойтись, спрячьте его в макрос в одном заголовке;
- имена с двумя подчёркиваниями в начале — всегда признак расширения.

## Необязательные части

C11 разрешил компилятору не поддерживать некоторые возможности. О каждой говорит макрос:

| Макрос | Чего нет |
|---|---|
| `__STDC_NO_VLA__` | массивов переменной длины |
| `__STDC_NO_THREADS__` | `<threads.h>` |
| `__STDC_NO_ATOMICS__` | `<stdatomic.h>` |
| `__STDC_NO_COMPLEX__` | комплексных чисел |

## Что выбрать

- **C11 или C17** — для большинства программ: их понимают все компиляторы.
- **C99** — если компилятор для вашей микросхемы старый.
- **C23** — если компилятор свежий (gcc 14, clang 18 и новее) и переносить код назад не нужно.

> [!EMBEDDED]
> Компиляторы для микроконтроллеров отстают: IAR и Keil уверенно поддерживают C99 и большую часть C11, для старых 8-битных семейств встречается и C89. MISRA C:2012 рассчитана на C90 и C99, дополнения к ней — на C11 и C17.

```quiz
? Какой стандарт ввёл `//` и `<stdint.h>`?
+ C99
- C89
- C11

? Что изменил C17?
+ только исправил ошибки C11
- добавил `auto` и `nullptr`
- удалил указатели

? Какой ключ выбирает стандарт C11 без расширений gcc?
= -std=c11

? Что значит `__typeof__` с двумя подчёркиваниями?
+ расширение компилятора
- часть C89
- имя из `<stdio.h>`

? Чему равен `__STDC_VERSION__` в C11?
+ 201112L
- 11
- 2011
```

## Практика

````task
id: modernize-code
title: Обновить старый код
---
Программа написана в духе C89. Не меняя поведения, перепишите её на C11: счётчики объявите в заголовках циклов, вместо `int` для «да/нет» возьмите `bool`, переменные объявите там, где они нужны, комментарии сделайте однострочными (`//`), а параметр функции сделайте `const int *`.
---starter
#include <stdio.h>

/* returns 1 if the array is sorted */
int is_sorted(int *a, int n)
{
    int i;
    int result;

    result = 1;
    for (i = 1; i < n; i++) {
        if (a[i] < a[i - 1]) {
            result = 0;
        }
    }
    return result;
}

int main()
{
    int a[100];
    int n;
    int i;

    n = 0;
    while (n < 100 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d:", n);
    for (i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n%s\n", is_sorted(a, n) ? "sorted" : "not sorted");
    return 0;
}
---solution
#include <stdio.h>
#include <stdbool.h>

// true if the array is sorted
static bool is_sorted(const int *a, int n)
{
    for (int i = 1; i < n; i++) {
        if (a[i] < a[i - 1]) {
            return false;
        }
    }
    return true;
}

int main(void)
{
    int a[100];
    int n = 0;

    while (n < 100 && scanf("%d", &a[n]) == 1) {
        n++;
    }
    printf("%d:", n);
    for (int i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n%s\n", is_sorted(a, n) ? "sorted" : "not sorted");
    return 0;
}
---rules
require /\bbool\s+is_sorted\s*\(\s*(const\s+int\s*\*|int\s+const\s*\*)/ Функция возвращает `bool` и принимает `const int *`.
require /for\s*\(\s*int\s+\w+[\s\S]*for\s*\(\s*int\s+\w+/ Счётчики объявлены в заголовках обоих циклов.
require /int\s+main\s*\(\s*void\s*\)/ `main` объявлена с `void`.
---tests
stdin: 1 2 2 5
stdout:
4: 1 2 2 5
sorted
===
stdin: 3 1
stdout:
2: 3 1
not sorted
---hint
`bool` требует `#include <stdbool.h>`. Переменная `result` не нужна: из цикла можно вернуться сразу.
````
