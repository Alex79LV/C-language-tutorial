---
id: wctype
title: <wctype.h>
group: Strings and characters
summary: Классы и регистр широких символов: `iswalpha`, `iswdigit`, `towupper` — аналоги `<ctype.h>` для `wchar_t`.
---

## iswalpha, iswdigit, iswalnum, iswspace, iswupper, iswlower, iswpunct, iswxdigit — классы широких символов {#classes}

```c norun
int iswalpha(wint_t c);   int iswdigit(wint_t c);   int iswalnum(wint_t c);
int iswspace(wint_t c);   int iswupper(wint_t c);   int iswlower(wint_t c);
int iswpunct(wint_t c);   int iswxdigit(wint_t c);  int iswcntrl(wint_t c);
int iswprint(wint_t c);   int iswgraph(wint_t c);   int iswblank(wint_t c);
```

Работают как функции [`<ctype.h>`](#/ref/ctype/classes), но для широких символов, поэтому приводить к `unsigned char` не нужно. Будет ли буква другого алфавита считаться буквой, зависит от локали (`LC_CTYPE`); в локали `"C"` гарантированы только символы ASCII.

```c
#include <stdio.h>
#include <wctype.h>

int main(void) {
    const wchar_t *s = L"Ab1 ?";
    for (const wchar_t *p = s; *p; p++)
        printf("'%c' alpha=%d digit=%d space=%d upper=%d\n", (char)*p,
               iswalpha(*p) != 0, iswdigit(*p) != 0, iswspace(*p) != 0, iswupper(*p) != 0);
    return 0;
}
```

## towupper, towlower — регистр широкого символа

```c norun
wint_t towupper(wint_t c);
wint_t towlower(wint_t c);
```

**Возвращают** символ в другом регистре или тот же символ, если менять нечего.

```c
#include <stdio.h>
#include <wctype.h>

int main(void) {
    wchar_t w[] = L"Mixed Case";
    for (int i = 0; w[i]; i++)
        w[i] = (wchar_t)towupper(w[i]);
    for (int i = 0; w[i]; i++)
        putchar((char)w[i]);
    putchar('\n');
    return 0;
}
```
