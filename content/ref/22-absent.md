---
id: absent
title: Not in the VM
group: Other headers
summary: Заголовки стандарта, которых нет в браузерной машине учебника: комплексные числа, среда плавающей точки, потоки, атомарные операции. Примеры — для gcc.
---

Эти заголовки входят в стандарт C99 и C11, но браузерная машина их не поддерживает. Примеры ниже не запускаются в учебнике: их можно собрать gcc на своём компьютере. Часть заголовков стандарт объявляет необязательными: если компилятор определяет макрос `__STDC_NO_THREADS__`, `__STDC_NO_ATOMICS__` или `__STDC_NO_COMPLEX__`, соответствующего заголовка нет.

## complex, I, creal, cimag, cabs, cexp — комплексные числа (complex.h) {#complex}

```c norun
#include <complex.h>           /* C99 */
double complex z = 3.0 + 4.0 * I;
double creal(double complex z);   double cimag(double complex z);
double cabs(double complex z);    double carg(double complex z);
double complex conj(double complex z);
double complex cexp(double complex z);   csqrt, cpow, clog, csin, ...
```

Тип `double complex` хранит действительную и мнимую части; `I` — мнимая единица. С комплексными числами работают обычные операции `+ - * /`. Функции названы как в `<math.h>` с буквой `c` впереди.

```c norun
#include <complex.h>
#include <stdio.h>

int main(void) {
    double complex z = 3.0 + 4.0 * I;
    double complex w = z * conj(z);                 /* 25 + 0i */
    printf("|z| = %g, arg = %g\n", cabs(z), carg(z));
    printf("z * conj(z) = %g%+gi\n", creal(w), cimag(w));
    double complex e = cexp(I * 3.14159265358979);  /* about -1 */
    printf("e^(i*pi) = %.3f%+.3fi\n", creal(e), cimag(e));
    return 0;
}
```

## fenv, fetestexcept, fesetround — среда плавающей точки (fenv.h) {#fenv}

```c norun
#include <fenv.h>              /* C99 */
int feclearexcept(int excepts);
int fetestexcept(int excepts);     /* FE_DIVBYZERO, FE_OVERFLOW, FE_INVALID, FE_INEXACT, FE_UNDERFLOW */
int feraiseexcept(int excepts);
int feholdexcept(fenv_t *env);     /* save the state and clear the flags */
int fesetenv(const fenv_t *env);   int feupdateenv(const fenv_t *env);
int fegetround(void);
int fesetround(int mode);          /* FE_TONEAREST, FE_UPWARD, FE_DOWNWARD, FE_TOWARDZERO */
```

Процессор отмечает особые события арифметики флагами: деление на ноль, переполнение, недопустимая операция, потеря точности. `fetestexcept` их читает, `feclearexcept` сбрасывает. `fesetround` меняет режим округления — от него зависят `rint` и результаты всех операций.

```c norun
#include <fenv.h>
#include <math.h>
#include <stdio.h>

int main(void) {
    feclearexcept(FE_ALL_EXCEPT);
    volatile double zero = 0.0;
    double r = 1.0 / zero;
    if (fetestexcept(FE_DIVBYZERO)) printf("division by zero, result %g\n", r);

    fesetround(FE_UPWARD);
    printf("rint(2.1) rounding up: %g\n", rint(2.1));
    fesetround(FE_TONEAREST);
    return 0;
}
```

## tgmath — математика для любого типа (tgmath.h) {#tgmath}

```c norun
#include <tgmath.h>            /* C99 */
```

Подключает `<math.h>` и `<complex.h>` и делает из имён функций **типонезависимые** макросы: `sqrt(x)` вызывает `sqrtf` для `float`, `sqrt` для `double`, `sqrtl` для `long double` и `csqrt` для комплексного аргумента. Сделано через `_Generic` (C11) или встроенные средства компилятора.

```c norun
#include <tgmath.h>
float f = sqrt(2.0f);          /* calls sqrtf */
long double l = sqrt(2.0L);    /* calls sqrtl */
```

