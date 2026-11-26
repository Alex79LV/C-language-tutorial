---
id: malloc-free
title: malloc и free
summary: Куча и время жизни, malloc и проверка на NULL, sizeof *p, calloc, free, утечка, использование после освобождения, повторное освобождение, владелец памяти, структуры в куче.
sources: Прата, гл. 12 («Allocated Memory: malloc() and free()») и 14 («Structure, Pointers, and malloc()»); Кочан, гл. 17 («Dynamic Memory Allocation»); Шилдт «Полный справочник по C», гл. 5; King, гл. 17.1–17.4; Reek «Pointers on C», гл. 11
---

## Третий вид памяти

До сих пор у переменных было два времени жизни:

- **локальные** живут, пока выполняется их блок;
- **глобальные и static** живут всю программу.

И в обоих случаях размер известен заранее. Но часто его узнают только во время работы: сколько строк в файле, сколько сообщений пришло. Для этого есть **куча** (*heap*) — память, которую программа берёт и возвращает сама.

```c debug
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int n = 5;
    int *a = malloc(n * sizeof *a);     /* room for n numbers */

    if (a == NULL) {                    /* there may be no memory */
        printf("out of memory\n");
        return 1;
    }
    for (int i = 0; i < n; i++) {
        a[i] = i * i;                   /* use it as an array */
    }
    for (int i = 0; i < n; i++) {
        printf("%d ", a[i]);
    }
    printf("\n");
    free(a);                            /* give it back */
    return 0;
}
```

Нажмите **Debug**: кроме переменных вы увидите блок в куче и стрелку от `a` к нему.

- `malloc(n)` выделяет `n` **байт** и возвращает адрес первого. Тип результата — `void *`, он сам превращается в указатель нужного типа.
- `sizeof *a` — размер того, на что указывает `a`. Лучше, чем `sizeof(int)`: если тип `a` изменится, выражение останется верным.
- Если памяти нет, `malloc` возвращает `NULL`. **Проверяйте всегда.**
- `free(a)` возвращает блок. Вызывать её нужно ровно один раз для каждого `malloc`.

Обе функции объявлены в `<stdlib.h>`.

## Содержимое

Память от `malloc` **не обнулена**. Если нужны нули, есть `calloc(число, размер)`:

```c
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *counts = calloc(10, sizeof *counts);   /* ten zeros */

    if (counts == NULL) {
        return 1;
    }
    for (const char *s = "31415926535"; *s != '\0'; s++) {
        counts[*s - '0']++;
    }
    for (int d = 0; d < 10; d++) {
        printf("%d", counts[d]);
    }
    printf("\n");
    free(counts);
    return 0;
}
```

## Структура в куче

```c debug
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char name[20];
    int age;
} person_t;

person_t *person_create(const char *name, int age)
{
    person_t *p = malloc(sizeof *p);

    if (p != NULL) {
        strncpy(p->name, name, sizeof p->name - 1);
        p->name[sizeof p->name - 1] = '\0';
        p->age = age;
    }
    return p;                           /* the block outlives the function */
}

int main(void)
{
    person_t *a = person_create("Anna", 30);
    person_t *b = person_create("Boris", 41);

    if (a != NULL && b != NULL) {
        printf("%s %d, %s %d\n", a->name, a->age, b->name, b->age);
    }
    free(a);
    free(b);
    return 0;
}
```

Вот чем куча отличается от локальной переменной: функция закончилась, а объект живёт дальше. Адрес локальной переменной возвращать нельзя, адрес блока из `malloc` — можно.

> [!NOTE]
> `free(NULL)` ничего не делает и ошибкой не является. Поэтому в конце можно освобождать не проверяя.

## Четыре ошибки

### Утечка

Блок больше не нужен, но не освобождён, и адрес потерян:

```c norun
int *p = malloc(100);
p = malloc(200);            /* the first block is lost forever */
```

Короткая программа этого не заметит: при её завершении память вернётся системе. Программа, которая работает месяцами, однажды исчерпает всю память.

### Обращение после free

```c error="runtime"
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int *p = malloc(sizeof *p);

    if (p == NULL) {
        return 1;
    }
    *p = 5;
    free(p);
    printf("%d\n", *p);         /* the block is not ours any more */
    return 0;
}
```

Учебная машина останавливает такую программу. Настоящая обычно напечатает мусор или даже прежнее значение — и сломается позже, в другом месте. Помогает привычка сразу после `free(p)` писать `p = NULL;`.

### Повторный free

```c error="runtime"
#include <stdlib.h>

int main(void)
{
    int *p = malloc(16);

    free(p);
    free(p);                    /* already free */
    return 0;
}
```

### Выход за границу

```c error="runtime"
#include <stdlib.h>

int main(void)
{
    int *a = malloc(5);         /* 5 bytes, not 5 numbers! */

    if (a == NULL) {
        return 1;
    }
    a[3] = 1;
    free(a);
    return 0;
}
```

Здесь забыли умножить на `sizeof *a`. Настоящая программа испортит служебные данные кучи и упадёт, скорее всего, в одном из следующих `malloc` или `free`.

## Кто владелец

