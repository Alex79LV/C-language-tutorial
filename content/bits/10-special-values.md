---
id: bits-4-3
title: Особые значения — ноль со знаком, бесконечности, NaN, субнормальные числа
summary: Что означают порядки из одних нулей и из одних единиц. Плюс и минус ноль, бесконечности при переполнении и делении на ноль, NaN, который не равен самому себе, и как он ломает поиск максимума и сортировку. Субнормальные числа и постепенная потеря точности у нуля, fpclassify, полный порядок через биты.
sources: Seacord «Effective C», 2nd ed. (2025), гл. 3, «Floating-Point Values» (fpclassify, субнормальные числа, бесконечности и NaN); Gustedt «Modern C», 3rd ed. (2025), 5.7.8; стандарт IEEE 754-2019, разделы 3.4 (кодирование), 5.10 (totalOrder), 6 (бесконечности и NaN)
---

В формуле обычного числа `(-1)^s * 1.F * 2^(E - 127)` порядок `E` пробегает значения от 1 до 254. Два крайних значения поля, 0 и 255, зарезервированы:

| Порядок `E` | Дробная часть `F` | Что это |
|---|---|---|
| 0 | 0 | ноль, `+0` или `-0` по знаку |
| 0 | не 0 | **субнормальное** число `0.F * 2^-126` |
| 1…254 | любая | обычное число `1.F * 2^(E - 127)` |
| 255 | 0 | бесконечность, `+inf` или `-inf` |
| 255 | не 0 | **NaN** — «не число» |

У `double` то же самое с порядком 0 и 2047.

## Ноль со знаком

Ноль с битом знака 1 — это `-0.0`. Он равен обычному нулю, `-0.0 == 0.0` истинно, но некоторые операции знак замечают:

```c
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <math.h>

int main(void)
{
    float pz = 0.0f, nz = -0.0f;
    uint32_t bp, bn;
    memcpy(&bp, &pz, sizeof bp);
    memcpy(&bn, &nz, sizeof bn);

    printf("bits %08X %08X\n", (unsigned)bp, (unsigned)bn);
    printf("equal: %d\n", pz == nz);
    printf("1/+0 = %f, 1/-0 = %f\n", 1.0f / pz, 1.0f / nz);
    printf("signbit: %d %d\n", signbit(pz) != 0, signbit(nz) != 0);
    printf("printf: %g %g\n", pz, nz);
    printf("-1e-30f * 1e-30f = %g\n", -1e-30f * 1e-30f);
    return 0;
}
```

Машина предупредит о сравнении `pz == nz` — здесь оно намеренное: проверяем, что знак нуля сравнение не видит. Так же намеренны сравнения с NaN ниже.

Минус ноль получается, когда отрицательный результат слишком мал и округлился до нуля: знак сохраняет информацию, с какой стороны к нулю подошли. Проверить знак нуля можно только `signbit` или по битам — сравнение его не видит.

## Бесконечности

Результат, который больше `FLT_MAX`, округляется до бесконечности — это **переполнение**. Деление ненулевого числа на ноль тоже даёт бесконечность (для целых деление на ноль — неопределённое поведение, а для чисел с плавающей точкой по IEEE 754 — определённый результат). С бесконечностью можно считать дальше: `inf + 1 = inf`, `1 / inf = 0`, `-inf < x` для любого конечного `x`.

```c
#include <stdio.h>
#include <float.h>
#include <math.h>

int main(void)
{
    float big = FLT_MAX;
    float zero = 0.0f;

    printf("FLT_MAX * 2 = %f\n", big * 2.0f);
    printf("-1 / 0      = %f\n", -1.0f / zero);
    printf("1 / inf     = %f\n", 1.0f / INFINITY);
    printf("inf > FLT_MAX: %d\n", INFINITY > FLT_MAX);
    printf("isinf: %d\n", isinf(big * 2.0f) != 0);
    printf("double: %g\n", (double)big * 2.0);
    return 0;
}
```

