/* Учебная виртуальная машина Си (CVM) — часть 4: стандартная библиотека и API запуска. */
'use strict';
(function (root) {
  const C = root.CVM;
  const { CError, T, unq, isInt, isFloat, isPtr, intOf } = C;
  const tn = C.typeName;

  /* ===================================================== заголовки */
  const H = {};
  H['stddef.h'] = `
typedef unsigned int size_t;
typedef int ptrdiff_t;
typedef unsigned short wchar_t;
#define NULL ((void*)0)
#define offsetof(type, member) __builtin_offsetof(type, member)
`;
  H['stdio.h'] = `
typedef unsigned int size_t;
typedef struct _CVM_FILE FILE;
typedef long long fpos_t;
extern FILE *stdin;
extern FILE *stdout;
extern FILE *stderr;
#define NULL ((void*)0)
#define EOF (-1)
#define BUFSIZ 512
#define FILENAME_MAX 260
#define L_tmpnam 22
#define TMP_MAX 32767
#define FOPEN_MAX 20
#define _IOFBF 0
#define _IOLBF 64
#define _IONBF 4
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2
typedef char *__cvm_va_list;
int printf(const char *format, ...);
int vprintf(const char *format, __cvm_va_list ap);
int vfprintf(FILE *stream, const char *format, __cvm_va_list ap);
int vsprintf(char *s, const char *format, __cvm_va_list ap);
int vsnprintf(char *s, size_t n, const char *format, __cvm_va_list ap);
int fprintf(FILE *stream, const char *format, ...);
int sprintf(char *s, const char *format, ...);
int snprintf(char *s, size_t n, const char *format, ...);
int scanf(const char *format, ...);
int sscanf(const char *s, const char *format, ...);
int fscanf(FILE *stream, const char *format, ...);
int putchar(int c);
int getchar(void);
int puts(const char *s);
int fputs(const char *s, FILE *stream);
char *fgets(char *s, int n, FILE *stream);
int fputc(int c, FILE *stream);
int putc(int c, FILE *stream);
int fgetc(FILE *stream);
int getc(FILE *stream);
int ungetc(int c, FILE *stream);
FILE *fopen(const char *filename, const char *mode);
int fclose(FILE *stream);
int fflush(FILE *stream);
int feof(FILE *stream);
int ferror(FILE *stream);
void clearerr(FILE *stream);
void perror(const char *s);
size_t fread(void *ptr, size_t size, size_t nmemb, FILE *stream);
size_t fwrite(const void *ptr, size_t size, size_t nmemb, FILE *stream);
int fseek(FILE *stream, long offset, int whence);
long ftell(FILE *stream);
void rewind(FILE *stream);
int fgetpos(FILE *stream, fpos_t *pos);
int fsetpos(FILE *stream, const fpos_t *pos);
int setvbuf(FILE *stream, char *buf, int mode, size_t size);
void setbuf(FILE *stream, char *buf);
int remove(const char *filename);
int rename(const char *oldname, const char *newname);
FILE *tmpfile(void);
char *tmpnam(char *s);
`;
  H['stdlib.h'] = `
typedef unsigned int size_t;
#define NULL ((void*)0)
#define EXIT_SUCCESS 0
#define EXIT_FAILURE 1
#define RAND_MAX 32767
#define MB_CUR_MAX 1
typedef unsigned short wchar_t;
typedef struct { int quot; int rem; } div_t;
typedef struct { long quot; long rem; } ldiv_t;
typedef struct { long long quot; long long rem; } lldiv_t;
void *malloc(size_t size);
void *calloc(size_t nmemb, size_t size);
void *realloc(void *ptr, size_t size);
void free(void *ptr);
void exit(int status);
void abort(void);
int abs(int j);
long labs(long j);
long long llabs(long long j);
div_t div(int numer, int denom);
ldiv_t ldiv(long numer, long denom);
lldiv_t lldiv(long long numer, long long denom);
float strtof(const char *s, char **endptr);
long double strtold(const char *s, char **endptr);
unsigned long long strtoull(const char *s, char **endptr, int base);
int mblen(const char *s, size_t n);
int mbtowc(wchar_t *pwc, const char *s, size_t n);
int wctomb(char *s, wchar_t wc);
size_t mbstowcs(wchar_t *dst, const char *src, size_t n);
size_t wcstombs(char *dst, const wchar_t *src, size_t n);
int atoi(const char *s);
long atol(const char *s);
long long atoll(const char *s);
double atof(const char *s);
long strtol(const char *s, char **endptr, int base);
unsigned long strtoul(const char *s, char **endptr, int base);
long long strtoll(const char *s, char **endptr, int base);
double strtod(const char *s, char **endptr);
int rand(void);
void srand(unsigned int seed);
void qsort(void *base, size_t nmemb, size_t size, int (*compar)(const void *, const void *));
void *bsearch(const void *key, const void *base, size_t nmemb, size_t size, int (*compar)(const void *, const void *));
int system(const char *command);
int atexit(void (*func)(void));
void _Exit(int status);
char *getenv(const char *name);
`;
  H['string.h'] = `
typedef unsigned int size_t;
#define NULL ((void*)0)
size_t strlen(const char *s);
char *strcpy(char *dst, const char *src);
char *strncpy(char *dst, const char *src, size_t n);
char *strcat(char *dst, const char *src);
char *strncat(char *dst, const char *src, size_t n);
int strcmp(const char *a, const char *b);
int strncmp(const char *a, const char *b, size_t n);
char *strchr(const char *s, int c);
char *strrchr(const char *s, int c);
char *strstr(const char *haystack, const char *needle);
size_t strspn(const char *s, const char *accept);
size_t strcspn(const char *s, const char *reject);
char *strpbrk(const char *s, const char *accept);
char *strtok(char *s, const char *delim);
void *memset(void *s, int c, size_t n);
void *memcpy(void *dst, const void *src, size_t n);
void *memmove(void *dst, const void *src, size_t n);
int memcmp(const void *a, const void *b, size_t n);
void *memchr(const void *s, int c, size_t n);
char *strerror(int errnum);
int strcoll(const char *a, const char *b);
size_t strxfrm(char *dst, const char *src, size_t n);
size_t strnlen(const char *s, size_t n);
void *memccpy(void *dst, const void *src, int c, size_t n);
char *strdup(const char *s);
`;
  H['ctype.h'] = `
int isalpha(int c); int isdigit(int c); int isalnum(int c); int isspace(int c);
int isupper(int c); int islower(int c); int ispunct(int c); int isxdigit(int c);
int iscntrl(int c); int isprint(int c); int isgraph(int c); int isblank(int c);
int toupper(int c); int tolower(int c);
`;
  /* Функции math.h с окончаниями f и l: sqrtf, sqrtl и так далее. Числа справа — сколько у функции аргументов. */
  const MATH_VARIANTS = { sqrt: 1, cbrt: 1, fabs: 1, floor: 1, ceil: 1, trunc: 1, round: 1, rint: 1, nearbyint: 1, sin: 1, cos: 1, tan: 1,
    asin: 1, acos: 1, atan: 1, sinh: 1, cosh: 1, tanh: 1, asinh: 1, acosh: 1, atanh: 1, exp: 1, exp2: 1, expm1: 1, log: 1, log10: 1,
    log2: 1, log1p: 1, logb: 1, erf: 1, erfc: 1, tgamma: 1, lgamma: 1, pow: 2, atan2: 2, fmod: 2, remainder: 2, hypot: 2, fmin: 2,
    fmax: 2, fdim: 2, copysign: 2, nextafter: 2, fma: 3 };
  const MATH_FL = Object.entries(MATH_VARIANTS).map(([name, n]) => [['f', 'float'], ['l', 'long double']].map(([suffix, type]) =>
    `${type} ${name}${suffix}(${['x', 'y', 'z'].slice(0, n).map(p => type + ' ' + p).join(', ')});`).join(' ')).join('\n')
    + '\nlong lroundf(float x); long lroundl(long double x); float ldexpf(float x, int e); long double ldexpl(long double x, int e);';
  H['math.h'] = `
#define HUGE_VAL (1.0/0.0)
#define INFINITY (1.0f/0.0f)
#define NAN (0.0f/0.0f)
#define HUGE_VALF INFINITY
#define FP_NAN 0x0100
#define FP_NORMAL 0x0400
#define FP_INFINITE 0x0500
#define FP_ZERO 0x4000
#define FP_SUBNORMAL 0x4400
#define FP_ILOGB0 (-2147483647-1)
#define FP_ILOGBNAN (-2147483647-1)
int __cvm_fpclassify(double x, unsigned int size);
#define fpclassify(x) __cvm_fpclassify((x), sizeof(x))
#define isnormal(x) (fpclassify(x) == FP_NORMAL)
#define isunordered(x, y) (isnan(x) || isnan(y))
#define isgreater(x, y) (!isunordered(x, y) && (x) > (y))
#define isgreaterequal(x, y) (!isunordered(x, y) && (x) >= (y))
#define isless(x, y) (!isunordered(x, y) && (x) < (y))
#define islessequal(x, y) (!isunordered(x, y) && (x) <= (y))
#define islessgreater(x, y) (!isunordered(x, y) && (x) != (y))
int signbit(double x);
double remainder(double x, double y); double fma(double x, double y, double z); double fdim(double x, double y);
double copysign(double x, double y); double nextafter(double x, double y); double nan(const char *tag);
double logb(double x); int ilogb(double x); double scalbn(double x, int n); double expm1(double x); double log1p(double x);
double asinh(double x); double acosh(double x); double atanh(double x);
double erf(double x); double erfc(double x); double tgamma(double x); double lgamma(double x);
double rint(double x); double nearbyint(double x); long lrint(double x); long long llrint(double x); long long llround(double x);
${MATH_FL}
double sqrt(double x); double cbrt(double x); double pow(double x, double y); double fabs(double x);
double floor(double x); double ceil(double x); double round(double x); double trunc(double x);
double sin(double x); double cos(double x); double tan(double x);
double asin(double x); double acos(double x); double atan(double x); double atan2(double y, double x);
double sinh(double x); double cosh(double x); double tanh(double x);
double exp(double x); double exp2(double x); double log(double x); double log10(double x); double log2(double x);
double fmod(double x, double y); double hypot(double x, double y); double fmin(double x, double y); double fmax(double x, double y);
double modf(double x, double *iptr); double ldexp(double x, int e); double frexp(double x, int *e);
long lround(double x);
int isnan(double x); int isinf(double x); int isfinite(double x);
`;
  H['limits.h'] = `
#define CHAR_BIT 8
#define MB_LEN_MAX 2
#define SCHAR_MIN (-128)
#define SCHAR_MAX 127
#define UCHAR_MAX 255
#define CHAR_MIN (-128)
#define CHAR_MAX 127
#define SHRT_MIN (-32768)
#define SHRT_MAX 32767
#define USHRT_MAX 65535
#define INT_MIN (-2147483647-1)
#define INT_MAX 2147483647
#define UINT_MAX 4294967295U
#define LONG_MIN (-2147483647L-1)
#define LONG_MAX 2147483647L
#define ULONG_MAX 4294967295UL
#define LLONG_MIN (-9223372036854775807LL-1)
#define LLONG_MAX 9223372036854775807LL
#define ULLONG_MAX 18446744073709551615ULL
`;
  H['float.h'] = `
#define FLT_RADIX 2
#define FLT_DIG 6
#define DBL_DIG 15
#define FLT_MANT_DIG 24
#define DBL_MANT_DIG 53
#define FLT_EPSILON 1.19209290e-7F
#define DBL_EPSILON 2.2204460492503131e-16
#define FLT_MIN 1.17549435e-38F
#define DBL_MIN 2.2250738585072014e-308
#define FLT_TRUE_MIN 1.40129846e-45F
#define DBL_TRUE_MIN 4.9406564584124654e-324
#define FLT_MAX 3.40282347e+38F
#define DBL_MAX 1.7976931348623157e+308
#define FLT_MIN_EXP (-125)
#define FLT_MAX_EXP 128
#define DBL_MIN_EXP (-1021)
#define DBL_MAX_EXP 1024
#define FLT_MIN_10_EXP (-37)
#define FLT_MAX_10_EXP 38
#define DBL_MIN_10_EXP (-307)
#define DBL_MAX_10_EXP 308
#define LDBL_DIG 18
#define LDBL_MANT_DIG 64
#define DECIMAL_DIG 21
#define FLT_DECIMAL_DIG 9
#define DBL_DECIMAL_DIG 17
#define FLT_EVAL_METHOD 2
`;
  H['stdbool.h'] = `
#define bool _Bool
#define true 1
#define false 0
#define __bool_true_false_are_defined 1
`;
  H['stdint.h'] = `
typedef signed char int8_t; typedef unsigned char uint8_t;
typedef short int16_t; typedef unsigned short uint16_t;
typedef int int32_t; typedef unsigned int uint32_t;
typedef long long int64_t; typedef unsigned long long uint64_t;
typedef signed char int_least8_t; typedef unsigned char uint_least8_t;
typedef short int_least16_t; typedef unsigned short uint_least16_t;
typedef int int_least32_t; typedef unsigned int uint_least32_t;
typedef long long int_least64_t; typedef unsigned long long uint_least64_t;
typedef signed char int_fast8_t; typedef unsigned char uint_fast8_t;
typedef short int_fast16_t; typedef unsigned short uint_fast16_t;
typedef int int_fast32_t; typedef unsigned int uint_fast32_t;
typedef long long int_fast64_t; typedef unsigned long long uint_fast64_t;
typedef int intptr_t; typedef unsigned int uintptr_t;
typedef long long intmax_t; typedef unsigned long long uintmax_t;
#define INT8_MIN (-128)
#define INT8_MAX 127
#define UINT8_MAX 255
#define INT16_MIN (-32768)
#define INT16_MAX 32767
#define UINT16_MAX 65535
#define INT32_MIN (-2147483647-1)
#define INT32_MAX 2147483647
#define UINT32_MAX 4294967295U
#define INT64_MIN (-9223372036854775807LL-1)
#define INT64_MAX 9223372036854775807LL
#define UINT64_MAX 18446744073709551615ULL
#define SIZE_MAX 4294967295U
#define PTRDIFF_MIN INT32_MIN
#define PTRDIFF_MAX INT32_MAX
#define INTPTR_MIN INT32_MIN
#define INTPTR_MAX INT32_MAX
#define UINTPTR_MAX UINT32_MAX
#define INTMAX_MIN INT64_MIN
#define INTMAX_MAX INT64_MAX
#define UINTMAX_MAX UINT64_MAX
#define WCHAR_MIN 0
#define WCHAR_MAX 65535
#define INTMAX_C(x) (x ## LL)
#define UINTMAX_C(x) (x ## ULL)
#define INT8_C(x) (x)
#define UINT8_C(x) (x)
#define INT16_C(x) (x)
#define UINT16_C(x) (x)
#define INT32_C(x) (x)
#define UINT32_C(x) (x ## U)
#define INT64_C(x) (x ## LL)
#define UINT64_C(x) (x ## ULL)
`;
  H['inttypes.h'] = `
#include <stdint.h>
#define PRId8 "d"
#define PRId16 "d"
#define PRId32 "d"
#define PRId64 "lld"
#define PRIi32 "i"
#define PRIi64 "lli"
#define PRIu8 "u"
#define PRIu16 "u"
#define PRIu32 "u"
#define PRIu64 "llu"
#define PRIx8 "x"
#define PRIx16 "x"
#define PRIx32 "x"
#define PRIx64 "llx"
#define PRIX8 "X"
#define PRIX16 "X"
#define PRIX32 "X"
#define PRIX64 "llX"
#define SCNd32 "d"
#define SCNd64 "lld"
#define SCNu32 "u"
#define SCNu64 "llu"
`;
  H['time.h'] = `
typedef long time_t;
typedef long clock_t;
typedef unsigned int size_t;
#define NULL ((void*)0)
#define CLOCKS_PER_SEC 1000
struct tm { int tm_sec; int tm_min; int tm_hour; int tm_mday; int tm_mon; int tm_year; int tm_wday; int tm_yday; int tm_isdst; };
time_t time(time_t *t);
clock_t clock(void);
double difftime(time_t a, time_t b);
struct tm *localtime(const time_t *t);
struct tm *gmtime(const time_t *t);
time_t mktime(struct tm *t);
char *asctime(const struct tm *t);
char *ctime(const time_t *t);
size_t strftime(char *s, size_t max, const char *format, const struct tm *t);
`;
  H['assert.h'] = `
void __cvm_assert(const char *expr, const char *file, int line);
#ifdef NDEBUG
#define assert(e) ((void)0)
#else
#define assert(e) ((e) ? (void)0 : __cvm_assert(#e, __FILE__, __LINE__))
#endif
`;
  H['errno.h'] = `
extern int errno;
#define EDOM 33
#define ERANGE 34
#define EINVAL 22
#define ENOENT 2
#define EBADF 9
#define EACCES 13
#define EEXIST 17
#define EPERM 1
#define EINTR 4
#define EIO 5
#define ENOMEM 12
#define ENOTDIR 20
#define EISDIR 21
#define EMFILE 24
#define ENOSPC 28
#define EILSEQ 42
`;
  H['locale.h'] = `
#define LC_ALL 0
#define LC_COLLATE 1
#define LC_CTYPE 2
#define LC_MONETARY 3
#define LC_NUMERIC 4
#define LC_TIME 5
#define NULL ((void*)0)
char *setlocale(int category, const char *locale);
struct lconv { char *decimal_point; char *thousands_sep; char *grouping; char *int_curr_symbol; char *currency_symbol;
    char *mon_decimal_point; char *mon_thousands_sep; char *mon_grouping; char *positive_sign; char *negative_sign;
    char int_frac_digits; char frac_digits; char p_cs_precedes; char p_sep_by_space; char n_cs_precedes;
    char n_sep_by_space; char p_sign_posn; char n_sign_posn; };
struct lconv *localeconv(void);
`;
  H['setjmp.h'] = `
typedef int jmp_buf[16];
int setjmp(jmp_buf env);
_Noreturn void longjmp(jmp_buf env, int val);
`;
  H['signal.h'] = `
typedef int sig_atomic_t;
typedef void (*__cvm_handler)(int);
#define SIGINT 2
#define SIGILL 4
#define SIGFPE 8
#define SIGSEGV 11
#define SIGTERM 15
#define SIGABRT 22
#define SIG_DFL ((__cvm_handler)0)
#define SIG_IGN ((__cvm_handler)1)
#define SIG_ERR ((__cvm_handler)-1)
__cvm_handler signal(int sig, __cvm_handler handler);
int raise(int sig);
`;
  H['wctype.h'] = `
typedef unsigned short wchar_t;
typedef unsigned short wint_t;
typedef unsigned short wctype_t;
#define WEOF ((wint_t)0xFFFF)
int iswalpha(wint_t c); int iswdigit(wint_t c); int iswalnum(wint_t c); int iswspace(wint_t c); int iswupper(wint_t c);
int iswlower(wint_t c); int iswpunct(wint_t c); int iswxdigit(wint_t c); int iswcntrl(wint_t c); int iswprint(wint_t c); int iswgraph(wint_t c);
wint_t towupper(wint_t c); wint_t towlower(wint_t c);
`;
  H['wchar.h'] = `
#include <wctype.h>
typedef unsigned int size_t;
#define NULL ((void*)0)
#define WCHAR_MIN 0
#define WCHAR_MAX 65535
size_t wcslen(const wchar_t *s);
wchar_t *wcscpy(wchar_t *dst, const wchar_t *src);
wchar_t *wcsncpy(wchar_t *dst, const wchar_t *src, size_t n);
wchar_t *wcscat(wchar_t *dst, const wchar_t *src);
wchar_t *wcsncat(wchar_t *dst, const wchar_t *src, size_t n);
int wcscmp(const wchar_t *a, const wchar_t *b);
int wcsncmp(const wchar_t *a, const wchar_t *b, size_t n);
int wcscoll(const wchar_t *a, const wchar_t *b);
wchar_t *wcschr(const wchar_t *s, wchar_t c);
wchar_t *wcsrchr(const wchar_t *s, wchar_t c);
wchar_t *wcsstr(const wchar_t *s, const wchar_t *what);
wchar_t *wmemcpy(wchar_t *dst, const wchar_t *src, size_t n);
wchar_t *wmemmove(wchar_t *dst, const wchar_t *src, size_t n);
wchar_t *wmemset(wchar_t *s, wchar_t c, size_t n);
int wmemcmp(const wchar_t *a, const wchar_t *b, size_t n);
long wcstol(const wchar_t *s, wchar_t **endptr, int base);
unsigned long wcstoul(const wchar_t *s, wchar_t **endptr, int base);
double wcstod(const wchar_t *s, wchar_t **endptr);
int wprintf(const wchar_t *format, ...);
wint_t putwchar(wchar_t c);
`;
  H['stdarg.h'] = `
typedef char *va_list;
char *__cvm_va_start(void);
#define __cvm_slot(t) ((sizeof(t) + 3) & ~3u)
#define va_start(ap, last) ((ap) = __cvm_va_start())
#define va_arg(ap, t) (*(t *)(((ap) += __cvm_slot(t)) - __cvm_slot(t)))
#define va_end(ap) ((void)0)
#define va_copy(dest, src) ((dest) = (src))
`;
  /* ---- a POSIX subset for K&R chapter 8 (the files live in the virtual file system) ---- */
  H['sys/types.h'] = `
typedef int ssize_t;
typedef long off_t;
typedef unsigned short mode_t;
typedef unsigned int size_t;
typedef unsigned short ino_t;
`;
  H['unistd.h'] = `
#include <sys/types.h>
#define STDIN_FILENO 0
#define STDOUT_FILENO 1
#define STDERR_FILENO 2
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2
#define NULL ((void*)0)
int read(int fd, void *buf, unsigned int n);
int write(int fd, const void *buf, unsigned int n);
int close(int fd);
long lseek(int fd, long offset, int whence);
int unlink(const char *path);
int getpid(void);
unsigned int sleep(unsigned int seconds);
int usleep(unsigned int microseconds);
`;
  H['fcntl.h'] = `
#include <sys/types.h>
#define O_RDONLY 0
#define O_WRONLY 1
#define O_RDWR 2
#define O_ACCMODE 3
#define O_APPEND 0x0008
#define O_CREAT 0x0100
#define O_TRUNC 0x0200
#define O_EXCL 0x0400
#define O_BINARY 0x8000
int open(const char *path, int oflag, ...);
int creat(const char *path, int mode);
`;
  H['sys/stat.h'] = `
#include <sys/types.h>
struct stat {
    unsigned int st_dev;
    unsigned short st_ino;
    unsigned short st_mode;
    short st_nlink;
    short st_uid;
    short st_gid;
    unsigned int st_rdev;
    long st_size;
    long st_atime;
    long st_mtime;
    long st_ctime;
};
#define S_IFMT  0xF000
#define S_IFDIR 0x4000
#define S_IFREG 0x8000
#define S_ISDIR(m) (((m) & S_IFMT) == S_IFDIR)
#define S_ISREG(m) (((m) & S_IFMT) == S_IFREG)
int stat(const char *path, struct stat *buf);
int fstat(int fd, struct stat *buf);
`;
  H['dirent.h'] = `
#include <sys/types.h>
struct dirent {
    long d_ino;
    unsigned short d_reclen;
    unsigned short d_namlen;
    char d_name[260];
};
typedef struct __cvm_DIR DIR;
DIR *opendir(const char *name);
struct dirent *readdir(DIR *dir);
int closedir(DIR *dir);
void rewinddir(DIR *dir);
`;
  H['io.h'] = `#include <unistd.h>\n#include <fcntl.h>\n`;
  H['windows.h'] = `
typedef int BOOL;
typedef unsigned int UINT;
typedef unsigned long DWORD;
#define CP_UTF8 65001
BOOL SetConsoleOutputCP(UINT cp);
BOOL SetConsoleCP(UINT cp);
void Sleep(DWORD ms);
`;
  H['iso646.h'] = `
#define and &&
#define and_eq &=
#define bitand &
#define bitor |
#define compl ~
#define not !
#define not_eq !=
#define or ||
#define or_eq |=
#define xor ^
#define xor_eq ^=
`;
  H['stdnoreturn.h'] = `#define noreturn _Noreturn\n`;
  // C23: сложение, вычитание и умножение с проверкой переполнения.
  H['stdckdint.h'] = `#define ckd_add(r, a, b) __builtin_add_overflow((a), (b), (r))\n#define ckd_sub(r, a, b) __builtin_sub_overflow((a), (b), (r))\n#define ckd_mul(r, a, b) __builtin_mul_overflow((a), (b), (r))\n`;
  H['stdalign.h'] = `#define alignof _Alignof\n#define alignas _Alignas\n`;

  const headers = {};
  for (const k in H) headers[k] = { text: H[k] };

  // Какое имя в каком заголовке — для подсказок «подключите #include <…>».
  const FUNC_HEADER = new Map(), MACRO_HEADER = new Map();
  const PREFERRED = ['stdio.h', 'stdlib.h', 'string.h', 'math.h', 'ctype.h', 'limits.h', 'stdint.h', 'stdbool.h', 'float.h', 'time.h', 'assert.h', 'stddef.h'];
  for (const h of PREFERRED.concat(Object.keys(H))) {
    const txt = H[h].split(String.fromCharCode(10)).filter(l => !l.startsWith('#')).join(String.fromCharCode(10));
    for (const m of txt.matchAll(/([A-Za-z_]\w*)\s*\([^;{]*\)\s*;/g)) if (!FUNC_HEADER.has(m[1])) FUNC_HEADER.set(m[1], h);
    for (const m of H[h].matchAll(/#define\s+([A-Za-z_]\w*)/g)) if (!MACRO_HEADER.has(m[1])) MACRO_HEADER.set(m[1], h);
    for (const m of txt.matchAll(/typedef[^;]*?\b([A-Za-z_]\w*)\s*;/g)) if (!MACRO_HEADER.has(m[1])) MACRO_HEADER.set(m[1], h);
    for (const m of txt.matchAll(/extern\s+[^;]*?\b([A-Za-z_]\w*)\s*;/g)) if (!MACRO_HEADER.has(m[1])) MACRO_HEADER.set(m[1], h);
  }
  FUNC_HEADER.set('assert', 'assert.h');
  MACRO_HEADER.delete('__bool_true_false_are_defined');
  ['bool', 'true', 'false'].forEach(n => MACRO_HEADER.set(n, 'stdbool.h'));

  function knownFunction(name) {
    if (name === 'gets') return null;
    return FUNC_HEADER.get(name) || null;
  }

  /* va_list that lives in machine memory (created by va_start in a variadic function) */
  class MemVaList {
    constructor(m, addr, node) { this.m = m; this.addr = addr; this.node = node; }
    take(n) { const a = this.addr; this.addr += n; return a; }
    i32() { return this.m.load(this.take(4), T.int, this.node); }
    u32() { return this.m.load(this.take(4), T.uint, this.node); }
    i64() { return this.m.load(this.take(8), T.llong, this.node); }
    u64() { return this.m.load(this.take(8), T.ullong, this.node); }
    f64() { return this.m.load(this.take(8), T.double, this.node); }
  }

  /* ============================================ форматирование printf */
  class VaList {
    constructor(m, args, types, from) {
      const bytes = [];
      const dv = new DataView(new ArrayBuffer(8));
      this.kinds = [];
      for (let i = from; i < args.length; i++) {
        const u = unq(types[i]);
        const v = args[i];
        if (u.kind === 'float') { dv.setFloat64(0, Number(v), true); for (let k = 0; k < 8; k++) bytes.push(dv.getUint8(k)); this.kinds.push({ t: u, off: bytes.length - 8 }); }
        else if (isInt(u) && u.size === 8) { dv.setBigUint64(0, BigInt.asUintN(64, BigInt(v)), true); for (let k = 0; k < 8; k++) bytes.push(dv.getUint8(k)); this.kinds.push({ t: u, off: bytes.length - 8 }); }
        else if (u.kind === 'struct' || u.kind === 'union') {
          for (let k = 0; k < u.size; k++) bytes.push(m.u8[v + k]);
          while (bytes.length % 4) bytes.push(0);
          this.kinds.push({ t: u, off: bytes.length - u.size });
        } else { dv.setUint32(0, Number(v) >>> 0, true); for (let k = 0; k < 4; k++) bytes.push(dv.getUint8(k)); this.kinds.push({ t: u, off: bytes.length - 4 }); }
      }
      this.buf = new DataView(Uint8Array.from(bytes.concat([0, 0, 0, 0, 0, 0, 0, 0])).buffer);
      this.len = bytes.length;
      this.off = 0;
      this.idx = 0;
      this.m = m;
    }
    take(n) {
      const o = this.off;
      if (o + n > this.len) this.short = true;
      this.off += n; this.idx++;
      return o;
    }
    i32() { const o = this.take(4); return o + 4 > this.len ? 0 : this.buf.getInt32(o, true); }
    u32() { const o = this.take(4); return o + 4 > this.len ? 0 : this.buf.getUint32(o, true); }
    i64() { const o = this.take(8); return o + 8 > this.len ? 0n : this.buf.getBigInt64(o, true); }
    u64() { const o = this.take(8); return o + 8 > this.len ? 0n : this.buf.getBigUint64(o, true); }
    f64() { const o = this.take(8); return o + 8 > this.len ? 0 : this.buf.getFloat64(o, true); }
    argType() { return this.kinds[this.idx] ? this.kinds[this.idx].t : null; }
  }
  C.VaList = VaList;

  const ascii = (s) => Array.from(s, ch => ch.charCodeAt(0));

  function fmtFixed(x, prec) {
    if (Math.abs(x) >= 1e21) {
      const ip = BigInt(Math.trunc(x)).toString();
      return ip + (prec > 0 ? '.' + '0'.repeat(prec) : '');
    }
    if (prec > 100) return x.toFixed(100) + '0'.repeat(prec - 100);
    return roundHalfEvenFixed(x, prec);
  }
  // toFixed rounds exact halves up; glibc/mingw printf rounds them to even.
  function roundHalfEvenFixed(x, prec) {
    const s = x.toFixed(prec);
    if (prec + 40 > 100) return s;
    const long = x.toFixed(prec + 40);
    const dot = long.indexOf('.');
    const tail = long.slice(dot + 1 + prec);
    if (!/^50*$/.test(tail)) return s;
    const down = long.slice(0, prec ? dot + 1 + prec : dot);
    const last = down.replace('.', '').slice(-1);
    return (parseInt(last, 10) % 2 === 0) ? down : s;
  }
  function fmtExp(x, prec, upper) {
    let s = x.toExponential(Math.min(prec, 100));
    let [mant, ex] = s.split('e');
    if (prec > 100) mant += '0'.repeat(prec - 100);
    const sign = ex[0] === '-' ? '-' : '+';
    ex = ex.replace(/^[+-]/, '');
    if (ex.length < 2) ex = '0' + ex;
    s = mant + 'e' + sign + ex;
    return upper ? s.toUpperCase() : s;
  }
  function fmtG(x, prec, alt, upper) {
    const P = prec === 0 ? 1 : prec;
    let X = 0;
    if (x !== 0) X = parseInt(x.toExponential(P - 1).split('e')[1], 10);
    let s;
    if (P > X && X >= -4) s = fmtFixed(x, P - 1 - X);
    else s = fmtExp(x, P - 1, upper);
    if (!alt) {
      if (s.includes('e') || s.includes('E')) {
        let [m, e] = s.split(/[eE]/);
        if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
        s = m + (upper ? 'E' : 'e') + e;
      } else if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    }
    return s;
  }

  /* %a у MinGW: мантисса long double, старшая цифра от 8 до F — 1.5 печатается как 0xcp-3. */
  function fmtHexFloat(x, prec, upper) {
    let s;
    if (x === 0) s = '0x0' + (prec ? '.' + '0'.repeat(prec) : '') + 'p+0';
    else {
      let e = Math.floor(Math.log2(x));
      let f = x / Math.pow(2, e);                         // 1 <= f < 2
      if (f >= 2) { f /= 2; e++; }
      if (f < 1) { f *= 2; e--; }
      let mant = BigInt(Math.round(f * 2 ** 52)) << 11n;  // 64 бита: первая цифра и ещё 15
      e -= 3;
      let digits = 15;
      if (prec != null && prec < 15) {
        const drop = BigInt((15 - prec) * 4);
        mant = (mant + (1n << (drop - 1n))) >> drop;
        digits = prec;
        if (mant >> BigInt(prec * 4) > 15n) { mant >>= 1n; e++; }
      }
      const h = mant.toString(16).padStart(digits + 1, '0');
      let frac = h.slice(1);
      if (prec == null) frac = frac.replace(/0+$/, ''); else frac = frac.padEnd(prec, '0');
      s = '0x' + h[0] + (frac ? '.' + frac : '') + 'p' + (e < 0 ? '-' : '+') + Math.abs(e);
    }
    return upper ? s.toUpperCase() : s;
  }

  function pad(body, prefix, spec, numeric) {
    // body/prefix — строки ASCII
    const w = spec.width || 0;
    let s = prefix + body;
    if (s.length >= w) return s;
    if (spec.minus) return s + ' '.repeat(w - s.length);
    if (spec.zero && numeric) return prefix + '0'.repeat(w - s.length) + body;
    return ' '.repeat(w - s.length) + s;
  }

  /* Широкие символы. В локали "C", с которой работает msvcrt, символ wchar_t соответствует байту с тем же кодом;
     символы с кодом больше 255 вывести нельзя — вместо них печатается «?». */
  const narrow = (c) => c < 256 ? c : 63;
  /** Читает строку wchar_t по адресу addr: массив 16-битных кодов без завершающего нуля, не больше max. */
  function readWide(m, addr, node, max) {
    const out = [];
    for (let a = addr; max === undefined || out.length < max; a += 2) {
      const c = m.load(a, T.ushort, node);
      if (c === 0) break;
      out.push(c);
    }
    return out;
  }
  /** Записывает коды units в память как строку wchar_t (без завершающего нуля). */
  function writeWide(m, addr, units, node) {
    units.forEach((c, i) => m.store(addr + i * 2, T.ushort, c, node));
  }

  /** Форматирует по правилам printf. Возвращает массив байт. */
  function formatPrintf(m, fmt, va, node, fname) {
    const out = [];
    const push = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
    for (let i = 0; i < fmt.length; i++) {
      const b = fmt[i];
      if (b !== 37) { out.push(b); continue; }
      i++;
      if (fmt[i] === 37) { out.push(37); continue; }
      const spec = { minus: false, plus: false, space: false, hash: false, zero: false, width: null, prec: null, len: '' };
      for (;; i++) {
        const c = fmt[i];
        if (c === 45) spec.minus = true; else if (c === 43) spec.plus = true; else if (c === 32) spec.space = true;
        else if (c === 35) spec.hash = true; else if (c === 48) spec.zero = true; else break;
      }
      if (fmt[i] === 42) { spec.width = va.i32(); if (spec.width < 0) { spec.minus = true; spec.width = -spec.width; } i++; }
      else { let w = ''; while (fmt[i] >= 48 && fmt[i] <= 57) w += String.fromCharCode(fmt[i++]); if (w) spec.width = parseInt(w, 10); }
      if (fmt[i] === 46) {
        i++;
        if (fmt[i] === 42) { spec.prec = va.i32(); if (spec.prec < 0) spec.prec = null; i++; }
        else { let p = ''; while (fmt[i] >= 48 && fmt[i] <= 57) p += String.fromCharCode(fmt[i++]); spec.prec = p ? parseInt(p, 10) : 0; }
      }
      const lenStart = i;
      while ([104, 108, 106, 122, 116, 76, 113].includes(fmt[i])) i++;
      spec.len = String.fromCharCode(...fmt.slice(lenStart, i));
      const conv = String.fromCharCode(fmt[i]);
      if (i >= fmt.length) { push('%' + spec.len); break; }
      switch (conv) {
        case 'd': case 'i': {
          let v;
          if (spec.len === 'll' || spec.len === 'j' || spec.len === 'q') v = va.i64();
          else { v = va.i32(); if (spec.len === 'hh') v = (v << 24) >> 24; else if (spec.len === 'h') v = (v << 16) >> 16; }
          const neg = v < 0;
          let digits = (neg ? -BigInt(v) : BigInt(v)).toString();
          if (spec.prec != null) { spec.zero = false; if (spec.prec === 0 && v == 0) digits = ''; while (digits.length < spec.prec) digits = '0' + digits; }
          push(pad(digits, neg ? '-' : spec.plus ? '+' : spec.space ? ' ' : '', spec, true));
          break;
        }
        case 'u': case 'o': case 'x': case 'X': case 'b': {          // b — двоичная запись (C23)
          let v;
          if (spec.len === 'll' || spec.len === 'j' || spec.len === 'q') v = va.u64();
          else { v = va.u32(); if (spec.len === 'hh') v &= 0xff; else if (spec.len === 'h') v &= 0xffff; }
          const base = conv === 'u' ? 10 : conv === 'o' ? 8 : conv === 'b' ? 2 : 16;
          let digits = BigInt(v).toString(base);
          if (conv === 'X') digits = digits.toUpperCase();
          if (spec.prec != null) { spec.zero = false; if (spec.prec === 0 && v == 0) digits = ''; while (digits.length < spec.prec) digits = '0' + digits; }
          let prefix = '';
          if (spec.hash && conv === 'o' && digits[0] !== '0') digits = '0' + digits;
          if (spec.hash && /[xXb]/.test(conv) && v != 0) prefix = '0' + conv;
          push(pad(digits, prefix, spec, true));
          break;
        }
        case 'c': {
          const unit = va.i32();
          const v = spec.len === 'l' ? narrow(unit & 0xffff) : unit & 0xff;
          const w = spec.width || 0;
          if (!spec.minus) for (let k = 1; k < w; k++) out.push(32);
          out.push(v);
          if (spec.minus) for (let k = 1; k < w; k++) out.push(32);
          break;
        }
        case 's': case 'S': {
          const addr = va.u32();
          let bytes;
          if (addr === 0) bytes = ascii('(null)');
          else if (spec.len === 'l' || conv === 'S') bytes = readWide(m, addr, node, spec.prec == null ? undefined : spec.prec).map(narrow);
          else bytes = m.readCString(addr, node, spec.prec != null ? spec.prec : undefined);
          if (spec.prec != null) bytes = bytes.slice(0, spec.prec);
          const w = spec.width || 0;
          const padN = Math.max(0, w - bytes.length);
          if (!spec.minus) for (let k = 0; k < padN; k++) out.push(32);
          for (const x of bytes) out.push(x);
          if (spec.minus) for (let k = 0; k < padN; k++) out.push(32);
          break;
        }
        case 'f': case 'F': case 'e': case 'E': case 'g': case 'G': case 'a': case 'A': {
          const x = va.f64();
          const prec = spec.prec == null ? 6 : spec.prec;
          const neg = x < 0 || Object.is(x, -0);
          const ax = Math.abs(x);
          let body;
          const upper = conv === conv.toUpperCase();
          if (Number.isNaN(x)) { body = upper ? 'NAN' : 'nan'; spec.zero = false; }
          else if (!Number.isFinite(x)) { body = upper ? 'INF' : 'inf'; spec.zero = false; }
          else if (conv === 'f' || conv === 'F') body = fmtFixed(ax, prec) + (spec.hash && prec === 0 ? '.' : '');
          else if (conv === 'e' || conv === 'E') body = fmtExp(ax, prec, upper);
          else if (conv === 'g' || conv === 'G') body = fmtG(ax, prec, spec.hash, upper);
          else body = fmtHexFloat(ax, spec.prec, upper);
          push(pad(body, neg && !Number.isNaN(x) ? '-' : spec.plus ? '+' : spec.space ? ' ' : '', spec, true));
          break;
        }
        case 'p': {
          const v = va.u32();
          push(pad(v.toString(16).toUpperCase().padStart(8, '0'), '', spec, false));
          break;
        }
        case 'n': {
          const addr = va.u32();
          m.store(addr, T.int, out.length, node);
          break;
        }
        default:
          m.warnOnce('badfmt', `${fname}: unknown conversion type character '${conv}' in format\nНеизвестный спецификатор формата`, node);
          push('%' + conv);
      }
    }
    if (va.short) m.warnOnce('fewargs', `${fname}: too few arguments for format\nСпецификаторов в строке формата больше, чем аргументов — напечатан «мусор»`, node);
    return out;
  }

  /* ================================================== ввод (scanf) */
  class Input {
    constructor(read, unread) { this.read = read; this.unread = unread; this.count = 0; }
    get() { const c = this.read(); if (c >= 0) this.count++; return c; }
    unget(c) { if (c >= 0) { this.unread(c); this.count--; } }
    peek() { const c = this.read(); if (c >= 0) this.unread(c); return c; }
  }
  const isSpace = c => c === 32 || (c >= 9 && c <= 13);
  const isDigitB = (c, base) => {
    if (c < 0) return false;
    if (base <= 10) return c >= 48 && c < 48 + base;
    return (c >= 48 && c <= 57) || (c >= 97 && c <= 102) || (c >= 65 && c <= 70);
  };

  function doScanf(m, inp, fmt, args, types, from, node, fname) {
    let assigned = 0, argi = from;
    let sawInput = false;
    const nextPtr = (conv) => {
      if (argi >= args.length) throw m.rtErr(`${fname}: too few arguments for format '%${conv}'\nДля спецификатора не передан аргумент`, node);
      const t = unq(types[argi]);
      if (t.kind !== 'ptr') {
        throw m.rtErr(`${fname}: argument for '%${conv}' is not a pointer (it has type '${tn(t)}')\nНужен адрес переменной. Скорее всего, пропущен знак &: scanf("%${conv}", &x)`, node);
      }
      return args[argi++];
    };
    for (let i = 0; i < fmt.length; i++) {
      const f = fmt[i];
      if (isSpace(f)) {
        let c;
        while (isSpace(c = inp.get())) {}
        inp.unget(c);
        continue;
      }
      if (f !== 37 || fmt[i + 1] === 37) {
        if (f === 37) i++;
        let c = inp.get();
        if (f === 37) while (isSpace(c)) c = inp.get();
        if (c < 0) return assigned || sawInput ? assigned : -1;
        if (c !== f) { inp.unget(c); return assigned; }
        continue;
      }
      i++;
      let suppress = false;
      if (fmt[i] === 42) { suppress = true; i++; }
      let w = '';
      while (fmt[i] >= 48 && fmt[i] <= 57) w += String.fromCharCode(fmt[i++]);
      const width = w ? parseInt(w, 10) : Infinity;
      const ls = i;
      while ([104, 108, 106, 122, 116, 76, 113].includes(fmt[i])) i++;
      const len = String.fromCharCode(...fmt.slice(ls, i));
      const conv = String.fromCharCode(fmt[i]);
      if (conv === 'n') { if (!suppress) m.store(nextPtr('n'), T.int, inp.count, node); continue; }
      if (conv !== 'c' && conv !== '[') {
        let c;
        while (isSpace(c = inp.get())) {}
        inp.unget(c);
      }
      if (inp.peek() < 0) {
        if (!m.stdinWarned && inp.isStdin) {
          m.stdinWarned = true;
          m.warnOnce('eof', 'program tried to read input, but stdin is empty or exhausted\nВведите данные в поле Input (stdin)', node);
        }
        return assigned || sawInput ? assigned : -1;
      }
      sawInput = true;
      if ('diuoxX'.includes(conv)) {
        let base = conv === 'o' ? 8 : (conv === 'x' || conv === 'X') ? 16 : conv === 'i' ? 0 : 10;
        let s = '', n = 0, c = inp.get();
        if ((c === 43 || c === 45) && n < width) { s += String.fromCharCode(c); n++; c = inp.get(); }
        if ((base === 0 || base === 16) && c === 48 && n < width) {
          s += '0'; n++;
          const c2 = inp.get();
          if ((c2 === 120 || c2 === 88) && n < width) { base = 16; s = s.slice(0, -1); n++; c = inp.get(); }
          else { if (base === 0) base = 8; c = c2; }
        }
        if (base === 0) base = 10;
        while (n < width && isDigitB(c, base)) { s += String.fromCharCode(c); n++; c = inp.get(); }
        inp.unget(c);
        if (!/[0-9a-fA-F]/.test(s)) return assigned;
        let big = BigInt(0);
        const neg = s[0] === '-';
        const digits = s.replace(/^[+-]/, '');
        for (const d of digits) big = big * BigInt(base) + BigInt(parseInt(d, 16));
        if (neg) big = -big;
        if (!suppress) {
          const addr = nextPtr(conv);
          const unsigned = !('di'.includes(conv));
          let t;
          if (len === 'hh') t = unsigned ? T.uchar : T.schar;
          else if (len === 'h') t = unsigned ? T.ushort : T.short;
          else if (len === 'll' || len === 'j' || len === 'q') t = unsigned ? T.ullong : T.llong;
          else if (len === 'l') t = unsigned ? T.ulong : T.long;
          else t = unsigned ? T.uint : T.int;
          const v = C.wrapInt(big, t);
          m.store(addr, t, t.size === 8 ? v : Number(v), node);
          assigned++;
        }
        continue;
      }
      if ('feEgGaA'.includes(conv)) {
        let s = '', n = 0, c = inp.get();
        const add = () => { s += String.fromCharCode(c); n++; c = inp.get(); };
        if ((c === 43 || c === 45) && n < width) add();
        // inf / nan
        if (c === 105 || c === 73 || c === 110 || c === 78) {
          let word = '';
          while (n < width && /[a-zA-Z]/.test(String.fromCharCode(c))) { word += String.fromCharCode(c); add(); }
          inp.unget(c);
          const lw = word.toLowerCase();
          if (!(lw === 'inf' || lw === 'infinity' || lw === 'nan')) return assigned;
        } else {
          let digits = 0;
          while (n < width && c >= 48 && c <= 57) { add(); digits++; }
          if (n < width && c === 46) { add(); while (n < width && c >= 48 && c <= 57) { add(); digits++; } }
          if (!digits) { inp.unget(c); return assigned; }
          if (n < width && (c === 101 || c === 69)) {
            const save = s;
            add();
            if ((c === 43 || c === 45) && n < width) add();
            let ed = 0;
            while (n < width && c >= 48 && c <= 57) { add(); ed++; }
            if (!ed) s = save;   // упрощение: «1e» → 1
          }
          inp.unget(c);
        }
        if (!suppress) {
          const addr = nextPtr(conv);
          const v = parseFloat(s.replace(/^\+/, '').replace(/^(-?)inf(inity)?$/i, '$1Infinity'));
          if (len === 'l' || len === 'L') m.store(addr, T.double, v, node);
          else m.store(addr, T.float, Math.fround(v), node);
          assigned++;
        }
        continue;
      }
      if (conv === 'c') {
        const n = width === Infinity ? 1 : width;
        const bytes = [];
        for (let k = 0; k < n; k++) { const c = inp.get(); if (c < 0) break; bytes.push(c); }
        if (!bytes.length) return assigned || -1;
        if (!suppress) { const addr = nextPtr('c'); m.writeBytes(addr, bytes, node); assigned++; }
        continue;
      }
      if (conv === 's' || conv === '[') {
        let accept = null;
        if (conv === '[') {
          i++;
          let neg = false;
          if (fmt[i] === 94) { neg = true; i++; }
          const set = new Set();
          if (fmt[i] === 93) { set.add(93); i++; }
          while (i < fmt.length && fmt[i] !== 93) {
            if (fmt[i + 1] === 45 && fmt[i + 2] !== 93 && i + 2 < fmt.length) {
              for (let k = fmt[i]; k <= fmt[i + 2]; k++) set.add(k);
              i += 3;
            } else set.add(fmt[i++]);
          }
          accept = c => c >= 0 && (neg ? !set.has(c) : set.has(c));
        } else accept = c => c >= 0 && !isSpace(c);
        const bytes = [];
        let c = inp.get();
        while (bytes.length < width && accept(c)) { bytes.push(c); c = inp.get(); }
        inp.unget(c);
        if (!bytes.length) return assigned;
        if (!suppress) {
          const addr = nextPtr(conv);
          bytes.push(0);
          m.writeBytes(addr, bytes, node);
          assigned++;
        }
        continue;
      }
      if (conv === 'p') {
        let s = '', c = inp.get();
        while (isDigitB(c, 16)) { s += String.fromCharCode(c); c = inp.get(); }
        inp.unget(c);
        if (!s) return assigned;
        if (!suppress) { m.store(nextPtr('p'), C.ptr(T.void), parseInt(s, 16) >>> 0, node); assigned++; }
        continue;
      }
      throw m.rtErr(`${fname}: unknown conversion '%${conv}'\nНеизвестный спецификатор`, node);
    }
    return assigned;
  }

  /* ============================================== потоки и файлы */
  function stream(m, addr, node, fname) {
    const s = m.files.get(addr);
    if (!s) {
      if (addr === 0) throw m.rtErr(`${fname}: stream is NULL\nПроверьте, что fopen открыл файл (результат не NULL)`, node);
      throw m.rtErr(`${fname}: invalid stream\nЭто не открытый файл`, node);
    }
    if (s.closed) throw m.rtErr(`${fname}: stream already closed\nФайл уже закрыт вызовом fclose`, node);
    return s;
  }
  function readByte(m, s) {
    if (s.unget.length) return s.unget.pop();
    if (s.kind === 'stdin') {
      if (m.stdinPos >= m.stdin.length) { s.eof = true; return -1; }
      return m.stdin[m.stdinPos++];
    }
    if (s.kind === 'file') {
      if (!s.read) { s.err = true; return -1; }
      if (s.pend.length) {
        m.warnOnce('rw', `reading '${s.name}' right after writing\nМежду записью и чтением одного потока нужен fseek, rewind или fflush — иначе поведение не определено`);
        commit(s);
      }
      s.reading = true;
      if (s.pos >= s.data.length) { s.eof = true; return -1; }
      return s.data[s.pos++];
    }
    return -1;
  }
  /* Запись в файл идёт через буфер, как в настоящей библиотеке: байты попадают в файл при fclose, fflush,
     перемещении по файлу, обычном завершении программы или когда накопилось 4096 байт. */
  const FILE_BUFFER = 4096;
  /** Переносит накопленные байты потока s в файл. Дыра за концом файла заполняется нулями. */
  function commit(s) {
    if (s.kind !== 'file' || !s.pend.length) return;
    let at = s.append ? s.data.length : s.pendPos;
    while (s.data.length < at) s.data.push(0);
    for (const b of s.pend) s.data[at++] = b;
    s.pend = [];
    if (s.append) s.pos = at;
  }
  /** Открыт ли файл name каким-нибудь потоком: такой файл Windows не удаляет и не переименовывает. */
  const isOpen = (m, name) => [...m.files.values()].some(s => s.kind === 'file' && !s.closed && s.name === name);
  /** Обычное завершение программы: буферы всех потоков попадают в файлы. */
  function closeAll(m) { for (const s of m.files.values()) if (!s.closed) commit(s); }
  function writeBytes(m, s, bytes) {
    if (s.kind === 'stdout') m.write(1, bytes);
    else if (s.kind === 'stderr') m.write(2, bytes);
    else if (s.kind === 'file') {
      if (!s.write) { s.err = true; setErrno(m, 9); return false; }
      if (s.reading && !s.eof) {
        m.warnOnce('rw', `writing '${s.name}' right after reading\nМежду чтением и записью одного потока нужен fseek или rewind — иначе поведение не определено`);
      }
      s.reading = false;
      if (!s.pend.length) { if (s.append) s.pos = s.data.length; s.pendPos = s.pos; }
      for (const b of bytes) s.pend.push(b);
      s.pos += bytes.length;
      if (s.pend.length >= FILE_BUFFER || s.unbuffered) commit(s);
    } else return false;
    return true;
  }
  function inputFor(m, s) {
    const inp = new Input(() => readByte(m, s), (c) => s.unget.push(c));
    inp.isStdin = s.kind === 'stdin';
    return inp;
  }
  function newFile(m, props) {
    const addr = m.allocData(16, 4, 2);
    m.files.set(addr, Object.assign({ unget: [], eof: false, err: false, closed: false, pos: 0, pend: [], pendPos: 0, reading: false }, props));
    return addr;
  }

  /* ===================================================== функции */
  const F = {};
  const S = (m, a, node) => m.readCString(a, node);
  const dec = (bytes) => new TextDecoder().decode(Uint8Array.from(bytes));
  const enc = (s) => Array.from(new TextEncoder().encode(s));

  // ---- stdio
  F.__cvm_va_start = (m, a, t, n) => {
    const f = m.frames[m.frames.length - 1];
    if (!f || f.vaStart == null) throw m.rtErr("'va_start' used in function with fixed arguments\nva_start можно вызывать только в функции с «...» в списке параметров", n);
    return f.vaStart;
  };
  F.vprintf = (m, a, t, n) => {
    const bytes = formatPrintf(m, S(m, a[0], n), new MemVaList(m, a[1], n), n, 'vprintf');
    m.write(1, bytes);
    return bytes.length;
  };
  F.vfprintf = (m, a, t, n) => {
    const s = stream(m, a[0], n, 'vfprintf');
    const bytes = formatPrintf(m, S(m, a[1], n), new MemVaList(m, a[2], n), n, 'vfprintf');
    return writeBytes(m, s, bytes) ? bytes.length : -1;
  };
  F.vsprintf = (m, a, t, n) => {
    const bytes = formatPrintf(m, S(m, a[1], n), new MemVaList(m, a[2], n), n, 'vsprintf');
    m.writeBytes(a[0], bytes.concat([0]), n);
    return bytes.length;
  };
  F.vsnprintf = (m, a, t, n) => {
    const bytes = formatPrintf(m, S(m, a[2], n), new MemVaList(m, a[3], n), n, 'vsnprintf');
    const cap = Number(a[1]);
    if (cap > 0) m.writeBytes(a[0], bytes.slice(0, cap - 1).concat([0]), n);
    return bytes.length;
  };
  F.printf = (m, a, t, n) => {
    const fmt = S(m, a[0], n);
    const bytes = formatPrintf(m, fmt, new VaList(m, a, t, 1), n, 'printf');
    m.write(1, bytes);
    return bytes.length;
  };
  F.fprintf = (m, a, t, n) => {
    const s = stream(m, a[0], n, 'fprintf');
    const bytes = formatPrintf(m, S(m, a[1], n), new VaList(m, a, t, 2), n, 'fprintf');
    return writeBytes(m, s, bytes) ? bytes.length : -1;
  };
  F.sprintf = (m, a, t, n) => {
    const bytes = formatPrintf(m, S(m, a[1], n), new VaList(m, a, t, 2), n, 'sprintf');
    m.writeBytes(a[0], bytes.concat([0]), n);
    return bytes.length;
  };
  F.snprintf = (m, a, t, n) => {
    const bytes = formatPrintf(m, S(m, a[2], n), new VaList(m, a, t, 3), n, 'snprintf');
    const cap = Number(a[1]);
    if (cap > 0) m.writeBytes(a[0], bytes.slice(0, cap - 1).concat([0]), n);
    return bytes.length;
  };
  F.scanf = (m, a, t, n) => doScanf(m, inputFor(m, m.stdinStream), S(m, a[0], n), a, t, 1, n, 'scanf');
  F.fscanf = (m, a, t, n) => { const s = stream(m, a[0], n, 'fscanf'); return doScanf(m, inputFor(m, s), S(m, a[1], n), a, t, 2, n, 'fscanf'); };
  F.sscanf = (m, a, t, n) => {
    const src = S(m, a[0], n);
    let pos = 0;
    const inp = new Input(() => pos < src.length ? src[pos++] : -1, () => { pos--; });
    return doScanf(m, inp, S(m, a[1], n), a, t, 2, n, 'sscanf');
  };
  F.putchar = (m, a) => { m.write(1, [a[0] & 0xff]); return a[0] & 0xff; };
  F.getchar = (m, a, t, n) => {
    const c = readByte(m, m.stdinStream);
    if (c < 0 && !m.stdinWarned && m.stdin.length === 0) {
      m.stdinWarned = true;
      m.warnOnce('eof', 'program is waiting for input, but stdin is empty\nВведите данные в поле Input (stdin)', n);
    }
    return c;
  };
  F.puts = (m, a, t, n) => { m.write(1, S(m, a[0], n).concat([10])); return 0; };
  F.fputs = (m, a, t, n) => { const s = stream(m, a[1], n, 'fputs'); return writeBytes(m, s, S(m, a[0], n)) ? 0 : -1; };
  F.fputc = F.putc = (m, a, t, n) => { const s = stream(m, a[1], n, 'fputc'); return writeBytes(m, s, [a[0] & 0xff]) ? a[0] & 0xff : -1; };
  F.fgetc = F.getc = (m, a, t, n) => readByte(m, stream(m, a[0], n, 'fgetc'));
  F.ungetc = (m, a, t, n) => { if (a[0] < 0) return -1; const s = stream(m, a[1], n, 'ungetc'); s.unget.push(a[0] & 0xff); s.eof = false; return a[0] & 0xff; };
  F.fgets = (m, a, t, n) => {
    const s = stream(m, a[2], n, 'fgets');
    const max = a[1];
    if (max <= 0) return 0;
    const bytes = [];
    while (bytes.length < max - 1) {
      const c = readByte(m, s);
      if (c < 0) break;
      bytes.push(c);
      if (c === 10) break;
    }
    if (!bytes.length) {
      if (s.kind === 'stdin' && !m.stdinWarned && m.stdin.length === 0) { m.stdinWarned = true; m.warnOnce('eof', 'program is waiting for input, but stdin is empty\nВведите данные в поле Input (stdin)', n); }
      return 0;
    }
    m.writeBytes(a[0], bytes.concat([0]), n);
    return a[0];
  };
  F.gets = (m, a, t, n) => { throw m.rtErr("'gets' was removed in C11\nОна не проверяет размер массива. Используйте fgets(buf, sizeof buf, stdin)", n); };
  F.fopen = (m, a, t, n) => {
    const name = dec(S(m, a[0], n)), mode = dec(S(m, a[1], n));
    const base = mode.replace(/[bt]/g, '');
    const plus = base.includes('+');
    let data;
    if (!/^[rwa]/.test(base)) throw m.rtErr(`fopen: invalid mode '${mode}'\nДопустимы "r", "w", "a", "r+", "w+", "a+" (и с буквой b)`, n);
    if (base.includes('x')) { setErrno(m, 22); return 0; }     // режим C11 «создать новый»: msvcrt его не знает
    const dir = /^(.+)\/[^/]*$/.exec(name);
    const missing = !m.fs.has(name) && (base[0] === 'r' || (dir && dir[1] !== '.' && ![...m.fs.keys()].some(k => k.startsWith(dir[1] + '/'))));
    if (missing) { setErrno(m, 2); return 0; }
    if (base[0] !== 'w' && [...m.files.values()].some(s => s.kind === 'file' && s.name === name && s.pend.length)) {
      m.warnOnce('unflushed', `'${name}' is opened again while written data is still in the buffer\nДанные ещё в буфере первого потока и в файл не попали. Сначала вызовите fclose или fflush`, n);
    }
    data = m.fs.get(name);
    if (!data) { data = []; m.fs.set(name, data); }
    else if (base[0] === 'w') data.length = 0;
    return newFile(m, { kind: 'file', name, mode, data, read: base[0] === 'r' || plus, write: base[0] !== 'r' || plus, append: base[0] === 'a', pos: 0 });
  };
  F.fclose = (m, a, t, n) => { const s = stream(m, a[0], n, 'fclose'); commit(s); s.closed = true; return 0; };
  F.fflush = (m, a, t, n) => {
    if (!a[0]) { closeAll(m); return 0; }                        // fflush(NULL) — все потоки
    const s = stream(m, a[0], n, 'fflush');
    commit(s);
    return 0;
  };
  // Режим буфера: _IONBF — каждая запись сразу в файл. Сам массив buf не используется.
  F.setvbuf = (m, a, t, n) => { stream(m, a[0], n, 'setvbuf').unbuffered = a[2] === 4; return 0; };
  F.setbuf = (m, a, t, n) => { stream(m, a[0], n, 'setbuf').unbuffered = a[1] === 0; };
  F.feof = (m, a, t, n) => stream(m, a[0], n, 'feof').eof ? 16 : 0;
  F.ferror = (m, a, t, n) => stream(m, a[0], n, 'ferror').err ? 32 : 0;
  F.clearerr = (m, a, t, n) => { const s = stream(m, a[0], n, 'clearerr'); s.eof = s.err = false; };
  F.perror = (m, a, t, n) => {
    const msg = a[0] ? dec(S(m, a[0], n)) + ': ' : '';
    m.write(2, enc(msg + (ERRNO_TEXT[getErrno(m)] || 'No error') + '\n'));
  };
  F.fread = (m, a, t, n) => {
    const s = stream(m, a[3], n, 'fread');
    const size = Number(a[1]), cnt = Number(a[2]);
    const bytes = [];
    for (let i = 0; i < size * cnt; i++) { const c = readByte(m, s); if (c < 0) break; bytes.push(c); }
    m.writeBytes(a[0], bytes, n);
    return size ? Math.floor(bytes.length / size) : 0;
  };
  F.fwrite = (m, a, t, n) => {
    const s = stream(m, a[3], n, 'fwrite');
    const total = Number(a[1]) * Number(a[2]);
    m.check(a[0], total, false, n);
    const bytes = Array.from(m.u8.slice(a[0], a[0] + total));
    return writeBytes(m, s, bytes) ? Number(a[2]) : 0;
  };
  F.fseek = (m, a, t, n) => {
    const s = stream(m, a[0], n, 'fseek');
    if (s.kind !== 'file') return -1;
    commit(s);
    const base = a[2] === 0 ? 0 : a[2] === 1 ? s.pos - s.unget.length : s.data.length;
    if (base + a[1] < 0) { setErrno(m, 22); return -1; }
    s.pos = base + a[1]; s.eof = false; s.unget = []; s.reading = false;
    return 0;
  };
  F.ftell = (m, a, t, n) => { const s = stream(m, a[0], n, 'ftell'); return s.kind === 'file' ? Math.max(0, s.pos - s.unget.length) : -1; };
  F.rewind = (m, a, t, n) => { const s = stream(m, a[0], n, 'rewind'); commit(s); s.pos = 0; s.eof = s.err = s.reading = false; s.unget = []; };
  // Позиция хранится в fpos_t (8 байт), как в MinGW.
  F.fgetpos = (m, a, t, n) => {
    const s = stream(m, a[0], n, 'fgetpos');
    if (s.kind !== 'file') return -1;
    const pos = Math.max(0, s.pos - s.unget.length);
    m.writeBytes(a[1], Array.from({ length: 8 }, (_, i) => i < 4 ? (pos >>> (8 * i)) & 0xff : 0), n);
    return 0;
  };
  F.fsetpos = (m, a, t, n) => { m.check(a[1], 8, false, n); return F.fseek(m, [a[0], m.dv.getInt32(a[1], true), 0], t, n); };
  F.remove = (m, a, t, n) => {
    const name = dec(S(m, a[0], n));
    if (isOpen(m, name)) { setErrno(m, 13); return -1; }
    if (!m.fs.delete(name)) { setErrno(m, 2); return -1; }
    return 0;
  };
  F.rename = (m, a, t, n) => {
    const o = dec(S(m, a[0], n)), nn = dec(S(m, a[1], n));
    if (!m.fs.has(o)) { setErrno(m, 2); return -1; }
    if (m.fs.has(nn)) { setErrno(m, 17); return -1; }          // Windows не заменяет существующий файл
    if (isOpen(m, o)) { setErrno(m, 13); return -1; }
    m.fs.set(nn, m.fs.get(o)); m.fs.delete(o); return 0;
  };
  const ERRNO_TEXT = { 2: 'No such file or directory', 9: 'Bad file descriptor', 13: 'Permission denied', 17: 'File exists', 20: 'Not a directory', 22: 'Invalid argument', 33: 'Domain error', 34: 'Result too large' };

  // ---- POSIX subset: file descriptors over the virtual file system
  /** Значение errno: программа может присвоить его сама, поэтому читаем из памяти. */
  function getErrno(m) { return m.libVars && m.libVars.errno ? m.dv.getInt32(m.libVars.errno, true) : m.errno; }
  function setErrno(m, v) {
    m.errno = v;
    if (m.libVars && m.libVars.errno) m.dv.setInt32(m.libVars.errno, v, true);
  }
  function fdTable(m) {
    if (!m.fds) {
      m.fds = new Map([[0, { kind: 'stdin', read: true }], [1, { kind: 'stdout', write: true }], [2, { kind: 'stderr', write: true }]]);
    }
    return m.fds;
  }
  function fdGet(m, fd) {
    const f = fdTable(m).get(fd);
    if (!f) setErrno(m, 9);     /* EBADF */
    return f;
  }
  F.open = (m, a, t, n) => {
    const name = dec(S(m, a[0], n));
    const flags = a[1] | 0;
    const acc = flags & 3;
    let data = m.fs.get(name);
    if (data == null) {
      if (!(flags & 0x0100)) { setErrno(m, 2); return -1; }   /* ENOENT */
      data = [];
      m.fs.set(name, data);
    } else if ((flags & 0x0100) && (flags & 0x0400)) { setErrno(m, 17); return -1; }   /* EEXIST */
    if ((flags & 0x0200) && acc !== 0) { data.length = 0; }
    const table = fdTable(m);
    let fd = 3;
    while (table.has(fd)) fd++;
    table.set(fd, { kind: 'file', name, data, pos: 0, read: acc !== 1, write: acc !== 0, append: !!(flags & 0x0008) });
    return fd;
  };
  F.creat = (m, a, t, n) => F.open(m, [a[0], 1 | 0x0100 | 0x0200], t, n);
  F.close = (m, a) => {
    if (!fdGet(m, a[0])) return -1;
    fdTable(m).delete(a[0]);
    return 0;
  };
  F.read = (m, a, t, n) => {
    const f = fdGet(m, a[0]);
    if (!f || !f.read) { setErrno(m, 9); return -1; }
    const want = a[2] >>> 0, bytes = [];
    if (f.kind === 'stdin') {
      /* stdin is a pipe here: read returns everything available, up to n bytes */
      while (bytes.length < want && m.stdinPos < m.stdin.length) bytes.push(m.stdin[m.stdinPos++]);
    } else {
      f.data = m.fs.get(f.name) || f.data;
      while (bytes.length < want && f.pos < f.data.length) bytes.push(f.data[f.pos++]);
    }
    if (bytes.length) m.writeBytes(a[1], bytes, n);
    return bytes.length;
  };
  F.write = (m, a, t, n) => {
    const f = fdGet(m, a[0]);
    if (!f || !f.write) { setErrno(m, 9); return -1; }
    const len = a[2] >>> 0;
    m.check(a[1], len, false, n);
    const bytes = Array.from(m.u8.slice(a[1], a[1] + len));
    if (f.kind === 'stdout') m.write(1, bytes);
    else if (f.kind === 'stderr') m.write(2, bytes);
    else {
      if (f.append) f.pos = f.data.length;
      for (const b of bytes) { if (f.pos < f.data.length) f.data[f.pos] = b; else f.data.push(b); f.pos++; }
      m.fs.set(f.name, f.data);
    }
    return len;
  };
  F.lseek = (m, a) => {
    const f = fdGet(m, a[0]);
    if (!f) return -1;
    if (f.kind !== 'file') { setErrno(m, 29); return -1; }      /* ESPIPE */
    const base = a[2] === 0 ? 0 : a[2] === 1 ? f.pos : f.data.length;
    const p = base + (a[1] | 0);
    if (p < 0) { setErrno(m, 22); return -1; }
    f.pos = p;
    while (f.data.length < p && f.write) f.data.push(0);
    return p;
  };
  F.unlink = (m, a, t, n) => {
    const name = dec(S(m, a[0], n));
    if (!m.fs.delete(name)) { setErrno(m, 2); return -1; }
    return 0;
  };
  function fillStat(m, addr, isDir, size, n) {
    m.check(addr, 36, true, n);
    m.zero(addr, 36);
    m.dv.setUint16(addr + 6, isDir ? 0x41FF : 0x81B6, true);    /* st_mode as MinGW reports: dir 0777 / file 0666 */
    m.dv.setInt16(addr + 8, 1, true);                          /* st_nlink */
    m.dv.setInt32(addr + 20, size, true);                      /* st_size */
  }
  F.stat = (m, a, t, n) => {
    const name = dec(S(m, a[0], n));
    if (name === '.' || name === '..' || name === './' || name === '') { fillStat(m, a[1], true, 0, n); return 0; }
    const data = m.fs.get(name.replace(/^\.\//, ''));
    if (data == null) { setErrno(m, 2); return -1; }
    fillStat(m, a[1], false, data.length, n);
    return 0;
  };
  F.fstat = (m, a, t, n) => {
    const f = fdGet(m, a[0]);
    if (!f) return -1;
    fillStat(m, a[1], false, f.kind === 'file' ? f.data.length : 0, n);
    return 0;
  };
  /* The virtual file system has one directory, the current one. */
  F.opendir = (m, a, t, n) => {
    const name = dec(S(m, a[0], n));
    if (!(name === '.' || name === './' || name === '..')) {
      setErrno(m, m.fs.has(name) ? 20 : 2);                   /* ENOTDIR / ENOENT */
      return 0;
    }
    const handle = m.allocData(4, 4, 2);
    const entry = m.allocData(268, 4, 2);                      /* struct dirent */
    if (!m.dirs) m.dirs = new Map();
    const names = ['.', '..'].concat([...m.fs.keys()].sort());
    m.dirs.set(handle, { names, pos: 0, entry, open: true });
    return handle;
  };
  F.readdir = (m, a, t, n) => {
    const d = m.dirs && m.dirs.get(a[0]);
    if (!d || !d.open) throw m.rtErr('readdir: invalid DIR pointer\nDIR должен быть получен от opendir и ещё не закрыт', n);
    if (d.pos >= d.names.length) return 0;
    const nm = enc(d.names[d.pos++]).slice(0, 259);
    m.zero(d.entry, 268);
    m.dv.setUint16(d.entry + 4, 268, true);
    m.dv.setUint16(d.entry + 6, nm.length, true);
    m.writeBytes(d.entry + 8, nm.concat([0]), n);
    return d.entry;
  };
  F.closedir = (m, a, t, n) => {
    const d = m.dirs && m.dirs.get(a[0]);
    if (!d || !d.open) throw m.rtErr('closedir: invalid DIR pointer\nDIR должен быть получен от opendir и ещё не закрыт', n);
    d.open = false;
    return 0;
  };
  F.rewinddir = (m, a) => { const d = m.dirs && m.dirs.get(a[0]); if (d) d.pos = 0; };

  // ---- stdlib
  F.malloc = (m, a, t, n) => m.malloc(a[0], n, false);
  F.calloc = (m, a, t, n) => m.malloc(Number(a[0]) * Number(a[1]), n, true);
  F.realloc = (m, a, t, n) => {
    if (a[0] === 0) return m.malloc(a[1], n, false);
    const old = m.heap.get(a[0]);
    if (!old || old.freed) throw m.rtErr('realloc(): invalid pointer\nУказатель не был выделен через malloc или уже освобождён', n);
    const na = m.malloc(a[1], n, false);
    if (!na) return 0;
    const k = Math.min(old.size, Number(a[1]));
    m.u8.copyWithin(na, a[0], a[0] + k);
    m.sh.copyWithin(na, a[0], a[0] + k);
    m.free(a[0], n);
    return na;
  };
  F.free = (m, a, t, n) => { m.free(a[0], n); };
  F.exit = (m, a) => { throw new C.ExitSignal(a[0]); };
  F._Exit = (m, a) => { throw new C.ExitSignal(a[0], true); };
  // Регистрирует функцию, которую вызовут при обычном завершении; 0 — успех.
  F.atexit = (m, a, t, n) => {
    if (!a[0]) throw m.rtErr('atexit: NULL function pointer\nВ atexit передан нулевой указатель', n);
    m.atexit.push(a[0]);
    return 0;
  };
  // abort сначала вызывает обработчик SIGABRT, если он есть; печати в этом случае нет.
  F.abort = function* (m, a, t, n) {
    const h = m.signals && m.signals.get(22);
    if (h > 1) { m.signals.delete(22); yield* m.callFunction(h, [22], [T.int], n); }
    else m.write(2, enc('abnormal program termination\n'));
    throw new C.ExitSignal(3, true);
  };
  F.abs = (m, a) => a[0] === -2147483648 ? a[0] : Math.abs(a[0]);
  F.labs = F.abs;
  F.llabs = (m, a) => a[0] < 0n ? -a[0] : a[0];
  /* div, ldiv, lldiv возвращают структуру { quot, rem }: место под неё берётся в стеке вызывающей функции. */
  const divide = (type) => (m, a, t, n) => {
    const x = BigInt(a[0]), y = BigInt(a[1]);
    if (y === 0n) throw m.rtErr('division by zero\nДеление на ноль', n);
    const p = m.allocStack(type.size * 2, 4, n);
    [x / y, x % y].forEach((v, i) => m.store(p + i * type.size, type, type.size === 8 ? C.wrapInt(v, type) : Number(C.wrapInt(v, type)), n));
    return p;
  };
  F.div = divide(T.int);
  F.ldiv = divide(T.long);
  F.lldiv = divide(T.llong);

  /* setjmp запоминает место в программе, longjmp возвращается в него. В jmp_buf лежит номер записи. */
  F.setjmp = (m, a, t, n) => {
    const f = m.frames[m.frames.length - 1];
    if (f.resume && f.resume.node === n) { const v = f.resume.value; f.resume.node = null; return v; }   // вернулся longjmp
    m.jumps = m.jumps || [];
    m.jumps.push(m.markJump(n));
    m.store(a[0], T.int, m.jumps.length, n);
    return 0;
  };
  F.longjmp = (m, a, t, n) => {
    const rec = m.jumps && m.jumps[m.load(a[0], T.int, n) - 1];
    if (!rec) throw m.rtErr('longjmp: the buffer is not filled by setjmp\nПеред longjmp этот jmp_buf нужно заполнить вызовом setjmp', n);
    if (!m.frames.includes(rec.frame)) throw m.rtErr(`longjmp into a function that has already returned ('${rec.frame.sym.name}')\nФункция, вызвавшая setjmp, уже завершилась: возвращаться некуда`, n);
    throw new C.LongJump(rec, a[1] === 0 ? 1 : a[1]);
  };

  /* Сигналы: только те, что программа посылает себе сама (raise, abort). Как в msvcrt, перед вызовом обработчика
     восстанавливается действие по умолчанию — завершение с кодом 3 без atexit. */
  const SIGNALS = [2, 4, 8, 11, 15, 22];
  F.signal = (m, a) => {
    if (!SIGNALS.includes(a[0])) { setErrno(m, 22); return 0xffffffff; }
    m.signals = m.signals || new Map();
    const old = m.signals.get(a[0]) || 0;
    m.signals.set(a[0], a[1] >>> 0);
    return old;
  };
  F.raise = function* (m, a, t, n) {
    if (!SIGNALS.includes(a[0])) { setErrno(m, 22); return -1; }
    const h = m.signals && m.signals.get(a[0]) || 0;
    if (h === 1) return 0;
    if (h === 0) throw new C.ExitSignal(3, true);
    m.signals.delete(a[0]);
    yield* m.callFunction(h, [a[0]], [T.int], n);
    return 0;
  };
  function parseIntPrefix(bytes, base) {
    let i = 0;
    while (i < bytes.length && isSpace(bytes[i])) i++;
    let neg = false;
    if (bytes[i] === 43 || bytes[i] === 45) { neg = bytes[i] === 45; i++; }
    if ((base === 0 || base === 16) && bytes[i] === 48 && (bytes[i + 1] === 120 || bytes[i + 1] === 88) && isDigitB(bytes[i + 2], 16)) { base = 16; i += 2; }
    else if (base === 0 && bytes[i] === 48) base = 8;
    else if (base === 0) base = 10;
    let v = 0n, digits = 0;
    while (i < bytes.length) {
      const c = bytes[i];
      let d = -1;
      if (c >= 48 && c <= 57) d = c - 48; else if (c >= 97 && c <= 122) d = c - 87; else if (c >= 65 && c <= 90) d = c - 55;
      if (d < 0 || d >= base) break;
      v = v * BigInt(base) + BigInt(d); i++; digits++;
    }
    return { v: neg ? -v : v, end: digits ? i : 0 };
  }
  function parseFloatPrefix(bytes) {
    const s = dec(bytes);
    const mm = /^\s*([+-]?(?:(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|inf(?:inity)?|nan))/i.exec(s);
    if (!mm) return { v: 0, end: 0 };
    const txt = mm[1].replace(/^(\+|-)?inf(inity)?$/i, '$1Infinity');
    const v = parseFloat(txt);
    return { v, end: new TextEncoder().encode(mm[0]).length, over: !Number.isFinite(v) && /[0-9]/.test(txt) };
  }
  const clampI = (v, t) => {
    const bits = BigInt(t.size * 8);
    const max = t.signed ? (1n << (bits - 1n)) - 1n : (1n << bits) - 1n;
    const min = t.signed ? -(1n << (bits - 1n)) : 0n;
    if (!t.signed && v < 0n) return C.wrapInt(v, t);
    return v > max ? max : v < min ? min : v;
  };
  F.atoi = (m, a, t, n) => Number(C.wrapInt(parseIntPrefix(S(m, a[0], n), 10).v, T.int));
  F.atol = F.atoi;
  F.atoll = (m, a, t, n) => C.wrapInt(parseIntPrefix(S(m, a[0], n), 10).v, T.llong);
  F.atof = (m, a, t, n) => parseFloatPrefix(S(m, a[0], n)).v;
  const strtoX = (type) => (m, a, t, n) => {
    const r = parseIntPrefix(S(m, a[0], n), a[2]);
    if (a[1]) m.store(a[1], C.ptr(T.char), a[0] + r.end, n);
    const v = clampI(r.v, type);
    // Стандарт: число не поместилось — вернуть границу типа и записать ERANGE (34) в errno.
    // Для беззнакового типа это не делаем: отрицательное число там законно «заворачивается».
    if (type.signed && BigInt(v) !== BigInt(r.v)) setErrno(m, 34);
    return type.size === 8 ? v : Number(v);
  };
  F.strtol = strtoX(T.long);
  F.strtoul = strtoX(T.ulong);
  F.strtoll = strtoX(T.llong);
  F.strtoull = strtoX(T.ullong);
  F.strtof = (m, a, t, n) => Math.fround(F.strtod(m, a, t, n));
  F.strtold = (m, a, t, n) => F.strtod(m, a, t, n);
  F.strtod = (m, a, t, n) => {
    const r = parseFloatPrefix(S(m, a[0], n));
    if (a[1]) m.store(a[1], C.ptr(T.char), a[0] + r.end, n);
    if (r.over) setErrno(m, 34);                          // ERANGE: число не помещается в double
    return r.v;
  };
  // rand() как в библиотеке Microsoft (MinGW): те же числа, что и у gcc под Windows.
  F.rand = (m) => { m.seed = (Math.imul(m.seed, 214013) + 2531011) >>> 0; return (m.seed >>> 16) & 0x7fff; };
  F.srand = (m, a) => { m.seed = a[0] >>> 0; };
  F.system = () => -1;
  F.getenv = () => 0;
  F.qsort = function* (m, a, t, n) {
    const base = a[0], cnt = Number(a[1]), size = Number(a[2]), cmpf = a[3];
    m.check(base, cnt * size, true, n);
    const tmpA = m.malloc(size, n), tmpB = m.malloc(size, n);
    // сортировка вставками через вызовы функции сравнения (устойчиво и наглядно)
    const pT = [C.ptr(T.void), C.ptr(T.void)];
    for (let i = 1; i < cnt; i++) {
      m.copy(tmpA, base + i * size, size, n);
      let j = i - 1;
      for (;;) {
        if (j < 0) break;
        const r = yield* m.callFunction(cmpf, [base + j * size, tmpA], pT, n);
        if (Number(r) <= 0) break;
        m.copy(base + (j + 1) * size, base + j * size, size, n);
        j--;
      }
      m.copy(base + (j + 1) * size, tmpA, size, n);
    }
    m.free(tmpA, n); m.free(tmpB, n);
  };
  F.bsearch = function* (m, a, t, n) {
    const key = a[0], base = a[1], cnt = Number(a[2]), size = Number(a[3]), cmpf = a[4];
    let lo = 0, hi = cnt - 1;
    const pT = [C.ptr(T.void), C.ptr(T.void)];
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = Number(yield* m.callFunction(cmpf, [key, base + mid * size], pT, n));
      if (r === 0) return base + mid * size;
      if (r < 0) hi = mid - 1; else lo = mid + 1;
    }
    return 0;
  };

  // ---- string
  F.strlen = (m, a, t, n) => S(m, a[0], n).length;
  F.strcpy = (m, a, t, n) => { const s = S(m, a[1], n); m.writeBytes(a[0], s.concat([0]), n); return a[0]; };
  F.strncpy = (m, a, t, n) => {
    const s = S(m, a[1], n), k = Number(a[2]);
    const out = s.slice(0, k);
    while (out.length < k) out.push(0);
    m.writeBytes(a[0], out, n);
    return a[0];
  };
  F.strcat = (m, a, t, n) => { const d = S(m, a[0], n), s = S(m, a[1], n); m.writeBytes(a[0] + d.length, s.concat([0]), n); return a[0]; };
  F.strncat = (m, a, t, n) => { const d = S(m, a[0], n), s = S(m, a[1], n).slice(0, Number(a[2])); m.writeBytes(a[0] + d.length, s.concat([0]), n); return a[0]; };
  function cmpBytes(x, y, k) {
    for (let i = 0; i < k; i++) {
      const a = i < x.length ? x[i] : 0, b = i < y.length ? y[i] : 0;
      if (a !== b) return a < b ? -1 : 1;
      if (a === 0) return 0;
    }
    return 0;
  }
  F.strcmp = (m, a, t, n) => { const x = S(m, a[0], n), y = S(m, a[1], n); return cmpBytes(x, y, Math.max(x.length, y.length) + 1); };
  F.strncmp = (m, a, t, n) => cmpBytes(m.readCString(a[0], n, Number(a[2])), m.readCString(a[1], n, Number(a[2])), Number(a[2]));
  F.strchr = (m, a, t, n) => { const s = S(m, a[0], n), c = a[1] & 0xff; if (c === 0) return a[0] + s.length; const i = s.indexOf(c); return i < 0 ? 0 : a[0] + i; };
  F.strrchr = (m, a, t, n) => { const s = S(m, a[0], n), c = a[1] & 0xff; if (c === 0) return a[0] + s.length; const i = s.lastIndexOf(c); return i < 0 ? 0 : a[0] + i; };
  F.strstr = (m, a, t, n) => {
    const h = S(m, a[0], n), nd = S(m, a[1], n);
    outer: for (let i = 0; i + nd.length <= h.length; i++) {
      for (let k = 0; k < nd.length; k++) if (h[i + k] !== nd[k]) continue outer;
      return a[0] + i;
    }
    return 0;
  };
  F.strspn = (m, a, t, n) => { const s = S(m, a[0], n), acc = new Set(S(m, a[1], n)); let i = 0; while (i < s.length && acc.has(s[i])) i++; return i; };
  F.strcspn = (m, a, t, n) => { const s = S(m, a[0], n), rej = new Set(S(m, a[1], n)); let i = 0; while (i < s.length && !rej.has(s[i])) i++; return i; };
  F.strpbrk = (m, a, t, n) => { const s = S(m, a[0], n), acc = new Set(S(m, a[1], n)); for (let i = 0; i < s.length; i++) if (acc.has(s[i])) return a[0] + i; return 0; };
  F.strtok = (m, a, t, n) => {
    let p = a[0] || m.strtokPos || 0;
    if (!p) return 0;
    const delim = new Set(S(m, a[1], n));
    while (true) { m.check(p, 1, false, n); const c = m.u8[p]; if (c === 0) { m.strtokPos = 0; return 0; } if (!delim.has(c)) break; p++; }
    const start = p;
    while (true) {
      m.check(p, 1, false, n);
      const c = m.u8[p];
      if (c === 0) { m.strtokPos = 0; return start; }
      if (delim.has(c)) { m.writeBytes(p, [0], n); m.strtokPos = p + 1; return start; }
      p++;
    }
  };
  F.memset = (m, a, t, n) => { const k = Number(a[2]); m.check(a[0], k, true, n); m.u8.fill(a[1] & 0xff, a[0], a[0] + k); m.sh.fill(2, a[0], a[0] + k); return a[0]; };
  F.memcpy = (m, a, t, n) => {
    const k = Number(a[2]);
    if (k && Math.abs(a[0] - a[1]) < k) m.warnOnce('memcpy', 'memcpy: source and destination overlap\nОбласти памяти перекрываются — используйте memmove', n);
    m.copy(a[0], a[1], k, n); return a[0];
  };
  F.memmove = (m, a, t, n) => { m.copy(a[0], a[1], Number(a[2]), n); return a[0]; };
  F.memcmp = (m, a, t, n) => {
    const k = Number(a[2]);
    m.check(a[0], k, false, n); m.check(a[1], k, false, n);
    for (let i = 0; i < k; i++) { const x = m.u8[a[0] + i], y = m.u8[a[1] + i]; if (x !== y) return x < y ? -1 : 1; }
    return 0;
  };
  F.memchr = (m, a, t, n) => {
    const k = Number(a[2]); m.check(a[0], k, false, n);
    for (let i = 0; i < k; i++) if (m.u8[a[0] + i] === (a[1] & 0xff)) return a[0] + i;
    return 0;
  };
  F.strerror = (m, a) => {
    const txt = ERRNO_TEXT[a[0]] || 'Unknown error';
    if (!m.errStrs) m.errStrs = {};
    if (!m.errStrs[txt]) { const b = enc(txt).concat([0]); const ad = m.allocData(b.length, 1, 3); m.u8.set(b, ad); m.errStrs[txt] = ad; }
    return m.errStrs[txt];
  };
  // Локаль одна — "C", поэтому сравнение по локали совпадает с обычным.
  F.strcoll = (m, a, t, n) => F.strcmp(m, a, t, n);
  F.strxfrm = (m, a, t, n) => {
    const s = S(m, a[1], n), room = Number(a[2]);
    if (room > s.length) m.writeBytes(a[0], s.concat([0]), n);
    return s.length;
  };
  F.strnlen = (m, a, t, n) => Math.min(m.readCString(a[0], n, Number(a[1])).length, Number(a[1]));
  // Копирует до символа c включительно: адрес за ним или NULL, если символа не было.
  F.memccpy = (m, a, t, n) => {
    for (let i = 0; i < Number(a[3]); i++) {
      const v = m.load(a[1] + i, T.uchar, n);
      m.store(a[0] + i, T.uchar, v, n);
      if (v === (a[2] & 0xff)) return a[0] + i + 1;
    }
    return 0;
  };
  // ---- широкие строки
  const W = (m, p, n, max) => readWide(m, p, n, max);
  const cmpUnits = (x, y, len) => { for (let i = 0; i < len; i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p < q ? -1 : 1; if (!p) break; } return 0; };
  F.wcslen = (m, a, t, n) => W(m, a[0], n).length;
  F.wcscpy = (m, a, t, n) => { writeWide(m, a[0], W(m, a[1], n).concat(0), n); return a[0]; };
  F.wcsncpy = (m, a, t, n) => { const k = Number(a[2]), s = W(m, a[1], n, k); while (s.length < k) s.push(0); writeWide(m, a[0], s, n); return a[0]; };
  F.wcscat = (m, a, t, n) => { writeWide(m, a[0] + W(m, a[0], n).length * 2, W(m, a[1], n).concat(0), n); return a[0]; };
  F.wcsncat = (m, a, t, n) => { writeWide(m, a[0] + W(m, a[0], n).length * 2, W(m, a[1], n, Number(a[2])).concat(0), n); return a[0]; };
  F.wcscmp = F.wcscoll = (m, a, t, n) => cmpUnits(W(m, a[0], n), W(m, a[1], n), Infinity);
  F.wcsncmp = (m, a, t, n) => { const k = Number(a[2]); return cmpUnits(W(m, a[0], n, k), W(m, a[1], n, k), k); };
  F.wcschr = (m, a, t, n) => { const i = W(m, a[0], n).concat(0).indexOf(a[1] & 0xffff); return i < 0 ? 0 : a[0] + i * 2; };
  F.wcsrchr = (m, a, t, n) => { const i = W(m, a[0], n).concat(0).lastIndexOf(a[1] & 0xffff); return i < 0 ? 0 : a[0] + i * 2; };
  F.wcsstr = (m, a, t, n) => {
    const s = W(m, a[0], n), x = W(m, a[1], n);
    for (let i = 0; i + x.length <= s.length; i++) if (x.every((c, k) => s[i + k] === c)) return a[0] + i * 2;
    return 0;
  };
  F.wmemcpy = F.wmemmove = (m, a, t, n) => { m.copy(a[0], a[1], Number(a[2]) * 2, n); return a[0]; };
  F.wmemset = (m, a, t, n) => { writeWide(m, a[0], Array(Number(a[2])).fill(a[1] & 0xffff), n); return a[0]; };
  F.wmemcmp = (m, a, t, n) => { for (let i = 0; i < Number(a[2]); i++) { const d = m.load(a[0] + i * 2, T.ushort, n) - m.load(a[1] + i * 2, T.ushort, n); if (d) return d < 0 ? -1 : 1; } return 0; };
  const wideNumber = (parse, finish) => (m, a, t, n) => {
    const r = parse(W(m, a[0], n).map(narrow), a[2]);
    if (a[1]) m.store(a[1], C.ptr(T.ushort), a[0] + r.end * 2, n);
    return finish(r.v);
  };
  F.wcstol = wideNumber(parseIntPrefix, v => Number(clampI(v, T.long)));
  F.wcstoul = wideNumber(parseIntPrefix, v => Number(clampI(v, T.ulong)));
  F.wcstod = wideNumber(parseFloatPrefix, v => v);
  F.wprintf = (m, a, t, n) => {
    // В формате wprintf %s означает широкую строку, а %S — обычную: наоборот, чем у printf.
    const fmt = W(m, a[0], n).map(narrow), text = String.fromCharCode(...fmt);
    const swapped = text.replace(/%([-+ #0]*[0-9*]*(?:\.[0-9*]*)?)([hl]?)([sScC])/g, (x, flags, len, conv) =>
      '%' + flags + (len ? len + conv.toLowerCase() : (conv === 's' ? 'ls' : conv === 'c' ? 'lc' : conv.toLowerCase())));
    const out = formatPrintf(m, ascii(swapped), new VaList(m, a, t, 1), n, 'wprintf');
    m.write(1, out);
    return out.length;
  };
  F.putwchar = (m, a) => { m.write(1, [narrow(a[0] & 0xffff)]); return a[0] & 0xffff; };
  F.mblen = (m, a, t, n) => { if (!a[0] || Number(a[1]) === 0) return a[0] ? -1 : 0; return m.load(a[0], T.uchar, n) ? 1 : 0; };
  F.mbtowc = (m, a, t, n) => {
    if (!a[1]) return 0;
    if (Number(a[2]) === 0) return -1;
    const c = m.load(a[1], T.uchar, n);
    if (a[0]) m.store(a[0], T.ushort, c, n);
    return c ? 1 : 0;
  };
  F.wctomb = (m, a, t, n) => { if (!a[0]) return 0; const c = a[1] & 0xffff; if (c > 255) return -1; m.store(a[0], T.uchar, c, n); return 1; };
  F.mbstowcs = (m, a, t, n) => {
    const s = S(m, a[1], n);
    if (!a[0]) return s.length;
    const k = Math.min(s.length, Number(a[2]));
    writeWide(m, a[0], s.slice(0, k).concat(k < Number(a[2]) ? 0 : []), n);
    return k;
  };
  F.wcstombs = (m, a, t, n) => {
    const s = W(m, a[1], n);
    if (s.some(c => c > 255)) { setErrno(m, 42); return 0xffffffff; }
    if (!a[0]) return s.length;
    const k = Math.min(s.length, Number(a[2]));
    m.writeBytes(a[0], s.slice(0, k).concat(k < Number(a[2]) ? 0 : []), n);
    return k;
  };
  F.strdup = (m, a, t, n) => { const s = S(m, a[0], n).concat([0]); const p = m.malloc(s.length, n); if (p) m.writeBytes(p, s, n); return p; };

  // ---- ctype (локаль "C": байты > 127 не являются буквами)
  const cls = (f) => (m, a) => { const c = a[0]; return c >= 0 && c < 128 && f(String.fromCharCode(c), c) ? 1 : 0; };
  F.isalpha = cls(ch => /[A-Za-z]/.test(ch));
  F.isdigit = cls(ch => /[0-9]/.test(ch));
  F.isalnum = cls(ch => /[A-Za-z0-9]/.test(ch));
  F.isspace = cls((ch, c) => c === 32 || (c >= 9 && c <= 13));
  F.isupper = cls(ch => /[A-Z]/.test(ch));
  F.islower = cls(ch => /[a-z]/.test(ch));
  F.ispunct = cls((ch, c) => c > 32 && c < 127 && !/[A-Za-z0-9]/.test(ch));
  F.isxdigit = cls(ch => /[0-9A-Fa-f]/.test(ch));
  F.iscntrl = cls((ch, c) => c < 32 || c === 127);
  F.isprint = cls((ch, c) => c >= 32 && c < 127);
  F.isgraph = cls((ch, c) => c > 32 && c < 127);
  F.isblank = cls((ch, c) => c === 32 || c === 9);
  // Классы широких символов: латиница и ASCII, как в локали "C".
  for (const k of ['alpha', 'digit', 'alnum', 'space', 'upper', 'lower', 'punct', 'xdigit', 'cntrl', 'print', 'graph']) {
    F['isw' + k] = (m, a, t, n) => a[0] < 128 ? F['is' + k](m, a, t, n) : 0;
  }
  F.towupper = (m, a) => (a[0] >= 97 && a[0] <= 122) ? a[0] - 32 : a[0];
  F.towlower = (m, a) => (a[0] >= 65 && a[0] <= 90) ? a[0] + 32 : a[0];
  F.toupper = (m, a) => (a[0] >= 97 && a[0] <= 122) ? a[0] - 32 : a[0];
  F.tolower = (m, a) => (a[0] >= 65 && a[0] <= 90) ? a[0] + 32 : a[0];

  // ---- math
  const M1 = { sqrt: Math.sqrt, cbrt: Math.cbrt, fabs: Math.abs, floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, exp2: (x) => Math.pow(2, x),
    log: Math.log, log10: Math.log10, log2: Math.log2,
    round: (x) => x < 0 ? -Math.round(-x) : Math.round(x), rint: (x) => rintEven(x), nearbyint: (x) => rintEven(x),
    asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh, expm1: Math.expm1, log1p: Math.log1p,
    logb: (x) => x === 0 ? -Infinity : Number.isFinite(x) ? expOf(x) : Math.abs(x),
    erf: (x) => x < 0 ? -(1 - erfcPos(-x)) : Math.abs(x) < 2 ? erfSeries(x) : 1 - erfcPos(x),
    erfc: (x) => x < 0 ? 2 - M1.erfc(-x) : x < 2 ? 1 - erfSeries(x) : erfcPos(x),
    tgamma: (x) => gamma(x), lgamma: (x) => lnGamma(x) };
  const M2 = { pow: Math.pow, atan2: Math.atan2, fmod: (x, y) => x % y, hypot: Math.hypot,
    fmin: (x, y) => Number.isNaN(x) ? y : Number.isNaN(y) ? x : Math.min(x, y),
    fmax: (x, y) => Number.isNaN(x) ? y : Number.isNaN(y) ? x : Math.max(x, y),
    fdim: (x, y) => x > y ? x - y : Number.isNaN(x) || Number.isNaN(y) ? NaN : 0,
    copysign: (x, y) => (y < 0 || Object.is(y, -0)) ? -Math.abs(x) : Math.abs(x),
    remainder: (x, y) => { if (y === 0 || !Number.isFinite(x)) return NaN; if (!Number.isFinite(y)) return x; const r = x - rintEven(x / y) * y; return r === 0 && x < 0 ? -0 : r; },
    nextafter: (x, y) => {
      if (Number.isNaN(x) || Number.isNaN(y) || x === y) return x === y ? y : NaN;
      if (x === 0) return y > 0 ? 5e-324 : -5e-324;
      const b = new DataView(new ArrayBuffer(8));
      b.setFloat64(0, x);
      b.setBigInt64(0, b.getBigInt64(0) + ((y > x) === (x > 0) ? 1n : -1n));
      return b.getFloat64(0);
    } };
  /** Округление к ближайшему целому, половины — к чётному (режим округления по умолчанию). */
  function rintEven(x) {
    const f = Math.floor(x), d = x - f;
    const r = d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
    return r === 0 && (x < 0 || Object.is(x, -0)) ? -0 : r;
  }
  /** Двоичный порядок числа: e, для которого 2^e <= |x| < 2^(e+1). */
  function expOf(x) {
    const b = new DataView(new ArrayBuffer(8));
    b.setFloat64(0, x);
    const e = (b.getUint32(0) >>> 20) & 0x7ff;
    return e ? e - 1023 : Math.floor(Math.log2(Math.abs(x)));
  }
  /** erf рядом Тейлора: точно при |x| < 2. */
  function erfSeries(x) {
    let term = x, sum = x;
    for (let k = 1; k < 200 && Math.abs(term) > 1e-18 * Math.abs(sum); k++) { term *= -x * x / k; sum += term / (2 * k + 1); }
    return 2 / Math.sqrt(Math.PI) * sum;
  }
  /** erfc непрерывной дробью: для x >= 2 (при меньших x сходится медленно). */
  function erfcPos(x) {
    if (x < 2) return 1 - erfSeries(x);
    let f = 0;
    for (let k = 120; k > 0; k--) f = k / 2 / (x + f);
    return Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f);
  }
  /* Гамма-функция по Ланцошу (g = 7, 9 коэффициентов); для целых до 171 — точное произведение. */
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lanczosSum(x) { let s = LANCZOS[0]; for (let i = 1; i < 9; i++) s += LANCZOS[i] / (x + i); return s; }
  function gamma(x) {
    if (Number.isInteger(x)) {
      if (x <= 0) return Infinity;
      if (x > 171) return Infinity;
      let r = 1;
      for (let i = 2; i < x; i++) r *= i;
      return r;
    }
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    const y = x - 1, t = y + 7.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, (y + 0.5) / 2) * Math.exp(-t) * Math.pow(t, (y + 0.5) / 2) * lanczosSum(y);
  }
  function lnGamma(x) {
    if (Number.isInteger(x) && x <= 0) return Infinity;
    if (x === 1 || x === 2) return 0;
    if (x < 0.5) return Math.log(Math.abs(Math.PI / Math.sin(Math.PI * x))) - lnGamma(1 - x);
    const y = x - 1, t = y + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(lanczosSum(y));
  }
  /* errno функций math.h, как у MinGW: EDOM (33) — аргумент вне области, ERANGE (34) — результат не помещается. */
  const RANGE = new Set(['exp', 'pow', 'cosh', 'sinh', 'log', 'log10', 'log2', 'log1p', 'atanh', 'expm1']);
  const DOMAIN = new Set(['sqrt', 'log', 'log10', 'log2', 'log1p', 'pow', 'acos', 'asin', 'fmod', 'acosh', 'atanh', 'sin', 'cos', 'tan']);
  const mathErr = (m, name, args, r) => {
    if (args.some(Number.isNaN)) return;
    if (Number.isNaN(r) && DOMAIN.has(name)) setErrno(m, 33);
    else if (!Number.isFinite(r) && args.every(Number.isFinite)) {
      if (name === 'tgamma' || name === 'lgamma') setErrno(m, 33);
      else if (RANGE.has(name)) setErrno(m, 34);
    }
  };
  const addMath = (name, fn, n) => {
    F[name] = (m, a) => { const args = a.slice(0, n).map(Number), r = fn(...args); mathErr(m, name, args, r); return r; };
    if (!(name in MATH_VARIANTS)) return;
    F[name + 'f'] = (m, a) => Math.fround(F[name](m, a));
    F[name + 'l'] = F[name];                       // long double машина считает с точностью double
  };
  for (const k in M1) addMath(k, M1[k], 1);
  for (const k in M2) addMath(k, M2[k], 2);
  addMath('fma', (x, y, z) => x * y + z, 3);
  F.lround = F.lroundf = F.lroundl = (m, a) => (a[0] < 0 ? -Math.round(-a[0]) : Math.round(a[0])) | 0;
  F.llround = (m, a) => BigInt(a[0] < 0 ? -Math.round(-a[0]) : Math.round(a[0]));
  F.lrint = (m, a) => rintEven(a[0]) | 0;
  F.llrint = (m, a) => BigInt(rintEven(a[0]));
  F.ilogb = (m, a) => a[0] === 0 || Number.isNaN(a[0]) ? -2147483648 : Number.isFinite(a[0]) ? expOf(a[0]) : 2147483647;
  F.nan = () => NaN;
  /* nextafterf: следующее число по сетке float, а не double. Общая обёртка addMath считала шаг
     в double и округляла обратно (Math.fround), поэтому nextafterf(1, 2) давал 1, а nextafterf(0, 1) — 0.
     Здесь шаг делается над 32-битным представлением: +1 к целому из битов уходит от нуля, -1 — к нулю. */
  F.nextafterf = (m, a) => {
    const x = Math.fround(a[0]), y = Math.fround(a[1]);
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
    if (x === y) return y;
    if (x === 0) return y > 0 ? 1.401298464324817e-45 : -1.401298464324817e-45;   // FLT_TRUE_MIN
    const b = new DataView(new ArrayBuffer(4));
    b.setFloat32(0, x);
    b.setInt32(0, b.getInt32(0) + ((y > x) === (x > 0) ? 1 : -1));
    return b.getFloat32(0);
  };
  F.signbit = (m, a) => (a[0] < 0 || Object.is(a[0], -0)) ? 1 : 0;
  F.__cvm_fpclassify = (m, a) => {
    const x = Math.abs(a[0]);
    if (Number.isNaN(x)) return 0x0100;
    if (x === Infinity) return 0x0500;
    if (x === 0) return 0x4000;
    return x < (a[1] === 4 ? 1.17549435e-38 : 2.2250738585072014e-308) ? 0x4400 : 0x0400;
  };
  // Умножение на степень двойки — в два приёма, чтобы степень не вышла за границы double раньше результата.
  F.scalbn = (m, a) => { const h = Math.trunc(a[1] / 2); return a[0] * Math.pow(2, h) * Math.pow(2, a[1] - h); };
  F.ldexp = F.ldexpl = (m, a) => { const r = F.scalbn(m, a); if (!Number.isFinite(r) && Number.isFinite(a[0])) setErrno(m, 34); return r; };
  F.ldexpf = (m, a) => Math.fround(F.ldexp(m, a));
  F.modf = (m, a, t, n) => { const ip = Math.trunc(a[0]); m.store(a[1], T.double, ip, n); return a[0] - ip; };
  F.frexp = (m, a, t, n) => {
    const x = a[0];
    if (x === 0 || !Number.isFinite(x)) { m.store(a[1], T.int, 0, n); return x; }
    let e = Math.ceil(Math.log2(Math.abs(x)));
    let f = x / Math.pow(2, e);
    if (Math.abs(f) >= 1) { f /= 2; e++; }
    if (Math.abs(f) < 0.5) { f *= 2; e--; }
    m.store(a[1], T.int, e, n);
    return f;
  };
  F.isnan = (m, a) => Number.isNaN(a[0]) ? 1 : 0;
  F.isinf = (m, a) => (!Number.isFinite(a[0]) && !Number.isNaN(a[0])) ? 1 : 0;
  F.isfinite = (m, a) => Number.isFinite(a[0]) ? 1 : 0;

  // ---- time
  F.time = (m, a, t, n) => { const v = Math.floor(Date.now() / 1000) | 0; if (a[0]) m.store(a[0], T.long, v, n); return v; };
  F.clock = (m) => Math.floor(performance.now() - m.startTime) | 0;
  F.difftime = (m, a) => a[0] - a[1];
  F.localtime = (m, a, t, n) => {
    const secs = m.load(a[0], T.long, n);
    const d = new Date(secs * 1000);
    if (!m.tmBuf) m.tmBuf = m.allocData(36, 4, 2);
    const vals = [d.getSeconds(), d.getMinutes(), d.getHours(), d.getDate(), d.getMonth(), d.getFullYear() - 1900, d.getDay(),
      Math.floor((d - new Date(d.getFullYear(), 0, 1)) / 86400000), 0];
    vals.forEach((v, i) => m.store(m.tmBuf + i * 4, T.int, v, n));
    return m.tmBuf;
  };

  // gmtime возвращает то же место, что localtime: так делает msvcrt.
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const two = (n) => String(n).padStart(2, '0');
  const TM = ['sec', 'min', 'hour', 'mday', 'mon', 'year', 'wday', 'yday', 'isdst'];
  const readTm = (m, p, n) => { const r = {}; TM.forEach((k, i) => { r[k] = m.load(p + i * 4, T.int, n); }); return r; };
  F.gmtime = (m, a, t, n) => {
    const d = new Date(m.load(a[0], T.long, n) * 1000);
    if (!m.tmBuf) m.tmBuf = m.allocData(36, 4, 2);
    const vals = [d.getUTCSeconds(), d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth(), d.getUTCFullYear() - 1900, d.getUTCDay(),
      Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000), 0];
    vals.forEach((v, i) => m.store(m.tmBuf + i * 4, T.int, v, n));
    return m.tmBuf;
  };
  // mktime приводит поля к обычным значениям (32 ноября — это 2 декабря) и записывает день недели и день года.
  F.mktime = (m, a, t, n) => {
    const x = readTm(m, a[0], n);
    const d = new Date(x.year + 1900, x.mon, x.mday, x.hour, x.min, x.sec);
    const yday = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12) - new Date(d.getFullYear(), 0, 1, 12)) / 86400000);
    [d.getSeconds(), d.getMinutes(), d.getHours(), d.getDate(), d.getMonth(), d.getFullYear() - 1900, d.getDay(), yday, isDst(d) ? 1 : 0]
      .forEach((v, i) => m.store(a[0] + i * 4, T.int, v, n));
    return Math.floor(d / 1000) | 0;
  };
  /** Действует ли в момент d летнее время. */
  const isDst = (d) => d.getTimezoneOffset() < Math.max(new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), new Date(d.getFullYear(), 6, 1).getTimezoneOffset());
  const asctimeText = (x) => `${(DAYS[x.wday] || '???').slice(0, 3)} ${(MONTHS[x.mon] || '???').slice(0, 3)} ${two(x.mday)} ${two(x.hour)}:${two(x.min)}:${two(x.sec)} ${x.year + 1900}\n`;
  const staticText = (m, key, text) => {           // строка в статическом буфере библиотеки: её затирает следующий вызов
    if (!m[key]) m[key] = m.allocData(32, 1, 2);
    const b = enc(text).slice(0, 31).concat([0]);
    m.u8.set(b, m[key]);
    return m[key];
  };
  F.asctime = (m, a, t, n) => staticText(m, 'asctimeBuf', asctimeText(readTm(m, a[0], n)));
  F.ctime = (m, a, t, n) => { const p = F.localtime(m, a, t, n); return staticText(m, 'asctimeBuf', asctimeText(readTm(m, p, n))); };
  F.strftime = (m, a, t, n) => {
    const x = readTm(m, a[3], n), fmt = dec(S(m, a[2], n));
    const h12 = x.hour % 12 || 12;
    const date = `${two(x.mon + 1)}/${two(x.mday)}/${two(x.year % 100)}`, time = `${two(x.hour)}:${two(x.min)}:${two(x.sec)}`;
    const week = (first) => two(Math.floor((x.yday + 7 - (x.wday + 7 - first) % 7) / 7));
    const map = { a: () => DAYS[x.wday].slice(0, 3), A: () => DAYS[x.wday], b: () => MONTHS[x.mon].slice(0, 3), B: () => MONTHS[x.mon],
      c: () => date + ' ' + time, d: () => two(x.mday), H: () => two(x.hour), I: () => two(h12), j: () => String(x.yday + 1).padStart(3, '0'),
      m: () => two(x.mon + 1), M: () => two(x.min), p: () => x.hour < 12 ? 'AM' : 'PM', S: () => two(x.sec), U: () => week(0), W: () => week(1),
      w: () => String(x.wday), x: () => date, X: () => time, y: () => two(x.year % 100), Y: () => String(x.year + 1900), z: () => '', Z: () => '', '%': () => '%' };
    let out = '';
    for (let i = 0; i < fmt.length; i++) {
      if (fmt[i] !== '%') { out += fmt[i]; continue; }
      const k = fmt[++i];
      if (!map[k]) { m.warnOnce('strftime', `strftime: conversion '%${k}' is not supported\nСпецификатор появился в C99, библиотека msvcrt его не знает`, n); return 0; }
      out += map[k]();
    }
    const b = enc(out);
    if (b.length >= Number(a[1])) return 0;
    m.writeBytes(a[0], b.concat([0]), n);
    return b.length;
  };

  // ---- прочее
  // Временный файл живёт, пока открыт: имя ему не нужно, но в виртуальной файловой системе оно есть.
  F.tmpnam = (m, a, t, n) => {
    m.tmpCount = (m.tmpCount || 0) + 1;
    const name = enc('\\s' + m.tmpCount.toString(36) + '.').concat([0]);
    if (a[0]) { m.writeBytes(a[0], name, n); return a[0]; }
    return staticText(m, 'tmpnamBuf', dec(name.slice(0, -1)));
  };
  F.tmpfile = (m, a, t, n) => {
    m.tmpCount = (m.tmpCount || 0) + 1;
    const name = ` tmp${m.tmpCount}`, at = m.allocData(32, 1, 2);
    m.u8.set(enc(name).concat([0]), at);
    m.u8.set(enc('w+b').concat([0]), at + 24);
    const f = F.fopen(m, [at, at + 24], [C.ptr(T.char), C.ptr(T.char)], n);
    (m.tmpNames = m.tmpNames || new Set()).add(name);
    return f;
  };
  F.localeconv = (m) => {
    if (!m.lconv) {
      // Десять указателей на строки (первая — ".", остальные пустые) и восемь char со значением CHAR_MAX.
      const str = m.allocData(3, 1, 2);
      m.u8.set([46, 0, 0], str);
      m.lconv = m.allocData(48, 4, 2);
      for (let i = 0; i < 10; i++) m.dv.setUint32(m.lconv + i * 4, i === 0 ? str : str + 1, true);
      m.u8.fill(127, m.lconv + 40, m.lconv + 48);
    }
    return m.lconv;
  };
  F.__cvm_assert = (m, a, t, n) => {
    const expr = dec(S(m, a[0], n));
    m.write(2, enc(`Assertion failed: ${expr}, file ${dec(S(m, a[1], n))}, line ${a[2]}\n`));
    throw new C.ExitSignal(3, true);
  };
  /* setlocale(category, locale): машина знает только локаль "C". Возвращает адрес строки "C"
     (создаётся один раз в данных программы) для запроса текущей локали (locale == NULL), для "C",
     "POSIX" и "" (локаль пользователя — у машины тоже "C"). Любое другое имя — NULL, как msvcrt
     и glibc для неизвестной локали; локаль при этом не меняется. */
  F.setlocale = (m, a, t, n) => {
    if (a[1]) {
      const name = dec(S(m, a[1], n));
      if (name !== '' && name !== 'C' && name !== 'POSIX') return 0;
    }
    if (!m.localeStr) { const b = enc('C').concat([0]); m.localeStr = m.allocData(b.length, 1, 3); m.u8.set(b, m.localeStr); }
    return m.localeStr;
  };
  F.SetConsoleOutputCP = () => 1;
  F.SetConsoleCP = () => 1;
  F.Sleep = () => {};
  // Ждать машине незачем: программа идёт без пауз. Номер процесса условный.
  F.sleep = F.usleep = () => 0;
  F.getpid = () => 4242;

  /* ============================== проверка форматов при компиляции */
  const FMT_FUNCS = { printf: 0, fprintf: 1, sprintf: 1, snprintf: 2, scanf: 0, fscanf: 1, sscanf: 1 };

  function parseFormatSpecs(bytes, isScan) {
    const specs = [];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] !== 37) continue;
      i++;
      if (bytes[i] === 37) continue;
      const sp = { stars: 0, suppress: false, len: '', conv: '' };
      if (isScan) {
        if (bytes[i] === 42) { sp.suppress = true; i++; }
        while (bytes[i] >= 48 && bytes[i] <= 57) i++;
      } else {
        while ([45, 43, 32, 35, 48].includes(bytes[i])) i++;
        if (bytes[i] === 42) { sp.stars++; i++; } else while (bytes[i] >= 48 && bytes[i] <= 57) i++;
        if (bytes[i] === 46) { i++; if (bytes[i] === 42) { sp.stars++; i++; } else while (bytes[i] >= 48 && bytes[i] <= 57) i++; }
      }
      const ls = i;
      while ([104, 108, 106, 122, 116, 76, 113].includes(bytes[i])) i++;
      sp.len = String.fromCharCode(...bytes.slice(ls, i));
      sp.conv = String.fromCharCode(bytes[i] || 0);
      if (isScan && sp.conv === '[') { i++; if (bytes[i] === 94) i++; if (bytes[i] === 93) i++; while (i < bytes.length && bytes[i] !== 93) i++; }
      specs.push(sp);
    }
    return specs;
  }

  function checkCall(name, args, tok, warn) {
    if (!(name in FMT_FUNCS)) return;
    const fi = FMT_FUNCS[name];
    const f = args[fi];
    if (!f) return;
    if (f.k !== 'str') {
      if (name === 'printf' && args.length === 1 && isPtr(C.decayT(f.type))) warn('format not a string literal and no format arguments\nprintf(s) опасен: если в s встретится %, программа сломается. Пишите printf("%s", s)', tok);
      return;
    }
    const isScan = name.includes('scanf');
    const specs = parseFormatSpecs(f.lit.bytes, isScan);
    let ai = fi + 1;
    const need = specs.reduce((s, sp) => s + sp.stars + (sp.suppress ? 0 : 1), 0);
    for (const sp of specs) {
      for (let k = 0; k < sp.stars; k++) {
        const a = args[ai++];
        if (a && !isInt(a.type)) warn(`${name}: field width '*' expects argument of type 'int'\n«*» в формате ожидает int`, a.tok || tok);
      }
      if (sp.suppress) continue;
      const a = args[ai++];
      if (!a) break;
      const at = C.decayT(a.type);
      const A = unq(at);
      const spec = '%' + sp.len + sp.conv;
      const where = a.tok || tok;
      if (isScan) {
        if (A.kind !== 'ptr') {
          const nm = a.k === 'id' ? a.sym.name : null;
          warn(`format '${spec}' expects a pointer, but argument has type '${tn(at)}'\nscanf нужен адрес переменной.${nm ? ` Напишите &${nm}` : ' Не забыт ли знак &?'}`, where);
          continue;
        }
        const to = unq(A.to);
        let ok = true, want = '';
        if ('diuoxXn'.includes(sp.conv)) {
          const size = sp.len === 'hh' ? 1 : sp.len === 'h' ? 2 : (sp.len === 'll' || sp.len === 'j') ? 8 : 4;
          ok = isInt(to) && (unq(intOf(to)).size === size);
          want = (sp.len === 'hh' ? 'char' : sp.len === 'h' ? 'short' : sp.len === 'll' ? 'long long' : sp.len === 'l' ? 'long' : 'int') + ' *';
          if (sp.conv !== 'd' && sp.conv !== 'i' && sp.conv !== 'n') want = 'unsigned ' + want;
        } else if ('feEgGaA'.includes(sp.conv)) {
          const dbl = sp.len === 'l' || sp.len === 'L';
          ok = to.kind === 'float' && (dbl ? to.size >= 8 : to.size === 4);
          want = dbl ? 'double *' : 'float *';
          if (!ok && to.kind === 'float' && !dbl) { warn(`format '${spec}' expects argument of type 'float *', but argument has type '${tn(at)}'\nДля переменной double в scanf нужен формат %lf`, where); continue; }
          if (!ok && to.kind === 'float' && dbl) { warn(`format '${spec}' expects argument of type 'double *', but argument has type '${tn(at)}'\nДля переменной float нужен формат %f`, where); continue; }
        } else if (sp.conv === 's' || sp.conv === '[' || sp.conv === 'c') {
          ok = isInt(to) && to.size === 1;
          want = 'char *';
        }
        if (!ok) warn(`format '${spec}' expects argument of type '${want}', but argument has type '${tn(at)}'\nТип аргумента не совпадает со спецификатором`, where);
      } else {
        let ok = true, want = '';
        if ('dic'.includes(sp.conv) || 'uoxXb'.includes(sp.conv)) {
          const wide = sp.len === 'll' || sp.len === 'j' || sp.len === 'q';
          ok = isInt(A) && (wide ? unq(intOf(A)).size === 8 : unq(intOf(A)).size <= 4);
          want = wide ? 'long long' : sp.len === 'l' ? 'long' : 'int';
          if (!ok && isFloat(A)) { warn(`format '${spec}' expects argument of type 'int', but argument has type '${tn(at)}'\n${spec} печатает целое число — вместо значения будет «мусор». Для вещественных используйте %f или приведите к int`, where); continue; }
          if (!ok && isInt(A) && unq(intOf(A)).size === 8) { warn(`format '${spec}' expects argument of type 'int', but argument has type '${tn(at)}'\nДля ${tn(at)} нужен формат %lld (или %llu)`, where); continue; }
        } else if ('feEgGaA'.includes(sp.conv)) {
          ok = isFloat(A);
          want = 'double';
          if (!ok && isInt(A)) { warn(`format '${spec}' expects argument of type 'double', but argument has type '${tn(at)}'\n${spec} печатает вещественное число, а передано целое — будет «мусор». Используйте %d или приведите к double: (double)x`, where); continue; }
        } else if (sp.conv === 's') {
          const wide = sp.len === 'l';
          ok = A.kind === 'ptr' && isInt(A.to) && unq(A.to).size === (wide ? 2 : 1);
          want = wide ? 'wchar_t *' : 'char *';
          if (!ok && isInt(A) && a.k === 'num' && a.text && a.text[0] === "'") { warn(`format '%s' expects argument of type 'char *', but argument has type 'int'\nПередан символ ${a.text}, а не строка. Для одного символа используйте %c`, where); continue; }
        } else if (sp.conv === 'p') {
          ok = A.kind === 'ptr';
          want = 'void *';
        } else if (sp.conv === 'n') { ok = A.kind === 'ptr'; want = 'int *'; }
        if (!ok) warn(`format '${spec}' expects argument of type '${want}', but argument has type '${tn(at)}'\nТип аргумента не совпадает со спецификатором`, where);
      }
    }
    const given = args.length - fi - 1;
    if (given < need) warn(`too few arguments for format\nВ строке формата ${need} спецификатор(ов), а аргументов ${given}`, tok);
    else if (given > need) warn(`too many arguments for format\nАргументов (${given}) больше, чем спецификаторов в строке формата (${need})`, tok);
  }

  /* ============================================ инициализация машины */
  function init(m) {
    m.seed = 1;
    m.errno = 0;
    m.startTime = performance.now();
    m.fsStart = new Map(Object.entries(m.opts.files instanceof Map ? {} : m.opts.files || {}));   // какими файлы были до запуска
    m.fs = m.opts.files instanceof Map ? m.opts.files : new Map(Object.entries(m.opts.files || {}).map(([k, v]) => [k, Array.from(new TextEncoder().encode(v))]));
    const mk = (kind) => {
      const f = newFile(m, { kind, name: kind, read: kind === 'stdin', write: kind !== 'stdin' });
      const v = m.allocData(4, 4, 2);
      m.dv.setUint32(v, f, true);
      return { f, v };
    };
    const si = mk('stdin'), so = mk('stdout'), se = mk('stderr');
    m.stdinStream = m.files.get(si.f);
    m.libVars = { stdin: si.v, stdout: so.v, stderr: se.v };
    const ev = m.allocData(4, 4, 2);
    m.zero(ev, 4);
    m.libVars.errno = ev;
  }

  C.libc = {
    headers, funcs: F, init, closeAll,
    globals: { stdin: m => m.libVars.stdin, stdout: m => m.libVars.stdout, stderr: m => m.libVars.stderr, errno: m => m.libVars.errno },
    knownFunction, knownMacro: (n) => MACRO_HEADER.get(n) || null, checkCall,
  };

  /* ===================================================== API */

  /** Компиляция: {prog, warnings} или исключение CError. */
  /**
   * Компонует несколько разобранных файлов в одну программу: объявления связываются с определениями из других
   * файлов, имена static остаются внутри своего. Ошибки — «multiple definition» и «undefined reference», как у ld.
   */
  C.link = function (progs) {
    const defs = new Map();            // имя с внешней связью -> определение
    for (const p of progs) {
      const strong = new Set(p.globals.filter(g => g.k === 'var').map(g => g.sym.name));
      for (const [name, s] of p.global.ord) {
        const isDef = s.kind === 'func' ? !!s.body : s.kind === 'var' && s.storage === 'global' && strong.has(name);
        if (!isDef || s.storage === 'static') continue;
        if (defs.has(name)) throw new C.CError(`multiple definition of '${name}'\nИмя «${name}» определено в двух файлах. Определение должно быть одно, остальные файлы получают объявление (extern или прототип) из заголовка`, s.tok.line, s.tok.col);
        defs.set(name, s);
      }
    }
    const all = { globals: [], functions: new Map(), strings: [], statics: [], warnings: [], main: null, global: progs[0].global };
    for (const p of progs) {
      for (const [name, s] of p.global.ord) {
        if (s.kind !== 'func' && s.kind !== 'var') continue;
        if (s.storage === 'static' || (s.kind === 'func' ? s.body : defs.get(name) === s)) continue;
        const d = defs.get(name);
        if (d && d !== s) { s.link = d; continue; }
        // stdin, stdout, stderr и errno определены в самой машине, а не в файлах программы.
        if (s.used && !s.builtin && !(name in F) && !(name in C.libc.globals)) {
          throw new C.CError(`undefined reference to '${name}'\n«${name}» объявлено, но не определено ни в одном файле программы`, s.tok.line, s.tok.col);
        }
      }
      for (const lit of p.strings) { lit.id = all.strings.length; all.strings.push(lit); }
      all.globals.push(...p.globals);
      all.statics.push(...p.statics);
      all.warnings.push(...p.warnings);
      for (const [n, f] of p.functions) if (!all.functions.has(n)) all.functions.set(n, f);
    }
    const main = defs.get('main');
    all.main = main && main.kind === 'func' ? main : null;
    return all;
  };

  /** Разбирает программу из нескольких файлов: каждый .c отдельно, затем компоновка. */
  function compileFiles(parts, std) {
    const userFiles = new Map(parts.map(p => [p.name, p]));
    const progs = [], warnings = [];
    for (const p of parts) {
      if (!p.name.endsWith('.c')) continue;
      const pp = C.preprocess(p.text, { headers, file: p.name, userFiles, std });
      const prog = C.parse(pp.tokens, {
        knownFunction, knownMacro: (n) => MACRO_HEADER.get(n) || null, checkCall, isBuiltin: (n) => n in F, userFiles, std,
      });
      warnings.push(...pp.warnings, ...prog.warnings);
      progs.push(prog);
    }
    if (!progs.length) throw new C.CError('no source files\nВ программе нет ни одного файла .c', 1, 1);
    // Предупреждение из заголовка повторилось бы для каждого файла, который его включает.
    const seen = new Set();
    const unique = warnings.filter(w => { const k = w.line + w.msg; return !seen.has(k) && seen.add(k); });
    return { prog: C.link(progs), warnings: unique.sort((a, b) => a.line - b.line) };
  }

  /** Компилирует программу. std — 'c23' или не задан (C11, как у gcc учебника). */
  C.compile = function (src, std) {
    const parts = C.splitFiles(src);
    if (C.usesBoard(src)) return compileFiles((parts || [{ name: 'main.c', text: src, line: 1 }]).concat(C.boardParts()), std);
    if (parts) return compileFiles(parts, std);
    const pp = C.preprocess(src, { headers, std });
    const prog = C.parse(pp.tokens, {
      knownFunction, knownMacro: (n) => MACRO_HEADER.get(n) || null, checkCall,
      isBuiltin: (n) => n in F, std,
    });
    if (/\bgets\s*\(/.test(src) && prog.global.find && !prog.global.find('gets')) {
      // gets не объявлен в stdio.h намеренно
    }
    const warnings = pp.warnings.concat(prog.warnings).sort((a, b) => a.line - b.line);
    return { prog, warnings };
  };

  /**
   * Сеанс выполнения программы — для пошагового режима и для запуска «кусками».
   */
  class Session {
    constructor(src, opts) {
      opts = opts || {};
      this.output = [];       // [{text, stream}]
      this.runtimeWarnings = [];
      const comp = C.compile(src, opts.std);
      this.compileWarnings = comp.warnings;
      this.machine = new C.Machine(comp.prog, {
        stdin: opts.stdin || '', files: opts.files, args: opts.args, argv0: opts.argv0,
        onOut: (text, stream) => { this.output.push({ text, stream }); opts.onOut && opts.onOut(text, stream); },
        onWarn: (w) => { this.runtimeWarnings.push(w); opts.onWarn && opts.onWarn(w); },
      });
      this.gen = this.machine.start();
      this.done = false;
      this.exitCode = null;
      this.error = null;
      this.lastEvent = null;
    }
    /** Выполняет до maxSteps шагов. Возвращает true, если программа завершилась. */
    run(maxSteps) {
      if (this.done) return true;
      try {
        for (let i = 0; i < maxSteps; i++) {
          const r = this.gen.next();
          if (r.done) { this.done = true; this.exitCode = r.value; this.machine.flush(); return true; }
          this.lastEvent = r.value;
        }
      } catch (e) {
        this.done = true;
        this.machine.flush();
        if (e instanceof C.ExitSignal) { this.exitCode = e.code; return true; }
        if (e instanceof RangeError) {
          this.error = new CError(`stack overflow: recursion is too deep (${this.machine.frames.length} nested calls)\nПроверьте условие выхода из рекурсии. Учебная машина допускает около тысячи вложенных вызовов; настоящая программа — больше, но стек тоже конечен`, this.machine.line, 0, 'runtime');
          return true;
        }
        this.error = e instanceof CError ? e : new CError('internal error: ' + (e && e.message), this.machine.line, 0, 'runtime');
        if (!(e instanceof CError)) console.error(e);
        return true;
      }
      return false;
    }
    step() { return this.run(1); }
    /** Файлы, которые программа создала или изменила: [{ name, bytes }]. */
    files() {
      const out = [];
      for (const [name, data] of this.machine.fs) {
        if (this.machine.tmpNames && this.machine.tmpNames.has(name)) continue;     // файлы tmpfile исчезают сами
        const old = this.machine.fsStart.get(name);
        if (old != null && dec(data) === old) continue;
        out.push({ name, bytes: Uint8Array.from(data) });
      }
      return out.sort((a, b) => a.name < b.name ? -1 : 1);
    }
    stdout() { return this.output.filter(o => o.stream === 'stdout').map(o => o.text).join(''); }
  }
  C.Session = Session;

  /** Синхронный запуск (для тестов). */
  C.runSync = function (src, stdin, opts) {
    opts = opts || {};
    let s;
    try { s = new Session(src, { stdin, files: opts.files, args: opts.args, argv0: opts.argv0, std: opts.std }); }
    catch (e) {
      if (e instanceof CError) return { ok: false, stage: 'compile', error: e, stdout: '', warnings: [] };
      throw e;
    }
    const limit = opts.maxSteps || 5e6;
    const finished = s.run(limit);
    return {
      ok: finished && !s.error, stage: s.error ? 'runtime' : 'run',
      error: s.error || (finished ? null : new CError('time limit exceeded\nПрограмма выполняется слишком долго — возможно, бесконечный цикл', s.machine.line, 0, 'runtime')),
      stdout: s.stdout(), stderr: s.output.filter(o => o.stream === 'stderr').map(o => o.text).join(''),
      exitCode: s.exitCode, warnings: s.compileWarnings, runtimeWarnings: s.runtimeWarnings, steps: s.machine.steps, files: s.files(),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