Главный вопрос динамической памяти: **кто вызовет `free`?** Договоритесь заранее и напишите об этом в комментарии:

- функция с именем `…_create` возвращает новый блок, освобождает его вызывающий;
- функция, которая принимает `const char *`, ничего не освобождает и адрес не запоминает.

Удобно держать пары: `person_create` и `person_destroy`, даже если внутри второй только `free`.

Другие идиомы и каталог ошибок — в уроке [Динамическая память и ошибки с указателями](#/l/ptr-3-4) трека «Указатели».

> [!EMBEDDED]
> На микроконтроллерах кучу обычно запрещают (MISRA C:2012, правило 21.3) и заменяют статическим пулом блоков — см. [MISRA. Препроцессор и библиотека](#/l/emb-1-5). Понимать `malloc` всё равно нужно: на ПК и в Linux-устройствах без неё не обойтись.

```quiz
? Сколько байт выделит вызов, если `double` занимает 8 байт?
| double *p = malloc(10 * sizeof *p);
= 80

? Что вернёт `malloc`, если памяти нет?
= NULL

? Что лежит в памяти сразу после `malloc`?
+ неопределённые значения
- нули
- пробелы

? Где ошибка?
| char *s = malloc(strlen(text));
| strcpy(s, text);
+ не выделено место для завершающего нуля
- нужно `sizeof text`
- `strcpy` не работает с кучей

? Сколько раз нужно вызвать `free` для одного `malloc`?
= 1
```

## Практика

````task
id: reverse-numbers
title: Числа задом наперёд
---
Первое число ввода — `n`, дальше `n` целых чисел. Напечатайте их в обратном порядке через пробел. `n` может быть любым, поэтому массив выделяется в куче. Если `n` меньше 1, напечатайте `nothing`.

Обычных массивов в программе нет, вся память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int n;

    if (scanf("%d", &n) != 1 || n < 1) {
        printf("nothing\n");
        return 0;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    int n;

    if (scanf("%d", &n) != 1 || n < 1) {
        printf("nothing\n");
        return 0;
    }

    int *a = malloc(n * sizeof *a);

    if (a == NULL) {
        printf("out of memory\n");
        return 1;
    }
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &a[i]) != 1) {
            a[i] = 0;
        }
    }
    for (int i = n - 1; i >= 0; i--) {
        printf("%d%c", a[i], (i > 0) ? ' ' : '\n');
    }
    free(a);
    return 0;
}
---rules
require /\bmalloc\s*\(|\bcalloc\s*\(/ Память выделяется в куче.
require /\bfree\s*\(/ Память освобождается.
forbid /\bint\s+\w+\s*\[/ Обычных массивов в программе нет.
---tests
stdin: 5\n1 2 3 4 5
stdout:
5 4 3 2 1
===
stdin: 1 42
stdout:
42
===
stdin: 0
stdout:
nothing
---hint
`int *a = malloc(n * sizeof *a);`, проверка на `NULL`, потом обычная работа с массивом.
````

````task
id: duplicate-string
title: Своя strdup
---
Напишите `char *copy_string(const char *s)`: выделяет память ровно под строку с нулём, копирует и возвращает адрес (или `NULL`). И `char *join(const char *a, const char *b)`: новая строка `a`, дефис, `b`.

Программа читает пары слов и печатает результат `join`, затем копию первого слова с заглавной буквы. Исходные слова меняться не должны. Вся память освобождается.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

char *copy_string(const char *s)
{
    return NULL;
}

char *join(const char *a, const char *b)
{
    return NULL;
}

int main(void)
{
    char a[50], b[50];

    while (scanf("%49s %49s", a, b) == 2) {
        char *j = join(a, b);
        char *c = copy_string(a);

        if (j != NULL && c != NULL) {
            c[0] = (char)toupper((unsigned char)c[0]);
            printf("%s %s %s\n", j, c, a);
        }
        free(j);
        free(c);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

char *copy_string(const char *s)
{
    char *p = malloc(strlen(s) + 1);

    if (p != NULL) {
        strcpy(p, s);
    }
    return p;
}

char *join(const char *a, const char *b)
{
    char *p = malloc(strlen(a) + 1 + strlen(b) + 1);

    if (p != NULL) {
        strcpy(p, a);
        strcat(p, "-");
        strcat(p, b);
    }
    return p;
}

int main(void)
{
    char a[50], b[50];

    while (scanf("%49s %49s", a, b) == 2) {
        char *j = join(a, b);
        char *c = copy_string(a);

        if (j != NULL && c != NULL) {
            c[0] = (char)toupper((unsigned char)c[0]);
            printf("%s %s %s\n", j, c, a);
        }
        free(j);
        free(c);
    }
    return 0;
}
---rules
forbid /\bstrdup\b/ Готовая `strdup` не используется.
require /\bmalloc\s*\(\s*strlen/ Память выделяется по длине строки.
---tests
stdin: red blue
stdout:
red-blue Red red
===
stdin: a b long words
stdout:
a-b A a
long-words Long long
---hint
Под строку нужно `strlen(s) + 1` байт. Для `join`: длины обеих строк, один байт на дефис и один на ноль.
````
