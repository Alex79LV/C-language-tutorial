---
id: kr-7-5
title: Построчный ввод-вывод. Прочие функции
summary: fgets и fputs — как они устроены и как на них построить get_line. Обзор стандартной библиотеки: строки, классы символов, ungetc, system, управление памятью и классическая ошибка при освобождении списка, математика, случайные числа. Разделы 7.7–7.8, упражнение 7-9.
sources: K&R 2nd ed., гл. 7.7–7.8 и прил. B; Керниган, Ритчи (2001), гл. 7.7–7.8; Beej's Guide to C, Volume II (Library Reference) и «C Standard Library Tutorial» — справочники в библиотеке; Plauger «The Standard C Library»
---

## 7.7. Построчный ввод и вывод

`fgets(line, maxline, fp)` читает следующую строку из файла `fp`, **включая** `'\n'`, в массив `line`. Читается не больше `maxline - 1` символов, и в конце всегда ставится `'\0'`. Функция возвращает `line`, а в конце файла или при ошибке — `NULL`. (Наша `get_line` возвращала длину строки. Это удобнее, ведь ноль там означал конец файла.)

`fputs(s, fp)` записывает строку `s` в файл. Перевод строки она не добавляет. Возвращает `EOF` при ошибке и неотрицательное число при успехе.

Ничего особенного в этих функциях нет. Вот как они могли бы быть написаны:

```c
#include <stdio.h>

/* my_fgets: get at most n chars from iop */
char *my_fgets(char *s, int n, FILE *iop)
{
    int c;
    char *cs = s;

    while (--n > 0 && (c = getc(iop)) != EOF)
        if ((*cs++ = c) == '\n')
            break;
    *cs = '\0';
    return (c == EOF && cs == s) ? NULL : s;
}

/* my_fputs: put string s on file iop */
int my_fputs(const char *s, FILE *iop)
{
    int c;

    while ((c = *s++))
        if (putc(c, iop) == EOF)
            return EOF;
    return 0;
}

int main(void)
{
    char buf[8];

    while (my_fgets(buf, sizeof buf, stdin) != NULL) {
        my_fputs("[", stdout);
        my_fputs(buf, stdout);
        my_fputs("]", stdout);
    }
    return 0;
}
```

Запустите с вводом в поле **Input**, где одна строка длиннее 7 символов: она придёт по частям, и `'\n'` окажется только в последней части.

> [!NOTE]
> Почему `gets` и `puts` устроены иначе? `gets` удаляет `'\n'`, а `puts` его добавляет. Книга называет это историческим наследием. А `gets` удалили из стандарта C11, потому что она не знает размера массива: см. урок 2.6.

На `fgets` легко построить нашу `get_line`:

```c norun
/* get_line: read a line, return length */
int get_line(char *line, int max)
{
    if (fgets(line, max, stdin) == NULL)
        return 0;
    return strlen(line);
}
```

Чтобы убрать `'\n'` из строки, прочитанной `fgets`, пишут: `line[strcspn(line, "\n")] = '\0';`. Это работает и тогда, когда перевода строки нет.

## 7.8. Прочие функции

Стандартная библиотека велика. Книга кратко перечисляет самое полезное, а полное описание — в её приложении B. В нашей библиотеке есть отдельные справочники: «Beej's Guide to C, Volume II», «C Standard Library Tutorial», книга Плоджера «The Standard C Library».

### Строки — `<string.h>`

| Функция | Действие |
|---|---|
| `strcat(s, t)`, `strncat(s, t, n)` | приписать `t` (не больше `n` символов) к концу `s` |
| `strcmp(s, t)`, `strncmp(s, t, n)` | сравнить; результат < 0, 0 или > 0 |
| `strcpy(s, t)`, `strncpy(s, t, n)` | скопировать `t` в `s` |
| `strlen(s)` | длина без `'\0'` |
| `strchr(s, c)`, `strrchr(s, c)` | указатель на первое (последнее) вхождение `c` или `NULL` |
| `strstr(s, t)` | указатель на первое вхождение строки `t` |
| `strspn`, `strcspn`, `strpbrk`, `strtok` | разбор строк по наборам символов |
| `memcpy`, `memmove`, `memcmp`, `memset` | то же для произвольных байтов |

### Классы символов — `<ctype.h>`

`isalpha(c)`, `isupper(c)`, `islower(c)`, `isdigit(c)`, `isalnum(c)`, `isspace(c)`, `ispunct(c)` и другие возвращают ненулевое значение («истина») или 0. Функции `toupper(c)` и `tolower(c)` переводят регистр. Аргумент — `int`, равный `EOF` или значению `unsigned char`. Отсюда приведение `(unsigned char)`, которое мы ставили в главах 5 и 6.

### ungetc

`ungetc(c, fp)` возвращает символ `c` обратно в поток. Гарантирован возврат только **одного** символа. Это библиотечная версия нашего `ungetch`. Её можно использовать с любой функцией ввода: `scanf`, `getc`, `getchar`.

