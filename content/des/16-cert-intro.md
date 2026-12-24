---
id: des-4-1
title: CERT C и граница доверия
summary: Что такое стандарт CERT C, как читать номер правила и оценку риска, чем правило отличается от рекомендации и чем CERT C отличается от MISRA. Граница доверия — данные извне проверяются один раз, на входе, по белому списку, с отказом по умолчанию. Предупреждения компилятора и проверки машины как первая линия.
sources: SEI CERT C Coding Standard, редакция на cmu-sei.github.io (раздел «Rules», оценка риска); CERT C Programming Language Secure Coding Standard, черновик SEI (2008), «00. Introduction» (Identifiers, Priority and Levels, Rules Versus Recommendations); Seacord «Effective C», 2nd ed. (2025), «Introduction» (The CERT C Coding Standard, CWE), гл. 11 (Compiler Settings and Flags, Static Analysis)
---

Программа на Си делает ровно то, что написано, — и ничего не проверяет за программиста. Если в буфер на 8 байт скопировать 14, лишние 6 лягут на соседние переменные; если длину пакета вычесть из меньшего числа, получится четыре миллиарда. В обычной работе этого не видно: на «нормальных» данных программа работает годами. **Уязвимость** — это такая ошибка, которую можно вызвать нарочно, подобрав входные данные.

