---
title: "Ile naprawdę powinieneś grać. Kelly, ogon i wielkość pozycji"
description: "Kryterium Kelly'ego wylicza stawkę maksymalizującą długoterminowy wzrost kapitału, ale pełna stawka naraża rachunek na głębokie spadki. Jak bezpiecznie grać ułamkiem Kelly'ego, jak działa limit obsunięcia i dlaczego ucięcie najgorszych strat (lewy ogon rozkładu) znaczy więcej niż średni zysk."
date: 2026-07-09 14:00:00 +0200
eyebrow: "Edukacja · zarządzanie ryzykiem"
category: edukacja
dek: "Przewaga statystyczna (edge) nie daje prawa do otwierania wielkiej pozycji. Kiedy kryterium Kelly'ego każe zmniejszyć stawkę, jak twardy limit obsunięcia tnie ryzyko i dlaczego ucinanie pojedynczych najgorszych strat działa skuteczniej niż podbijanie wielkości pozycji."
readingTime: 7
tags: ["Kelly", "sizing", "zarządzanie ryzykiem", "drawdown", "dźwignia", "money management", "quant"]
---

> **W skrócie**
>
> - Kryterium Kelly'ego wylicza część kapitału (f* = μ/σ²), która maksymalizuje tempo wzrostu składanego (log-wzrostu) w długim terminie. Pełna stawka niesie jednak około **50%** szans na spadek konta o połowę po drodze, więc w praktyce gra się ułamkiem: połową tej wartości albo mniej.
> - Wersja z limitem obsunięcia (risk-constrained Kelly według Bussetiego i Boyda) dokłada twarde ograniczenie: wybierasz największą stawkę, przy której ryzyko przekroczenia zadanego spadku nie przekracza progu α. Im większe pojedyncze wpadki w historii (grubszy lewy ogon rozkładu), tym mocniej wzór ścina dopuszczalną pozycję.
> - Wzór Kelly'ego zakłada, że znasz prawdziwą średnią (μ) i wariancję (σ²) przyszłych wyników. W rzeczywistości szacujesz je tylko z krótkiej historii, dlatego granie ułamkiem stawki wynika wprost z rachunku niepewności.
> - Skuteczną dźwignię daje ucięcie najgorszych strat zleceniem obronnym (stop loss), a nie zwiększanie samej pozycji. Podwajanie stawki po przegranej (system martyngałowy, martingale) działa dokładnie odwrotnie do matematyki Kelly'ego.

**Teza w jednym zdaniu:** przewaga statystyczna (edge) pozwala zarabiać w długim terminie, ale o bezpiecznej wielkości pozycji decyduje głębokość najgorszych pojedynczych strat (lewy ogon rozkładu), dlatego racjonalny gracz schodzi do ułamka stawki Kelly'ego.

## Kelly: co ten wzór właściwie maksymalizuje

Kryterium sformułował John Kelly w 1956 roku, a na rynki finansowe i do gier losowych przeniósł je Edward Thorp. Wzór nie szuka maksymalnego zarobku w jednym podejściu, tylko takiej części kapitału, która najszybciej pomnaża majątek w długiej serii powtórzeń przy reinwestowaniu zysków.

```
f* = μ / σ²                              (przybliżenie Gaussowskie)
f* : maksymalizuje  E[ log(1 + f · r) ]  (pełny rozkład, po wszystkich f)

μ   = średni zwrot na trade
σ²  = wariancja zwrotów
r   = zwrot pojedynczej pozycji (zmienna losowa)
f   = frakcja kapitału wystawiona na jeden trade
```

Konkret na klasycznym przykładzie Thorpa. Masz monetę z przewagą i wypłatą jeden do jednego: wygrywasz z prawdopodobieństwem **0,60**, przegrywasz z prawdopodobieństwem **0,40**. Jaką część portfela położyć na stół?

```
p = 0,60   (szansa wygranej),   q = 0,40   (szansa przegranej),   kurs 1:1
f* = p − q = 0,60 − 0,40 = 0,20        -> pełny Kelly stawia 20% kapitału
pół Kelly                              -> 10% kapitału
```