### Выполнение команд — system

`system("date")` передаёт строку командному процессору операционной системы и ждёт завершения команды. Результат зависит от системы. В UNIX это код возврата команды. Учебная машина внешних команд не выполняет: у неё `system` возвращает −1.

### Управление памятью

`malloc(n)` возвращает указатель на `n` байт **неинициализированной** памяти или `NULL`, если памяти нет. `calloc(n, size)` выделяет память под массив из `n` объектов размером `size` и **обнуляет** её. `free(p)` освобождает память, полученную от `malloc` или `calloc`.

Книга предупреждает о классической ошибке. **Нельзя обращаться к памяти после `free`**, даже в следующей строке:

```c error="runtime"
#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

int main(void)
{
    struct node *head = NULL;

    for (int i = 3; i > 0; i--) {           /* build the list 1 -> 2 -> 3 */
        struct node *n = malloc(sizeof *n);
        n->value = i;
        n->next = head;
        head = n;
    }
    for (struct node *p = head; p != NULL; p = p->next)    /* WRONG */
        free(p);                            /* p->next is read after free(p)! */
    return 0;
}
```

Учебная машина остановит программу с ошибкой *heap-use-after-free* в заголовке цикла. Настоящая программа часто «работает», и это хуже всего: ошибка проявится позже и в другом месте. Правильно сначала сохранить указатель на следующий элемент:

```c
#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

int main(void)
{
    struct node *head = NULL, *p, *q;

    for (int i = 3; i > 0; i--) {
        struct node *n = malloc(sizeof *n);
        if (n == NULL)
            return 1;
        n->value = i;
        n->next = head;
        head = n;
    }
    for (p = head; p != NULL; p = p->next)
        printf("%d ", p->value);
    printf("\n");
    for (p = head; p != NULL; p = q) {      /* RIGHT */
        q = p->next;
        free(p);
    }
    return 0;
}
```

Нельзя освобождать то, что получено не от `malloc`, и нельзя освобождать дважды. Учебная машина ловит оба случая.

### Математика — `<math.h>`

`sin`, `cos`, `atan2(y, x)`, `exp`, `log` (натуральный), `log10`, `pow(x, y)`, `sqrt`, `fabs` и другие. Все принимают и возвращают `double`. Под Linux при компоновке может понадобиться флаг `-lm`.

### Случайные числа — `<stdlib.h>`

`rand()` возвращает псевдослучайное целое от 0 до `RAND_MAX` (не меньше 32767). `srand(seed)` задаёт начальное значение последовательности. Вещественное число в диапазоне [0, 1) получают так:

```c
#include <stdio.h>
#include <stdlib.h>

#define frand() ((double) rand() / (RAND_MAX + 1.0))

int main(void)
{
    srand(2024);
    for (int i = 0; i < 3; i++)
        printf("%d ", rand() % 6 + 1);      /* dice: 1..6 */
    double x = frand();     /* not printf("%f %f", frand(), frand()): */
    double y = frand();     /* the order of evaluating arguments is unspecified */
    printf("\n%.4f %.4f\n", x, y);
    return 0;
}
```

Обратите внимание на комментарий. Если написать `printf("%.4f %.4f", frand(), frand())`, то, какое из чисел будет первым, решает компилятор: порядок вычисления аргументов не определён (раздел 2.12). gcc для 32-битного x86 вычисляет аргументы справа налево, а учебная машина — слева направо. На этой ловушке спотыкаются даже опытные программисты.

Учебная машина использует тот же алгоритм `rand`, что и библиотека Microsoft, поэтому числа совпадают с gcc под Windows. На Linux последовательность другая: алгоритм стандартом не задан.

> [!WARNING]
> `rand` не годится для криптографии и паролей, а `rand() % 6` даёт слегка неравномерное распределение. Для учебных программ это неважно, для серьёзных задач есть специальные генераторы.

```quiz
? Что содержит `line` после `fgets(line, 5, fp)`, если в файле строка `"abcdefg\n"`?
+ `"abcd"` — 4 символа и `'\0'`
- `"abcde"`
- `"abcdefg\n"`
> Читается не больше `n - 1` символов. Остаток строки придёт при следующем вызове.

? Чем `calloc(10, sizeof(int))` отличается от `malloc(10 * sizeof(int))`?
+ `calloc` заполняет память нулями
- `calloc` выделяет память в стеке
- ничем
> `malloc` возвращает память с мусором.

? Что не так в цикле `for (p = head; p; p = p->next) free(p);`?
+ после `free(p)` выражение `p->next` читает уже освобождённую память
- `free` нельзя вызывать в цикле
- нужно освобождать с конца списка
> Сохраните `p->next` во временную переменную до `free(p)`.

? Сколько символов гарантированно можно вернуть в поток через `ungetc`?
= 1
> Стандарт гарантирует один символ. Наш `ungetch` из главы 4 позволял больше.
```

