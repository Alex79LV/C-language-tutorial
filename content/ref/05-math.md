---
id: math
title: <math.h>
group: Numbers
summary: Математика с плавающей точкой: корни, степени, логарифмы, тригонометрия, округление, проверка на NaN и бесконечность.
---

Функции работают с `double`. С C99 у каждой есть варианты для `float` и `long double` с буквой `f` и `l` в конце: `sqrtf`, `sqrtl`. Углы — в **радианах**: `sin(90)` — это синус 90 радиан, а не градусов.

В Linux программу с `<math.h>` собирают с ключом `-lm` (`gcc prog.c -lm`), иначе компоновщик не найдёт функции; в Windows (MinGW) ключ не обязателен.

Особые значения: `INFINITY` (бесконечность), `NAN` (не число, «not a number»), `HUGE_VAL` (результат при переполнении, обычно та же бесконечность). Ошибки области (`sqrt(-1)`) и диапазона (`exp(1000)`) сообщаются через [`errno`](#/ref/errno/errno) или флаги `<fenv.h>`.

## fabs — модуль числа

```c norun
double fabs(double x);
```

**Возвращает** `|x|`. Для целых есть `abs` из [`<stdlib.h>`](#/ref/stdlib/abs). Частая ошибка — `abs(-2.7)`: аргумент превратится в `int`, и получится `2`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("%g %g %g\n", fabs(-2.7), fabs(3.0), fabs(-0.0));
    /* Comparing doubles: "almost equal", not ==. */
    double a = 0.1 + 0.2, b = 0.3;
    printf("a == b: %d, close: %d\n", a == b, fabs(a - b) < 1e-9);
    return 0;
}
```

## sqrt, cbrt, hypot — корни

```c norun
double sqrt(double x);
double cbrt(double x);           /* C99 */
double hypot(double x, double y); /* C99 */
```

`sqrt` — квадратный корень, для отрицательного `x` **возвращает** NaN и ставит `errno = EDOM`. `cbrt` — кубический корень, определён и для отрицательных. `hypot` — длина гипотенузы `sqrt(x*x + y*y)`, но без переполнения в промежуточном квадрате.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("sqrt(2) = %.6f\n", sqrt(2.0));
    printf("cbrt(-27) = %g\n", cbrt(-27.0));
    printf("hypot(3, 4) = %g\n", hypot(3.0, 4.0));
    printf("hypot(1e200, 1e200) = %g\n", hypot(1e200, 1e200));   /* x*x would overflow */
    return 0;
}
```

## pow, exp, exp2, expm1 — степени и экспонента

```c norun
double pow(double x, double y);
double exp(double x);
double exp2(double x);    /* C99 */
double expm1(double x);   /* C99: exp(x) - 1, precise near 0 */
```

`pow(x, y)` — `x` в степени `y`. Отрицательное `x` с дробной степенью даёт NaN. `exp(x)` — `e` в степени `x`, `exp2(x)` — `2` в степени `x`. Для целых степеней двойки удобнее сдвиг `1 << n`, а возводить целое в квадрат проще умножением `x * x`, чем `pow`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("pow(2, 10) = %g\n", pow(2, 10));
    printf("pow(9, 0.5) = %g\n", pow(9, 0.5));
    printf("pow(-8, 1.0/3) is nan: %d\n", isnan(pow(-8, 1.0 / 3)) != 0);
    printf("exp(1) = %.6f\n", exp(1));
    printf("exp2(0.5) = %.6f\n", exp2(0.5));
    /* Compound interest: 1000 at 5% for 10 years. */
    printf("%.2f\n", 1000 * pow(1.05, 10));
    return 0;
}
```

## log, log10, log2, log1p — логарифмы

```c norun
double log(double x);     /* natural, base e */
double log10(double x);
double log2(double x);    /* C99 */
double log1p(double x);   /* C99: log(1 + x), precise near 0 */
```

**Возвращают** логарифм по основанию `e`, 10 и 2. `log(0)` — минус бесконечность (ошибка полюса, `errno = ERANGE`), логарифм отрицательного числа — NaN (`EDOM`). Логарифм по любому основанию: `log(x) / log(base)`. Число цифр в десятичной записи целого `n > 0` — `(int)log10(n) + 1`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("log(e) = %g\n", log(exp(1.0)));
    printf("log10(1000) = %g\n", log10(1000));
    printf("log2(1024) = %g\n", log2(1024));
    printf("log base 3 of 81 = %g\n", log(81) / log(3));
    printf("digits in 12345: %d\n", (int)log10(12345) + 1);
    printf("log(0) = %g\n", log(0));
    return 0;
}
```

## sin, cos, tan — тригонометрия

```c norun
double sin(double x);
double cos(double x);
double tan(double x);
```

