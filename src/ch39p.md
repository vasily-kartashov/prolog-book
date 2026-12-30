---
title: Отладчик и функции
number: П
part: Часть VI. Большие программы. Проект
lang: ru
---

Суббота, 18 июля. Паром теперь ходит с утра до темноты, и Савва давно не спрашивает у Миши, как написать то или это. С мая его программа выросла втрое. Он сам дописал в неё дневную группу, потом вечернюю, и каждый вечер она говорит ему, сколько рейсов завтра.

Вчера она сказала шесть. А рейсов вышло семь: после второго дневного на берегу осталось четыре человека, и Савва возвращался за ними отдельно. «Программа врёт, — говорит он вечером на причале, — а где врёт, не говорит». Миша открывает тетрадь. В ней с весны три чистые страницы.

::: {.note .remind title="Что понадобится"}
Из [главы 39](ch39.html): язык Саввы, стековая машина, метки и адреса. Из [главы 31](ch31.html): словарь `assoc`. Из [главы 20](ch20.html): `findall`. Из [главы 30](ch30.html): список с дыркой. Из [главы 15](ch15.html): условие, которое передают аргументом. Нового в самом Прологе почти не будет, одна только проверка `ground`.
:::

Работы на два вечера. В первый мы построим **отладчик**, программу, которая помогает искать ошибки в других программах. Он покажет, что происходило внутри стековой машины, и ответит на вопросы об этом. Во второй добавим в язык Саввы функции, чтобы одно и то же не приходилось писать трижды.

## П.1 Шесть вместо семи

Вот что Савва приносит. Группы приходят утром, днём и вечером, а сколько в них людей, сообщает Зоя. Мест для пассажиров двадцать восемь, это Савва уже сосчитал сам.

```{.prolog .static}
 1  пусть рейсы = 0                   10    пусть рейсы = рейсы + 1
 2  пусть люди = утром                11  конец
 3  пока люди > 0 делай               12  пусть люди = люди + вечером
 4    пусть люди = люди - 28          13  пока люди > 0 делай
 5    пусть рейсы = рейсы + 1         14    пусть люди = люди - 28
 6  конец                             15    пусть рейсы = рейсы + 1
 7  пусть люди = люди + днём          16  конец
 8  пока люди > 0 делай               17  печатай рейсы
 9    пусть люди = люди - 28
```

Строка 7 написана так не случайно. Если с утра кто-то не уехал, поедет днём, и терять его нельзя, поэтому Савва прибавляет дневных к тем, кто остался. Если вы уже видите, в чём дело, не спешите. Программы со временем вырастают, и ошибку, которую не увидишь глазами, придётся искать вопросами к отладчику. Этому мы и будем учиться, а короткая программа удобна тем, что ответы легко проверить.

Чтобы её запустить, понадобится всё, что мы построили в прошлой главе. Менять здесь ничего не надо, поэтому обе программы свёрнуты. Первая читает текст и строит дерево, вторая переводит дерево в команды и выполняет их. Щёлкните по названию, если захотите что-нибудь вспомнить.

<details ontoggle="dispatchEvent(new Event('resize'))"><summary>Из главы 39: чтение</summary>

```{.prolog .program #reading name="Из главы 39: чтение"}
:- use_module(library(dcgs)).
:- use_module(library(lists)).
:- use_module(library(dif)).
:- discontiguous([alphabet/2, sign/2, keyword/2]).
:- discontiguous(product_more/4).
:- discontiguous(statement/3).
% для этой страницы: будет новая часть формулы
:- discontiguous(part/3).

% alphabet(Вид, Все знаки этого вида)
alphabet(space, " ").
alphabet(digit, "0123456789").
alphabet(letter, "абвгдеёжзийклмнопрстуфхцчшщъыьэюя").
alphabet(sign, "+-*()<>=").

% kind(Знак, Вид)
kind(Char, Kind) :-
    alphabet(Kind, Chars),
    member(Char, Chars).

% sign(Знак, Слово)
sign(+, plus).
sign(-, minus).
sign(*, times).
sign('(', left).
sign(')', right).
sign(>, greater).
sign(<, less).
sign(=, equal).

% keyword(Как пишет Савва, Слово)
keyword(пусть, let).
keyword(печатай, print).
keyword(пока, while).
keyword(делай, do).
keyword(если, if).
keyword(то, then).
keyword(иначе, else).
keyword(конец, end).

% ends(Вид, Впереди, Впереди): дальше не этот вид
ends(_, [], []).
ends(Kind, [Char|Rest], [Char|Rest]) :-
    kind(Char, Other),
    dif(Kind, Other).

% run(Вид, Знаки): цепочка, самая длинная
run(Kind, [Char|Chars]) -->
    [Char], { kind(Char, Kind) },
    same(Kind, Chars).

same(Kind, []) --> ends(Kind).
same(Kind, [Char|Chars]) -->
    [Char], { kind(Char, Kind) },
    same(Kind, Chars).

% word(Слово)
word(num(Number)) -->
    run(digit, Chars), { number_chars(Number, Chars) }.
word(Word) -->
    run(letter, Chars),
    { atom_chars(Name, Chars), known(Name, Word) }.
word(Word) -->
    [Char], { sign(Char, Word) }.

% known(Имя, Слово): занятое или чьё-то имя
known(Name, Word) :-
    (   keyword(Name, Keyword) ->
        Word = Keyword
    ;   Word = name(Name)
    ).

% words(Слова): пробелы пропущены
words([]) --> [].
words(Words) --> " ", words(Words).
words([Word|Words]) --> word(Word), words(Words).

% formula(Дерево): произведения через + и -
formula(Tree) -->
    product(First), formula_more(First, Tree).

formula_more(Tree, Tree) --> [].
formula_more(Before, Tree) -->
    [plus], product(Next),
    formula_more(Before + Next, Tree).
formula_more(Before, Tree) -->
    [minus], product(Next),
    formula_more(Before - Next, Tree).

% product(Дерево): части через *
product(Tree) -->
    part(First), product_more(First, Tree).

product_more(Tree, Tree) --> [].
product_more(Before, Tree) -->
    [times], part(Next),
    product_more(Before * Next, Tree).

% part(Дерево): число, имя или формула в скобках
part(num(Number)) --> [num(Number)].
part(name(Name)) --> [name(Name)].
part(Tree) --> [left], formula(Tree), [right].

% statements(Приказы): сколько угодно подряд
statements([]) --> [].
statements([Statement|Others]) -->
    statement(Statement), statements(Others).

% statement(Приказ)
statement(let(Name, Formula)) -->
    [let, name(Name), equal], formula(Formula).
statement(print(Formula)) -->
    [print], formula(Formula).
statement(while(Test, Body)) -->
    [while], test(Test), [do], statements(Body), [end].
statement(if(Test, Then, Else)) -->
    [if], test(Test), [then], statements(Then),
    otherwise(Else).

% otherwise(Приказы): то, что после «иначе», до «конец»
otherwise([]) --> [end].
otherwise(Else) --> [else], statements(Else), [end].

% test(Условие)
test(One > Other) -->
    formula(One), [greater], formula(Other).
test(One < Other) -->
    formula(One), [less], formula(Other).
test(One = Other) -->
    formula(One), [equal], formula(Other).

% line_words(Строка, Слова)
line_words(Line, Words) :-
    once(phrase(words(Words), Line)).

% read_program(Строки, Дерево)
read_program(Lines, Tree) :-
    maplist(line_words, Lines, Rows),
    append(Rows, Words),
    once(phrase(statements(Tree), Words)).
```

</details>

<details ontoggle="dispatchEvent(new Event('resize'))"><summary>Из главы 39: машина и компилятор</summary>

```{.prolog .program #machine name="Из главы 39: машина и компилятор"}
:- use_module(library(assoc)).
:- use_module(library(dcgs)).
:- use_module(library(lists)).
:- discontiguous(result/4).
:- discontiguous(code/3).
% для этой страницы: будет новая часть формулы
:- discontiguous(computed/3).

% result(Знак, Первое, Второе, Что вышло)
result(+, One, Other, Value) :- Value is One + Other.
result(-, One, Other, Value) :- Value is One - Other.
result(*, One, Other, Value) :- Value is One * Other.
result(>, One, Other, Value) :-
    ( One > Other -> Value = 1 ; Value = 0 ).
result(<, One, Other, Value) :-
    ( One < Other -> Value = 1 ; Value = 0 ).
result(=, One, Other, Value) :-
    ( One =:= Other -> Value = 1 ; Value = 0 ).

% does(Команда, Было, Стало)
does(push(Number), at(Here, Stack, Memory),
     at(Next, [Number|Stack], Memory)) :-
    Next is Here + 1.
does(load(Name), at(Here, Stack, Memory),
     at(Next, [Value|Stack], Memory)) :-
    get_assoc(Name, Memory, Value),
    Next is Here + 1.
does(save(Name), at(Here, [Value|Stack], Memory),
     at(Next, Stack, Changed)) :-
    put_assoc(Name, Memory, Value, Changed),
    Next is Here + 1.
does(compute(Sign), at(Here, [Second,First|Stack], Memory),
     at(Next, [Value|Stack], Memory)) :-
    result(Sign, First, Second, Value),
    Next is Here + 1.
does(jump(Address), at(_, Stack, Memory),
     at(Address, Stack, Memory)).
does(jump_zero(Address), at(Here, [Value|Stack], Memory),
     at(Next, Stack, Memory)) :-
    ( Value =:= 0 -> Next = Address ; Next is Here + 1 ).

% goes(Команды, Состояние) --> что напечатано
goes(Code, State) -->
    { State = at(Here, _, _),
      arg(Here, Code, Command) },
    obeyed(Command, Code, State).

% obeyed(Команда, Команды, Состояние)
obeyed(stop, _, _) --> [].
obeyed(print, Code, at(Here, [Value|Stack], Memory)) -->
    [Value],
    { Next is Here + 1 },
    goes(Code, at(Next, Stack, Memory)).
obeyed(Command, Code, Before) -->
    { does(Command, Before, After) },
    goes(Code, After).

% ran(Команды, Начало, Напечатанное)
ran(Code, Start, Printed) :-
    list_to_assoc(Start, Memory),
    once(phrase(goes(Code, at(1, [], Memory)), Printed)).

% computed(Формула) --> команды, которые оставят
% на стопке её значение
computed(num(Number)) --> [push(Number)].
computed(name(Name)) --> [load(Name)].
computed(Formula) -->
    { Formula =.. [Sign, One, Other] },
    computed(One),
    computed(Other),
    [compute(Sign)].

% coded(Приказы) --> команды и метки
coded([]) --> [].
coded([Statement|Others]) -->
    code(Statement), coded(Others).

% code(Приказ) --> команды и метки
code(let(Name, Formula)) -->
    computed(Formula), [save(Name)].
code(print(Formula)) -->
    computed(Formula), [print].
code(while(Test, Body)) -->
    [label(Start)],
    computed(Test), [jump_zero(End)],
    coded(Body), [jump(Start)],
    [label(End)].
code(if(Test, Then, Else)) -->
    computed(Test), [jump_zero(Otherwise)],
    coded(Then), [jump(End)],
    [label(Otherwise)],
    coded(Else),
    [label(End)].

% placed(Команды и метки, Адрес первой, Команды)
placed([], _, []).
placed([First|Others], Here, Commands) :-
    (   First = label(Address) ->
        Address = Here,
        placed(Others, Here, Commands)
    ;   Commands = [First|Rest],
        Next is Here + 1,
        placed(Others, Next, Rest)
    ).

% compiled(Дерево, Команды)
compiled(Tree, Code) :-
    once(phrase(coded(Tree), Marked)),
    append(Marked, [stop], All),
    placed(All, 1, Commands),
    Code =.. [code|Commands].
```