## thrd_create, mtx_lock, cnd_wait — потоки (threads.h) {#threads}

```c norun
#include <threads.h>           /* C11, optional */
int thrd_create(thrd_t *thr, int (*func)(void *), void *arg);
int thrd_join(thrd_t thr, int *res);
int mtx_init(mtx_t *mtx, int type);   int mtx_lock(mtx_t *mtx);   int mtx_unlock(mtx_t *mtx);
int cnd_wait(cnd_t *cond, mtx_t *mtx);   int cnd_signal(cnd_t *cond);
void call_once(once_flag *flag, void (*func)(void));    /* run func exactly once */
int tss_create(tss_t *key, void (*dtor)(void *));       /* per-thread storage */
```

Переносимый интерфейс потоков: создание и ожидание потока, мьютексы, условные переменные, переменные с хранением на поток (`thread_local`). Его поддерживают не все библиотеки: в MinGW и старых glibc его нет, и вместо него пользуются POSIX threads (`pthread_create`) или Windows API (`CreateThread`).

```c norun
#include <stdio.h>
#include <threads.h>

static int counter = 0;
static mtx_t lock;

static int worker(void *arg) {
    for (int i = 0; i < 100000; i++) {
        mtx_lock(&lock);
        counter++;
        mtx_unlock(&lock);
    }
    (void)arg;
    return 0;
}

int main(void) {
    thrd_t a, b;
    mtx_init(&lock, mtx_plain);
    thrd_create(&a, worker, NULL);
    thrd_create(&b, worker, NULL);
    thrd_join(a, NULL);
    thrd_join(b, NULL);
    printf("counter = %d\n", counter);     /* 200000 thanks to the mutex */
    mtx_destroy(&lock);
    return 0;
}
```

## atomic_int, atomic_fetch_add, atomic_load — атомарные операции (stdatomic.h) {#stdatomic}

```c norun
#include <stdatomic.h>         /* C11, optional */
atomic_int counter = 0;        /* ATOMIC_VAR_INIT(0) in C11; removed in C23 */
int atomic_fetch_add(atomic_int *obj, int arg);
int atomic_load(const atomic_int *obj);
void atomic_store(atomic_int *obj, int desired);
bool atomic_compare_exchange_strong(atomic_int *obj, int *expected, int desired);
atomic_flag busy = ATOMIC_FLAG_INIT;    /* the only type that is always lock-free */
bool atomic_flag_test_and_set(atomic_flag *f);   void atomic_flag_clear(atomic_flag *f);
```

Атомарная операция выполняется целиком, и другой поток не увидит её наполовину. `atomic_fetch_add(&counter, 1)` — счётчик без мьютекса. Кроме того, атомарные операции задают **порядок памяти**: что другой поток гарантированно увидит после чтения флага. Во встраиваемых системах так же обмениваются данными с обработчиками прерываний.

```c norun
#include <stdatomic.h>
static atomic_int ready = 0;
/* producer */  data = 42; atomic_store(&ready, 1);
/* consumer */  while (!atomic_load(&ready)) { } use(data);
```

## char16_t, char32_t, mbrtoc32 — символы Юникода (uchar.h) {#uchar}

```c norun
#include <uchar.h>             /* C11 */
typedef ... char16_t;          /* UTF-16 code unit, literals u"..." */
typedef ... char32_t;          /* UTF-32 code point, literals U"..." */
size_t mbrtoc32(char32_t *pc32, const char *s, size_t n, mbstate_t *ps);
size_t c32rtomb(char *s, char32_t c32, mbstate_t *ps);
```

Типы с известной кодировкой, в отличие от `wchar_t`: `char16_t` — UTF-16, `char32_t` — UTF-32. Строки `u8"…"` — UTF-8, `u"…"` — UTF-16, `U"…"` — UTF-32. Функции переводят между многобайтовой записью текущей локали и этими типами. В C23 добавлен тип `char8_t` для UTF-8.

```c norun
#include <uchar.h>
const char32_t *s = U"Привет";     /* 6 code points, 4 bytes each */
```
