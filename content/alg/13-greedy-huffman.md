---
id: alg-3-3
title: Жадные алгоритмы и сжатие
summary: Когда можно брать лучшее сейчас, выбор заявок, дробный рюкзак, доказательство обменом, код Хаффмана, префиксные коды, кодирование и чтение по битам, RLE и словарное сжатие.
sources: Mastering Algorithms with C, гл. 14 («Data Compression») и 16; Intermediate C Programming, 2nd ed., гл. 27 («Huffman Compression»); C Unleashed, гл. 5
---

## Жадный выбор

Жадный алгоритм на каждом шаге берёт **лучшее сейчас** и никогда не передумывает. Это просто и быстро, но верно не всегда: монеты 4, 3, 1 из прошлого урока — пример провала. Правильность нужно **доказать**, а лучше сначала проверить перебором на малых данных.

## Выбор заявок

Есть заявки на станок: начало и конец. Выполнить как можно **больше**, без пересечений. Что брать первым: самую короткую? с самым ранним началом? Верный ответ — с самым ранним **концом**:

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int from, to;
} job_t;

static int by_end(const void *pa, const void *pb)
{
    const job_t *a = pa, *b = pb;

    return (a->to > b->to) - (a->to < b->to);
}

int main(void)
{
    job_t jobs[] = { { 1, 4 }, { 3, 5 }, { 0, 6 }, { 5, 7 }, { 3, 9 }, { 6, 10 }, { 8, 11 } };
    int free_at = 0, count = 0;

    qsort(jobs, 7, sizeof jobs[0], by_end);
    for (int i = 0; i < 7; i++) {
        if (jobs[i].from >= free_at) {
            printf("[%d,%d) ", jobs[i].from, jobs[i].to);
            free_at = jobs[i].to;
            count++;
        }
    }
    printf("count %d\n", count);
    return 0;
}
```

**Доказательство обменом**: возьмём любое лучшее решение и заменим в нём первую заявку на ту, что кончается раньше всех. Хуже не станет — она освобождает станок не позже. Значит, есть лучшее решение, которое начинается с жадного выбора; дальше то же рассуждение.

## Дробный рюкзак

Если предметы можно **делить** (крупа, а не кирпичи), жадность верна: брать по убыванию цены за килограмм. Для неделимых — нет, нужна таблица из прошлого урока. Одна маленькая разница в условии меняет алгоритм.

## Код Хаффмана

Частые символы кодируем короче. Чтобы коды не путались, ни один не должен быть **началом** другого — это *префиксный* код, и разделители не нужны. Хаффман строит лучший такой код жадно: два самых редких узла объединяет в один, пока не останется корень.

```c
#include <stdio.h>
#include <string.h>

#define MAX 64

static int weight[MAX], left[MAX], right[MAX], done[MAX], nodes;
static char symbol[MAX];

static int rarest(void)
{
    int best = -1;

    for (int i = 0; i < nodes; i++) {
        if (!done[i] && (best < 0 || weight[i] < weight[best])) {
            best = i;
        }
    }
    done[best] = 1;
    return best;
}

static void print_codes(int n, char *code, int len)
{
    if (left[n] < 0) {
        code[len] = '\0';
        printf("%c %d %s\n", symbol[n], weight[n], code);
        return;
    }
    code[len] = '0';
    print_codes(left[n], code, len + 1);
    code[len] = '1';
    print_codes(right[n], code, len + 1);
}

int main(void)
{
    const char *text = "abracadabra";
    char code[MAX];
    int count[128] = { 0 }, leaves;

    for (const char *p = text; *p != '\0'; p++) {
        count[(int)*p]++;
    }
    for (int c = 0; c < 128; c++) {
        if (count[c] > 0) {
            symbol[nodes] = (char)c;
            weight[nodes] = count[c];
            left[nodes++] = -1;
        }
    }
    leaves = nodes;
    for (int k = 1; k < leaves; k++) {
        int a = rarest(), b = rarest();

        left[nodes] = a;
        right[nodes] = b;
        weight[nodes++] = weight[a] + weight[b];
    }
    print_codes(nodes - 1, code, 0);
    return 0;
}
```

Здесь поиск самого редкого — перебором; при большом алфавите нужна куча (урок [Куча](#/l/alg-2-3)).

Итоговая длина — сумма «вес × глубина». В обычном 8-битном коде было бы 88 бит, в 3-битном — 33, у Хаффмана — 23.

## Чтение по битам

Декодер идёт по дереву: бит 0 — влево, 1 — вправо, лист — символ, и снова к корню. Биты собирают в байты масками и сдвигами (урок [Сдвиги](#/l/bit-shifts)). Вместе с данными нужно передать **дерево** (или длины кодов) и **число символов**: последний байт бывает неполным.

## Другие способы

- **RLE** — длины повторов: `AAAAB` → `4A1B`. Хорош для картинок и прошивок с одинаковыми байтами. Плохие данные удлиняет — нужен признак «без сжатия».
- **Разности** — хранить не значения, а изменения: у медленного сигнала они малы и хорошо сжимаются.
- **Словарь (LZ)** — повторение заменяют ссылкой «назад на 120, длина 8». Так работают zip и png, причём после LZ идёт Хаффман.

Сжать **любые** данные нельзя: коротких файлов меньше, чем длинных.

> [!EMBEDDED]
> Сжатую прошивку или шрифт распаковывают на лету: у RLE и LZ распаковка маленькая и быстрая, а сжимает компьютер при сборке. Следите за памятью: ссылке «назад» нужно окно уже распакованных данных.

```quiz
? Какую заявку брать первой, чтобы выполнить больше всего?
+ с самым ранним концом
- самую короткую
- с самым ранним началом

