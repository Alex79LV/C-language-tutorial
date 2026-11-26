---
id: alg-2-2
title: Хеш-таблицы
summary: Хеш-функция и её качество, цепочки и открытая адресация, пробинг, заполнение и рост таблицы, удаление с отметкой и без неё, множество и счётчики, когда хеш-таблица не подходит.
sources: Mastering Algorithms with C, гл. 8 («Hash Tables»); Data Structures Using C, 2nd ed., гл. 15 («Hashing and Collision»); Advanced Topics in C, гл. 11; K&R, разд. 6.6
---

## Идея

Массив находит элемент по номеру за O(1). **Хеш-функция** превращает любой ключ в номер, и поиск по ключу становится почти таким же быстрым. Разные ключи иногда получают один номер — это **коллизия**; способы разрешать её и отличают таблицы друг от друга.

Таблица с **цепочками** (список в каждой ячейке) есть в уроке K&R [Хеш-таблица](#/l/kr-6-4). Здесь — другой способ, без указателей и `malloc`.

## Хорошая хеш-функция

Она должна **размазывать** похожие ключи по всей таблице и зависеть от каждого символа и его места:

```c
#include <stdio.h>
#include <stdint.h>

static uint32_t sum_hash(const char *s)
{
    uint32_t h = 0;

    while (*s != '\0') {
        h += (unsigned char)*s++;
    }
    return h;
}

static uint32_t fnv1a(const char *s)
{
    uint32_t h = 2166136261u;

    while (*s != '\0') {
        h ^= (unsigned char)*s++;
        h *= 16777619u;
    }
    return h;
}

int main(void)
{
    const char *words[] = { "stop", "pots", "tops", "spot", "a1", "b0" };

    for (int i = 0; i < 6; i++) {
        printf("%-5s sum %3lu  fnv %2lu\n", words[i], (unsigned long)(sum_hash(words[i]) % 64u), (unsigned long)(fnv1a(words[i]) % 64u));
    }
    return 0;
}
```

Сумма не различает перестановки — четыре слова попали в одну ячейку. FNV-1a проста и хороша для строк. Для целых ключей берут умножение на большую нечётную константу и **старшие** биты.

Размер таблицы — степень двойки (остаток заменяет маска) или простое число (прощает плохую функцию).

## Открытая адресация

Занято — смотрим следующую ячейку, и так по кругу (**линейный пробинг**):

```c debug
#include <stdio.h>
#include <string.h>
#include <stdint.h>

#define SIZE 8u                             /* a power of two */

typedef struct {
    char key[12];                           /* "" = empty */
    int count;
} slot_t;

static slot_t table[SIZE];

static uint32_t hash(const char *s)
{
    uint32_t h = 2166136261u;

    while (*s != '\0') {
        h ^= (unsigned char)*s++;
        h *= 16777619u;
    }
    return h;
}

/* The slot with this key or the empty slot where it belongs; NULL if the table is full. */
static slot_t *find(const char *key)
{
    uint32_t i = hash(key) & (SIZE - 1u);

    for (uint32_t k = 0; k < SIZE; k++) {
        slot_t *s = &table[(i + k) & (SIZE - 1u)];

        if (s->key[0] == '\0' || strcmp(s->key, key) == 0) {
            return s;
        }
    }
    return NULL;
}

int main(void)
{
    const char *words[] = { "red", "blue", "red", "green", "blue", "red" };

    for (int i = 0; i < 6; i++) {
        slot_t *s = find(words[i]);

        if (s != NULL) {
            strcpy(s->key, words[i]);
            s->count++;
        }
    }
    printf("red %d, blue %d, green %d, black %d\n", find("red")->count, find("blue")->count, find("green")->count, find("black")->count);
    return 0;
}
```

Функция поиска одна на чтение и запись: вернула ячейку — либо с ключом, либо пустую, куда его можно положить.

## Заполнение

Отношение «занято / размер» — **коэффициент заполнения**. Чем он выше, тем длиннее пробы:

| Заполнение | Проб при удачном поиске | при неудачном |
|---|---|---|
| 50 % | 1,5 | 2,5 |
| 75 % | 2,5 | 8,5 |
| 90 % | 5,5 | 50,5 |

Поэтому при 70 % таблицу **увеличивают вдвое** и раскладывают ключи заново: номера ячеек зависят от размера. Рост удвоением — амортизированно O(1) на вставку.

## Удаление

Просто очистить ячейку нельзя: поиск ключа, лежащего **дальше** по цепочке проб, остановится на дыре. Два способа:

- **отметка** «удалено» (*tombstone*): поиск идёт через неё, вставка может занять. Отметки копятся и замедляют;
- **сдвиг назад**: следующие элементы цепочки переносятся на освободившееся место, если оно между их «родной» ячейкой и текущей.

```c
#include <stdio.h>
#include <stdint.h>

#define SIZE 8
#define EMPTY (-1)

static int table[SIZE] = { EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY };

static int home(int key)
{
    return key % SIZE;
}

static void insert(int key)
{
    int i = home(key);

    while (table[i] != EMPTY) {
        i = (i + 1) % SIZE;
    }
    table[i] = key;
}

static void erase(int key)
{
    int i = home(key);

    while (table[i] != key) {
        if (table[i] == EMPTY) {
            return;
        }
        i = (i + 1) % SIZE;
    }
    table[i] = EMPTY;
    for (int j = (i + 1) % SIZE; table[j] != EMPTY; j = (j + 1) % SIZE) {
        int h = home(table[j]);

        /* Is the hole on the way from the home of table[j] to j? */
        if ((j - h + SIZE) % SIZE >= (j - i + SIZE) % SIZE) {
            table[i] = table[j];
            table[j] = EMPTY;
            i = j;
        }
    }
}

static void print(void)
{
    for (int i = 0; i < SIZE; i++) {
        printf(table[i] == EMPTY ? " ." : " %d", table[i]);
    }
    printf("\n");
}

int main(void)
{
    int keys[] = { 3, 11, 19, 4, 12 };

    for (int i = 0; i < 5; i++) {
        insert(keys[i]);
    }
    print();
    erase(11);
    print();
    return 0;
}
```

## Когда не подходит

- нужен **порядок** ключей (следующий, диапазон, минимум) — берите дерево;
- важен **худший** случай: при неудачных ключах таблица вырождается в O(n). Если ключи приходят от недоверенного источника, нападающий может подобрать их нарочно — нужна функция со случайным начальным значением;
- ключей мало (до 10–20) — перебор массива проще и не медленнее.

> [!EMBEDDED]
> Если набор ключей известен заранее (имена команд, номера объектов), для него подбирают **совершенную** хеш-функцию без коллизий — таблица лежит во флеше, поиск за одно сравнение. Инструмент `gperf` делает это автоматически.

```quiz
? Чем плоха сумма символов как хеш?
+ перестановки букв дают одинаковый номер
- она медленная
- она не помещается в int

? Почему нельзя просто очистить ячейку при удалении?
+ потеряются ключи дальше по цепочке проб
- память не освободится
- изменится размер

? Что делают, когда таблица заполнена на 70 %?
+ увеличивают и раскладывают ключи заново
- удаляют старые ключи
- меняют хеш-функцию

? Таблица на 8 ячеек, ключ 19, `home = key % 8`. Номер ячейки?
= 3

? Что выбрать, если нужны все ключи от 100 до 200 по порядку?
+ дерево поиска
- хеш-таблицу
- стек
```

## Упражнения

````task
id: alg-ex-2-3
title: Упражнение G2-3. Растущая таблица
---
Напишите множество целых (могут быть отрицательными) с открытой адресацией: `int set_add(set_t *s, int key)` — 1, если добавлен, 0, если уже был; `int set_has(const set_t *s, int key)`. Начальный размер 8; когда после добавления элементов стало **больше 70 %** размера, таблица удваивается. Ячейки — структура с признаком занятости. Память — `malloc`/`calloc`/`free`.

Команды: `a x`, `h x` (печатают 0 или 1), `s` — число элементов и размер таблицы.
---starter
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int key;
    char used;
} slot_t;