</details>

По сравнению с главой 39 прибавились только две строки `discontiguous`: в грамматике формул и в их переводе. Они пригодятся во второй вечер, когда в формулах появится новая часть. Интерпретатора здесь нет, он тоже придёт позже.

```{.prolog .program #day name="Программа дня" uses="reading machine"}
% printed(Название, Начало, Напечатанное)
printed(Name, Start, Printed) :-
    source(Name, Lines),
    read_program(Lines, Tree),
    compiled(Tree, Code),
    ran(Code, Start, Printed).

% source(Название, Строки): программа дня
source(day, ["пусть рейсы = 0",
             "пусть люди = утром",
             "пока люди > 0 делай",
             "  пусть люди = люди - 28",
             "  пусть рейсы = рейсы + 1",
             "конец",
             "пусть люди = люди + днём",
             "пока люди > 0 делай",
             "  пусть люди = люди - 28",
             "  пусть рейсы = рейсы + 1",
             "конец",
             "пусть люди = люди + вечером",
             "пока люди > 0 делай",
             "  пусть люди = люди - 28",
             "  пусть рейсы = рейсы + 1",
             "конец",
             "печатай рейсы"]).
```

```{.prolog .query}
?- printed(day, [утром-75, днём-60, вечером-28], Printed).
   Printed = [6].
```

А неделей раньше, говорит Савва, было 75, 40 и 28, и программа ответила верно. Проверьте: впишите в запрос сорок вместо шестидесяти. Снова шесть — и в ту неделю рейсов действительно было шесть. Ошибка, которая видна не всегда, хуже той, что видна каждый день: ей успевают поверить.

::: {.note .remind title="Слова первого вечера"}
`printed` — напечатано\
`here`, `numbered`, `marked` — здесь, пронумеровано, помечено\
`begins`, `paired`, `mapped` — начинает, в паре, нанесено на карту\
`after`, `history`, `recorded` — после, история, записано\
`snapshot`, `wrote`, `ended` — снимок, записала, кончилось\
`show`, `put`, `typo` — показать, положить, опечатка
:::

## П.2 Чья это команда

В прошлой главе мы уже останавливали стековую машину и видели команды, стопку и память. Савве такой снимок показывать бесполезно. Он писал `пусть люди = люди - 28`, а ему покажут `compute(-)`, и из какой это строки, неизвестно: минусов в программе три. Значит, прежде всего отладчику нужна **таблица строк**: по адресу команды она скажет, какой приказ Саввы в неё превратился.

Команды одного приказа лежат подряд. Поэтому записывать каждый адрес не нужно, хватит того, с которого приказ начинается. Но откуда его взять? Пока компилятор переводит приказ, адресов ещё нет. Такое с нами уже было, и помогла метка с неизвестной переменной внутри: когда при нумерации счёт дойдёт до метки, переменная свяжется с числом и адрес сразу окажется заполнен всюду, где она стоит. Поступим так же. Перед каждым приказом вставим в дерево ещё один, `here(Address)`. Он ничего не велит и переводится в одну метку. А ту же переменную `Address` отложим в список.

```{.prolog .program #places name="Адреса и строки" uses="reading machine"}
:- discontiguous(marked/4).

% code(here(Адрес)): команд нет, одна метка
code(here(Address)) --> [label(Address)].

% numbered(Приказы, С метками) --> адреса по порядку
numbered([], []) --> [].
numbered([Statement|Others], [here(Address), Marked|Rest]) -->
    [Address],
    marked(Statement, Marked),
    numbered(Others, Rest).

% marked(Приказ, С метками внутри) --> адреса внутри
marked(let(Name, Formula), let(Name, Formula)) --> [].
marked(print(Formula), print(Formula)) --> [].
marked(while(Test, Body), while(Test, Inner)) -->
    numbered(Body, Inner).
marked(if(Test, Then, Else), if(Test, One, Other)) -->
    numbered(Then, One), numbered(Else, Other).

% begins(Строки, Номер первой, Те, где начат приказ)
begins([], _, []).
begins([Line|Lines], Number, Found) :-
    line_words(Line, Words),
    (   Words = [First|_],
        member(First, [let, print, while, if]) ->
        atom_chars(Text, Line),
        Found = [Number-Text|Rest]
    ;   Found = Rest
    ),
    Next is Number + 1,
    begins(Lines, Next, Rest).

% paired(Адрес, Строка, Пара)
paired(Address, Line, Address-Line).

% mapped(Строки, Команды, Таблица): адрес приказа и его строка
mapped(Lines, Code, Table) :-
    read_program(Lines, Tree),
    once(phrase(numbered(Tree, Marked), Addresses)),
    compiled(Marked, Code),
    begins(Lines, 1, Found),
    maplist(paired, Addresses, Found, Table).
```

Самое главное здесь в первой записи: компилятор узнал о новом приказе и ставит на его место метку. `numbered` обходит дерево, вставляет `here` перед каждым приказом и пишет переменные в список, по порядку чтения. `marked` заглядывает внутрь `while` и `if`, там тоже есть приказы.

`begins` идёт по тексту и оставляет строки, в которых начат приказ, с их номерами. Строка `конец` ничего не начинает и пропускается. Приказов и таких строк должно быть поровну, и `mapped` соединяет их попарно: первый с первой, второй со второй. Отсюда уговор: *каждый приказ начинается с новой строки*. Кто напишет два приказа в одной строке или поставит приказ сразу после `иначе` или `конец`, получит от `mapped` ответ `false`.

::: {.pages}
![**Метка перед приказом.** Адрес не назван. Одна и та же переменная стоит в метке и в таблице.](fig/bug-table-1.svg)

![**Номера расставлены.** Метка узнала адрес 9, и он появился в таблице.](fig/bug-table-2.svg)

![**Поиск строки.** Команды 11 в таблице нет. Последний приказ, начатый до неё, стоит в строке 4.](fig/bug-table-3.svg)
:::

Метки исчезают, когда адреса расставлены, и лишних команд от них не остаётся. Машина выполняет ту же самую программу, что и без отладчика. Это важно: если бы ради поисков мы изменили команды, то искали бы ошибку уже в другой программе.

::: {.note .care title="Чья команда jump"}
Команду `jump` в конце цикла таблица припишет последнему приказу внутри него, хотя добавил её `пока`. Своей метки у конца цикла нет. Мелочь, но в снимке она может удивить.
:::

## П.3 Записать всё

Обычно, чтобы поймать ошибку, программу останавливают в подозрительном месте и смотрят, что в памяти. Не заметили вовремя, проскочили — запускай сначала. Шаг назад сделать нельзя, потому что прежнего числа в ящике уже нет, на его месте лежит новое.

::: {.note .term title="Точка останова"}
Место, где отладчик должен остановить программу, называют *точкой останова*, breakpoint. Бывает и останов по условию: не «на строке 4», а «когда в ящике станет меньше нуля». Наш отладчик научится этому в первой задаче.
:::

А у нас прежнее число сохранилось. Всё, что машина знает о себе, лежит в одном терме `at(Адрес, Стопка, Память)`, и команда этот терм не портит, она строит следующий. Прежний цел, надо только его не выбросить. Сложим все состояния в список, от первого до последнего, и у нас будет **история** этого запуска. Каждое состояние запишем вместе с числом ходов, сделанных до него: `0-…` — начало, `1-…` — после первого хода. Ходом, как и раньше, называем выполнение одной команды.

```{.prolog .program #record name="Запись вечера" uses="places"}
% after(Команда, Было, Стало): как does, но и для print
after(print, at(Here, [_|Stack], Memory),
      at(Next, Stack, Memory)) :-
    Next is Here + 1.
after(Command, Before, After) :-
    does(Command, Before, After).

% history(Команды, Ходы, Состояние, История):
% до stop или до команды, которую нельзя выполнить
history(Code, Moves, State, [Moves-State|Others]) :-
    State = at(Here, _, _),
    arg(Here, Code, Command),
    (   after(Command, State, Next) ->
        Later is Moves + 1,
        history(Code, Later, Next, Others)
    ;   Others = []
    ).

% recorded(Название, Начало, Запись)
recorded(Name, Start, record(Code, Table, History)) :-
    source(Name, Lines),
    mapped(Lines, Code, Table),
    list_to_assoc(Start, Memory),
    history(Code, 0, at(1, [], Memory), History).
```

`after` нужна из-за команды `print`: напечатанное нас сейчас не занимает, но число со стопки снять надо. `history` повторяет одно и то же: взять команду, выполнить, записать, что вышло. А если выполнить не удалось, список кончается. Так бывает на `stop`, и так же будет, если машина *застрянет*, например не найдя ящика с нужным именем. Обычный запуск ответил бы на это `false` и ничего не объяснил, а у нас останется всё, что было до этого места.

Вся запись — это терм `record` из трёх частей: команды, таблица строк, история. Больше отладчику ничего не понадобится. Он не будет ничего выполнять, он будет *отвечать на вопросы* об этом терме.

