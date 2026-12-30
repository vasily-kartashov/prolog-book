---
title: Спасите старый код
number: П
part: Часть IV. Где кончается логика. Проект
lang: ru
---

В субботу после закрытия Клара и Миша привозят жёлтый компьютер обратно в музей, на один вечер, на детских санках, хотя снега почти не осталось и полозья скребут по асфальту. Зоя освобождает для него угол кассы, где он простоял столько лет. Паром пойдёт через пять дней. С ним приедут летние помощники, и каждому на входе надо будет сказать, в какую дверь и в котором часу ему можно. Весенний список Льва тут не поможет: в нём одни имена, а помощников в Заречье по имени никто не знает.

Раньше это подсказывала программа `access.pl`. Компьютер увезли, а привычки остались: Нина моет пол тогда же, когда мыла, Вера отсчитывает посетителей архива, и никто не помнит, сам он так решил или Пролог-машина. Лев повторяет вчерашнее: заново писать нельзя, чинить на глаз — тоже. Сначала нужно узнать, что программа делает, потом найти, где она ошибается, и только после этого что-то трогать.

::: {.note .remind title="Что понадобится"}
Из [главы 24](ch24.html): как читать чужие `!`, четыре шага. Из [главы 13](ch13.html): примеры и сравнение двух программ. Из [главы 27](ch27.html): `assertz`, `retract` и состояние в аргументах. Из [главы 26](ch26.html): `is` и `>=`. Из [главы 23](ch23.html): стрелка. Новых знаков не будет.
:::

## П.1 Шестьдесят строк

Вот файл целиком. Прочтите его один раз сверху вниз, не стараясь понять всё: хватит общего впечатления, где какая комната.

```{.prolog .program #access name="access.pl"}
:- dynamic(visits/1).
visits(0).

access(watchman, _, _, yes) :- !.
access(_, _, Hour, no) :- night(Hour), !.
access(director, storage, _, no) :- !.
access(director, _, _, yes) :- !.
access(Who, _, Hour, no) :-
    Hour >= 18,
    level(Who, 1), !.
access(Who, hall, Hour, Answer) :- !,
    hall(Who, Hour, Answer).
access(Who, workshop, Hour, Answer) :- !,
    workshop(Who, Hour, Answer).
access(Who, archive, Hour, Answer) :- !,
    archive(Who, Hour, Answer).
access(Who, storage, Hour, Answer) :-
    storage(Who, Hour, Answer).

night(Hour) :- Hour < 8, !.
night(Hour) :- Hour >= 21.

level(director, 3) :- !.
level(restorer, 2) :- !.
level(cashier, 2) :- !.
level(keeper, 2) :- !.
level(_, 1).

hall(Who, _, yes) :-
    level(Who, Level), Level >= 2, !.
hall(_, 13, no) :- !.
hall(_, Hour, yes) :- open_at(Hour), !.
hall(_, _, no).

workshop(Who, _, yes) :-
    level(Who, Level), Level >= 2, !.
workshop(helper, Hour, yes) :- open_at(Hour), !.
workshop(_, _, no) :- !.
workshop(child, 15, yes) :- !.

archive(Who, _, yes) :-
    level(Who, Level), Level >= 2, !.
archive(_, Hour, yes) :-
    retract(visits(Before)),
    Visits is Before + 1,
    assertz(visits(Visits)),
    Visits =< 3,
    open_at(Hour), !.
archive(_, _, no).

storage(Who, _, yes) :-
    level(Who, Level), Level >= 2, !.
storage(helper, Hour, yes) :-
    Hour < 10, !.
storage(_, _, no).

open_at(Hour) :-
    Left is 18 - Hour,
    Left >= 1,
    Left =< 8.
```

::: {.note .remind title="Слова этого проекта"}
`access` — доступ\
`watchman`, `director` — сторож, директор\
`restorer`, `cashier`, `keeper` — реставратор, кассир, смотритель\
`helper`, `guest`, `child` — помощник, гость, ребёнок\
`hall`, `workshop` — зал, мастерская\
`archive`, `storage` — архив, кладовая\
`night`, `level`, `visits` — ночь, уровень, посещения\
`first`, `sign` — первый, знак\
`staff`, `outsider`, `insider` — сотрудники, пришлые, свои\
`allowed`, `differ` — разрешено, расходятся\
`agreed`, `ask`, `count` — согласны, вопрос, счёт
:::

Кто её написал, никто уже не помнит, и в музее говорят просто «старый кассир». Будем так звать его и мы, только не спутайте с нынешним: Зоя в этой программе `cashier`. Имён в ней вообще нет, одни звания: Глеб — `restorer`, Вера — `keeper`. Поэтому летом программа и пригодится: новому человеку достаточно быть помощником. На запрос она отвечает словом `yes` или `no` на последнем месте. Час `11` означает время от одиннадцати до двенадцати.

Повторим вчерашнее. Утро, гость просится в архив в девять, потом в десять, потом в одиннадцать, и последний запрос задан дважды. Первые две цели сбрасывают счётчик `visits` в ноль, чтобы ответ не зависел от того, что вы спрашивали раньше.

```{.prolog .query for="access"}
?- retractall(visits(_)), assertz(visits(0)), access(guest, archive, 9, One), access(guest, archive, 10, Two), access(guest, archive, 11, Three), access(guest, archive, 11, Four).
   One = no, Two = yes, Three = yes, Four = no.
```

В девять музей закрыт — `no` верно. В десять открыт — `yes` верно. А в одиннадцать и можно, и нельзя. Миша уже тянется к клавиатуре: ошибка нашлась. Лев просит подождать. Ответ изменился, это правда, но вдруг так и задумано?

## П.2 Прежде чем спрашивать

Начнём с шагов, которыми читали тариф парома. Первый: *что известно на входе*. Человек стоит у двери, часы висят на стене, неизвестен только ответ. Значит, три первых места заполнены, четвёртое — пусто. Что бывает, если нарушить этот уговор, видно сразу:

```{.prolog .query for="access"}
?- access(watchman, hall, 3, Answer).
   Answer = yes.
```

А теперь впишем ответ сами:

```{.prolog .query for="access"}
?- access(watchman, hall, 3, no).
   true.
```

Сторожу ночью в зал можно, и сторожу ночью в зал нельзя. С готовым `no` голова первого правила не подошла, до его знака `!` дело не дошло, и запрос провалился ниже, к ночной записи. Старый кассир так не спрашивал — его программа обещала отвечать только на пустое место. Ошибкой это не назовёшь, но запомним: *готовый ответ в запросе обходит отсечение*. И спрашивать старую программу будем только так, как спрашивал он.

Второй шаг: *о чём молчит каждая запись*. Для `access` получается вот что.