Эта часть — о том, как такие ошибки не допускать, по стандарту **SEI CERT C Coding Standard**. Его ведёт институт программной инженерии университета Карнеги — Меллон (SEI CMU) с 2006 года; главный автор — Роберт Сикорд, автор «Effective C», по которой написаны многие уроки курса. Часть темы уже была в основном курсе: [Безопасные вычисления с целыми](#/l/safe-integers) и [Неопределённое поведение](#/l/undefined-behavior). Здесь — систематически, правило за правилом, и с задачами вида «найди дыру и закрой».

## Как устроен стандарт

Правила сгруппированы по темам, у каждой темы — трёхбуквенный код:

| Код | Тема | Урок части |
|---|---|---|
| INT | целые числа | [Целые: переполнение и преобразования](#/l/des-4-2) |
| STR, ARR | строки и массивы | [Строки и массивы](#/l/des-4-3) |
| MEM, EXP, DCL | память, выражения, объявления | [Память и указатели](#/l/des-4-4) |
| FIO, ERR | ввод-вывод, ошибки библиотеки | [Ввод, форматы и ошибки](#/l/des-4-5) |
| FLP | плавающая точка | трек Bits, [Округление](#/l/bits-4-2) |
| PRE, ENV, SIG, CON, MSC | препроцессор, окружение, сигналы, потоки, прочее | — |

Номер правила читается так: **INT30-C** — тема INT, номер 30, `-C` — язык Си (у стандарта для C++ — `-CPP`). Номера от 30 — **правила**: их нарушение прямо ведёт к ошибке, и проверить его можно. Номера до 30 — **рекомендации** (в старых редакциях они были с суффиксом `-A`): советы, которые снижают риск, но нарушение которых само по себе не ошибка. Правила — то, что проверяют при сертификации кода и что ловят анализаторы.

У каждого правила есть **оценка риска**: тяжесть последствий (низкая, средняя, высокая), вероятность (маловероятно, вероятно, весьма вероятно) и то, легко ли нарушение обнаружить и исправить автоматически (в прежних редакциях вместо этого стояла «цена исправления»). Из них считается приоритет и **уровень** L1–L3: L1 — исправлять в первую очередь. Например, INT32-C (переполнение знаковых) и FIO30-C (ввод в строке формата) — L1: тяжело и вероятно.

> [!EMBEDDED]
> С [MISRA C](#/l/emb-1-1) CERT C пересекается, но цели разные. MISRA ограничивает язык ради **предсказуемости** во встраиваемых и ответственных системах: запрещает или не советует целые конструкции (`malloc`, рекурсию, `goto`). CERT C разрешает весь язык, но требует, чтобы его использовали **без неопределённого поведения**, особенно на данных извне. Прошивка, которая принимает команды по сети, полевой шине или USB, нуждается в обоих взглядах: MISRA — для устройства кода, CERT — для разбора входящих кадров.

## Граница доверия

**Граница доверия** — место, где в программу входят данные, которые программа не создавала сама: стандартный ввод, файл, аргументы командной строки, сетевой пакет, кадр Modbus, переменная окружения. Всё, что пришло через неё, — **недоверенные данные**: их мог составить кто угодно, в том числе нарочно.

Правило работы с ними — **проверить на входе, один раз, полностью**:

1. Разобрать текст или байты в значения своих типов — функцией, которая сообщает об ошибке (`strtol`, а не `atoi`).
2. Сверить каждое значение с **белым списком**: допустимые имена, диапазоны, длины. Всё, что не перечислено явно, — отказ. Чёрный список («запретим `..` и `/`») всегда что-нибудь пропускает.
3. Дальше внутри программы работать уже с проверенными значениями и не перепроверять их на каждом шаге.

При сомнении — **отказ по умолчанию** (fail closed): не «примем, раз не смогли понять», а «отклоним, раз не смогли проверить».

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

/* Белый список параметров: имя и допустимый диапазон. */
static const struct param {
    const char *name;
    long min, max;
} params[] = {
    { "speed", 0, 3000 },
    { "accel", 1, 500 },
};

/* Проверка на границе: 0 — команда принята, иначе текст причины отказа в *why. */
static int check_set(const char *name, const char *text, long *value, const char **why)
{
    const struct param *p = NULL;
    for (size_t i = 0; i < sizeof params / sizeof params[0]; i++)
        if (strcmp(params[i].name, name) == 0)
            p = &params[i];
    if (p == NULL) {
        *why = "unknown parameter";
        return -1;
    }
    char *end;
    errno = 0;
    long v = strtol(text, &end, 10);
    if (end == text || *end != '\0') {
        *why = "not a number";
        return -1;
    }
    if (errno == ERANGE || v < p->min || v > p->max) {
        *why = "out of range";
        return -1;
    }
    *value = v;
    return 0;
}

int main(void)
{
    const char *tests[][2] = {
        { "speed", "1500" }, { "speed", "1500abc" }, { "speed", "99999999999" },
        { "speed", "-5" }, { "power", "10" }, { "accel", "" },
    };
    for (size_t i = 0; i < sizeof tests / sizeof tests[0]; i++) {
        long v;
        const char *why;
        if (check_set(tests[i][0], tests[i][1], &v, &why) == 0)
            printf("SET %s %-12s ok, %s = %ld\n", tests[i][0], tests[i][1], tests[i][0], v);
        else
            printf("SET %s %-12s rejected: %s\n", tests[i][0], tests[i][1], why);
    }
    return 0;
}
```

`atoi("1500abc")` вернул бы 1500, а `atoi("99999999999")` — неопределённое поведение: стандарт не говорит, что будет при переполнении. Подробно о разборе чисел — в уроке [Ввод, форматы и ошибки](#/l/des-4-5).

## Первая линия: компилятор и анализ

Многие нарушения CERT C видит компилятор, если попросить:

| Ключ gcc | Что ловит |
|---|---|
| `-Wall -Wextra` | неинициализированные переменные, сравнение знаковых с беззнаковыми, неверные форматы `printf` |
| `-Wformat=2` | строку формата не из литерала (FIO30-C) |
| `-Wconversion` | неявные сужающие преобразования (INT31-C) |
| `-fsanitize=address,undefined` | во время работы: выход за границы, чтение после `free`, переполнение знаковых (gcc с санитайзерами — не в MinGW этого учебника) |

Машина учебника проверяет то же, что санитайзеры: выход за границы, чтение освобождённой памяти, переполнение `int`, деление на ноль. В примерах этой части её сообщения — главный инструмент: пример с уязвимостью останавливается на той строке, где gcc молча испортил бы память.

Но ни компилятор, ни анализатор не знают, **какие данные допустимы**: что скорость не бывает больше 3000, а имя файла не содержит `..`. Это знает только программист — и записывает в проверке на границе.

```quiz
? Что означает `-C` в номере правила INT30-C?
+ правило стандарта для языка Си
- правило касается только констант
- правило из третьей редакции

? Чем правило CERT C отличается от рекомендации?
+ нарушение правила прямо ведёт к ошибке и его можно проверить; рекомендация лишь снижает риск
- рекомендации обязательны, правила — нет
- правила только для встраиваемых систем

? Какие данные считаются недоверенными?
+ всё, что пришло через границу программы: ввод, файлы, аргументы, сеть, переменные окружения
- только данные из сети
- только то, что ввёл человек с клавиатуры

? Почему белый список надёжнее чёрного?
+ он отказывает во всём, что не разрешено явно, а чёрный пропускает всё, о чём не подумали
- он работает быстрее
- чёрный список нельзя написать на Си

? Что вернёт `atoi("1500abc")`?
= 1500
```

## Упражнения

````task
id: des-ex-4-1
title: Упражнение D4-1. Команды станка на границе
---
Станок принимает по последовательному порту текстовые команды `SET <имя> <значение>`. Параметры и их диапазоны:

| Имя | Диапазон |
|---|---|
| `speed` | 0…3000 |
| `accel` | 1…500 |
| `tool` | 1…12 |

Заготовка разбирает значение через `atoi` и ничего не проверяет. Перепишите проверку так, чтобы на каждую строку печаталось одно из:

- `ok <имя>=<значение>`;
- `reject: unknown parameter` — имени нет в таблице;
- `reject: not a number` — значение пустое или после цифр есть что-то ещё (`15x`, `1 5`);
- `reject: out of range` — число вне диапазона, в том числе слишком большое для `long`;
- `reject: bad command` — строка не начинается с `SET` или в ней не три слова.

Строки — до 63 символов; лишние пробелы между словами допустимы.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL) {
        char cmd[16], name[16], value[32];
        if (sscanf(line, "%15s %15s %31s", cmd, name, value) == 3)
            printf("ok %s=%d\n", name, atoi(value));
    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

static const struct param {
    const char *name;
    long min, max;
} params[] = {
    { "speed", 0, 3000 },
    { "accel", 1, 500 },
    { "tool", 1, 12 },
};

/* Разбор одной строки; печатает результат. */
static void handle(const char *line)
{
    char cmd[16], name[16], value[32], extra[2];
    int n = sscanf(line, "%15s %15s %31s %1s", cmd, name, value, extra);
    if (n != 3 || strcmp(cmd, "SET") != 0) {
        printf("reject: bad command\n");
        return;
    }
    const struct param *p = NULL;
    for (size_t i = 0; i < sizeof params / sizeof params[0]; i++)
        if (strcmp(params[i].name, name) == 0)
            p = &params[i];
    if (p == NULL) {
        printf("reject: unknown parameter\n");
        return;
    }
    char *end;
    errno = 0;
    long v = strtol(value, &end, 10);
    if (end == value || *end != '\0') {
        printf("reject: not a number\n");
        return;
    }
    if (errno == ERANGE || v < p->min || v > p->max) {
        printf("reject: out of range\n");
        return;
    }
    printf("ok %s=%ld\n", name, v);
}

int main(void)
{
    char line[64];

    while (fgets(line, sizeof line, stdin) != NULL)
        handle(line);
    return 0;
}
---tests
stdin: SET speed 1500\nSET speed 1500abc\nSET speed 99999999999\nSET speed -1\nSET tool 12\nSET tool 13\nSET power 5\nGET speed 1\nSET accel\nSET  accel   250\nSET accel 2 5\nset speed 10
stdout:
ok speed=1500
reject: not a number
reject: out of range
reject: out of range
ok tool=12
reject: out of range
reject: unknown parameter
reject: bad command
reject: bad command
ok accel=250
reject: bad command
reject: bad command
---hint
`strtol(value, &end, 10)`: `end == value` — цифр нет, `*end != '\0'` — после числа мусор, `errno == ERANGE` — не помещается в `long`. Четвёртое слово ловит `%1s` в `sscanf`: если оно прочиталось, слов больше трёх.
````

````task
id: des-ex-4-2
title: Упражнение D4-2. Имя файла по белому списку
---
Программа сохраняет журнал в файл с именем, которое прислал пользователь. Заготовка проверяет имя **чёрным списком**: запрещает только `/`. Через неё проходят `..\config.sys`, `C:boot.ini`, пустое имя и имя на 200 символов.

Напишите проверку белым списком. Имя допустимо, только если:

- длина от 5 до 32 символов;
- состоит только из латинских букв, цифр, `_`, `-` и `.`;
- не начинается с `.` и не содержит `..`;
- оканчивается на `.log`.

На каждое имя из ввода (по одному на строке, до 255 символов) печатайте `accept <имя>` или `reject <имя>`. Перевод строки в конце имени — не часть имени.
---starter
#include <stdio.h>
#include <string.h>

static int name_ok(const char *s)
{
    return strchr(s, '/') == NULL;
}

int main(void)
{
    char line[256];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        printf("%s %s\n", name_ok(line) ? "accept" : "reject", line);
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

/* Белый список символов: буквы, цифры, '_', '-', '.'. Без <ctype.h>: is* зависят от локали. */
static int allowed(char c)
{
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
        || c == '_' || c == '-' || c == '.';
}

static int name_ok(const char *s)
{
    size_t n = strlen(s);
    if (n < 5 || n > 32)
        return 0;
    for (size_t i = 0; i < n; i++)
        if (!allowed(s[i]))
            return 0;
    if (s[0] == '.' || strstr(s, "..") != NULL)
        return 0;
    return strcmp(s + n - 4, ".log") == 0;
}

int main(void)
{
    char line[256];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        printf("%s %s\n", name_ok(line) ? "accept" : "reject", line);
    }
    return 0;
}
---tests
stdin: motor_2026-12.log\n..\config.sys\nC:boot.ini\n.log\n.hidden.log\na..b.log\nreport.txt\nlog\nmotor log.log\nx.log\nabcdefghijklmnopqrstuvwxyz012.log\nabcdefghijklmnopqrstuvwxyz0123.log
stdout:
accept motor_2026-12.log
reject ..\config.sys
reject C:boot.ini
reject .log
reject .hidden.log
reject a..b.log
reject report.txt
reject log
reject motor log.log
accept x.log
reject abcdefghijklmnopqrstuvwxyz012.log
reject abcdefghijklmnopqrstuvwxyz0123.log
---hint
Проверяйте то, что **разрешено**: длину, каждый символ по списку, отсутствие `..`, окончание `.log` (`strcmp(s + n - 4, ".log")` — только после проверки `n >= 5`). Всё прочее — отказ.
````
