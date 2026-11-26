---
id: text-parsing
title: Разбор текста
summary: Деление строки на части функцией strtok и вручную, поля с пустыми значениями, пары «ключ=значение», команды, строка GPS с контрольной суммой.
sources: Прата, гл. 11 и 16; King, гл. 23.6; K&R, прил. B3; Шилдт «Полный справочник по C», гл. 14; Tiny C Projects
---

## strtok: слова по разделителям

`strtok(строка, разделители)` возвращает указатель на очередной кусок — **лексему**. При первом вызове передают строку, при следующих — `NULL`: функция сама помнит, где остановилась.

```c debug stdin="red, green;blue  yellow"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[100];

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    for (char *t = strtok(line, " ,;\n"); t != NULL; t = strtok(NULL, " ,;\n")) {
        printf("[%s]\n", t);
    }
    return 0;
}
```

Что важно знать:

- `strtok` **портит** строку: вместо разделителей записывает `'\0'`. Литерал ей передавать нельзя.
- Несколько разделителей подряд считаются за один, поэтому **пустые поля теряются**.
- Состояние хранится внутри функции, и два разбора одновременно вести нельзя.

## Поля с пустыми значениями

В таблицах CSV пустое поле имеет смысл: `Ann,,25`. Здесь делят вручную, отыскивая запятую через `strchr`:

```c debug stdin="Ann,,25"
#include <stdio.h>
#include <string.h>

/* split: cut s at every separator; store pointers to the parts */
int split(char *s, char separator, char *parts[], int max)
{
    int n = 0;

    while (n < max) {
        parts[n++] = s;
        char *next = strchr(s, separator);
        if (next == NULL) {
            break;
        }
        *next = '\0';
        s = next + 1;
    }
    return n;
}

int main(void)
{
    char line[100];
    char *parts[10];

    if (fgets(line, sizeof line, stdin) == NULL)
        return 0;
    line[strcspn(line, "\n")] = '\0';
    int n = split(line, ',', parts, 10);

    printf("%d fields:", n);
    for (int i = 0; i < n; i++)
        printf(" [%s]", parts[i]);
    printf("\n");
    return 0;
}
```

Части не копируются: массив хранит **указатели внутрь** исходной строки. Пока она существует, работают и они.

## Ключ и значение

Настройки часто записывают в виде `ключ = значение`. Делим по знаку `=` и обрезаем пробелы:

```c stdin="speed = 115200\n# a comment\nname=Sensor 7\nbroken line\n"
#include <stdio.h>
#include <string.h>
#include <ctype.h>

/* trim: cut the blanks at both ends, return the new beginning */
char *trim(char *s)
{
    while (isspace((unsigned char)*s)) {
        s++;
    }
    char *end = s + strlen(s);
    while (end > s && isspace((unsigned char)end[-1])) {
        end--;
    }
    *end = '\0';
    return s;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        char *text = trim(line);

        if (*text == '\0' || *text == '#') {
            continue;
        }
        char *equals = strchr(text, '=');
        if (equals == NULL) {
            printf("error: %s\n", text);
            continue;
        }
        *equals = '\0';
        printf("key [%s] value [%s]\n", trim(text), trim(equals + 1));
    }
    return 0;
}
```

Эта `trim` не сдвигает символы, а возвращает указатель на новое начало — быстрее и короче, чем в уроке 6.4.

## Команды

Разбор команды — первое слово и остальное. Названия команд хранят в таблице, чтобы не писать длинную цепочку сравнений:

```c stdin="led on\nled off\nwait 250\nblink\n"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

enum command { LED, WAIT, UNKNOWN };

enum command find_command(const char *word)
{
    static const char *names[] = {"led", "wait"};

    for (int i = 0; i < UNKNOWN; i++) {
        if (strcmp(names[i], word) == 0) {
            return (enum command)i;
        }
    }
    return UNKNOWN;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        char *word = strtok(line, " \n");
        char *argument = strtok(NULL, " \n");

        if (word == NULL) {
            continue;
        }
        switch (find_command(word)) {
        case LED:
            printf("LED is %s\n", argument != NULL ? argument : "?");
            break;
        case WAIT:
            printf("waiting %d ms\n", argument != NULL ? atoi(argument) : 0);
            break;
        default:
            printf("unknown command: %s\n", word);
            break;
        }
    }
    return 0;
}
```

Порядок имён в массиве совпадает с порядком констант `enum`, а последняя константа служит **количеством** команд.

## Пример из жизни: строка GPS

GPS-приёмник присылает строки вида `$GPGLL,5107.00,N,11402.00,W*7C`. Между `$` и `*` — поля через запятую, после `*` — контрольная сумма: XOR всех символов между ними, две шестнадцатеричные цифры.