| № | Сказано | Умолчали |
|:--|:--------------------|:---------------------------|
| 1 | сторожу можно всегда | |
| 2 | ночью нельзя | не сторож |
| 3 | директору нельзя в кладовую | не ночь |
| 4 | директору можно | не ночь, не кладовая |
| 5 | с шести первому уровню нельзя | не сторож, не директор, не ночь |
| 6–9 | дальше решает комната | всё это, и ещё не вечер для первого уровня |

Записи о комнатах читаются так же. Вторая запись `hall` не оговаривает, что речь не о сотруднике, четвёртая — что музей закрыт. Кое о чём умалчивают и вспомогательные отношения. `level(_, 1)` стоит последней и означает «все прочие»: гость, ребёнок, помощник, а заодно любая опечатка. В `open_at` умолчали о смысле чисел. До шести часов должно оставаться не меньше часа и не больше восьми, то есть музей открыт с десяти до шести.

::: {.note .care title="Опечатка проходит в зал"}
Спросите `access(gest, hall, 11, Answer).` Такого звания нет, но запись для всех прочих даст ему первый уровень, и ответом будет `yes`. Программа с `kind` и `outsider`, как у нас дальше, ответила бы `no`.
:::

Есть и строка, которая ничего не делает. К `level(director, 3)` никто не обращается: директора разобрали раньше, в третьей и четвёртой записях `access`. Вреда от неё нет.

## П.3 Снимок

Читать мы умеем, а верить своему чтению на слово не станем. Прежде чем менять программу, запишем, *как она отвечает сейчас*, на все запросы, какие ей могут задать, вместе с ошибками. Потом с этой записью можно сверять любую правку. Программисты называют её **эталонным снимком**. Слово «эталон» тут значит «с чем сравнивают», а правильности никто не обещал.

Какие запросы выбрать? Чтобы понять, можно ли перебрать их все, посчитаем, сколько их. Званий восемь, комнат четыре, часов двадцать четыре — итого 768. Для человека с карандашом это вечер, для Пролог-машины — одно мгновение, так что выбирать не придётся. Мешает только счётчик. Из-за него ответ зависит и от предыдущих запросов, поэтому пока договоримся: каждый запрос задают первым за день.

::: {.note .lang title="Golden master"}
В Java и Python так берутся за любой код без тестов. Записывают его ответы как есть (*golden master*) или пишут по ним тесты, *characterization tests*. Там входных данных обычно слишком много, поэтому берут выборку. Здесь известны все значения каждого места, и перебирает их сама Пролог-машина.
:::

```{.prolog .program #table name="Снимок" uses="access"}
:- use_module(library(clpz)).
:- use_module(library(dif)).
:- use_module(library(lists)).
:- use_module(library(iso_ext)).

kind(watchman).
kind(director).
kind(restorer).
kind(cashier).
kind(keeper).
kind(helper).
kind(guest).
kind(child).

room(hall).
room(workshop).
room(archive).
room(storage).

hour(Hour) :- Hour in 0..23, label([Hour]).

% first(Кто, Куда, Час, Ответ): старая программа, первый вопрос дня
first(Who, Room, Hour, Answer) :-
    retractall(visits(_)),
    assertz(visits(0)),
    access(Who, Room, Hour, Answer).

sign(yes, +).
sign(no, '.').

% show_row(Кто, Куда): сутки одной строкой
show_row(Who, Room) :-
    forall(( hour(Hour), first(Who, Room, Hour, Answer),
             sign(Answer, Sign) ),
           write(Sign)),
    write(' '), write(Room), nl.

show_table :-
    forall(kind(Who),
           ( write(Who), nl,
             forall(room(Room), show_row(Who, Room)) )).
```

В каждой строке двадцать четыре знака, по одному на час, от полуночи до полуночи. Плюс значит «можно».

```{.prolog .query}
?- show_table.
watchman
++++++++++++++++++++++++ hall
++++++++++++++++++++++++ workshop
++++++++++++++++++++++++ archive
++++++++++++++++++++++++ storage
director
........+++++++++++++... hall
........+++++++++++++... workshop
........+++++++++++++... archive
........................ storage
restorer
........++++++++++...... hall
........++++++++++...... workshop
........++++++++++...... archive
........++++++++++...... storage
cashier
........++++++++++...... hall
........++++++++++...... workshop
........++++++++++...... archive
........++++++++++...... storage
keeper
........++++++++++...... hall
........++++++++++...... workshop
........++++++++++...... archive
........++++++++++...... storage
helper
..........+++.++++...... hall
..........++++++++...... workshop
..........++++++++...... archive
........++.............. storage
guest
..........+++.++++...... hall
........................ workshop
..........++++++++...... archive
........................ storage
child
..........+++.++++...... hall
........................ workshop
..........++++++++...... archive
........................ storage
   true.
```

Шестьдесят строк со знаками `!` превратились в картинку, которую Лев может прочесть без Миши. Он ведёт пальцем и останавливается четыре раза.

::: {.note .fig}
![Четыре места, где остановился палец Льва. Два из них окажутся ошибками.](fig/old-table.svg)
:::

## П.4 Ошибка или правило?

Дыра в час дня. Весь день гостям в зал можно, а с часу до двух — нельзя. Миша готов её залатать, но Нина, которая как раз выжимает тряпку, удивляется вопросу. В час она моет пол в зале, и до двух он сохнет. Мыла бы и без программы, только гости бы скользили.

Пустая строка у директора. Сторожу в кладовую можно, кассиру можно, а директору нельзя ни в какой час. Лев уверен, что это описка, и даже немного обижен. Объясняет Роза Макаровна — она зашла за Верой. Когда музей открывали, директором была она сама, и правило придумала тоже она: кто подписывает счета за краски, тот не ходит считать банки. Тогда и считают честно, и подписывают внимательно. «Я туда двадцать лет не заходила», — говорит она с гордостью.

Две странности оказались правилами. Если бы мы «починили» их заодно, никто бы не заметил до первого гостя на мокром полу.

