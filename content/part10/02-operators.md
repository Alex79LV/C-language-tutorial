---
id: bit-operators
title: Битовые операции
summary: И, ИЛИ, исключающее ИЛИ и инверсия по битам, отличие & от && и | от ||, применение каждой операции, свойства XOR, составные присваивания, приоритет и скобки, инверсия коротких типов.
sources: Прата, гл. 15 («Bitwise Logical Operators»); Кочан, гл. 12 («Bit Operators»); King, гл. 20.1; K&R, разд. 2.9; Barr Group, правило 5.3
---

## Четыре операции

Битовая операция обрабатывает числа **поразрядно**: бит 0 с битом 0, бит 1 с битом 1 и так далее. Соседние биты не влияют друг на друга.

| a | b | `a & b` | `a \| b` | `a ^ b` |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

- `&` (И) — единица, если **обе** единицы;
- `|` (ИЛИ) — если **хотя бы одна**;
- `^` (исключающее ИЛИ, XOR) — если биты **разные**;
- `~a` (инверсия) — каждый бит меняется на противоположный.

Переключайте биты и операции:

```bits width="8" a="0xCA" b="0x0F" op="& | ^ ~"
```

```c
#include <stdio.h>

int main(void)
{
    unsigned a = 0xCA, b = 0x0F;

    printf("%02X %02X %02X\n", a & b, a | b, a ^ b);
    printf("%08X\n", ~a);
    return 0;
}
```

`~a` инвертирует **все** 32 бита, поэтому старшие нули стали единицами.

## Для чего каждая

Посмотрите на операцию так: `b` — трафарет, который прикладывают к `a`.

| Операция | Где в `b` единица | Где в `b` ноль |
|---|---|---|
| `a & b` | бит `a` остаётся | бит становится **0** |
| `a \| b` | бит становится **1** | бит `a` остаётся |
| `a ^ b` | бит **меняется** | бит `a` остаётся |

Такой трафарет называют **маской**. Маскам посвящён отдельный урок, а пока примеры:

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 0x1234;

    printf("%X\n", x & 0xFF);           /* keep the low byte */
    printf("%X\n", x | 0xF);            /* four low bits become 1 */
    printf("%X\n", x ^ 0xFF00);         /* flip the second byte */
    printf("%s\n", (x & 1) ? "odd" : "even");
    return 0;
}
```

Проверка младшего бита — быстрый способ узнать чётность беззнакового числа.

## Не путать с логическими

`&&` и `||` смотрят на число **целиком**: ноль или не ноль. `&` и `|` — на каждый бит.

```c
#include <stdio.h>

int main(void)
{
    unsigned a = 4, b = 2;

    printf("%d %u\n", a && b, a & b);       /* both are true; no common bits */
    printf("%d %u\n", !a, ~a);
    return 0;
}
```

Ещё отличие: `&&` и `||` могут не вычислять правую часть, `&` и `|` вычисляют обе всегда.

## Свойства XOR

`x ^ x` равно 0, а `x ^ 0` равно `x`. Поэтому применить XOR с одним и тем же ключом дважды — значит вернуть исходное:

```c
#include <stdio.h>

int main(void)
{
    char text[] = "Secret";
    const unsigned char key = 0x2A;

    for (int i = 0; text[i] != '\0'; i++) {
        text[i] = (char)((unsigned char)text[i] ^ key);
    }
    printf("%s\n", text);
    for (int i = 0; text[i] != '\0'; i++) {
        text[i] = (char)((unsigned char)text[i] ^ key);
    }
    printf("%s\n", text);
    return 0;
}
```

Настоящей защиты это не даёт: такой шифр вскрывается за секунды. Зато так считают контрольные суммы и находят отличия: единицы в `a ^ b` стоят там, где числа различаются.

## Составные присваивания

`x &= m`, `x |= m`, `x ^= m` — то же, что `x = x & m` и так далее. Для инверсии пишут `x = ~x`.

## Приоритет

У битовых операций неудачный приоритет: он **ниже**, чем у сравнений.

```c
#include <stdio.h>