Последняя строка показывает, что переполнение — свойство типа: в `double` удвоенное `FLT_MAX` легко помещается.

## NaN

**NaN** (Not a Number) — результат операций, у которых нет разумного ответа: `0 / 0`, `inf - inf`, `0 * inf`, `sqrt(-1)`. Макрос `NAN` из `<math.h>` даёт готовый NaN.

Главное свойство NaN: **любое сравнение с ним ложно**, кроме `!=`. Даже `x == x` ложно, если `x` — NaN. Отсюда старый способ проверки `x != x`; понятнее — макрос `isnan(x)`. А NaN в арифметике заражает всё: любой результат с NaN-аргументом — снова NaN.

```c
#include <stdio.h>
#include <math.h>

int main(void)
{
    float zero = 0.0f;
    float n = zero / zero;

    printf("n == n: %d, n != n: %d, isnan: %d\n", n == n, n != n, isnan(n) != 0);
    printf("n < 1: %d, n > 1: %d, n == 1: %d\n", n < 1.0f, n > 1.0f, n == 1.0f);
    printf("isnan(n + 1): %d, isnan(inf - inf): %d\n", isnan(n + 1.0f) != 0, isnan(INFINITY - INFINITY) != 0);

    /* Максимум, который ломает NaN в начале массива. */
    float v[] = { NAN, 3.0f, 7.0f, 5.0f };
    float max = v[0];
    for (int i = 1; i < 4; i++)
        if (v[i] > max)
            max = v[i];
    printf("naive max is nan: %d\n", isnan(max) != 0);

    /* fmaxf пропускает NaN: из двух аргументов берёт не-NaN. */
    float good = v[0];
    for (int i = 1; i < 4; i++)
        good = fmaxf(good, v[i]);
    printf("fmaxf: %.1f\n", good);
    return 0;
}
```

`v[i] > max` при `max`, равном NaN, всегда ложно — и NaN из первого элемента остаётся «максимумом» навсегда. Тот же NaN ломает сортировку: функция сравнения для `qsort`, которая отвечает «не меньше и не больше» на любой вопрос о NaN, нарушает транзитивность, и результат сортировки непредсказуем.

> [!WARNING]
> Как `printf` печатает NaN, зависит от библиотеки: `nan`, `-nan`, `1.#QNAN` у старой msvcrt. Знак у NaN тоже не определён: у x86 `0/0` даёт NaN с битом знака 1. Поэтому NaN проверяют `isnan`, а не по тексту вывода и не по конкретным битам.

Биты NaN: порядок из единиц и любая ненулевая дробная часть. Старший бит дробной части отличает **тихий** NaN (бит 1, просто проходит через вычисления) от **сигнального** (бит 0, при использовании может вызвать исключение процессора). Остальные 22 бита — «полезная нагрузка», которую программы иногда используют для пометок.

## Субнормальные числа

Наименьшее обычное положительное `float` — `FLT_MIN` = 2⁻¹²⁶, биты `0x00800000`. Если бы ниже был сразу ноль, между нулём и `FLT_MIN` зияла бы дыра, в миллионы раз шире шага сетки рядом с `FLT_MIN`. Порядок 0 заполняет её **субнормальными** числами `0.F * 2^-126` — без скрытой единицы, с тем же шагом 2⁻¹⁴⁹, что и у чисел возле `FLT_MIN`. Наименьшее из них — `FLT_TRUE_MIN` = 2⁻¹⁴⁹, биты `0x00000001`.

Точность у субнормальных падает: чем ближе к нулю, тем меньше значащих цифр остаётся. Это **постепенная потеря точности** (gradual underflow) вместо резкого обрыва в ноль.