::: {.note .fact title="Ключ у одних, дверь у других"}
Храм Гроба Господня в Иерусалиме делят несколько христианских общин, а железный ключ от него хранит мусульманская семья Джуда. Открывает дверь другая мусульманская семья, Нусейбе, как сторона [ни с кем из общин не связанная](https://en.wikipedia.org/wiki/Church_of_the_Holy_Sepulchre). Порядок ведут со времён Саладина, с XII века. Переписчик программы наверняка счёл бы вторую семью лишней.
:::

Дальше — сотрудники. Реставратор, смотритель и нынешний кассир теряют доступ в шесть, вместе с гостями. А в программе у них второй уровень, и вечерний запрет написан для первого. Что же говорит `level`?

```{.prolog .query for="table"}
?- level(restorer, Level).
   Level = 2.
```

А старый кассир в пятой записи спрашивает иначе, с готовым числом:

```{.prolog .query for="table"}
?- level(restorer, 1).
   true.
```

Вот и уговор из второго раздела, нарушенный самим кассиром. Снаружи он всегда спрашивал с пустым местом, а внутри, в пятой записи `access`, поставил готовую единицу. Голова правила `level(restorer, 2)` с ней не совпала, её `!` не сработал, и ответила последняя запись — та, что для всех прочих. Первый уровень оказался у каждого.

::: {.note .fig}
![Запрос с готовой единицей проходит мимо знака «!» и попадает к записи для всех прочих.](fig/old-slip.svg)
:::

Глеб подтверждает: клей сохнет до девяти, он всегда работал вечерами. Каждый вечер Пролог-машина говорила «нельзя», и каждый вечер он звонил Тимуру, чтобы тот впустил. Вера, когда засиживалась над описью, звонила тоже. Это *первая ошибка*. Запись говорит одно, программа делает другое, и люди жили так, как говорит запись.

Последняя остановка — ребёнок у мастерской. Точки во всю строку. Но ведь в тексте есть `workshop(child, 15, yes)`! Посмотрите, что стоит над ней: `workshop(_, _, no) :- !.` Эта запись подходит ко всем, кто до неё дошёл, и из-за отсечения до следующей очередь не доходит. Кассир, видимо, дописал строчку позже и поставил её в конец, куда обычно дописывают. А в три часа у Глеба кружок, дети клеят шахматные доски, и он пускал их сам. *Вторая ошибка*: запись, до которой не дойти.

::: {.note .care title="Чем ошибка отличается от странности"}
Одного взгляда на ответ мало. У обеих ошибок нашлось по два свидетеля: строка в самой программе, которая велит иное, и человек, который жил по этой строке. У перерыва и у кладовой оба свидетеля говорят, что всё верно.
:::

## П.5 Что Пролог-машина помнит

Снимок сделан с уговором «первый запрос дня», и всё, что связано со счётчиком, в него не попало. Чтобы увидеть работу памяти, одного запроса мало — нужен целый день. Запишем день списком запросов и пропустим его через старую программу по порядку:

```{.prolog .program #old-day name="Старый день" uses="table"}
% ask(Кто, Куда, Час): один вопрос у двери

% old_day(Вопросы, Ответы): старая программа, весь день подряд
old_day(Asks, Answers) :-
    retractall(visits(_)),
    assertz(visits(0)),
    maplist(old_ask, Asks, Answers).

old_ask(ask(Who, Room, Hour), Answer) :-
    access(Who, Room, Hour, Answer).
```

Четыре гостя один за другим приходят в архив:

```{.prolog .query}
?- old_day([ask(guest, archive, 10), ask(guest, archive, 11), ask(guest, archive, 11), ask(guest, archive, 12)], Answers).
   Answers = [yes,yes,yes,no].
```

Троих пустили, четвёртого — нет. Вера кивает: в архив больше трёх посторонних в день не водят, папки достаёт она сама, а стремянка одна. То, что ответ меняется, Миша принял за ошибку, а это правило. На один и тот же запрос программа *должна* отвечать по-разному — до третьего гостя и после. Счёт начинался заново каждое утро, когда кассир включал компьютер и загружал программу. Весенний приказ строже, по нему в архив ходят только с пропуском, но на лето Лев возвращает старый порядок: приезжие едут как раз за папками.

Только вот утром, с которого мы начали, к последнему запросу пустили лишь двоих — в десять и в одиннадцать. Третье место ещё оставалось, а в нём отказали. Кто его занял? Посмотрим на день, когда люди пришли рано:

```{.prolog .query}
?- old_day([ask(guest, archive, 8), ask(child, archive, 9), ask(guest, archive, 9), ask(guest, archive, 11)], Answers).
   Answers = [no,no,no,no].
```

Архив пуст, а в него никого не пускают до самого вечера. В записи `archive` счётчик растёт раньше, чем проверяют час. `open_at` отказывает, Пролог-машина делает возврат, но `retract` и `assertz` при возврате не откатываются — вы видели это в двадцать седьмой главе. Место потрачено на того, кого не пустили. *Третья ошибка*: счётчик переживает отказ. «Так вот почему летом они стояли под дверью», — говорит Вера.

::: {.note .fig}
![Возврат отменяет ответ, но не отменяет запись в счётчике.](fig/old-count.svg)
:::

::: {.note .lang title="Проверка с последствиями"}
В Java или Python так бывает с методом `canEnter()`, который по дороге увеличивает поле `visits`. Имя обещает проверку, а тело меняет объект. Лечат одинаково, отделяя проверку от изменения. Разница в том, что в Прологе к неудаче прибавляется возврат, и по привычке ждёте, что он уберёт за собой всё.
:::

Итого три ошибки и три правила, похожих на ошибки. Ни одну строчку мы пока не тронули.

## П.6 Точь-в-точь, вместе с ошибками

Теперь можно писать новую программу. Чинить в ней сразу ничего не будем. Сначала она должна отвечать *в точности как старая*, ошибки включая. Тогда всякое расхождение на этом шаге означает, что мы чего-то не поняли, и гадать, наша это ошибка или кассира, не придётся.

Обе программы будут жить рядом: старая отвечает через `first`, новая — через `new`, а отношение `differ` ищет запросы, на которых они расходятся.

```{.prolog .program #compare name="Сравнение" uses="table"}
staff(restorer).
staff(cashier).
staff(keeper).

outsider(helper).
outsider(guest).
outsider(child).

open_hours(Hour) :- Hour in 10..17.

% new(Кто, Куда, Час, Ответ): новая программа, всё известно
new(Who, Room, Hour, Answer) :-
    (   allowed(Who, Room, Hour)
    ->  Answer = yes
    ;   Answer = no
    ).

% differ(Кто, Куда, Час, Старый ответ, Новый ответ)
differ(Who, Room, Hour, Old, New) :-
    kind(Who), room(Room), hour(Hour),
    first(Who, Room, Hour, Old),
    new(Who, Room, Hour, New),
    dif(Old, New).

% agreed(Сколько): на стольких вопросах ответы совпали
agreed(Count) :-
    findall(Who,
        ( kind(Who), room(Room), hour(Hour),
          first(Who, Room, Hour, Answer),
          new(Who, Room, Hour, Answer) ),
        Same),
    length(Same, Count).
```

Стрелка здесь на месте. К ней приходят, когда звание, комната и час уже названы, и она только переводит «да» и «нет» в слова. Сами правила лягут в `allowed`, где стрелок не будет. `allowed` говорит лишь о том, что можно, а чего она не сказала, того нельзя. Старые записи с ответом `no`, а их было восемь, при этом исчезают.

Вот первый набросок. В нём нарочно забыты две вещи, которые легко забыть и не нарочно. Вечер сотрудников и детский кружок сюда не входят: эти ошибки мы пока повторяем намеренно.

```{.prolog .program #draft name="Набросок" uses="compare"}
% allowed(Кто, Куда, Час)
allowed(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
allowed(director, Room, Hour) :-
    room(Room), Hour in 8..20.
allowed(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..17.
allowed(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour).
allowed(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
allowed(helper, workshop, Hour) :-
    open_hours(Hour).
allowed(helper, storage, Hour) :-
    Hour in 8..9.
```

Сравним. `bagof` соберёт часы в стопки, чтобы не читать расхождения по одному:

```{.prolog .query}
?- bagof(Hour, differ(Who, Room, Hour, Old, New), Hours).
   Who = child, Room = hall, Old = no, New = yes, Hours = [13]
;  Who = director, Room = storage, Old = no, New = yes, Hours = [8,9,10,11,12,13,14,15,16,17,18,19,20]
;  Who = guest, Room = hall, Old = no, New = yes, Hours = [13]
;  Who = helper, Room = hall, Old = no, New = yes, Hours = [13].
```

Мокрый пол и банки с красками. Сравнение нашло обе пропажи, хотя ничего не знает ни о Нине, ни о Розе Макаровне. Допишем их, по условию на каждую:

```{.prolog .program #exact name="Точь-в-точь" uses="compare"}
% allowed(Кто, Куда, Час)
allowed(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
allowed(director, Room, Hour) :-
    room(Room), dif(Room, storage), Hour in 8..20.
allowed(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..17.
allowed(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour), Hour #\= 13.
allowed(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
allowed(helper, workshop, Hour) :-
    open_hours(Hour).
allowed(helper, storage, Hour) :-
    Hour in 8..9.
```

```{.prolog .query}
?- differ(Who, Room, Hour, Old, New).
   false.
```

Расхождений нет. Но программа ответила бы `false` и в том случае, если бы старая версия ничего не находила или список званий был пуст: тринадцатая глава об этом предупреждала. Поэтому проверим ещё и число совпадений — для этого в программе сравнения есть `agreed`.

```{.prolog .query}
?- agreed(Count).
   Count = 768.
```

Все 768. Семь записей без единого `!` отвечают на первый запрос дня так же, как шестьдесят строк кассира.

::: {.note .fact title="Рука на полке"}
Статую Лаокоона нашли в 1506 году без правой руки. Микеланджело полагал, что рука была согнута за плечо, но ей приделали [вытянутую вверх](https://en.wikipedia.org/wiki/Laoco%C3%B6n_and_His_Sons), героическую. Четыреста лет спустя на строительном дворе в Риме нашёлся обломок согнутой руки. Полвека он пролежал в музее, пока в 1957-м его не поставили на место, а в 1980-х убрали и позднейшие добавки у сыновей. Подходит ли обломок, спорят до сих пор.
:::

## П.7 По одной ошибке за раз

С этой минуты расхождения будут появляться по нашей воле. Работаем так: одна правка — одно сравнение, причём мы заранее формулируем, что именно в нём должно измениться.

::: {.note .fig}
![Круг, по которому идёт работа. Лишнее расхождение отправляет правку назад.](fig/old-loop.svg)
:::

Первая правка: открываем сотрудникам доступ до девяти вечера — меняем одно число в третьей записи. Изменить она должна вот что: реставратору, кассиру и смотрителю откроются все комнаты в шесть, в семь и в восемь вечера. Девять пар «звание и час», и так в каждой комнате.

```{.prolog .program #late name="Первая правка" uses="compare"}
% allowed(Кто, Куда, Час)
allowed(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
allowed(director, Room, Hour) :-
    room(Room), dif(Room, storage), Hour in 8..20.
allowed(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..20.
allowed(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour), Hour #\= 13.
allowed(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
allowed(helper, workshop, Hour) :-
    open_hours(Hour).
allowed(helper, storage, Hour) :-
    Hour in 8..9.
```

```{.prolog .query}
?- bagof(Who-Hour, Old^New^differ(Who, Room, Hour, Old, New), Pairs).
   Room = archive, Pairs = [restorer-18,restorer-19,restorer-20,cashier-18,cashier-19,cashier-20,keeper-18,keeper-19,keeper-20]
;  Room = hall, Pairs = [restorer-18,restorer-19,restorer-20,cashier-18,cashier-19,cashier-20,keeper-18,keeper-19,keeper-20]
;  Room = storage, Pairs = [restorer-18,restorer-19,restorer-20,cashier-18,cashier-19,cashier-20,keeper-18,keeper-19,keeper-20]
;  Room = workshop, Pairs = [restorer-18,restorer-19,restorer-20,cashier-18,cashier-19,cashier-20,keeper-18,keeper-19,keeper-20].
```

Все четыре комнаты, в каждой девять пар, чужих нет. Вторая правка: открываем детям мастерскую в три часа — добавляем одну новую запись. Прибавиться должна одна пара, и только в мастерской.

```{.prolog .program #fixed name="Две ошибки исправлены" uses="compare"}
% allowed(Кто, Куда, Час)
allowed(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
allowed(director, Room, Hour) :-
    room(Room), dif(Room, storage), Hour in 8..20.
allowed(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..20.
allowed(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour), Hour #\= 13.
allowed(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
allowed(helper, workshop, Hour) :-
    open_hours(Hour).
allowed(child, workshop, 15).
allowed(helper, storage, Hour) :-
    Hour in 8..9.
```

```{.prolog .query}
?- bagof(Who-Hour, Old^New^differ(Who, workshop, Hour, Old, New), Pairs).
   Pairs = [restorer-18,restorer-19,restorer-20,cashier-18,cashier-19,cashier-20,keeper-18,keeper-19,keeper-20,child-15].
```

Десятая пара, `child-15`, на месте. А не задели ли мы другие комнаты?

```{.prolog .query}
?- differ(child, Room, Hour, Old, New).
   Room = workshop, Hour = 15, Old = no, New = yes
;  false.
```

Кроме мастерской, у детей не изменилось ничего. Мокрый пол на месте, краски от директора заперты.

Осталась третья ошибка, счётчик. Теперь не придётся хранить его в отдельном факте. Сколько посторонних уже побывало в архиве, скажет аргумент: столько было до входа, столько стало после. Счёт меняет только тот вход, который состоялся.

```{.prolog .program #enter name="Счёт в аргументах" uses="old-day fixed"}
insider(watchman).
insider(director).
insider(Who) :- staff(Who).

% count(Кто, Куда, Было, Стало): как вход меняет счёт архива
count(Who, archive, Before, After) :-
    outsider(Who),
    Before #< 3,
    After #= Before + 1.
count(Who, archive, Same, Same) :-
    insider(Who).
count(_, Room, Same, Same) :-
    dif(Room, archive).

% enter(Кто, Куда, Час, Было, Стало): вход разрешён
enter(Who, Room, Hour, Before, After) :-
    allowed(Who, Room, Hour),
    count(Who, Room, Before, After).

% new_day(Вопросы, Было, Ответы)
new_day([], _, []).
new_day([ask(Who, Room, Hour)|Asks], Before, [Answer|Answers]) :-
    (   enter(Who, Room, Hour, Before, Now)
    ->  Answer = yes, After = Now
    ;   Answer = no, After = Before
    ),
    new_day(Asks, After, Answers).

% sample(Вопрос): из этих вопросов составим пробные дни
sample(ask(guest, archive, 9)).
sample(ask(child, archive, 11)).
sample(ask(keeper, archive, 12)).
sample(ask(guest, archive, 19)).

% differ_day(Вопросы, Старые ответы, Новые ответы)
differ_day(Asks, Old, New) :-
    maplist(sample, Asks),
    old_day(Asks, Old),
    new_day(Asks, 0, New),
    dif(Old, New).

% agreed_days(Длина, Сколько): дни без раннего гостя,
% в которых ответы совпали
agreed_days(Length, Count) :-
    length(Asks, Length),
    findall(Asks,
        ( maplist(sample, Asks),
          \+ member(ask(guest, archive, 9), Asks),
          old_day(Asks, Same),
          new_day(Asks, 0, Same) ),
        Days),
    length(Days, Count).
```

Пропустим через неё то раннее утро, на котором старая программа закрыла архив на весь день:

```{.prolog .query}
?- new_day([ask(guest, archive, 8), ask(child, archive, 9), ask(guest, archive, 9), ask(guest, archive, 11)], 0, Answers).
   Answers = [no,no,no,yes].
```

Проследим за счётом. В восемь `enter` отказывает, потому что отказало `allowed`, Пролог-машина переходит в нижнюю ветку, и `After` остаётся нулём. Ещё два отказа — и всё тот же ноль. В одиннадцать вход состоялся, `count` прибавило единицу, и следующий гость придёт уже при счёте 1.

::: {.note .remind title="Возврат и аргументы"}
При возврате добавленный с помощью `assertz` факт сохраняется, а значение в аргументе исчезает вместе с шагом, на котором появилось. Если вход не состоялся, `Now` не используется, и в следующий вызов передаётся прежнее `Before`.
:::

Перебрать все дни на свете нельзя: запросов за день бывает сколько угодно. Зато можно выбрать по представителю от каждого случая и составить из них все короткие дни. Случаев у архива четыре: гость до открытия, ребёнок в рабочее время, смотритель, которого не считают, и гость вечером, которому отказывают ещё до счётчика. Какой день выдаёт ошибку? Хватит одного:

```{.prolog .query}
?- length(Asks, 4), once(differ_day(Asks, Old, New)).
   Asks = [ask(guest,archive,9),ask(guest,archive,9),ask(guest,archive,9),ask(child,archive,11)], Old = [no,no,no,no], New = [no,no,no,yes].
```

Трое ранних заняли все места, и ребёнку отказали в пустом архиве. Уберите `once`, и найдутся остальные такие дни, всего семь. А с тремя запросами вместо четырёх ответом будет `false`: короче такого дня нет. Теперь главное. Есть ли расхождения в тот день, когда до открытия никто не приходил? Возьмём дни подлиннее, из пяти запросов.

```{.prolog .query}
?- length(Asks, 5), differ_day(Asks, Old, New), \+ member(ask(guest, archive, 9), Asks).
   false.
```

И снова `false`, которому одному верить рано. Сосчитаем, в скольких таких днях ответы совпали. Для этого в программе лежит `agreed_days`:

```{.prolog .query}
?- agreed_days(5, Count).
   Count = 243.
```

Три оставшихся случая, пять запросов: дней ровно 3 · 3 · 3 · 3 · 3 = 243, и совпали все. Значит, расхождение каждый раз объясняется ранним гостем. Для пробных дней это проверено, для всех остальных мы полагаемся на то, что представители выбраны разумно. Лев просит так и записать.

## П.8 Вечерние вопросы

Старая программа отвечала человеку у двери. Новую можно спросить и о другом. Глебу нужно объявление для детей: куда им можно и когда?

```{.prolog .query for="fixed"}
?- allowed(child, Room, Hour).
   Room = hall, clpz:(Hour in 10..12\/14..17)
;  Room = archive, clpz:(Hour in 10..17)
;  Room = workshop, Hour = 15.
```

Объявление готово, вместе с мокрым полом. Вера спрашивает об архиве: трое посторонних в одиннадцать уже были, кому ещё открыть?

```{.prolog .query for="enter"}
?- enter(Who, archive, 11, 3, After).
   Who = watchman, After = 3
;  Who = director, After = 3
;  Who = restorer, After = 3
;  Who = cashier, After = 3
;  Who = keeper, After = 3
;  false.
```

А Тимур, помолчав, просит узнать, кто мог войти в зал в десять вечера. Все понимают, о каком вечере он думает.

```{.prolog .query for="fixed"}
?- allowed(Who, hall, 22).
   Who = watchman
;  false.
```

«Я», — говорит Тимур. Миша качает головой. Программа знает, кому *было можно*, а белый ферзь пропал не по расписанию. Кто на самом деле вошёл, в ней не записано, и сколько её ни спрашивай, этого она не скажет.

Для Льва Миша печатает листок. Изменены три вещи: сотрудники работают до девяти, детям в три открыта мастерская, до открытия места в архиве не тратятся. Оставлены нарочно три: пол, краски и трое в день. Напротив каждой строки — имя того, кто подтвердил решение. Лев подписывает, Роза Макаровна расписывается рядом, как бывший директор. Старый файл остаётся в папке `museum`, под прежним именем: снимок без него не с чем сверить.

## Попробуйте сами

Задач пять. Вторая и третья про одну и ту же старую программу, но решать их можно в любом порядке. Для пятой возьмите всё, что было в проекте.

::: {.note .remind title="Слова в задачах"}
`test` — проверка\
`rent`, `wrong` — прокат, неверно\
`student`, `adult` — школьник, взрослый\
`hangs`, `stands` — висит, стоит\
`tags`, `none` — номерки, никакой\
`summer`, `changed` — лето, изменилось
:::

::: {.exercise #ex-28p-1 uses="table"}
**1.** Фёдор, Ида, Матвей и Савва перепечатали `access.pl` для своих компьютеров, и каждый один раз ошибся. У Фёдора гостей, детей и помощников пускают в зал уже в девять. Ида пропустила запись о мытье пола. У Матвея директору открыта кладовая весь его день, с восьми утра до девяти вечера. У Саввы помощник ходит в кладовую ещё и в десять утра.

Составьте проверки `test(Who, Room, Hour, Answer)`: на такой запрос, если он первый за день, настоящая старая программа отвечает `Answer`. Проверок не больше шести, и каждую из четырёх копий хотя бы одна должна уличить, то есть спросить там, где копия ответит иначе.

`test(guest, hall, 11, yes)` — верная проверка, но она никого не ловит: в одиннадцать все копии отвечают одинаково. `test(guest, hall, 11, no)` неверна: старая программа скажет `yes`. Если проверка пожалуется на `ida_caught`, копию Иды ни одна проверка не уличила; `fyodor_caught`, `matvey_caught` и `savva_caught` — то же об остальных, а `six_at_most` значит «не больше шести».

```{.prolog .answer-cell}
% test(Кто, Куда, Час, Ответ): так отвечает старая программа
test(guest, hall, 11, yes).
```

```{.prolog .checks}
test(Who, Room, Hour, Answer), first(Who, Room, Hour, Old), dif(Old, Answer) => no
\+ ( test(Who, Room, Hour, Answer), \+ first(Who, Room, Hour, Old) ) => yes
+ fyodor_caught :- test(Who, hall, 9, no), member(Who, [guest, child, helper]).
+ ida_caught :- test(Who, hall, 13, no), member(Who, [guest, child, helper]).
+ matvey_caught :- test(director, storage, Hour, no), member(Hour, [8,9,10,11,12,13,14,15,16,17,18,19,20]).
+ savva_caught :- test(helper, storage, 10, no).
+ six_at_most :- findall(Who, test(Who, _, _, _), All), length(All, Count), Count #=< 6.
fyodor_caught => yes
ida_caught => yes
matvey_caught => yes
savva_caught => yes
six_at_most => yes
```

```{.prolog .solution}
% test(Кто, Куда, Час, Ответ): так отвечает старая программа
test(guest, hall, 9, no).
test(guest, hall, 13, no).
test(director, storage, 12, no).
test(helper, storage, 10, no).
```

```{.prolog .wrong}
test(guest, hall, 10, yes).
test(guest, hall, 13, no).
test(director, storage, 12, no).
test(helper, storage, 10, no).
```

```{.prolog .wrong}
test(guest, hall, 9, no).
test(guest, hall, 13, yes).
test(director, storage, 12, no).
test(helper, storage, 10, no).
```

```{.prolog .wrong}
test(guest, hall, 9, no).
test(guest, hall, 13, no).
test(director, storage, 22, no).
test(helper, storage, 9, yes).
```

::: {.hint}
Копию ловит запрос, на который она отвечает не так, как оригинал. Для Фёдора это девять часов в зале, и спрашивать должен кто-то из пришлых.
:::
::: {.hint}
Ночью директору нельзя никуда ни в оригинале, ни у Матвея. Берите час, когда директор в музее.
:::
::: {.answer title="Почему хватает четырёх"}
По одной проверке на копию. Запрос из середины дня почти бесполезен — ошибки живут на границах: последний час, первый час, исключение внутри промежутка.
:::
:::

Рядом с `access.pl` в папке нашёлся ещё один короткий файл того же почерка, прокат коньков. Коньки выдают на время от одного часа до пяти. Над окошком висело объявление: «Ребёнок — 20 рублей за любое время. Школьник — 20 рублей за час. Взрослый — 40 рублей за час, а от трёх часов — 100 рублей за всё».

```{.prolog .program #rent name="Прокат коньков"}
:- use_module(library(clpz)).

old_rent(child, _, 20) :- !.
old_rent(_, Hours, 100) :- Hours >= 3, !.
old_rent(student, Hours, Rubles) :- !,
    Rubles is 20 * Hours.
old_rent(adult, Hours, Rubles) :-
    Rubles is 40 * Hours.
```

::: {.exercise #ex-28p-2 uses="rent"}
**2.** Объявлению верили, программа считала. Опишите `wrong(Who, Hours, Right)`: человек `Who` брал коньки на `Hours` часов, программа назвала неверную сумму, а по объявлению полагалось `Right` рублей. Званий три: `child`, `student`, `adult`; часы — от 1 до 5.

`wrong(adult, 4, 100)` неверно: сто рублей назвала и программа. На запрос `wrong(Who, Hours, Right)` должны найтись все ошибочные случаи и ничего кроме них, причём часы и сумма должны быть названы числами. Годятся и факты, и правило.

```{.prolog .answer-cell}
% wrong(Кто, Сколько часов, Верная сумма): программа посчитала иначе
```

```{.prolog .checks}
wrong(Who, Hours, Right) => student 3 60 ; student 4 80
wrong(student, 5, Right) => no
wrong(student, 3, 100) => no
wrong(adult, Hours, Right) => no
wrong(child, Hours, Right) => no
```

```{.prolog .solution}
% wrong(Кто, Сколько часов, Верная сумма): программа посчитала иначе
wrong(student, 3, 60).
wrong(student, 4, 80).
```

```{.prolog .wrong}
wrong(student, 3, 60).
wrong(student, 4, 80).
wrong(student, 5, 100).
```

```{.prolog .wrong}
wrong(student, 3, 100).
wrong(student, 4, 100).
```

```{.prolog .wrong}
wrong(child, 3, 20).
wrong(student, 3, 60).
wrong(student, 4, 80).
```

::: {.hint}
Припишите к каждой записи `old_rent` то, о чём она молчит. Кто, кроме взрослых, попадает во вторую?
:::
::: {.hint}
То, что во вторую запись попадают лишние случаи, ещё не гарантирует неверной суммы. Проверьте каждый час отдельно.
:::
::: {.answer title="А пять часов?"}
Школьник за пять часов платит сто и по объявлению, и по программе. Тот, кто проверил бы только самый длинный прокат, ошибки бы не нашёл.
:::
:::

::: {.exercise #ex-28p-3 uses="rent"}
**3.** Перепишите прокат: `rent(Who, Hours, Rubles)`, человек `Who` за `Hours` часов платит по объявлению `Rubles` рублей. Без `!` и без `is`, чтобы спрашивать можно было с любой стороны. Часы только от 1 до 5.

`rent(student, 4, 80)` верно, `rent(student, 4, 100)` неверно. На запрос `rent(Who, 5, 100)` должны найтись и взрослый, и школьник, а на `rent(adult, Hours, 80)` — два часа.

```{.prolog .answer-cell}
% rent(Кто, Сколько часов, Рубли): по объявлению
```

```{.prolog .checks}
rent(student, 4, Rubles) => 80
rent(student, 4, 100) => no
rent(child, 4, Rubles) => 20
rent(adult, 2, Rubles) => 80
rent(adult, 3, Rubles) => 100
rent(adult, 5, Rubles) => 100
rent(adult, 3, 120) => no
rent(Who, 5, 100) => adult ; student
rent(adult, Hours, 80), label([Hours]) => 2
rent(Who, 6, Rubles) => no
rent(Who, 0, Rubles) => no
rent(Who, Hours, 20), label([Hours]) => child 1 ; child 2 ; child 3 ; child 4 ; child 5 ; student 1
rent(Who, Hours, Rubles), label([Hours]) => child 1 20 ; child 2 20 ; child 3 20 ; child 4 20 ; child 5 20 ; student 1 20 ; student 2 40 ; student 3 60 ; student 4 80 ; student 5 100 ; adult 1 40 ; adult 2 80 ; adult 3 100 ; adult 4 100 ; adult 5 100
```

```{.prolog .solution}
% rent(Кто, Сколько часов, Рубли): по объявлению
rent(child, Hours, 20) :-
    Hours in 1..5.
rent(student, Hours, Rubles) :-
    Hours in 1..5,
    Rubles #= 20 * Hours.
rent(adult, Hours, Rubles) :-
    Hours in 1..2,
    Rubles #= 40 * Hours.
rent(adult, Hours, 100) :-
    Hours in 3..5.
```

```{.prolog .wrong}
rent(child, Hours, 20) :-
    Hours in 1..5.
rent(student, Hours, Rubles) :-
    Hours in 1..5,
    Rubles #= 20 * Hours.
rent(adult, Hours, Rubles) :-
    Hours in 1..5,
    Rubles #= 40 * Hours.
rent(adult, Hours, 100) :-
    Hours in 3..5.
```

```{.prolog .wrong}
rent(child, Hours, 20) :-
    Hours in 1..5.
rent(_, Hours, 100) :-
    Hours in 3..5.
rent(student, Hours, Rubles) :-
    Hours in 1..2,
    Rubles #= 20 * Hours.
rent(adult, Hours, Rubles) :-
    Hours in 1..2,
    Rubles #= 40 * Hours.
```

```{.prolog .wrong}
rent(child, Hours, 20) :-
    Hours in 1..5.
rent(student, Hours, Rubles) :-
    Hours in 1..5,
    Rubles #= 20 * Hours.
rent(adult, 2, 80).
rent(adult, 3, 100).
rent(adult, 5, 100).
```

```{.prolog .wrong}
rent(child, _, 20) :- !.
rent(student, Hours, Rubles) :- !,
    Rubles is 20 * Hours.
rent(adult, Hours, 100) :- Hours >= 3, !.
rent(adult, Hours, Rubles) :-
    Rubles is 40 * Hours.
```

::: {.hint}
По записи на каждую строчку объявления, а у взрослого их две. Границу между ними скажите вслух в обеих.
:::
:::

В гардеробе у Маши тоже работала программа кассира. Пальто и шапки висят на крючках под номером, зонты и санки стоят в углу, без номера. Но номер программа брала раньше, чем смотрела на вещь:

```{.prolog .program #cloakroom name="Номерки"}
:- use_module(library(clpz)).
:- use_module(library(lists)).
:- dynamic(next/1).
next(1).

hangs(coat).
hangs(hat).

stands(umbrella).
stands(sledge).

old_tag(Thing, Number) :-
    retract(next(Number)),
    After is Number + 1,
    assertz(next(After)),
    hangs(Thing), !.
old_tag(_, none).
```

Маша всё гадала, куда деваются крючки. Пальто, зонт, шапка:

```{.prolog .query}
?- retractall(next(_)), assertz(next(1)), maplist(old_tag, [coat, umbrella, hat], Tags).
   Tags = [1,none,3].
```

::: {.exercise #ex-28p-4 uses="cloakroom"}
**4.** Опишите `tags(Things, First, Tags)`: вещи `Things` сдали по порядку, первый свободный номер был `First`, и вот что выдали. Для вещи, которая висит, в `Tags` стоит её номер, для вещи, которая стоит, — `none`. Номера идут подряд, без пропусков. Передавайте следующий свободный номер в аргументе. Запоминать его с помощью `assertz` не понадобится.

`tags([coat, umbrella, hat], 1, [1, none, 2])` верно, `tags([coat, umbrella, hat], 1, [1, none, 3])` неверно. На запрос `tags([hat, coat], 7, Tags)` ответ один: `[7,8]`. Спросить можно и наоборот: на `tags(Things, 1, [none])` найдутся все вещи, которые стоят.

```{.prolog .answer-cell}
% tags(Вещи, Первый свободный номер, Номерки)
```

```{.prolog .checks}
tags([coat, umbrella, hat], 1, Tags) => [1,none,2]
tags([hat, coat], 7, Tags) => [7,8]
tags([], 5, Tags) => []
tags([umbrella, sledge, umbrella, coat], 1, Tags) => [none,none,none,1]
tags([coat, umbrella, hat], 1, [1, none, 3]) => no
tags([coat], 1, [none]) => no
tags([coat, umbrella, hat], First, [4, none, 5]) => 4
+ hangs(cloak).
+ stands(ski).
tags([ski, cloak, coat], 3, Tags) => [none,3,4]
tags(Things, 1, [none]) => [umbrella] ; [sledge] ; [ski]
```

```{.prolog .solution}
% tags(Вещи, Первый свободный номер, Номерки)
tags([], _, []).
tags([Thing|Things], Number, [Number|Tags]) :-
    hangs(Thing),
    After #= Number + 1,
    tags(Things, After, Tags).
tags([Thing|Things], Number, [none|Tags]) :-
    stands(Thing),
    tags(Things, Number, Tags).
```

```{.prolog .wrong}
tags([], _, []).
tags([Thing|Things], Number, [Number|Tags]) :-
    hangs(Thing),
    After #= Number + 1,
    tags(Things, After, Tags).
tags([Thing|Things], Number, [none|Tags]) :-
    stands(Thing),
    After #= Number + 1,
    tags(Things, After, Tags).
```

```{.prolog .wrong}
tags([], _, []).
tags([Thing|Things], Number, [Number|Tags]) :-
    hangs(Thing),
    After #= Number + 1,
    tags(Things, After, Tags).
tags([_|Things], Number, [none|Tags]) :-
    tags(Things, Number, Tags).
```

```{.prolog .wrong}
tags([], _, []).
tags([Thing|Things], Number, [Number|Tags]) :-
    hangs(Thing),
    tags(Things, Number, Tags).
tags([Thing|Things], Number, [none|Tags]) :-
    stands(Thing),
    tags(Things, Number, Tags).
```

::: {.hint}
Второе место заменяет факт `next` из старой программы. В рекурсивный вызов для хвоста списка передаётся либо прежнее число, либо число на единицу больше.
:::
:::

::: {.exercise #ex-28p-5 uses="fixed"}
**5.** Лев пишет летний приказ, в нём три пункта. Пол в зале теперь моют вечером, и с часу до двух зал для пришлых открыт. Детский кружок в мастерской идёт два часа, с трёх до пяти. Помощников пускают в кладовую только в восемь, к девяти краски уже на местах. Остальное как в `allowed` из раздела П.7.

Опишите `summer(Who, Room, Hour)`: летом этому человеку можно туда в этот час. И ещё `changed(Who, Room, Hour, Was, Now)`: на этот запрос прежние правила отвечали `Was`, а летние отвечают `Now`, и ответы разные. Ответы — слова `yes` и `no`. О счёте в архиве думать не надо.

`summer(guest, hall, 13)` верно, `summer(helper, storage, 9)` неверно, поэтому `changed(helper, storage, 9, yes, no)` верно. На запрос `changed(Who, Room, Hour, Was, Now)` должны найтись все изменившиеся случаи, с названным часом. По такому списку Лев проверит, что лишнего мы не тронули.

```{.prolog .answer-cell}
% summer(Кто, Куда, Час): летом можно


% changed(Кто, Куда, Час, Было, Стало): ответы, которые изменил приказ
```

```{.prolog .checks}
summer(guest, hall, 13) => yes
summer(helper, storage, 8) => yes
summer(helper, storage, 9) => no
summer(director, storage, 12) => no
summer(restorer, storage, 20) => yes
summer(Who, hall, 23) => watchman
summer(child, workshop, Hour), label([Hour]) => 15 ; 16
changed(Who, Room, Hour, Was, Now) => child hall 13 no yes ; guest hall 13 no yes ; helper hall 13 no yes ; child workshop 16 no yes ; helper storage 9 yes no
changed(director, Room, Hour, Was, Now) => no
+ kind(passenger).
+ outsider(passenger).
summer(passenger, hall, 13) => yes
summer(passenger, workshop, 15) => no
changed(passenger, Room, Hour, Was, Now) => hall 13 no yes
```

```{.prolog .solution}
% summer(Кто, Куда, Час): летом можно
summer(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
summer(director, Room, Hour) :-
    room(Room), dif(Room, storage), Hour in 8..20.
summer(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..20.
summer(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour).
summer(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
summer(helper, workshop, Hour) :-
    open_hours(Hour).
summer(child, workshop, Hour) :-
    Hour in 15..16.
summer(helper, storage, 8).

% summer_answer(Кто, Куда, Час, Ответ): всё известно
summer_answer(Who, Room, Hour, Answer) :-
    (   summer(Who, Room, Hour)
    ->  Answer = yes
    ;   Answer = no
    ).

% changed(Кто, Куда, Час, Было, Стало): ответы, которые изменил приказ
changed(Who, Room, Hour, Was, Now) :-
    kind(Who), room(Room), hour(Hour),
    new(Who, Room, Hour, Was),
    summer_answer(Who, Room, Hour, Now),
    dif(Was, Now).
```

```{.prolog .wrong}
summer(Who, Room, Hour) :-
    allowed(Who, Room, Hour).
summer(Who, hall, 13) :-
    outsider(Who).
summer(child, workshop, 16).
summer_answer(Who, Room, Hour, Answer) :-
    (   summer(Who, Room, Hour)
    ->  Answer = yes
    ;   Answer = no
    ).
changed(Who, Room, Hour, Was, Now) :-
    kind(Who), room(Room), hour(Hour),
    new(Who, Room, Hour, Was),
    summer_answer(Who, Room, Hour, Now),
    dif(Was, Now).
```

```{.prolog .wrong}
summer(watchman, Room, Hour) :-
    room(Room), Hour in 0..23.
summer(director, Room, Hour) :-
    room(Room), Hour in 8..20.
summer(Who, Room, Hour) :-
    staff(Who), room(Room), Hour in 8..20.
summer(Who, hall, Hour) :-
    outsider(Who), open_hours(Hour).
summer(Who, archive, Hour) :-
    outsider(Who), open_hours(Hour).
summer(helper, workshop, Hour) :-
    open_hours(Hour).
summer(child, workshop, Hour) :-
    Hour in 15..16.
summer(helper, storage, 8).
changed(Who, Room, Hour, Was, Now) :-
    kind(Who), room(Room), hour(Hour),
    new(Who, Room, Hour, Was),
    (   summer(Who, Room, Hour)
    ->  Now = yes
    ;   Now = no
    ),
    dif(Was, Now).
```

```{.prolog .wrong}
summer(helper, storage, 8).
summer(child, workshop, 16).
summer(Who, hall, 13) :-
    outsider(Who).
summer(Who, Room, Hour) :-
    allowed(Who, Room, Hour),
    dif(Room, storage).
changed(child, hall, 13, no, yes).
changed(guest, hall, 13, no, yes).
changed(helper, hall, 13, no, yes).
changed(child, workshop, 16, no, yes).
changed(helper, storage, 9, yes, no).
```

::: {.hint}
Два пункта разрешают, один запрещает. Прибавить к `allowed` новые записи мало: девять часов в кладовой останутся разрешёнными.
:::
::: {.hint}
`changed` устроено как `differ` из раздела П.6. Только сравнивает оно прежние правила через `new` с летними, и для летних понадобится такая же стрелка.
:::
::: {.answer title="Сколько изменений"}
Пять: трое пришлых в зале в час дня, ребёнок в мастерской в четыре, помощник в кладовой в девять. Если Пролог-машина назовёт шестое, в `summer` закралась ошибка.
:::
:::

## Оглянемся

Четвёртая часть началась со слова «нет» и дошла до программ, где порядок строк решает, что вообще будет сказано. Отрицание работает верно, когда в запросе всё известно. Стрелка выбирает раз и навсегда, `!` прячет условия в порядке записей, `is` требует готовых чисел, `assertz` помнит то, что возврат забыл. Последними тремя старый кассир пользовался вовсю, и музей двадцать лет открывал по его программе двери.

У границы логики мы научились одному порядку работы. Правила остаются в середине, где к ним можно обратиться с любой стороны, а стрелка и всё, что меняет мир, уходят к краю — туда, где запрос уже полностью известен. В `allowed` нет ни одной стрелки, в `new` она единственная. А чтобы переезд ничего не сломал, старая и новая программа стоят рядом, и Пролог-машина сама ищет, где они разошлись.

::: {.note .ahead title="Сравнение как привычка"}
Так же проверяют и ускорение. Медленная программа, которой верят, становится образцом, а быструю сравнивают с ней на всех малых случаях. В пятой части вам это понадобится почти в каждой главе.
:::

Перебирая 768 запросов, мы ни разу не задумались, во что они обходятся. Пролог-машина справилась, пока мы моргнули. Но Савва уже спрашивал, нельзя ли так же перебрать все расписания на лето, и Миша, прикинув число на бумажке, бумажку спрятал. Что именно делает Пролог-машина, пока мы ждём, как это сосчитать и что с этим можно сделать, расскажет пятая часть, «Сначала правильно, потом быстро». Она начинается с [главы 29](ch29.html), «Сколько это стоит».