```{.prolog .program #asking name="Вопросы к записи" uses="record"}
:- use_module(library(format)).

% line_of(Таблица, Адрес, Строка): чей это приказ
line_of(Table, Here, Line) :-
    findall(Found,
            ( member(Address-Found, Table), Address =< Here ),
            Started),
    once(append(_, [Line], Started)).

% snapshot(Запись, Ходы): что было после стольких ходов
snapshot(record(Code, Table, History), Moves) :-
    once(member(Moves-at(Here, Stack, Memory), History)),
    arg(Here, Code, Command),
    line_of(Table, Here, Number-Text),
    assoc_to_list(Memory, Boxes),
    format("ходов ~w~nстрока ~w: ~w~n", [Moves, Number, Text]),
    format("команда ~w: ~w~n", [Here, Command]),
    format("стопка ~w~nпамять ~w~n", [Stack, Boxes]).

% wrote(Запись, Ходы, Имя, Число, Строка): после стольких
% ходов настала очередь записать это число в этот ящик
wrote(record(Code, Table, History), Moves, Name, Value, Line) :-
    member(Moves-at(Here, [Value|_], _), History),
    arg(Here, Code, save(Name)),
    line_of(Table, Here, Line).

% ended(Запись, Ходы): сколько ходов всего
ended(record(_, _, History), Moves) :-
    once(append(_, [Moves-_], History)).
```

`line_of` собирает строки всех приказов, которые начинаются не позже нужного адреса, и берёт последнюю. `snapshot` печатает одно состояние: сколько сделано ходов, какая строка и какая команда на очереди, что на стопке и что в ящиках. Верх стопки в этой печати слева.

`wrote` — главное отношение отладчика. Записать число в ящик умеет только одна команда, `save`, и берёт она его с верха стопки. Поэтому достаточно найти состояния, в которых на очереди `save`. Ответ сообщает, после скольких ходов это случилось, в какой ящик и какое число записывается и какая строка программы породила эту команду.

Осталось взять ту самую субботу. Можно спросить `recorded` напрямую, но ответ займёт весь экран. Поэтому заведём короткие отношения, которые саму запись не показывают:

```{.prolog .program #saturday name="Та суббота" uses="day asking"}
% saturday(Запись): вечер, когда число вышло неверным
saturday(Record) :-
    recorded(day, [утром-75, днём-60, вечером-28], Record).

% то же для этого вечера, без записи в ответе
show(Moves) :-
    saturday(Record), snapshot(Record, Moves).
put(Moves, Name, Value, Line) :-
    saturday(Record), wrote(Record, Moves, Name, Value, Line).

% typo: Зоя написала «днем» без точек
typo :-
    recorded(day, [утром-75, днем-60, вечером-28], Record),
    ended(Record, Moves),
    snapshot(Record, Moves).
```

```{.prolog .query}
?- show(37).
ходов 37
строка 4:   пусть люди = люди - 28
команда 12: save(люди)
стопка [-9]
память [вечером-28,днём-60,люди-19,рейсы-2,утром-75]
   true.
```

Сделано тридцать семь ходов, сейчас минус девять со стопки ляжет в ящик `люди`, где пока девятнадцать. Впишите 38 — и увидите, что легло. Впишите 36 — и окажетесь на ход *раньше*: на стопке снова два числа, вычитания ещё не было. Идти назад для нашего отладчика не труднее, чем вперёд, ведь и то и другое — взять из списка другое состояние.