```c
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <float.h>

static unsigned bits_of(float f)
{
    uint32_t b;
    memcpy(&b, &f, sizeof b);
    return (unsigned)b;
}

/* Класс по полю порядка: 0 — ноль или субнормальное, 255 — inf или NaN. */
static const char *kind(float f)
{
    unsigned b = bits_of(f), e = (b >> 23) & 0xFFu, frac = b & 0x7FFFFFu;
    if (e == 0)
        return frac ? "subnormal" : "zero";
    return e == 0xFFu ? (frac ? "nan" : "inf") : "normal";
}

int main(void)
{
    printf("FLT_MIN      %08X  %s\n", bits_of(FLT_MIN), kind(FLT_MIN));
    printf("FLT_MIN / 2  %08X  %s\n", bits_of(FLT_MIN / 2), kind(FLT_MIN / 2));
    printf("FLT_TRUE_MIN %08X  %s\n", bits_of(FLT_TRUE_MIN), kind(FLT_TRUE_MIN));

    /* Сколько раз можно поделить FLT_MIN пополам, пока не получится ноль. */
    float x = FLT_MIN;
    int halvings = 0;
    while (x > 0.0f) {
        x /= 2.0f;
        halvings++;
    }
    printf("halvings to zero: %d\n", halvings);

    /* Благодаря субнормальным разность различных чисел не бывает нулём. */
    float a = 1.5f * FLT_MIN, b = FLT_MIN;
    printf("a != b: %d, a - b != 0: %d\n", a != b, a - b != 0.0f);
    return 0;
}
```

От 2⁻¹²⁶ до 2⁻¹⁴⁹ — 23 деления пополам. На 24-м получается 2⁻¹⁵⁰ — ровно половина шага: ничья, и округление к чётному даёт ноль. А последняя строка показывает свойство, ради которого субнормальные и придуманы: если `a != b`, то `a - b != 0`. Без них разность `0.5 * FLT_MIN` округлилась бы в ноль, и проверка `if (a != b) y = 1 / (a - b);` делила бы на ноль.

> [!EMBEDDED]
> На многих процессорах субнормальные числа считаются в десятки раз медленнее обычных (через микрокод или программную ловушку), а у некоторых сопроцессоров и DSP есть режим «сбрасывать в ноль» (flush-to-zero), который ради скорости их отключает. В фильтрах реального времени затухающий сигнал, уходящий в субнормальные значения, иногда резко замедляет обработку — для этого и существует такой режим.

## Классификация

Стандартный макрос `fpclassify(x)` из `<math.h>` возвращает одну из констант `FP_ZERO`, `FP_SUBNORMAL`, `FP_NORMAL`, `FP_INFINITE`, `FP_NAN`. Есть и отдельные проверки: `isnan`, `isinf`, `isfinite`, `isnormal`, `signbit`. По сути они смотрят на два поля — порядок и дробную часть — ровно по таблице в начале урока.

> [!WARNING]
> Библиотеки тоже ошибаются. В MinGW.org с gcc 6.3, который стоит у этого учебника, `fpclassify` и `isnormal` называют субнормальные `float` и `double` обычными (`FP_NORMAL`): по-видимому, библиотечные `__fpclassifyf` и `__fpclassify` смотрят на число уже в 80-битном регистре сопроцессора x87, а там у него хватает порядка, чтобы быть обычным. Машина в браузере отвечает `FP_SUBNORMAL`, как требует стандарт. Поэтому пример выше классифицирует по битам, а если от ответа что-то зависит — проверяйте библиотеку на своём компиляторе.

```quiz
? Чему равно выражение `-0.0 == 0.0`?
= 1

? Какие биты у `+inf` в `float`?
+ `7F800000`: порядок из единиц, дробная часть 0
- `7FFFFFFF`
- `FFFFFFFF`

? Чем проверить, что `x` — NaN?
+ `isnan(x)` или `x != x`
- `x == NAN`
- `x == 0.0 / 0.0`
> Любое сравнение с NaN через `==` ложно, даже с самим собой.

? Сколько субнормальных положительных `float` существует?
+ 2²³ − 1: все ненулевые дробные части при порядке 0
- ни одного: всё меньше FLT_MIN — ноль
- 149

? Что напечатает `printf("%d", INFINITY - INFINITY == INFINITY - INFINITY)`?
= 0
> `inf - inf` — NaN, а NaN не равен ничему, даже такому же NaN.
```

