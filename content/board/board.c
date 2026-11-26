/* board.c - the simulated microcontroller; see board.h */
#include "board.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define PINS 16u
#define MAX_EVENTS 64
#define MAX_TEXT 60
#define LINE_SIZE 80

gpio_regs_t  board_gpio;
timer_regs_t board_timer;
uart_regs_t  board_uart;
adc_regs_t   board_adc;
wdt_regs_t   board_wdt;

typedef struct {
    unsigned long time;
    char kind;                      /* 'p' pin, 'u' uart, 'a' adc */
    int a, b;
    char text[MAX_TEXT];
} event_t;

static struct {
    event_t events[MAX_EVENTS];
    int count;
    unsigned long now, end;
    uint32_t inputs;                /* levels set by the script */
    uint32_t shown;                 /* output levels already printed */
    uint32_t driven;                /* pins that have been outputs */
    uint32_t sample;                /* what the sensor gives now */
    char rx[256];                   /* characters that wait to arrive */
    unsigned rx_head, rx_tail;
    char line[LINE_SIZE];           /* the transmitted line */
    size_t line_length;
    unsigned long wdt_left;
    bool wdt_on;
    bool irq_on;
    void (*handlers[IRQ_COUNT])(void);
} sim;

static void show_line(void)
{
    sim.line[sim.line_length] = '\0';
    printf("%5lu ms  UART: %s\n", sim.now, sim.line);
    sim.line_length = 0;
}

static void finish(const char *why, int code)
{
    if (sim.line_length > 0) {
        show_line();
    }
    printf("%5lu ms  %s\n", sim.now, why);
    exit(code);
}

static void read_script(void)
{
    char line[120];

    while (fgets(line, sizeof line, stdin) != NULL) {
        event_t e;
        char word[10];
        int used = 0;

        memset(&e, 0, sizeof e);
        if (sscanf(line, "%lu %9s%n", &e.time, word, &used) != 2) {
            continue;
        }
        if (strcmp(word, "end") == 0) {
            sim.end = e.time;
            continue;
        }
        e.kind = word[0];
        if (e.kind == 'u') {
            const char *text = line + used + (line[used] == ' ');

            strncat(e.text, text, MAX_TEXT - 2);
            e.text[strcspn(e.text, "\r\n")] = '\0';
            strcat(e.text, "\n");
        } else if (sscanf(line + used, "%d %d", &e.a, &e.b) < 1) {
            continue;
        }
        if (sim.count < MAX_EVENTS) {
            sim.events[sim.count] = e;
            sim.count++;
        }
    }
}

static void apply_events(void)
{
    for (int i = 0; i < sim.count; i++) {
        const event_t *e = &sim.events[i];

        if (e->time != sim.now) {
            continue;
        }
        if (e->kind == 'p' && e->a >= 0 && e->a < (int)PINS) {
            uint32_t mask = 1u << e->a;

            sim.inputs = e->b ? (sim.inputs | mask) : (sim.inputs & ~mask);
        } else if (e->kind == 'a') {
            sim.sample = (uint32_t)e->a & 0x3FFu;
        } else if (e->kind == 'u') {
            for (const char *s = e->text; *s != '\0'; s++) {
                sim.rx[sim.rx_head++ % sizeof sim.rx] = *s;
            }
        }
    }
}

/* Prints the output pins that have changed. */
static void show_outputs(void)
{
    uint32_t out = board_gpio.OUT & board_gpio.DIR;

    for (unsigned n = 0; n < PINS; n++) {
        uint32_t mask = 1u << n;
        bool is_new = (board_gpio.DIR & mask) != 0 && (sim.driven & mask) == 0;

        if ((board_gpio.DIR & mask) != 0 && (is_new || ((out ^ sim.shown) & mask) != 0)) {
            printf("%5lu ms  P%u = %d\n", sim.now, n, (out & mask) != 0);
            sim.driven |= mask;
        }
    }
    sim.shown = out;
}

static void update_inputs(void)
{
    uint32_t in = (sim.inputs & ~board_gpio.DIR) | (board_gpio.OUT & board_gpio.DIR);

    board_gpio.CHANGED |= (in ^ board_gpio.IN) & ~board_gpio.DIR & 0xFFFFu;
    board_gpio.IN = in;
}

