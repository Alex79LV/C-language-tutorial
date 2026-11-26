// Test programs: the CVM output must match real gcc output byte for byte.
// {name, code, stdin, expectError: 'compile'|'runtime'} — expectError cases are CVM-only checks.
window.CVM_CASES = [
{ name: 'printf-basic', code: `#include <stdio.h>
int main(void) {
    printf("Hello, %d %5.2f %c %s|%-6s|%06.1f|%x|%#o|%e|%g|%g\\n", 42, 3.14159, 'A', "str", "ab", -2.5, 255, 8, 12345.678, 0.0001, 1e20);
    printf("[%5d] [%-5d] [%05d] [%+d] [% d] [%.3d]\\n", 42, 42, 42, 42, 42, 7);
    printf("[%8.3f] [%-8.2e] [%G] [%.0e] [%#x] [%X]\\n", 3.14159, 1234.5, 0.00001234, 15.0, 255, 48879);
    printf("[%10s] [%-10s] [%.3s] [%c%c]\\n", "right", "left", "truncate", 'o', 'k');
    printf("%%d %u %lu %lld %llu\\n", 3000000000u, 4000000000ul, -9000000000ll, 18000000000000000000ull);
    return 0;
}` },
{ name: 'printf-float-rounding', code: `#include <stdio.h>
int main(void) {
    printf("%.2f %.2f %.0f %.0f %.0f %.1f\\n", 2.675, 1.005, 0.5, 1.5, 2.5, 0.25);
    printf("%f %f %f\\n", 1.0/3, 2.0/3, 100.0);
    printf("%g %g %g %g %g\\n", 100000.0, 1000000.0, 0.0001, 0.00001, 123456789.0);
    printf("%.3g %.10g %g\\n", 3.14159, 1.0/3, 0.0);
    float f = 0.1f;
    printf("%.10f %.20f\\n", f, 0.1);
    return 0;
}` },
{ name: 'scanf-basic', stdin: '3 4 1.25\nword x', code: `#include <stdio.h>
int main(void) {
    int a, b; double d; char s[16]; char c;
    int n = scanf("%d %d %lf %15s %c", &a, &b, &d, s, &c);
    printf("%d: %d %.3f %s %c\\n", n, a + b, d * 2, s, c);
    n = scanf("%d", &a);
    printf("%d\\n", n);
    return 0;
}` },
{ name: 'scanf-fail', stdin: 'abc', code: `#include <stdio.h>
int main(void) {
    int x = 7;
    int n = scanf("%d", &x);
    printf("n=%d x=%d\\n", n, x);
    return 0;
}` },
{ name: 'types-sizes', code: `#include <stdio.h>
#include <limits.h>
#include <float.h>
int main(void) {
    printf("%d %d %d %d %d %d %d\\n", (int)sizeof(char), (int)sizeof(short), (int)sizeof(int), (int)sizeof(long),
        (int)sizeof(long long), (int)sizeof(float), (int)sizeof(double));
    printf("%d %d %u %ld %lld\\n", CHAR_MIN, SHRT_MAX, UINT_MAX, LONG_MAX, LLONG_MIN);
    printf("%d %d %e %e\\n", FLT_DIG, DBL_DIG, FLT_EPSILON, DBL_MAX);
    unsigned char c = 300;
    signed char sc = 200;
    unsigned int u = -1;
    printf("%d %d %u\\n", c, sc, u);
    return 0;
}` },
{ name: 'integer-arith', code: `#include <stdio.h>
int main(void) {
    printf("%d %d %d %d\\n", 7 / 2, -7 / 2, 7 % 3, -7 % 3);
    printf("%d %d\\n", 7 / 2 * 2, (int)(7 / 2.0 * 2));
    int i = 5;
    int a = i++ + 1;
    int b = ++i + 1;
    printf("%d %d %d\\n", a, b, i);
    unsigned x = 3, y = 5;
    printf("%u %d\\n", x - y, (int)(x - y));
    printf("%d %d %d %d\\n", 1 << 4, 256 >> 3, 0xF0 & 0x3C, 0xF0 ^ 0xFF);
    printf("%d\\n", -1 < 1u);
    return 0;
}` },
{ name: 'pointers', code: `#include <stdio.h>
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 5, y = 9;
    int *p = &x;
    *p = 7;
    swap(&x, &y);
    int a[5] = {1, 2, 3, 4, 5};
    int *q = a + 1;
    q++;
    int sum = 0;
    for (int *r = a; r < a + 5; r++) sum += *r;
    printf("%d %d %d %d %d\\n", x, y, *q, (int)(q - a), sum);
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    printf("%d %d %d\\n", m[1][2], *(*(m + 1) + 1), (int)sizeof m);
    return 0;
}` },
{ name: 'structs', code: `#include <stdio.h>
#include <string.h>
struct point { int x; int y; };
typedef struct { char name[16]; int age; double score; } Student;
struct point make(int x, int y) { struct point p = {x, y}; return p; }
void older(Student *s) { s->age++; }
int main(void) {
    struct point p = make(3, 4), q;
    q = p;
    q.x = 10;
    Student s = {"Ann", 20, 4.5};
    older(&s);
    strcat(s.name, "a");
    Student arr[2] = {{"Bob", 19, 3.0}, {.age = 21, .name = "Eve"}};
    printf("%d %d %d %d\\n", p.x, p.y, q.x, q.y);
    printf("%s %d %.1f %d\\n", s.name, s.age, s.score, (int)sizeof(Student));
    printf("%s %d %s %d %.1f\\n", arr[0].name, arr[0].age, arr[1].name, arr[1].age, arr[1].score);
    return 0;
}` },
{ name: 'control-flow', code: `#include <stdio.h>
int fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
int main(void) {
    int s = 0;
    for (int i = 1; i <= 10; i++) { if (i % 2) continue; s += i; }
    int k = 0;
    while (k < 3) k++;
    do k--; while (k > 0);
    switch (s) {
    case 30: printf("thirty ");
    case 31: printf("fall ");
        break;
    default: printf("def");
    }
    for (int i = 0; ; i++) { if (i == 4) { printf("break at %d ", i); break; } }
    printf("%d %d %d\\n", s, k, fact(10));
    return 0;
}` },
{ name: 'strings', code: `#include <stdio.h>
#include <string.h>
#include <ctype.h>
int main(void) {
    char s[32] = "Hello";
    char t[] = "World";
    strcat(s, ", ");
    strcat(s, t);
    printf("%s %u %d %d\\n", s, (unsigned)strlen(s), (int)sizeof t, strcmp("abc", "abd") < 0);
    char *p = strchr(s, 'W');
    printf("%s %s\\n", p, strstr(s, "lo"));
    for (char *c = s; *c; c++) *c = toupper((unsigned char)*c);
    puts(s);
    char buf[32];
    sprintf(buf, "%05.1f|%3d", 3.14159, 7);
    puts(buf);
    char line[] = "a,b,,c";
    for (char *tok = strtok(line, ","); tok; tok = strtok(NULL, ",")) printf("[%s]", tok);
    printf("\\n%d %ld %.2f\\n", atoi_like("123"), 0L, 0.0);
    return 0;
}
int atoi_like(const char *s) { int v = 0; while (*s) v = v * 10 + (*s++ - '0'); return v; }`, expectError: 'compile' },
{ name: 'strings-ok', code: `#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include <stdlib.h>
int main(void) {
    char s[32] = "Hello";
    char t[] = "World";
    strcat(s, ", ");
    strcat(s, t);
    printf("%s %u %d %d\\n", s, (unsigned)strlen(s), (int)sizeof t, strcmp("abc", "abd") < 0);
    char *p = strchr(s, 'W');
    printf("%s %s\\n", p, strstr(s, "lo"));
    for (char *c = s; *c; c++) *c = toupper((unsigned char)*c);
    puts(s);
    char buf[32];
    sprintf(buf, "%05.1f|%3d", 3.14159, 7);
    puts(buf);
    char line[] = "a,b,,c";
    for (char *tok = strtok(line, ","); tok; tok = strtok(NULL, ",")) printf("[%s]", tok);
    printf("\\n%d %ld %.2f\\n", atoi("123abc"), strtol("ff", NULL, 16), atof("2.5e1"));
    return 0;
}` },
{ name: 'malloc-qsort', code: `#include <stdio.h>
#include <stdlib.h>
int cmp(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }
int main(void) {
    int n = 6;
    int *v = malloc(n * sizeof *v);
    int init[] = {5, 3, 9, 1, 7, 2};
    for (int i = 0; i < n; i++) v[i] = init[i];
    qsort(v, n, sizeof *v, cmp);
    for (int i = 0; i < n; i++) printf("%d ", v[i]);
    v = realloc(v, 8 * sizeof *v);
    v[7] = 42;
    printf("%d\\n", v[7]);
    free(v);
    int *z = calloc(3, sizeof(int));
    printf("%d %d %d\\n", z[0], z[1], z[2]);
    free(z);
    return 0;
}` },
{ name: 'macros', code: `#include <stdio.h>
#define SQR(x) ((x) * (x))
#define BAD_SQR(x) x * x
#define STR(x) #x
#define CAT(a, b) a ## b
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define DEBUG 1
int main(void) {
    int CAT(my, var) = 3;
    printf("%d %d %s %d\\n", SQR(myvar + 1), BAD_SQR(myvar + 1), STR(hello world), MAX(2, 9));
#if DEBUG && defined(SQR)
    printf("debug on\\n");
#else
    printf("debug off\\n");
#endif
#ifdef UNDEFINED_THING
    printf("never\\n");
#endif
    return 0;
}` },
{ name: 'rand-msvcrt', code: `#include <stdio.h>
#include <stdlib.h>
int main(void) {
    srand(42);
    for (int i = 0; i < 5; i++) printf("%d ", rand() % 100);
    printf("\\n");
    return 0;
}` },
{ name: 'math', code: `#include <stdio.h>
#include <math.h>
int main(void) {
    printf("%.6f %.6f %.6f %.6f\\n", sqrt(2.0), pow(2, 10), fabs(-3.5), floor(-2.5));
    printf("%.6f %.6f %.4f %.4f\\n", ceil(2.1), round(2.5), sin(1.0), atan2(1, 1) * 4);
    printf("%.3f %.3f %.3f\\n", exp(1.0), log(10.0), fmod(7.5, 2));
    return 0;
}` },
{ name: 'char-io', stdin: 'Hi there\nline two\n', code: `#include <stdio.h>
int main(void) {
    int c, n = 0, lines = 0;
    while ((c = getchar()) != EOF) {
        n++;
        if (c == '\\n') lines++;
        putchar(c == ' ' ? '_' : c);
    }
    printf("%d %d\\n", n, lines);
    return 0;
}` },
{ name: 'fgets', stdin: 'first line\nsecond\n', code: `#include <stdio.h>
#include <string.h>
int main(void) {
    char buf[8];
    while (fgets(buf, sizeof buf, stdin) != NULL) {
        buf[strcspn(buf, "\\n")] = '\\0';
        printf("[%s]\\n", buf);
    }
    return 0;
}` },
{ name: 'enum-union-static', code: `#include <stdio.h>
enum color { RED, GREEN = 5, BLUE };
union num { int i; float f; unsigned char b[4]; };
int counter(void) { static int n = 0; return ++n; }
int g = 10;
int main(void) {
    enum color c = BLUE;
    union num u;
    u.f = 1.0f;
    counter(); counter();
    printf("%d %d %x %d %d\\n", c, RED, u.i, counter(), g);
    printf("%d %d\\n", (int)sizeof(union num), (int)sizeof(enum color));
    return 0;
}` },
{ name: 'func-pointers', code: `#include <stdio.h>
int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }
int apply(int (*f)(int, int), int x, int y) { return f(x, y); }
int main(void) {
    int (*ops[2])(int, int) = {add, mul};
    printf("%d %d %d\\n", apply(add, 2, 3), ops[1](4, 5), (*ops[0])(1, 1));
    return 0;
}` },
{ name: 'files', code: `#include <stdio.h>
int main(void) {
    FILE *f = fopen("test.txt", "w");
    if (!f) return 1;
    fprintf(f, "%d %s\\n", 42, "answer");
    fputs("second\\n", f);
    fclose(f);
    f = fopen("test.txt", "r");
    int n; char w[16];
    fscanf(f, "%d %15s", &n, w);
    char line[32];
    fgets(line, sizeof line, f);
    fgets(line, sizeof line, f);
    printf("%d %s %s", n, w, line);
    fclose(f);
    printf("%d\\n", fopen("missing.txt", "r") == NULL);
    remove("test.txt");
    return 0;
}` },
{ name: 'goto-nested-loops', code: `#include <stdio.h>
int main(void) {
    int a[3] = {1, 2, 3}, b[3] = {7, 3, 9};
    int i, j;
    for (i = 0; i < 3; i++)
        for (j = 0; j < 3; j++)
            if (a[i] == b[j])
                goto found;
    printf("none\\n");
    return 0;
found:
    printf("a[%d] == b[%d]\\n", i, j);
    return 0;
}` },
{ name: 'goto-backward-and-switch', code: `#include <stdio.h>
int main(void) {
    int n = 0;
again:
    n++;
    if (n < 3)
        goto again;
    switch (n) {
    case 3:
        goto inside;
    default:
        printf("default\\n");
    inside:
        printf("inside %d\\n", n);
    }
    return 0;
}` },
{ name: 'err-goto-undefined', expectError: 'compile', code: `int main(void) { goto nowhere; return 0; }` },
{ name: 'argv', args: ['-n', 'hello world', 'x'], code: `#include <stdio.h>
int main(int argc, char *argv[]) {
    printf("argc=%d\\n", argc);
    for (int i = 1; i < argc; i++) printf("[%s]\\n", argv[i]);
    printf("%d\\n", argv[argc] == NULL);
    while (--argc > 0 && (*++argv)[0] == '-') printf("option %c\\n", (*argv)[1]);
    return 0;
}` },
{ name: 'array-of-strings-2d', code: `#include <stdio.h>
int main(void) {
    char names[][6] = {"Jan", "Feb", "March"};
    int m[][3] = {1, 2, 3, 4, 5};
    printf("%zu %zu %s %s %d %d\\n", sizeof names, sizeof m, names[1], names[2], m[1][1], m[1][2]);
    return 0;
}` },
{ name: 'bitfields', code: `#include <stdio.h>
#include <string.h>
struct a { unsigned x : 1, y : 3, z : 4; };
struct b { unsigned char c; unsigned x : 4; };
struct c { unsigned x : 30; unsigned y : 4; };
struct d { char c; unsigned short s : 3; unsigned x : 5; };
struct e { unsigned x : 3; unsigned : 0; unsigned y : 2; };
struct f { int s : 4; unsigned u : 4; };
struct g { unsigned char a : 3, b : 3, c : 3; };
int main(void) {
    printf("%zu %zu %zu %zu %zu %zu %zu\\n", sizeof(struct a), sizeof(struct b), sizeof(struct c),
           sizeof(struct d), sizeof(struct e), sizeof(struct f), sizeof(struct g));
    struct a v = {0};
    v.x = 1; v.y = 5; v.z = 9;
    unsigned raw;
    memcpy(&raw, &v, 4);
    printf("%x %u %u %u\\n", raw, v.x, v.y, v.z);
    v.y = 13;           /* only 3 bits: keeps 5 */
    v.z++;
    v.x += 1;           /* wraps to 0 */
    printf("%u %u %u\\n", v.x, v.y, v.z);
    struct g w = {7, 7, 7};
    unsigned short rs;
    memcpy(&rs, &w, 2);
    printf("%x\\n", rs);
    struct f s = {-3, 15};
    s.s = s.s - 6;      /* -9 does not fit into 4 signed bits */
    printf("%d %u %d\\n", s.s, s.u, s.u - 20);
    struct e ee = {.y = 3, .x = 6};
    printf("%u %u\\n", ee.x, ee.y);
    return 0;
}` },
{ name: 'err-bitfield-address', expectError: 'compile', code: `struct s { unsigned f : 3; };
int main(void) { struct s v; unsigned *p = &v.f; return 0; }` },
{ name: 'stdarg', code: `#include <stdio.h>
#include <stdarg.h>
int sum(int n, ...) {
    va_list ap;
    int s = 0;
    va_start(ap, n);
    while (n-- > 0) s += va_arg(ap, int);
    va_end(ap);
    return s;
}
void mixed(const char *types, ...) {
    va_list ap;
    va_start(ap, types);
    for (const char *p = types; *p; p++) {
        switch (*p) {
        case 'i': printf("[%d]", va_arg(ap, int)); break;
        case 'd': printf("[%.2f]", va_arg(ap, double)); break;
        case 's': printf("[%s]", va_arg(ap, char *)); break;
        case 'L': printf("[%lld]", va_arg(ap, long long)); break;
        }
    }
    va_end(ap);
    printf("\\n");
}
void logf_(const char *fmt, ...) {
    va_list ap;
    char buf[64];
    va_start(ap, fmt);
    vsnprintf(buf, sizeof buf, fmt, ap);
    va_end(ap);
    printf("LOG: %s\\n", buf);
}
int main(void) {
    char c = 'A';
    float f = 1.5f;
    printf("%d %d\\n", sum(3, 1, 2, 3), sum(0));
    mixed("idsiL", c, f, "text", -7, 123456789012LL);
    logf_("%s=%05d %x", "id", 42, 255);
    return 0;
}` },
{ name: 'files-argv0', argv0: 'upper', args: ['in.txt', 'missing.txt'], files: { 'in.txt': 'line one\nline two\n' }, code: `#include <stdio.h>
#include <string.h>
int main(int argc, char *argv[]) {
    printf("argv0=%s\\n", argv[0]);
    for (int i = 1; i < argc; i++) {
        FILE *fp = fopen(argv[i], "r");
        if (fp == NULL) { printf("cannot open %s\\n", argv[i]); continue; }
        char line[64];
        int n = 0;
        while (fgets(line, sizeof line, fp) != NULL) n++;
        printf("%s: %d lines, last: %s", argv[i], n, line);
        fclose(fp);
    }
    return 0;
}` },
{ name: 'posix-io', files: { 'b.txt': 'x\n', 'a.txt': 'y\n' }, stdin: 'typed line\nsecond\n', code: `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <dirent.h>
int main(void) {
    char buf[100];
    int fd = creat("t.txt", 0666);
    write(fd, "hello\\nworld\\n", 12);
    close(fd);
    fd = open("t.txt", O_RDONLY, 0);
    int n = read(fd, buf, sizeof buf);
    long pos = lseek(fd, 6L, 0);
    int m = read(fd, buf + 50, 5);
    int z = read(fd, buf, 10);
    printf("n=%d pos=%ld m=%d %.5s z=%d\\n", n, pos, m, buf + 50, z);
    close(fd);
    fd = open("t.txt", O_WRONLY | O_APPEND, 0);
    write(fd, "!", 1);
    close(fd);
    struct stat st;
    if (stat("t.txt", &st) == 0)
        printf("size=%ld reg=%d dir=%d\\n", (long)st.st_size, S_ISREG(st.st_mode), S_ISDIR(st.st_mode));
    printf("stat .: %d\\n", stat(".", &st) == 0 && S_ISDIR(st.st_mode));
    DIR *d = opendir(".");
    struct dirent *e;
    while ((e = readdir(d)) != NULL)
        printf("[%s]", e->d_name);
    printf("\\n");
    closedir(d);
    int u = unlink("t.txt");        /* separate statements: argument order is unspecified */
    int o = open("t.txt", O_RDONLY, 0);
    printf("%d %d\\n", u, o);
    n = read(0, buf, sizeof buf);
    printf("read %d from stdin\\n", n);
    fflush(stdout);                 /* printf is buffered, write is not */
    write(1, "raw\\n", 4);
    return 0;
}` },
{ name: 'exit-code', code: `#include <stdio.h>
#include <stdlib.h>
int main(void) { printf("bye\\n"); exit(3); }` },
// ---- diagnostics (CVM only)
{ name: 'err-oob', expectError: 'runtime', code: `#include <stdio.h>
int main(void) { int a[5]; for (int i = 0; i <= 5; i++) a[i] = i; printf("%d\\n", a[0]); return 0; }` },
{ name: 'err-noamp', expectError: 'runtime', stdin: '5', code: `#include <stdio.h>
int main(void) { int x; scanf("%d", x); printf("%d\\n", x); return 0; }` },
{ name: 'err-noinclude', expectError: 'compile', code: `int main(void) { printf("hi\\n"); return 0; }` },
{ name: 'err-semicolon', expectError: 'compile', code: `#include <stdio.h>
int main(void) { int x = 5
  printf("%d", x); return 0; }` },
{ name: 'err-uaf', expectError: 'runtime', code: `#include <stdlib.h>
int main(void) { int *p = malloc(4); free(p); return *p; }` },
{ name: 'err-null', expectError: 'runtime', code: `#include <stdio.h>
int main(void) { int *p = NULL; printf("%d", *p); return 0; }` },
{ name: 'err-div0', expectError: 'runtime', code: `int main(void) { int z = 0; return 5 / z; }` },
{ name: 'err-literal-write', expectError: 'runtime', code: `int main(void) { char *s = "abc"; s[0] = 'X'; return 0; }` },
{ name: 'err-recursion', expectError: 'runtime', code: `int f(int n) { return f(n + 1) + 1; }
int main(void) { return f(0); }` },
{ name: 'err-cyrillic-ident', expectError: 'compile', code: `int main(void) { int число = 5; return 0; }` },
{ name: 'strtol-erange', code: `#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
int main(void) {
    errno = 0;
    long a = strtol("99999999999", NULL, 10);
    printf("%ld %d\\n", a, errno == ERANGE);
    errno = 0;
    long b = strtol("-42", NULL, 10);
    printf("%ld %d\\n", b, errno == ERANGE);
    return 0;
}` },
{ name: 'err-strcpy-overflow', expectError: 'runtime', code: `#include <string.h>
int main(void) { char b[5]; strcpy(b, "abcdefgh"); return b[0]; }` },
{ name: 'macro-line-splice', code: `#include <stdio.h>
#define SHOW(x) \\
    printf("%s = %d\\n", \\
           #x, (x))
#define TWO 2
int main(void) { int a = 5; SHOW(a * TWO); SHOW(TWO); return 0; }` },
{ name: 'offsetof', code: `#include <stdio.h>
#include <stddef.h>
struct in { char c; double d; };
struct s { char a; struct in i; short h; int arr[3]; };
int sizes[offsetof(struct s, i.d)];
int main(void) {
    printf("%zu %zu %zu %zu %zu\\n", offsetof(struct s, i), offsetof(struct s, i.d),
           offsetof(struct s, h), offsetof(struct s, arr), sizeof sizes / sizeof sizes[0]);
    return 0;
}` },
{ name: 'complit', code: `#include <stdio.h>
#include <string.h>
struct point { int x, y; };
typedef struct { char name[8]; struct point p; } item;
static int sum(const int *a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }
static int area(struct point p) { return p.x * p.y; }
static struct point *shift(struct point *p, int d) { p->x += d; return p; }
int *table = (int[]){ 10, 20, 30 };
struct point *origin = &(struct point){ 7, 8 };
int main(void) {
    printf("%d %d\\n", sum((int[]){1, 2, 3, 4}, 4), area((struct point){ .y = 5, .x = 6 }));
    printf("%d %d %d\\n", (struct point){ 3, 4 }.y, (int[]){5, 6, 7}[1], (int){42});
    printf("%d %d %d\\n", table[2], origin->x, origin->y);
    printf("%d\\n", shift(&(struct point){ 1, 2 }, 10)->x);
    char *s = (char[]){ "abc" };
    s[0] = 'X';
    printf("%s %zu %zu\\n", s, sizeof (int[]){1, 2, 3}, sizeof (char[]){"hello"});
    item it = (item){ "box", { 1, 2 } };
    it = (item){ .name = "cup", .p = (struct point){ .y = 9 } };
    printf("%s %d %d\\n", it.name, it.p.x, it.p.y);
    long total = 0;
    for (int i = 0; i < 20000; i++) total += sum((int[16]){ i, 1 }, 16);
    printf("%ld\\n", total);
    int *q = NULL;
    for (int i = 0; i < 3; i++) { int *r = (int[]){ i, i * i }; q = r; printf("%d %d\\n", q[0], r[1]); }
    (int){ 1 } = 5;
    int v = ++(int){ 8 };
    printf("%d %.2f\\n", v, (float){ 2.5f } + (double){ 0.25 });
    return 0;
}` },
{ name: 'generic', code: `#include <stdio.h>
#include <math.h>
#define NAME(x) _Generic((x), int: "int", unsigned: "unsigned", long: "long", char: "char", signed char: "schar", \\
    double: "double", float: "float", char *: "char *", const char *: "const char *", int *: "int *", default: "other")
#define SQ(x) _Generic((x), float: sqrtf, default: sqrt)(x)
int main(void) {
    int i = 1; const int ci = 2; char c = 'a'; const char *s = "x"; int arr[3] = {0};
    printf("%s %s %s %s\\n", NAME(i), NAME(ci), NAME(c), NAME((signed char)c));
    printf("%s %s %s %s\\n", NAME(s), NAME("lit"), NAME(arr), NAME(2.5f));
    printf("%s %s %s %s\\n", NAME(1u), NAME(1L), NAME('a'), NAME(&s));
    printf("%.3f %d\\n", SQ(2.0), _Generic(i++, int: 10, default: 20));
    printf("%d\\n", i);
    return 0;
}` },
{ name: 'atexit', code: `#include <stdio.h>
#include <stdlib.h>
static void first(void) { puts("first"); }
static void second(void) { puts("second"); }
int main(void) {
    printf("%d\\n", atexit(first));
    atexit(second);
    atexit(first);
    puts("main ends");
    return 3;
}` },
{ name: 'atexit-exit', code: `#include <stdio.h>
#include <stdlib.h>
static void bye(void) { puts("bye"); }
static void work(void) { puts("work"); exit(5); }
int main(void) { atexit(bye); work(); puts("not here"); return 0; }` },
{ name: 'date-time', code: `#include <stdio.h>
#include <string.h>
int main(void) {
    const char *d = __DATE__, *t = __TIME__;
    printf("%zu %zu %c %c %d\\n", strlen(d), strlen(t), d[3], t[2], (int)sizeof __DATE__);
    return 0;
}` },
{ name: 'packed', code: `#include <stdio.h>
#include <stddef.h>
struct __attribute__((packed, gcc_struct)) a { char c; int i; short s; };
struct b { char c; double d; char e; } __attribute__((__packed__, __gcc_struct__));
typedef struct { char c; struct a in; int x; } __attribute__((gcc_struct, packed)) wrap;
struct plain { char c; int i; };
static int unused_one(int x __attribute__((unused))) { return 1; }
__attribute__((noinline)) static int noinl(void) { return 2; }
int main(void) {
    struct a v = { 1, 0x01020304, 5 };
    unsigned char *p = (unsigned char *)&v;
    printf("%zu %zu %zu %zu\\n", sizeof(struct a), sizeof(struct b), sizeof(wrap), sizeof(struct plain));
    for (size_t i = 0; i < sizeof v; i++) printf("%d ", p[i]);
    printf("%zu %d %d %d\\n", offsetof(struct a, i), v.i, unused_one(0), noinl());
    return 0;
}` },
{ name: 'pragma-pack', code: `#include <stdio.h>
#pragma pack(push, 1)
struct b { char c; int i; short s; };
#pragma pack(pop)
#pragma pack(2)
struct c { char c; int i; double d; };
#pragma pack()
struct d { char c; int i; };
#pragma pack(push, 1)
struct f { struct d in; char c; int i; };
#pragma pack(pop)
int main(void) {
    struct f x = { { 'a', 1 }, 'b', 0x12345678 };
    printf("%d %d %d %d %x\\n", (int)sizeof(struct b), (int)sizeof(struct c), (int)sizeof(struct d), (int)sizeof x, x.i);
    return 0;
}` },
{ name: 'init-braced-string', code: `#include <stdio.h>
char g[] = { "glob" };
int main(void) {
    char s[] = { "abc" }, t[8] = { "xy" }, n[2][4] = { { "ab" }, { "cd" } };
    printf("%s %s %s %s %s %d\\n", g, s, t, n[0], n[1], (int)sizeof s);
    return 0;
}` },
{ name: 'anon-designators', code: `#include <stdio.h>
typedef struct { int kind; union { int radius; struct { int width; int height; }; }; int tail; } shape_t;
static const shape_t g = { .tail = 9, .width = 3, .height = 4 };
int main(void) {
    shape_t a = { .kind = 1, .radius = 10 }, b = { .width = 6, .height = 7, .tail = 8, .kind = 2 };
    shape_t c = { .radius = 5, 77 };
    printf("%d %d %d\\n", a.kind, a.radius, a.tail);
    printf("%d %d %d %d\\n", b.kind, b.width, b.height, b.tail);
    printf("%d %d %d %d %d\\n", g.width, g.height, g.tail, c.radius, c.tail);
    return 0;
}` },
{ name: 'multi-basic', code: `//// main.c
#include <stdio.h>
#include "stack.h"
int total = 5;
static int hidden = 1;
int main(void) {
    push(3); push(4);
    int a = pop(), b = pop();
    printf("%d %d %d\\n", a, b, stack_size());
    printf("%d %d %d\\n", total, hidden, other_hidden());
    printf("%d %s %d\\n", add_total(10), __FILE__, __LINE__);
    void (*f)(int) = push;
    f(9);
    printf("%d %s\\n", pop(), where());
    return 0;
}
//// stack.h
#ifndef STACK_H
#define STACK_H
#define MAX 10
typedef struct { int data[MAX]; int n; } stack_t_;
void push(int x);
int pop(void);
int stack_size(void);
int other_hidden(void);
int add_total(int n);
const char *where(void);
#endif
//// stack.c
#include "stack.h"
#include "stack.h"
static stack_t_ s;
static int hidden = 77;
extern int total;
void push(int x) { if (s.n < MAX) s.data[s.n++] = x; }
int pop(void) { return s.n > 0 ? s.data[--s.n] : -1; }
int stack_size(void) { return s.n; }
int other_hidden(void) { return hidden; }
int add_total(int n) { total += n; return total; }
//// util.c
#include <stdio.h>
#include "stack.h"
static char buf[40];
const char *where(void) { sprintf(buf, "%s:%d", __FILE__, __LINE__); return buf; }
` },
{ name: 'multi-static-funcs', code: `//// a.c
#include <stdio.h>
static int twice(int x) { return 2 * x; }
int b_twice(int x);
extern const char *const names[];
int main(void) { printf("%d %d %s\\n", twice(5), b_twice(5), names[1]); return 0; }
//// b.c
#pragma once
static int twice(int x) { return 200 * x; }
int b_twice(int x) { return twice(x); }
const char *const names[] = { "zero", "one" };
` },
{ name: 'multi-opaque', code: `//// main.c
#include <stdio.h>
#include "box.h"
int main(void) { box_t *b = box_create(5); box_add(b, 7); printf("%d\\n", box_get(b)); box_destroy(b); return 0; }
//// box.h
#pragma once
typedef struct box box_t;
box_t *box_create(int v);
void box_add(box_t *b, int v);
int box_get(const box_t *b);
void box_destroy(box_t *b);
//// box.c
#include <stdlib.h>
#include "box.h"
struct box { int value; };
box_t *box_create(int v) { box_t *b = malloc(sizeof *b); if (b != NULL) b->value = v; return b; }
void box_add(box_t *b, int v) { b->value += v; }
int box_get(const box_t *b) { return b->value; }
void box_destroy(box_t *b) { free(b); }
` },
{ name: 'file-errors', code: `#include <stdio.h>
#include <errno.h>
int main(void) {
    FILE *f = fopen("a.txt", "w");
    printf("%d %d\\n", puts("x"), fputs("abc", f));
    fclose(f);
    f = fopen("a.txt", "r"); errno = 0;
    printf("putc on r %d", putc('x', f)); printf(" ferror %d errno %d\\n", ferror(f), errno); clearerr(f);
    printf("seek %d", fseek(f, -5, SEEK_SET)); printf(" errno %d tell %ld\\n", errno, ftell(f));
    printf("rem open %d", remove("a.txt")); printf(" %d\\n", errno); fclose(f);
    f = fopen("b.txt", "w"); fclose(f);
    printf("ren %d", rename("a.txt", "b.txt")); printf(" %d\\n", errno);
    printf("ren missing %d", rename("zz", "y")); printf(" %d\\n", errno);
    printf("rem missing %d", remove("zz")); printf(" %d\\n", errno);
    errno = 0; f = fopen("a.txt", "wx"); printf("wx %d errno %d\\n", f != NULL, errno);
    errno = 0; f = fopen("no/a.txt", "w"); printf("%d errno %d\\n", f != NULL, errno);
    f = fopen("missing.txt", "r"); printf("%d %d\\n", f == NULL, errno);
    printf("%d %d %d %d %d %d\\n", _IOFBF, _IOLBF, _IONBF, (int)sizeof(fpos_t), FOPEN_MAX, BUFSIZ);
    f = fopen("a.txt", "r"); char s[10];
    printf("fread %d ", (int)fread(s, 2, 3, f)); printf("feof %d\\n", feof(f)); fclose(f);
    f = fopen("a.txt", "r"); printf("fread %d ", (int)fread(s, 1, 3, f)); printf("feof %d\\n", feof(f));
    printf("fwrite %d\\n", (int)fwrite("ab", 1, 2, f)); printf("fputs to r %d\\n", fputs("a", f)); fclose(f);
    return 0;
}
` },
{ name: 'file-buffer', code: `#include <stdio.h>
int main(void) {
    FILE *f = fopen("c.txt", "w+"), *g; int c, n = 0;
    fputs("hello", f);
    g = fopen("c.txt", "r"); printf("unflushed %d\\n", getc(g));
    fflush(f); clearerr(g); printf("after flush %d\\n", getc(g)); fclose(g);
    fseek(f, 10, SEEK_SET); putc('z', f); rewind(f);
    while ((c = getc(f)) != EOF) { printf("%d ", c); n++; }
    printf("n=%d\\n", n); fclose(f);
    f = fopen("c.txt", "a"); printf("a tell %ld\\n", ftell(f)); putc('!', f); printf("a tell %ld\\n", ftell(f)); fclose(f);
    f = fopen("c.txt", "r"); ungetc('q', f); printf("tell %ld\\n", ftell(f)); getc(f); getc(f); ungetc('a', f); printf("tell %ld\\n", ftell(f)); fclose(f);
    f = fopen("c.txt", "r+"); fpos_t p; fseek(f, 2, SEEK_SET); fgetpos(f, &p); getc(f); fsetpos(f, &p); putc('L', f); fclose(f);
    f = fopen("d.txt", "w"); setvbuf(f, NULL, _IONBF, 0); fputs("now", f); g = fopen("d.txt", "r"); printf("%c\\n", getc(g)); fclose(g);
    g = fopen("e.txt", "w"); for (int i = 0; i < 1000; i++) fprintf(g, "%d\\n", i);
    return 0;
}
` },
{ name: 'file-exit-now', code: `#include <stdio.h>
#include <stdlib.h>
int main(void) { FILE *f = fopen("lost.txt", "w"); fputs("data", f); _Exit(0); }
` },
{ name: 'modern-flex', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
struct msg { int len; char text[]; };
int main(void) {
    struct msg *m = malloc(sizeof *m + 6);
    if (m == NULL) return 1;
    m->len = 5; memcpy(m->text, "hello", 6);
    printf("%d %s %d\\n", m->len, m->text, (int)sizeof(struct msg));
    free(m); return 0;
}
` },
{ name: 'modern-vm-types', code: `#include <stdio.h>
#include <stdlib.h>
static int sum(int rows, int cols, int a[rows][cols]) { int s = 0; for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) s += a[i][j]; return s; }
static int first(int n, const int a[static n]) { return a[0] + a[n - 1]; }
int main(void) {
    int n = 3, k = 4; int b[2][3] = { {1,2,3}, {4,5,6} };
    int (*m)[k] = malloc(n * sizeof *m);
    if (m == NULL) return 1;
    for (int i = 0; i < n; i++) for (int j = 0; j < k; j++) m[i][j] = i * 10 + j;
    printf("%d %d %d %d\\n", sum(2, 3, b), sum(n, k, m), (int)sizeof *m, first(3, b[1]));
    free(m); return 0;
}
` },
{ name: 'modern-init', code: `#include <stdio.h>
typedef struct { int x, y; const char *name; } P;
typedef struct { P a[3]; int n; union { int i; double d; } u; } T;
static int *sp = (int[]){ 7, 8, 9 };
static int area(const P *p) { return p->x * p->y; }
#define AREA(...) area(&(P){ __VA_ARGS__ })
int main(void) {
    int a[10] = { [2] = 5, 6, [9] = 1 }, b[] = { [4] = 1 };
    T t = { .a[1].x = 3, .a[1].name = "q", .n = 2, .u.d = 1.5 };
    P p = { .y = 2, .x = 1, .y = 4 };
    printf("%d %d %d %d %d\\n", a[2], a[3], a[9], a[0], (int)(sizeof b / sizeof b[0]));
    printf("%d %s %d %.1f %d %d\\n", t.a[1].x, t.a[1].name, t.n, t.u.d, t.a[0].x, t.a[2].name == NULL);
    printf("%d %d %d %d\\n", p.x, p.y, sp[2], AREA(.x = 3, .y = 7));
    p = (P){ .name = "z" };
    printf("%d %s %s\\n", p.x, p.name, (char[]){ "lit" });
    return 0;
}
` },
{ name: 'modern-align', code: `#include <stdio.h>
#include <stddef.h>
#include <stdalign.h>
#include <stdint.h>
typedef struct { char c; alignas(8) int x; char d; } A;
int main(void) {
    alignas(16) char buf[20]; alignas(double) char c2[3]; (void)c2;
    printf("%d %d %d %d\\n", (int)sizeof(A), (int)offsetof(A, x), (int)offsetof(A, d), (int)alignof(A));
    printf("%d %d %d\\n", (int)alignof(char), (int)alignof(int), (int)((uintptr_t)buf % 16));
    return 0;
}
` },
{ name: 'modern-varargs', code: `#include <stdio.h>
#include <stdarg.h>
static double avg(int n, ...) { va_list ap, ap2; double s = 0; va_start(ap, n); va_copy(ap2, ap);
    for (int i = 0; i < n; i++) s += va_arg(ap, double); va_end(ap);
    printf("%.1f ", va_arg(ap2, double)); va_end(ap2); return s / n; }
static void logf_(const char *tag, const char *fmt, ...) { va_list ap; va_start(ap, fmt); printf("[%s] ", tag); vprintf(fmt, ap); va_end(ap); }
static int fmt(char *out, size_t n, const char *f, ...) { va_list ap; va_start(ap, f); int r = vsnprintf(out, n, f, ap); va_end(ap); return r; }
int main(void) { char b[6]; printf("%.2f\\n", avg(3, 1.0, 2.0, 4.5)); logf_("x", "%d %s\\n", 5, "q"); printf("%d %s\\n", fmt(b, sizeof b, "%d-%d", 12345, 6), b); return 0; }
` },
{ name: 'modern-overflow', code: `#include <stdio.h>
#include <limits.h>
#include <stdint.h>
int main(void) {
    int r; unsigned u; uint8_t c; long long ll;
    printf("%d ", __builtin_add_overflow(INT_MAX, 1, &r)); printf("%d\\n", r);
    printf("%d ", __builtin_mul_overflow(1000, 1000, &r)); printf("%d\\n", r);
    printf("%d ", __builtin_sub_overflow(1u, 2u, &u)); printf("%u\\n", u);
    printf("%d ", __builtin_add_overflow(200, 100, &c)); printf("%d\\n", c);
    printf("%d ", __builtin_mul_overflow(100000, 100000, &ll)); printf("%d\\n", (int)(ll / 1000000));
    return 0;
}
` },
{ name: 'modern-generic', code: `#include <stdio.h>
#include <math.h>
#include <stdlib.h>
static int maxi(int a, int b) { return a > b ? a : b; }
static double maxd(double a, double b) { return a > b ? a : b; }
#define max(a, b) _Generic((a) + (b), int: maxi, double: maxd)(a, b)
#define FMT(x) _Generic((x), char: "%c", int: "%d", unsigned: "%u", double: "%g", const char *: "%s", char *: "%s")
#define PRINT(x) printf(FMT(x), (x))
#define SAME(a, T) _Generic((a), T: 1, default: 0)
int main(void) {
    const int ci = 1; unsigned char uc = 1; float f = 1;
    printf("%d %g %g\\n", max(2, 3), max(2, 2.5), max(1.5, 0.5));
    PRINT(5); PRINT(" q "); PRINT(2.5); PRINT((char)'z'); printf("\\n");
    printf("%d %d %d %d %d\\n", SAME(ci + 0, int), SAME(uc, unsigned char), SAME(uc + 1, int), SAME(f, float), SAME('a', int));
    return 0;
}
` },
{ name: 'modern-misc', code: `#include <stdio.h>
#include <stdlib.h>
#include <stdnoreturn.h>
#include <stdbool.h>
#include <inttypes.h>
noreturn static void die(const char *s) { printf("die %s\\n", s); exit(3); }
static void copy(size_t n, int *restrict to, const int *restrict from) { for (size_t i = 0; i < n; i++) to[i] = from[i]; }
typedef struct { int kind; union { int i; double d; }; struct { int a, b; }; } V;
static _Thread_local int tl = 4;
__typeof__(int) gi = 3;
int main(void) {
    int a[3] = { 1, 2, 3 }, b[3]; V v = { .kind = 1, .i = 5, .a = 6 };
    bool t = 7; __typeof__(a[0]) z = 9;
    copy(3, b, a);
    printf("%d %d %d %d %d %d %d\\n", b[2], v.i, v.a, t, z, tl, gi);
    printf("%" PRId64 " %" PRIx32 " %zu %jd\\n", (int64_t)1 << 40, (uint32_t)255, sizeof v, (intmax_t)-1);
    printf("%s\\n", __func__);
    _Static_assert(sizeof(int) == 4, "int");
    if (t) die("x");
    return 0;
}
` },
{ name: 'modern-c23', std: 'c23', expect: `3
5 2.5 text 6 0 7 1
1000000 8 1010 0b101
1 0 42
1 1 202311
bool
b
`, code: `#include <stdio.h>
#include <stdlib.h>
#include <stdckdint.h>
constexpr int SIZE = 4;
enum color : unsigned char { RED = 1, GREEN = 200 };
static int twice(int x, int) { return 2 * x; }
[[nodiscard]] static bool ready() { return true; }
static_assert(sizeof(enum color) == 1);
int main(void) {
    enum color cs[2] = { GREEN, RED }; static_assert(sizeof cs == 2); if (cs[0] + cs[1] != 201) return 1;
    enum color one = GREEN; one = RED; if (one != 1) return 2;
    auto x = 5; auto y = 2.5; auto s = "text"; const auto k = x + 1;
    int a[SIZE] = {}; int *p = nullptr; typeof(a[0]) z = 7; bool ok = ready();
    int r; [[maybe_unused]] int unused;
    switch (x) { case 5: int q = 3; printf("%d\\n", q); [[fallthrough]]; default: }
    printf("%d %.1f %s %d %d %d %d\\n", x, y, s, k, a[3], z, p == nullptr);
    printf("%d %d %b %#b\\n", 1'000'000, twice(4, 0), 0b1010u, 5u);
    printf("%d %d ", ckd_add(&r, 2147483647, 1), ckd_mul(&r, 6, 7)); printf("%d\\n", r);
    printf("%d %d %ld\\n", ok, (int)sizeof(bool), __STDC_VERSION__);
    printf("%s\\n", _Generic(true, bool: "bool", int: "int"));
#ifdef NONE
#elifdef SIZE
    puts("a");
#elifndef NONE
    puts("b");
#endif
    return 0;
}
` },
{ name: 'board-basic', stdin: `5 pin 3 1
20 uart hello
60 end
`, code: `#include "board.h"
#define LED 5
static volatile uint32_t ticks = 0;
static void on_timer(void) { TIMER->STATUS &= ~TIMER_FLAG; ticks++; }
static void put(const char *s) { for (; *s; s++) { while (UART->TXDATA != UART_EMPTY) board_sleep(); UART->TXDATA = (unsigned char)*s; } }
int main(void) {
    board_init();
    GPIO->DIR = 1u << LED;
    TIMER->RELOAD = 10; TIMER->CTRL = TIMER_EN | TIMER_IRQ;
    irq_attach(IRQ_TIMER, on_timer); irq_enable();
    for (;;) {
        static uint32_t last = 0;
        if (ticks != last) { last = ticks; GPIO->OUT ^= 1u << LED; }
        if (UART->STATUS & UART_RXNE) { char c = (char)UART->RXDATA; UART->STATUS &= ~UART_RXNE; if (c == 'o') put("got o\\n"); }
        board_sleep();
    }
}
` },
{ name: 'board-multi', stdin: `0 adc 700
`, code: `//// main.c
#include "board.h"
#include "led.h"
int main(void) {
    board_init(); led_init();
    ADC->CTRL = ADC_START;
    while ((ADC->STATUS & ADC_DONE) == 0) board_sleep();
    ADC->STATUS &= ~ADC_DONE;
    led_set(ADC->DATA > 500);
    WDT->LOAD = 10;
    for (int i = 0; i < 20; i++) { WDT->KEY = WDT_FEED; board_sleep(); }
    for (;;) board_sleep();
}
//// led.h
#pragma once
void led_init(void);
void led_set(int on);
//// led.c
#include "led.h"
#include "board.h"
void led_init(void) { GPIO->DIR |= 1u << 2; }
void led_set(int on) { if (on) GPIO->OUT |= 1u << 2; else GPIO->OUT &= ~(1u << 2); }
` },
{ name: 'board-fault', stdin: `7 pin 4 1
`, code: `#include "board.h"
static void on_pin(void) { GPIO->DIR |= 1u; }
int main(void) { board_init(); GPIO->IRQ = 1u << 4; irq_attach(IRQ_PIN, on_pin); irq_enable(); for (;;) board_sleep(); }
` },
{ name: 'asm-basic', lang: 'asm', stdin: ``, code: `        .globl _main
        .text
_main:
        push    ebp             ; frame
        mov     ebp, esp
        push    ebx
        mov     ebx, 0x10       # another comment style
        add     ebx, 0Ah
        mov     ecx, 3
again:  add     DWORD PTR total, ebx
        dec     ecx
        jnz     again
        push    DWORD PTR total
        push    OFFSET FLAT:fmt
        call    _printf
        add     esp, 8
        movzx   eax, BYTE PTR bytes[1]
        movsx   edx, BYTE PTR [bytes+2]
        lea     eax, [eax+edx*4+1]
        mov     ecx, 2
        mov     edx, DWORD PTR nums[ecx*4]
        imul    eax, edx
        push    eax
        push    OFFSET FLAT:fmt
        call    _printf
        add     esp, 8
        mov     eax, 7
        pop     ebx
        pop     ebp
        ret
        .data
total:  .long 100
nums:   .long 1, 2, 3
bytes:  .byte 1, 200, 0xFE, 'A'
fmt:    .asciz "%d; #\\n"
` },
{ name: 'asm-input', lang: 'asm', stdin: `-100
`, code: `        .globl _main
_main:  sub     esp, 8
        mov     DWORD PTR [esp+4], OFFSET FLAT:x
        mov     DWORD PTR [esp], OFFSET FLAT:in
        call    _scanf
        mov     eax, DWORD PTR x
        cdq
        mov     ecx, 7
        idiv    ecx
        mov     DWORD PTR [esp+4], edx
        mov     DWORD PTR [esp], OFFSET FLAT:out
        call    _printf
        xor     eax, eax
        add     esp, 8
        ret
        .data
in:     .asciz "%d"
out:    .asciz "%d\\n"
        .bss
x:      .space 4
` },
{ name: 'asm-mix', lang: 'mix', stdin: ``, code: `//// main.c
#include <stdio.h>
int add3(int a, int b, int c);
unsigned length(const char *s);
int values[3] = { 5, 6, 7 };
int total(const int *a, int n);
int main(void)
{
    printf("%d %u\\n", add3(1, 2, 3), length("hello"));
    printf("%d\\n", total(values, 3));
    return 0;
}
//// func.s
        .globl _add3
_add3:  mov     eax, DWORD PTR [esp+4]
        add     eax, DWORD PTR [esp+8]
        add     eax, DWORD PTR [esp+12]
        ret
        .globl _length, _total
_length:
        mov     edx, DWORD PTR [esp+4]
        xor     eax, eax
more:   cmp     BYTE PTR [edx+eax], 0
        je      done
        inc     eax
        jmp     more
done:   ret
_total: push    ebp
        mov     ebp, esp
        mov     edx, DWORD PTR [ebp+8]
        mov     ecx, DWORD PTR [ebp+12]
        xor     eax, eax
next:   test    ecx, ecx
        jz      fin
        add     eax, DWORD PTR [edx+ecx*4-4]
        dec     ecx
        jmp     next
fin:    leave
        ret
` },
{ name: 'asm-8086', lang: 'asm', cpu: '8086', expect: 'Hi 5\n', code: `        org 100h
        mov ah, 09h
        mov dx, OFFSET msg
        int 21h
        mov dl, [n]
        add dl, '0'
        mov ah, 02h
        int 21h
        mov ax, 4C00h
        int 21h
msg     db "Hi $"
n       db 5
` },
{ name: 'multi-lib-globals', stdin: 'one\ntwo\n', code: `//// main.c
#include <stdio.h>
int lines(FILE *f);
int main(void) { printf("%d\\n", lines(stdin)); return 0; }
//// lines.c
#include <stdio.h>
#include <errno.h>
int lines(FILE *f) { char b[20]; int n = 0; errno = 0; while (fgets(b, sizeof b, f) != NULL) { fputs(b, stdout); n++; } return n + errno; }
` },
{ name: 'err-multi-undefined', expectError: 'compile', code: `//// main.c
int f(int x);
int main(void) { return f(2); }
//// b.c
static int f(int x) { return x; }
int g(void) { return f(1); }
` },
{ name: 'err-multi-duplicate', expectError: 'compile', code: `//// main.c
int count;
int main(void) { return count; }
//// b.c
int count;
` },
{ name: 'err-multi-no-header', expectError: 'compile', code: `//// main.c
#include "none.h"
int main(void) { return 0; }
` },
{ name: 'err-multi-no-guard', expectError: 'compile', code: `//// main.c
#include "a.h"
#include "b.h"
int main(void) { return 0; }
//// a.h
struct point { int x; };
//// b.h
#include "a.h"
int f(struct point p);
` },
{ name: 'err-multi-self-include', expectError: 'compile', code: `//// main.c
#include "a.h"
int main(void) { return 0; }
//// a.h
#include "a.h"
` },
{ name: 'vla', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int sum(int rows, int cols, int m[rows][cols]) {
    int s = 0;
    for (int r = 0; r < rows; r++) for (int c = 0; c < cols; c++) s += m[r][c];
    return s;
}
static int proto(int n, int a[*]);
static int proto(int n, int a[n]) { return a[n - 1]; }
static int at(int n, int (*p)[n], int r, int c) { return p[r][c] + *(*(p + r) + c) + (int)sizeof *p; }
static int rec(int n) { int a[n]; a[n - 1] = n; return n == 1 ? 1 : rec(n - 1) + a[n - 1] + (int)(sizeof a / sizeof a[0]); }
int main(void) {
    int n = 4;
    int a[n];
    for (int i = 0; i < n; i++) a[i] = i * i;
    printf("%zu %d %d\\n", sizeof a, a[3], proto(n, a));
    n = 10;
    printf("%zu\\n", sizeof a / sizeof a[0]);
    int r = 3, c = 5, m[r][c];
    for (int i = 0; i < r; i++) for (int j = 0; j < c; j++) m[i][j] = 10 * i + j;
    printf("%d %zu %zu %d %d\\n", sum(r, c, m), sizeof m, sizeof m[0], m[2][4], at(c, m, 1, 2));
    int (*end)[c] = m + r;
    printf("%d\\n", (int)(end - m));
    int (*walk)[c] = m;
    walk++; walk += 1;
    printf("%d\\n", (*walk)[0]);
    int fixed[2][3] = { {1, 2, 3}, {4, 5, 6} };
    printf("%d\\n", sum(2, 3, fixed));
    for (int k = 1; k <= 3; k++) { char buf[k + 1]; memset(buf, 'a', k); buf[k] = 0; printf("%s:%zu ", buf, sizeof buf); }
    putchar('\\n');
    double (*heap)[c] = malloc(sizeof(double[r][c]));
    heap[2][4] = 1.5;
    printf("%.1f %zu %d\\n", heap[2][4], sizeof(double[r][c]), rec(5));
    free(heap);
    const int K = 3;
    int cube[2][K][2];
    cube[1][2][1] = 77;
    printf("%d %zu %zu\\n", cube[1][2][1], sizeof cube, sizeof cube[0]);
    return 0;
}` },
{ name: 'err-vla-overflow', expectError: 'runtime', code: `int main(void) { int n = 3; int a[n]; a[n] = 1; return 0; }` },
{ name: 'err-vla-zero', expectError: 'runtime', code: `int main(void) { int n = 0; int a[n]; return sizeof a; }` },
{ name: 'err-vla-global', expectError: 'compile', code: `int n = 3; int a[n]; int main(void) { return 0; }` },
{ name: 'err-vla-init', expectError: 'compile', code: `int main(void) { int n = 3; int a[n] = {1}; return a[0]; }` },
{ name: 'err-vla-static', expectError: 'compile', code: `int main(void) { int n = 3; static int a[n]; return a[0]; }` },
{ name: 'err-generic-none', expectError: 'compile', code: `int main(void) { return _Generic(1.0, int: 1, char: 2); }` },
{ name: 'err-dangling', expectError: 'runtime', code: `int *f(void) { int x = 5; return &x; }
int main(void) { int *p = f(); return *p; }` },
{ name: 'err-dangling-block', expectError: 'runtime', code: `int main(void) { int *p; { int x[4] = {1}; p = x; } return *p; }` },
// ---- переходы внутрь инструкций, setjmp, сигналы, широкие символы, математика и время (vm2)
{ name: 'vm2-switch-nested', code: `#include <stdio.h>

static void duff(char *to, const char *from, int count)
{
    int n = (count + 3) / 4;

    switch (count % 4) {
    case 0: do { *to++ = *from++;
    case 3:      *to++ = *from++;
    case 2:      *to++ = *from++;
    case 1:      *to++ = *from++;
            } while (--n > 0);
    }
}

static void mix(int option)
{
    printf("%d:", option);
    switch (option) {
    case 1:
        printf(" one");
        if (option >= 1) {
    case 2:
            printf(" two");
        } else {
    case 7:
            printf(" else");
        }
        while (option <= 5) {
    case 3:
            printf(" w%d", option);
            option++;
        }
        break;
    case 8:
        for (int i = 0; i < 2; i++) {
            printf(" f%d", i);
        }
        break;
    case 9: {
        int x;
    case 10:
        x = 5;
        printf(" x%d", x);
    }
    default:
        printf(" default");
    }
    printf("\\n");
}

static int inner(int a, int b)
{
    switch (a) {
    case 1:
        switch (b) {
        case 1: return 11;
        case 2: break;
        default: return 19;
        }
        return 12;
    default:
    case 2:
        switch (b) case 5: return 25;
        return 20;
    }
}

static int loop_break(int n)
{
    int count = 0;

    for (;;) {
        switch (n) {
        case 0: goto done;
        case 1: n--; continue;
        case 2: while (1) { if (count++ > 2) break; case 4: count += 10; } n = 1; break;
        default: n--;
        }
        count++;
    }
done:
    return count;
}

int main(void)
{
    char buf[20] = "";

    for (int i = 0; i < 12; i++) {
        mix(i);
    }
    for (int i = 1; i < 10; i++) {
        duff(buf, "abcdefghij", i);
        buf[i] = '\\0';
        printf("%s ", buf);
    }
    printf("\\n");
    printf("%d %d %d %d %d %d\\n", inner(1, 1), inner(1, 2), inner(1, 3), inner(2, 5), inner(2, 6), inner(9, 5));
    printf("%d %d %d\\n", loop_break(5), loop_break(4), loop_break(0));
    switch (3) for (;;) { case 3: printf("in for\\n"); break; }
    return 0;
}
` },
{ name: 'vm2-goto-nested', code: `#include <stdio.h>

static int find(int m[3][3], int x)
{
    int i = 0, j = 0;

    for (i = 0; i < 3; i++) {
        for (j = 0; j < 3; j++) {
            if (m[i][j] == x) {
                goto found;
            }
        }
    }
    return -1;
found:
    return i * 10 + j;
}

int main(void)
{
    int m[3][3] = { { 1, 2, 3 }, { 4, 5, 6 }, { 7, 8, 9 } };
    int n = 0, k = 0;

    printf("%d %d\\n", find(m, 6), find(m, 10));
    goto middle;                        /* into a loop body */
    while (n < 5) {
        printf("top %d\\n", n);
middle:
        n += 2;
        printf("n %d\\n", n);
    }
    if (n < 0) {
inside:
        printf("inside if\\n");
        k++;
    } else if (k == 0) {
        goto inside;
    }
again:
    {
        int local = k * 10;             /* declared again on every pass */

        printf("local %d\\n", local);
        if (++k < 4) {
            goto again;
        }
    }
    for (int pass = 0; pass < 2; pass++) {
        int p = 7;
back:
        if (p-- > 5) {
            goto back;
        }
        printf("p %d\\n", p);
    }
    n = 0;
retry: ;
    int value = n;
    if (++n < 20000) {
        goto retry;                     /* must not use up the stack */
    }
    printf("value %d\\n", value);
    return 0;
}
` },
{ name: 'vm2-setjmp', code: `#include <stdio.h>
#include <stdlib.h>
#include <setjmp.h>

static jmp_buf env, outer;
static int depth;

static void dive(int n)
{
    int local[4] = { n, n, n, n };

    if (n == 0) {
        longjmp(env, depth);
    }
    dive(n - 1);
    printf("never %d\\n", local[0]);
}

static int compare(const void *a, const void *b)
{
    int x = *(const int *)a, y = *(const int *)b;

    if (x < 0 || y < 0) {
        longjmp(env, 5);
    }
    return (x > y) - (x < y);
}

static int parse(const char *s)
{
    jmp_buf saved;
    int r = setjmp(saved);

    if (r != 0) {
        return -r;
    }
    if (*s == '\\0') {
        longjmp(saved, 3);
    }
    return *s - '0';
}

int main(void)
{
    volatile int i = 0;
    int r;

    switch (setjmp(env)) {
    case 0: printf("first\\n"); break;
    case 1: printf("one\\n"); break;
    default: printf("more\\n"); break;
    }
    i++;
    if (i < 4) {
        depth = (i == 1) ? 0 : i;       /* 0 becomes 1 */
        dive(3);
    }
    r = setjmp(env);
    printf("r = %d\\n", r);
    if (r < 3) {
        depth = r + 1;
        dive(2);
    }
    for (int k = 0; k < 3; k++) {
        volatile int x = k * 10;

        if (setjmp(env) == 0) {
            x += 1;
            depth = 1;
            dive(1);
        } else {
            printf("k = %d, x = %d\\n", k, x);
        }
    }
    {
        int a[] = { 3, -1, 2 };

        if (setjmp(env) == 0) {
            qsort(a, 3, sizeof a[0], compare);
            printf("sorted\\n");
        } else {
            printf("bad data\\n");
        }
    }
    printf("%d %d\\n", parse("7"), parse(""));
    for (volatile int k = 0; k < 3000; k++) {       /* the stack does not grow */
        if (!setjmp(outer)) {
            int big[50] = { 0 };

            longjmp(outer, big[0] + 1);
        }
    }
    printf("end\\n");
    return 0;
}
` },
{ name: 'vm2-longjmp-dead', expectError: 'runtime', code: `#include <setjmp.h>

static jmp_buf env;

static void mark(void)
{
    if (setjmp(env)) {
        return;
    }
}

int main(void)
{
    mark();
    longjmp(env, 1);
}
` },
{ name: 'vm2-signal', code: `#include <stdio.h>
#include <stdlib.h>
#include <signal.h>

static volatile sig_atomic_t last;

static void on_signal(int sig)
{
    last = sig;
}

static void bye(void)
{
    printf("atexit\\n");
}

int main(void)
{
    atexit(bye);
    printf("%d\\n", signal(SIGINT, on_signal) == SIG_DFL);
    printf("%d %d\\n", raise(SIGINT), 1);
    printf("%d", last == SIGINT);
    putchar(10);
    printf("%d\\n", signal(SIGINT, SIG_IGN) == SIG_DFL);     /* reset before the call */
    printf("%d\\n", raise(SIGINT));
    printf("%d\\n", signal(99, on_signal) == SIG_ERR);
    printf("%d\\n", raise(99));
    return 0;
}
` },
{ name: 'vm2-signal-abort', std: 'c11', expect: 'caught 1' + String.fromCharCode(10), code: `#include <stdio.h>
#include <stdlib.h>
#include <signal.h>

static void on_abort(int sig)
{
    printf("caught %d\\n", sig == SIGABRT);
    fflush(stdout);
}

int main(void)
{
    signal(SIGABRT, on_abort);
    abort();
}
` },
{ name: 'vm2-raise-default', code: `#include <stdio.h>
#include <signal.h>

int main(void)
{
    printf("before\\n");
    fflush(stdout);
    raise(SIGTERM);
    printf("after\\n");
    return 0;
}
` },
{ name: 'vm2-line', code: `#include <stdio.h>
#include <assert.h>

#define HERE __FILE__, __LINE__

int main(void)
{
    printf("%s %d\\n", HERE);
#line 100
    printf("%s %d\\n", HERE);
#line 50 "origin.c"
    printf("%s %d\\n", HERE);

    printf("%s %d\\n", HERE);
#define NEXT 7
#line NEXT
    printf("%s %d\\n", HERE);
    return 0;
}
` },
{ name: 'vm2-range-init', code: `#include <stdio.h>

int main(void)
{
    int a[10] = { [0 ... 4] = 4, 5, [7 ... 8] = 7 };
    int b[] = { [2 ... 5] = 1 };
    struct { int x, y; } p[4] = { [1 ... 2] = { 3, 4 } };
    char map[128] = { ['a' ... 'z'] = 1, ['0' ... '9'] = 2 };

    for (int i = 0; i < 10; i++) {
        printf("%d ", a[i]);
    }
    printf("\\n%u %d %d\\n", (unsigned)(sizeof b / sizeof b[0]), b[1], b[5]);
    printf("%d %d %d %d\\n", p[0].x, p[1].x, p[2].y, p[3].y);
    printf("%d %d %d %d\\n", map['a'], map['q'], map['5'], map[' ']);
    return 0;
}
` },
{ name: 'vm2-wide', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>
#include <wctype.h>

int main(void)
{
    wchar_t w[] = L"abc" L"\\x64" "e";
    wchar_t copy[20];
    char b[20];
    const wchar_t *p = L"find the word";
    wchar_t *end;

    printf("%u %u\\n", (unsigned)sizeof w, (unsigned)sizeof(wchar_t));
    printf("%u %d %d\\n", (unsigned)wcslen(w), wcscmp(w, L"abd") < 0, wcsncmp(w, L"abX", 2));
    wcscpy(copy, w);
    wcscat(copy, L"--");
    wcsncat(copy, L"123456", 3);
    printf("%ls|%8ls|%-8ls|%.2ls|%lc|\\n", copy, L"hi", L"hi", L"hello", (wint_t)L'x');
    printf("%d %d %d\\n", (int)(wcschr(p, L't') - p), (int)(wcsrchr(p, L'd') - p), (int)(wcsstr(p, L"word") - p));
    printf("%d\\n", wcsstr(p, L"none") == NULL);
    printf("%d %d %c %c\\n", iswalpha(L'a') != 0, iswdigit(L'a') != 0, towupper(L'q'), towlower(L'Q'));
    printf("%u %s\\n", (unsigned)wcstombs(b, w, sizeof b), b);
    printf("%u %ls\\n", (unsigned)mbstowcs(copy, "hello", 20), copy);
    printf("%ld", wcstol(L"42 apples", &end, 10));
    printf(" [%ls]" "|", end);
    putchar(10);
    printf("%g\\n", wcstod(L"2.5", NULL));
    wmemset(copy, L'z', 3);
    printf("%ls %d\\n", copy, wmemcmp(copy, L"zzz", 3));
    printf("%u %u\\n", (unsigned)wcslen(L"при"), (unsigned)L'Ж');
    printf("%d %d\\n", L'A', (int)L"B"[0]);
    printf("%d %d\\n", mblen("a", 1), mbtowc(copy, "q", 1));
    return 0;
}
` },
{ name: 'vm2-wprintf', std: 'c11', expect: 'wide 5 wide|  wide|c' + String.fromCharCode(10), code: `#include <wchar.h>

int main(void)
{
    wchar_t w[] = L"wide";

    wprintf(L"%ls %d %s|%6s|%c\\n", w, 5, w, w, L'c');
    return 0;
}
` },
{ name: 'vm2-math', code: `#include <stdio.h>
#include <math.h>
#include <errno.h>

#define SHOW(x) (errno = 0, r = (x), printf("%-18s %d %.12g\\n", #x, errno, r))

int main(void)
{
    volatile double z = 0.0, one = 1.0, two = 2.0, half = 0.5, m1 = -1.0, big = 1000.0, n = NAN;
    double r;

    printf("%d %d %d\\n", signbit(m1) != 0, signbit(z) != 0, signbit(-z) != 0);
    printf("%d %d %d %d\\n", fpclassify(one) == FP_NORMAL, fpclassify(z) == FP_ZERO, fpclassify(one / z) == FP_INFINITE, fpclassify(n) == FP_NAN);
    printf("%d %d %d %d\\n", isnormal(one) != 0, isgreater(two, one) != 0, isless(two, n) != 0, isunordered(two, n) != 0);
    SHOW(sqrt(m1));
    SHOW(log(m1));
    SHOW(log(z));
    SHOW(exp(big));
    SHOW(pow(m1, half));
    SHOW(acos(two));
    SHOW(fmod(two, z));
    SHOW(fmin(n, two));
    SHOW(fmax(n, two));
    SHOW(rint(2.5 * one));
    SHOW(rint(3.5 * one));
    SHOW(nearbyint(-2.5 * one));
    SHOW(remainder(5 * one, 3));
    SHOW(remainder(7 * one, 2));
    SHOW(fma(two, 3, 4));
    SHOW(copysign(two, -z));
    SHOW(nextafter(one, 2) - 1);
    SHOW(fdim(5 * one, two));
    SHOW(fdim(one, two));
    SHOW(erf(half));
    SHOW(erf(2.5 * one));
    SHOW(erfc(3 * one));
    SHOW(erfc(m1));
    SHOW(tgamma(5 * one));
    SHOW(tgamma(5.5 * one));
    SHOW(lgamma(10 * one));
    SHOW(lgamma(100.5 * one));
    SHOW(asinh(two));
    SHOW(acosh(two));
    SHOW(atanh(half));
    SHOW(expm1(1e-10 * one));
    SHOW(log1p(1e-10 * one));
    SHOW(logb(10 * one));
    SHOW(scalbn(1.5 * one, 4));
    SHOW(ldexp(one, -3));
    SHOW(cbrt(-27 * one));
    printf("%d %d\\n", ilogb(10 * one), ilogb(0.3 * one));
    printf("%ld %ld %ld\\n", lrint(2.5 * one), lround(2.5 * one), lround(-2.5 * one));
    printf("%d\\n", (int)llround(1e6 * one));
    printf("%.6f %.6f %.6f\\n", (double)sqrtf(2.0f), (double)powf(2.0f, 0.5f), (double)fmodf(7.5f, 2.0f));
    printf("%.10f %.10f\\n", (double)sqrtl(2.0L), (double)fabsl(-1.5L));
    printf("%a %a %a %.2a\\n", 1.5, 255.0, -0.1, 3.14159);
    return 0;
}
` },
{ name: 'vm2-stdlib', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <locale.h>
#include <float.h>
#include <limits.h>

int main(void)
{
    div_t d = div(17, 5), e = div(-17, 5);
    ldiv_t l = ldiv(100L, 7L);
    char buf[40] = "", *end;
    FILE *f;

    printf("%d %d %d %d\\n", d.quot, d.rem, e.quot, e.rem);
    printf("%ld %ld %d\\n", l.quot, l.rem, div(9, 4).quot + div(9, 4).rem);
    for (int i = 0; i < 3000; i++) {
        d = div(i, 7);
    }
    printf("%d %d\\n", d.quot, d.rem);
    printf("%g", (double)strtof("1.5x", &end));
    printf(" [%s]\\n", end);
    errno = 0;
    printf("%d", strtod("1e999", NULL) > 1e308);
    printf(" %d\\n", errno == ERANGE);
    printf("%d\\n", strtoull("18446744073709551615", NULL, 10) == ULLONG_MAX);
    printf("%d %d %s\\n", strcoll("a", "b") < 0, (int)strxfrm(buf, "abc", sizeof buf), buf);
    printf("%s %s|\\n", setlocale(LC_ALL, NULL), localeconv()->decimal_point);
    printf("%d %d %d\\n", DBL_MAX_10_EXP, FLT_MAX_EXP, MB_LEN_MAX);
    f = tmpfile();
    if (f != NULL) {
        char line[20] = "";

        fputs("temporary", f);
        rewind(f);
        printf("%s\\n", fgets(line, sizeof line, f) != NULL ? line : "?");
        fclose(f);
    }
    return 0;
}
` },
{ name: 'vm2-time', code: `#include <stdio.h>
#include <time.h>

int main(void)
{
    struct tm t = { .tm_year = 126, .tm_mon = 10, .tm_mday = 32, .tm_hour = 13, .tm_min = 5, .tm_isdst = -1 };
    char b[100];
    time_t day = 86400, x = mktime(&t);
    const char *formats[] = { "%Y-%m-%d %H:%M:%S", "%a %A %b %B", "%I %p %j %U %W %w %y", "%x %X", "%c", "100%%" };

    printf("%d %d.%d %d %d\\n", x != (time_t)-1, t.tm_mday, t.tm_mon + 1, t.tm_wday, t.tm_yday);
    printf("%s", asctime(&t));
    for (unsigned i = 0; i < sizeof formats / sizeof formats[0]; i++) {
        unsigned n = (unsigned)strftime(b, sizeof b, formats[i], &t);

        printf("%u %s\\n", n, b);
    }
    printf("%u\\n", (unsigned)strftime(b, 5, "%Y-%m", &t));
    printf("%d %d %d\\n", gmtime(&day)->tm_year, gmtime(&day)->tm_mday, gmtime(&day)->tm_wday);
    t = (struct tm){ .tm_year = 124, .tm_mon = 1, .tm_mday = 29 };
    mktime(&t);
    strftime(b, sizeof b, "%j %A", &t);
    printf("%s\\n", b);
    return 0;
}
` },
];
