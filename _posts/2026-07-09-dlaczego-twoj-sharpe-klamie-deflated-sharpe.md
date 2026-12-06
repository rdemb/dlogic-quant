---
title: "Dlaczego twój Sharpe kłamie. Deflated Sharpe Ratio i test na overfitting"
description: "Sam wskaźnik Sharpe'a (Sharpe ratio) milczy o dwóch sprawach: ile ustawień sprawdzono przed jego uzyskaniem i jak dotkliwe są rzadkie duże straty. Skorygowany wskaźnik Deflated Sharpe (DSR; Bailey i López de Prado, 2014) poprawia obie luki naraz. Przystępne wzory oraz przykład z oryginalnej pracy: roczny Sharpe 1.59 z dwóch lat danych miesięcznych spada do DSR 0.9505 po uwzględnieniu 88 przetestowanych prób."
date: 2026-07-09 13:30:00 +0200
eyebrow: "Edukacja · walidacja"
dek: "Każdy chwali się wysokim wskaźnikiem Sharpe'a, mało kto pyta, ile wariantów poszło do kosza, zanim ten jeden wyszedł na ekranie. Rozkładamy na czynniki pierwsze dwa narzędzia wykrywające dopasowanie do szumu: Deflated Sharpe Ratio (DSR) oraz prawdopodobieństwo przeuczenia (PBO), ze wzorami i przykładem z literatury."
readingTime: 8
tags: ["Deflated Sharpe", PBO, PSR, walidacja, overfitting, Sharpe, "Sharpe ratio", backtest, "López de Prado", "Harvey & Liu", "istotność statystyczna", statystyka, quant, Forex]
category: edukacja
---

> **W skrócie**
>
> - Wskaźnik Sharpe'a (Sharpe ratio) wprowadza w błąd z dwóch niezależnych powodów. Pierwszym jest błąd selekcji (selection bias): im więcej ustawień przetestujesz, tym wyższy wypadnie „najlepszy” wynik z czystego przypadku. Drugim jest nieregularny rozkład zwrotów, bo częste drobne zyski przeplatane rzadkimi dużymi stratami (ujemny skos i grube ogony) mocno podbijają niepewność samej miary. Metoda Deflated Sharpe (Bailey i López de Prado, 2014) koryguje oba błędy naraz.
> - Przykład prosto z publikacji autorów: roczny Sharpe 1.59, wyliczony z dwóch lat miesięcznych zwrotów, po doliczeniu faktu przetestowania 88 wariantów spada do wartości DSR równej 0.9505, czyli ledwo dotyka progu istotności 0.95. Samo przeszukanie 88 kombinacji zjada niemal cały efekt.
> - Probabilistyczny wskaźnik Sharpe'a (PSR, Probabilistic Sharpe Ratio) zamienia suchą liczbę w prawdopodobieństwo, że prawdziwy Sharpe przekracza wskazany próg, biorąc pod uwagę długość historii, skos oraz kurtozę. Gdy w wynikach kryje się ujemny skos, ten sam Sharpe daje niższe PSR, ponieważ groźba dużego obsunięcia podkopuje wiarygodność średniej.
> - Pełne zabezpieczenie składa się z dwóch części: DSR karze za liczbę prób i kształt ogona strat, a miara PBO (Probability of Backtest Overfitting, liczona metodą CSCV z pracy Baileya i Lópeza de Prado z 2013 roku) sprawdza, jak często najlepszy wynik z okresu dobierania ustawień (in-sample) ląduje poniżej środka stawki na nowych danych (out-of-sample).

Zanim uznasz wysoki wskaźnik Sharpe'a za dowód przewagi rynkowej (edge), musisz go skorygować o liczbę wcześniej wypróbowanych wariantów oraz o ryzyko rzadkich, głębokich strat. Po uczciwym przejściu tej procedury większość pozornie „przełomowych” wyników z historii okazuje się zwykłym szumem statystycznym.

## Wskaźnik Sharpe'a jako punkt startu, a nie wyrok

