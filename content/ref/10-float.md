---
id: float
title: <float.h>
group: Types and limits
summary: Свойства типов с плавающей точкой: точность `DBL_EPSILON`, `DBL_DIG`, диапазон `DBL_MAX`, `DBL_MIN`.
---

Почти везде `float` и `double` устроены по стандарту IEEE 754: `float` — 32 бита (24 бита мантиссы, около 7 десятичных цифр), `double` — 64 бита (53 бита мантиссы, около 15–16 цифр). Константы заголовка описывают именно это устройство.

## DBL_EPSILON, FLT_EPSILON — шаг после единицы {#epsilon}

```c norun
#define FLT_EPSILON 1.19209290e-7F
#define DBL_EPSILON 2.2204460492503131e-16
```

Разность между `1.0` и следующим представимым числом. Показывает **относительную** точность: числа около `x` отстоят друг от друга примерно на `x * DBL_EPSILON`. Поэтому сравнивать с допуском `fabs(a - b) < DBL_EPSILON` разумно только для чисел около единицы; для произвольных берут относительный допуск.

```c
#include <float.h>
#include <math.h>
#include <stdio.h>

/* a and b are equal up to a relative tolerance. */
static int nearly_equal(double a, double b) {
    return fabs(a - b) <= 8 * DBL_EPSILON * fmax(fabs(a), fabs(b));
}

int main(void) {
    printf("1 + eps   != 1: %d\n", 1.0 + DBL_EPSILON != 1.0);
    printf("1 + eps/2 != 1: %d\n", 1.0 + DBL_EPSILON / 2 != 1.0);
    double x = 0.1 * 3, y = 0.3;
    printf("0.1*3 == 0.3: %d, nearly: %d\n", x == y, nearly_equal(x, y));
    printf("1e20 + 1 == 1e20: %d\n", 1e20 + 1 == 1e20);
    return 0;
}
```

## DBL_MAX, DBL_MIN, DBL_TRUE_MIN, FLT_MAX, FLT_MIN, FLT_TRUE_MIN — диапазон {#range}

```c norun
#define FLT_MAX 3.40282347e+38F       #define FLT_MIN 1.17549435e-38F
#define DBL_MAX 1.7976931348623157e+308
#define DBL_MIN 2.2250738585072014e-308
#define FLT_TRUE_MIN 1.40129846e-45F  /* C11 */
#define DBL_TRUE_MIN 4.9406564584124654e-324  /* C11 */
```

`DBL_MAX` — наибольшее конечное `double`; больше — бесконечность. `DBL_MIN` — наименьшее **положительное нормализованное** число, а не самое отрицательное (это `-DBL_MAX`). Ниже `DBL_MIN` ещё есть субнормальные (денормализованные) числа с потерей точности; наименьшее из них — `DBL_TRUE_MIN`, а его половина округляется уже до нуля. Подробно — в уроке [Особые значения](#/l/bits-4-3).

```c
#include <float.h>
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("DBL_MAX = %g\n", DBL_MAX);
    printf("DBL_MIN = %g\n", DBL_MIN);
    printf("DBL_TRUE_MIN = %g, half of it = %g\n", DBL_TRUE_MIN, DBL_TRUE_MIN / 2);
    printf("FLT_MAX = %g, FLT_TRUE_MIN = %g\n", FLT_MAX, FLT_TRUE_MIN);
    printf("DBL_MAX * 2 is inf: %d\n", isinf(DBL_MAX * 2) != 0);
    printf("lowest double = %g\n", -DBL_MAX);
    return 0;
}
```

## DBL_DIG, FLT_DIG, DBL_MANT_DIG, DBL_DECIMAL_DIG — точность в цифрах {#digits}

```c norun
#define FLT_DIG 6            #define DBL_DIG 15
#define FLT_MANT_DIG 24      #define DBL_MANT_DIG 53
#define DBL_DECIMAL_DIG 17   /* C11 */
#define DECIMAL_DIG ...      /* C99: enough digits for the widest type */
#define FLT_RADIX 2
```

`DBL_DIG` — сколько десятичных цифр переживут путь «текст → `double` → текст». `DBL_DECIMAL_DIG` — сколько цифр нужно напечатать, чтобы по тексту восстановить то же самое `double` (`%.17g`). `DBL_MANT_DIG` — длина мантиссы в битах; целые до `2^53` хранятся в `double` точно.

```c
#include <float.h>
#include <stdio.h>

int main(void) {
    printf("float %d digits, double %d digits\n", FLT_DIG, DBL_DIG);
    printf("0.1 with %%.15g: %.15g\n", 0.1);
    printf("0.1 with %%.17g: %.17g\n", 0.1);
    double big = 9007199254740992.0;      /* 2^53 */
    printf("2^53 + 1 == 2^53: %d\n", big + 1 == big);
    float f = 16777216.0f;                /* 2^24 */
    printf("float 2^24 + 1 == 2^24: %d\n", f + 1.0f == f);
    return 0;
}
```

## FLT_EVAL_METHOD, FLT_ROUNDS, DBL_MAX_EXP, DBL_MAX_10_EXP, LDBL_MAX — как считает машина {#method}

```c norun
#define FLT_EVAL_METHOD ...   /* C99: 0, 1, 2 or negative */
#define FLT_ROUNDS      1     /* rounding of additions: 1 is "to nearest" */
#define FLT_MIN_EXP (-125)    #define FLT_MAX_EXP 128
#define DBL_MIN_EXP (-1021)   #define DBL_MAX_EXP 1024
#define DBL_MIN_10_EXP (-307) #define DBL_MAX_10_EXP 308
#define LDBL_MAX ...  #define LDBL_MIN ...  #define LDBL_EPSILON ...  #define LDBL_DIG ...
```

`FLT_EVAL_METHOD` говорит, с какой точностью вычисляются промежуточные результаты: `0` — в типе самих операндов, `1` — `float` считается как `double`, `2` — всё считается как `long double`. Значение `2` типично для 32-разрядного x86 с сопроцессором x87: там `x * y == z` может оказаться ложным, хотя `z` только что получили тем же умножением. Запись в переменную или приведение типа отбрасывает лишнюю точность.

`DBL_MAX_10_EXP` — наибольшая степень десяти, которая помещается в `double`. У каждой константы `DBL_…` есть двойник `FLT_…` и `LDBL_…`; размер и точность `long double` зависят от компилятора.

```c
#include <float.h>
#include <stdio.h>

int main(void) {
    printf("double exponent: %d .. %d\n", DBL_MIN_EXP, DBL_MAX_EXP);
    printf("largest power of ten: 1e%d\n", DBL_MAX_10_EXP);
    printf("float exponent max: %d\n", FLT_MAX_EXP);
    return 0;
}
```
