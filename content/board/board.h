/* board.h - a simulated microcontroller for part 12 of the tutorial.
 *
 * The program works with registers, as on real hardware. Time moves only inside
 * board_sleep(): one call is one millisecond. The world around the board (buttons,
 * sensors, the serial line) is described on the standard input:
 *
 *     5 pin 3 1         at 5 ms input pin 3 becomes 1
 *     20 uart hello     at 20 ms "hello" and a newline start to arrive
 *     0 adc 512         at 0 ms the sensor gives 512 (0..1023)
 *     200 end           the simulation stops (100 ms if there is no such line)
 */
#ifndef BOARD_H
#define BOARD_H

#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

/* ---- general-purpose pins, 0..15 */
typedef struct {
    volatile uint32_t DIR;          /* 1 = output, 0 = input */
    volatile uint32_t IN;           /* levels of the pins; updated by the hardware */
    volatile uint32_t OUT;          /* levels of the output pins */
    volatile uint32_t IRQ;          /* 1 = a change of this input pin asks for an interrupt */
    volatile uint32_t CHANGED;      /* flags of the changed pins; cleared by the program */
} gpio_regs_t;

/* ---- periodic timer */
typedef struct {
    volatile uint32_t CTRL;         /* TIMER_EN, TIMER_IRQ */
    volatile uint32_t RELOAD;       /* period, ms */
    volatile uint32_t COUNT;        /* counts from 0 to RELOAD - 1 */
    volatile uint32_t STATUS;       /* TIMER_FLAG: the period is over; cleared by the program */
} timer_regs_t;

#define TIMER_EN    (1u << 0)
#define TIMER_IRQ   (1u << 1)
#define TIMER_FLAG  (1u << 0)

/* ---- serial line, one character per millisecond in each direction */
typedef struct {
    volatile uint32_t CTRL;         /* UART_RXIE: interrupt when a character arrives */
    volatile uint32_t STATUS;       /* UART_RXNE, UART_OVERRUN; cleared by the program */
    volatile uint32_t RXDATA;       /* the received character */
    volatile uint32_t TXDATA;       /* write a character here when it reads as UART_EMPTY */
} uart_regs_t;

#define UART_RXIE    (1u << 0)
#define UART_RXNE    (1u << 0)      /* a character has arrived */
#define UART_OVERRUN (1u << 1)      /* a character was lost */
#define UART_EMPTY   0xFFFFFFFFu

/* ---- analog-to-digital converter, 10 bits, 1 ms */
typedef struct {
    volatile uint32_t CTRL;         /* ADC_START: the hardware clears it */
    volatile uint32_t STATUS;       /* ADC_DONE; cleared by the program */
    volatile uint32_t DATA;         /* 0..1023 */
} adc_regs_t;

#define ADC_START (1u << 0)
#define ADC_DONE  (1u << 0)

/* ---- watchdog */
typedef struct {
    volatile uint32_t LOAD;         /* timeout, ms; 0 = off */
    volatile uint32_t KEY;          /* write WDT_FEED to restart the countdown */
} wdt_regs_t;

#define WDT_FEED 0x5Au

extern gpio_regs_t  board_gpio;
extern timer_regs_t board_timer;
extern uart_regs_t  board_uart;
extern adc_regs_t   board_adc;
extern wdt_regs_t   board_wdt;

/* On a real microcontroller these would be fixed addresses: ((gpio_regs_t *)0x40020000u) */
#define GPIO  (&board_gpio)
#define TIMER (&board_timer)
#define UART  (&board_uart)
#define ADC   (&board_adc)
#define WDT   (&board_wdt)

/* ---- interrupts */
typedef enum { IRQ_TIMER, IRQ_UART, IRQ_PIN, IRQ_COUNT } irq_t;

void irq_attach(irq_t irq, void (*handler)(void));
void irq_enable(void);              /* interrupts are disabled after reset */
void irq_disable(void);

/* ---- the simulation */
void board_init(void);              /* call it first */
void board_sleep(void);             /* wait 1 ms; interrupt handlers run here */

#endif