O wyniku całego wzoru decyduje funkcja logarytmu. Kelly maksymalizuje średnią wartość z logarytmu kapitału, czyli geometryczne tempo wzrostu przy składaniu procentu, a nie zwykłą średnią arytmetyczną zysku. W logarytmie zysk i strata działają niesymetrycznie: jeśli w jednym ruchu zarobisz 50%, a potem stracisz 50%, nie wracasz do zera, tylko kończysz na poziomie 75% kapitału początkowego. Gdy zaś stracisz całą postawioną kwotę, wartość pod logarytmem spada do zera, a sam logarytm leci do minus nieskończoności, bo od pustego konta nie ma już czego mnożyć.

```
gdy  f · r -> −1   (tracisz cały wystawiony kapitał),   log(1 + f · r) -> −∞
```

W tym jednym równaniu kryje się cała logika doboru wielkości pozycji (sizingu). Pojedyncza dotkliwa wpadka po lewej stronie rozkładu (gruby lewy ogon) ciągnie optymalną stawkę w dół znacznie mocniej, niż tej samej wielkości wygrana ją podnosi. Dlatego w przybliżeniu opartym na krzywej dzwonowej (Gaussowskim) optymalna frakcja f* to iloraz średniego zwrotu i wariancji: im bardziej szarpane wyniki, tym mniejszą część kapitału wolno wystawić na ryzyko.

## Dlaczego pełny Kelly to za dużo

Pełna stawka Kelly'ego wyciska najwyższe teoretyczne tempo wzrostu, ale zupełnie ignoruje wyboje na drodze. W praktyce pełny Kelly daje około **50%** szans na to, że po drodze kapitał spadnie o połowę od osiągniętego wcześniej szczytu. Prawdopodobieństwo tak głębokiego zjazdu wynosi tyle, co wyrzucenie orła monetą.

Zależność między stawką a ryzykiem zjazdu można policzyć wprost. W uproszczonym modelu ciągłym, gdy stawiasz ułamek λ pełnej stawki Kelly'ego, szansa na to, że rachunek kiedykolwiek spadnie do ułamka α swojej szczytowej wartości, wynosi:

```
P(kapitał kiedykolwiek spadnie do frakcji α)  =  α^(2/λ − 1)      (idealizacja ciągła)

λ = ułamek pełnego Kelly'ego, którym grasz  (λ = 1 to pełny Kelly)
α = docelowy poziom obsunięcia  (α = 0,5 oznacza utratę połowy kapitału)

pełny Kelly  (λ = 1):     P(spadek do połowy) = 0,5^1 = 50%
pół Kelly    (λ = 0,5):   P(spadek do połowy) = 0,5^3 = 12,5%
ćwierć Kelly (λ = 0,25):  P(spadek do połowy) = 0,5^7 ≈ 0,8%
```

Widać tu, jak gwałtownie maleje zagrożenie po zmniejszeniu stawki. Zejście z pełnego do połowy Kelly'ego redukuje szansę utraty połowy konta z **50%** do **12,5%**, a przy ćwierci Kelly'ego to prawdopodobieństwo spada poniżej **1%** (**0,8%**). Osoba stawiająca pełnego Kelly'ego ma statystycznie większą szansę załamać się w połowie czarnej serii i zamknąć strategię na dołku, niż doczekać obiecanego przez teorię tempa wzrostu.

Naturalnie pojawia się pytanie: skoro pełny Kelly rośnie najszybciej, czy zmniejszenie stawki o połowę nie odbiera połowy zysków? Działa to podobnie jak prędkość na autostradzie: jazda 120 km/h zamiast 160 km/h wydłuża podróż tylko trochę, ale zużycie paliwa i droga hamowania spadają kilkukrotnie. Krzywa wzrostu na samym szczycie jest szeroka i płaska. Połowa stawki oddaje zaledwie około **25%** tempa wzrostu (zostawia więc około **75%** tempa), a ścina szansę bolesnego obsunięcia czterokrotnie. Dlatego praktycy zarządzania ryzykiem trzymają się połowy Kelly'ego albo schodzą jeszcze niżej.

