---
id: ptr-1-1
title: Память, объекты и адреса
summary: Модель памяти, с которой работает Си. Байты и адреса, объекты и их размеры, операция &, выравнивание и заполнители в структурах, время жизни локальных переменных.
sources: Reek «Pointers on C», гл. 6.1–6.3; Mailund «Pointers in C Programming» (2021), гл. 2 «Memory, Objects, and Addresses»; James «Deep C Dives» (2024), Dive 8 «Blocks, Stacks and Locals»; K&R 2nd ed., гл. 5.1
---

## Память — это пронумерованные байты

Чтобы понимать указатели, нужна простая модель памяти. Память программы — длинный ряд **байтов**, и у каждого байта есть номер, его **адрес**. Адреса идут подряд: 0, 1, 2, 3 и так далее до конца адресного пространства.

**Объект** в Си — это участок памяти, где хранится значение: переменная, элемент массива, поле структуры, блок из `malloc`. Объект занимает `sizeof` байт подряд, и его **адрес** — это адрес первого из них.

Адрес объекта даёт операция **`&`**. Напечатать его можно через `%p`, приведя к `void *`:

```c addr debug
#include <stdio.h>

int main(void)
{
    char c = 'A';
    int i = 1000;
    double d = 2.5;
    int a[3] = {10, 20, 30};

    printf("c:    %zu byte(s) at %p\n", sizeof c, (void *)&c);
    printf("i:    %zu byte(s) at %p\n", sizeof i, (void *)&i);
    printf("d:    %zu byte(s) at %p\n", sizeof d, (void *)&d);
    printf("a:    %zu byte(s) at %p\n", sizeof a, (void *)&a);
    printf("a[1]: %zu byte(s) at %p\n", sizeof a[1], (void *)&a[1]);
    return 0;
}
```

Нажмите **Debug** и пройдите программу по шагам. В панели памяти видны адреса переменных и байты, из которых они состоят. Конкретные адреса зависят от машины и запуска: в gcc они одни, в браузерной машине — другие. Важны не сами числа, а **разности** между ними:

- `a[1]` лежит ровно на `sizeof(int)` = 4 байта дальше, чем `a[0]`. Элементы массива всегда идут подряд, без промежутков;
- порядок локальных переменных в памяти компилятор выбирает сам. Рассчитывать на то, что `i` лежит сразу после `c`, нельзя.

> [!NOTE]
> Учебная машина и gcc в этом курсе моделируют 32-разрядную платформу: `int`, `long` и указатели занимают по 4 байта. На 64-разрядном Linux или Windows указатель занимает 8 байт. Поэтому пишите `sizeof`, а не числа.

### Значение и тип

Байты сами по себе ничего не значат. Четыре байта `00 00 80 3F` — это число `1065353216`, если читать их как `int`, и `1.0`, если как `float`. Смысл байтам придаёт **тип** выражения, через которое к ним обращаются (Reek, 6.2). У указателя тоже есть тип: `int *` говорит «по этому адресу лежит `int`». Компилятор по типу знает, сколько байт читать и как их понимать.

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    float f = 1.0f;
    unsigned int u;

    memcpy(&u, &f, sizeof u);       /* copy the bytes of f into u */
    printf("as float: %f\n", f);
    printf("as unsigned int: %u (0x%08X)\n", u, u);
    return 0;
}
```

## Выравнивание

Процессору удобнее читать объект, если его адрес кратен размеру объекта: `int` — по адресу, кратному 4, `double` — кратному 8. Это называется **выравниванием** (*alignment*). Компилятор сам размещает переменные по выровненным адресам, а в структурах добавляет между полями неиспользуемые байты — **заполнители** (*padding*).

Смещение поля от начала структуры можно узнать двумя способами: макросом `offsetof` из `<stddef.h>` или вычитанием адресов, приведённых к `char *`:

```c debug
#include <stdio.h>
#include <stddef.h>

struct record {
    char tag;
    int count;
    char flag;
};