## Упражнения

````task
id: bits-ex-4-5
title: Упражнение B4-5. Статистика с пропусками
---
Датчик присылает строку значений через пробел, а пропущенные измерения записывает словом `nan`. Бывают и выбросы — `inf` и `-inf`.

Прочитайте все слова до конца ввода: `nan` превратите в `NAN`, `inf` и `-inf` — в `±INFINITY` из `<math.h>`, остальное — в число `double` функцией `strtod`. Затем напечатайте:

```text
values 7 missing 2 infinite 1
min -1.50 max 7.00 mean 2.12
```

(это ответ для строки `nan 3 7 inf -1.5 nan 0`)

- `values` — сколько всего слов, `missing` — сколько NaN, `infinite` — сколько бесконечностей;
- `min`, `max`, `mean` — по **конечным** значениям (`isfinite`), с двумя знаками после точки;
- если конечных значений нет — вторая строка `no data`.

Заготовка уже читает и переводит слова, но считает минимум и максимум наивно: проверьте её на вводе, который начинается с `nan`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

static double parse(const char *w)
{
    if (strcmp(w, "nan") == 0)
        return NAN;
    if (strcmp(w, "inf") == 0)
        return INFINITY;
    if (strcmp(w, "-inf") == 0)
        return -INFINITY;
    return strtod(w, NULL);
}