<figure>
<svg viewBox="0 0 720 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wykres tempa wzrostu kapitału w funkcji frakcji stawki, z zaznaczonym pełnym Kelly, połową Kelly i strefą nadmiernej dźwigni po prawej">
<title>Tempo wzrostu kapitału w funkcji frakcji Kelly'ego</title>
<g font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif">
<rect x="558" y="40" width="122" height="360" fill="#e5484d" opacity="0.12"/>
<g stroke="currentColor" opacity="0.16" stroke-width="1">
<line x1="70" y1="86.7" x2="680" y2="86.7"/>
<line x1="70" y1="153.3" x2="680" y2="153.3"/>
<line x1="70" y1="286.7" x2="680" y2="286.7"/>
<line x1="70" y1="353.3" x2="680" y2="353.3"/>
</g>
<line x1="436" y1="40" x2="436" y2="400" stroke="currentColor" opacity="0.15" stroke-width="1"/>
<path d="M70,220 L118.8,172 L167.6,134.7 L216.4,108 L265.2,92 L314,86.7 L362.8,92 L411.6,108 L460.4,134.7 L509.2,172 L558,220 Z" fill="#0b66c3" opacity="0.09"/>
<line x1="70" y1="220" x2="680" y2="220" stroke="currentColor" opacity="0.33" stroke-width="1.2" stroke-dasharray="2 3"/>
<line x1="70" y1="40" x2="70" y2="400" stroke="currentColor" opacity="0.5" stroke-width="1.4"/>
<line x1="70" y1="400" x2="680" y2="400" stroke="currentColor" opacity="0.5" stroke-width="1.4"/>
<line x1="192" y1="40" x2="192" y2="400" stroke="#1a9e6a" opacity="0.85" stroke-width="1.75" stroke-dasharray="6 4"/>
<line x1="314" y1="40" x2="314" y2="400" stroke="#1a9e6a" stroke-width="2"/>
<path d="M70,220 L118.8,172 L167.6,134.7 L216.4,108 L265.2,92 L314,86.7 L362.8,92 L411.6,108 L460.4,134.7 L509.2,172 L558,220 L606.8,278.7 L655.6,348 L680,386.7" fill="none" stroke="#0b66c3" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="314" cy="86.7" r="4.2" fill="#1a9e6a" stroke="#0b66c3" stroke-width="1.4"/>
<circle cx="192" cy="120" r="4" fill="#1a9e6a" stroke="#0b66c3" stroke-width="1.4"/>
<text x="82" y="60" fill="currentColor" opacity="0.72" font-size="12">Krzywa tempa jest płaska</text>
<text x="82" y="77" fill="currentColor" opacity="0.72" font-size="12">wokół optimum, więc</text>
<text x="82" y="94" fill="currentColor" opacity="0.72" font-size="12">pół Kelly ≈ 75% tempa.</text>
<text x="314" y="70" text-anchor="middle" fill="currentColor" opacity="0.8" font-size="12.5" font-weight="600">maks. tempo wzrostu</text>
<text x="619" y="120" text-anchor="middle" fill="#e5484d" opacity="0.9" font-size="12.5" font-weight="600">nadmierna</text>
<text x="619" y="137" text-anchor="middle" fill="#e5484d" opacity="0.9" font-size="12.5" font-weight="600">dźwignia</text>
<text x="619" y="155" text-anchor="middle" fill="#e5484d" opacity="0.72" font-size="11">-> ruina</text>
<text x="62" y="224" text-anchor="end" fill="currentColor" opacity="0.6" font-size="11">0</text>
<text x="70" y="416" text-anchor="middle" fill="currentColor" opacity="0.6" font-size="11">0</text>
<text x="192" y="416" text-anchor="middle" fill="#1a9e6a" opacity="0.9" font-size="12" font-weight="600">pół Kelly</text>
<text x="314" y="416" text-anchor="middle" fill="#1a9e6a" opacity="0.9" font-size="12" font-weight="600">Kelly (f*)</text>
<text x="558" y="416" text-anchor="middle" fill="currentColor" opacity="0.6" font-size="11">2×f* (tempo 0)</text>
<text x="375" y="437" text-anchor="middle" fill="currentColor" opacity="0.7" font-size="12.5">frakcja kapitału na pozycję -></text>
<text x="22" y="220" text-anchor="middle" fill="currentColor" opacity="0.7" font-size="12.5" transform="rotate(-90 22 220)">tempo wzrostu kapitału -></text>
</g>
</svg>
<figcaption>Tempo długoterminowego wzrostu kapitału w zależności od postawionej części rachunku. Krzywa osiąga szczyt przy pełnym Kelly (f*), a połowa tej stawki zachowuje około trzech czwartych tempa wzrostu przy znacznie mniejszym ryzyku obsunięcia. Za progiem podwójnego Kelly (2×f*) tempo spada poniżej zera i kapitał topnieje mimo dodatniej przewagi.</figcaption>
</figure>

