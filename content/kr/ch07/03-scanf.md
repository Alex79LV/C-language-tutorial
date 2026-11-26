---
id: kr-7-3
title: Форматированный ввод — scanf
summary: scanf и sscanf подробно: что значат пробелы в формате, подавление присваивания %*, %[...], чтение дат в разных форматах, приём «прочитать строку, потом разобрать её sscanf». Раздел 7.4, упражнения 7-4 и 7-5.
sources: K&R 2nd ed., гл. 7.4 и прил. B1.3; Керниган, Ритчи (2001), гл. 7.4; основной курс, урок 2.6 «Ввод данных: scanf»; C FAQ, разд. 12 «Stdio»
---

## 7.4. Форматированный ввод — scanf

`scanf` — аналог `printf` для ввода:

```c norun
int scanf(char *format, ...);
```

Она читает символы, преобразует их по формату и сохраняет результаты по адресам, переданным в остальных аргументах. Поэтому **каждый** из них — указатель. Забытый `&` — самая частая ошибка (урок 2.6).

`scanf` останавливается, когда исчерпан формат или когда ввод не подходит под спецификацию. Она возвращает **число успешно присвоенных значений**, а в конце файла — `EOF`. Значение 0 тоже возможно: оно означает, что первый же символ не подошёл, например буква вместо числа. Следующий вызов начнёт читать сразу после последнего прочитанного символа.

Есть и `sscanf(string, format, ...)`, которая читает не из ввода, а **из строки**.

### Строка формата

- **Пробелы и табуляции** в формате пропускают любое количество пробельных символов во вводе, в том числе ноль и в том числе переводы строк.
- **Обычные символы** (кроме `%`) должны совпасть со следующим непробельным символом ввода. Иначе `scanf` остановится.
- **Спецификации**: `%`, необязательная звёздочка `*` (**подавление присваивания**: значение читается, но никуда не записывается), необязательная максимальная ширина поля, необязательный модификатор `h`, `l` или `L` и символ преобразования.

| Символ | Ввод | Аргумент |
|---|---|---|
| `d` | десятичное целое | `int *` |
| `i` | целое в десятичной, восьмеричной (`0…`) или шестнадцатеричной (`0x…`) записи | `int *` |
| `o`, `x`, `u` | восьмеричное, шестнадцатеричное, беззнаковое | `unsigned *` |
| `c` | символы (по умолчанию один); пробелы **не** пропускаются | `char *` |
| `s` | слово — последовательность непробельных символов; добавляется `'\0'` | `char *` достаточной длины |
| `e`, `f`, `g` | вещественное число | `float *` (с `l` — `double *`) |
| `[…]` | самая длинная последовательность символов из набора; `[^…]` — не из набора | `char *` |
| `n` | ничего не читает, записывает число уже прочитанных символов | `int *` |
| `%` | символ `%` | — |

Все спецификации, кроме `%c`, `%[` и `%n`, сначала пропускают пробельные символы, включая переводы строк. Поэтому `scanf` не видит строк: ей безразлично, на одной строке числа или на разных.

> [!WARNING]
> `%s` без ширины так же опасна, как `gets`: длинное слово перепишет память за концом массива. Всегда указывайте ширину на единицу меньше размера массива: `char word[20]; scanf("%19s", word);`.

### Пример: калькулятор-сумматор

Книга приводит маленький калькулятор, который печатает нарастающую сумму чисел:

```c stdin="1.5\n2.25 10\n-0.75\n"
#include <stdio.h>

int main(void)      /* rudimentary calculator */
{
    double sum = 0, v;

    while (scanf("%lf", &v) == 1)
        printf("\t%.2f\n", sum += v);
    return 0;
}
```

### Пример: даты в разных форматах

Дату вида `25 Dec 1988` читают одним вызовом. У `monthname` нет `&`: имя массива — уже указатель.

```c stdin="25 Dec 1988\n"
#include <stdio.h>

int main(void)
{
    int day, year;
    char monthname[20];

    if (scanf("%d %19s %d", &day, monthname, &year) == 3)
        printf("day %d, month %s, year %d\n", day, monthname, year);
    return 0;
}
```

Литеральные символы в формате удобны для дат вида `mm/dd/yy`: `scanf("%d/%d/%d", &month, &day, &year)`.

Но что делать, если формат ввода заранее не известен? `scanf` нельзя «вернуть назад», если попытка не удалась. Книга советует приём, который стоит запомнить: **сначала прочитать строку целиком** (`fgets` или своей `get_line`), **а потом разбирать её `sscanf`**, перебирая варианты. Строку можно разбирать сколько угодно раз.

