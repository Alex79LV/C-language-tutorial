---
id: setjmp
title: <setjmp.h>
group: Errors and control
summary: Нелокальный переход `setjmp` и `longjmp`: выход из глубины вложенных вызовов сразу в нужную функцию.
---

## setjmp, longjmp, jmp_buf — нелокальный переход {#setjmp}

```c norun
typedef ... jmp_buf;
int setjmp(jmp_buf env);                  /* a macro */
_Noreturn void longjmp(jmp_buf env, int val);
```

`setjmp` запоминает в `env` точку программы и **возвращает** `0`. Позже `longjmp(env, val)` из любой вложенной функции возвращает управление в эту точку, и `setjmp` «возвращается второй раз» — уже со значением `val` (если `val` равен `0`, то с `1`). Все функции между ними завершаются мгновенно, без выполнения оставшегося кода.

Так в Си делают подобие исключений: парсер на глубине десяти рекурсивных вызовов находит ошибку и сразу возвращается в верхнюю функцию.

Ограничения:
- функция, вызвавшая `setjmp`, должна ещё выполняться, когда вызывают `longjmp`;
- локальные переменные этой функции, изменённые между `setjmp` и `longjmp`, после перехода имеют неопределённое значение, если не объявлены `volatile`;
- память, файлы и другие ресурсы, захваченные пропущенными функциями, сами не освобождаются;
- вызов `setjmp` может стоять только в условии `if`, `switch` или цикла (сам по себе, с `!` или в сравнении с целой константой) либо быть отдельной инструкцией. Запись `int r = setjmp(env);` стандарт не разрешает, хотя многие компиляторы её принимают. Поэтому подробности ошибки передают через отдельную переменную.

```c
#include <setjmp.h>
#include <stdio.h>

static jmp_buf on_error;
static char bad_char;                         /* what went wrong */

/* Parses one digit; on anything else jumps back to main. */
static int digit(const char **p) {
    if (**p < '0' || **p > '9') {
        bad_char = **p;
        longjmp(on_error, 1);                 /* "throw" */
    }
    return *(*p)++ - '0';
}

/* Sum of digits separated by '+', e.g. "1+2+3". */
static int sum(const char *s) {
    int total = digit(&s);
    while (*s == '+') { s++; total += digit(&s); }
    return total;
}

int main(void) {
    const char *inputs[] = {"1+2+3", "4+x", "9"};
    for (int i = 0; i < 3; i++) {
        if (setjmp(on_error) == 0)
            printf("%s = %d\n", inputs[i], sum(inputs[i]));
        else
            printf("%s: unexpected '%c'\n", inputs[i], bad_char);
    }
    return 0;
}
```