Wskaźnik Sharpe'a (Sharpe ratio) uchodzi za najpopularniejszą miarę jakości strategii: bierze średni zwrot i dzieli go przez jego zmienność (odchylenie standardowe), zazwyczaj w skali roku. Wyższa liczba sugeruje lepszą relację zysku do wahań kapitału. Kłopot polega na tym, że pojedyncza liczba nic nie mówi ani o liczbie nieudanych prób schowanych w szufladzie, ani o tym, jak bolesne potrafią być najgorsze dni.

```
Sharpe = średnia(zwroty) / odchylenie_std(zwroty)
```

Ten prosty ułamek ma dwie groźne luki. Po pierwsze, jeśli sprawdzisz sto wersji strategii i pochwalisz się wyłącznie zwycięzcą, wynik zawyża samo przeszukiwanie, ponieważ rekordzista wybrany ze stu rzutów losowych prawie zawsze wygląda imponująco. Po drugie, klasyczny wzór zakłada po cichu symetryczne wahania zysków i strat. Tymczasem wiele strategii przez miesiące zbiera drobne zyski, a potem w jednym dniu oddaje zysk z całego kwartału (tak wygląda ujemny skos i grube ogony rozkładu). Wtedy realna niepewność wyniku rośnie dużo mocniej, niż sugeruje sam wskaźnik. W latach 2013 i 2014 David Bailey i Marcos López de Prado opisali dwa filtry zamykające obie te szczeliny: skorygowany wskaźnik Deflated Sharpe Ratio (DSR) oraz prawdopodobieństwo przeuczenia symulacji historycznej, czyli PBO (Probability of Backtest Overfitting). To jedne z najpraktyczniejszych narzędzi ochrony przed dopasowaniem modelu do szumu (overfitting) opracowanych w ostatnich latach.

## Pierwszy powód: im więcej prób, tym wyższy Sharpe z przypadku

Mechanizm łatwo wyczuć na prostym rzucie monetą. Jeśli rzucisz nią dziesięć tysięcy razy i wytniesz najdłuższą serię samych orłów, wykres wycinka będzie wyglądał jak niezawodna maszyna do przewidywania. Dokładnie to samo dzieje się, gdy przepuścisz przez komputer siatkę (grid) 88 konfiguracji jednego wskaźnika. Nawet jeśli żadna kombinacja nie ma najmniejszej przewagi statystycznej (edge), najlepsza z całej grupy wyjdzie na solidnym plusie wyłącznie dlatego, że wybierasz maksimum z 88 losowań. Powstaje iluzja stworzona przez selekcję zwycięzcy, a nie realna przewaga na rynku.

López de Prado zapisał tę rosnącą poprzeczkę w postaci wzoru na oczekiwaną wartość maksymalnego wskaźnika Sharpe'a w świecie czystego przypadku (pod hipotezą zerową braku przewagi):

```
E[max SR] = √(V[SRₙ]) · [ (1−γ) · Z⁻¹(1 − 1/N) + γ · Z⁻¹(1 − 1/(N·e)) ]

V[SRₙ] = wariancja Sharpe'ów między próbami (dyspersja gridu)
N      = liczba wypróbowanych konfiguracji
γ      = stała Eulera-Mascheroniego ≈ 0.5772
Z⁻¹    = kwantyl rozkładu normalnego (odwrotna dystrybuanta)
e      = liczba Eulera ≈ 2.718
```

Sens tego zapisu jest przejrzysty: im więcej konfiguracji `N` przetestujesz, tym wyżej wędruje poprzeczka, a im większy rozrzut wyników widać w siatce ustawień (większa wariancja `V[SRₙ]`), tym mocniej rośnie oczekiwany wynik rekordzisty. Dopiero przekroczenie tego pułapu, oznaczanego dalej jako `SR0`, pozwala podejrzewać w danych coś więcej niż szczęście w losowaniu.