```c debug stdin="$GPGLL,5107.00,N,11402.00,W*7C\n$GPGLL,5107.00,N,11402.00,W*7D\n"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

/* checksum_ok: compare the sum after * with the real one */
bool checksum_ok(const char *s)
{
    unsigned sum = 0;

    if (*s != '$') {
        return false;
    }
    for (s++; *s != '*' && *s != '\0'; s++) {
        sum ^= (unsigned char)*s;
    }
    return *s == '*' && strtoul(s + 1, NULL, 16) == sum;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\r\n")] = '\0';
        printf("%s %s\n", line, checksum_ok(line) ? "ok" : "corrupted");
    }
    return 0;
}
```

`"\r\n"` в `strcspn` убирает и одиночный `\n`, и пару `\r\n`, которой заканчивают строки приборы и Windows.

> [!EMBEDDED]
> Так же устроены ответы модемов и модулей Wi-Fi (команды AT), протоколы весов и измерителей. Общая схема одна: накопить строку до конца, проверить сумму, разделить на поля, преобразовать числа с проверкой.

```quiz
? Что нужно передать в `strtok` при втором вызове?
+ `NULL`
- ту же строку
- пустую строку

? Что `strtok` делает с исходной строкой?
+ записывает в неё нулевые символы
- не меняет
- копирует

? Сколько лексем вернёт `strtok` для `"a,,b"` с разделителем `,`?
= 2
> Пустое поле между запятыми потеряется.

? Чему указывают части после `split`?
+ внутрь исходной строки
- на копии
- на литералы
```

## Практика

````task
id: csv-average
title: Таблица CSV
---
Каждая строка ввода: имя и оценки через запятую, например `Ann,5,4,,3`. Пустое поле — пропущенная оценка, она не учитывается. Для каждой строки напечатайте имя, число оценок и среднее с двумя знаками: `Ann: 3 marks, average 4.00`, а если оценок нет — `Bob: no marks`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_FIELDS 20

int main(void)
{
    char line[200];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_FIELDS 20

int split(char *s, char separator, char *parts[], int max)
{
    int n = 0;

    while (n < max) {
        parts[n++] = s;
        char *next = strchr(s, separator);
        if (next == NULL) {
            break;
        }
        *next = '\0';
        s = next + 1;
    }
    return n;
}

int main(void)
{
    char line[200];
    char *fields[MAX_FIELDS];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        int n = split(line, ',', fields, MAX_FIELDS);
        int marks = 0, sum = 0;

        for (int i = 1; i < n; i++) {
            if (fields[i][0] != '\0') {
                sum += atoi(fields[i]);
                marks++;
            }
        }
        if (marks == 0) {
            printf("%s: no marks\n", fields[0]);
        } else {
            printf("%s: %d marks, average %.2f\n", fields[0], marks, (double)sum / marks);
        }
    }
    return 0;
}
---tests
stdin: Ann,5,4,,3\nBob\nEve,,,\nMax,2,3\n
stdout:
Ann: 3 marks, average 4.00
Bob: no marks
Eve: no marks
Max: 2 marks, average 2.50
===
stdin: X Y,5
stdout:
X Y: 1 marks, average 5.00
---hint
`strtok` потеряет пустые поля. Возьмите функцию `split` из урока.
````

````task
id: settings-parser
title: Настройки устройства
---
Программа хранит настройки: `speed` (целое, от 1 до 1000, начальное 100), `name` (до 15 символов, начальное `device`) и `enabled` (`yes` или `no`, начальное `no`). Ввод — строки `ключ=значение` без лишних пробелов; пустые строки и строки, начинающиеся с `#`, пропускаются. Ошибки печатаются с номером строки:

- `line 3: no '='`;
- `line 3: unknown key size`;
- `line 3: bad value 12x`.

При ошибке настройка не меняется. В конце печатается `speed=100 name=device enabled=no`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

