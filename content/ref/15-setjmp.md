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
- `setjmp` можно использовать только в условии `if`, `switch` или цикла или как отдельную инструкцию.

```c
#include <setjmp.h>
#include <stdio.h>

static jmp_buf on_error;

/* Parses one digit; on anything else jumps back to main. */
static int digit(const char **p) {
    if (**p < '0' || **p > '9')
        longjmp(on_error, (int)(*p)[0]);      /* "throw" the bad char */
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
        int bad = setjmp(on_error);
        if (bad == 0)
            printf("%s = %d\n", inputs[i], sum(inputs[i]));
        else
            printf("%s: unexpected '%c'\n", inputs[i], bad);
    }
    return 0;
}
```
