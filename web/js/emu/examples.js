/* Примеры для вкладки Emulator. Поля: id, title, cpu ('8086' | '486' | '' — любой), lang ('c' | 'asm'), code, stdin.
   Тексты программ — на английском, как во всём учебнике. Наружу: Emu.EXAMPLES. */
'use strict';
(function (root) {
  const E = root.Emu;
  E.EXAMPLES = [
    { id: 'sum', title: 'C: sum of an array', cpu: '', lang: 'c', code: `#include <stdio.h>

int numbers[5] = { 10, 20, 30, 40, 50 };

int main(void)
{
    int sum = 0;

    for (int i = 0; i < 5; i++) {
        sum += numbers[i];
    }
    printf("sum = %d\\n", sum);
    return 0;
}
` },
    { id: 'call', title: 'C: function call and the stack', cpu: '', lang: 'c', code: `#include <stdio.h>

int area(int width, int height)
{
    int result = width * height;

    return result;
}

int main(void)
{
    int a = area(3, 4);
    int b = area(a, 2);

    printf("%d %d\\n", a, b);
    return 0;
}
` },
    { id: 'fact', title: 'C: recursion', cpu: '', lang: 'c', code: `#include <stdio.h>

int factorial(int n)
{
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main(void)
{
    printf("%d\\n", factorial(7));
    return 0;
}
` },
    { id: 'ptr', title: 'C: pointers and swap', cpu: '', lang: 'c', code: `#include <stdio.h>

void swap(int *a, int *b)
{
    int t = *a;

    *a = *b;
    *b = t;
}

int main(void)
{
    int x = 111, y = 222;

    swap(&x, &y);
    printf("x = %d, y = %d\\n", x, y);
    return 0;
}
` },
    { id: 'str', title: 'C: copying a string', cpu: '', lang: 'c', code: `#include <stdio.h>

char source[] = "Hello";
char target[8];

void copy(char *to, const char *from)
{
    while ((*to++ = *from++) != '\\0') {
    }
}

int main(void)
{
    copy(target, source);
    puts(target);
    return 0;
}
` },
    { id: 'struct', title: 'C: structure fields', cpu: '', lang: 'c', code: `#include <stdio.h>

struct sensor {
    char id;
    int value;
    short limit;
};

struct sensor table[2] = { { 'A', 100, 120 }, { 'B', 250, 200 } };

int main(void)
{
    for (struct sensor *p = table; p < table + 2; p++) {
        if (p->value > p->limit) {
            printf("%c is too high: %d\\n", p->id, p->value);
        }
    }
    return 0;
}
` },
    { id: 'bits', title: 'C: masks and shifts', cpu: '', lang: 'c', code: `#include <stdio.h>

int main(void)
{
    unsigned reg = 0x0000u;

    reg |= 1u << 5;             /* set bit 5 */
    reg |= 0x0003u;             /* set bits 0 and 1 */
    reg &= ~(1u << 0);          /* clear bit 0 */
    reg ^= 1u << 7;             /* toggle bit 7 */
    printf("0x%04X, bit 5 is %u\\n", reg, (reg >> 5) & 1u);
    return 0;
}
` },
    { id: 'overflow', title: 'C: int is 16 or 32 bits', cpu: '', lang: 'c', code: `#include <stdio.h>

int main(void)
{
    unsigned a = 60000u, b = 10000u;
    unsigned sum = a + b;       /* does it fit? */
    long big = 70000L;          /* DX:AX on the 8086 */

    printf("sizeof(int) = %u\\n", (unsigned)sizeof(int));
    printf("sum = %u\\n", sum);
    printf("big + 1 = %ld\\n", big + 1);
    return 0;
}
` },
    { id: 'switch', title: 'C: switch and a state machine', cpu: '', lang: 'c', code: `#include <stdio.h>

enum light { RED, GREEN, YELLOW };

int next(int state)
{
    switch (state) {
    case RED:
        return GREEN;
    case GREEN:
        return YELLOW;
    default:
        return RED;
    }
}

int main(void)
{
    int state = RED;

    for (int i = 0; i < 4; i++) {
        printf("%d ", state);
        state = next(state);
    }
    printf("\\n");
    return 0;
}
` },
    { id: 'input', title: 'C: reading numbers', cpu: '', lang: 'c', stdin: '12 30\n', code: `#include <stdio.h>

int main(void)
{
    int a, b;

    printf("Two numbers: ");
    if (scanf("%d %d", &a, &b) == 2) {
        printf("%d + %d = %d\\n", a, b, a + b);
    }
    return 0;
}
` },
    { id: 'fnptr', title: 'C: table of function pointers', cpu: '', lang: 'c', code: `#include <stdio.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }

int (*const table[2])(int, int) = { add, sub };

int main(void)
{
    for (int i = 0; i < 2; i++) {
        printf("%d\\n", table[i](9, 4));
    }
    return 0;
}
` },
    { id: 'asm-hello', title: '8086 asm: hello (INT 21h)', cpu: '8086', lang: 'asm', code: `        org 100h

        mov ah, 09h         ; DOS: print a string that ends with $
        mov dx, OFFSET msg
        int 21h

        mov ax, 4C00h       ; DOS: exit, code 0
        int 21h

msg     db "Hello from the 8086!", 0Dh, 0Ah, "$"
` },
    { id: 'asm-loop', title: '8086 asm: digits in a loop', cpu: '8086', lang: 'asm', code: `        org 100h

        mov cx, 10          ; how many digits
        mov dl, '0'         ; the first one
next:   mov ah, 02h         ; DOS: print the character in DL
        int 21h
        inc dl
        loop next

        ret                 ; back to DOS
` },
    { id: 'asm-stack', title: '8086 asm: reverse with the stack', cpu: '8086', lang: 'asm', code: `        org 100h

        mov si, OFFSET text
        xor cx, cx
read:   mov al, [si]
        cmp al, 0
        je  write
        xor ah, ah
        push ax             ; the last letter will be on top
        inc cx
        inc si
        jmp read

write:  jcxz done
        pop dx
        mov ah, 02h
        int 21h
        dec cx
        jmp write

done:   ret
text    db "stack", 0
` },
    { id: 'asm-int', title: '8086 asm: own interrupt handler', cpu: '8086', lang: 'asm', code: `        org 100h

        ; put our handler into vector 60h (address 0000:0180h)
        xor ax, ax
        mov es, ax
        mov ax, OFFSET handler
        mov es:[180h], ax
        mov es:[182h], cs

        mov bx, 5
        int 60h             ; doubles BX
        int 60h

        mov dl, bl
        add dl, '0'
        cmp dl, '9'
        jbe show
        add dl, 7           ; letters after 9
show:   mov ah, 02h
        int 21h
        ret

handler:
        add bx, bx
        iret
` },
    { id: 'asm-keys', title: '8086 asm: echo keys until Enter', cpu: '8086', lang: 'asm', code: `        org 100h

next:   mov ah, 00h         ; BIOS: wait for a key, code in AL
        int 16h
        cmp al, 0Dh         ; Enter?
        je  done
        mov ah, 0Eh         ; BIOS: print AL
        int 10h
        jmp next

done:   ret
` },
    { id: 'asm-div', title: '8086 asm: division error', cpu: '8086', lang: 'asm', code: `        org 100h

        mov ax, 1000
        mov bl, 2
        div bl              ; 1000 / 2 = 500 does not fit in AL
        ret
` },
    { id: 'asm-486', title: '486 asm: string length', cpu: '486', lang: 'asm', code: `        .text
        .entry _start
_start:
        mov     edi, OFFSET FLAT:text
        xor     eax, eax
        mov     ecx, -1
        cld
        repne scasb             ; look for the zero byte
        not     ecx
        dec     ecx             ; length

        push    ecx
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8

        xor     eax, eax
        ret

        .data
text:   .ascii "thirty-two bits\\0"
format: .ascii "length = %d\\n\\0"
` },
    { id: 'asm-swap', title: '486 asm: byte order (bswap)', cpu: '486', lang: 'asm', code: `        .text
        .entry _start
_start:
        mov     eax, 0x12345678
        bswap   eax             ; new in the 486
        push    eax
        push    OFFSET FLAT:format
        call    _printf
        add     esp, 8
        xor     eax, eax
        ret

        .data
format: .ascii "%08X\\n\\0"
` },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