## Kelly z limitem obsunięcia: Busseti i Boyd

Klasyczny wzór Kelly'ego nie ma wbudowanego pojęcia obsunięcia kapitału. Ten brak uzupełnili Enzo Busseti i Stephen Boyd w pracy o kryterium Kelly'ego z limitem ryzyka (risk-constrained Kelly, 2016). Zamiast ścigać najwyższy możliwy wzrost, model szuka największej bezpiecznej stawki, która spełnia twardy warunek na prawdopodobieństwo głębokiego zjazdu.

```
maksymalizuj   E[ log(1 + f · r) ]
przy warunku   P( obsunięcie > próg )  ≤  α

przykład:  próg = 30% kapitału,   α = 10%
```

Zamiast pytać, ile da się wycisnąć z rachunku, pytasz, na jaką stawkę możesz sobie pozwolić, żeby szansa spadku o ponad **30%** nie przekroczyła **10%**. Wynikowa bezpieczna frakcja f wychodzi zazwyczaj znacznie niżej niż surowy Kelly, a im większe pojedyncze wpadki w historii wyników, tym większa różnica między tymi dwiema liczbami.

Tę samą strategię można policzyć trzema metodami, które w różnym stopniu biorą pod uwagę realne ryzyko dużych strat:

```
Kelly Gaussowski     największa frakcja   (udaje rozkład symetryczny)
Kelly empiryczny     mniejsza frakcja     (skośny, realny rozkład już go ścina)
Kelly z limitem DD   najmniejsza frakcja  (dokłada twardy warunek na obsunięcie)
```

Wersja oparta na krzywej dzwonowej (Gaussowskiej) udaje, że zyski i straty układają się symetrycznie, więc podpowiada najwyższą stawkę. Ten sam wzór policzony na rzeczywistej, krzywej historii transakcji (rozkładzie empirycznym) od razu obniża wynik, bo widzi rzadkie większe straty. Gdy dołożysz jeszcze twardy limit obsunięcia kapitału, dopuszczalna stawka spada najniżej ze wszystkich. Wszystkie trzy wyliczenia dotyczą tej samej strategii; różni je tylko to, jak uczciwie uwzględniają ryzyko najgorszych transakcji.

## Niepewna przewaga (edge): dlaczego ułamek stawki jest obowiązkowy

W praktyce dochodzi jeszcze problem niepewnych danych. Wzór Kelly'ego zakłada, że znasz prawdziwy rozkład przyszłych zysków i strat, czyli dokładną średnią (μ) i dokładną wariancję (σ²). Na prawdziwym rynku nikt nie ma tych liczb na tacy; szacuje się je z krótkiej historii transakcji, a taka próbka potrafi wyglądać lepiej niż przyszłość.

Do oceny, czy wynik nie jest zwykłym zbiegiem okoliczności, służy probabilistyczny wskaźnik Sharpe'a (Probabilistic Sharpe Ratio, PSR). Mówi on, jakie jest prawdopodobieństwo, że prawdziwa przewaga strategii po uwzględnieniu ryzyka jest większa od zera, biorąc pod uwagę długość historii oraz asymetrię i skrajne wartości wyników. Dopóki PSR nie przekroczy progu **0,95**, przewagi statystycznej (edge) nie można uznać za udowodnioną. A jeśli prawdziwy średni zwrot μ leży niżej niż ten zmierzony w krótkiej próbce, to bezpieczna stawka Kelly'ego również jest niższa. Skoro nie masz pewności co do dokładnej wielkości przewagi, zmniejszenie stawki poniżej pełnego Kelly'ego wynika wprost z rachunku niepewności.

Również komputerowe symulacje obsunięcia potrafią upiększać obraz. Popularna metoda losowania transakcji z historii (bootstrap) miesza kolejność zagrań, tak jakby każde było niezależnym rzutem monetą. Na prawdziwym rynku straty często układają się jednak seriami, gdy strategia przez kilka tygodni trafia w niesprzyjające warunki rynkowe (reżim rynku). Wtedy faktyczne obsunięcie wypada gorzej niż w przemieszanej symulacji, co daje kolejny powód, aby nie zaokrąglać wielkości pozycji w górę.