int main(void)
{
    struct record r;

    printf("sizeof(struct record) = %zu\n", sizeof r);
    printf("tag   at offset %zu\n", offsetof(struct record, tag));
    printf("count at offset %zu\n", offsetof(struct record, count));
    printf("flag  at offset %td\n", (char *)&r.flag - (char *)&r);
    return 0;
}
```

Полезных данных здесь 6 байт, а структура занимает 12. После `tag` вставлены 3 байта, чтобы `count` начинался с адреса, кратного 4. После `flag` ещё 3, чтобы в массиве структур каждый следующий элемент тоже был выровнен. Если упорядочить поля по убыванию размера (`int`, потом два `char`), структура займёт 8 байт.

> [!EMBEDDED]
> На микроконтроллерах с несколькими килобайтами ОЗУ порядок полей заметно влияет на расход памяти. А при обмене данными с устройствами нельзя записывать структуру в буфер через `memcpy`: заполнители и порядок байтов зависят от компилятора. Поля упаковывают в буфер вручную, по байтам (трек «Биты», урок о порядке байтов).

## Время жизни объектов

Адрес имеет смысл, только пока объект **существует**:

- **глобальные и `static`** переменные живут всё время работы программы;
- **локальные** (автоматические) переменные создаются при входе в блок и исчезают при выходе. Обычно они лежат в **стеке**: каждый вызов функции получает свой кадр, и после возврата этот кадр занимает следующий вызов;
- **динамические** объекты из `malloc` живут до вызова `free`.

Отсюда классическая ошибка — вернуть адрес локальной переменной:

```c norun
int *make_counter(void)
{
    int counter = 0;
    return &counter;        /* WRONG: counter dies when the function returns */
}
```

gcc предупреждает: `function returns address of local variable`. Указатель, который остался после смерти объекта, называется **висячим** (*dangling*). Читать или писать через него — неопределённое поведение: программа может «работать» годами и упасть после небольшого изменения. Правильно возвращать значение, а не адрес, или брать память у `static`, `malloc` или вызывающей функции.

```quiz
? Что такое адрес объекта?
+ номер первого байта, который занимает объект
- номер переменной в программе
- значение, хранящееся в объекте
> Объект занимает `sizeof` байт подряд, его адрес — адрес первого байта.

? `int a[5];` и `&a[0]` равен 1000. Чему равен `&a[3]` (при `sizeof(int) == 4`)?
= 1012
> Элементы идут подряд: 1000 + 3 * 4.

? Почему `sizeof(struct { char c; int i; })` обычно равен 8, а не 5?
+ компилятор вставляет заполнители, чтобы `i` был выровнен
- `char` занимает 4 байта
- в структуре хранится скрытый указатель
> После `c` три байта заполнителя, и `i` начинается со смещения 4.

? Функция возвращает `&x`, где `x` — её локальная переменная. Что получит вызывающий код?
+ висячий указатель: объект уже не существует
- копию `x`
- указатель на `x`, который действует до конца программы
> Кадр стека функции после возврата используется заново.
```

## Упражнения

````task
id: ptr-ex-1-1
title: Упражнение P1-1. Карта структуры
---
Для структуры

```c
struct packet {
    char kind;
    double value;
    short id;
    char flags;
    int crc;
};
```

напечатайте её размер и смещение каждого поля. Смещения вычисляйте **вычитанием адресов** через `char *`, без `offsetof`. Затем напечатайте, сколько байт занимают заполнители (размер структуры минус сумма размеров полей). Формат:

```
kind    offset 0 size 1
...
total N, padding M
```
---starter
#include <stdio.h>

struct packet {
    char kind;
    double value;
    short id;
    char flags;
    int crc;
};

int main(void)
{
    struct packet p;

    return 0;
}
---solution
#include <stdio.h>

struct packet {
    char kind;
    double value;
    short id;
    char flags;
    int crc;
};

#define SHOW(field) \
    printf("%-7s offset %td size %zu\n", #field, (char *)&p.field - (char *)&p, sizeof p.field)

int main(void)
{
    struct packet p;
    size_t used = sizeof p.kind + sizeof p.value + sizeof p.id + sizeof p.flags + sizeof p.crc;

    SHOW(kind);
    SHOW(value);
    SHOW(id);
    SHOW(flags);
    SHOW(crc);
    printf("total %zu, padding %zu\n", sizeof p, sizeof p - used);
    return 0;
}
---tests
stdout:
kind    offset 0 size 1
value   offset 8 size 8
id      offset 16 size 2
flags   offset 18 size 1
crc     offset 20 size 4
total 24, padding 8
---hint
Смещение поля: `(char *)&p.value - (char *)&p`. Тип результата — `ptrdiff_t`, печатается через `%td`.
````

````task
id: ptr-ex-1-2
title: Упражнение P1-2. Переставить поля
---
Перепишите структуру из прошлого упражнения так, чтобы она занимала **как можно меньше** памяти. Набор полей и их типы менять нельзя, только порядок. Программа печатает `sizeof` новой структуры и число байт заполнителей в формате `size N, padding M`.
---starter
#include <stdio.h>

struct packet {
    char kind;
    double value;
    short id;
    char flags;
    int crc;
};

int main(void)
{
    printf("size %zu, padding %zu\n", sizeof(struct packet), sizeof(struct packet) - 16);
    return 0;
}
---solution
#include <stdio.h>

struct packet {
    double value;           /* largest alignment first */
    int crc;
    short id;
    char kind;
    char flags;
};

int main(void)
{
    printf("size %zu, padding %zu\n", sizeof(struct packet), sizeof(struct packet) - 16);
    return 0;
}
---tests
stdout:
size 16, padding 0
---hint
Расположите поля по убыванию размера: сначала `double`, потом `int`, `short` и два `char`.
````
