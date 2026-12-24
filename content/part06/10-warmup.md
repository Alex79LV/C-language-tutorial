---
id: warmup-6
title: Разминка: строки
summary: Пять коротких задач — первая и последняя буква, заглавные буквы, слово задом наперёд, число слов, ошибка в сравнении строк. Памятка: цикл до нулевого символа.
sources: Задачи составлены для этого учебника
---

Строка — массив `char`, в конце которого стоит нулевой символ `'\0'`. Поэтому цикл по строке не спрашивает длину: он идёт, пока не встретит ноль.

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[] = "motor";

    for (int i = 0; word[i] != '\0'; i++) {
        printf("%d %c\n", i, word[i]);
    }
    printf("length %d\n", (int)strlen(word));
    return 0;
}
```

| Нужно | Как |
|---|---|
| прочитать одно слово | `scanf("%31s", word)` при `char word[32]` |
| прочитать строку целиком | `fgets(line, sizeof line, stdin)` |
| сравнить | `strcmp(a, b) == 0` — строки равны |
| последний символ | `word[strlen(word) - 1]`, если строка не пустая |

Перед `word` в `scanf` знака `&` нет: имя массива и так даёт адрес его начала.

## Задачи

````task
id: warm-6-1
title: Разминка 1. Первая и последняя
---
Программа читает слово (до 31 буквы). Напечатайте его первую букву, последнюю букву и длину:

```text
s e 7
```

(для слова `spindle`: первая `s`, последняя `e`, букв 7).
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];

    scanf("%31s", word);

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];

    scanf("%31s", word);
    int length = (int)strlen(word);
    printf("%c %c %d\n", word[0], word[length - 1], length);
    return 0;
}
---tests
stdin: spindle
stdout:
s e 7
===
stdin: C
stdout:
C C 1
===
stdin: ab
stdout:
a b 2
---hint
Сохраните длину в переменную. Индексы начинаются с нуля, поэтому последняя буква — `word[length - 1]`.
````

````task
id: warm-6-2
title: Разминка 2. Громкое сообщение
---
Программа читает строку и печатает её заглавными буквами. Цифры, пробелы и знаки не меняются: `Door open, axis 2` превращается в `DOOR OPEN, AXIS 2`.
---starter
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    char line[100];

    fgets(line, sizeof line, stdin);
    // change every character of line

    printf("%s", line);
    return 0;
}
---solution
#include <stdio.h>
#include <ctype.h>

int main(void)
{
    char line[100];

    fgets(line, sizeof line, stdin);
    for (int i = 0; line[i] != '\0'; i++) {
        line[i] = (char)toupper((unsigned char)line[i]);
    }
    printf("%s", line);
    return 0;
}
---tests
stdin: Door open, axis 2
stdout:
DOOR OPEN, AXIS 2
===
stdin: e-stop!
stdout:
E-STOP!
---hint
`toupper` сама оставляет цифры и знаки как есть. Она **возвращает** новую букву, поэтому результат надо записать обратно в `line[i]`.
````

````task
id: warm-6-3
title: Разминка 3. Задом наперёд
---
Программа читает слово (до 31 буквы) и печатает его буквы в обратном порядке: `valve` → `evlav`.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];

    scanf("%31s", word);
    printf("%s\n", word);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];

    scanf("%31s", word);
    for (int i = (int)strlen(word) - 1; i >= 0; i--) {
        printf("%c", word[i]);
    }
    printf("\n");
    return 0;
}
---tests
stdin: valve
stdout:
evlav
===
stdin: X1
stdout:
1X
===
stdin: a
stdout:
a
---hint
Менять строку не нужно: пройдите её с последнего индекса `strlen(word) - 1` до нуля, уменьшая `i`.
````

````task
id: warm-6-4
title: Разминка 4. Сколько слов
---
Программа читает слова до конца ввода (каждое до 31 буквы) и печатает, сколько их было и какой длины самое длинное:

```text
words 4, longest 6
```

(для ввода `check the safety door`).
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];
    int words = 0;
    int longest = 0;

    while (scanf("%31s", word) == 1) {

    }
    printf("words %d, longest %d\n", words, longest);
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[32];
    int words = 0;
    int longest = 0;

    while (scanf("%31s", word) == 1) {
        int length = (int)strlen(word);
        words++;
        if (length > longest) {
            longest = length;
        }
    }
    printf("words %d, longest %d\n", words, longest);
    return 0;
}
---tests
stdin: check the safety door
stdout:
words 4, longest 6
===
stdin: stop
stdout:
words 1, longest 4
===
stdin: a bb   ccc bb
stdout:
words 4, longest 3
---hint
`scanf` с `%s` сама пропускает пробелы, поэтому один проход цикла — одно слово. Осталось увеличить счётчик и сравнить длину с наибольшей.
````

````task
id: warm-6-5
title: Разминка 5. Почините команду
---
Программа читает команды и должна отвечать `running` на `start`, `stopped` на `stop` и `unknown` на всё остальное. Но она на всё отвечает `unknown`. Исправьте два сравнения.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char command[32];

    while (scanf("%31s", command) == 1) {
        if (command == "start") {
            printf("running\n");
        } else if (command == "stop") {
            printf("stopped\n");
        } else {
            printf("unknown\n");
        }
    }
    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char command[32];

    while (scanf("%31s", command) == 1) {
        if (strcmp(command, "start") == 0) {
            printf("running\n");
        } else if (strcmp(command, "stop") == 0) {
            printf("stopped\n");
        } else {
            printf("unknown\n");
        }
    }
    return 0;
}
---tests
stdin: start stop
stdout:
running
stopped
===
stdin: pause start starts
stdout:
unknown
running
unknown
---hint
Знак `==` сравнивает адреса, а не буквы. Буквы сравнивает `strcmp`, и для равных строк она возвращает **ноль**.
````