<figure>
<svg viewBox="0 0 640 300" font-family="-apple-system,Segoe UI,Roboto,sans-serif" xmlns="http://www.w3.org/2000/svg"><text x="34" y="30" font-size="13" fill="currentColor">Poprzeczka rośnie z liczbą wypróbowanych prób</text><line x1="92" y1="60" x2="92" y2="232" stroke="currentColor" stroke-width="1" opacity="0.6"/><line x1="92" y1="232" x2="604" y2="232" stroke="currentColor" stroke-width="1" opacity="0.6"/><path d="M88 69 L92 60 L96 69" fill="none" stroke="currentColor" stroke-width="1" opacity="0.6"/><path d="M596 228 L604 232 L596 236" fill="none" stroke="currentColor" stroke-width="1" opacity="0.6"/><text transform="rotate(-90 30 146)" x="30" y="146" font-size="11" fill="currentColor" opacity="0.6" text-anchor="middle">wymagany Sharpe, by przebić szum</text><text x="348" y="286" font-size="11" fill="currentColor" opacity="0.6" text-anchor="middle">liczba wypróbowanych prób N</text><text x="98" y="250" font-size="10" fill="currentColor" opacity="0.6">mało prób</text><text x="598" y="250" font-size="10" fill="currentColor" opacity="0.6" text-anchor="end">dużo prób</text><text x="104" y="224" font-size="10" fill="currentColor" opacity="0.6">niższa poprzeczka</text><path d="M92 210 C165 132 320 96 600 84" fill="none" stroke="#0b66c3" stroke-width="2"/><circle cx="92" cy="210" r="3.4" fill="#0b66c3"/><circle cx="146" cy="168" r="3.4" fill="#0b66c3"/><circle cx="222" cy="135" r="3.4" fill="#0b66c3"/><circle cx="321" cy="111" r="3.4" fill="#0b66c3"/><circle cx="447" cy="94" r="3.4" fill="#0b66c3"/><circle cx="600" cy="84" r="4.4" fill="#0b66c3"/><text x="596" y="74" font-size="10.5" fill="#0b66c3" text-anchor="end">wyższa poprzeczka</text></svg>
<figcaption>Im więcej wypróbowanych konfiguracji N, tym wyżej wędruje poprzeczka SR0, czyli oczekiwany maksymalny Sharpe wynikający z samego przeszukiwania. Krzywa spłaszcza się przy dużych wartościach N, ale stale podnosi próg, który strategia musi przebić ponad losowy szum.</figcaption>
</figure>

## Drugi powód: skos i grube ogony zaniżają wiarygodność wyniku

Druga poprawka patrzy na kształt rozkładu zysków i strat. Probabilistyczny wskaźnik Sharpe'a (PSR, Probabilistic Sharpe Ratio) zamiast jednej suchej oceny podaje prawdopodobieństwo, że prawdziwy wynik strategii leży powyżej wybranego progu odniesienia. Uwzględnia przy tym długość próby, asymetrię zwrotów (skos) oraz skłonność do skrajnych wyskoków (kurtozę).

```
PSR(SR*) = Z[ (SR − SR*) · √(T−1) / √(1 − γ₃·SR + (γ₄−1)/4 · SR²) ]

Z    = dystrybuanta rozkładu normalnego
SR   = obserwowany Sharpe,  SR* = próg odniesienia
T    = liczba obserwacji (liczba tradów lub okresów)
γ₃   = skos,  γ₄ = kurtoza surowa (dla rozkładu normalnego = 3)
```

Wszystko rozstrzyga się w mianowniku tego wzoru. Przy spokojnych, symetrycznych zwrotach (`γ₃ = 0`, `γ₄ = 3`) mianownik skraca się niemal do jedynki, więc wynik PSR zależy głównie od liczby obserwacji i przewagi nad progiem. Kiedy jednak strategia miewa rzadkie, bolesne tąpnięcia, skos robi się ujemny. Wtedy iloczyn `−γ₃·SR` staje się dodatni i powiększa cały mianownik, a przez to obniża końcową pewność wyniku. Mówiąc najprościej: strategia zgarniająca drobne zyski co tydzień, która raz na rok wpada w głęboką dziurę, ma wynik znacznie bardziej niepewny niż system o identycznym Sharpe'ie i symetrycznych zwrotach. Zwykły Sharpe zupełnie tego nie wyłapuje, za to PSR od razu zapala lampkę ostrzegawczą.