## Упражнение 7-9

> Функции вроде `isupper` можно реализовать с экономией памяти или с экономией времени. Исследуйте обе возможности.

Два подхода:

- **Сравнения**: `c >= 'A' && c <= 'Z'`. Памяти не требуется, но на каждый вызов приходится несколько операций.
- **Таблица**: массив на 257 элементов (все значения `unsigned char` плюс `EOF`), в котором для каждого символа записаны его классы как биты: «заглавная», «цифра», «пробельный»… Проверка — одно обращение к памяти и одна операция `&`, зато таблица занимает память. Так устроены `<ctype.h>` во многих библиотеках, и поэтому `isupper(c)` с отрицательным `c` (кроме `EOF`) — выход за границы этой таблицы.

````task
id: kr-ex-7-9
title: Упражнение 7-9. isupper двумя способами
---
Реализуйте классификацию символов **табличным** способом. Сделайте массив `unsigned char ctab[256]`, где для каждого кода записаны биты классов: `UPPER` (1), `LOWER` (2), `DIGIT` (4), `SPACE` (8). Заполните его один раз в `init_table()`, а функции `t_isupper`, `t_islower`, `t_isdigit`, `t_isspace` пусть проверяют один бит.

Проверочная программа сравнивает ваши функции со стандартными из `<ctype.h>` для всех кодов 0…255 и считает символы каждого класса. Для кодов больше 127 стандартные функции в локали `"C"` возвращают 0.
---starter
#include <stdio.h>
#include <ctype.h>

#define UPPER 1
#define LOWER 2
#define DIGIT 4
#define SPACE 8

unsigned char ctab[256];

void init_table(void)
{

}

int t_isupper(int c) { return 0; }
int t_islower(int c) { return 0; }
int t_isdigit(int c) { return 0; }
int t_isspace(int c) { return 0; }

int main(void)
{
    int counts[4] = {0}, mismatches = 0;

    init_table();
    for (int c = 0; c < 256; c++) {
        int mine[4] = { !!t_isupper(c), !!t_islower(c), !!t_isdigit(c), !!t_isspace(c) };
        int std[4] = { !!isupper(c), !!islower(c), !!isdigit(c), !!isspace(c) };
        for (int k = 0; k < 4; k++) {
            counts[k] += mine[k];
            if (mine[k] != std[k])
                mismatches++;
        }
    }
    printf("upper %d, lower %d, digit %d, space %d\n", counts[0], counts[1], counts[2], counts[3]);
    printf("mismatches: %d\n", mismatches);
    printf("table size: %zu bytes\n", sizeof ctab);
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

#define UPPER 1
#define LOWER 2
#define DIGIT 4
#define SPACE 8

unsigned char ctab[256];

void init_table(void)
{
    for (int c = 'A'; c <= 'Z'; c++)
        ctab[c] |= UPPER;
    for (int c = 'a'; c <= 'z'; c++)
        ctab[c] |= LOWER;
    for (int c = '0'; c <= '9'; c++)
        ctab[c] |= DIGIT;
    const char *spaces = " \t\n\v\f\r";
    for (const char *p = spaces; *p; p++)
        ctab[(unsigned char)*p] |= SPACE;
}

int t_isupper(int c) { return ctab[(unsigned char)c] & UPPER; }
int t_islower(int c) { return ctab[(unsigned char)c] & LOWER; }
int t_isdigit(int c) { return ctab[(unsigned char)c] & DIGIT; }
int t_isspace(int c) { return ctab[(unsigned char)c] & SPACE; }

int main(void)
{
    int counts[4] = {0}, mismatches = 0;

    init_table();
    for (int c = 0; c < 256; c++) {
        int mine[4] = { !!t_isupper(c), !!t_islower(c), !!t_isdigit(c), !!t_isspace(c) };
        int std[4] = { !!isupper(c), !!islower(c), !!isdigit(c), !!isspace(c) };
        for (int k = 0; k < 4; k++) {
            counts[k] += mine[k];
            if (mine[k] != std[k])
                mismatches++;
        }
    }
    printf("upper %d, lower %d, digit %d, space %d\n", counts[0], counts[1], counts[2], counts[3]);
    printf("mismatches: %d\n", mismatches);
    printf("table size: %zu bytes\n", sizeof ctab);
    return 0;
}
---tests
stdout:
upper 26, lower 26, digit 10, space 6
mismatches: 0
table size: 256 bytes
---hint
Таблица глобальная, значит, она уже заполнена нулями. Остаётся пройти циклами по диапазонам `'A'…'Z'`, `'a'…'z'`, `'0'…'9'` и по шести пробельным символам, устанавливая биты через `|=`.
---hint
Пробельные символы в Си: пробел, `'\t'`, `'\n'`, `'\v'`, `'\f'`, `'\r'`.
````