::: {.note .lang title="Отладчик, который ходит назад"}
Для программ на C и C++ есть [rr](https://rr-project.org/): он записывает выполнение, а потом проигрывает его сколько угодно раз, и отладчик может идти по записи в обе стороны. Сходство с нами кончается на способе. Хранить каждое состояние большой программы слишком дорого, поэтому rr пишет только то, что пришло в неё снаружи, а остальное вычисляет заново.
:::

А вот как история кончается раньше времени. Однажды Зоя прислала число под именем `днем`, без двух точек, и программа ответила одним `false`. Теперь видно, на чём она встала:

```{.prolog .query}
?- typo.
ходов 48
строка 7: пусть люди = люди + днём
команда 19: load(днём)
стопка [-9]
память [вечером-28,днем-60,люди- -9,рейсы-3,утром-75]
   true.
```

Машине нужен ящик `днём`, а в памяти есть `днем`. Для неё это такие же разные имена, как `люди` и `рейсы`.

## П.4 Расспросить историю

Отладчик готов, и можно вернуться к шести рейсам. Начать хочется с чего-нибудь явно странного. Людей на берегу не бывает меньше нуля. А в ящике?

```{.prolog .query for="saturday"}
?- put(Moves, люди, Value, Line), Value < 0.
   Moves = 37, Value = -9, Line = 4-'  пусть люди = люди - 28'
;  Moves = 71, Value = -5, Line = 9-'  пусть люди = люди - 28'
;  Moves = 92, Value = -5, Line = 14-'  пусть люди = люди - 28'
;  false.
```

Впервые отрицательное число записала строка 4, на тридцать восьмом ходу. Ошибка ли это? Пока нет. Третьим рейсом утром ехали девятнадцать человек, мест двадцать восемь, и минус девять означает девять пустых мест. Для счёта утренних рейсов это безвредно: цикл кончается, лишь бы число не было больше нуля.

Вопрос теперь другой: что с этим числом стало дальше? Посмотрим все числа, которые попадали в ящик:

```{.prolog .query for="saturday"}
?- findall(Number-Value, put(_, люди, Value, Number-_), All).
   All = [2-75,4-47,4-19,4- -9,7-51,9-23,9- -5,12-23,14- -5].
```

В каждой паре слева номер строки, справа число. Строка 7 записала 51. Но дневных было шестьдесят! Савва прибавил их к тому, что осталось с утра, и осталось, как он думал, ноль или больше. А там лежали девять пустых мест, и программа рассадила на них девять дневных пассажиров. Утренний паром к тому времени давно ушёл. Насчитала она пятьдесят одного человека, а это два рейса. За два рейса уехали пятьдесят шесть человек, так что четверо из шестидесяти остались на берегу.

::: {.pages}
![**Утро.** Третий рейс, девять мест пустые. В ящике минус девять.](fig/bug-seats-1.svg)

![**День.** Девять человек из шестидесяти пропали из счёта, хотя стоят на берегу.](fig/bug-seats-2.svg)

![**Два рейса вместо трёх.** Программе их хватило. Четверо остались ждать.](fig/bug-seats-3.svg)
:::

Вот и вся ошибка, и сидит она не там, где впервые появилось отрицательное число, а там, где ему поверили. Исправить её можно так: в строках 7 и 12 написать `пусть люди = днём` и `пусть люди = вечером`. После утреннего цикла никого на берегу нет, он затем и крутится, чтобы увезти всех. Программу с ошибкой оставим, она ещё пригодится в задачах, а исправленную запишем рядом:

```{.prolog .program #fixed name="Программа дня, исправлено" uses="day"}
% утренний остаток больше не прибавляют
source(fixed, ["пусть рейсы = 0",
               "пусть люди = утром",
               "пока люди > 0 делай",
               "  пусть люди = люди - 28",
               "  пусть рейсы = рейсы + 1",
               "конец",
               "пусть люди = днём",
               "пока люди > 0 делай",
               "  пусть люди = люди - 28",
               "  пусть рейсы = рейсы + 1",
               "конец",
               "пусть люди = вечером",
               "пока люди > 0 делай",
               "  пусть люди = люди - 28",
               "  пусть рейсы = рейсы + 1",
               "конец",
               "печатай рейсы"]).
```

```{.prolog .query}
?- printed(fixed, [утром-75, днём-60, вечером-28], Printed).
   Printed = [7].
```

::: {.note .fig}
![Все числа, побывавшие в ящике `люди`. Днём туда попало 51 вместо шестидесяти, вечером 23 вместо двадцати восьми.](fig/bug-line.svg)
:::

А почему сошлось неделей раньше? С утра осталось то же число, минус девять, и из сорока дневных программа увидела тридцать одного. Но два рейса нужны и на сорок, и на тридцать одного. Ошибка была и тогда, просто на ответ не повлияла. Вечером тоже повезло. Проверить это вы можете сами, поменяв число в клетке «Та суббота» (не забудьте потом вернуть `60` на место: клетка ещё пригодится в задачах).

::: {.note .fact title="Подчищенное имя"}
Цицерон, собирая улики против наместника Сицилии Верреса, листал в Сиракузах счётные книги откупщиков. В них раз за разом попадались деньги от некоего Гая *Верруция*, и [каждый раз имя было подчищено](https://en.wikisource.org/wiki/Against_Verres/Second_pleading/Book_2) начиная с одного и того же места: первые буквы целы, дальше исправлено. Записи шли только за те годы, когда Веррес был на острове. Цицерон велел снять с книг копию вместе с подчистками и предъявил её суду.
:::

Обратите внимание, как мы искали. Ни одной строки мы не заподозрили заранее. Мы спросили, когда случилось невозможное, потом что записали следом, и каждый ответ сам назвал строку. Для других ошибок понадобятся другие вопросы: до какого хода всё было в порядке? какая строка последней писала в этот ящик? Два таких вопроса вы научите отладчик понимать в задачах.

Миша дописывает страницу. Савва глядит на исправленную программу и недоволен всё равно: «Одно и то же три раза. Завтра поставят скамейку, мест станет двадцать пять, и я опять где-нибудь забуду».

## П.5 Своё слово

Он прав. Двадцать восемь стоит в трёх местах, цикл написан трижды, и ошибка сделана в двух местах. Хорошо бы один раз сказать, как считают рейсы, дать этому имя, а потом пользоваться именем.

Фрагмент программы, у которого есть имя, который получает числа и отдаёт число, называют **функцией**. Савва с Мишей договариваются о двух новых словах, `функция` и `верни`:

```{.prolog .static}
функция рейсов(люди, места)
  пусть рейсы = 0
  пока люди > 0 делай
    пусть люди = люди - места
    пусть рейсы = рейсы + 1
  конец
  верни рейсы
конец
печатай рейсов(утром, 28) + рейсов(днём, 28)
        + рейсов(вечером, 28)
```

Первые восемь строк — **определение**. Они ничего не выполняют, а только объясняют, что значит `рейсов`. Последний приказ пользуется им трижды, и каждое такое место, `рейсов(утром, 28)`, — это **вызов**. Вызов стоит в формуле на том же месте, где мог бы стоять ящик или число, потому что его результат — число.

В скобках определения перечислены **параметры**. Это имена ящиков, которые заполнит тот, кто зовёт: при вызове `рейсов(утром, 28)` в `люди` ляжет число утренних, в `места` ляжет 28. А `верни` говорит, какую формулу сосчитать под конец и отдать. У нас она всегда стоит последней, перед `конец`, и ровно одна.

И главное условие, о ящиках. У каждого вызова **они свои**: функция получает параметры, заводит новые ящики, если надо, а чужих не видит и испортить не может. Когда она закончит, её ящики выбросят. Ящики одного вызова называют его **местной памятью**. Нашей ошибки в такой программе уже не сделать: в `люди` второго вызова неоткуда взяться тому, что осталось от первого.

::: {.note .lang title="В Python не совсем так"}
В Python то, что функция записала под каким-то именем, тоже остаётся внутри неё. Сходство кончается на чтении: чужую переменную из окружающей программы функция там прочесть может. В языке Саввы нельзя и этого.
:::

Прибавились два слова и один знак, запятая. Допишем их в грамматику. В скобках должно стоять хотя бы одно имя: функций без параметров у нас нет.

```{.prolog .program #functions name="Функции в грамматике" uses="reading machine"}
alphabet(sign, ",").
sign(',', comma).
keyword(функция, function).
keyword(верни, return).

% part(call(Имя, Формулы)): вызов стоит там же, где число
part(call(Name, Formulas)) -->
    [name(Name), left], formulas(Formulas), [right].

% formulas(Формулы): одна или больше, через запятую
formulas([Formula|Formulas]) -->
    formula(Formula), more_formulas(Formulas).
more_formulas([]) --> [].
more_formulas(Formulas) --> [comma], formulas(Formulas).

% names(Имена): одно или больше, через запятую
names([Name|Names]) --> [name(Name)], more_names(Names).
more_names([]) --> [].
more_names(Names) --> [comma], names(Names).

% function(function(Имя, Параметры, Приказы, Результат))
function(function(Name, Names, Body, Result)) -->
    [function, name(Name), left], names(Names), [right],
    statements(Body), [return], formula(Result), [end].

functions([]) --> [].
functions([Function|Others]) -->
    function(Function), functions(Others).

% whole(Программа): сначала функции, потом приказы
whole(program(Functions, Tree)) -->
    functions(Functions), statements(Tree).

% read_whole(Строки, Программа)
read_whole(Lines, Program) :-
    maplist(line_words, Lines, Rows),
    append(Rows, Words),
    once(phrase(whole(Program), Words)).
```

`part` получила четвёртую запись: имя, за которым стоит скобка, — это вызов. Он входит в дерево термом `call(Имя, Формулы)`, ведь в скобках можно писать любые формулы, в том числе и новые вызовы. Определение целиком превращается в структуру `function` с четырьмя аргументами: имя, параметры, приказы и формула после `верни`.

Программа теперь состоит из двух частей. Сначала функции, сколько бы их ни было, потом приказы. Поэтому и дерево теперь — терм `program(Функции, Приказы)`.

::: {.note .remind title="Слова второго вечера"}
`function`, `return`, `call` — функция, верни, вызов\
`names`, `whole` — имена, вся программа\
`boxed` — в ящике\
`with`, `waiting`, `back` — вместе с, ждут, назад\
`moves`, `acts`, `performed` — ходит, действует, выполнено\
`defined`, `linked`, `assembled` — определено, связано, собрано\
`evening` — вечер
:::

## П.6 Пройти по дереву с вызовами

Программу Саввы можно выполнить двумя способами: пройти по дереву интерпретатором или перевести в команды для стековой машины. Начнём с интерпретатора, ему легче. Он вам знаком: `done` по-прежнему идёт по приказам, `step` выполняет один. Изменений два. Через все отношения дополнительным аргументом передаётся список функций, чтобы при вызове можно было найти нужную по имени. И отношение `value` стало грамматикой, со стрелкой `-->`: внутри функции может стоять `печатай`, так что теперь и формула способна что-то напечатать.

```{.prolog .program #walker name="Интерпретатор с функциями" uses="functions"}
:- discontiguous(step/6).

% value(Формула, Функции, Память, Значение) --> напечатанное
value(num(Number), _, _, Number) --> [].
value(name(Name), _, Memory, Value) -->
    { get_assoc(Name, Memory, Value) }.
value(call(Name, Formulas), Functions, Memory, Value) -->
    values(Formulas, Functions, Memory, Values),
    { member(function(Name, Names, Body, Result), Functions),
      maplist(boxed, Names, Values, Start),
      list_to_assoc(Start, Own) },
    done(Body, Functions, Own, Last),
    value(Result, Functions, Last, Value).
value(Formula, Functions, Memory, Value) -->
    { Formula =.. [Sign, One, Other] },
    value(One, Functions, Memory, First),
    value(Other, Functions, Memory, Second),
    { result(Sign, First, Second, Value) }.

% boxed(Имя, Число, Ящик)
boxed(Name, Value, Name-Value).

% values(Формулы, Функции, Память, Значения)
values([], _, _, []) --> [].
values([Formula|Formulas], Functions, Memory, [Value|Values]) -->
    value(Formula, Functions, Memory, Value),
    values(Formulas, Functions, Memory, Values).

% done(Приказы, Функции, Было, Стало) --> напечатанное
done([], _, Memory, Memory) --> [].
done([Statement|Others], Functions, Before, After) -->
    step(Statement, Functions, Before, Middle),
    done(Others, Functions, Middle, After).

% step(Приказ, Функции, Было, Стало) --> напечатанное
step(let(Name, Formula), Functions, Before, After) -->
    value(Formula, Functions, Before, Value),
    { put_assoc(Name, Before, Value, After) }.
step(print(Formula), Functions, Memory, Memory) -->
    value(Formula, Functions, Memory, Value),
    [Value].
step(if(Test, Then, Else), Functions, Before, After) -->
    value(Test, Functions, Before, Truth),
    { ( Truth =:= 1 -> Chosen = Then ; Chosen = Else ) },
    done(Chosen, Functions, Before, After).
step(while(Test, Body), Functions, Before, After) -->
    { append(Body, [while(Test, Body)], Again) },
    step(if(Test, Again, []), Functions, Before, After).

% walked(Программа, Начало, Напечатанное)
walked(program(Functions, Tree), Start, Printed) :-
    list_to_assoc(Start, Memory),
    once(phrase(done(Tree, Functions, Memory, _), Printed)).
```

Прочтём третью запись `value`, она и есть вызов. Сначала нужно сосчитать всё, что в скобках, *в памяти того, кто зовёт*. Потом найти функцию по имени и собрать для неё новую память `Own`, где лежат только параметры со своими значениями. Затем выполнить её приказы. Наконец, сосчитать формулу после `верни` в памяти, оставшейся от функции, и вернуть полученное число.

А прежняя память `Memory`? С ней ничего не случилось — мы не передали её в вызов `done`, отдав туда новую память `Own`. Ни прятать её, ни возвращать на место не понадобилось: пока Пролог-машина выполняет вызов, она сама хранит `Memory` для того, кто позвал функцию. У стековой машины такого помощника нет.

## П.7 Кто ждёт ответа

Стековая машина умеет прыгать: `jump(18)` — и дальше с восемнадцатого адреса. Пусть команды функции лежат где-нибудь отдельно, а вызов прыгает к ним. Но потом надо вернуться, причём каждый раз в другое место: после первого вызова к команде, которая достаёт число дневных, после второго к первому сложению, после третьего ко второму. Одной команде `jump` в конце функции это не поручишь, адрес в ней один.

Значит, уходя, надо записать, куда вернуться. Этот номер называют **адресом возврата**, и это адрес команды, которая стоит сразу *после* вызова. Вместе с ним отложим и память: внутри функции ящики другие, а эти ещё понадобятся. А если функция позовёт другую, та третью? Тогда ждать будут несколько, и первым дождётся тот, кто ушёл последним. Кладут сверху и берут сверху, то есть нужна ещё одна стопка. На первой лежат числа, на второй те, кто ждёт: `back(Адрес, Память)`.

Вот часть команд, которые получатся из программы Саввы. Слева два первых вызова, справа начало функции:

```{.prolog .static}
 1  load(утром)     4  load(днём)      14  save(места)
 2  push(28)        5  push(28)        15  save(люди)
 3  call(14)        6  call(14)        16  push(0)
```

Команд для вызовов нужно две:

| Команда | Что делает |
|:--|:--|
| `call(14)` | кладёт на вторую стопку адрес следующей команды и память, заводит пустую память и переходит к адресу 14 |
| `return` | снимает со второй стопки верхнюю запись `back`, возвращает сохранённую память и переходит по адресу возврата |

::: {.pages}
![**Перед вызовом.** Числа для функции лежат на стопке, верхнее справа. Никто не ждёт.](fig/bug-call-1.svg)

![**Внутри.** Две команды `save` позади, числа лежат в ящиках функции. Прежние ящики ждут вместе с адресом.](fig/bug-call-2.svg)

![**Вернулись.** Адрес 4, ящики прежние. От вызова осталось одно число, три рейса.](fig/bug-call-3.svg)
:::

На рисунке видно, как передаются числа. Вызывающий кладёт значения аргументов на стопку чисел, а функция первым делом снимает их и записывает в свои ящики обычными командами `save`. Результат возвращается тем же путём: функция вычисляет его, оставляет на вершине стопки чисел и выполняет `return`. Поэтому для вызова по-прежнему верно правило из прошлой главы: после команд любой формулы на стопке становится ровно на одно число больше.

Состояние расширим, не трогая старого. Было `at(…)`, станет `with(at(…), Waiting)`, где `Waiting` — вторая стопка.

```{.prolog .program #waiting name="Машина с возвратами" uses="walker"}
:- discontiguous(moves/3).

% moves(Команда, Было, Стало): with(at(…), Кто ждёт)
moves(call(Address), with(at(Here, Stack, Memory), Waiting),
      with(at(Address, Stack, Empty),
           [back(Next, Memory)|Waiting])) :-
    empty_assoc(Empty),
    Next is Here + 1.
moves(return, with(at(_, Stack, _), [back(Next, Memory)|Waiting]),
      with(at(Next, Stack, Memory), Waiting)).
moves(Command, with(Before, Waiting), with(After, Waiting)) :-
    does(Command, Before, After).

% acts(Команды, Состояние) --> что напечатано
acts(Code, State) -->
    { State = with(at(Here, _, _), _),
      arg(Here, Code, Command) },
    acted(Command, Code, State).

% acted(Команда, Команды, Состояние)
acted(stop, _, _) --> [].
acted(print, Code, with(at(Here, [Value|Stack], Memory), Waiting)) -->
    [Value],
    { Next is Here + 1 },
    acts(Code, with(at(Next, Stack, Memory), Waiting)).
acted(Command, Code, Before) -->
    { moves(Command, Before, After) },
    acts(Code, After).

% performed(Команды, Начало, Напечатанное)
performed(Code, Start, Printed) :-
    list_to_assoc(Start, Memory),
    once(phrase(acts(Code, with(at(1, [], Memory), [])), Printed)).
```

Третье правило `moves` передаёт все прежние команды старому отношению `does`, оставляя вторую стопку `Waiting` без изменений. Ни одной старой команды переписывать не пришлось. `acts`, `acted` и `performed` повторяют `goes`, `obeyed` и `ran` из прошлой главы, только состояние у них новое.

Остался перевод. Приказы компилируются как прежде, за ними встанет `stop`, а за ним функции, одна за другой. Но вот загвоздка: в начале программы написано `рейсов(утром, 28)`, а где лежит функция, ещё неизвестно. Вы уже догадались, что будет вместо адреса. Только раньше обе половины, прыжок и метку, писала одна запись `code`, и переменная у них была общая. Теперь вызов пишут в одном месте, функцию в другом, и общее у них только имя. Поэтому и вызов, и функция оставят в командах пометку `address(Имя, Адрес)`, а отношение `linked` пройдёт по списку и проследит, чтобы одинаковым именам достался один и тот же адрес. Допустим, в списке стоят `call(A)` с пометкой `address(рейсов, A)` и дальше `label(B)` с пометкой `address(рейсов, B)`. После `linked` пометок нет, а `A` и `B` стали одной переменной, как если бы их с самого начала написала одна запись.

```{.prolog .program #assembler name="Перевод функций" uses="waiting"}
% вызов: числа на стопку, потом call; адрес пока неизвестен
computed(call(Name, Formulas)) -->
    all_computed(Formulas),
    [address(Name, Address), call(Address)].

all_computed([]) --> [].
all_computed([Formula|Formulas]) -->
    computed(Formula), all_computed(Formulas).

% defined(Функции) --> их команды, одна за другой
defined([]) --> [].
defined([function(Name, Names, Body, Result)|Others]) -->
    { reverse(Names, Backwards) },
    [address(Name, Address), label(Address)],
    all_saved(Backwards),
    coded(Body),
    computed(Result), [return],
    defined(Others).

% all_saved(Имена) --> снять по числу в каждый ящик
all_saved([]) --> [].
all_saved([Name|Names]) --> [save(Name)], all_saved(Names).

% linked(Что вышло, Адреса по именам, Без имён)
linked([], _, []).
linked([First|Others], Addresses, Commands) :-
    (   First = address(Name, Address) ->
        once(member(Name-Address, Addresses)),
        Commands = Rest
    ;   Commands = [First|Rest]
    ),
    linked(Others, Addresses, Rest).

% output(Программа) --> приказы, stop, потом функции
output(program(Functions, Tree)) -->
    coded(Tree), [stop], defined(Functions).

% assembled(Программа, Команды)
assembled(Program, Code) :-
    once(phrase(output(Program), All)),
    linked(All, _, Marked),
    placed(Marked, 1, Commands),
    Code =.. [code|Commands],
    ground(Code).
```

Посмотрите на `linked`. Его второй аргумент `Addresses` вначале не задан вовсе: `assembled` передаёт туда переменную `_`. Это список с дыркой. `member(Name-Address, Addresses)` ищет в нём пару с нужным именем `Name`, а если доходит до неизвестного хвоста, *дописывает* туда новую пару `Name-Address`. Так первая же пометка `address(рейсов, A)` добавляет в список пару `рейсов-A`, а каждая следующая пометка для `рейсов` находит эту пару и сличает свою переменную с `A`. `once` здесь обязателен: без него `member` дописывал бы для того же имени всё новые пары, и на вызов несуществующей функции перевод не ответил бы никогда.

Сам адрес станет известен позже, когда `placed` дойдёт до метки. Последняя цель, `ground(Code)`, для нас новая: она верна, если в терме не осталось ни одной неизвестной. Если Савва вызовет функцию, которой нет, её адрес так и не найдётся, и перевод ответит `false`, не дожидаясь вечера.

Почему `reverse`? Числа для параметров кладут по порядку, и последнее оказывается сверху. Снимать их приходится с конца: сначала `места`, потом `люди`.

Соединим обе дороги и запишем программу Саввы новыми словами. Разбивать её на строки теперь можно как угодно, лишь бы не посреди слова: уговор о строках нужен был только отладчику, а для грамматики это один список слов.

```{.prolog .program #both name="Обеими дорогами" uses="assembler"}
% both_ways(Строки, Начало, По дереву, Машиной)
both_ways(Lines, Start, Walked, Ran) :-
    read_whole(Lines, Program),
    walked(Program, Start, Walked),
    assembled(Program, Code),
    performed(Code, Start, Ran).

% translated(Название, Команды)
translated(Name, Code) :-
    source(Name, Lines),
    read_whole(Lines, Program),
    assembled(Program, Code).

% evening(Название, Начало, По дереву, Машиной)
evening(Name, Start, Walked, Ran) :-
    source(Name, Lines),
    both_ways(Lines, Start, Walked, Ran).
```

```{.prolog .program #trips name="Рейсы с функцией" uses="both"}
% source(Название, Строки)
source(trips, ["функция рейсов(люди, места)",
               "  пусть рейсы = 0",
               "  пока люди > 0 делай",
               "    пусть люди = люди - места",
               "    пусть рейсы = рейсы + 1",
               "  конец",
               "  верни рейсы",
               "конец",
               "печатай рейсов(утром, 28) + рейсов(днём, 28)",
               "        + рейсов(вечером, 28)"]).
```

```{.prolog .query}
?- translated(trips, Code).
   Code = code(load(утром),push(28),call(14),load(днём),push(28),call(14),compute(+),load(вечером),push(28),call(14),compute(+),print,stop,save(места),save(люди),push(0),save(рейсы),load(люди),push(0),compute(>),jump_zero(31),load(люди),load(места),compute(-),save(люди),load(рейсы),push(1),compute(+),save(рейсы),jump(18),load(рейсы),return).
```

Три вызова, и во всех трёх `call(14)`. Четырнадцатая команда идёт сразу после `stop`, это `save(места)`, начало функции. В первой программе с тремя циклами (`day`) было 54 команды. Сравним две программы, которые считают рейсы правильно. В исправленной версии с тремя циклами (`fixed`) осталось 50 команд, а в версии с функцией (`trips`) их всего 32. Проверим, сколько рейсов насчитают интерпретатор и стековая машина. У Саввы получилось семь.

```{.prolog .query for="trips"}
?- evening(trips, [утром-75, днём-60, вечером-28], Walked, Ran).
   Walked = [7], Ran = [7].
```

## П.8 Сошлось ли опять

Одна программа ничего не доказывает, это мы уже проходили. Соберём образцы, как в прошлой главе, но теперь такие, чтобы в них было где ошибиться с вызовами. Функций возьмём три: одна только считает, другая портит свой ящик и печатает, третья вызывает сама себя. Параметры у них нарочно зовутся так же, как ящики снаружи, `люди` и `рейсы`, и в одном из вызовов переданы крест-накрест. После формулы программа печатает оба внешних ящика: целы ли?

```{.prolog .program #samples name="Образцы с вызовами" uses="assembler"}
:- use_module(library(between)).

% body(Приказы, Результат): три функции для пробы
body([], name(люди) - name(рейсы)).
body([let(люди, name(люди) * num(2)), print(name(люди))],
     name(люди) - name(рейсы)).
body([if(name(рейсы) > num(0),
         [let(люди, call(проба, [name(люди) - num(1),
                                 name(рейсы) - num(1)])
                    + name(рейсы))],
         [])],
     name(люди)).

% short(Формула): из одной части
short(name(люди)).
short(call(проба, [name(рейсы), name(люди)])).
short(call(проба, [name(люди), num(3)])).

% built(Сколько частей, Формула)
built(1, Formula) :- short(Formula).
built(Size, Formula) :-
    Size > 1,
    Most is Size - 1,
    between(1, Most, Left),
    Right is Size - Left,
    member(Sign, [+, -, *]),
    built(Left, One),
    built(Right, Other),
    Formula =.. [Sign, One, Other].

% sample(Программа): функция, формула с вызовами, оба ящика
sample(program([function(проба, [люди, рейсы], Body, Result)],
               [print(Formula),
                print(name(люди)), print(name(рейсы))])) :-
    body(Body, Result),
    member(Size, [1, 2, 3]),
    built(Size, Formula).

% agree(Программа, Начало): печатают одно и то же
agree(Program, Start) :-
    walked(Program, Start, Printed),
    assembled(Program, Code),
    performed(Code, Start, Printed).

% checked(Сколько): столько образцов, и все сошлись
checked(Count) :-
    findall(Program, sample(Program), Programs),
    length(Programs, Count),
    Start = [люди-7, рейсы-2],
    \+ ( member(Program, Programs), \+ agree(Program, Start) ).
```

```{.prolog .query}
?- checked(Count).
   Count = 1548.
```

Все сошлись. Теперь, как и в тот раз, испортим по одному месту и посмотрим, сколько образцов это заметят:

| Что испорчено | Разошлось образцов |
|:--|--:|
| параметры снимают со стопки без `reverse` | 1330 |
| вернуться не к следующей команде, а к самому вызову | 1482 |
| при возврате память вызвавшего не возвращают | 1482 |
| функция начинает не с пустой памятью, а с чужими ящиками | 0 |

Последняя строка неприятная. Мы нарушили главное условие о ящиках, а сверка молчит. Почему? Функции в наших образцах пользуются только своими параметрами. Чужие ящики лежат рядом, но ни одна функция их не просит. Составим такую, которая просит. Спросим одну машину, без интерпретатора:

```{.prolog .query for="trips"}
?- read_whole(["функция лишний(места)", "  верни места + люди", "конец", "печатай лишний(1)"], Program), assembled(Program, Code), performed(Code, [люди-7], Ran).
   false.
```

Функция просит ящик `люди`, которого ей не давали, и правильный ответ здесь `false`. Испорченная машина спокойно взяла бы чужую семёрку и напечатала 8. А `both_ways` такой ошибки не покажет: первым в ней отказывается интерпретатор, и до машины дело не доходит. Поэтому программы, которые *не должны* работать, надо давать каждой стороне отдельно.

Одно такое расхождение у нас есть и сейчас. Если в вызове лишнее число, например `рейсов(1, 2, 3)`, интерпретатор откажется, а машина напечатает неверный ответ: лишнее число останется у неё на стопке. Сверка проверяет только то, о чём её спросили, и ноль в таблице — повод подумать о вопросах.

## П.9 Функция зовёт себя

Третья функция в образцах вызывала сама себя, и ничего особенного для этого мы не сделали. Вот программа, где это нужно Савве. К сходням подходят две очереди, в левой трое с чемоданами, в правой двое с детьми. Пускать можно вперемежку, лишь бы внутри своей очереди никто никого не обгонял. Сколько есть разных порядков?

Первым войдёт кто-то один. Либо первый слева, и тогда слева останется на человека меньше, либо первый справа. Для того, что осталось, вопрос тот же. А если одна из очередей пуста, порядок только один.

```{.prolog .program #queues name="Две очереди" uses="both"}
% source(Название, Строки)
source(queues, ["функция порядков(слева, справа)",
                "  пусть всего = 1",
                "  если слева * справа > 0 то",
                "    пусть всего = порядков(слева - 1, справа)",
                "                + порядков(слева, справа - 1)",
                "  конец",
                "  верни всего",
                "конец",
                "печатай порядков(3, 2)"]).
```

```{.prolog .query}
?- evening(queues, [], Walked, Ran).
   Walked = [10], Ran = [10].
```

Десять порядков. Приказ `пусть всего` вызывает `порядков` дважды, и когда начинается второй вызов, ответ первого уже лежит на стопке чисел и ждёт. Ящики `слева` и `справа` после первого вызова тоже целы, хотя внутри него побывало множество других `слева` и `справа`. Каждый вызов завёл свои и унёс их с собой.

::: {.note .fig}
![Самая глубокая минута. Работает верхний вызов, под ним ждут пятеро: четыре вызова, у каждого свои ящики, и сама программа.](fig/bug-wait.svg)
:::

Когда мы добавляли в язык Саввы вызовы функций, о рекурсии мы даже не упоминали. Почему же она уже работает? Вспомните, что происходит, когда функция вызывает саму себя. Команда `call` сохраняет на второй стопке адрес возврата и память предыдущего вызова. Новый вызов получает собственную пустую память. Так что один вызов может ждать другого, даже если оба выполняют одну и ту же функцию.

А сколько вызовов могут ждать одновременно? Уберите строку с `если` и соответствующий ей `конец`. Теперь каждый вызов будет порождать следующий, пока не кончится память. Пролог-машина перезапустится. После опыта верните обе строки на место.

::: {.note .term title="Переполнение стека"}
Так говорят, когда каждый вызов ждёт следующего, а место для ожидающих кончилось. По-английски это *stack overflow*. Стек в этом названии тот самый: стопка тех, кто ждёт возврата.
:::

Савва ведёт пальцем по строчкам и вдруг спрашивает, нельзя ли теперь поменять двадцать восемь на двадцать пять. Можно. И если завести ящик `мест`, менять придётся в одной строке.

## Попробуйте сами

Задач шесть. Первые три об отладчике, четвёртую решают на бумаге, в пятой вы пишете на языке Саввы, в шестой добавляете в этот язык новый приказ.

::: {.note .remind title="Слова в задачах"}
`until` — до тех пор, пока не\
`below`, `above`, `ready` — ниже, выше, готово\
`last_write` — последняя запись\
`mended` — починено\
`waited` — ждали\
`perform`, `drop` — исполни, выбросить
:::

История годится только для программ, которые когда-нибудь заканчиваются. Для той, что ходит по кругу вечно, список состояний не достроить никогда. Тогда машину пускают и велят остановиться, как только случится то, чего мы ждём. Условие запишем отношением, последний аргумент которого — состояние:

```{.prolog .program #conditions name="Чего ждать" uses="day record"}
% below(Имя, Граница, Состояние): в ящике меньше
below(Name, Limit, at(_, _, Memory)) :-
    get_assoc(Name, Memory, Value),
    Value < Limit.

% above(Имя, Граница, Состояние): в ящике больше
above(Name, Limit, at(_, _, Memory)) :-
    get_assoc(Name, Memory, Value),
    Value > Limit.

% ready(Название, Начало, Команды, Первое состояние)
ready(Name, Start, Code, at(1, [], Memory)) :-
    source(Name, Lines),
    mapped(Lines, Code, _),
    list_to_assoc(Start, Memory).
```

::: {.exercise #ex-39p-1 uses="conditions"}
**1.** Опишите `until(Code, Condition, State, Found)`: если пустить команды `Code` из состояния `State`, то `Found` — первое состояние, для которого верно условие `Condition`. Само `State` тоже считается: если условие верно сразу, оно и есть ответ. Проверяют условие так: `call(Condition, State)`. Если машина остановилась или застряла, а условие так и не стало верным, ответ `false`. Известно всё, кроме `Found`, ответ не больше одного.

Возьмём команды `code(push(5), save(рейсы), stop)` и пустую память. Для условия `above(рейсы, 4)` ответом будет состояние с адресом 3: пятёрка только что записана. Состояние с адресом 2 не подходит: там пятёрка ещё лежит на стопке. Для `above(рейсы, 5)` ответа нет.

Условие может исполниться и в программе, которая никогда не кончится, поэтому строить всю историю нельзя. Один ход делает `after`.

```{.prolog .answer-cell}
% until(Команды, Условие, Состояние, Найденное):
% первое состояние, где условие верно
```

```{.prolog .checks}
+ judge(Code, Condition, Here) :- empty_assoc(Memory), until(Code, Condition, at(1, [], Memory), at(Here, _, _)).
+ judge_day(Condition, Here, Boxes) :- ready(day, [утром-75, днём-60, вечером-28], Code, State), until(Code, Condition, State, at(Here, _, Memory)), assoc_to_list(Memory, Boxes).
+ judge_endless(Limit, Here, Value) :- empty_assoc(Memory), until(code(push(1), save(рейсы), load(рейсы), push(1), compute(+), save(рейсы), jump(3)), above(рейсы, Limit), at(1, [], Memory), at(Here, _, Now)), get_assoc(рейсы, Now, Value).
judge(code(push(5), save(рейсы), stop), above(рейсы, 4), Here) => 3
judge(code(push(5), save(рейсы), stop), above(рейсы, 5), Here) => no
judge_endless(6, Here, Value) => 7 7
judge_day(above(утром, 70), Here, Boxes) => 1 [вечером-28,днём-60,утром-75]
judge_day(below(люди, 0), Here, Boxes) => 13 [вечером-28,днём-60,люди- -9,рейсы-2,утром-75]
judge_day(above(рейсы, 6), Here, Boxes) => no
judge(code(push(5), print, push(7), save(рейсы), stop), above(рейсы, 6), Here) => 5
```

```{.prolog .solution}
% until(Команды, Условие, Состояние, Найденное):
% первое состояние, где условие верно
until(Code, Condition, State, Found) :-
    (   call(Condition, State) ->
        Found = State
    ;   State = at(Here, _, _),
        arg(Here, Code, Command),
        after(Command, State, Next),
        until(Code, Condition, Next, Found)
    ).
```

```{.prolog .wrong}
until(Code, Condition, State, Found) :-
    history(Code, 0, State, History),
    once(( member(_-Found, History), call(Condition, Found) )).
```

```{.prolog .wrong}
until(_, Condition, State, State) :-
    call(Condition, State).
until(Code, Condition, State, Found) :-
    State = at(Here, _, _),
    arg(Here, Code, Command),
    after(Command, State, Next),
    until(Code, Condition, Next, Found).
```

```{.prolog .wrong}
until(Code, Condition, State, Found) :-
    State = at(Here, _, _),
    arg(Here, Code, Command),
    after(Command, State, Next),
    (   call(Condition, Next) ->
        Found = Next
    ;   until(Code, Condition, Next, Found)
    ).
```

::: {.hint}
Условие либо верно сейчас, и тогда искать больше нечего, либо надо сделать один ход и спросить то же самое о следующем состоянии.
:::
::: {.hint}
Ход делают три цели: достать адрес из состояния, взять команду через `arg`, выполнить её через `after`. Посмотрите, как это сделано в `history`.
:::
::: {.answer title="Как спросить о субботе"}
`ready(day, [утром-75, днём-60, вечером-28], Code, State), until(Code, below(люди, 0), State, Found).` Состояние в ответе покажет память словарём, в том виде, в каком его хранит `assoc`.
:::
:::

::: {.exercise #ex-39p-2 uses="saturday"}
**2.** Савва видит в ящике странное число и хочет знать, откуда оно. Опишите `last_write(Record, Moves, Name, Line)`: после `Moves` ходов в ящике `Name` лежит то, что записала строка `Line`. То есть из всех чисел, записанных в этот ящик за первые `Moves` ходов, нужно последнее. Строка — пара из номера и текста, как в ответах `wrote`.

В записи той субботы после 50 ходов в `люди` ещё лежит минус девять, и верный ответ — строка 4. После 51 хода это уже строка 7: `wrote` говорит «после 50 ходов», потому что тогда запись была только на очереди, а сделана она пятьдесят первым ходом. Если в ящик программа ещё ничего не писала, ответ `false`, даже когда число там есть: `утром` заполнила Зоя. Запись, число ходов и имя известны.

```{.prolog .answer-cell}
% last_write(Запись, Ходы, Имя, Строка):
% кто последним писал в ящик к этому времени
```

```{.prolog .checks}
+ judge_last(Moves, Name, Number, Text) :- saturday(Record), last_write(Record, Moves, Name, Number-Text).
judge_last(50, люди, Number, _) => 4
judge_last(51, люди, Number, _) => 7
judge_last(104, люди, Number, _) => 14
judge_last(104, рейсы, Number, '  пусть рейсы = рейсы + 1') => 15
judge_last(3, люди, Number, _) => no
judge_last(4, люди, Number, _) => 2
judge_last(104, утром, Number, _) => no
```

```{.prolog .solution}
% last_write(Запись, Ходы, Имя, Строка):
% кто последним писал в ящик к этому времени
last_write(Record, Moves, Name, Line) :-
    findall(Found,
            ( wrote(Record, Earlier, Name, _, Found),
              Earlier < Moves ),
            Lines),
    once(append(_, [Line], Lines)).
```

```{.prolog .wrong}
last_write(Record, Moves, Name, Line) :-
    wrote(Record, Earlier, Name, _, Line),
    Earlier < Moves.
```

```{.prolog .wrong}
last_write(Record, Moves, Name, Line) :-
    findall(Found,
            ( wrote(Record, Earlier, Name, _, Found),
              Earlier =< Moves ),
            Lines),
    once(append(_, [Line], Lines)).
```

```{.prolog .wrong}
last_write(Record, _, Name, Line) :-
    findall(Found, wrote(Record, _, Name, _, Found), Lines),
    once(append(_, [Line], Lines)).
```

::: {.hint}
Записи приходят из `wrote` по порядку. Соберите все, что были раньше, и возьмите последнюю. Так же устроена `line_of`.
:::
::: {.hint}
Можно и через `\+`: такая запись была, а более поздней, но всё ещё подходящей, нет.
:::
:::

На июль Лев ввёл правило: после каждого третьего рейса команда отдыхает час. Савва дописал и это, и программа печатает два числа, сколько будет рейсов и сколько часов отдыха. Рейсов она называет подозрительно мало.

```{.prolog .program #rest name="Рейсы и отдых" uses="asking"}
% source(Название, Строки)
source(rest, ["пусть рейсы = 0",
              "пусть отдых = 0",
              "пока люди > 0 делай",
              "  пусть люди = люди - 28",
              "  пусть рейсы = рейсы + 1",
              "  если рейсы = 3 то",
              "    пусть отдых = отдых + 1",
              "    пусть рейсы = 0",
              "  конец",
              "конец",
              "печатай рейсы",
              "печатай отдых"]).

% tried(Строки, Начало, Напечатанное)
tried(Lines, Start, Printed) :-
    read_program(Lines, Tree),
    compiled(Tree, Code),
    ran(Code, Start, Printed).

% rest_put(Ходы, Имя, Число, Строка): запуск, где едут сто
rest_put(Moves, Name, Value, Line) :-
    recorded(rest, [люди-100], Record),
    wrote(Record, Moves, Name, Value, Line).
```

::: {.exercise #ex-39p-3 uses="rest"}
**3.** Найдите ошибку и почините программу. Опишите `mended(Lines)`: `Lines` — строки исправленной программы на языке Саввы. Она получает число в ящике `люди` и печатает ровно два числа: сколько рейсов по двадцать восемь мест нужно, чтобы увезти всех, и сколько раз команда отдохнёт. Отдыхают после каждого третьего рейса, даже если он оказался последним.

Для ста человек должно получиться `[4, 1]`, а сейчас печатается `[1, 1]`. Для семидесяти пяти верно `[3, 1]`, для пятидесяти `[2, 0]`. Проверить готовое можно запросом `mended(Lines), tried(Lines, [люди-100], Printed).`

Отладчик подключён к этой программе отношением `rest_put(Moves, Name, Value, Line)`. Оно говорит то же, что `put`, но о запуске, в котором едут сто человек. Спросите, какие числа и из каких строк попадали в `рейсы`.

```{.prolog .answer-cell}
% mended(Строки): исправленная программа
mended(["пусть рейсы = 0",
        "пусть отдых = 0",
        "пока люди > 0 делай",
        "  пусть люди = люди - 28",
        "  пусть рейсы = рейсы + 1",
        "  если рейсы = 3 то",
        "    пусть отдых = отдых + 1",
        "    пусть рейсы = 0",
        "  конец",
        "конец",
        "печатай рейсы",
        "печатай отдых"]).
```

```{.prolog .checks}
+ judge(People, Printed) :- once(mended(Lines)), tried(Lines, [люди-People], Printed).
judge(100, Printed) => [4,1]
judge(75, Printed) => [3,1]
judge(50, Printed) => [2,0]
judge(0, Printed) => [0,0]
judge(28, Printed) => [1,0]
judge(200, Printed) => [8,2]
judge(260, Printed) => [10,3]
```

```{.prolog .solution}
% mended(Строки): исправленная программа
mended(["пусть рейсы = 0",
        "пусть подряд = 0",
        "пусть отдых = 0",
        "пока люди > 0 делай",
        "  пусть люди = люди - 28",
        "  пусть рейсы = рейсы + 1",
        "  пусть подряд = подряд + 1",
        "  если подряд = 3 то",
        "    пусть отдых = отдых + 1",
        "    пусть подряд = 0",
        "  конец",
        "конец",
        "печатай рейсы",
        "печатай отдых"]).
```

```{.prolog .wrong}
mended(["пусть рейсы = 0",
        "пусть отдых = 0",
        "пока люди > 0 делай",
        "  пусть люди = люди - 28",
        "  пусть рейсы = рейсы + 1",
        "  если рейсы = 3 то",
        "    пусть отдых = отдых + 1",
        "  конец",
        "конец",
        "печатай рейсы",
        "печатай отдых"]).
```

```{.prolog .wrong}
mended(["пусть рейсы = 0",
        "пусть отдых = 0",
        "пока люди > 0 делай",
        "  пусть люди = люди - 28",
        "  пусть рейсы = рейсы + 1",
        "  если рейсы > 2 то",
        "    пусть отдых = отдых + 1",
        "  конец",
        "конец",
        "печатай рейсы",
        "печатай отдых"]).
```

```{.prolog .wrong}
mended(["печатай 4",
        "печатай 1"]).
```

::: {.hint}
Выполните запрос `rest_put(Moves, рейсы, Value, Line)` и просмотрите ответы один за другим. Рейсы должны только прибавляться. Какая строка делает иначе?
:::
::: {.hint}
Один ящик делает две работы: считает все рейсы и считает рейсы после последнего отдыха. Заведите второй. Можно обойтись и без него, если из рейсов вычитать отдых, взятый три раза.
:::
:::

Следующая задача о возвратах, и машиной снова будете вы. Нарисуйте две стопки, одну для чисел, другую для тех, кто ждёт.

::: {.exercise #ex-39p-4 ask="no"}
**4.** Миша написал команды прямо для машины, минуя язык. Функция начинается с адреса 9. Вначале обе стопки и память пусты.

```{.prolog .static}
 1  push(2)            9  save(число)
 2  save(число)       10  load(число)
 3  load(число)       11  jump_zero(19)
 4  call(9)           12  load(число)
 5  print             13  load(число)
 6  load(число)       14  push(1)
 7  print             15  compute(-)
 8  stop              16  call(9)
                      17  compute(+)
                      18  return
                      19  push(100)
                      20  return
```

Исправьте два факта. `printed(Numbers)`: список всех напечатанных чисел по порядку. `waited(Count)`: сколько возвратов ждало на второй стопке, когда она была выше всего.

Если бы первой командой стояло `push(0)`, верно было бы `printed([100, 0])` и `waited(1)`, а `waited(0)` неверно: пока функция работает, главная программа ждёт.

```{.prolog .answer-cell}
% printed(Напечатанное по порядку)
printed([]).
% waited(Сколько ждало самое большее)
waited(0).
```

```{.prolog .checks}
printed(Numbers) => [103,2]
waited(Count) => 3
```

```{.prolog .solution}
% printed(Напечатанное по порядку)
printed([103, 2]).
% waited(Сколько ждало самое большее)
waited(3).
```

```{.prolog .wrong}
printed([103, 0]).
waited(3).
```

```{.prolog .wrong}
printed([103, 2]).
waited(2).
```

```{.prolog .wrong}
printed([100, 2]).
waited(3).
```

::: {.hint}
Функцию вызовут с числом 2, она вызовет себя с 1, а та с 0. Кто из них ждёт, когда выполняется команда 19?
:::
::: {.hint}
Команда 6 достаёт `число` из памяти главной программы. Функция трижды писала в ящик с таким же именем, но в чью память?
:::
::: {.answer title="Что лежало на первой стопке"}
Перед каждым вызовом функция оставляла на ней своё число: сначала 2, потом 1. Последний вызов положил сверху сотню, и два сложения собрали всё это на обратном пути: 1 + 100, потом 2 + 101.
:::
:::

::: {.exercise #ex-39p-5 uses="trips"}
**5.** Глеб пилит прямоугольную доску на одинаковые квадраты, чтобы ничего не осталось и чтобы квадраты были как можно больше. Напишите для него на языке Саввы функцию `квадрат(длина, ширина)`: она возвращает сторону такого квадрата. Размеры — целые числа больше нуля. Подсказывает сам Глеб: если доска не квадратная, отпилите от неё самый большой квадрат, и для остатка ответ будет тот же.

Опишите `square(Lines)`: `Lines` — строки с определением функции, без приказов после него. Для доски 84 на 60 верный ответ 12. Ответ 6 неверен: на такие квадраты доска тоже делится, но есть побольше. Для доски 7 на 5 ответ 1, а для 40 на 40 ответ 40. Проверка сама допишет `печатай квадрат(84, 60)` и запустит программу обеими дорогами.

```{.prolog .answer-cell}
% square(Строки): определение функции квадрат
square(["функция квадрат(длина, ширина)",
        "  верни длина",
        "конец"]).
```

```{.prolog .checks}
+ judge(Call, Walked, Ran) :- once(square(Lines)), append(Lines, [Call], All), both_ways(All, [], Walked, Ran).
judge("печатай квадрат(84, 60)", Walked, Ran) => [12] [12]
judge("печатай квадрат(60, 84)", Walked, Ran) => [12] [12]
judge("печатай квадрат(7, 5)", Walked, Ran) => [1] [1]
judge("печатай квадрат(40, 40)", Walked, Ran) => [40] [40]
judge("печатай квадрат(30, 10)", Walked, Ran) => [10] [10]
judge("печатай квадрат(18, 27) + квадрат(1, 9)", Walked, Ran) => [10] [10]
```

```{.prolog .solution}
% square(Строки): определение функции квадрат
square(["функция квадрат(длина, ширина)",
        "  если длина > ширина то",
        "    пусть длина = квадрат(длина - ширина, ширина)",
        "  иначе",
        "    если ширина > длина то",
        "      пусть длина = квадрат(длина, ширина - длина)",
        "    конец",
        "  конец",
        "  верни длина",
        "конец"]).
```

```{.prolog .wrong}
square(["функция квадрат(длина, ширина)",
        "  если длина > ширина то",
        "    пусть длина = квадрат(длина - ширина, ширина)",
        "  конец",
        "  верни длина",
        "конец"]).
```

```{.prolog .wrong}
square(["функция квадрат(длина, ширина)",
        "  если длина > ширина то",
        "    пусть длина = ширина",
        "  конец",
        "  верни длина",
        "конец"]).
```

```{.prolog .wrong}
square(["функция квадрат(длина, ширина)",
        "  если длина > ширина то",
        "    пусть длина = длина - ширина",
        "  иначе",
        "    если ширина > длина то",
        "      пусть длина = ширина - длина",
        "    конец",
        "  конец",
        "  верни длина",
        "конец"]).
```

::: {.hint}
Случаев три: длина больше, ширина больше, они равны. В третьем случае ответ готов. Для первых двух функция может позвать себя с доской поменьше.
:::
::: {.hint}
`верни` одно и стоит в конце. Поэтому ответ вызова сначала положите в ящик: `пусть длина = квадрат(длина - ширина, ширина)`.
:::
::: {.answer title="Можно и циклом"}
Пока длина не равна ширине, отнимать меньшее от большего. Условия «не равно» в языке нет, но подойдёт `(длина - ширина) * (длина - ширина) > 0`. Проверка такое решение тоже примет.
:::
:::

В последней задаче язык растёт во всех слоях сразу. Функции иногда зовут не ради ответа. Савва написал `объяви(рейсы)`, она печатает числа для таблички на причале, а возвращает что-нибудь, лишь бы было. Но вызов умеет стоять только в формуле, и ответ приходится куда-то девать.

::: {.exercise #ex-39p-6 uses="trips"}
**6.** Добавьте приказ `вызови`: за этим словом стоит вызов функции. Он выполняет функцию, со всей её печатью, а число, которое она вернула, выбрасывает. Ящики того, кто зовёт, не меняются. Понадобится по одной новой записи для `keyword`, `statement`, `step`, `code` и, если захотите новую команду машины, для `moves`.

После этого `both_ways(["функция объяви(число)", "печатай число печатай число + 1 верни 0 конец", "вызови объяви(5) печатай 9"], [], Walked, Ran)` должно дать `[5, 6, 9]` на обоих местах. Ответ `[5, 6, 0, 9]` неверен: ноль вернули, но печатать его никто не просил. И ещё одно, чего печать не покажет. Когда стековая машина дошла до `stop`, стопка чисел должна быть пуста, проверка посмотрит и на неё.

```{.prolog .answer-cell}
% keyword(вызови, Слово)

% statement(Приказ) --> слова
% step(Приказ, Функции, Было, Стало) --> напечатанное
% code(Приказ) --> команды
% moves(Команда, Было, Стало)
```

```{.prolog .checks}
+ judge_left(Lines, Stack) :- read_whole(Lines, Program), assembled(Program, Code), empty_assoc(Memory), once(judge_run(Code, with(at(1, [], Memory), []), Stack)).
+ judge_run(Code, with(at(Here, Stack, Memory), Waiting), Left) :- arg(Here, Code, Command), judge_go(Command, Code, with(at(Here, Stack, Memory), Waiting), Left).
+ judge_go(stop, _, with(at(_, Stack, _), _), Stack).
+ judge_go(print, Code, with(at(Here, [_|Stack], Memory), Waiting), Left) :- Next is Here + 1, judge_run(Code, with(at(Next, Stack, Memory), Waiting), Left).
+ judge_go(Command, Code, Before, Left) :- moves(Command, Before, After), judge_run(Code, After, Left).
both_ways(["функция объяви(число)", "печатай число печатай число + 1 верни 0 конец", "вызови объяви(5) печатай 9"], [], Walked, Ran) => [5,6,9] [5,6,9]
both_ways(["функция а(люди)", "пусть люди = люди * 2 печатай люди верни люди конец", "вызови а(люди) печатай люди"], [люди-7], Walked, Ran) => [14,7] [14,7]
both_ways(["функция а(б) печатай б верни б конец", "функция в(б, г) вызови а(г) вызови а(б) верни 1 конец", "печатай в(3, 4)"], [], Walked, Ran) => [4,3,1] [4,3,1]
read_whole(["вызови 5"], _) => no
judge_left(["функция а(б) верни б конец", "вызови а(5) вызови а(6) печатай 9"], Stack) => []
judge_left(["функция а(б) верни б конец", "пусть я = 3 пока я > 0 делай вызови а(я) пусть я = я - 1 конец"], Stack) => []
```

```{.prolog .solution}
keyword(вызови, perform).

statement(perform(call(Name, Formulas))) -->
    [perform], part(call(Name, Formulas)).

step(perform(Call), Functions, Memory, Memory) -->
    value(Call, Functions, Memory, _).

code(perform(Call)) --> computed(Call), [drop].

moves(drop, with(at(Here, [_|Stack], Memory), Waiting),
      with(at(Next, Stack, Memory), Waiting)) :-
    Next is Here + 1.
```

```{.prolog .wrong}
keyword(вызови, perform).
statement(perform(call(Name, Formulas))) -->
    [perform], part(call(Name, Formulas)).
step(perform(Call), Functions, Memory, Memory) -->
    value(Call, Functions, Memory, _).
code(perform(Call)) --> computed(Call).
```

```{.prolog .wrong}
keyword(вызови, perform).
statement(perform(call(Name, Formulas))) -->
    [perform], part(call(Name, Formulas)).
step(perform(Call), Functions, Memory, Memory) -->
    step(print(Call), Functions, Memory, Memory).
code(perform(Call)) --> computed(Call), [print].
```

```{.prolog .wrong}
keyword(вызови, perform).
statement(perform(call(Name, Formulas))) -->
    [perform], part(call(Name, Formulas)).
step(perform(_), _, Memory, Memory) --> [].
code(perform(Call)) --> computed(Call), [drop].
moves(drop, with(at(Here, [_|Stack], Memory), Waiting),
      with(at(Next, Stack, Memory), Waiting)) :-
    Next is Here + 1.
```

::: {.hint}
Начните с грамматики. Разбирать вызов заново не нужно: `part(call(Name, Formulas))` уже умеет это делать.
:::
::: {.hint}
Интерпретатор берёт значение у `value` и ничего с ним не делает. У машины после команд вызова на стопке лежит одно лишнее число. Его должна снять новая команда, назовём её `drop`.
:::
::: {.answer title="Можно ли без новой команды"}
Можно: `code(perform(Call)) --> computed(Call), [jump_zero(Next), label(Next)]`. `jump_zero` снимает число, а прыгает в любом случае на следующую команду. А вот `save(лишнее)` не годится, хотя печать будет верной: у того, кто зовёт, появится ящик, о котором он не просил.
:::
:::

## Дальше сами

Языку Саввы ещё есть куда расти. Вот несколько мест, с которых можно начать, от лёгкого к трудному. Готовых решений у нас для них нет, и проверять себя придётся сверкой.

- **`и` и `или` в условиях.** Два новых слова, записи в грамматике и по записи в `result`. Работы на час, если не забыть, что теперь условие бывает из двух частей.
- **Сказать, где опечатка.** `read_whole` на любую ошибку отвечает `false`. Пусть назовёт строку. Работа на вечер, начало в [разделе 19.10](ch19.html).
- **Отладчик для функций.** Внутри `after` придётся заменить `does` на `moves`, запись для `print` приспособить к новому состоянию, научить таблицу строк заглядывать в определения, а в снимке показать, кто ждёт. Вечер или два, зато пользы больше всего.
- **`верни` посреди функции.** Для компилятора это почти даром. А интерпретатору трудно: надо пропустить все приказы, которые ещё не выполнены, даже если мы внутри трёх циклов. Подумайте, что `step` должен сообщать кроме памяти.
- **Не ждать напрасно.** Если сразу после `call` стоит `return`, ждать уже нечего, и вторая стопка могла бы не расти. Самое трудное здесь — убедиться, что ничего не сломалось.

Держать всё это на странице быстро станет тесно. [Глава 28](ch28.html) рассказывает, как поставить Пролог на свой компьютер. Скопируйте в один файл обе свёрнутые программы, а за ними клетки второго вечера от «Функций в грамматике» до «Обеими дорогами». Программу Саввы, ту, что с функцией, положите отдельно, как обыкновенный текст, `trips.txt`, и после последней строки нажмите Enter. Чтобы читать её оттуда, допишите в конец такое:

```{.prolog .static}
:- use_module(library(pio)).

% lines(Строки): файл, разрезанный по концам строк
lines([]) --> [].
lines([Line|Lines]) --> line(Line), "\n", lines(Lines).

line([]) --> [].
line([Char|Chars]) -->
    [Char], { dif(Char, '\n') }, line(Chars).

% run_file(Файл, Начало, Напечатанное)
run_file(File, Start, Printed) :-
    once(phrase_from_file(lines(Lines), File)),
    both_ways(Lines, Start, Printed, Printed).
```

Мы так и сделали и выполнили запрос `run_file("trips.txt", …, Printed)` с субботними числами. Пришло `Printed = [7]`. Теперь у вас есть язык, программы на котором можно писать в любом редакторе, не зная о Прологе ничего.

## Третья страница

Второй вечер тоже кончается. Савва переписывает новую программу на лист картона и вешает в рубке. Завтра Зоя пришлёт три числа, и если ответ опять не сойдётся с тем, что видно с парома, он будет знать, о чём спросить сначала.

Миша перечитывает исписанное. На первой странице отладчик, на второй функции, и на полях у обеих мелко помечено, что ещё можно добавить. Савва гасит в рубке свет, и они идут по сходням на берег.

На этом основной курс закончен. Спасибо, что прошли его с нами. Третья страница в тетради осталась чистой.
