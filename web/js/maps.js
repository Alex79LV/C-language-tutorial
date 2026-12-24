/* Карты языка Си — две отдельные страницы учебника:
     #/flow/<id>  блок-схемы конструкций с пошаговым проходом примера (renderFlow);
     #/deps/<id>  граф зависимостей понятий языка, их ключевых слов и функций (renderDeps).
   Файл состоит из данных (CHARTS, GROUPS, CONCEPTS) и кода, который рисует их в SVG.
   Программы на Си здесь не выполняются: шаги примеров записаны заранее в поле trace.
   Наружу выдаётся объект window.Maps; маршруты и контекст ctx задаёт app.js. */
'use strict';
(function () {
  // Экранирует текст для вставки в HTML: подписи содержат <, > и & из кода на Си.
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Пространство имён SVG: через обычный createElement элементы SVG не рисуются.
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* =================================================================== данные блок-схем
     Поля схемы: id (входит в адрес страницы), group и title (список слева), lessons (id уроков),
     desc (пояснение в Markdown), code (строки примера), nodes, edges, trace.

     Узел:  [id, форма, текст, колонка, строка, строка кода]
            форма: start | end — начало и конец, proc — действие, cond — условие,
                   io — ввод-вывод, call — вызов функции;
            колонка и строка — место в сетке, допускаются дробные значения;
            строка кода — индекс в code с нуля, -1 — узел ни одной строке не соответствует.
     Ребро: [откуда, куда, {fp, tp, via, label, dash}]
            fp, tp — сторона выхода и входа: t верх, b низ, l лево, r право (по умолчанию b -> t);
            via    — промежуточные точки [колонка, строка] той же сетки, нужны для обходов и обратных
                     рёбер циклов; label — подпись; dash — пунктир.
     Трасса: "узел:пояснение|узел:пояснение|..." — по шагу на элемент. Соседние шаги не обязаны
            соединяться ребром: например, возврат из рекурсии подсвечивает только узел. */
  const CHARTS = [
    {
      id: 'build', group: 'Program', title: 'Build pipeline',
      lessons: ['first-program', 'compiler-errors', 'prototypes', 'preprocessor-intro', 'separate-files', 'building', 'kr-4-3'],
      desc: 'Как исходный текст становится программой. Препроцессор подставляет заголовки и макросы, компилятор переводит Си в ассемблер, ассемблер — в объектный файл с машинным кодом, компоновщик собирает объектные файлы и библиотеку в исполняемый файл. Обычно `gcc hello.c` делает всё сразу; по шагам это команды справа.',
      code: [
        'gcc -E hello.c -o hello.i    # preprocess',
        'gcc -S hello.i -o hello.s    # compile to assembly',
        'gcc -c hello.s -o hello.o    # assemble',
        'gcc hello.o -o hello.exe     # link',
      ],
      nodes: [
        ['src', 'io', 'hello.c', 1, 0, -1],
        ['pp', 'proc', 'preprocessor', 1, 1, 0],
        ['cc', 'proc', 'compiler', 1, 2, 1],
        ['as', 'proc', 'assembler', 1, 3, 2],
        ['ld', 'proc', 'linker', 1, 4, 3],
        ['exe', 'end', 'hello.exe', 1, 5, -1],
        ['hdr', 'io', 'stdio.h', 2.25, 1, -1],
        ['lib', 'io', 'C library', 2.25, 4, -1],
      ],
      edges: [
        ['src', 'pp'], ['pp', 'cc', { label: 'hello.i' }], ['cc', 'as', { label: 'hello.s' }], ['as', 'ld', { label: 'hello.o' }],
        ['ld', 'exe'], ['hdr', 'pp', { fp: 'l', tp: 'r', label: '#include' }], ['lib', 'ld', { fp: 'l', tp: 'r', label: 'printf …' }],
      ],
      trace: 'src:Исходный текст: обычный текстовый файл с кодом на Си.|hdr:#include <stdio.h> — препроцессор вставит текст этого заголовка.|pp:Препроцессор: подставляет заголовки и макросы, убирает комментарии. Результат — тоже Си, файл hello.i.|cc:Компилятор проверяет типы и синтаксис (здесь появляются ошибки и предупреждения) и переводит программу на язык ассемблера.|as:Ассемблер превращает ассемблерный текст в машинный код — объектный файл hello.o. Вызовы printf в нём ещё не связаны с кодом.|lib:Код printf и других функций лежит в библиотеке Си.|ld:Компоновщик соединяет объектные файлы с библиотекой и находит адрес каждой функции. Ошибка «undefined reference» — отсюда.|exe:Готовый исполняемый файл.',
    },
    {
      id: 'if', group: 'Branching', title: 'if',
      lessons: ['if-statement', 'kr-3-1'],
      desc: 'Условие вычисляется; если результат не ноль, выполняется инструкция (или блок `{ }`), иначе она пропускается. В любом случае программа продолжается со следующей инструкции.',
      code: ['int x = 7;', 'if (x > 5)', '    printf("big\\n");', 'printf("done\\n");'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['a', 'proc', 'int x = 7', 1, 1, 0],
        ['c', 'cond', 'x > 5', 1, 2, 1],
        ['t', 'io', 'printf("big")', 2, 3, 2],
        ['d', 'io', 'printf("done")', 1, 4, 3],
        ['e', 'end', 'end', 1, 5, -1],
      ],
      edges: [['s', 'a'], ['a', 'c'], ['c', 't', { fp: 'r', label: 'true' }], ['c', 'd', { label: 'false' }], ['t', 'd', { tp: 'r' }], ['d', 'e']],
      trace: 's:Начало.|a:x = 7.|c:Проверка: 7 > 5 — истина (1).|t:Ветка «истина»: печатает big.|d:Выполнение продолжается после if: печатает done.|e:Конец.',
    },
    {
      id: 'if-else', group: 'Branching', title: 'if-else',
      lessons: ['if-statement', 'kr-3-1'],
      desc: 'Ровно одна из двух веток выполняется всегда. `else` относится к ближайшему `if` без `else` — при вложенных `if` ставьте фигурные скобки. Условная операция `c ? a : b` — та же развилка, но внутри выражения.',
      code: ['int x = 3;', 'if (x % 2 == 0)', '    puts("even");', 'else', '    puts("odd");', 'puts("done");'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['a', 'proc', 'int x = 3', 1, 1, 0],
        ['c', 'cond', 'x % 2 == 0', 1, 2, 1],
        ['t', 'io', 'puts("even")', 2, 3, 2],
        ['f', 'io', 'puts("odd")', 0, 3, 4],
        ['d', 'io', 'puts("done")', 1, 4, 5],
        ['e', 'end', 'end', 1, 5, -1],
      ],
      edges: [['s', 'a'], ['a', 'c'], ['c', 't', { fp: 'r', label: 'true' }], ['c', 'f', { fp: 'l', label: 'false' }],
        ['t', 'd', { tp: 'r' }], ['f', 'd', { tp: 'l' }], ['d', 'e']],
      trace: 's:Начало.|a:x = 3.|c:3 % 2 == 0 → 1 == 0 — ложь.|f:Ветка else: печатает odd. Ветка «истина» пропущена.|d:Обе ветки сходятся здесь: печатает done.|e:Конец.',
    },
    {
      id: 'else-if', group: 'Branching', title: 'else-if chain',
      lessons: ['else-if', 'kr-3-1'],
      desc: 'Цепочка проверяется сверху вниз, и выполняется ветка **первого** истинного условия; остальные даже не проверяются. Последний `else` ловит все оставшиеся случаи. Порядок условий важен: `score >= 60` поставленное первым поймало бы и 95.',
      code: ['int score = 72;', 'char grade;', 'if (score >= 90)', "    grade = 'A';", 'else if (score >= 75)', "    grade = 'B';", 'else if (score >= 60)', "    grade = 'C';", 'else', "    grade = 'F';", 'printf("%c\\n", grade);'],
      nodes: [
        ['s', 'start', 'start', 0, 0, -1],
        ['a', 'proc', 'score = 72', 0, 1, 0],
        ['c1', 'cond', 'score >= 90', 0, 2, 2],
        ['g1', 'proc', "grade = 'A'", 1, 2, 3],
        ['c2', 'cond', 'score >= 75', 0, 3, 4],
        ['g2', 'proc', "grade = 'B'", 1, 3, 5],
        ['c3', 'cond', 'score >= 60', 0, 4, 6],
        ['g3', 'proc', "grade = 'C'", 1, 4, 7],
        ['g4', 'proc', "grade = 'F'", 0, 5, 9],
        ['p', 'io', 'printf(grade)', 0, 6, 10],
        ['e', 'end', 'end', 0, 7, -1],
      ],
      edges: [['s', 'a'], ['a', 'c1'],
        ['c1', 'g1', { fp: 'r', tp: 'l', label: 'true' }], ['c1', 'c2', { label: 'false' }],
        ['c2', 'g2', { fp: 'r', tp: 'l', label: 'true' }], ['c2', 'c3', { label: 'false' }],
        ['c3', 'g3', { fp: 'r', tp: 'l', label: 'true' }], ['c3', 'g4', { label: 'false' }],
        ['g1', 'p', { fp: 'r', tp: 'r', via: [[1.75, 2], [1.75, 6]] }], ['g2', 'p', { fp: 'r', tp: 'r', via: [[1.75, 3], [1.75, 6]] }],
        ['g3', 'p', { fp: 'r', tp: 'r', via: [[1.75, 4], [1.75, 6]] }], ['g4', 'p'], ['p', 'e']],
      trace: "s:Начало.|a:score = 72.|c1:72 >= 90 — ложь, идём к следующему условию.|c2:72 >= 75 — ложь.|c3:72 >= 60 — истина.|g3:grade = 'C'. Оставшийся else пропускается.|p:Печатает C.|e:Конец.",
    },
    {
      id: 'switch', group: 'Branching', title: 'switch with break',
      lessons: ['switch-statement', 'kr-3-2'],
      desc: '`switch` сравнивает целое значение с константами `case` и **переходит** на совпавшую метку; `default` — если совпадений нет. `break` выходит из `switch`. По смыслу это цепочка проверок на равенство, которую компилятор часто превращает в таблицу переходов.',
      code: ['int n = 2;', 'switch (n) {', 'case 1:  puts("one");   break;', 'case 2:  puts("two");   break;', 'default: puts("other"); break;', '}', 'puts("done");'],
      nodes: [
        ['s', 'start', 'start', 0, 0, -1],
        ['a', 'proc', 'int n = 2', 0, 1, 0],
        ['q1', 'cond', 'n == 1', 0, 2, 2],
        ['o1', 'io', 'puts("one")', 1, 2, 2],
        ['q2', 'cond', 'n == 2', 0, 3, 3],
        ['o2', 'io', 'puts("two")', 1, 3, 3],
        ['o3', 'io', 'puts("other")', 0, 4, 4],
        ['d', 'io', 'puts("done")', 0, 5, 6],
        ['e', 'end', 'end', 0, 6, -1],
      ],
      edges: [['s', 'a'], ['a', 'q1'],
        ['q1', 'o1', { fp: 'r', tp: 'l', label: 'case 1' }], ['q1', 'q2'],
        ['q2', 'o2', { fp: 'r', tp: 'l', label: 'case 2' }], ['q2', 'o3', { label: 'default' }],
        ['o1', 'd', { fp: 'r', tp: 'r', via: [[1.75, 2], [1.75, 5]], label: 'break' }],
        ['o2', 'd', { fp: 'r', tp: 'r', via: [[1.75, 3], [1.75, 5]], label: 'break' }],
        ['o3', 'd', { label: 'break' }], ['d', 'e']],
      trace: 's:Начало.|a:n = 2.|q1:Метка case 1 не совпадает.|q2:Совпала метка case 2 — переход сюда.|o2:Печатает two, затем break выходит из switch.|d:Печатает done.|e:Конец.',
    },
    {
      id: 'switch-fall', group: 'Branching', title: 'switch fall-through',
      lessons: ['switch-statement', 'kr-3-2'],
      desc: 'Без `break` выполнение **проваливается** в следующий `case` — метки только точки входа, а не границы. Иногда это делают намеренно (несколько меток на одно действие), но чаще это ошибка. gcc с `-Wextra` предупреждает: `this statement may fall through`.',
      code: ['int n = 2;', 'switch (n) {', 'case 1: puts("one");', 'case 2: puts("two");', 'case 3: puts("three");', '}', 'puts("done");'],
      nodes: [
        ['s', 'start', 'start', 0, 0, -1],
        ['a', 'proc', 'int n = 2', 0, 1, 0],
        ['q1', 'cond', 'n == 1', 0, 2, 2],
        ['o1', 'io', 'puts("one")', 1, 2, 2],
        ['q2', 'cond', 'n == 2', 0, 3, 3],
        ['o2', 'io', 'puts("two")', 1, 3, 3],
        ['q3', 'cond', 'n == 3', 0, 4, 4],
        ['o3', 'io', 'puts("three")', 1, 4, 4],
        ['d', 'io', 'puts("done")', 0, 5, 6],
        ['e', 'end', 'end', 0, 6, -1],
      ],
      edges: [['s', 'a'], ['a', 'q1'],
        ['q1', 'o1', { fp: 'r', tp: 'l', label: 'case 1' }], ['q1', 'q2'],
        ['q2', 'o2', { fp: 'r', tp: 'l', label: 'case 2' }], ['q2', 'q3'],
        ['q3', 'o3', { fp: 'r', tp: 'l', label: 'case 3' }], ['q3', 'd', { label: 'no match' }],
        ['o1', 'o2', { label: 'no break', dash: true }], ['o2', 'o3', { label: 'no break', dash: true }],
        ['o3', 'd', { tp: 'r' }], ['d', 'e']],
      trace: 's:Начало.|a:n = 2.|q1:case 1 не совпадает.|q2:Совпала метка case 2 — переход сюда.|o2:Печатает two. break нет…|o3:…поэтому выполнение проваливается в case 3: печатает three.|d:Печатает done.|e:Конец. Вывод: two, three, done.',
    },
    {
      id: 'while', group: 'Loops', title: 'while',
      lessons: ['while-loop', 'kr-1-2', 'kr-3-3'],
      desc: 'Условие проверяется **перед** каждым повтором. Если оно ложно с самого начала, тело не выполнится ни разу. В теле что-то должно менять условие, иначе цикл бесконечный.',
      code: ['int i = 0;', 'while (i < 3) {', '    printf("%d\\n", i);', '    i++;', '}', 'puts("done");'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['a', 'proc', 'int i = 0', 1, 1, 0],
        ['c', 'cond', 'i < 3', 1, 2, 1],
        ['b', 'io', 'printf(i)', 1, 3, 2],
        ['inc', 'proc', 'i++', 1, 4, 3],
        ['d', 'io', 'puts("done")', 2.2, 3, 5],
        ['e', 'end', 'end', 2.2, 4, -1],
      ],
      edges: [['s', 'a'], ['a', 'c'], ['c', 'b', { label: 'true' }], ['b', 'inc'],
        ['inc', 'c', { fp: 'l', tp: 'l', via: [[0.35, 4], [0.35, 2]], label: 'repeat' }],
        ['c', 'd', { fp: 'r', label: 'false' }], ['d', 'e']],
      trace: 's:Начало.|a:i = 0.|c:0 < 3 — истина, входим в тело.|b:Печатает 0.|inc:i = 1.|c:1 < 3 — истина.|b:Печатает 1.|inc:i = 2.|c:2 < 3 — истина.|b:Печатает 2.|inc:i = 3.|c:3 < 3 — ложь, цикл закончен.|d:Печатает done.|e:Конец.',
    },
    {
      id: 'do-while', group: 'Loops', title: 'do-while',
      lessons: ['do-while-loop', 'kr-3-3'],
      desc: 'Условие проверяется **после** тела, поэтому тело выполняется хотя бы один раз. Типичное применение — ввод с повтором, пока значение не станет правильным. После `while (...)` нужна точка с запятой.',
      code: ['int n;', 'do {', '    printf("enter 1-9: ");', '    scanf("%d", &n);', '} while (n < 1 || n > 9);', 'printf("ok: %d\\n", n);'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['p', 'io', 'printf("enter")', 1, 1, 2],
        ['r', 'io', 'scanf -> n', 1, 2, 3],
        ['c', 'cond', 'n < 1 || n > 9', 1, 3, 4],
        ['o', 'io', 'printf("ok")', 1, 4, 5],
        ['e', 'end', 'end', 1, 5, -1],
      ],
      edges: [['s', 'p'], ['p', 'r'], ['r', 'c'],
        ['c', 'p', { fp: 'l', tp: 'l', via: [[0.2, 3], [0.2, 1]], label: 'true' }],
        ['c', 'o', { label: 'false' }], ['o', 'e']],
      trace: 's:Начало. Ввод: 0, 12, 5.|p:Тело выполняется сразу, без проверки: приглашение.|r:Прочитано n = 0.|c:0 < 1 — истина: значение плохое, повторяем.|p:Приглашение ещё раз.|r:n = 12.|c:12 > 9 — истина, повторяем.|p:Приглашение.|r:n = 5.|c:5 < 1 || 5 > 9 — ложь, выходим из цикла.|o:Печатает ok: 5.|e:Конец.',
    },
    {
      id: 'for', group: 'Loops', title: 'for',
      lessons: ['for-loop', 'kr-1-2', 'kr-3-3'],
      desc: '`for (init; cond; step) body` — то же, что `init; while (cond) { body step; }`. Инициализация выполняется один раз, условие — перед каждым повтором, шаг — **после** тела. Переменная, объявленная в `init` (C99), видна только внутри цикла.',
      code: ['int sum = 0;', 'for (int i = 1; i <= 3; i++)', '    sum += i;', 'printf("%d\\n", sum);'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['a', 'proc', 'int sum = 0', 1, 1, 0],
        ['init', 'proc', 'int i = 1', 1, 2, 1],
        ['c', 'cond', 'i <= 3', 1, 3, 1],
        ['b', 'proc', 'sum += i', 1, 4, 2],
        ['inc', 'proc', 'i++', 1, 5, 1],
        ['p', 'io', 'printf(sum)', 2.2, 4, 3],
        ['e', 'end', 'end', 2.2, 5, -1],
      ],
      edges: [['s', 'a'], ['a', 'init', { label: 'once' }], ['init', 'c'], ['c', 'b', { label: 'true' }], ['b', 'inc'],
        ['inc', 'c', { fp: 'l', tp: 'l', via: [[0.35, 5], [0.35, 3]] }],
        ['c', 'p', { fp: 'r', label: 'false' }], ['p', 'e']],
      trace: 's:Начало.|a:sum = 0.|init:Инициализация выполняется один раз: i = 1.|c:1 <= 3 — истина.|b:sum = 1.|inc:Шаг после тела: i = 2.|c:2 <= 3 — истина.|b:sum = 3.|inc:i = 3.|c:3 <= 3 — истина.|b:sum = 6.|inc:i = 4.|c:4 <= 3 — ложь, выход.|p:Печатает 6.|e:Конец.',
    },
    {
      id: 'break', group: 'Loops', title: 'break in a loop',
      lessons: ['break-continue', 'kr-3-4'],
      desc: '`break` немедленно выходит из ближайшего цикла (или `switch`). Шаг цикла и проверка условия при этом не выполняются, поэтому после выхода `i` указывает на найденный элемент. Из вложенных циклов `break` выходит только на один уровень.',
      code: ['int a[] = {4, 8, 15, 16, 23};', 'int i;', 'for (i = 0; i < 5; i++)', '    if (a[i] == 15)', '        break;', 'printf("index %d\\n", i);'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['init', 'proc', 'i = 0', 1, 1, 2],
        ['c', 'cond', 'i < 5', 1, 2, 2],
        ['f', 'cond', 'a[i] == 15', 1, 3, 3],
        ['inc', 'proc', 'i++', 1, 4, 2],
        ['p', 'io', 'printf(i)', 2.05, 5, 5],
        ['e', 'end', 'end', 2.05, 6, -1],
      ],
      edges: [['s', 'init'], ['init', 'c'], ['c', 'f', { label: 'true' }], ['f', 'inc', { label: 'false' }],
        ['inc', 'c', { fp: 'l', tp: 'l', via: [[0.35, 4], [0.35, 2]] }],
        ['f', 'p', { fp: 'r', label: 'break' }],
        ['c', 'p', { fp: 'r', tp: 'r', via: [[2.75, 2], [2.75, 5]], label: 'false' }], ['p', 'e']],
      trace: 's:Начало.|init:i = 0.|c:0 < 5.|f:a[0] = 4, не 15.|inc:i = 1.|c:1 < 5.|f:a[1] = 8, не 15.|inc:i = 2.|c:2 < 5.|f:a[2] = 15 — нашли! break.|p:Сразу после цикла, i++ не выполнялся: печатает index 2.|e:Конец.',
    },
    {
      id: 'continue', group: 'Loops', title: 'continue in for',
      lessons: ['break-continue', 'kr-3-4'],
      desc: '`continue` пропускает остаток тела и переходит к следующему повтору. В `for` это **шаг** (`i++`), а в `while` — сразу проверка условия. Поэтому `continue` в `while` легко превращает цикл в бесконечный, если шаг стоит в конце тела.',
      code: ['for (int i = 1; i <= 4; i++) {', '    if (i % 2 == 0)', '        continue;', '    printf("%d ", i);', '}'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['init', 'proc', 'int i = 1', 1, 1, 0],
        ['c', 'cond', 'i <= 4', 1, 2, 0],
        ['f', 'cond', 'i % 2 == 0', 1, 3, 1],
        ['p', 'io', 'printf(i)', 1, 4, 3],
        ['inc', 'proc', 'i++', 1, 5, 0],
        ['e', 'end', 'end', 2.4, 6, -1],
      ],
      edges: [['s', 'init'], ['init', 'c'], ['c', 'f', { label: 'true' }], ['f', 'p', { label: 'false' }], ['p', 'inc'],
        ['f', 'inc', { fp: 'r', tp: 'r', via: [[1.8, 3], [1.8, 5]], label: 'continue' }],
        ['inc', 'c', { fp: 'l', tp: 'l', via: [[0.35, 5], [0.35, 2]] }],
        ['c', 'e', { fp: 'r', label: 'false' }]],
      trace: 's:Начало.|init:i = 1.|c:1 <= 4.|f:1 % 2 == 0 — ложь.|p:Печатает 1.|inc:i = 2.|c:2 <= 4.|f:2 % 2 == 0 — истина: continue.|inc:printf пропущен, но шаг i++ выполняется: i = 3.|c:3 <= 4.|f:Ложь.|p:Печатает 3.|inc:i = 4.|c:4 <= 4.|f:Истина: continue.|inc:i = 5.|c:5 <= 4 — ложь, выход.|e:Вывод: 1 3.',
    },
    {
      id: 'goto', group: 'Jumps', title: 'goto for cleanup',
      lessons: ['break-continue', 'file-errors', 'kr-3-4'],
      desc: 'Единственное общепринятое применение `goto` — выход при ошибке с освобождением ресурсов в обратном порядке (так написано ядро Linux). Метки стоят перед кодом очистки, и каждая ошибка прыгает туда, где освобождается уже полученное.',
      code: ['FILE *f = fopen("data.txt", "r");', 'if (f == NULL)', '    goto fail;', 'char *buf = malloc(100);', 'if (buf == NULL)', '    goto close_file;', 'work(f, buf);', 'free(buf);', 'close_file:', '    fclose(f);', 'fail:', '    return;'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['o', 'io', 'f = fopen(...)', 1, 1, 0],
        ['c1', 'cond', 'f == NULL', 1, 2, 1],
        ['m', 'proc', 'buf = malloc(100)', 1, 3, 3],
        ['c2', 'cond', 'buf == NULL', 1, 4, 4],
        ['w', 'call', 'work; free(buf)', 1, 5, 6],
        ['cl', 'proc', 'fclose(f)', 1, 6, 9],
        ['r', 'end', 'return', 1, 7, 11],
      ],
      edges: [['s', 'o'], ['o', 'c1'], ['c1', 'm', { label: 'false' }], ['m', 'c2'], ['c2', 'w', { label: 'false' }], ['w', 'cl'], ['cl', 'r'],
        ['c2', 'cl', { fp: 'r', tp: 'r', via: [[2.05, 4], [2.05, 6]], label: 'goto close_file' }],
        ['c1', 'r', { fp: 'r', tp: 'r', via: [[2.75, 2], [2.75, 7]], label: 'goto fail' }]],
      trace: 's:Начало.|o:Файл открылся.|c1:f не NULL — продолжаем.|m:malloc вернул NULL: памяти нет.|c2:buf == NULL — goto close_file.|cl:Файл открыт, его нужно закрыть: fclose. Работа и free пропущены.|r:Метка fail: возврат. Все полученные ресурсы освобождены.',
    },
    {
      id: 'call', group: 'Functions', title: 'function call',
      lessons: ['function-basics', 'call-stack', 'kr-1-4', 'kr-4-1'],
      desc: 'Вызов вычисляет аргументы, копирует их в параметры (передача по значению), создаёт кадр стека и переходит к телу функции. `return` вычисляет результат, уничтожает кадр и возвращает управление в точку вызова.',
      code: ['int square(int x)', '{', '    return x * x;', '}', '', 'int main(void)', '{', '    int r = square(5);', '    printf("%d\\n", r);', '    return 0;', '}'],
      nodes: [
        ['s', 'start', 'main()', 0, 0, 5],
        ['c', 'call', 'square(5)', 0, 1, 7],
        ['a', 'proc', 'r = result', 0, 2, 7],
        ['p', 'io', 'printf(r)', 0, 3, 8],
        ['e', 'end', 'return 0', 0, 4, 9],
        ['fs', 'start', 'square(x)', 2, 1, 0],
        ['fr', 'end', 'return x * x', 2, 2, 2],
      ],
      edges: [['s', 'c'], ['c', 'fs', { fp: 'r', tp: 'l', label: 'x = 5' }], ['fs', 'fr'],
        ['fr', 'a', { fp: 'l', tp: 'r', label: '25' }], ['a', 'p'], ['p', 'e']],
      trace: 's:Программа начинается с main.|c:Вызов square(5): аргумент 5 вычислен.|fs:Новый кадр стека: параметр x = 5 — копия аргумента.|fr:return 5 * 5 = 25. Кадр square уничтожается.|a:Управление вернулось в main: r = 25.|p:Печатает 25.|e:main возвращает 0 — программа завершена успешно.',
    },
    {
      id: 'recursion', group: 'Functions', title: 'recursion',
      lessons: ['recursion', 'kr-4-4'],
      desc: 'Функция вызывает саму себя для меньшей задачи. Каждый вызов получает **свой** кадр стека со своим `n`. Нужен базовый случай без рекурсии, иначе стек переполнится. Результаты собираются на обратном пути, когда вызовы возвращаются.',
      code: ['int fact(int n)', '{', '    if (n <= 1)', '        return 1;', '    return n * fact(n - 1);', '}'],
      nodes: [
        ['s', 'start', 'fact(n)', 1, 0, 0],
        ['c', 'cond', 'n <= 1', 1, 1, 2],
        ['r1', 'end', 'return 1', 2.2, 1, 3],
        ['rec', 'call', 'fact(n - 1)', 1, 2, 4],
        ['r2', 'end', 'return n * result', 1, 3, 4],
      ],
      edges: [['s', 'c'], ['c', 'r1', { fp: 'r', tp: 'l', label: 'true' }], ['c', 'rec', { label: 'false' }], ['rec', 'r2'],
        ['rec', 's', { fp: 'l', tp: 'l', via: [[0.2, 2], [0.2, 0]], label: 'calls itself', dash: true }]],
      trace: 's:fact(3): кадр 1, n = 3.|c:3 <= 1 — ложь.|rec:Вызов fact(2); кадр 1 ждёт.|s:fact(2): кадр 2, n = 2.|c:Ложь.|rec:Вызов fact(1); кадры 1 и 2 ждут.|s:fact(1): кадр 3, n = 1.|c:1 <= 1 — базовый случай.|r1:return 1. Кадр 3 уничтожен.|rec:Кадр 2 получил результат 1.|r2:return 2 * 1 = 2. Кадр 2 уничтожен.|rec:Кадр 1 получил 2.|r2:return 3 * 2 = 6. Ответ: 6.',
    },
    {
      id: 'and', group: 'Expressions', title: '&& short-circuit',
      lessons: ['logical-operators', 'kr-2-2', 'ptr-1-2'],
      desc: '`a && b`: если `a` ложно, результат уже известен (0), и `b` **не вычисляется**. Поэтому `p != NULL && *p > 0` безопасно. Для `a || b` наоборот: если `a` истинно, `b` пропускается. Битовые `&` и `|` вычисляют оба операнда всегда.',
      code: ['int *p = NULL;', 'if (p != NULL && *p > 0)', '    puts("positive");', 'puts("done");'],
      nodes: [
        ['s', 'start', 'start', 1, 0, -1],
        ['a', 'proc', 'p = NULL', 1, 1, 0],
        ['c1', 'cond', 'p != NULL', 1, 2, 1],
        ['c2', 'cond', '*p > 0', 1, 3, 1],
        ['t', 'io', 'puts("positive")', 2.2, 4, 2],
        ['d', 'io', 'puts("done")', 1, 5, 3],
        ['e', 'end', 'end', 1, 6, -1],
      ],
      edges: [['s', 'a'], ['a', 'c1'], ['c1', 'c2', { label: 'true' }],
        ['c1', 'd', { fp: 'l', tp: 'l', via: [[0.2, 2], [0.2, 5]], label: 'false: skip *p' }],
        ['c2', 't', { fp: 'r', label: 'true' }], ['c2', 'd', { label: 'false' }], ['t', 'd', { tp: 'r' }], ['d', 'e']],
      trace: 's:Начало.|a:p = NULL.|c1:p != NULL — ложь. Значит, всё && ложно.|d:*p > 0 не вычислялось — разыменования NULL не было. Печатает done.|e:Конец.',
    },
  ];

  /* =================================================================== данные графа зависимостей
     GROUPS: ключ группы -> подпись в легенде. Ключ входит и в CSS-класс g-<ключ>, который задаёт цвет. */
  const GROUPS = {
    basics: 'Basics', control: 'Control flow', func: 'Functions', data: 'Data structures',
    ptr: 'Pointers', mem: 'Memory', io: 'Input / output', pre: 'Preprocessor', bits: 'Bits & hardware',
  };
  /* Понятие: [id, группа, название, зависимости, команды, уроки, описание].
     Зависимости — id понятий, которые нужно знать до этого. Циклов в них быть не должно:
     на этом держатся рекурсивный расчёт уровней и порядок изучения.
     Команды — ключевые слова, операции и функции; по ним, кроме названия, работает поиск. */
  const CONCEPTS = [
    ['program', 'basics', 'Структура программы', [], ['main', '#include', 'return', '{ }', ';'], ['what-is-c', 'first-program', 'kr-1-1'], 'Программа — набор функций; выполнение начинается с `main`. Заголовки подключаются через `#include`.'],
    ['types', 'basics', 'Типы данных', ['program'], ['int', 'char', 'short', 'long', 'float', 'double', 'signed', 'unsigned', '_Bool', 'void'], ['integer-types', 'floating-types', 'chars', 'kr-2-1'], 'Тип задаёт размер объекта, диапазон значений и набор операций.'],
    ['variables', 'basics', 'Переменные', ['types'], ['declaration', 'initialization', '='], ['variables', 'kr-1-2'], 'Именованный объект в памяти. Объявляется с типом; локальную переменную нужно инициализировать до чтения.'],
    ['constants', 'basics', 'Константы и литералы', ['types'], ['const', '0x1F', "'a'", '"text"', '10u', '1.5f'], ['constants', 'kr-2-1'], 'Числовые, символьные и строковые литералы, суффиксы типов, `const`-переменные.'],
    ['operators', 'basics', 'Операции и выражения', ['variables', 'constants'], ['+ - * / %', '++ --', '== != < >', '&& || !', '?:', 'sizeof', ',', '+= -='], ['operators', 'warmup-2', 'logical-operators', 'kr-2-2', 'kr-2-3', 'kr-2-4'], 'Выражения строятся из операций с приоритетами и ассоциативностью. Порядок вычисления операндов чаще всего не определён.'],
    ['conversions', 'basics', 'Преобразования типов', ['operators'], ['(type)', 'integer promotion', 'usual arithmetic conversions'], ['safe-integers', 'kr-2-2', 'ptr-3-2', 'emb-1-2'], 'Неявные расширения и преобразования в выражениях, явное приведение `(type)`. Ловушка: смешивание signed и unsigned.'],
    ['io', 'io', 'printf и scanf', ['variables'], ['printf', 'scanf', 'putchar', 'getchar', 'puts', 'EOF'], ['printf', 'scanf', 'char-loops', 'kr-1-3', 'kr-7-1', 'kr-7-3', 'kr-weak-1'], 'Форматированный вывод и ввод через стандартные потоки `stdout` и `stdin`.'],
    ['if', 'control', 'Ветвление if / else', ['operators'], ['if', 'else'], ['if-statement', 'else-if', 'kr-3-1', 'kr-weak-2'], 'Выполняет одну из веток в зависимости от условия. Ноль — ложь, любое другое значение — истина.'],
    ['switch', 'control', 'switch', ['if'], ['switch', 'case', 'default', 'break'], ['switch-statement', 'kr-3-2', 'emb-1-3'], 'Многовариантный переход по целому значению. Без `break` выполнение проваливается в следующий `case`.'],
    ['loops', 'control', 'Циклы', ['operators'], ['while', 'for', 'do'], ['while-loop', 'for-loop', 'do-while-loop', 'nested-loops', 'warmup-3', 'kr-1-2', 'kr-3-3'], 'Повторение с проверкой условия до (`while`, `for`) или после тела (`do-while`).'],
    ['jumps', 'control', 'break, continue, goto', ['loops', 'switch'], ['break', 'continue', 'goto', 'labels'], ['break-continue', 'kr-3-4', 'emb-1-3'], 'Досрочный выход из цикла, переход к следующему повтору, переход на метку.'],
    ['functions', 'func', 'Функции', ['operators'], ['return', 'void', 'prototype', 'parameters'], ['function-basics', 'parameters-return', 'prototypes', 'call-stack', 'decomposition', 'warmup-4', 'kr-1-4', 'kr-4-1'], 'Именованный фрагмент кода с параметрами и результатом. Аргументы передаются по значению.'],
    ['scope', 'func', 'Область видимости и static', ['functions'], ['static', 'extern', 'auto', 'register', 'block scope'], ['scope-lifetime', 'kr-4-2', 'kr-4-3'], 'Где имя видно и сколько живёт объект: локальные, глобальные, `static`-переменные.'],
    ['recursion', 'func', 'Рекурсия', ['functions', 'if'], ['base case', 'call stack'], ['recursion', 'kr-4-4', 'emb-1-4'], 'Функция вызывает саму себя; каждый вызов имеет свой кадр стека.'],
    ['preprocessor', 'pre', 'Препроцессор', ['program', 'constants'], ['#define', '#include', '#if', '#ifdef', '#ifndef', '#endif', '#undef', '#', '##'], ['preprocessor-intro', 'function-macros', 'conditional-compilation', 'macro-tricks', 'kr-4-4', 'emb-1-5', 'kr-weak-2'], 'Текстовая обработка до компиляции: макросы, подключение файлов, условная компиляция.'],
    ['multifile', 'pre', 'Программа из нескольких файлов', ['scope', 'preprocessor'], ['.h', 'extern', 'static', 'include guard', 'linker', 'make'], ['separate-files', 'linkage', 'modules', 'building', 'modules-practice', 'kr-4-3'], 'Заголовки с объявлениями, файлы реализации, раздельная компиляция и компоновка.'],
    ['arrays', 'data', 'Массивы', ['variables', 'loops'], ['a[i]', 'int a[10]', '{1, 2, 3}', 'sizeof a'], ['arrays-intro', 'array-algorithms', 'arrays-functions', 'search-sort', 'kr-1-4'], 'Последовательность элементов одного типа подряд в памяти. Индексы от 0; границы не проверяются.'],
    ['strings', 'data', 'Строки', ['arrays', 'io'], ["'\\0'", 'strlen', 'strcpy', 'strcmp', 'strcat', 'fgets'], ['strings-intro', 'string-input', 'string-functions', 'string-processing', 'string-numbers', 'text-parsing', 'kr-1-5', 'kr-5-3'], 'Массив `char`, оканчивающийся нулевым символом. Функции из `<string.h>`.'],
    ['pointers', 'ptr', 'Указатели', ['variables', 'operators'], ['&', '*', 'NULL', 'int *p'], ['pointers-intro', 'warmup-5', 'kr-5-1', 'ptr-1-1', 'ptr-1-2'], 'Переменная, хранящая адрес объекта. `&` берёт адрес, `*` разыменовывает.'],
    ['ptr-params', 'ptr', 'Передача по ссылке, const', ['pointers', 'functions'], ['swap(&a, &b)', 'const int *', 'int *const', 'restrict'], ['pointer-params', 'modern-declarations', 'kr-5-1', 'ptr-1-3'], 'Функция меняет переменные вызывающего через их адреса. `const` защищает данные от изменения.'],
    ['ptr-arith', 'ptr', 'Указатели и массивы', ['pointers', 'arrays'], ['p + i', 'p - q', 'ptrdiff_t', 'a[i] == *(a + i)'], ['pointers-arrays', 'kr-5-2', 'ptr-2-1'], 'Адресная арифметика; имя массива превращается в указатель на первый элемент.'],
    ['ptr-strings', 'ptr', 'Строки через указатели', ['ptr-arith', 'strings'], ['strchr', 'strstr', 'memcpy', 'memset', 'while (*d++ = *s++)'], ['string-pointers', 'kr-5-3', 'ptr-2-3'], 'Проход по строке указателем, функции `<string.h>`, литералы только для чтения.'],
    ['multidim', 'ptr', 'Многомерные массивы', ['ptr-arith'], ['int m[3][4]', 'int (*p)[4]', 'char *names[]'], ['arrays-2d', 'kr-5-4', 'ptr-2-2'], 'Массивы массивов, указатель на строку матрицы, массивы указателей.'],
    ['ptrptr', 'ptr', 'Указатели на указатели, argv', ['ptr-params', 'multidim'], ['**', 'argc', 'argv', 'char **'], ['string-arrays', 'kr-5-5', 'ptr-3-1'], 'Изменение указателя вызывающего, аргументы командной строки, приём «указатель на ссылку».'],
    ['func-ptr', 'ptr', 'Указатели на функции', ['functions', 'pointers'], ['int (*f)(int)', 'typedef', 'dispatch table'], ['kr-5-6', 'ptr-3-3'], 'Адрес функции в переменной: обратные вызовы, таблицы обработчиков, сложные объявления.'],
    ['void-ptr', 'mem', 'void * и приведение', ['pointers', 'conversions'], ['void *', '(unsigned char *)', 'memcpy', 'strict aliasing'], ['ptr-3-2'], 'Указатель без типа для обобщённых функций; просмотр байтов объекта.'],
    ['callbacks', 'func', 'Обобщённые функции, qsort', ['func-ptr', 'void-ptr'], ['qsort', 'bsearch', 'comparator'], ['ptr-3-3'], 'Функция получает данные через `void *` и поведение через указатель на функцию.'],
    ['structs', 'data', 'Структуры', ['variables'], ['struct', '.', '{ .x = 1 }'], ['structs-intro', 'structs-functions', 'struct-arrays', 'modern-initializers', 'kr-6-1', 'kr-6-2'], 'Объединение разнотипных полей в один объект. Поля выравниваются, между ними бывают заполнители.'],
    ['struct-ptr', 'data', 'Указатели на структуры', ['structs', 'pointers'], ['->', 'struct node *next'], ['struct-pointers', 'kr-6-2', 'kr-6-3'], 'Доступ к полям через указатель, самоссылающиеся структуры.'],
    ['typedef', 'data', 'typedef', ['structs'], ['typedef'], ['typedef-enum', 'kr-6-4'], 'Новое имя для существующего типа.'],
    ['unions', 'data', 'Объединения', ['structs'], ['union'], ['unions', 'kr-6-5'], 'Поля разделяют одну и ту же память; размер — по наибольшему полю.'],
    ['enums', 'data', 'Перечисления', ['constants'], ['enum'], ['typedef-enum', 'switch-statement', 'kr-2-1'], 'Именованные целые константы.'],
    ['dynamic', 'mem', 'Динамическая память', ['ptr-arith', 'void-ptr'], ['malloc', 'calloc', 'realloc', 'free'], ['malloc-free', 'dynamic-array', 'ptr-3-4', 'kr-8-4', 'emb-1-5', 'kr-weak-3'], 'Память, которая живёт до вызова `free`. Утечки, висячие указатели, двойное освобождение.'],
    ['lists', 'mem', 'Списки и деревья', ['dynamic', 'struct-ptr', 'ptrptr', 'recursion'], ['linked list', 'binary tree', 'hash table'], ['linked-list', 'stack-queue-tree', 'structs-practice', 'kr-6-3', 'kr-6-4', 'ptr-3-1'], 'Связанные структуры данных из узлов в динамической памяти.'],
    ['complexity', 'control', 'Сложность и сортировки', ['arrays', 'recursion'], ['O(n)', 'merge sort', 'quicksort', 'qsort', 'radix sort'], ['search-sort', 'alg-1-1', 'alg-1-2', 'alg-1-3', 'alg-1-4', 'alg-1-5'], 'Как растёт работа с размером данных, быстрые сортировки, двоичный поиск.'],
    ['structures-adv', 'mem', 'Структуры данных', ['lists', 'complexity'], ['hash table', 'heap', 'AVL', 'trie', 'union-find'], ['alg-2-1', 'alg-2-2', 'alg-2-3', 'alg-2-4', 'alg-2-5'], 'Хеш-таблицы, кучи, сбалансированные деревья, непересекающиеся множества.'],
    ['methods', 'func', 'Методы алгоритмов', ['complexity', 'lists'], ['backtracking', 'dynamic programming', 'greedy', 'KMP'], ['alg-3-1', 'alg-3-2', 'alg-3-3', 'alg-3-6'], 'Перебор, динамическое программирование, жадные алгоритмы, поиск в строке.'],
    ['graphs', 'mem', 'Графы', ['structures-adv'], ['BFS', 'DFS', 'Dijkstra', 'topological sort'], ['alg-3-4', 'alg-3-5'], 'Обходы, порядок зависимостей, кратчайшие пути, остовное дерево.'],
    ['flex', 'mem', 'Гибкий массив, VLA', ['dynamic', 'structs', 'multidim'], ['char data[]', 'int a[n]', 'int (*m)[cols]'], ['flexible-arrays'], 'Массивы, длина которых известна только при выполнении: в стеке, в параметрах, в конце структуры.'],
    ['generic', 'func', 'Обобщённый код', ['preprocessor', 'func-ptr', 'void-ptr'], ['_Generic', '_Static_assert', '__typeof__', '##'], ['generic-code'], 'Один текст для разных типов: макросы-шаблоны, выбор по типу, проверки при компиляции.'],
    ['ub', 'basics', 'Неопределённое поведение', ['pointers', 'conversions', 'arrays'], ['-Wall -Wextra', '-fsanitize', 'strict aliasing', 'sequence point'], ['undefined-behavior'], 'Ошибки, для которых стандарт не обещает ничего, и способы их находить.'],
    ['cert', 'basics', 'Безопасный код (CERT C)', ['ub', 'conversions', 'strings', 'dynamic'], ['INT30-C', 'STR31-C', 'MEM30-C', 'FIO30-C', 'ERR34-C', 'trust boundary', 'snprintf', 'strtol'], ['des-4-1', 'des-4-2', 'des-4-3', 'des-4-4', 'des-4-5'], 'Правила SEI CERT C: проверка на границе доверия, заворот и переполнение целых, место для терминатора, время жизни памяти, строка формата, разбор чисел.'],
    ['standards', 'basics', 'Стандарты языка', ['program'], ['-std=c11', '__STDC_VERSION__', 'constexpr', 'nullptr', 'auto'], ['c-standards', 'c23-tour'], 'C89, C99, C11, C17, C23: что в каком появилось.'],
    ['files', 'io', 'Файлы', ['io', 'struct-ptr'], ['FILE *', 'fopen', 'fclose', 'fgets', 'fputs', 'fprintf', 'fscanf', 'fread', 'fwrite', 'fseek'], ['files-intro', 'file-reading', 'file-writing', 'text-data', 'binary-files', 'random-access', 'files-practice', 'kr-7-4', 'kr-7-5'], 'Потоки ввода-вывода: текстовые и двоичные файлы.'],
    ['errors', 'io', 'Ошибки и завершение', ['files'], ['stderr', 'exit', 'perror', 'errno', 'ferror'], ['file-errors', 'kr-7-4'], 'Сообщения об ошибках в `stderr`, коды завершения, `errno`.'],
    ['varargs', 'func', 'Переменное число аргументов', ['functions', 'pointers'], ['...', 'va_list', 'va_start', 'va_arg', 'va_end', 'vprintf'], ['varargs', 'kr-7-2'], 'Функции вроде `printf` с `<stdarg.h>`.'],
    ['sysio', 'io', 'Системные вызовы', ['files', 'arrays'], ['read', 'write', 'open', 'close', 'lseek', 'stat', 'opendir'], ['kr-8-1', 'kr-8-2', 'kr-8-3'], 'Низкоуровневый ввод-вывод через дескрипторы (POSIX).'],
    ['bitops', 'bits', 'Битовые операции', ['operators', 'types'], ['&', '|', '^', '~', '<<', '>>'], ['binary-numbers', 'bit-operators', 'bit-shifts', 'kr-2-3', 'bits-1-1', 'bits-1-2'], 'Операции над отдельными битами целых чисел. Только для беззнаковых типов.'],
    ['masks', 'bits', 'Маски и флаги', ['bitops', 'preprocessor'], ['1u << n', '|=', '&= ~', '^=', 'x & m'], ['bit-masks', 'bits-practice', 'bits-1-3', 'bits-2-1', 'bits-2-2'], 'Установка, сброс и проверка битов, поля внутри числа, наборы флагов.'],
    ['bitfields', 'bits', 'Битовые поля', ['structs', 'bitops'], ['unsigned x : 3'], ['bit-fields', 'kr-6-5'], 'Поля структуры заданной ширины в битах. Раскладка зависит от компилятора.'],
    ['stdint', 'bits', 'Типы точной ширины', ['types', 'typedef'], ['uint8_t', 'uint16_t', 'uint32_t', 'int16_t', 'PRIu32'], ['binary-numbers', 'safe-integers', 'bits-1-1', 'emb-1-2'], 'Типы из `<stdint.h>` с гарантированным числом бит.'],
    ['endian', 'bits', 'Порядок байтов, упаковка', ['masks', 'void-ptr', 'stdint'], ['little-endian', 'big-endian', 'htonl', 'CRC'], ['bit-packing', 'bits-2-3', 'ptr-3-2'], 'Как многобайтовые числа лежат в памяти и как переносимо собрать их из байтов.'],
    ['ieee754', 'bits', 'Числа IEEE 754', ['types', 'masks', 'bitfields'], ['float', 'double', 'ulp', 'NaN', 'inf', 'subnormal', 'nextafter', 'fpclassify'], ['bits-4-1', 'bits-4-2', 'bits-4-3'], 'Знак, порядок и мантисса по битам, шаг сетки, округление к чётному, сравнение с допуском, особые значения.'],
    ['volatile', 'bits', 'volatile и регистры', ['masks', 'stdint', 'struct-ptr'], ['volatile', 'memory-mapped I/O', 'BSRR', 'W1C'], ['gpio-registers', 'bits-3-1', 'emb-2-3'], 'Доступ к регистрам периферии микроконтроллера.'],
    ['misra', 'bits', 'MISRA C', ['stdint', 'conversions', 'jumps', 'recursion', 'ptr-params', 'preprocessor'], ['mandatory', 'required', 'advisory', 'deviation', 'essential type'], ['emb-1-1', 'emb-1-2', 'emb-1-3', 'emb-1-4', 'emb-1-5', 'emb-1-6'], 'Подмножество Си для ответственных программ: правила, категории и отступления.'],
    ['memory-map', 'mem', 'Секции, стек, запуск', ['scope', 'arrays', 'functions'], ['.data', '.bss', '.rodata', '.noinit', 'stack painting', 'startup code'], ['emb-2-1', 'emb-2-2'], 'Где лежат код, константы и переменные, что выполняется до `main` и сколько нужно стека.'],
    ['interrupts', 'bits', 'Прерывания', ['volatile', 'func-ptr'], ['ISR', 'vector table', 'flag', 'latency'], ['irq-basics', 'emb-2-3'], 'Обработчики, таблица векторов, обмен с главным циклом через флаг.'],
    ['critical', 'bits', 'Критические секции', ['interrupts'], ['irq_save', 'irq_restore', 'ring buffer', 'atomic'], ['emb-2-4'], 'Защита данных, общих для обработчика и главного цикла.'],
    ['efficiency', 'bits', 'Эффективный код', ['stdint', 'arrays'], ['fixed point', 'Q8.8', 'lookup table', '-O2', '-Os'], ['emb-2-5'], 'Целые вместо `float`, таблицы, локальные копии, работа оптимизатора.'],
    ['superloop', 'bits', 'Время и главный цикл', ['interrupts', 'struct-ptr'], ['tick', 'scheduler', 'timeout'], ['timers-tasks', 'emb-2-6'], 'Программа без задержек: тик, тайм-ауты, планировщик по таблице.'],
    ['fsm', 'bits', 'Конечные автоматы', ['superloop', 'enums', 'switch'], ['state', 'event', 'transition', 'debounce'], ['state-machines'], 'Состояния, события и переходы: switch, таблица, подавление дребезга.'],
    ['serial', 'bits', 'Последовательный порт', ['critical', 'strings'], ['UART', 'ring buffer', 'RX', 'TX'], ['uart-protocol'], 'Передача и приём символов, очередь между обработчиком и главным циклом, разбор команд.'],
    ['sensors', 'bits', 'Датчики и АЦП', ['superloop', 'efficiency'], ['ADC', 'average', 'median', 'hysteresis'], ['sensors-adc'], 'Измерения, пересчёт целыми числами, фильтры и два порога.'],
    ['drivers', 'bits', 'Драйверы и слои', ['multifile', 'volatile', 'func-ptr'], ['HAL', 'driver', 'fake', 'unit test'], ['drivers-hal'], 'Отделение логики от регистров, перенос на другую плату, проверка на компьютере.'],
    ['asm', 'mem', 'Ассемблер x86', ['ptr-arith', 'bitops', 'recursion'], ['mov', 'cmp', 'jmp', 'call', 'push', 'eax'], ['asm-1-1', 'asm-1-2', 'asm-1-3', 'asm-1-4', 'asm-1-5', 'asm-1-6'], 'Регистры, память, переходы, стек и вызовы: на каком языке говорит процессор.'],
    ['codegen', 'mem', 'Код компилятора', ['asm', 'structs', 'func-ptr', 'ub'], ['gcc -S', '-O2', 'cdecl', 'ebp'], ['asm-2-1', 'asm-2-2', 'asm-2-3', 'asm-2-4', 'asm-2-5'], 'Во что превращаются выражения, функции и циклы Си, что делает оптимизатор, смешанные программы.'],
    ['reverse', 'mem', 'Реверс-инжиниринг', ['codegen', 'endian'], ['magic', 'strings', 'PE', '.text', '.rdata', 'RVA', 'objdump -h'], ['rev-1-1', 'rev-1-2', 'rev-1-3'], 'Как понять файл без исходника: сигнатура, дамп, строки, энтропия, секции программы и чтение функции по листингу.'],
    ['reliability', 'bits', 'Надёжность прошивки', ['superloop', 'endian', 'errors'], ['watchdog', 'checksum', 'safe state', 'timeout'], ['firmware-reliability', 'embedded-project', 'emb-3-1', 'emb-3-2', 'emb-3-3'], 'Сторожевой таймер, проверка данных, безопасное состояние, хранение настроек.'],
    ['redundancy', 'bits', 'Самопроверка и резерв', ['reliability'], ['march test', 'CRC', 'TMR', 'sanity check'], ['emb-3-4', 'emb-3-5'], 'Проверка памяти и датчиков на ходу, каналы, голосование, проверяющий канал.'],
    ['verification', 'bits', 'Испытания и покрытие', ['reliability', 'ub'], ['branch', 'MC/DC', 'fault injection'], ['emb-3-6'], 'Границы значений, покрытие кода, намеренные неисправности, прослеживаемость требований.'],
    /* Embedded, часть 4 «Периферия и задачи» */
    ['peripherals', 'bits', 'ШИМ и шины', ['drivers', 'endian', 'superloop'], ['PWM', 'duty cycle', 'SPI', 'I2C', 'ACK'], ['emb-4-1', 'emb-4-2'], 'Скважность и таймер со сравнением, обмен по SPI и I2C, байты датчика в число, тайм-ауты шины.'],
    ['nvm', 'bits', 'Флеш и загрузчик', ['reliability', 'endian'], ['EEPROM', 'flash', 'erase', 'wear leveling', 'bootloader'], ['emb-4-3', 'emb-4-7'], 'Стирание страницами, ресурс записи, журнал по кругу, проверка образа, два слота и откат.'],
    ['lowpower', 'bits', 'Сон и энергия', ['interrupts', 'critical'], ['sleep', 'WFI', 'average current', 'tickless'], ['emb-4-4'], 'Режимы сна, средний ток и срок батареи, гонка перед сном, сон без системного тика.'],
    ['control', 'bits', 'ПИД-регулятор', ['sensors', 'efficiency'], ['setpoint', 'PID', 'Q8', 'anti-windup'], ['emb-4-5'], 'Обратная связь, части регулятора, насыщение интеграла, расчёт в целых числах.'],
    ['rtos', 'bits', 'Задачи и ОСРВ', ['superloop', 'critical'], ['task', 'priority', 'queue', 'mutex', 'priority inversion'], ['emb-4-6'], 'Вытеснение, приоритеты и время отклика, очереди и мьютексы, инверсия приоритетов.'],
    /* Embedded, часть 5 «ОСРВ изнутри» */
    ['protothreads', 'bits', 'Протопотоки', ['fsm', 'switch'], ['protothread', 'PT_WAIT_UNTIL', '__LINE__', 'yield'], ['emb-5-1'], 'Задачи без своего стека: продолжение с места остановки через switch и номер строки, переменные в структуре протопотока.'],
    ['rtos-kernel', 'bits', 'Ядро ОСРВ изнутри', ['rtos', 'func-ptr', 'bitops'], ['context switch', 'TCB', 'PendSV', 'tick', 'idle task', 'time slicing'], ['emb-5-2', 'emb-5-3'], 'Контекст и его сохранение, кадр исключения Cortex-M, начальный стек задачи, тик, списки задач, выбор по битовой маске, задержка «на» и «до».'],
    ['rtos-sync', 'bits', 'Синхронизация в ядре', ['rtos-kernel', 'serial'], ['semaphore', 'mutex', 'queue', 'event group', 'notification', 'software timer'], ['emb-5-4', 'emb-5-5', 'emb-5-6'], 'Семафоры со списком ожидания, мьютекс с наследованием, очереди с копированием, программные таймеры, группы событий и уведомления.'],
    ['rtos-sched', 'bits', 'EDF и память ОСРВ', ['rtos-kernel', 'ownership'], ['EDF', 'deadline', 'heap_4', 'memory pool', 'stack high water mark'], ['emb-5-7', 'emb-5-8'], 'Планирование по ближайшему сроку и перегрузка, схемы кучи FreeRTOS, пул блоков, запас стека задачи.'],
    /* Embedded, часть 6 «Устройства» */
    ['hmi', 'bits', 'Клавиатура и индикаторы', ['volatile', 'fsm', 'masks'], ['keypad matrix', 'ghosting', 'seven-segment', 'multiplexing', 'HD44780', 'CGRAM'], ['emb-6-1', 'emb-6-2', 'emb-6-5'], 'Сканирование матрицы и ложные нажатия, дребезг на каждую клавишу, сегменты как биты, динамическая индикация с гашением, дисплей HD44780 в четырёхбитном режиме.'],
    ['motion', 'bits', 'Энкодер и шаговый двигатель', ['masks', 'interrupts', 'superloop'], ['quadrature', 'Gray code', 'detent', 'half step', 'acceleration ramp'], ['emb-6-3', 'emb-6-4'], 'Таблица переходов энкодера, частота опроса, щелчки и ускорение ручки, таблица коммутации, разгон по Остину.'],
    ['int-math', 'bits', 'Математика без float', ['efficiency', 'stdint'], ['binary angle', 'Q15', 'interpolation', 'DDS', 'DTMF', 'isqrt'], ['emb-6-6'], 'Угол в долях оборота, таблица четверти синуса с интерполяцией, аккумулятор фазы, целый корень и сравнение квадратов.'],
    /* Embedded, часть 7 «Cortex-M изнутри» */
    ['cortex-irq', 'bits', 'Исключения Cortex-M', ['interrupts', 'critical', 'rtos-kernel'], ['vector table', 'VTOR', 'NVIC', 'PRIGROUP', 'EXC_RETURN', 'BASEPRI', 'tail-chaining'], ['emb-7-1', 'emb-7-2', 'emb-7-3'], 'Таблица векторов и бит Thumb, перенос таблицы, регистры и приоритеты NVIC, группы, режимы и два стека, EXC_RETURN, маски прерываний.'],
    ['cortex-faults', 'bits', 'Ошибки ядра и MPU', ['cortex-irq', 'reliability'], ['HardFault', 'CFSR', 'HFSR', 'BFAR', 'core dump', '.noinit', 'MPU', 'XN'], ['emb-7-4', 'emb-7-5', 'emb-7-6'], 'MemManage, BusFault, UsageFault и их флаги, разбор кадра после сбоя, адрес в имя функции, дамп в ОЗУ, области MPU и защита стека.'],
    /* Трек Tools, часть 1 «Сборка и make» */
    ['build-pipeline', 'pre', 'Сборка и библиотеки', ['multifile', 'preprocessor'], ['gcc -E', 'gcc -S', 'gcc -c', 'nm', '-Wall', '-O2', '-g', '-D', 'ar', '-l', '.dll'], ['tool-1-1', 'tool-1-2', 'tool-1-3'], 'Этапы сборки, объектные файлы и таблица имён, ключи gcc, статические и динамические библиотеки, порядок -l.'],
    ['make', 'pre', 'make', ['build-pipeline'], ['Makefile', 'rule', '.PHONY', '$@', '$<', '%.o: %.c', 'patsubst', '-MMD', '-j'], ['tool-1-4', 'tool-1-5'], 'Правила и время файлов, ненастоящие цели, переменные, шаблонные правила, зависимости от заголовков, каталог сборки.'],
    ['cmake', 'pre', 'CMake', ['make'], ['CMakeLists.txt', 'add_executable', 'add_library', 'target_link_libraries', 'PRIVATE', 'PUBLIC', 'INTERFACE', 'CMAKE_BUILD_TYPE', 'option', 'ctest', 'install', 'toolchain'], ['tool-2-1', 'tool-2-2', 'tool-2-3', 'tool-2-4', 'tool-2-5'], 'Описание проекта для любого инструмента сборки: цели и библиотеки, требования PRIVATE/PUBLIC/INTERFACE, кэш и типы сборки, тесты, установка, кросс-компиляция.'],
    ['gdb', 'pre', 'Отладчик gdb', ['build-pipeline', 'recursion'], ['break', 'next', 'step', 'backtrace', 'watch', 'print/x', 'x/8xb', 'gdbserver', 'hbreak'], ['tool-3-1', 'tool-3-2', 'tool-3-3', 'tool-3-4', 'tool-3-5'], 'Точки останова и шаги, стек вызовов после падения, условия и точки наблюдения, данные и память, сценарии, удалённая отладка и отладка микроконтроллера.'],
    /* Трек «Проектирование программ» */
    ['error-design', 'func', 'Обработка ошибок', ['errors', 'jumps', 'functions'], ['guard clause', 'goto cleanup', 'status code', 'errno', 'assert'], ['des-1-1', 'des-1-2'], 'Ошибки внутри функции, коды состояния и их имена, что вернуть вызывающему, а что записать в журнал.'],
    ['ownership', 'mem', 'Владение и время жизни', ['dynamic', 'scope'], ['stack first', 'owner', 'pool', 'caller buffer', 'refcount'], ['des-1-3', 'des-1-4', 'des-1-5'], 'Где держать данные, как вернуть результат, кто освобождает память, экземпляры и общий экземпляр.'],
    ['objects', 'func', 'Интерфейсы и объекты', ['multifile', 'struct-ptr', 'func-ptr'], ['handle', 'opaque type', 'self', 'vtable', 'composition'], ['des-2-1', 'des-2-2', 'des-2-3'], 'Ручки, интерфейс из указателей на функции, объекты с инвариантом, наследование и полиморфизм на Си.'],
    ['iterators', 'func', 'Итераторы и наблюдатель', ['callbacks', 'lists'], ['cursor', 'callback', 'void *ctx', 'observer', 'timer'], ['des-2-4', 'des-2-5'], 'Обход без знания устройства контейнера, подписка на события, программные таймеры.'],
    ['testing', 'func', 'Модули, варианты и тесты', ['multifile', 'preprocessor', 'objects'], ['include guard', 'abstraction layer', 'unit test', 'TDD', 'mock'], ['des-3-1', 'des-3-2', 'des-3-3', 'des-3-4', 'des-3-5'], 'Файлы проекта, варианты без #ifdef, тесты, двойники соседей.'],
  ];

  /* =================================================================== общие функции */
  /* Создаёт SVG-элемент tag с атрибутами attrs и, если задан parent, добавляет его туда.
     Возвращает созданный элемент. */
  function svgEl(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  /* Возвращает HTML ссылок на уроки ids. Уроки, которых нет в ctx.lessons, пропускаются,
     чтобы карта не давала битых ссылок, если урок переименуют или уберут из курса. */
  function lessonLinks(ids, ctx) {
    return ids.filter(id => ctx.lessons[id]).map(id =>
      `<a class="map-lesson" href="#/l/${encodeURIComponent(id)}"><span class="num">${esc(ctx.lessonNumber(id))}</span>${esc(ctx.lessons[id].title)}</a>`).join('');
  }
  /* Возвращает HTML кнопки «New window»; hash — адрес карты, который она откроет.
     Обработчик вешает bindNewWindow. */
  function newWindowButton(hash) {
    return `<button class="btn map-newwin" data-hash="${esc(hash)}" title="Open this map in a separate window">
      <svg viewBox="0 0 24 24" width="15" height="15"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>New window</button>`;
  }
  /* Подключает кнопки «New window» внутри root. Адрес берётся из data-hash в момент нажатия,
     поэтому его можно менять после отрисовки (так делает select на странице зависимостей). */
  function bindNewWindow(root) {
    root.querySelectorAll('.map-newwin').forEach(b => b.addEventListener('click', () => {
      const url = location.href.split('#')[0] + b.dataset.hash;
      // Имя «cmap-…» постоянно для каждой карты: повторное нажатие использует уже открытое окно.
      // По этому же имени app.js узнаёт отдельное окно и ставит класс solo.
      const w = window.open(url, 'cmap-' + b.dataset.hash.split('/')[1], 'width=1300,height=880');
      // null означает, что браузер заблокировал всплывающее окно.
      if (w) w.focus();
    }));
  }

  /* =================================================================== страница блок-схем */
  // Сетка схемы в единицах SVG: шаг колонок CW и строк RH, поля PADX и PADY.
  // CH_W — приблизительная ширина знака моноширинного шрифта 12.5px, по ней считается ширина узла.
  const CW = 210, RH = 86, PADX = 30, PADY = 24, CH_W = 7.4;

  /* Считает размер узла n по самой длинной строке его текста; возвращает {w, h} в единицах SVG.
     Ромб условия шире остальных: к его углам места для текста почти не остаётся. */
  function measure(n) {
    const len = Math.max(...n.text.split('\n').map(s => s.length));
    if (n.shape === 'cond') return { w: Math.max(150, len * CH_W * 1.55 + 46), h: 62 };
    if (n.shape === 'start' || n.shape === 'end') return { w: Math.max(96, len * CH_W + 34), h: 36 };
    return { w: Math.max(120, len * CH_W + 32), h: 42 };
  }

  /* Переводит сетку схемы ch в координаты. Возвращает {nodes, width, height}: узлы по id с центром
     (x, y) и размером (w, h) и размер всего рисунка. DOM не трогает. */
  function layoutChart(ch) {
    const nodes = {};
    let maxX = 0, maxY = 0;
    for (const [id, shape, text, col, row, line] of ch.nodes) {
      const n = { id, shape, text, col, row, line, x: PADX + col * CW + CW / 2, y: PADY + row * RH + RH / 2 };
      Object.assign(n, measure(n));
      nodes[id] = n;
      maxX = Math.max(maxX, n.x + n.w / 2);
      maxY = Math.max(maxY, n.y + n.h / 2);
    }
    // Обходные рёбра могут идти правее всех узлов, поэтому ширина учитывает и точки via.
    for (const e of ch.edges) for (const [vx] of (e[2] && e[2].via) || []) maxX = Math.max(maxX, PADX + vx * CW + CW / 2 + 10);
    return { nodes, width: maxX + PADX, height: maxY + PADY };
  }

  /* Возвращает точку [x, y], где ребро касается стороны p (t, b, l, r) узла n.
     У параллелограмма io боковые стороны наклонены, и середина стороны сдвинута на 6 внутрь. */
  function port(n, p) {
    if (p === 't') return [n.x, n.y - n.h / 2];
    if (p === 'b') return [n.x, n.y + n.h / 2];
    if (p === 'l') return [n.x - n.w / 2 + (n.shape === 'io' ? 6 : 0), n.y];
    return [n.x + n.w / 2 - (n.shape === 'io' ? 6 : 0), n.y];
  }

  /* Строит ломаную ребра e из горизонтальных и вертикальных отрезков: от порта fp первого узла через
     точки via к порту tp второго. L — результат layoutChart. Возвращает массив точек [x, y]. */
  function edgePoints(L, e) {
    const [f, t, o = {}] = e;
    const fp = o.fp || 'b', tp = o.tp || 't';
    const a = port(L.nodes[f], fp), b = port(L.nodes[t], tp);
    const via = (o.via || []).map(([c, r]) => [PADX + c * CW + CW / 2, PADY + r * RH + RH / 2]);
    const vert = (p) => p === 't' || p === 'b';
    const pts = [a];
    const chain = [...via, b];
    let cur = a;
    chain.forEach((q, i) => {
      const first = i === 0, last = i === chain.length - 1;
      // Точки не на одной прямой, нужен излом. Где он, решают порты: из верха и низа узла
      // выходим и входим вертикально, из боков — горизонтально.
      if (cur[0] !== q[0] && cur[1] !== q[1]) {
        if (first && last) {
          // Прямое ребро без via: одинаковые направления дают два излома посередине, разные — один угол.
          if (vert(fp) && vert(tp)) { const my = (cur[1] + q[1]) / 2; pts.push([cur[0], my], [q[0], my]); }
          else if (!vert(fp) && !vert(tp)) { const mx = (cur[0] + q[0]) / 2; pts.push([mx, cur[1]], [mx, q[1]]); }
          else if (vert(fp)) pts.push([cur[0], q[1]]);
          else pts.push([q[0], cur[1]]);
        } else if (first) pts.push(vert(fp) ? [cur[0], q[1]] : [q[0], cur[1]]);
        else if (last) pts.push(vert(tp) ? [q[0], cur[1]] : [cur[0], q[1]]);
        else pts.push([q[0], cur[1]]);
      }
      pts.push(q);
      cur = q;
    });
    return pts;
  }

  /* Рисует узел n в группе g: фигуру по форме и текст по центру. Возвращает созданный <g>;
     paint() потом меняет его классы on и seen. */
  function drawNode(g, n) {
    const { x, y, w, h } = n;
    const grp = svgEl('g', { class: `fc-node fc-${n.shape}`, 'data-id': n.id }, g);
    if (n.shape === 'cond') svgEl('polygon', { points: `${x},${y - h / 2} ${x + w / 2},${y} ${x},${y + h / 2} ${x - w / 2},${y}` }, grp);
    else if (n.shape === 'io') svgEl('polygon', { points: `${x - w / 2 + 12},${y - h / 2} ${x + w / 2},${y - h / 2} ${x + w / 2 - 12},${y + h / 2} ${x - w / 2},${y + h / 2}` }, grp);
    else if (n.shape === 'start' || n.shape === 'end') svgEl('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: h / 2 }, grp);
    else {
      svgEl('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 4 }, grp);
      // Вызов функции по традиции блок-схем отмечают двойными боковыми линиями.
      if (n.shape === 'call') {
        svgEl('line', { x1: x - w / 2 + 9, y1: y - h / 2, x2: x - w / 2 + 9, y2: y + h / 2, class: 'fc-inner' }, grp);
        svgEl('line', { x1: x + w / 2 - 9, y1: y - h / 2, x2: x + w / 2 - 9, y2: y + h / 2, class: 'fc-inner' }, grp);
      }
    }
    const lines = n.text.split('\n');
    lines.forEach((s, i) => {
      const t = svgEl('text', { x, y: y + (i - (lines.length - 1) / 2) * 15 + 4.5, 'text-anchor': 'middle' }, grp);
      t.textContent = s;
    });
    return grp;
  }

  /* Рисует схему ch и добавляет её в host. Возвращает {svg, L, nodeEls, edgeEls}:
     раскладку, элементы узлов по id и список рёбер {f, t, el} для подсветки шагов. */
  function renderChartSvg(ch, host) {
    const L = layoutChart(ch);
    const svg = svgEl('svg', { viewBox: `0 0 ${L.width} ${L.height}`, class: 'fc-svg', role: 'img', 'aria-label': `Flowchart: ${ch.title}` });
    svg.style.width = L.width + 'px';
    const defs = svgEl('defs', {}, svg);
    // Наконечников два: цвет маркера задаётся в нём самом, поэтому активному ребру нужен отдельный.
    for (const [idm, cls] of [['fc-arrow', 'fc-arrowhead'], ['fc-arrow-on', 'fc-arrowhead on']]) {
      const m = svgEl('marker', { id: idm, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      svgEl('path', { d: 'M0,0 L10,5 L0,10 z', class: cls }, m);
    }
    // Порядок групп — порядок слоёв: рёбра под узлами, подписи рёбер поверх всего.
    const ge = svgEl('g', {}, svg), gn = svgEl('g', {}, svg), gl = svgEl('g', {}, svg);
    const edgeEls = [];
    for (const e of ch.edges) {
      const pts = edgePoints(L, e);
      const o = e[2] || {};
      const path = svgEl('polyline', { points: pts.map(p => p.join(',')).join(' '), class: 'fc-edge' + (o.dash ? ' dash' : ''), 'marker-end': 'url(#fc-arrow)' }, ge);
      edgeEls.push({ f: e[0], t: e[1], el: path });
      if (o.label) {
        // Подпись ставится у начала ребра, по его первому отрезку: так видно, из какой ветки оно вышло.
        const [p0, p1] = pts;
        const horiz = p0[1] === p1[1];
        const dir = horiz ? Math.sign(p1[0] - p0[0]) || 1 : Math.sign(p1[1] - p0[1]) || 1;
        const lx = horiz ? p0[0] + dir * 8 : p0[0] + 7;
        const ly = horiz ? p0[1] - 7 : p0[1] + dir * 15;
        const t = svgEl('text', { x: lx, y: ly, class: 'fc-label', 'text-anchor': horiz && dir < 0 ? 'end' : 'start' }, gl);
        t.textContent = o.label;
      }
    }
    const nodeEls = {};
    for (const id in L.nodes) nodeEls[id] = drawNode(gn, L.nodes[id]);
    host.appendChild(svg);
    return { svg, L, nodeEls, edgeEls };
  }

  /* Разбирает строку трассы «узел:пояснение|узел:пояснение» в массив шагов {n, note}.
     Разделителем считается только «|», за которым идёт имя узла с двоеточием: в самих пояснениях
     встречается операция «||», и простое split('|') разрезало бы их на несуществующие узлы. */
  function parseTrace(s) {
    return s.split(/\|(?=\w+:)/).map(item => {
      const i = item.indexOf(':');
      return { n: item.slice(0, i), note: item.slice(i + 1) };
    });
  }

  // Таймер автопрохода (Play). Он общий для модуля: при переходе к другой схеме renderFlow
  // останавливает таймер предыдущей.
  let flowTimer = null;
  /* Отрисовывает страницу блок-схем в main. id — схема из CHARTS, при неизвестном берётся первая.
     ctx: lessons, lessonNumber, md и mdInline (разметка Markdown) — передаёт app.js.
     Побочные эффекты: заменяет содержимое main и заголовок вкладки, вешает keydown на document. */
  function renderFlow(main, id, ctx) {
    clearInterval(flowTimer);
    const ch = CHARTS.find(c => c.id === id) || CHARTS[0];
    document.title = `${ch.title} · Flowcharts · C Tutorial`;
    const groups = [...new Set(CHARTS.map(c => c.group))];
    main.innerHTML = `<div class="map-page">
      <div class="map-head"><div><h1>Flowcharts</h1><p class="map-sub">Блок-схемы конструкций языка. Нажимайте <b>Step</b> (или →), чтобы пройти пример по шагам.</p></div>${newWindowButton('#/flow/' + ch.id)}</div>
      <div class="flow-layout">
        <nav class="flow-list" aria-label="Constructs">${groups.map(g => `<div class="flow-group">${esc(g)}</div>` +
          CHARTS.filter(c => c.group === g).map(c => `<a href="#/flow/${c.id}" class="${c.id === ch.id ? 'active' : ''}">${esc(c.title)}</a>`).join('')).join('')}</nav>
        <section class="flow-main">
          <div class="flow-canvas"></div>
          <div class="flow-legend">
            <span><i class="lg lg-start"></i>start / end</span><span><i class="lg lg-proc"></i>statement</span>
            <span><i class="lg lg-cond"></i>condition</span><span><i class="lg lg-io"></i>input / output</span><span><i class="lg lg-call"></i>function call</span>
          </div>
        </section>
        <aside class="flow-side">
          <h2>${esc(ch.title)}</h2>
          <div class="flow-desc">${ctx.md(ch.desc)}</div>
          <div class="flow-code"></div>
          <div class="flow-controls">
            <button class="btn" data-act="reset" title="Back to the start">⏮</button>
            <button class="btn" data-act="back" title="Previous step (←)">◀</button>
            <button class="btn primary" data-act="step" title="Next step (→)">Step ▶</button>
            <button class="btn" data-act="play" title="Play automatically">Play</button>
          </div>
          <div class="flow-note" aria-live="polite"></div>
          ${ch.lessons.length ? `<div class="map-lessons"><b>Lessons</b>${lessonLinks(ch.lessons, ctx)}</div>` : ''}
        </aside>
      </div></div>`;
    const R = renderChartSvg(ch, main.querySelector('.flow-canvas'));
    const codeBox = main.querySelector('.flow-code');
    codeBox.innerHTML = ch.code.map((s, i) => `<div class="fl-line" data-line="${i}"><span class="ln">${i + 1}</span><code>${esc(s) || ' '}</code></div>`).join('');
    const steps = parseTrace(ch.trace);
    const note = main.querySelector('.flow-note');
    // Номер текущего шага; -1 — проход ещё не начат.
    let k = -1;

    /* Приводит схему, код и пояснение в соответствие с шагом k. Подсветка каждый раз строится заново,
       поэтому шаги назад и сброс отдельной обработки не требуют. */
    function paint() {
      Object.values(R.nodeEls).forEach(el => el.classList.remove('on', 'seen'));
      R.edgeEls.forEach(e => { e.el.classList.remove('on'); e.el.setAttribute('marker-end', 'url(#fc-arrow)'); });
      codeBox.querySelectorAll('.fl-line').forEach(l => l.classList.remove('on'));
      for (let i = 0; i < k; i++) R.nodeEls[steps[i].n].classList.add('seen');
      if (k < 0) {
        note.innerHTML = `<span class="step-n">${steps.length} steps</span> Press Step to begin.`;
        return;
      }
      const cur = steps[k];
      R.nodeEls[cur.n].classList.add('on');
      if (k > 0) {
        // Ребра между соседними шагами может не быть (возврат из рекурсии) — тогда светится только узел.
        const e = R.edgeEls.find(x => x.f === steps[k - 1].n && x.t === cur.n);
        if (e) { e.el.classList.add('on'); e.el.setAttribute('marker-end', 'url(#fc-arrow-on)'); }
      }
      const line = R.L.nodes[cur.n].line;
      if (line >= 0) {
        const ln = codeBox.querySelector(`[data-line="${line}"]`);
        if (ln) {
          ln.classList.add('on');
          const top = ln.offsetTop - codeBox.offsetTop;      // прокручиваем только окно кода, а не страницу
          if (top < codeBox.scrollTop || top + ln.offsetHeight > codeBox.scrollTop + codeBox.clientHeight)
            codeBox.scrollTop = top - codeBox.clientHeight / 2;
        }
      }
      note.innerHTML = `<span class="step-n">Step ${k + 1} / ${steps.length}</span> ${ctx.mdInline(cur.note)}`;
    }
    const playBtn = main.querySelector('[data-act="play"]');
    // Останавливает автопроход и возвращает кнопке исходную подпись.
    function stop() { clearInterval(flowTimer); flowTimer = null; playBtn.textContent = 'Play'; }
    /* Выполняет команду a: step, back, reset или play (повторный play — пауза) и перерисовывает шаг.
       Любая ручная команда прерывает автопроход. */
    function act(a) {
      if (a !== 'play') stop();
      if (a === 'step') k = Math.min(k + 1, steps.length - 1);
      else if (a === 'back') k = Math.max(k - 1, -1);
      else if (a === 'reset') k = -1;
      else if (a === 'play') {
        if (flowTimer) { stop(); return; }
        // Play после последнего шага начинает проход сначала.
        if (k >= steps.length - 1) k = -1;
        playBtn.textContent = 'Pause';
        flowTimer = setInterval(() => {
          // Пользователь ушёл со страницы — таймер больше не нужен.
          if (!document.body.contains(playBtn)) { stop(); return; }
          if (k >= steps.length - 1) { stop(); return; }
          k++; paint();
        }, 1100);
      }
      paint();
    }
    main.querySelector('.flow-controls').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b) act(b.dataset.act);
    });
    main.onkeydown = null;
    /* Стрелки ← и → листают шаги. Обработчик висит на document, чтобы работать без фокуса на схеме.
       При уходе со страницы он снимает себя сам при первом же нажатии клавиши. */
    const onKey = (e) => {
      if (!document.body.contains(playBtn)) { document.removeEventListener('keydown', onKey); return; }
      // В полях ввода и редакторе стрелки должны двигать курсор.
      if (e.target.closest && e.target.closest('input, textarea, .CodeMirror')) return;
      if (e.key === 'ArrowRight') { act('step'); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { act('back'); e.preventDefault(); }
    };
    document.addEventListener('keydown', onKey);
    bindNewWindow(main);
    paint();
  }

  /* =================================================================== страница зависимостей */
  // Размеры графа в единицах SVG: ширина и высота узла, шаг колонок и строк, поля.
  // Узел узкий и двухстрочный, чтобы весь граф занимал меньше места по ширине.
  const DW = 146, DH = 44, COLW = 184, ROWH = 56, DPAD = 24;
  const DEFAULT_ZOOM = 0.9;      // меньше текст в узлах уже плохо читается; общий вид даёт кнопка Fit
  const LINE_CHARS = 18;         // столько знаков полужирного текста 12.5px помещается в строку узла

  /* Делит название на одну или две строки по пробелам; возвращает массив строк.
     Слово длиннее строки не разрывается. */
  function wrapTitle(title) {
    if (title.length <= LINE_CHARS) return [title];
    const words = title.split(' ');
    let best = [title], bestLen = title.length;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const len = Math.max(pair[0].length, pair[1].length);
      if (len < bestLen) { best = pair; bestLen = len; }
    }
    return best;
  }

  /* Раскладывает понятия по колонкам и строкам. Возвращает {byId, width, height, levels}: понятия по id
     с координатами центра x, y и списком kids (кто от них зависит), размер рисунка и число уровней. */
  function layoutDeps() {
    const byId = {};
    CONCEPTS.forEach(([id, group, title, deps, cmds, lessons, desc], i) => { byId[id] = { id, group, title, deps, cmds, lessons, desc, i, kids: [] }; });
    for (const n of Object.values(byId)) for (const d of n.deps) byId[d].kids.push(n.id);
    const level = {};
    // Уровень понятия — длина самого длинного пути от корня, с запоминанием в level. Так любая
    // зависимость оказывается левее того, что на ней строится.
    const lv = (id) => level[id] != null ? level[id] : (level[id] = byId[id].deps.length ? 1 + Math.max(...byId[id].deps.map(lv)) : 0);
    Object.keys(byId).forEach(lv);
    const cols = [];
    for (const id in byId) (cols[level[id]] = cols[level[id]] || []).push(id);
    cols.forEach(c => c.sort((a, b) => byId[a].i - byId[b].i));
    const pos = {};
    // Позиция в колонке отсчитывается от её середины, поэтому колонки разной высоты центрированы.
    const setPos = () => cols.forEach(c => c.forEach((id, k) => { pos[id] = k - (c.length - 1) / 2; }));
    setPos();
    // Средняя позиция соседей или null, если соседей нет.
    const avg = (ids) => ids.length ? ids.reduce((s, x) => s + pos[x], 0) / ids.length : null;
    // Уменьшаем пересечения стрелок: колонка сортируется по средней позиции соседей, попеременно
    // слева направо (по зависимостям) и справа налево (по зависящим). Число проходов взято с запасом.
    for (let iter = 0; iter < 6; iter++) {
      const order = iter % 2 === 0 ? cols.map((_, i) => i).slice(1) : cols.map((_, i) => i).reverse().slice(1);
      for (const ci of order) {
        const key = (id) => { const a = avg(iter % 2 === 0 ? byId[id].deps : byId[id].kids); return a == null ? pos[id] : a; };
        cols[ci].sort((a, b) => key(a) - key(b));
        setPos();
      }
    }
    const maxRows = Math.max(...cols.map(c => c.length));
    for (const n of Object.values(byId)) {
      n.x = DPAD + level[n.id] * COLW + DW / 2;
      n.y = DPAD + (pos[n.id] + (maxRows - 1) / 2) * ROWH + DH / 2;
    }
    return { byId, width: DPAD * 2 + (cols.length - 1) * COLW + DW, height: DPAD * 2 + (maxRows - 1) * ROWH + DH, levels: cols.length };
  }

  /* Собирает всё, до чего можно дойти от id по связям key: 'deps' — всё нужное заранее,
     'kids' — всё, что строится на понятии. Возвращает Set без самого id. */
  function closure(byId, id, key) {
    const seen = new Set();
    const walk = (x) => { for (const y of byId[x][key]) if (!seen.has(y)) { seen.add(y); walk(y); } };
    walk(id);
    return seen;
  }

  /* Возвращает порядок изучения понятия id с нуля: массив id, где зависимости стоят раньше
     зависящих от них понятий (обход в глубину), последним — сам id. */
  function learningOrder(byId, id) {
    const need = closure(byId, id, 'deps');
    need.add(id);
    const out = [], done = new Set();
    const visit = (x) => { if (done.has(x)) return; done.add(x); byId[x].deps.forEach(visit); out.push(x); };
    visit(id);
    return out.filter(x => need.has(x));
  }

  // Текущий масштаб графа: 1 — единица SVG равна пикселю.
  let depZoom = 1;
  /* Отрисовывает страницу зависимостей в main. id — понятие, выбранное при открытии (может не быть).
     ctx — тот же, что у renderFlow. Побочные эффекты: заменяет содержимое main и заголовок вкладки;
     при выборе понятия меняет адрес страницы. */
  function renderDeps(main, id, ctx) {
    const G = layoutDeps();
    const byId = G.byId;
    document.title = 'Dependencies · C Tutorial';
    main.innerHTML = `<div class="map-page">
      <div class="map-head"><div><h1>Dependencies</h1><p class="map-sub">Понятия языка и что нужно знать перед каждым из них. Стрелка ведёт от того, что нужно сначала, к тому, что на нём строится. Нажмите на понятие или найдите ключевое слово или функцию.</p></div>${newWindowButton('#/deps' + (id ? '/' + id : ''))}</div>
      <div class="deps-toolbar">
        <input type="search" class="deps-search" placeholder="Find a keyword or function: malloc, switch, ->, uint8_t…" aria-label="Search concepts, keywords and functions">
        <span class="deps-count"></span>
        <div class="deps-zoom"><button class="btn" data-z="-" title="Zoom out">−</button><button class="btn" data-z="fit" title="Fit to width">Fit</button><button class="btn" data-z="+" title="Zoom in">+</button></div>
      </div>
      <div class="deps-legend">${Object.entries(GROUPS).map(([g, t]) => `<span><i class="lg g-${g}"></i>${esc(t)}</span>`).join('')}</div>
      <div class="deps-layout">
        <div class="deps-canvas"></div>
        <aside class="deps-side"></aside>
      </div></div>`;
    const canvas = main.querySelector('.deps-canvas');
    const side = main.querySelector('.deps-side');
    const svg = svgEl('svg', { viewBox: `0 0 ${G.width} ${G.height}`, class: 'deps-svg', role: 'img', 'aria-label': 'Dependency graph of C language concepts' }, canvas);
    const defs = svgEl('defs', {}, svg);
    const m = svgEl('marker', { id: 'dp-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, defs);
    svgEl('path', { d: 'M0,0 L10,5 L0,10 z', class: 'dp-arrowhead' }, m);
    const ge = svgEl('g', {}, svg), gn = svgEl('g', {}, svg);
    const edges = [];
    for (const n of Object.values(byId)) for (const d of n.deps) {
      const a = byId[d];
      const x1 = a.x + DW / 2, y1 = a.y, x2 = n.x - DW / 2 - 2, y2 = n.y;
      // Управляющие точки кривой Безье отстоят по горизонтали: стрелка выходит и входит ровно.
      const dx = Math.max(40, (x2 - x1) * 0.45);
      const p = svgEl('path', { d: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`, class: 'dp-edge', 'marker-end': 'url(#dp-arrow)' }, ge);
      edges.push({ f: d, t: n.id, el: p });
    }
    const nodeEls = {};
    for (const n of Object.values(byId)) {
      const g = svgEl('g', { class: `dp-node g-${n.group}`, 'data-id': n.id, tabindex: 0, role: 'button', 'aria-label': n.title }, gn);
      svgEl('rect', { x: n.x - DW / 2, y: n.y - DH / 2, width: DW, height: DH, rx: 8 }, g);
      svgEl('rect', { x: n.x - DW / 2, y: n.y - DH / 2, width: 6, height: DH, rx: 3, class: 'dp-stripe' }, g);
      const lines = wrapTitle(n.title);
      lines.forEach((line, i) => {
        const t = svgEl('text', { x: n.x + 3, y: n.y + (i - (lines.length - 1) / 2) * 15 + 4.5, 'text-anchor': 'middle' }, g);
        t.textContent = line;
      });
      // Всплывающая подсказка браузера с полным названием.
      const tip = svgEl('title', {}, g);
      tip.textContent = n.title;
      nodeEls[n.id] = g;
    }

    // Задаёт масштаб z в пределах 0.35…2. Меняется только ширина: высоту держит viewBox.
    function applyZoom(z) {
      depZoom = Math.min(2, Math.max(0.35, z));
      svg.style.width = (G.width * depZoom) + 'px';
    }
    // Вписывает граф в ширину окна, но не увеличивает его сверх 100 %.
    function fit() { applyZoom(Math.min(1, (canvas.clientWidth - 4) / G.width)); }

    let selected = null;
    /* Выбирает понятие nid (null или неизвестный id снимает выбор): подсвечивает пути в графе, заполняет
       панель справа и прокручивает граф к узлу. push: false — не менять адрес (открытие страницы),
       'noscroll' — не прокручивать (сейчас не используется), иначе — обычный выбор. */
    function select(nid, push) {
      selected = nid && byId[nid] ? nid : null;
      svg.classList.toggle('has-sel', !!selected);
      Object.values(nodeEls).forEach(el => el.classList.remove('sel', 'anc', 'desc'));
      edges.forEach(e => e.el.classList.remove('e-anc', 'e-desc'));
      // Кнопка «New window» должна открывать то же понятие, что выбрано сейчас.
      const nw = main.querySelector('.map-newwin');
      if (nw) nw.dataset.hash = '#/deps' + (selected ? '/' + selected : '');
      // replaceState не вызывает hashchange: страница не перерисовывается, а «Назад» не копит каждый клик.
      if (push !== false) history.replaceState(null, '', '#/deps' + (selected ? '/' + selected : ''));
      if (!selected) {
        side.innerHTML = `<div class="deps-empty"><h2>C language map</h2><p>${CONCEPTS.length} concepts, ${edges.length} dependencies, ${G.levels} levels.</p><p>Выберите понятие, чтобы увидеть, что нужно знать до него (подсвечено синим) и что на нём строится (зелёным), а также порядок изучения и уроки.</p></div>`;
        return;
      }
      const anc = closure(byId, selected, 'deps'), desc = closure(byId, selected, 'kids');
      nodeEls[selected].classList.add('sel');
      anc.forEach(x => nodeEls[x].classList.add('anc'));
      desc.forEach(x => nodeEls[x].classList.add('desc'));
      edges.forEach(e => {
        // Подсвечиваются только рёбра внутри цепочки: ведущие к выбранному понятию и идущие от него.
        if ((anc.has(e.f)) && (anc.has(e.t) || e.t === selected)) e.el.classList.add('e-anc');
        if ((desc.has(e.t)) && (desc.has(e.f) || e.f === selected)) e.el.classList.add('e-desc');
      });
      const n = byId[selected];
      const chip = (x) => `<button class="dep-chip g-${byId[x].group}" data-go="${x}">${esc(byId[x].title)}</button>`;
      const path = learningOrder(byId, selected);
      side.innerHTML = `<div class="deps-detail">
        <div class="deps-group g-${n.group}">${esc(GROUPS[n.group])}</div>
        <h2>${esc(n.title)}</h2>
        <div class="flow-desc">${ctx.md(n.desc)}</div>
        <div class="deps-sec"><b>Keywords &amp; functions</b><div class="cmd-chips">${n.cmds.map(c => `<code>${esc(c)}</code>`).join('')}</div></div>
        <div class="deps-sec"><b>Requires</b><div>${n.deps.length ? n.deps.map(chip).join('') : '<span class="muted">nothing — a starting point</span>'}</div></div>
        <div class="deps-sec"><b>Unlocks</b><div>${n.kids.length ? n.kids.map(chip).join('') : '<span class="muted">—</span>'}</div></div>
        ${path.length > 1 ? `<div class="deps-sec"><b>Learning order from scratch</b><ol class="deps-path">${path.map(x => `<li><a href="#/deps/${x}" data-go="${x}" class="${x === selected ? 'cur' : ''}">${esc(byId[x].title)}</a></li>`).join('')}</ol></div>` : ''}
        ${n.lessons.length ? `<div class="map-lessons"><b>Lessons</b>${lessonLinks(n.lessons, ctx)}</div>` : ''}
      </div>`;
      const el = nodeEls[selected];
      if (el && push !== 'noscroll') {
        const bb = byId[selected];
        const cx = bb.x * depZoom - canvas.clientWidth / 2, cy = bb.y * depZoom - canvas.clientHeight / 2;
        // При выборе на странице прокрутка плавная. При открытии (push === false) позиция ставится
        // сразу: выбранный узел должен быть виден с первого показа, без ожидания анимации.
        canvas.scrollTo({ left: Math.max(0, cx), top: Math.max(0, cy), behavior: push === false ? 'auto' : 'smooth' });
      }
    }

    // Повторный клик по выбранному узлу и клик по пустому месту снимают выбор.
    svg.addEventListener('click', (e) => {
      const g = e.target.closest('.dp-node');
      select(g ? (g.dataset.id === selected ? null : g.dataset.id) : null, true);
    });
    // Узлы доступны с клавиатуры: Tab переходит между ними, Enter и пробел выбирают.
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest && e.target.closest('.dp-node');
      if (g && (e.key === 'Enter' || e.key === ' ')) { select(g.dataset.id); e.preventDefault(); }
    });
    // Понятия в панели справа выбираются на месте, без перехода по ссылке.
    side.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b) { e.preventDefault(); select(b.dataset.go); }
    });

    const search = main.querySelector('.deps-search'), count = main.querySelector('.deps-count');
    /* Ищет подстроку без учёта регистра в названиях и командах понятий. Помечает найденные узлы классом
       hit, пишет их число и названия. Возвращает найденные понятия (пустой массив без запроса). */
    function doSearch() {
      const q = search.value.trim().toLowerCase();
      Object.values(nodeEls).forEach(el => el.classList.remove('hit'));
      svg.classList.toggle('searching', !!q);
      if (!q) { count.textContent = ''; return []; }
      const hits = Object.values(byId).filter(n => n.title.toLowerCase().includes(q) || n.cmds.some(c => c.toLowerCase().includes(q)));
      hits.forEach(n => nodeEls[n.id].classList.add('hit'));
      count.textContent = hits.length ? `${hits.length} match${hits.length > 1 ? 'es' : ''}: ${hits.map(n => n.title).join(', ')}` : 'no matches';
      return hits;
    }
    search.addEventListener('input', doSearch);
    search.addEventListener('keydown', (e) => {
      // Enter выбирает первое найденное понятие, Escape очищает поиск.
      if (e.key === 'Enter') { const h = doSearch(); if (h.length) select(h[0].id); }
      if (e.key === 'Escape') { search.value = ''; doSearch(); }
    });
    main.querySelector('.deps-zoom').addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]');
      if (!b) return;
      if (b.dataset.z === 'fit') fit(); else applyZoom(depZoom * (b.dataset.z === '+' ? 1.2 : 1 / 1.2));
    });
    bindNewWindow(main);
    applyZoom(DEFAULT_ZOOM);
    // Без выбранного понятия показываем начало графа: корень стоит по центру высоты.
    canvas.scrollTop = Math.max(0, (G.height * depZoom - canvas.clientHeight) / 2);
    select(id, false);
  }

  // CHARTS и CONCEPTS открыты наружу, чтобы данные карт можно было проверить из консоли.
  window.Maps = { renderFlow, renderDeps, CHARTS, CONCEPTS };
})();