int main(void)
{
    unsigned x = 6;

    printf("%d\n", (x & 4) == 4);
    printf("%d\n", (x & 1) == 0);
    /* x & 1 == 0 means x & (1 == 0), that is x & 0 */
    return 0;
}
```

Правило простое: **битовое выражение в сравнении — всегда в скобках**. gcc с `-Wall` об этом предупреждает.

## Инверсия коротких типов

Перед операцией `unsigned char` и `unsigned short` превращаются в `int`. Поэтому `~` даёт не 8 бит, а 32:

```c
#include <stdio.h>

int main(void)
{
    unsigned char c = 0x0F;

    printf("%d\n", ~c == 0xF0);                     /* compares 32 bits */
    printf("%d\n", (unsigned char)~c == 0xF0);
    return 0;
}
```

После `~` над коротким типом результат приводят обратно.

> [!EMBEDDED]
> На микроконтроллере одна команда `&=` или `|=` включает и выключает ножки, не трогая соседние. С таких операций состоит почти вся работа с регистрами — см. [Регистры периферии](#/l/bits-3-1).

```quiz
? Чему равно `0xF0 & 0x3C`? Ответ в шестнадцатеричном виде без 0x.
= 30

? Чему равно `12 | 3`?
= 15

? Чему равно `5 ^ 5`?
= 0

? Что покажет `4 && 2`?
+ 1
- 0
- 6

? Как правильно проверить, что бит со значением 8 равен нулю?
+ `(x & 8) == 0`
- `x & 8 == 0`
- `x && 8`
```

## Практика

````task
id: single-number
title: Число без пары
---
Каждое число в списке встречается дважды, кроме одного. Найдите его, не используя массивов: примените XOR ко всем числам. Если чисел нет, напечатайте `0`.
---starter
#include <stdio.h>

int main(void)
{
    unsigned x;

    return 0;
}
---solution
#include <stdio.h>

int main(void)
{
    unsigned x, result = 0;

    while (scanf("%u", &x) == 1) {
        result ^= x;
    }
    printf("%u\n", result);
    return 0;
}
---rules
require /\^/ Используется операция `^`.
forbid /\w\s*\[/ Массивов нет.
---tests
stdin: 7 3 5 3 7
stdout:
5
===
stdin: 42
stdout:
42
===
stdin: 100 4000000000 100 0 0
stdout:
4000000000
---hint
Одинаковые числа уничтожают друг друга: `x ^ x == 0`, порядок не важен.
````

````task
id: xor-text
title: Шифр XOR
---
Первая строка — ключ (слово до 20 символов), вторая — текст (до 200 символов). Зашифруйте текст: символ номер `i` складывается по XOR с символом ключа номер `i` по кругу. Напечатайте байты результата двумя шестнадцатеричными цифрами через пробел. Затем расшифруйте результат тем же способом и напечатайте текст.
---starter
#include <stdio.h>
#include <string.h>

int main(void)
{
    char key[30], text[210];

    if (scanf("%20s ", key) != 1 || fgets(text, sizeof text, stdin) == NULL) {
        return 1;
    }
    text[strcspn(text, "\n")] = '\0';

    return 0;
}
---solution
#include <stdio.h>
#include <string.h>

static void apply_key(unsigned char *data, size_t n, const char *key)
{
    size_t len = strlen(key);

    for (size_t i = 0; i < n; i++) {
        data[i] ^= (unsigned char)key[i % len];
    }
}

int main(void)
{
    char key[30], text[210];
    size_t n;

    if (scanf("%20s ", key) != 1 || fgets(text, sizeof text, stdin) == NULL) {
        return 1;
    }
    text[strcspn(text, "\n")] = '\0';
    n = strlen(text);
    apply_key((unsigned char *)text, n, key);
    for (size_t i = 0; i < n; i++) {
        printf("%02X%c", (unsigned char)text[i], (i + 1 == n) ? '\n' : ' ');
    }
    apply_key((unsigned char *)text, n, key);
    printf("%s\n", text);
    return 0;
}
---rules
require /\^/ Используется операция `^`.
---tests
stdin: ab\nHello
stdout:
29 07 0D 0E 0E
Hello
===
stdin: K\nKKK k
stdout:
00 00 00 6B 20
KKK k
===
stdin: longkey\nhi there
stdout:
04 06 4E 13 03 00 0B 09
hi there
---hint
Длину текста запомните до шифрования: среди зашифрованных байтов бывают нули, и `strlen` их не переживёт.
````
