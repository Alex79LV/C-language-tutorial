---
id: string-input
title: Ввод строк
summary: scanf с %s и ограничением длины, почему нужна ширина, чтение целой строки через fgets, удаление перевода строки, смешивание scanf и fgets, чем опасна gets.
sources: Прата, гл. 11 («String Input»); Кочан, гл. 10 («Inputting Character Strings»); King, гл. 13.3; Seacord «Effective C», гл. 7; SEI CERT C (STR31-C, STR35-C)
---

## Слово: scanf с %s

`%s` читает **слово**: пропускает пробелы, берёт символы до следующего пробела или конца строки и добавляет `'\0'`.

```c stdin="Dennis Ritchie"
#include <stdio.h>

int main(void)
{
    char first[20], last[20];

    if (scanf("%19s %19s", first, last) == 2) {
        printf("Hello, %s %s\n", first, last);
    }
    return 0;
}
```

- Знака `&` нет: имя массива **уже** адрес.
- Число 19 — **наибольшее количество символов**, без нулевого. Для массива из 20 байт — 19.

### Почему ширина обязательна

Без ширины `scanf` не знает размера массива. Слово длиннее испортит память:

```c error="runtime" stdin="supercalifragilistic"
#include <stdio.h>

int main(void)
{
    char word[10];

    scanf("%s", word);          /* no limit: buffer overflow */
    printf("%s\n", word);
    return 0;
}
```

Учебная машина останавливается. Настоящая программа молча затёрла бы соседние переменные — именно так устроены многие взломы. Поэтому правило без исключений: **в `%s` всегда указывайте ширину**.

## Строка целиком: fgets

`fgets(массив, размер, stdin)` читает строку вместе с пробелами. Она берёт не больше `размер - 1` символов и всегда ставит `'\0'`:

```c stdin="The C Programming Language\nsecond line\n"
#include <stdio.h>

int main(void)
{
    char line[100];

    while (fgets(line, sizeof line, stdin) != NULL) {
        printf("[%s]\n", line);
    }
    return 0;
}
```

Скобка `]` оказалась на новой строке, потому что `fgets` **сохраняет** `'\n'`. В конце ввода она возвращает `NULL` — на этом и держится цикл.

### Убрать перевод строки

Самый короткий способ — функция `strcspn` из `<string.h>`. Она возвращает индекс первого символа из набора, а если его нет — длину строки:

```c stdin="Brian Kernighan\n"
#include <stdio.h>
#include <string.h>

int main(void)
{
    char name[100];

    if (fgets(name, sizeof name, stdin) != NULL) {
        name[strcspn(name, "\n")] = '\0';
        printf("Hello, %s!\n", name);
    }
    return 0;
}
```

Запомните эту строчку: она работает и тогда, когда `'\n'` в строке нет.

### Слишком длинная строка

Если строка не поместилась, `fgets` прочитает её **часть** без `'\n'`, а остаток отдаст в следующий раз:

```c stdin="abcdefghij\nxyz\n"
#include <stdio.h>

int main(void)
{
    char part[5];

    while (fgets(part, sizeof part, stdin) != NULL) {
        printf("[%s]", part);
    }
    printf("\n");
    return 0;
}
```

Ничего не потеряно и ничего не испорчено — просто данные пришли кусками.

## Смесь scanf и fgets

Частая ловушка. После `scanf("%d", …)` во вводе остаётся `'\n'`, и следующая `fgets` прочитает **пустую строку**:

```c stdin="42\nJohn Smith\n"
#include <stdio.h>
#include <string.h>

int main(void)
{
    int age, c;
    char name[50];

    scanf("%d", &age);
    while ((c = getchar()) != '\n' && c != EOF) {
        ;                               /* skip the rest of the line */
    }
    fgets(name, sizeof name, stdin);
    name[strcspn(name, "\n")] = '\0';
    printf("%s, %d\n", name, age);
    return 0;
}
```

