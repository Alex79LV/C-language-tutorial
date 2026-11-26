---
id: stddef
title: <stddef.h>
group: Types and limits
summary: Базовые типы и макросы: `size_t`, `ptrdiff_t`, `NULL`, `offsetof`, `max_align_t`.
---

## size_t — размер объекта

```c norun
typedef unsigned ... size_t;
```

Беззнаковый целый тип результата `sizeof` и длины любого объекта в памяти. Его принимают и возвращают `strlen`, `malloc`, `memcpy`, `fread`, `qsort`. Индексы и длины массивов удобно хранить в `size_t`. Объявлен также в `<stdio.h>`, `<stdlib.h>`, `<string.h>`.

Тип беззнаковый, поэтому цикл «вниз до нуля» `for (size_t i = n - 1; i >= 0; i--)` никогда не кончится: `i >= 0` всегда истинно. Пишут `for (size_t i = n; i-- > 0; )`. Печатают спецификацией `%zu` (C99).

```c
#include <stddef.h>
#include <stdio.h>

int main(void) {
    int a[] = {10, 20, 30};
    size_t n = sizeof a / sizeof a[0];
    for (size_t i = n; i-- > 0; )           /* counts down safely */
        printf("a[%u] = %d\n", (unsigned)i, a[i]);
    size_t zero = 0;
    printf("0 - 1 as size_t is huge: %d\n", zero - 1 > 1000000);
    return 0;
}
```

## ptrdiff_t — разность указателей

```c norun
typedef signed ... ptrdiff_t;
```

Знаковый целый тип разности двух указателей на элементы одного массива: `p - q` — число элементов между ними (не байтов). Печатают `%td`.

```c
#include <stddef.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *s = "key=value";
    const char *eq = strchr(s, '=');
    ptrdiff_t pos = eq - s;
    printf("'=' at index %d, key length %d\n", (int)pos, (int)pos);
    return 0;
}
```

## NULL — нулевой указатель

```c norun
#define NULL ((void *)0)    /* or just 0 */
```

Указатель, который ни на что не указывает. Его возвращают функции, когда результата нет (`fopen`, `malloc`, `strchr`), им отмечают конец списка. Разыменование `NULL` — неопределённое поведение, обычно аварийное завершение программы. Объявлен во многих заголовках. В C23 появилось ключевое слово `nullptr`.

```c
#include <stddef.h>
#include <stdio.h>

struct node { int value; struct node *next; };

int main(void) {
    struct node c = {3, NULL}, b = {2, &c}, a = {1, &b};
    for (struct node *p = &a; p != NULL; p = p->next)
        printf("%d ", p->value);
    printf("\n");
    return 0;
}
```

## offsetof — смещение поля в структуре

```c norun
#define offsetof(type, member) ...   /* size_t */
```

**Возвращает** смещение поля `member` от начала структуры в байтах. Показывает, где компилятор вставил байты выравнивания. Нужен при разборе двоичных форматов и в приёме «структура по указателю на её поле» (`container_of` в ядре Linux).

```c
#include <stddef.h>
#include <stdio.h>

struct record {
    char tag;        /* 1 byte, then padding */
    int id;          /* aligned to 4 */
    char name[3];
    double score;    /* aligned to 8 or 4, depends on the platform */
};

int main(void) {
    printf("tag at %u, id at %u, name at %u\n",
           (unsigned)offsetof(struct record, tag), (unsigned)offsetof(struct record, id),
           (unsigned)offsetof(struct record, name));
    printf("padding after tag: %u bytes\n", (unsigned)(offsetof(struct record, id) - 1));
    return 0;
}
```

## max_align_t, wchar_t — выравнивание и широкий символ {#max_align_t}

```c norun
typedef ... max_align_t;   /* C11: the strictest alignment of any basic type */
typedef ... wchar_t;       /* wide character, see <wchar.h> */
```

`_Alignof(max_align_t)` — выравнивание, которого достаточно для любого базового типа; именно с таким выравниванием `malloc` возвращает память. Свой распределитель памяти (пул, арена) должен выдавать блоки с тем же выравниванием. `wchar_t` — тип широкого символа: 2 байта в Windows, 4 в Linux.

```c norun
#include <stddef.h>
#include <stdio.h>

int main(void) {
    printf("malloc alignment: %u\n", (unsigned)_Alignof(max_align_t));
    printf("wchar_t: %u bytes\n", (unsigned)sizeof(wchar_t));
    return 0;
}
```