## Deflated Sharpe: obie poprawki w jednej liczbie

Deflated Sharpe Ratio (DSR) skleja opisane korekty w jedno narzędzie. Liczy po prostu prawdopodobieństwo PSR nie wobec zera, ale wobec podniesionej poprzeczki `SR0`, wyznaczonej na podstawie liczby wcześniejszych prób.

```
SR0 = E[max SR]     poprzeczka z samego przeszukiwania N prób
DSR = PSR(SR0)      PSR liczony względem tej poprzeczki, nie względem zera
```

Zobaczmy, jak to działa na konkretnym przykładzie przytoczonym przez Baileya i Lópeza de Prado. Roczny wskaźnik Sharpe'a wynoszący 1.59, policzony z dwóch lat danych miesięcznych przy założeniu rozkładu normalnego, wygląda jak bardzo przyzwoity wynik. Kiedy jednak włączysz do rachunku informację, że strategię wybrano spośród 88 sprawdzonych konfiguracji, wymagana poprzeczka `E[max SR]` podnosi się do 0.0973 w ujęciu miesięcznym, a skorygowany wskaźnik DSR spada do 0.9505. Ledwo muska umowną granicę 0.95, od której w ogóle uznaje się wynik za statystycznie istotny. Samo przeklikanie 88 wariantów pochłonęło niemal całą pozorną przewagę dwóch lat ładnych miesięcznych stóp zwrotu i zostawiło badacza tuż nad krawędzią losowego szumu.

## PSR na własnym dzienniku: ile transakcji naprawdę potrzeba

Tę metodę najlepiej przetestować na własnej historii transakcji, ponieważ szybko obnaża zbyt małe próby. Wystarczy policzyć PSR wobec progu zerowego (`SR* = 0`), żeby ocenić, czy obserwowany wynik różni się wyraźnie od zera, czy wynika z krótkiej szczęśliwej serii.

Bardzo często dodatni Sharpe i tak daje PSR poniżej 0.95. Winowajcą okazuje się wtedy kształt ogona strat, a nie sam kierunek strategii. Bailey i López de Prado podali prosty wzór na minimalną długość historii (`MinTRL`, Minimum Track Record Length), który mówi wprost, ile okresów lub transakcji musisz zebrać, by PSR osiągnął zadaną pewność.

```
MinTRL = 1 + [ 1 − γ₃·SR + (γ₄−1)/4 · SR² ] · ( Z_α / (SR − SR*) )²

Z_α = kwantyl normalny dla żądanej pewności (dla 0.95 to około 1.645)
SR  = obserwowany Sharpe na obserwację,  SR* = próg (zwykle 0)
γ₃  = skos,  γ₄ = kurtoza surowa (dla rozkładu normalnego = 3)
```

Ten wzór czyta się jak rachunek sumienia. Im mniejsza nadwyżka ponad próg (`SR − SR*`), tym gwałtowniej rośnie wymagana liczba prób, ponieważ różnica siedzi w mianowniku podniesionym do kwadratu. Im bardziej ujemny skos oraz wyższa kurtoza (grubsze ogony), tym wyżej pnie się licznik. W efekcie strategia zbierająca małe zyski z rzadkim dużym ciosem potrafi wymagać kilkuset transakcji, zanim jej wykres stanie się wiarygodny statystycznie, nawet jeśli na pierwszy rzut oka krzywa kapitału pnie się gładko w górę.

Możesz przeprowadzić prosty eksperyment na swoich zapisach: policz PSR dla całej historii, potem usuń z tabeli jedną jedyną najgorszą transakcję i policz PSR ponownie. Przy ujemnym skosie ta jedna wpadka potrafi zaniżać wynik o kilka punktów procentowych. Od razu widać, jak mocno pojedyncza niekontrolowana strata niszczy wiarygodność całego systemu. Z tego wypływają dwie drogi do domknięcia dowodu: albo zbierasz tyle transakcji, ile nakazuje `MinTRL`, albo zakładasz sztywne zlecenie ucinające stratę (stop loss), które ścina lewy ogon, poprawia skos oraz kurtozę i tym samym zmniejsza wymaganą długość próby.