? Какой рюкзак решается жадно?
+ дробный
- с неделимыми предметами
- любой

? Что значит «префиксный код»?
+ ни один код не является началом другого
- все коды одной длины
- коды начинаются с нуля

? Какие узлы объединяет алгоритм Хаффмана?
+ два самых редких
- два самых частых
- соседние по алфавиту

? Зачем вместе со сжатыми данными хранить число символов?
+ последний байт может быть неполным
- чтобы проверить сумму
- чтобы построить дерево
```

## Упражнения

````task
id: alg-ex-3-5
title: Упражнение G3-5. Сколько станков
---
Вводятся заявки: начало и конец (`[from, to)`), до 200. Найдите **наименьшее** число одинаковых станков, чтобы выполнить все, и момент, когда впервые нужно столько станков. Идея: начала и концы отсортировать **отдельно** и идти по ним, как при слиянии; если конец и начало совпали, сначала освобождается станок.
---starter
#include <stdio.h>
#include <stdlib.h>

int main(void)
{
    static int from[200], to[200];
    int n = 0;

    while (n < 200 && scanf("%d %d", &from[n], &to[n]) == 2) {
        n++;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <stdlib.h>

static int compare(const void *pa, const void *pb)
{
    int a = *(const int *)pa, b = *(const int *)pb;

    return (a > b) - (a < b);
}

int main(void)
{
    static int from[200], to[200];
    int n = 0, busy = 0, most = 0, when = 0, j = 0;

    while (n < 200 && scanf("%d %d", &from[n], &to[n]) == 2) {
        n++;
    }
    qsort(from, (size_t)n, sizeof from[0], compare);
    qsort(to, (size_t)n, sizeof to[0], compare);
    for (int i = 0; i < n; i++) {
        while (j < n && to[j] <= from[i]) {
            busy--;
            j++;
        }
        busy++;
        if (busy > most) {
            most = busy;
            when = from[i];
        }
    }
    printf("%d at %d\n", most, when);
    return 0;
}
---tests
stdin: 1 4 2 5 4 6 3 7
stdout:
3 at 3
===
stdin: 0 5 5 9 9 12
stdout:
1 at 0
===
stdin: 10 20 0 30 12 15 14 16
stdout:
4 at 14
---hint
Идите по началам: сначала спишите все закончившиеся к этому моменту, потом добавьте новую.
````

````task
id: alg-ex-3-6
title: Упражнение G3-6. Длина кода Хаффмана
---
Вводится строка текста (до 200 символов, может содержать пробелы; перевод строки не входит). Выведите: число разных символов, сколько **бит** занимает текст в коде Хаффмана, и сколько байтов это (с округлением вверх). Если символ один, его код — 1 бит. Само дерево строить не обязательно: длина равна сумме весов всех **объединённых** узлов.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char s[202];

    if (fgets(s, sizeof s, stdin) == NULL) {
        return 1;
    }

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static int weight[256];

/* Takes the smallest weight out of the first n and returns it. */
static int take_min(int n)
{
    int best = 0;

    for (int i = 1; i < n; i++) {
        if (weight[i] < weight[best]) {
            best = i;
        }
    }
    int w = weight[best];

    weight[best] = weight[n - 1];
    return w;
}

int main(void)
{
    char s[202];
    int count[256] = { 0 }, n = 0, bits = 0;

    if (fgets(s, sizeof s, stdin) == NULL) {
        return 1;
    }
    for (const char *p = s; *p != '\0' && *p != '\n'; p++) {
        count[(unsigned char)*p]++;
    }
    for (int c = 0; c < 256; c++) {
        if (count[c] > 0) {
            weight[n++] = count[c];
        }
    }
    int kinds = n;

    if (n == 1) {
        bits = weight[0];
    }
    while (n > 1) {
        int a = take_min(n), b = take_min(n - 1);

        bits += a + b;
        weight[n - 2] = a + b;
        n--;
    }
    printf("%d %d %d\n", kinds, bits, (bits + 7) / 8);
    return 0;
}
---tests
stdin: abracadabra
stdout:
5 23 3
===
stdin: aaaa
stdout:
1 4 1
===
stdin: to be or not to be
stdout:
7 47 6
===
stdin: abcdefgh
stdout:
8 24 3
---hint
Каждое объединение увеличивает на 1 длину кода всех символов под ним — то есть добавляет к ответу сумму их весов.
````
