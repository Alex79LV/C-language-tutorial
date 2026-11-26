---
id: building
title: Сборка программы
summary: Команды gcc для программы из нескольких файлов, объектные файлы, полезные ключи, make и Makefile, зависимости и автоматические правила, статическая библиотека, ошибки разных этапов.
sources: Кочан, гл. 15 («Compiling Multiple Source Files from the Command Line», «The make Utility»); King, гл. 15.4; Kamran Amini «Extreme C», гл. 2–3; документация GNU make
---

Этот урок — о командной строке. В браузере всё собирается само, но на настоящем проекте без этих команд не обойтись. Листинги здесь не запускаются.

## Одной командой

```
gcc -std=c11 -Wall -Wextra main.c stack.c -o program
```

Перечисляют файлы `.c`. Заголовки не указывают: их подставит препроцессор по `#include`.

| Ключ | Зачем |
|---|---|
| `-std=c11` | версия языка |
| `-Wall -Wextra` | предупреждения |
| `-Werror` | считать предупреждения ошибками |
| `-g` | сведения для отладчика |
| `-O2`, `-Os` | оптимизация скорости, размера |
| `-D ИМЯ=значение` | определить макрос |
| `-I папка` | где ещё искать заголовки |
| `-L папка -l имя` | где искать библиотеку и какую |
| `-o имя` | имя результата |

## По шагам

Если файлов много, пересобирать всё после каждой правки долго. Поэтому каждый `.c` компилируют отдельно в **объектный файл**, а потом связывают:

```
gcc -c main.c           # makes main.o
gcc -c stack.c          # makes stack.o
gcc main.o stack.o -o program
```

Изменился только `stack.c` — повторяют вторую и третью команды. Изменился `stack.h` — пересобирают **все** файлы, которые его включают. Если забыть, файлы будут по-разному понимать одну структуру, и программа сломается самым странным образом.

Следить за этим вручную невозможно, для этого есть `make`.

## make

Файл `Makefile` описывает, **что от чего зависит** и какой командой получается:

```
program: main.o stack.o
	gcc main.o stack.o -o program

main.o: main.c stack.h
	gcc -std=c11 -Wall -c main.c

stack.o: stack.c stack.h
	gcc -std=c11 -Wall -c stack.c

clean:
	rm -f *.o program
```

Запись читается так: «`program` зависит от `main.o` и `stack.o`; если какой-то из них новее — выполнить команду». Команда `make` сама определит, какие файлы устарели, и выполнит только нужное. `make clean` удалит результаты.

> [!WARNING]
> Строки с командами начинаются с **табуляции**, а не с пробелов. Сообщение `missing separator` почти всегда означает пробелы вместо табуляции.

Повторы убирают переменными и общим правилом:

```
CC     = gcc
CFLAGS = -std=c11 -Wall -Wextra -g -MMD
OBJ    = main.o stack.o queue.o

program: $(OBJ)
	$(CC) $(OBJ) -o $@

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

-include $(OBJ:.o=.d)

clean:
	rm -f *.o *.d program
```

- `$@` — цель, `$<` — первая зависимость;
- `%.o: %.c` — правило для любого файла;
- ключ `-MMD` велит gcc самому записать зависимости от заголовков в файлы `.d`, а `-include` их подключает. Забыть заголовок теперь нельзя.

На больших проектах `Makefile` часто порождает CMake. В среде разработки для микроконтроллеров то же самое делает кнопка Build.

## Библиотека

Набор объектных файлов можно собрать в **статическую библиотеку**:

```
gcc -c stack.c queue.c list.c
ar rcs libds.a stack.o queue.o list.o
gcc main.c -L. -lds -o program
```

`-lds` означает «файл `libds.a`»: приставка `lib` и расширение подразумеваются. Компоновщик возьмёт из библиотеки только те объектные файлы, которые нужны. Порядок важен: библиотеку пишут **после** файлов, которые ею пользуются.

Функции `<math.h>` в Linux лежат в отдельной библиотеке `libm`, поэтому там нужен ключ `-lm`.

Бывают и **динамические** библиотеки (`.dll` в Windows, `.so` в Linux): их код загружается при запуске программы.

## Кто выдал ошибку

| Сообщение | Этап | Что проверить |
|---|---|---|
| `No such file or directory` в строке `#include` | препроцессор | имя заголовка, ключ `-I` |
| `expected ';'`, `undeclared` | компилятор | текст программы |
| `implicit declaration of function` | компилятор | забыт `#include` или прототип |
| `undefined reference to` | компоновщик | забыт файл `.c` или `-l`, опечатка в имени |
| `multiple definition of` | компоновщик | определение в заголовке, два одинаковых имени |
| `missing separator` | make | табуляция перед командой |