## PBO: szansa, że najlepsza symulacja jest przeuczona

Wskaźnik DSR zakłada jedną rzecz: że wszystkie `N` testowanych wariantów działało niezależnie od siebie. Gdy ustawienia w siatce różnią się tylko drobną zmianą parametru i dają mocno podobne wyniki, realna liczba niezależnych prób okazuje się mniejsza niż na papierze. Dlatego drugim, uzupełniającym testem jest prawdopodobieństwo przeuczenia symulacji historycznej, czyli PBO (Probability of Backtest Overfitting), wyliczane metodą symetrycznej walidacji krzyżowej CSCV (Combinatorially Symmetric Cross-Validation). Działa to jak wielokrotne tasowanie egzaminów: dzielisz macierz zwrotów na wiele par fragmentów służących do wyboru ustawień (in-sample) oraz fragmentów kontrolnych (out-of-sample). W każdym podziale bierzesz konfigurację wygrywającą w okresie treningowym i sprawdzasz, które miejsce zajmuje ona na danych niewidzianych podczas strojenia. Wskaźnik PBO oznacza odsetek podziałów, w których dotychczasowy lider spada poniżej mediany (środka stawki) na świeżych danych. Wysoka wartość PBO zdradza, że najlepszy wynik symulacji (backtest) powstał przez dopasowanie do historycznego szumu.

Skuteczność tej miary łatwo zobaczyć w dwóch skrajnych sytuacjach. Na czysto losowych danych PBO zatrzymuje się w okolicach 0.5, co oznacza, że faworyt z doboru ustawień radzi sobie na nowych danych dokładnie tak jak rzut monetą. Natomiast na danych ze wstrzykniętym prawdziwym sygnałem przewagi PBO spada blisko zera. Tak wyraźne rozdzielenie struktury od przypadku sprawia, że DSR i PBO tworzą bardzo solidną parę kontrolną po każdym większym przeszukiwaniu parametrów.

## Co z tego wynika w praktyce

Wniosek dla codziennej pracy z danymi bywa niewygodny, za to bardzo konkretny. Podawanie samego wskaźnika Sharpe'a bez ujawnienia liczby sprawdzonych po drodze wariantów przypomina chwalenie się wynikiem biegu bez podania dystansu. Ta sama wartość 1.59 znaczy zupełnie coś innego po pojedynczej próbie, a zupełnie coś innego po przebraniu 88 wariantów. Kolejny krok tej samej dyscypliny zaproponowali Campbell Harvey i Yan Liu (2015), postulując podniesienie progu akceptacji dla nowych odkryć rynkowych powyżej statystyki `t` równej 3 właśnie przez masowe przeszukiwanie danych przez całą branżę.

Takie podejście zmienia też język rozmowy o wynikach. Zamiast hasła „mam zyskowną strategię” dostajemy konkretny opis stanu wiedzy: „PSR wynosi tyle i tyle, przy określonej liczbie prób i takim kształcie ogona strat”. Zamiast pustej etykiety sukcesu lub porażki pojawia się jasny warunek do spełnienia, wyrażony liczbą brakujących transakcji albo ograniczeniem pojedynczej straty. Taki raport da się później uczciwie rozliczyć, w przeciwieństwie do starannie przyciętego wykresu kapitału.

Tekst ma charakter wyłącznie edukacyjny i przedstawia metody walidacji statystycznej ze wzorami oraz przykładami z literatury naukowej, aby ułatwić odróżnienie realnej przewagi od złudzenia wywołanego przeszukiwaniem danych przed zaangażowaniem własnych środków.

OBSERVE_ONLY · MANUAL_DECISION_ONLY · NO_AUTO_TRADING