Аргумент — угол в радианах. Градусы переводят умножением на `π / 180`. Константы `M_PI` в стандарте нет (она есть в POSIX и в MinGW, но не при `-std=c11`), поэтому `π` часто получают как `acos(-1.0)` или записывают числом.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    const double PI = acos(-1.0);
    for (int deg = 0; deg <= 90; deg += 30) {
        double r = deg * PI / 180;
        printf("%2d deg: sin=%.4f cos=%.4f\n", deg, sin(r), cos(r));
    }
    printf("tan(45 deg) = %.4f\n", tan(PI / 4));
    return 0;
}
```

## asin, acos, atan, atan2 — обратные тригонометрические функции

```c norun
double asin(double x);   /* [-pi/2, pi/2], x in [-1, 1] */
double acos(double x);   /* [0, pi],       x in [-1, 1] */
double atan(double x);   /* (-pi/2, pi/2) */
double atan2(double y, double x);  /* [-pi, pi] */
```

**Возвращают** угол в радианах. `atan2(y, x)` — угол точки `(x, y)` относительно оси X с учётом четверти: `atan(y / x)` не отличает `(1, 1)` от `(-1, -1)` и делит на ноль при `x == 0`, а `atan2` — да и нет. Обратите внимание на порядок: сначала `y`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    const double DEG = 180 / acos(-1.0);
    printf("asin(0.5) = %.1f deg\n", asin(0.5) * DEG);
    printf("atan2(1, 1)   = %6.1f deg\n", atan2(1, 1) * DEG);
    printf("atan2(-1, -1) = %6.1f deg\n", atan2(-1, -1) * DEG);
    printf("atan2(1, 0)   = %6.1f deg\n", atan2(1, 0) * DEG);
    return 0;
}
```

## sinh, cosh, tanh, asinh, acosh, atanh — гиперболические функции {#sinh}

```c norun
double sinh(double x);   double asinh(double x);   /* a...: C99 */
double cosh(double x);   double acosh(double x);
double tanh(double x);   double atanh(double x);
```

Гиперболические синус, косинус, тангенс и обратные к ним. `tanh` часто встречается как функция активации в нейросетях, `cosh` описывает провисающую цепь.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("sinh(1)=%.4f cosh(1)=%.4f tanh(1)=%.4f\n", sinh(1), cosh(1), tanh(1));
    printf("cosh^2 - sinh^2 = %.4f\n", cosh(2) * cosh(2) - sinh(2) * sinh(2));
    printf("asinh(sinh(0.7)) = %.4f\n", asinh(sinh(0.7)));
    return 0;
}
```

## floor, ceil, round, trunc — округление до целого

```c norun
double floor(double x);   /* down: floor(-2.5) = -3 */
double ceil(double x);    /* up:   ceil(-2.5) = -2 */
double round(double x);   /* to nearest, halves away from zero (C99) */
double trunc(double x);   /* toward zero (C99) */
```

**Возвращают** целое значение, но типа `double`: чтобы получить `int`, нужно приведение. Само приведение `(int)x` отбрасывает дробную часть, то есть работает как `trunc`. Число страниц для `n` строк по 30 на странице — `ceil(n / 30.0)` или в целых `(n + 29) / 30`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    double v[] = {2.5, 2.4, -2.5, -2.6};
    printf("   x   floor  ceil round trunc (int)\n");
    for (int i = 0; i < 4; i++)
        printf("%5.1f %5g %5g %5g %5g %5d\n", v[i], floor(v[i]), ceil(v[i]), round(v[i]), trunc(v[i]), (int)v[i]);
    printf("round to 2 places: %.2f\n", round(3.14159 * 100) / 100);
    return 0;
}
```

## lround, llround, rint, nearbyint, lrint, llrint — округление с выбором типа и режима {#lround}

```c norun
long lround(double x);         /* like round, result in long */
long long llround(double x);
double rint(double x);         /* current rounding mode, usually to even */
double nearbyint(double x);
long lrint(double x);
long long llrint(double x);
```