Уберите цикл пропуска и запустите: имя окажется пустым.

Надёжнее вообще не смешивать: читать **всё** через `fgets`, а числа доставать из строки функцией `sscanf` — она работает как `scanf`, но берёт данные из строки:

```c stdin="10 20\noops\n3 4\n"
#include <stdio.h>

int main(void)
{
    char line[100];
    int a, b;

    while (fgets(line, sizeof line, stdin) != NULL) {
        if (sscanf(line, "%d %d", &a, &b) == 2) {
            printf("%d + %d = %d\n", a, b, a + b);
        } else {
            printf("bad line: %s", line);
        }
    }
    return 0;
}
```

Неправильная строка не мешает следующим: она уже прочитана целиком.

## gets

В старых книгах встречается `gets(s)`. Она не знает размера массива и **не может** быть безопасной. Из стандарта C11 её исключили. Увидите — замените на `fgets`.

> [!EMBEDDED]
> Через UART строка приходит по одному байту, и `fgets` под рукой обычно нет. Символы складывают в буфер до `'\n'`, **проверяя место** перед каждым, а слишком длинную строку отбрасывают до её конца.

```quiz
? Какая ширина нужна для `char s[16]` в `scanf`?
+ `%15s`
- `%16s`
- `%s`

? Что делает `fgets` с символом `'\n'`?
+ сохраняет в строке, если он поместился
- выбрасывает
- заменяет нулём

? Что вернёт `fgets` в конце ввода?
+ `NULL`
- 0 символов
- `EOF`

? Зачем пропускать остаток строки после `scanf("%d", &n)` перед `fgets`?
+ иначе `fgets` прочитает оставшийся `'\n'`
- иначе число прочитается неверно
- чтобы очистить экран

? Почему в `scanf("%9s", word)` нет `&`?
+ имя массива уже является адресом
- забыли
- `%s` не требует аргумента
```

## Практика

````task
id: echo-lines
title: Номера строк
---
Читайте строки до конца ввода и печатайте их с номерами в виде `1: text`. Пустые строки (без единого символа) пропускаются и **не нумеруются**. В строке может быть до 200 символов, после последней строки перевода может не быть.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[256];

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char line[256];
    int number = 0;

    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\n")] = '\0';
        if (line[0] != '\0') {
            number++;
            printf("%d: %s\n", number, line);
        }
    }
    return 0;
}
---tests
stdin: first line\n\n\nsecond\n  third\n
stdout:
1: first line
2: second
3:   third
===
stdin: only
stdout:
1: only
===
stdin: \n\n
stdout:

---hint
После удаления `'\n'` пустая строка — та, у которой `line[0] == '\0'`.
````

````task
id: form-input
title: Анкета
---
Ввод состоит из записей по две строки: возраст (целое число), затем полное имя (может содержать пробелы). Для каждой записи напечатайте `Ada Lovelace (36)`. Если в строке с возрастом не число, напечатайте `bad age: ` и саму строку; имя после неё всё равно читается и пропускается.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char age_line[100], name[100];

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

int main(void)
{
    char age_line[100], name[100];
    int age;

    while (fgets(age_line, sizeof age_line, stdin) != NULL && fgets(name, sizeof name, stdin) != NULL) {
        age_line[strcspn(age_line, "\n")] = '\0';
        name[strcspn(name, "\n")] = '\0';
        if (sscanf(age_line, "%d", &age) == 1) {
            printf("%s (%d)\n", name, age);
        } else {
            printf("bad age: %s\n", age_line);
        }
    }
    return 0;
}
---tests
stdin: 36\nAda Lovelace\n41\nAlan Turing\n
stdout:
Ada Lovelace (36)
Alan Turing (41)
===
stdin: unknown\nNobody\n70\nDennis Ritchie\n
stdout:
bad age: unknown
Dennis Ritchie (70)
---hint
Читайте обе строки через `fgets`, а число достаньте функцией `sscanf`.
````