Компилятор указывает строку, компоновщик — обычно только файл и функцию: он работает с готовым машинным кодом.

> [!EMBEDDED]
> Для микроконтроллера этапы те же, но компилятор другой — `arm-none-eabi-gcc` или `avr-gcc`, а компоновщику нужен **сценарий** (*linker script*) с картой памяти: где флеш, где ОЗУ. Результат `.elf` превращают в `.hex` или `.bin` командой `objcopy` и записывают в микросхему. Что происходит после этого — в уроке [До main. Запуск программы](#/l/emb-2-1).

```quiz
? Что делает ключ `-c`?
+ компилирует в объектный файл без компоновки
- проверяет программу
- удаляет комментарии

? Изменился `stack.h`. Что пересобрать?
+ все файлы `.c`, которые его включают
- только `stack.c`
- ничего

? Чем начинается строка команды в Makefile?
+ табуляцией
- четырьмя пробелами
- знаком `$`

? `undefined reference to 'stack_push'`. Вероятная причина?
+ `stack.c` не указан в команде сборки
- в `main.c` нет `#include "stack.h"`
- нет функции `main`

? Как называется файл библиотеки для ключа `-lds`?
= libds.a
```

## Практика

````task
id: dependency-order
title: Что пересобрать
---
Напишите маленький «make». Первые строки описывают зависимости: `main.o: main.c stack.h` (имя, двоеточие, до 6 файлов). Строка `---` завершает описание. Дальше идут имена изменённых файлов, по одному. Для каждого напечатайте через пробел цели, которые нужно пересобрать, **в порядке описания**, или `nothing`. Если цель сама служит зависимостью другой цели (`program: main.o stack.o`), пересобирается и та.

Целей не больше 10, имена до 19 символов. Зависимости описаны раньше тех целей, которые от них зависят.
---starter
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 10
#define MAX_DEPS 6

typedef struct {
    char name[20];
    char deps[MAX_DEPS][20];
    int count;
} target_t;

int main(void)
{
    target_t targets[MAX_TARGETS];
    int n = 0;
    char line[200];

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define MAX_TARGETS 10
#define MAX_DEPS 6

typedef struct {
    char name[20];
    char deps[MAX_DEPS][20];
    int count;
} target_t;

static int depends_on(const target_t *t, const char *name)
{
    for (int i = 0; i < t->count; i++) {
        if (strcmp(t->deps[i], name) == 0) {
            return 1;
        }
    }
    return 0;
}

static void parse_target(target_t *t, char *line)
{
    char *word = strtok(line, ": \n");

    t->name[0] = '\0';
    t->count = 0;
    if (word != NULL) {
        strncat(t->name, word, sizeof t->name - 1);
    }
    while (t->count < MAX_DEPS && (word = strtok(NULL, ": \n")) != NULL) {
        t->deps[t->count][0] = '\0';
        strncat(t->deps[t->count], word, sizeof t->deps[0] - 1);
        t->count++;
    }
}

int main(void)
{
    target_t targets[MAX_TARGETS];
    int n = 0;
    char line[200];

    while (n < MAX_TARGETS && fgets(line, sizeof line, stdin) != NULL && strncmp(line, "---", 3) != 0) {
        parse_target(&targets[n], line);
        n++;
    }
    while (fgets(line, sizeof line, stdin) != NULL) {
        int dirty[MAX_TARGETS] = { 0 }, any = 0;

        line[strcspn(line, "\n")] = '\0';
        for (int i = 0; i < n; i++) {
            dirty[i] = depends_on(&targets[i], line);
            for (int j = 0; j < i; j++) {
                if (dirty[j] && depends_on(&targets[i], targets[j].name)) {
                    dirty[i] = 1;
                }
            }
            if (dirty[i]) {
                printf("%s%s", any ? " " : "", targets[i].name);
                any = 1;
            }
        }
        printf("%s\n", any ? "" : "nothing");
    }
    return 0;
}
---tests
stdin: main.o: main.c stack.h\nstack.o: stack.c stack.h\nprogram: main.o stack.o\n---\nstack.c\nstack.h\nmain.c\nreadme.txt
stdout:
stack.o program
main.o stack.o program
main.o program
nothing
===
stdin: a.o: a.c\n---\na.c\nb.c
stdout:
a.o
nothing
---hint
Идите по целям в порядке описания. Цель устарела, если зависит от изменённого файла или от уже устаревшей цели.
````