`lround` округляет как `round` (половину — от нуля) и сразу **возвращает** целый тип. `rint` и `nearbyint` округляют по текущему режиму — по умолчанию к ближайшему, а половину к **чётному** («банковское» округление): `rint(2.5) == 2`, `rint(3.5) == 4`. Так меньше накапливается ошибка при суммировании многих округлённых значений.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    for (double x = 0.5; x < 4; x += 1)
        printf("x=%.1f lround=%ld rint=%g\n", x, lround(x), rint(x));
    return 0;
}
```

## fmod, remainder, remquo — остаток от деления

```c norun
double fmod(double x, double y);
double remainder(double x, double y);   /* C99 */
double remquo(double x, double y, int *quo);   /* C99 */
```

`fmod(x, y)` — остаток `x - n*y`, где `n` — частное, округлённое к нулю; знак как у `x`, как у операции `%` для целых. `remainder` округляет частное к ближайшему целому, поэтому результат лежит в `[-|y|/2, |y|/2]`. `remquo` считает то же, что `remainder`, и записывает в `*quo` знак и младшие биты частного (не меньше трёх); в браузерной машине её нет. Операция `%` для `double` не определена — для этого и нужна `fmod`. Удобно приводить угол к диапазону `[0, 360)`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("fmod(7.5, 2) = %g\n", fmod(7.5, 2));
    printf("fmod(-7.5, 2) = %g\n", fmod(-7.5, 2));
    printf("remainder(7.5, 2) = %g\n", remainder(7.5, 2));
    double angle = fmod(-30.0, 360.0);
    if (angle < 0) angle += 360;
    printf("normalized angle: %g\n", angle);
    return 0;
}
```

## modf, frexp, ldexp, scalbn, logb, ilogb — части числа {#modf}

```c norun
double modf(double x, double *intpart);     /* fraction; integer part to *intpart */
double frexp(double x, int *exp);           /* x = m * 2^exp, 0.5 <= |m| < 1 */
double ldexp(double m, int exp);            /* m * 2^exp */
double scalbn(double x, int n);             /* x * FLT_RADIX^n (C99) */
double scalbln(double x, long n);           /* the same with a long exponent (C99) */
double logb(double x);                      /* exponent as double (C99) */
int ilogb(double x);                        /* exponent as int (C99) */
```

`modf` делит число на целую и дробную части с одинаковым знаком. `frexp` раскладывает число на мантиссу и показатель степени двойки — так число и хранится в памяти по IEEE 754; `ldexp` собирает обратно. Умножение на степень двойки через `ldexp` точное.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    double ip;
    double fp = modf(-3.75, &ip);
    printf("modf(-3.75): int %g, frac %g\n", ip, fp);

    int e;
    double m = frexp(48.0, &e);
    printf("48 = %g * 2^%d\n", m, e);
    printf("ldexp(0.75, 6) = %g\n", ldexp(0.75, 6));
    printf("ilogb(48) = %d, logb(0.1) = %g\n", ilogb(48.0), logb(0.1));
    return 0;
}
```

## fmin, fmax, fdim, fma — минимум, максимум, разность, умножение со сложением {#fmin}

```c norun
double fmin(double x, double y);              /* C99 */
double fmax(double x, double y);
double fdim(double x, double y);              /* x - y if x > y, else 0 */
double fma(double x, double y, double z);     /* x * y + z, rounded once */
```

`fmin` и `fmax` **возвращают** меньшее и большее; если одно из чисел NaN, возвращается другое. Для целых таких функций в стандарте нет — пишут условие или макрос. `fma` считает `x * y + z` с одним округлением в конце, поэтому точнее, чем два отдельных действия.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("fmin=%g fmax=%g\n", fmin(2.5, -1), fmax(2.5, -1));
    printf("fmax(NAN, 3) = %g\n", fmax(NAN, 3));
    printf("fdim(5, 3)=%g fdim(3, 5)=%g\n", fdim(5, 3), fdim(3, 5));
    printf("fma(2, 3, 4) = %g\n", fma(2, 3, 4));
    return 0;
}
```

## copysign, nextafter, nan — знак и соседние числа {#copysign}

```c norun
double copysign(double x, double y);   /* |x| with the sign of y (C99) */
double nextafter(double x, double y);  /* next representable double from x toward y */
double nexttoward(double x, long double y);   /* the same, y is long double (C99) */
double nan(const char *tag);           /* a quiet NaN */
```

`copysign` переносит знак, в том числе знак нуля. `nextafter` даёт соседнее представимое число — наглядно показывает, что между `double` есть промежутки: шаг после `1.0` равен `DBL_EPSILON`.

```c
#include <float.h>
#include <math.h>
#include <stdio.h>

int main(void) {
    printf("copysign(3, -0.0) = %g\n", copysign(3, -0.0));
    double next = nextafter(1.0, 2.0);
    printf("step after 1.0: %g (DBL_EPSILON %g)\n", next - 1.0, DBL_EPSILON);
    printf("nan(\"\") is nan: %d\n", isnan(nan("")) != 0);
    return 0;
}
```

## isnan, isinf, isfinite, isnormal, fpclassify, signbit — проверка особых значений {#isnan}

```c norun
int isnan(real x);         /* macros, any floating type (C99) */
int isinf(real x);
int isfinite(real x);
int isnormal(real x);
int fpclassify(real x);    /* FP_NAN, FP_INFINITE, FP_ZERO, FP_SUBNORMAL, FP_NORMAL */
int signbit(real x);
```

