---
id: signal
title: <signal.h>
group: Errors and control
summary: Сигналы — извещения о событиях вроде Ctrl+C или деления на ноль: `signal`, `raise`, `SIGINT`, `sig_atomic_t`.
---

Сигнал прерывает программу в любой точке и вызывает назначенный обработчик. Стандарт Си определяет шесть сигналов: `SIGINT` (Ctrl+C), `SIGTERM` (просьба завершиться), `SIGABRT` (`abort`), `SIGFPE` (ошибка арифметики, например целое деление на ноль), `SIGSEGV` (обращение к чужой памяти), `SIGILL` (недопустимая команда). В POSIX сигналов больше, и для них есть надёжная функция `sigaction`.

## signal, SIG_DFL, SIG_IGN — назначить обработчик {#signal}

```c norun
void (*signal(int sig, void (*handler)(int)))(int);
#define SIG_DFL ...   /* default action, usually terminate */
#define SIG_IGN ...   /* ignore the signal */
#define SIG_ERR ...   /* returned on failure */
```

Назначает функцию `handler`, которую вызовут при сигнале `sig`, и **возвращает** прежний обработчик или `SIG_ERR`. Вместо функции можно передать `SIG_IGN` или `SIG_DFL`.

В Windows и в старых UNIX перед вызовом обработчика назначение сбрасывается на `SIG_DFL`: второй такой же сигнал завершит программу. Поэтому обработчик, который нужен не один раз, первым делом снова вызывает `signal(sig, handler)`.

Обработчик вызывается посреди любой инструкции, поэтому делать в нём почти ничего нельзя: ни `printf`, ни `malloc` — они могли быть прерваны на полпути. Безопасно только записать значение в переменную типа `volatile sig_atomic_t` и вернуться, а основная программа эту переменную проверяет.

```c
#include <signal.h>
#include <stdio.h>

static volatile sig_atomic_t stop_requested = 0;

static void on_sigint(int sig) {
    (void)sig;
    stop_requested = 1;              /* the only safe thing to do here */
}

int main(void) {
    signal(SIGINT, on_sigint);
    for (int step = 1; step <= 5 && !stop_requested; step++) {
        printf("step %d\n", step);
        if (step == 3) raise(SIGINT);     /* pretend the user pressed Ctrl+C */
    }
    printf(stop_requested ? "stopped cleanly\n" : "finished\n");
    return 0;
}
```

## raise — послать сигнал себе

```c norun
int raise(int sig);
```

Посылает сигнал `sig` текущей программе: обработчик выполнится до возврата из `raise`. **Возвращает** `0` при успехе. Удобно для проверки обработчиков.

```c
#include <signal.h>
#include <stdio.h>

static volatile sig_atomic_t got = 0;

static void handler(int sig) { got = sig; }

int main(void) {
    signal(SIGTERM, handler);
    raise(SIGTERM);
    printf("handler saw SIGTERM: %s\n", got == SIGTERM ? "yes" : "no");
    signal(SIGTERM, SIG_IGN);
    raise(SIGTERM);                     /* ignored */
    printf("still running\n");
    return 0;
}
```

## sig_atomic_t — переменная для обработчика

```c norun
typedef int sig_atomic_t;     /* some integer type */
```

Целый тип, запись в который не может быть прервана сигналом наполовину. Вместе с `volatile` это единственный переносимый способ передать что-то из обработчика в программу. Диапазон значений гарантирован небольшой: от `0` до `127` — с запасом для флага или номера сигнала.