```c stdin="25 Dec 1988\n12/25/88\nnonsense\n2024-02-29\n"
#include <stdio.h>

int main(void)
{
    char line[100], monthname[20];
    int day, month, year;

    while (fgets(line, sizeof line, stdin) != NULL) {
        if (sscanf(line, "%d %19s %d", &day, monthname, &year) == 3)
            printf("valid: %s %d %d\n", monthname, day, year);       /* 25 Dec 1988 */
        else if (sscanf(line, "%d/%d/%d", &month, &day, &year) == 3)
            printf("valid: %d/%d/%d\n", month, day, year);            /* mm/dd/yy */
        else if (sscanf(line, "%d-%d-%d", &year, &month, &day) == 3)
            printf("valid: %04d-%02d-%02d\n", year, month, day);      /* ISO 8601 */
        else
            printf("invalid: %s", line);
    }
    return 0;
}
```

### %*, %[ ] и %n

```c stdin="name=Ada; age=36; lang=C\n"
#include <stdio.h>

int main(void)
{
    char line[100], key[20], value[20];
    int age, used;

    fgets(line, sizeof line, stdin);
    sscanf(line, "%*[^;]; age=%d", &age);           /* skip "name=Ada", read the age */
    printf("age: %d\n", age);

    const char *p = line;
    while (sscanf(p, " %19[^=]=%19[^;\n]%n", key, value, &used) == 2) {
        printf("[%s] -> [%s]\n", key, value);
        p += used;
        if (*p == ';')
            p++;
    }
    return 0;
}
```

- `%*[^;]` читает всё до `;` и **выбрасывает**: звёздочка подавляет присваивание. Такие поля не считаются в результате `scanf`.
- `%19[^=]` читает до 19 символов, кроме `=`. Это способ читать слова с пробелами или до заданного разделителя.
- `%n` записывает, сколько символов уже прочитано. С его помощью строку разбирают по частям, сдвигая указатель `p`.

> [!TIP]
> Не смешивайте `scanf` с `getchar` и `fgets` на одном вводе без необходимости. После `scanf("%d", &n)` во вводе остаётся `'\n'`, и следующий `fgets` прочитает пустую строку. Если нужно и то и другое, читайте **строки**, а числа из них доставайте через `sscanf`.

```quiz
? Что вернёт `scanf("%d %d", &a, &b)` при вводе `12 abc`?
= 1
> Первое число прочитано, на `abc` чтение остановилось. `b` не изменилась.

? Чем отличается `"%d%d"` от `"%d %d"` для `scanf`?
+ ничем: `%d` и так пропускает пробельные символы
- первый вариант не работает с пробелом между числами
- второй требует ровно один пробел
> Пробел в формате означает «любое количество пробельных символов», а `%d` их пропускает сам.

? Какой формат прочитает слово с пробелами до конца строки?
+ `"%99[^\n]"`
- `"%99s"`
- `"%c"`
> `%s` останавливается на первом пробеле. Набор `[^\n]` берёт всё, кроме перевода строки.

? Сколько значений присвоит `sscanf("x=5 y=7", "x=%*d y=%d", &v)`?
= 1
> `%*d` число читает, но не присваивает и в результате не считает.
```

## Упражнения

````task
id: kr-ex-7-4
title: Упражнение 7-4. minscanf
---
Напишите свою версию `scanf` по образцу `minprintf` — `minscanf(fmt, ...)`. Поддержите спецификации `%d`, `%f` (`float *`), `%lf` (`double *`), `%s`, `%c` и `%%`. Пробельные символы формата и обычные символы обрабатывайте так же, как `scanf`.

Подход тот же, что в упражнении 7-3: вынимайте очередной указатель через `va_arg` и вызывайте **настоящую** `scanf` с одной спецификацией. Возвращайте число успешно присвоенных значений, а если ввод закончился до первого присваивания — `EOF`.

Проверочная программа читает данные и печатает результат.
---starter
#include <stdio.h>
#include <stdarg.h>
#include <ctype.h>

int minscanf(const char *fmt, ...)
{

}

int main(void)
{
    int day, year, n;
    char month[20], c;
    double price;
    float rate;

    n = minscanf("%d %s %d", &day, month, &year);
    printf("%d: %d %s %d\n", n, day, month, year);
    n = minscanf(" price=%lf rate=%f%%", &price, &rate);
    printf("%d: %.2f %.1f\n", n, price, rate);
    n = minscanf(" %c", &c);
    printf("%d: %c\n", n, c);
    n = minscanf("%d", &day);
    printf("%d\n", n);
    return 0;
}
---solution
#include <stdio.h>
#include <stdarg.h>
#include <ctype.h>