NaN не равен ничему, даже самому себе: `x == x` ложно для NaN, поэтому проверяют только `isnan(x)`. Бесконечность получается при делении на ноль в плавающей арифметике и при переполнении. `isfinite` истинно для обычных чисел и ложно для бесконечностей и NaN. `signbit` отличает `-0.0` от `0.0`, хотя `-0.0 == 0.0`; знак у NaN бывает любым — у `0.0 / 0.0` на процессорах x86 он отрицательный.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    double zero = 0.0;
    double v[] = {1.5, 1.0 / zero, -1.0 / zero, zero / zero, 0.0};
    const char *name[] = {"1.5", "1/0", "-1/0", "0/0", "0"};
    for (int i = 0; i < 5; i++)
        printf("%-5s nan=%d inf=%d finite=%d zero=%d\n", name[i], isnan(v[i]) != 0, isinf(v[i]) != 0,
               isfinite(v[i]) != 0, fpclassify(v[i]) == FP_ZERO);
    double n = zero / zero;
    printf("NaN == NaN: %d\n", n == n);
    printf("signbit: -1/0 %d, -0.0 %d, 0.0 %d\n", signbit(-1.0 / zero) != 0, signbit(-0.0) != 0, signbit(0.0) != 0);
    return 0;
}
```

## isgreater, isless, islessgreater, isunordered — сравнение без сигнала о NaN {#isgreater}

```c norun
int isgreater(real x, real y);        /* x > y  (macros, C99) */
int isgreaterequal(real x, real y);   /* x >= y */
int isless(real x, real y);           /* x < y */
int islessequal(real x, real y);      /* x <= y */
int islessgreater(real x, real y);    /* x < y || x > y */
int isunordered(real x, real y);      /* x or y is NaN */
```

Дают тот же ответ, что обычные операции сравнения, но не поднимают флаг `FE_INVALID` из [`<fenv.h>`](#/ref/absent/fenv), если один из аргументов NaN. С NaN все они, кроме `isunordered`, ложны. Обратите внимание: `!(x > y)` и `x <= y` — не одно и то же, если возможен NaN.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    double x = 2.0, y = NAN;
    printf("isgreater(2, 1)   = %d\n", isgreater(x, 1.0) != 0);
    printf("isgreater(2, NAN) = %d\n", isgreater(x, y) != 0);
    printf("isless(2, NAN)    = %d\n", isless(x, y) != 0);
    printf("isunordered       = %d\n", isunordered(x, y) != 0);
    return 0;
}
```

## erf, erfc, tgamma, lgamma — специальные функции {#erf}

```c norun
double erf(double x);      /* error function (C99) */
double erfc(double x);     /* 1 - erf(x) */
double tgamma(double x);   /* gamma function: tgamma(n) = (n-1)! */
double lgamma(double x);   /* log of |gamma(x)| */
```

`erf` нужна в статистике: вероятность, что нормально распределённая величина отклонится от среднего меньше чем на `k` стандартных отклонений, равна `erf(k / sqrt(2))`. `tgamma` обобщает факториал на дробные числа, `lgamma` — его логарифм, когда сам факториал не помещается в `double`.

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    for (int k = 1; k <= 3; k++)
        printf("within %d sigma: %.4f\n", k, erf(k / sqrt(2.0)));
    printf("tgamma(6) = %g (5!)\n", tgamma(6));
    printf("tgamma(0.5)^2 = %.6f (pi)\n", tgamma(0.5) * tgamma(0.5));
    printf("ln(100!) = %.3f\n", lgamma(101));
    return 0;
}
```

## HUGE_VAL, INFINITY, NAN — особые константы {#constants}

```c norun
#define HUGE_VAL  ...   /* double result on overflow, usually +infinity */
#define HUGE_VALF ...   /* the same for float (C99), HUGE_VALL for long double */
#define INFINITY  ...   /* float positive infinity (C99) */
#define NAN       ...   /* float quiet NaN (C99) */
```

Бесконечность удобна как начальное значение поиска минимума: любое число меньше её. Константа `NAN` помечает «нет значения» в массиве измерений. При печати `printf` выводит их как `inf` и `nan` (в Windows иногда `1.#INF`, зависит от библиотеки).

```c
#include <math.h>
#include <stdio.h>

int main(void) {
    double data[] = {4.5, NAN, -2.0, 7.25};
    double lo = INFINITY;
    int valid = 0;
    for (int i = 0; i < 4; i++) {
        if (isnan(data[i])) continue;          /* skip missing values */
        valid++;
        if (data[i] < lo) lo = data[i];
    }
    printf("min of %d valid values: %g\n", valid, lo);
    printf("HUGE_VAL is inf: %d\n", isinf(HUGE_VAL) != 0);
    return 0;
}
```