typedef struct {
    slot_t *slots;
    unsigned size, count;
} set_t;

int set_add(set_t *s, int key)
{
    return 0;
}

int set_has(const set_t *s, int key)
{
    return 0;
}

int main(void)
{
    set_t s = { calloc(8, sizeof(slot_t)), 8, 0 };
    char cmd;
    int x;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 's') {
            printf("%u/%u\n", s.count, s.size);
        } else if (scanf("%d", &x) == 1) {
            printf("%d\n", cmd == 'a' ? set_add(&s, x) : set_has(&s, x));
        }
    }
    free(s.slots);
    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int key;
    char used;
} slot_t;

typedef struct {
    slot_t *slots;
    unsigned size, count;
} set_t;

static slot_t *find(slot_t *slots, unsigned size, int key)
{
    unsigned i = ((unsigned)key * 2654435769u >> 8) & (size - 1u);

    while (slots[i].used && slots[i].key != key) {
        i = (i + 1u) & (size - 1u);
    }
    return &slots[i];
}

static void grow(set_t *s)
{
    unsigned size = s->size * 2u;
    slot_t *slots = calloc(size, sizeof *slots);

    if (slots == NULL) {
        return;
    }
    for (unsigned i = 0; i < s->size; i++) {
        if (s->slots[i].used) {
            *find(slots, size, s->slots[i].key) = s->slots[i];
        }
    }
    free(s->slots);
    s->slots = slots;
    s->size = size;
}