int main(void)
{
    char line[200];
    int speed = 100;
    char name[16] = "device";
    bool enabled = false;

    while (fgets(line, sizeof line, stdin) != NULL) {

    }
    printf("speed=%d name=%s enabled=%s\n", speed, name, enabled ? "yes" : "no");
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

bool parse_speed(const char *s, int *speed)
{
    char *end;
    long value = strtol(s, &end, 10);

    if (end == s || *end != '\0' || value < 1 || value > 1000) {
        return false;
    }
    *speed = (int)value;
    return true;
}

bool parse_name(const char *s, char *name, size_t size)
{
    if (*s == '\0' || strlen(s) >= size) {
        return false;
    }
    strcpy(name, s);
    return true;
}

bool parse_enabled(const char *s, bool *enabled)
{
    if (strcmp(s, "yes") == 0) {
        *enabled = true;
    } else if (strcmp(s, "no") == 0) {
        *enabled = false;
    } else {
        return false;
    }
    return true;
}

int main(void)
{
    char line[200];
    int speed = 100;
    char name[16] = "device";
    bool enabled = false;
    int number = 0;

    while (fgets(line, sizeof line, stdin) != NULL) {
        bool ok;

        number++;
        line[strcspn(line, "\n")] = '\0';
        if (line[0] == '\0' || line[0] == '#') {
            continue;
        }
        char *value = strchr(line, '=');
        if (value == NULL) {
            printf("line %d: no '='\n", number);
            continue;
        }
        *value++ = '\0';
        if (strcmp(line, "speed") == 0) {
            ok = parse_speed(value, &speed);
        } else if (strcmp(line, "name") == 0) {
            ok = parse_name(value, name, sizeof name);
        } else if (strcmp(line, "enabled") == 0) {
            ok = parse_enabled(value, &enabled);
        } else {
            printf("line %d: unknown key %s\n", number, line);
            continue;
        }
        if (!ok) {
            printf("line %d: bad value %s\n", number, value);
        }
    }
    printf("speed=%d name=%s enabled=%s\n", speed, name, enabled ? "yes" : "no");
    return 0;
}
---tests
stdin: # config\nspeed=250\n\nname=Motor 1\nenabled=yes\n
stdout:
speed=250 name=Motor 1 enabled=yes
===
stdin: speed=12x\nsize=5\njust text\nenabled=maybe\nspeed=1001\nspeed=1000\n
stdout:
line 1: bad value 12x
line 2: unknown key size
line 3: no '='
line 4: bad value maybe
line 5: bad value 1001
speed=1000 name=device enabled=no
===
stdin: name=exactly15chars_\nname=sixteen_chars_xx\nname=\n
stdout:
line 2: bad value sixteen_chars_xx
line 3: bad value 
speed=100 name=exactly15chars_ enabled=no
---hint
Вынесите проверку каждого значения в отдельную функцию, которая возвращает `bool` и записывает результат через указатель.
````

````task
id: gps-parser
title: Координаты GPS
---
Разберите строки вида `$GPGLL,5107.00,N,11402.00,W*7C`. Проверьте контрольную сумму (функция `checksum_ok` дана) и переведите координаты в градусы: `5107.00` — это 51 градус и 07.00 минут, в одном градусе 60 минут. Для `S` и `W` результат отрицательный. Печатайте `51.1167 -114.0333`, для испорченной строки — `bad checksum`, для другого типа сообщения — `ignored`.
---starter
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

bool checksum_ok(const char *s)
{
    unsigned sum = 0;

    if (*s != '$') {
        return false;
    }
    for (s++; *s != '*' && *s != '\0'; s++) {
        sum ^= (unsigned char)*s;
    }
    return *s == '*' && strtoul(s + 1, NULL, 16) == sum;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\r\n")] = '\0';

    }
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>

bool checksum_ok(const char *s)
{
    unsigned sum = 0;

    if (*s != '$') {
        return false;
    }
    for (s++; *s != '*' && *s != '\0'; s++) {
        sum ^= (unsigned char)*s;
    }
    return *s == '*' && strtoul(s + 1, NULL, 16) == sum;
}

/* to_degrees: convert "ddmm.mm" and the hemisphere to degrees */
double to_degrees(const char *text, char hemisphere)
{
    double x = strtod(text, NULL);
    int degrees = (int)(x / 100);
    double result = degrees + (x - degrees * 100) / 60;

    return hemisphere == 'S' || hemisphere == 'W' ? -result : result;
}

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        char latitude[20], longitude[20], ns, ew;

        line[strcspn(line, "\r\n")] = '\0';
        if (!checksum_ok(line)) {
            printf("bad checksum\n");
        } else if (sscanf(line, "$GPGLL,%19[^,],%c,%19[^,],%c", latitude, &ns, longitude, &ew) == 4) {
            printf("%.4f %.4f\n", to_degrees(latitude, ns), to_degrees(longitude, ew));
        } else {
            printf("ignored\n");
        }
    }
    return 0;
}
---tests
stdin: $GPGLL,5107.00,N,11402.00,W*7C\n$GPGLL,5107.00,N,11402.00,W*7D\n$GPXXX,1*52\n
stdout:
51.1167 -114.0333
bad checksum
ignored
===
stdin: $GPGLL,3352.20,S,15112.60,E*73\nhello\n
stdout:
-33.8700 151.2100
bad checksum
---hint
Поле до запятой читает `%19[^,]` — «символы, кроме запятой».
---hint
Целая часть от деления на 100 — градусы, остаток — минуты.
````