static void update_timer(void)
{
    if ((board_timer.CTRL & TIMER_EN) == 0 || board_timer.RELOAD == 0) {
        return;
    }
    board_timer.COUNT++;
    if (board_timer.COUNT >= board_timer.RELOAD) {
        board_timer.COUNT = 0;
        board_timer.STATUS |= TIMER_FLAG;
    }
}

static void transmit(void)
{
    if (board_uart.TXDATA == UART_EMPTY) {
        return;
    }
    if (board_uart.TXDATA == '\n' || sim.line_length == LINE_SIZE - 1) {
        show_line();
    } else if (board_uart.TXDATA != '\r') {
        sim.line[sim.line_length] = (char)board_uart.TXDATA;
        sim.line_length++;
    }
    board_uart.TXDATA = UART_EMPTY;
}

static void receive(void)
{
    if (sim.rx_head == sim.rx_tail) {
        return;
    }
    if ((board_uart.STATUS & UART_RXNE) != 0) {
        board_uart.STATUS |= UART_OVERRUN;          /* the new character replaces the old one */
    }
    board_uart.RXDATA = (unsigned char)sim.rx[sim.rx_tail++ % sizeof sim.rx];
    board_uart.STATUS |= UART_RXNE;
}

static void update_adc(void)
{
    if ((board_adc.CTRL & ADC_START) != 0) {
        board_adc.DATA = sim.sample;
        board_adc.STATUS |= ADC_DONE;
        board_adc.CTRL &= ~ADC_START;
    }
}

static void update_watchdog(void)
{
    if (board_wdt.LOAD == 0) {
        return;
    }
    if (!sim.wdt_on || board_wdt.KEY == WDT_FEED) {
        sim.wdt_on = true;
        sim.wdt_left = board_wdt.LOAD;
        board_wdt.KEY = 0;
        return;
    }
    sim.wdt_left--;
    if (sim.wdt_left == 0) {
        finish("WATCHDOG RESET", 2);
    }
}

static bool irq_requested(irq_t irq)
{
    switch (irq) {
    case IRQ_TIMER:
        return (board_timer.CTRL & TIMER_IRQ) != 0 && (board_timer.STATUS & TIMER_FLAG) != 0;
    case IRQ_UART:
        return (board_uart.CTRL & UART_RXIE) != 0 && (board_uart.STATUS & UART_RXNE) != 0;
    case IRQ_PIN:
        return (board_gpio.IRQ & board_gpio.CHANGED) != 0;
    default:
        return false;
    }
}

static void run_interrupts(void)
{
    static const char *const names[IRQ_COUNT] = { "TIMER", "UART", "PIN" };

    for (int i = 0; i < IRQ_COUNT && sim.irq_on; i++) {
        char text[60];

        if (!irq_requested((irq_t)i)) {
            continue;
        }
        if (sim.handlers[i] == NULL) {
            snprintf(text, sizeof text, "FAULT: no handler for the %s interrupt", names[i]);
            finish(text, 3);
        }
        sim.irq_on = false;                         /* handlers are not nested */
        sim.handlers[i]();
        sim.irq_on = true;
        if (irq_requested((irq_t)i)) {
            snprintf(text, sizeof text, "FAULT: the %s handler did not clear its flag", names[i]);
            finish(text, 3);
        }
    }
}

void irq_attach(irq_t irq, void (*handler)(void))
{
    if (irq < IRQ_COUNT) {
        sim.handlers[irq] = handler;
    }
}

void irq_enable(void)
{
    sim.irq_on = true;
}

void irq_disable(void)
{
    sim.irq_on = false;
}

void board_init(void)
{
    sim.end = 100;
    board_uart.TXDATA = UART_EMPTY;
    read_script();
    apply_events();
    board_gpio.IN = sim.inputs;
}

void board_sleep(void)
{
    show_outputs();
    transmit();
    if (sim.now >= sim.end) {
        finish("end", 0);
    }
    sim.now++;
    apply_events();
    update_inputs();
    update_timer();
    receive();
    update_adc();
    update_watchdog();
    run_interrupts();
}
