// The search log and the matching steps, written in Prolog and run by the same engine as the page.
// Output: one event per line, fields separated by tabs. Plain backslashes only, no backquotes.
window.TOOLS = String.raw`
:- use_module(library(lists)).
:- use_module(library(charsio)).
:- use_module(library(dif)).
:- use_module(library(format)).
:- use_module(library(iso_ext)).

% log_show(+Program, +Query, +Limit): run Query against the text of Program, one step at a time.
% A state is s(Goals, Names): goals still to reach, and the variables that have a name.
% Choice points are kept in an explicit stack of p(Step, Node, Goal, Clauses, State).

log_show(Program, Query, Limit) :-
    log_clauses(Program, Clauses0),
    log_tools(Tools), log_add(Tools, Clauses0, Clauses1), append(Clauses0, Clauses1, Clauses),
    read_term_from_chars(Query, Goal, [variable_names(Names)]),
    log_mark(Goal, 0, Goal1), log_goals(Goal1, [], Goals),
    log_names(Names, Asked),
    log_run(s(Goals, Names), Asked, Clauses, [], n(1,1,0,Limit)).

% maplist and foldl are shown step by step, unless the program has its own.
log_tools(Cs) :- log_clauses("maplist(_, []).\n\
maplist(Goal, [X|Xs]) :- call(Goal, X), maplist(Goal, Xs).\n\
maplist(_, [], []).\n\
maplist(Goal, [X|Xs], [Y|Ys]) :- call(Goal, X, Y), maplist(Goal, Xs, Ys).\n\
maplist(_, [], [], []).\n\
maplist(Goal, [X|Xs], [Y|Ys], [Z|Zs]) :- call(Goal, X, Y, Z), maplist(Goal, Xs, Ys, Zs).\n\
foldl(_, [], State, State).\n\
foldl(Goal, [X|Xs], Before, After) :- call(Goal, X, Before, Middle), foldl(Goal, Xs, Middle, After).\n\
", Cs).
log_add([], _, []).
log_add([C|Cs], Own, As) :- C = c(H,_,_), ( log_defined(Own, H) -> As = As0 ; As = [C|As0] ), log_add(Cs, Own, As0).

log_names([], []).
log_names([N=_|Ns], [N|As]) :- log_names(Ns, As).

log_clauses(Chars, Clauses) :- log_split(Chars, code, [], Texts), log_read(Texts, Clauses).
log_read([], []).
log_read([Text|Ts], Cs) :-
    read_term_from_chars(Text, T, [variable_names(Ns)]),
    (   T = (:- _) -> Cs = Cs0
    ;   T = (H :- B) -> Cs = [c(H,B,Ns)|Cs0]
    ;   Cs = [c(T,true,Ns)|Cs0]
    ),
    log_read(Ts, Cs0).

% Cut the program into clauses: a clause ends with a dot and white space, outside quotes and comments.
log_split([], _, _, []).
log_split([C|Cs], Mode, Acc, Texts) :- log_char(Mode, C, Cs, Acc, Texts).
log_char(code, '%', Cs, Acc, Ts) :- !, log_split(Cs, comment, Acc, Ts).
log_char(comment, C, Cs, Acc, Ts) :- !, ( C = '\n' -> log_split(Cs, code, [C|Acc], Ts) ; log_split(Cs, comment, Acc, Ts) ).
log_char(code, '.', Cs, Acc, [Text|Ts]) :-
    ( Cs = [] ; Cs = [W|_], member(W, [' ','\n','\t','%']) ), !,
    reverse(['.'|Acc], Text), log_split(Cs, code, [], Ts).
log_char(code, C, Cs, Acc, Ts) :- member(C, ['"','\'']), !, log_split(Cs, quote(C), [C|Acc], Ts).
log_char(quote(C), C, Cs, Acc, Ts) :- !, log_split(Cs, code, [C|Acc], Ts).
log_char(Mode, C, Cs, Acc, Ts) :- log_split(Cs, Mode, [C|Acc], Ts).

log_goals(G, Rest, [G|Rest]) :- var(G), !.
log_goals((A,B), Rest, Goals) :- !, log_goals(B, Rest, Bs), log_goals(A, Bs, Goals).
log_goals(true, Rest, Rest) :- !.
log_goals(G, Rest, [G|Rest]).

% A cut remembers how many choice points were there when its clause was called: '$cut'(Depth).
log_mark(B, _, B) :- var(B), !.
log_mark(!, D, '$cut'(D)) :- !.
log_mark((A,B), D, (A1,B1)) :- !, log_mark(A, D, A1), log_mark(B, D, B1).
log_mark((A;B), D, (A1;B1)) :- !, log_mark(A, D, A1), log_mark(B, D, B1).
log_mark(B, _, B).
log_unmark(T, T) :- var(T), !.
log_unmark('$cut'(_), !) :- !.
log_unmark((A,B), (A1,B1)) :- !, log_unmark(A, A1), log_unmark(B, B1).
log_unmark((A;B), (A1;B1)) :- !, log_unmark(A, A1), log_unmark(B, B1).
log_unmark(T, T).
log_cut(D, Stack, Kept, How) :-
    length(Stack, N),
    (   N > D -> M is N-D, length(Gone, M), append(Gone, Kept, Stack), How = "cut" ; Kept = Stack, How = "nocut" ).

% n(NextStep, NextNode, CurrentNode, Limit)
log_run(_, _, _, _, n(K,_,_,Limit)) :- K > Limit, !, log_line([limit]).
log_run(s([],Names), Asked, Clauses, Stack, n(K,M,At,L)) :- !,
    log_bindings(Asked, Names, Names, Bs0),
    log_waiting(Names, Ws), log_join_two(Bs0, Ws, Bs),
    log_stack(Stack, Open),
    log_line([answer, At, Bs, Open]),
    log_back(Asked, Clauses, Stack, n(K,M,At,L)).
log_run(s([G|Gs],Names), Asked, Clauses, Stack0, n(K,M,At,L)) :- nonvar(G), G = '$cut'(D), !,
    log_cut(D, Stack0, Stack, How),
    log_rest(Gs, Names, RT), log_stack(Stack, Open),
    log_line([step, K, At, "!", How, [], RT, Open, M]),
    K1 is K+1, M1 is M+1,
    log_run(s(Gs,Names), Asked, Clauses, Stack, n(K1,M1,M,L)).
log_run(s([G|Gs],Names), Asked, Clauses, Stack, N) :-
    log_alternatives(G, Clauses, Alts),
    log_try(Alts, G, Gs, Names, Asked, Clauses, Stack, N).

log_alternatives(G, _, [cannot]) :- ( G = (_->_) ; G = (A;_), nonvar(A), A = (_->_) ), !.
log_alternatives((A;B), _, [either(A),either(B)]) :- !.
log_alternatives(G, _, [called(G1)]) :- log_called(G, G1), !.
log_alternatives(G, Clauses, Alts) :-
    (   log_defined(Clauses, G) -> log_matching(Clauses, G, Alts)
    ;   Alts = [builtin]
    ).
% call(Goal, A, B): A and B go to the end of Goal.
log_called(G, G1) :- nonvar(G), G =.. [call,P|As], nonvar(P), P =.. [F|Xs], atom(F), append(Xs, As, Ys), G1 =.. [F|Ys].
log_defined(Cs, G) :- functor(G, F, A), member(c(H,_,_), Cs), functor(H, F, A), !.
log_matching([], _, []).
log_matching([C|Cs], G, Alts) :-
    C = c(H,_,_),
    (   \+ \+ (copy_term(H, H1), H1 = G) -> Alts = [C|Alts0] ; Alts = Alts0 ),
    log_matching(Cs, G, Alts0).

log_try([], G, Gs, Names, Asked, Clauses, Stack, n(K,M,At,L)) :-
    log_text(G, Names, GT), log_rest(Gs, Names, RT), log_stack(Stack, Open),
    log_line([fail, K, At, GT, [], RT, Open]),
    K1 is K+1,
    log_back(Asked, Clauses, Stack, n(K1,M,At,L)).
log_try([Alt|Alts], G, Gs, Names, Asked, Clauses, Stack0, n(K,M,At,L)) :-
    (   Alts = [] -> Stack = Stack0
    ;   copy_term(p(K,At,G,Alts,s(Gs,Names)), P), Stack = [P|Stack0]
    ),
    log_text(G, Names, GT),
    log_before(Names, Names, Before),
    K1 is K+1, length(Stack0, D),
    (   log_use(Alt, D, G, Gs, Names, Goals, Names1, How) ->
        log_changed(Before, Names1, Ch),
        log_rest(Goals, Names1, RT),
        log_stack(Stack, Open),
        log_line([step, K, At, GT, How, Ch, RT, Open, M]),
        M1 is M+1,
        log_run(s(Goals,Names1), Asked, Clauses, Stack, n(K1,M1,M,L))
    ;   ( Alt == cannot ; log_unknown(Alt, G) ) ->
        ( ( Alt == cannot ; log_opaque(G) ) -> Why = cannot ; Why = unknown ),
        log_line([Why, K, At, GT])
    ;   log_rest(Gs, Names, RT), log_stack(Stack, Open),
        log_line([fail, K, At, GT, "builtin", RT, Open]),
        log_back(Asked, Clauses, Stack, n(K1,M,At,L))
    ).

% Goals with goals inside, which this log cannot follow into the program.
log_opaque(G) :- functor(G, F, A), member(F/A, [(\+)/1, once/1, findall/3, findall/4, forall/2, setof/3, bagof/3, if_/3, tfilter/3, tpartition/4]), !.
log_unknown(builtin, G) :- catch((\+ \+ call(G), fail ; fail), error(existence_error(_,_),_), true).

log_use(cannot, _, _, _, _, _, _, _) :- !, fail.
log_use(either(A), _, _, Gs, Names, Goals, Names, "either") :- log_goals(A, Gs, Goals).
log_use(called(A), D, G, Gs, Names, Goals, Names, How) :- ( functor(G, call, 1) -> How = "inside" ; How = "called" ), log_mark(A, D, A1), log_goals(A1, Gs, Goals).
log_use(builtin, _, G, Gs, Names, Gs, Names, "builtin") :- catch(call(G), error(existence_error(_,_),_), fail), !.
log_use(C, D, G, Gs, Names, Goals, Names1, How) :-
    C = c(H0,B0,_),
    log_clause_text(C, How),
    copy_term(C, c(H,B,Ns)), H0 = H0, B0 = B0,
    G = H,
    log_mark(B, D, B1), log_goals(B1, Gs, Goals),
    log_fresh(Ns, Names, Fresh),
    append(Names, Fresh, Names1).

% A variable of a clause gets a number if its name is taken.
log_fresh([], _, []).
log_fresh([N=V|Ns], Taken, [N1=V|Fs]) :-
    log_free(N, 1, Taken, N1),
    log_fresh(Ns, Taken, Fs).
log_free(N, I, Taken, N1) :-
    ( I =:= 1 -> C = N ; number_chars(I, Is), atom_chars(N, Cs), append(Cs, Is, Ds), atom_chars(C, Ds) ),
    (   member(C=_, Taken) -> I1 is I+1, log_free(N, I1, Taken, N1) ; N1 = C ).

log_back(_, _, [], _) :- log_line([end]).
log_back(Asked, Clauses, [p(K0,At,G,Alts,s(Gs,Names))|Stack], n(K,M,_,L)) :-
    log_line([back, K0]),
    log_try(Alts, G, Gs, Names, Asked, Clauses, Stack, n(K,M,At,L)).

% Which named variables have just received a value
log_before([], _, []).
log_before([N=V|Ns], All, Bs) :-
    (   var(V), log_first(All, V, N) -> Bs = [N|Bs0] ; Bs = Bs0 ),
    log_before(Ns, All, Bs0).
log_first([N=V|Ns], X, M) :- ( V == X -> M = N ; log_first(Ns, X, M) ).
log_changed(Before, Names, Text) :- log_changed_(Before, Names, Ts), log_join(Ts, Text).
log_changed_([], _, []).
log_changed_([N|Ns], Names, Ts) :-
    member(N=V, Names), !,
    (   var(V), log_first(Names, V, N) -> Ts = Ts0
    ;   log_text(V, Names, T), atom_chars(N, Cs), append(Cs, [' ','=',' '|T], X), Ts = [X|Ts0]
    ),
    log_changed_(Ns, Names, Ts0).
% Conditions that are still waiting belong to the answer
log_waiting(Names, Text) :-
    copy_term(Names, Names1, Gs0),
    log_plain(Gs0, Gs), log_texts(Gs, Names1, Ts), log_join(Ts, Text).
log_plain([], []).
log_plain([G|Gs], [P|Ps]) :- ( G = _:P0 -> P = P0 ; P = G ), log_plain(Gs, Ps).
log_join_two([], B, B) :- !.
log_join_two(A, [], A) :- !.
log_join_two(A, B, C) :- log_join([A,B], C).
log_bindings(Asked, _, Names, Text) :- log_changed(Asked, Names, Text).

log_rest(Goals, Names, Text) :- log_texts(Goals, Names, Ts), log_join(Ts, Text).
log_texts([], _, []).
log_texts([G|Gs], Names, [T|Ts]) :-
    log_text(G, Names, T0),
    (   nonvar(G), G = (_;_) -> append(['('|T0], [')'], T) ; T = T0 ),
    log_texts(Gs, Names, Ts).
log_stack([], []).
log_stack([p(K,_,_,Alts,_)|Ps], Text) :-
    length(Alts, N), number_chars(K, Kc), number_chars(N, Nc),
    append(Kc, [':'|Nc], T), log_stack(Ps, Ts),
    ( Ts = [] -> Text = T ; append(T, [' '|Ts], Text) ).

log_join([], []).
log_join([T], T) :- !.
log_join([T|Ts], Text) :- log_join(Ts, R), append(T, [' ','&',' '|R], Text).

log_text(T0, Names, Text) :-
    log_unmark(T0, T),
    \+ \+ ( term_variables(T, Vs), log_blank(Vs, Names, Blank), append(Names, Blank, All),
        write_term_to_chars(T, [quoted(true),double_quotes(true),variable_names(All)], Cs),
        assertz(log_tmp(Cs)) ),
    retract(log_tmp(Text)), !.
:- dynamic(log_tmp/1).
log_blank([], _, []).
log_blank([V|Vs], Names, Bs) :-
    ( member(_=W, Names), W == V -> Bs = Bs0 ; Bs = ['_'=V|Bs0] ), log_blank(Vs, Names, Bs0).
log_clause_text(c(H,B,Ns), Text) :-
    log_text(H, Ns, HT),
    (   B == true -> Text = HT
    ;   log_goals(B, [], Gs), log_texts(Gs, Ns, Ts), log_join(Ts, BT), append(HT, [' ',':','-',' '|BT], Text) ).

log_line(Fields) :- log_fields(Fields), nl.
log_fields([]).
log_fields([F|Fs]) :-
    (   F = [] -> true ; F = [_|_] -> format("~s", [F]) ; write(F) ),
    ( Fs = [] -> true ; put_char('\t') ), log_fields(Fs).

% match_show(+Chars): the steps of Left = Right, one pair at a time.
match_show(Chars) :-
    read_term_from_chars(Chars, L = R, [variable_names(Names)]),
    match_run([L=R], Names).
match_run([], Names) :- log_all(Names, Ns), log_changed(Ns, Names, T), log_line([done, T]).
match_run([L=R|Ps], Names) :-
    log_text(L, Names, LT), log_text(R, Names, RT),
    (   L == R -> log_rest(Ps, Names, Rest), log_line([same, LT, RT, [], Rest]), match_run(Ps, Names)
    ;   ( var(L) ; var(R) ) ->
        ( var(L) -> V = L, T = R, VT = LT, TT = RT ; V = R, T = L, VT = RT, TT = LT ),
        append(VT, [' ','=',' '|TT], B),
        (   term_variables(T, Vs), member(W, Vs), W == V -> log_line([loop, LT, RT, B])
        ;   V = T, log_rest(Ps, Names, Rest), log_line([bind, LT, RT, B, Rest]), match_run(Ps, Names) )
    ;   functor(L, F, A), functor(R, G, C),
        (   F \== G -> log_line([name, LT, RT])
        ;   A =\= C -> log_line([arity, LT, RT])
        ;   L =.. [_|As], R =.. [_|Bs], match_pairs(As, Bs, Ps, Qs), log_rest(Qs, Names, Rest),
            log_line([open, LT, RT, [], Rest]), match_run(Qs, Names) ) ).
match_pairs([], [], Ps, Ps).
match_pairs([A|As], [B|Bs], Ps, [A=B|Qs]) :- match_pairs(As, Bs, Ps, Qs).
log_all([], []).
log_all([N=_|Ns], [N|As]) :- log_all(Ns, As).
`;