int set_add(set_t *s, int key)
{
    slot_t *p = find(s->slots, s->size, key);

    if (p->used) {
        return 0;
    }
    p->key = key;
    p->used = 1;
    s->count++;
    if (s->count * 10u > s->size * 7u) {
        grow(s);
    }
    return 1;
}

int set_has(const set_t *s, int key)
{
    return find(s->slots, s->size, key)->used;
}

int main(void)
{
    set_t s = { calloc(8, sizeof(slot_t)), 8, 0 };
    char cmd;
    int x;

    while (scanf(" %c", &cmd) == 1) {
        if (cmd == 's') {
            printf("%u/%u\n", s.count, s.size);
        } else if (scanf("%d", &x) == 1) {
            printf("%d\n", cmd == 'a' ? set_add(&s, x) : set_has(&s, x));
        }
    }
    free(s.slots);
    return 0;
}
---tests
stdin: a 5 a 5 a -3 h -3 h 4 s
stdout:
1
0
1
1
0
2/8
===
stdin: a 1 a 9 a 17 a 25 a 33 s a 41 s h 1 h 25 h 41 h 49
stdout:
1
1
1
1
1
5/8
1
6/16
1
1
1
0
---hint
Одна функция `find` на поиск, добавление и перекладывание. После увеличения номера ячеек другие — вставляйте ключи заново.
````

````task
id: alg-ex-2-4
title: Упражнение G2-4. Анаграммы
---
Слова (до 200, до 15 строчных букв) сгруппируйте по анаграммам: слова из одних и тех же букв. Группы выводите в порядке появления **первого** слова, слова внутри группы — в порядке ввода, через пробел, группа на строке. Ключ группы — отсортированные буквы слова, группы ищите через хеш-таблицу с открытой адресацией (256 ячеек), а не перебором всех групп.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

#define SIZE 256u

typedef struct {
    char key[16];
    int first, last;                        /* numbers of words */
} group_t;

static group_t table[SIZE];
static char word[200][16];
static int next[200];
static int group_of_first[200];             /* the slot or -1 */

static unsigned hash(const char *s)
{
    unsigned h = 2166136261u;

    while (*s != '\0') {
        h ^= (unsigned char)*s++;
        h *= 16777619u;
    }
    return h;
}

static void sort_letters(char *s)
{
    for (int i = 1; s[0] != '\0' && s[i] != '\0'; i++) {
        char c = s[i];
        int j = i;

        while (j > 0 && s[j - 1] > c) {
            s[j] = s[j - 1];
            j--;
        }
        s[j] = c;
    }
}

int main(void)
{
    int n = 0;

    while (n < 200 && scanf("%15s", word[n]) == 1) {
        char key[16];

        strcpy(key, word[n]);
        sort_letters(key);
        unsigned i = hash(key) & (SIZE - 1u);

        while (table[i].key[0] != '\0' && strcmp(table[i].key, key) != 0) {
            i = (i + 1u) & (SIZE - 1u);
        }
        next[n] = -1;
        group_of_first[n] = -1;
        if (table[i].key[0] == '\0') {
            strcpy(table[i].key, key);
            table[i].first = n;
            group_of_first[n] = (int)i;
        } else {
            next[table[i].last] = n;
        }
        table[i].last = n;
        n++;
    }
    for (int k = 0; k < n; k++) {
        if (group_of_first[k] >= 0) {
            for (int w = k; w >= 0; w = next[w]) {
                printf("%s ", word[w]);
            }
            printf("\n");
        }
    }
    return 0;
}
---tests
stdin: tops eat pots tea spot ate zoo
stdout:
tops pots spot 
eat tea ate 
zoo 
===
stdin: a b a
stdout:
a a 
b 
---hint
Отсортируйте буквы слова — получится ключ. В ячейке храните номера первого и последнего слов группы, слова связывайте массивом `next`.
````