int minscanf(const char *fmt, ...)
{
    va_list ap;
    int count = 0, r = 0;

    va_start(ap, fmt);
    for (const char *p = fmt; *p; p++) {
        if (isspace((unsigned char)*p)) {
            scanf(" ");                     /* skip white space in the input */
            continue;
        }
        if (*p != '%' || p[1] == '%') {     /* an ordinary character must match */
            if (*p == '%')
                p++;
            int c = getchar();
            if (*p == '%')
                while (isspace(c))
                    c = getchar();
            if (c == EOF) {
                r = EOF;
                break;
            }
            if (c != *p) {
                ungetc(c, stdin);
                break;
            }
            continue;
        }
        p++;
        if (*p == 'd')
            r = scanf("%d", va_arg(ap, int *));
        else if (*p == 'f')
            r = scanf("%f", va_arg(ap, float *));
        else if (*p == 'l' && p[1] == 'f') {
            p++;
            r = scanf("%lf", va_arg(ap, double *));
        } else if (*p == 's')
            r = scanf("%s", va_arg(ap, char *));
        else if (*p == 'c')
            r = scanf("%c", va_arg(ap, char *));
        else
            break;                          /* unsupported */
        if (r != 1)
            break;
        count++;
    }
    va_end(ap);
    return (count == 0 && r == EOF) ? EOF : count;
}

int main(void)
{
    int day, year, n;
    char month[20], c;
    double price;
    float rate;

    n = minscanf("%d %s %d", &day, month, &year);
    printf("%d: %d %s %d\n", n, day, month, year);
    n = minscanf(" price=%lf rate=%f%%", &price, &rate);
    printf("%d: %.2f %.1f\n", n, price, rate);
    n = minscanf(" %c", &c);
    printf("%d: %c\n", n, c);
    n = minscanf("%d", &day);
    printf("%d\n", n);
    return 0;
}
---tests
stdin: 25 Dec 1988\nprice=19.99 rate=7.5%\n  z
stdout:
3: 25 Dec 1988
2: 19.99 7.5
1: z
-1
---hint
Ширину и модификаторы поддерживать не обязательно. Для каждой спецификации вызывайте `scanf` с форматом ровно из одного преобразования: `scanf("%d", va_arg(ap, int *))`.
---hint
Обычный символ формата читайте через `getchar` и сравнивайте. Не совпал — верните его через `ungetc(c, stdin)` и закончите.
````

````task
id: kr-ex-7-5
title: Упражнение 7-5. Калькулятор на sscanf
---
Перепишите калькулятор из главы 4 (урок K4.2) так, чтобы ввод и перевод чисел выполняли `scanf` или `sscanf`, без `getch`, `ungetch` и `atof`.

Правила те же: одно выражение в строке, операнды и операции `+ - * /` разделены пробелами, результат строки печатается как `= %.8g`, неизвестная команда — `error: unknown command <лексема>`. Числа могут быть отрицательными (`-3`).

Удобная схема: читать строку через `fgets`, а лексемы из неё доставать через `sscanf(p, "%s%n", tok, &used)`. Лексему, которая целиком является числом, распознаёт `sscanf(tok, "%lf%n", &v, &len) == 1 && tok[len] == '\0'`.
---starter
#include <stdio.h>
#include <string.h>

#define MAXVAL 100
#define MAXLINE 1000

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

int main(void)
{
    char line[MAXLINE];

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAXVAL 100
#define MAXLINE 1000

int depth = 0;
double stack[MAXVAL];

void push(double f)
{
    if (depth < MAXVAL)
        stack[depth++] = f;
    else
        printf("error: stack full, can't push %g\n", f);
}

double pop(void)
{
    if (depth > 0)
        return stack[--depth];
    printf("error: stack empty\n");
    return 0.0;
}

int main(void)
{
    char line[MAXLINE], tok[MAXLINE];

    while (fgets(line, sizeof line, stdin) != NULL) {
        const char *p = line;
        int used, any = 0;

        while (sscanf(p, "%s%n", tok, &used) == 1) {
            double v, right;
            int len;

            p += used;
            any = 1;
            if (sscanf(tok, "%lf%n", &v, &len) == 1 && tok[len] == '\0') {
                push(v);
                continue;
            }
            if (strlen(tok) != 1) {
                printf("error: unknown command %s\n", tok);
                continue;
            }
            switch (tok[0]) {
            case '+': push(pop() + pop()); break;
            case '*': push(pop() * pop()); break;
            case '-': right = pop(); push(pop() - right); break;
            case '/':
                right = pop();
                if (right != 0.0)
                    push(pop() / right);
                else
                    printf("error: zero divisor\n");
                break;
            default:
                printf("error: unknown command %s\n", tok);
                break;
            }
        }
        if (any)
            printf("= %.8g\n", pop());
    }
    return 0;
}
---tests
stdin: 1 2 - 4 5 + *\n3 4 5 * +\n10 4 /\n3 -4 -\n-.5 4 *
stdout:
= -9
= 23
= 2.5
= 7
= -2
===
stdin: 2 x 3 +\n1 0 /
stdout:
error: unknown command x
= 5
error: zero divisor
= 1
---hint
`%s` в `sscanf` читает одно слово, а `%n` сообщает, сколько символов строки уже разобрано. Сдвигайте указатель на это число.
---hint
Как отличить `-3` (число) от `-` (операция)? Попробуйте прочитать лексему как число. Если `sscanf` прочитал её целиком (`tok[len] == '\0'`), это число.
````