## Prawdziwa dźwignia to ucięty ogon

Skoro najgorsze pojedyncze straty (lewy ogon rozkładu) ograniczają dopuszczalną wielkość pozycji, najwięcej miejsca na bezpieczne zwiększenie stawki daje skrócenie tych właśnie strat, a nie podkręcanie wielkości pozycji (lota). Weźmy strategię, której pojedyncza najgorsza transakcja (trade) kończy się stratą minus **20** jednostek, podczas gdy większość pozostałych wyników mieści się blisko zera. Po dodaniu twardego zlecenia obronnego (stop loss, SL), które ucina tę stratę przy minus **8** jednostkach, zmienia się cały profil ryzyka:

```
najgorszy trade:   −20   ->   −8      (twardy SL)
skośność rozkładu:  spada
PSR:                rośnie
efekt:              wyższa bezpieczna frakcja Kelly'ego
```

Ucięcie jednej głębokiej wpadki robi tu podwójną robotę: chroni kapitał na tym konkretnym zagraniu oraz poprawia statystykę całego systemu. Rozkład wyników staje się mniej przechylony na stronę strat (spada skośność), wskaźnik PSR rośnie i dopiero wtedy matematyka zezwala na bezpieczne podniesienie stawki. Kolejność jest sztywna: najpierw ograniczasz najgorszą możliwą stratę, dopiero potem masz podstawę zwiększać pozycję.

Zlecenie obronne ucinające stratę (stop loss) działa więc w rachunku Kelly'ego jak mnożnik dopuszczalnej stawki. Zamiast płacić za nie jako za przykry koszt, zyskujesz stabilniejszy rozkład, w którym wolno bezpiecznie zaangażować większą część portfela.

## System martyngałowy (martingale), czyli odwrócenie logiki Kelly'ego

Podwajanie stawki po przegranej w nadziei na szybkie odrobienie strat (system martyngałowy, martingale) stoi w całkowitej sprzeczności z kryterium Kelly'ego. Wzór Kelly'ego zmniejsza pozycję, gdy rośnie zmienność lub maleje przewaga, i proporcjonalnie dopasowuje ją do bieżącego stanu konta. Dokładanie coraz większej wielkości pozycji (lota) w trakcie serii porażek robi coś dokładnie odwrotnego: maksymalizuje stawkę dokładnie wtedy, gdy rynek realizuje czarny scenariusz z lewego ogona rozkładu, co prowadzi prosto do wyzerowania rachunku.

## Jak myśleć o wielkości pozycji

Praktyczny wniosek ze wzorów jest jednoznaczny: wielkość pozycji wyliczasz z bezpiecznej frakcji kapitału, a nie z poziomu przekonania o konkretnym układzie na wykresie (setupie). W codziennym działaniu oznacza to trzymanie się ułamka Kelly'ego, ustawienie twardego sufitu wielkości pozycji (lota), obniżenie stawki po serii strat lub w nieczytelnych warunkach rynkowych oraz traktowanie poziomu pełnego Kelly'ego jak granicy, której nie przekraczasz nigdy.

Ani dodatnia przewaga statystyczna (edge), ani wysoka skuteczność trafień nie dają jeszcze pozwolenia na duży rozmiar pozycji. Nawet system wygrywający dziewięć razy na dziesięć rozbije konto, jeśli dziesiąta, rzadka strata zabierze połowę kapitału. O bezpiecznej stawce decyduje głębokość najgorszej możliwej straty: dlatego kontrolę ryzyka zaczyna się od ucięcia ogona strat i zejścia do ułamka Kelly'ego, dzięki czemu normalna zmienność rynku nigdy nie wyrzuci Cię z gry.

Ten materiał ma charakter wyłącznie edukacyjny i omawia matematykę doboru wielkości pozycji (sizingu); nie stanowi porady inwestycyjnej. Źródła: John Kelly (1956), Edward Thorp (zastosowanie kryterium Kelly'ego w grach i na rynkach finansowych) oraz Enzo Busseti i Stephen Boyd (risk-constrained Kelly, 2016).

OBSERVE_ONLY · MANUAL_DECISION_ONLY · NO_AUTO_TRADING