int main(void)
{
    char w[64];
    int n = 0;
    double min = 0, max = 0, sum = 0;

    while (scanf("%63s", w) == 1) {
        double x = parse(w);
        if (n == 0 || x < min)
            min = x;
        if (n == 0 || x > max)
            max = x;
        sum += x;
        n++;
    }
    printf("values %d\n", n);
    printf("min %.2f max %.2f mean %.2f\n", min, max, sum / n);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

static double parse(const char *w)
{
    if (strcmp(w, "nan") == 0)
        return NAN;
    if (strcmp(w, "inf") == 0)
        return INFINITY;
    if (strcmp(w, "-inf") == 0)
        return -INFINITY;
    return strtod(w, NULL);
}

int main(void)
{
    char w[64];
    int n = 0, missing = 0, infinite = 0, finite = 0;
    double min = 0, max = 0, sum = 0;

    while (scanf("%63s", w) == 1) {
        double x = parse(w);
        n++;
        if (isnan(x)) {
            missing++;
            continue;
        }
        if (isinf(x)) {
            infinite++;
            continue;
        }
        if (finite == 0 || x < min)
            min = x;
        if (finite == 0 || x > max)
            max = x;
        sum += x;
        finite++;
    }
    printf("values %d missing %d infinite %d\n", n, missing, infinite);
    if (finite == 0)
        printf("no data\n");
    else
        printf("min %.2f max %.2f mean %.2f\n", min, max, sum / finite);
    return 0;
}
---tests
stdin: nan 3 7 inf -1.5 nan 0
stdout:
values 7 missing 2 infinite 1
min -1.50 max 7.00 mean 2.12
===
stdin: 4 2.5 -3
stdout:
values 3 missing 0 infinite 0
min -3.00 max 4.00 mean 1.17
===
stdin: nan nan -inf
stdout:
values 3 missing 2 infinite 1
no data
===
stdin: -inf 1e6 nan -2
stdout:
values 4 missing 1 infinite 1
min -2.00 max 1000000.00 mean 499999.00
---hint
Сначала классифицируйте: `isnan(x)` — пропуск, `isinf(x)` — бесконечность, и в обоих случаях `continue`. Минимум и максимум начинайте с первого **конечного** значения — отдельным счётчиком конечных.
````

````task
id: bits-ex-4-6
title: Упражнение B4-6. Полный порядок
---
Сравнение `<` не упорядочивает все числа `float`: NaN не меньше и не больше ничего, а `-0` и `+0` равны. В IEEE 754 есть операция **totalOrder** — порядок, в котором все битовые записи стоят по местам:

```text
-NaN < -inf < отрицательные < -0 < +0 < положительные < +inf < +NaN
```

Его легко получить из битов. Превратите 32 бита в ключ без знака: у положительных (бит 31 равен 0) установите бит 31, у отрицательных инвертируйте **все** биты. Ключи, сравниваемые как обычные целые без знака, идут в нужном порядке.

Прочитайте до конца ввода числа `float` в виде восьми шестнадцатеричных цифр, отсортируйте их по ключу (`qsort`) и напечатайте по одному на строке: биты и класс — `nan`, `inf`, `zero`, `subnormal` или `normal` со знаком `+` или `-`.

```text
FF800000 -inf
80000000 -zero
00000001 +subnormal
```
---starter
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

static int cmp(const void *pa, const void *pb)
{
    uint32_t a = *(const uint32_t *)pa, b = *(const uint32_t *)pb;
    return (a > b) - (a < b);
}

int main(void)
{
    uint32_t v[100];
    unsigned x;
    int n = 0;

    while (n < 100 && scanf("%x", &x) == 1)
        v[n++] = x;
    qsort(v, (size_t)n, sizeof v[0], cmp);
    for (int i = 0; i < n; i++)
        printf("%08X\n", (unsigned)v[i]);
    return 0;
}
---solution
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

/* Ключ totalOrder: целое без знака, растущее вместе с числом. */
static uint32_t key(uint32_t b)
{
    return (b >> 31) ? ~b : (b | 0x80000000u);
}

static int cmp(const void *pa, const void *pb)
{
    uint32_t a = key(*(const uint32_t *)pa), b = key(*(const uint32_t *)pb);
    return (a > b) - (a < b);
}

static const char *kind(uint32_t b)
{
    uint32_t e = (b >> 23) & 0xFFu, f = b & 0x7FFFFFu;
    if (e == 0xFFu)
        return f ? "nan" : "inf";
    if (e == 0)
        return f ? "subnormal" : "zero";
    return "normal";
}

int main(void)
{
    uint32_t v[100];
    unsigned x;
    int n = 0;

    while (n < 100 && scanf("%x", &x) == 1)
        v[n++] = x;
    qsort(v, (size_t)n, sizeof v[0], cmp);
    for (int i = 0; i < n; i++)
        printf("%08X %c%s\n", (unsigned)v[i], (v[i] >> 31) ? '-' : '+', kind(v[i]));
    return 0;
}
---tests
stdin: 3F800000 FFC00000 00000000 80000000 7F800000 BF800000 00000001 FF800000 7FC00000 00800000 80000001 40000000
stdout:
FFC00000 -nan
FF800000 -inf
BF800000 -normal
80000001 -subnormal
80000000 -zero
00000000 +zero
00000001 +subnormal
00800000 +normal
3F800000 +normal
40000000 +normal
7F800000 +inf
7FC00000 +nan
===
stdin: 7F7FFFFF 7F800000 7F800001 3F800001 3F800000
stdout:
3F800000 +normal
3F800001 +normal
7F7FFFFF +normal
7F800000 +inf
7F800001 +nan
---hint
Для положительных `key = b | 0x80000000`: они встают выше всех отрицательных. Для отрицательных `key = ~b`: чем больше модуль, тем больше биты и тем **меньше** инвертированный ключ. Класс — по таблице в начале урока: порядок 255 или 0, дробная часть ноль или нет.
````
