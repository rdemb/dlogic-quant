---
title: "Drawdown. Dlaczego strata 50 procent wymaga zysku 100"
description: "Obsunięcie kapitału (drawdown) mierzy spadek wartości konta od rekordu do dołka. Jak działa bezlitosna arytmetyka odrabiania strat, dlaczego głęboki spadek boli bardziej niż codzienna zmienność i jak miara najgorszych zjazdów (Conditional Drawdown at Risk, CDaR) wyznacza bezpieczną wielkość pozycji."
date: 2026-07-08 12:00:00 +0200
eyebrow: "Edukacja · ryzyko"
category: edukacja
dek: "Odchylenie standardowe liczy rozrzut wyników, a obsunięcie kapitału (drawdown) mierzy realny spadek od rekordu. W artykule: definicja obsunięcia, nieliniowy rachunek odrabiania strat, seryjne serie strat, miara ogona zjazdów (CDaR) i związek z wielkością pozycji."
readingTime: 7
tags: ["drawdown", "obsunięcie kapitału", "ryzyko", "maximum drawdown", "CDaR", "zarządzanie ryzykiem", "zmienność", "quant"]
---

> **W skrócie**
>
> - Obsunięcie kapitału (drawdown) to spadek wartości rachunku od dotychczasowego rekordu (high-water mark) do dołka. Maksymalne obsunięcie (maximum drawdown, MDD) pokazuje najgłębszy zjazd na wykresie, a czas pod wodą liczy, jak długo czekasz na powrót do szczytu.
> - Rachunek odrabiania strat działa niesymetrycznie: strata ułamka d wymaga zysku d/(1−d). Utrata **10%** oznacza potrzebę odrobienia **11,1%**, strata **50%** wymusza **100%** zysku, a zjazd o **90%** wymaga aż **900%**.
> - Obsunięcie wierniej oddaje doświadczenie inwestora niż zwykła zmienność (odchylenie standardowe), ponieważ zależy od kolejności wyników i wyłapuje serie strat pod rząd (Goldberg i Mahmoud).
> - Warunkowe obsunięcie zagrożone (Conditional Drawdown at Risk, CDaR, według Chekhlova, Uryaseva i Zabarankina) bierze średnią z najgorszych zjazdów i łączy średnie obsunięcie z maksymalnym. Połączone z kryterium Kelly'ego z limitem obsunięcia (Busseti i Boyd) pozwala wprost wyliczyć bezpieczną wielkość pozycji.

**Teza w jednym zdaniu:** głębokie obsunięcie kapitału rośnie lawinowo, bo procent zysku potrzebny do odrobienia ucieka szybciej niż sama strata; dlatego to obsunięcie (drawdown), a nie codzienna zmienność, powinno wyznaczać limit ryzyka i wielkość pozycji.

## Czym jest obsunięcie kapitału

Obsunięcie kapitału (drawdown) oznacza spadek wartości konta liczony od jego najwyższego dotychczasowego poziomu, czyli rekordu rachunku (high-water mark). Nie opisuje ono jednej nieudanej transakcji, tylko stan całego portfela względem szczytu. Dopóki kapitał bije kolejne rekordy, obsunięcie wynosi zero. W chwili gdy saldo cofa się poniżej ostatniego szczytu, zegar obsunięcia zaczyna tykać i zatrzymuje się dopiero w dniu, w którym rachunek wraca na ten sam poziom.

```
M(t)  = max_{s ≤ t} V(s)              wartość szczytowa (high-water mark) do chwili t
DD(t) = ( M(t) − V(t) ) / M(t)        obsunięcie względne w chwili t  (0, gdy jesteś na szczycie)
MDD   = max_t DD(t)                    maksymalne obsunięcie na całej ścieżce

V(t) = wartość kapitału w chwili t
czas pod wodą = długość okresu od szczytu do powrotu na ten szczyt
```

Obsunięcie opisują trzy liczby. Pierwsza to głębokość, czyli dystans od szczytu do dołka. Druga to maksymalne obsunięcie (maximum drawdown, MDD), czyli najgłębszy taki zjazd na całej historii rachunku. Trzecia to czas pod wodą, czyli liczba dni albo miesięcy między zejściem ze szczytu a powrotem na jego wysokość. Ta trzecia miara często decyduje o przetrwaniu strategii w praktyce: nawet umiarkowany spadek, z którego konto wychodzi przez trzy lata, zużywa cierpliwość znacznie skuteczniej niż krótki wstrząs.

## Brutalna arytmetyka odrabiania

Rachunek odrabiania strat jest bezwzględnie niesymetryczny. Gdy z portfela, w którym masz 100 złotych, ubywa połowa, zostaje Ci 50 złotych. Aby wrócić do punktu wyjścia, musisz zarobić brakujące 50 złotych, startując już z mniejszej bazy, co oznacza zysk równy dokładnie 100%. Jeśli tracisz ułamek d kapitału, na dalszą grę zostaje Ci (1 − d) i tę właśnie resztę musisz pomnożyć przez odpowiedni mnożnik.

```
zostaje po stracie:   1 − d
mnożnik do szczytu:   1 / (1 − d)
wymagany zysk:        g(d) = 1 / (1 − d) − 1 = d / (1 − d)

d = głębokość obsunięcia  (np. 0,50 to utrata połowy kapitału)
g = zysk potrzebny, żeby wrócić na szczyt
```

Rozbieżność między stratą a wymaganym zyskiem rośnie błyskawicznie wraz z głębokością dołka.

```
strata (d)        wymagany zysk  g(d) = d/(1−d)
    5%                   5,3%
   10%                  11,1%
   20%                  25,0%
   25%                  33,3%
   33,3%                50,0%
   50%                 100,0%
   60%                 150,0%
   70%                 233,3%
   80%                 400,0%
   90%                 900,0%
```

Przy stracie **10%** potrzeba skromnych **11,1%** zysku, więc oba słupki wyglądają niemal identycznie. Po stracie **50%** musisz już podwoić ocalały kapitał (**100%** zysku). Przy zjeździe o **90%** do odrobienia potrzebujesz **900%**, czyli dziesięciokrotności tego, co jeszcze zostało na koncie. Każde kolejne dziesięć procent straty wystawia coraz wyższy rachunek.

<figure>
<svg viewBox="0 0 640 300" font-family="-apple-system,Segoe UI,Roboto,sans-serif" xmlns="http://www.w3.org/2000/svg"><line x1="150" y1="60" x2="150" y2="243" stroke="currentColor" stroke-opacity="0.28"/><line x1="296.67" y1="60" x2="296.67" y2="243" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/><line x1="443.33" y1="60" x2="443.33" y2="243" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/><line x1="590" y1="60" x2="590" y2="243" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/><text x="150" y="256" font-size="9" fill="currentColor" fill-opacity="0.5" text-anchor="middle">0%</text><text x="296.67" y="256" font-size="9" fill="currentColor" fill-opacity="0.5" text-anchor="middle">300%</text><text x="443.33" y="256" font-size="9" fill="currentColor" fill-opacity="0.5" text-anchor="middle">600%</text><text x="590" y="256" font-size="9" fill="currentColor" fill-opacity="0.5" text-anchor="middle">900%</text><text x="10" y="20" font-size="13" fill="currentColor">Odrabianie straty: wymagany zysk rośnie eksplozyjnie</text><rect x="10" y="32" width="12" height="10" rx="2" fill="#e5484d"/><text x="27" y="41" font-size="10.5" fill="currentColor" fill-opacity="0.85">strata kapitału</text><rect x="112" y="32" width="12" height="10" rx="2" fill="#0b66c3"/><text x="129" y="41" font-size="10.5" fill="currentColor" fill-opacity="0.85">wymagany zysk do powrotu na szczyt</text><text x="142" y="81" font-size="11" fill="currentColor" fill-opacity="0.8" text-anchor="end">strata 10%</text><rect x="150" y="66" width="4.89" height="10" rx="1.5" fill="#e5484d"/><rect x="150" y="79" width="5.38" height="10" rx="1.5" fill="#0b66c3"/><text x="160" y="88" font-size="11" fill="#0b66c3" font-family="monospace">11%</text><text x="142" y="119" font-size="11" fill="currentColor" fill-opacity="0.8" text-anchor="end">strata 25%</text><rect x="150" y="104" width="12.22" height="10" rx="1.5" fill="#e5484d"/><rect x="150" y="117" width="16.13" height="10" rx="1.5" fill="#0b66c3"/><text x="171" y="126" font-size="11" fill="#0b66c3" font-family="monospace">33%</text><text x="142" y="157" font-size="11" fill="currentColor" fill-opacity="0.8" text-anchor="end">strata 50%</text><rect x="150" y="142" width="24.44" height="10" rx="1.5" fill="#e5484d"/><rect x="150" y="155" width="48.89" height="10" rx="1.5" fill="#0b66c3"/><text x="204" y="164" font-size="11" fill="#0b66c3" font-family="monospace">100%</text><text x="142" y="195" font-size="11" fill="currentColor" fill-opacity="0.8" text-anchor="end">strata 75%</text><rect x="150" y="180" width="36.67" height="10" rx="1.5" fill="#e5484d"/><rect x="150" y="193" width="146.67" height="10" rx="1.5" fill="#0b66c3"/><text x="302" y="202" font-size="11" fill="#0b66c3" font-family="monospace">300%</text><text x="142" y="233" font-size="11" fill="currentColor" fill-opacity="0.8" text-anchor="end">strata 90%</text><rect x="150" y="218" width="44" height="10" rx="1.5" fill="#e5484d"/><rect x="150" y="231" width="440" height="10" rx="1.5" fill="#0b66c3"/><text x="595" y="240" font-size="11" fill="#0b66c3" font-family="monospace">900%</text><text x="10" y="280" font-size="10.5" fill="currentColor" fill-opacity="0.6">Strata 50% wymaga 100% zysku, strata 90% wymaga 900%. Ten sam ubytek w procentach kosztuje coraz więcej.</text></svg>
<figcaption>Asymetria odrabiania straty w tej samej skali. Czerwone słupki pokazują ubytek kapitału, a niebieskie wskazują zysk potrzebny do powrotu na szczyt. Przy stracie 10% oba słupki są niemal równe (wymagany zysk to 11%), przy stracie 50% zysk rośnie do 100%, przy 75% do 300%, a przy 90% sięga aż 900%.</figcaption>
</figure>

## Dlaczego głębokość jest groźna nieliniowo

Różnica między stratą a potrzebnym odbiciem nie powiększa się w stałym tempie, tylko przyspiesza. Wykres wymaganego zysku wygina się coraz ostrzej w górę (w matematyce nazywamy to funkcją wypukłą): każdy następny punkt procentowy straty kosztuje więcej niż poprzedni. Tempo tego przyspieszenia mierzy pochodna funkcji, która ucieka w nieskończoność, gdy kapitał zbliża się do zera.

```
tempo wzrostu wymaganego zysku:  g'(d) = 1 / (1 − d)²     (dąży do nieskończoności, gdy d -> 1)

z 10% na 20% obsunięcia:  wymagany zysk rośnie z 11,1% do 25,0%    (+13,9 pkt proc.)
z 70% na 80% obsunięcia:  wymagany zysk rośnie z 233,3% do 400,0%  (+166,7 pkt proc.)
```

W obu przykładach kapitał spada o identyczne 10 punktów procentowych, ale drugi spadek dokłada ponad dziesięć razy więcej wymaganego zysku (+166,7 pkt proc. wobec +13,9 pkt proc.). Właśnie dlatego intuicja przyzwyczajona do zwykłego dodawania i odejmowania zawodzi przy zarządzaniu ryzykiem. Płytkie obsunięcia odrabia się tanio i mieszczą się w codziennym koszcie działania strategii. Głębokie obsunięcia stają się praktycznie nieodrabialne, bo wymagana stopa zwrotu rośnie szybciej niż jakiekolwiek realne możliwości rynku.

Dochodzi do tego jeszcze jeden czynnik z praktyki. Po dużym zjeździe handluje się mniejszym kapitałem i zwykle przy mocno nadszarpniętym zaufaniu do strategii, więc realnie osiągane stopy zwrotu na odbiciu spadają, a to jeszcze bardziej wydłuża czas pod wodą. Głęboki spadek bije więc podwójnie: podnosi poprzeczkę matematyczną i wydłuża drogę powrotną w kalendarzu.

## Obsunięcie a zmienność: co naprawdę boli

W podręcznikach finansów podstawową miarą ryzyka pozostaje zmienność, czyli odchylenie standardowe zwrotów. Z punktu widzenia osoby trzymającej prawdziwe pieniądze ma ona poważną ślepotę: traktuje skok o +3% i spadek o −3% jednakowo i w ogóle nie patrzy na kolejność dni. Tymczasem inwestor odczuwa na własnej skórze spadek od szczytu i długość oczekiwania na powrót do rekordu, a nie rozrzut wokół średniej.

Różnicę łatwo zobaczyć na przykładzie dwóch miesięcy w sklepie albo dwóch strategii o identycznej zmienności. Pierwsza strategia przeplata straty z zyskami: zły dzień przychodzi na zmianę z dobrym. Druga zbija straty w jedną długą serię, bo przy niesprzyjających warunkach rynkowych (reżimie rynku) kilka kolejnych transakcji trafia pod prąd jedna po drugiej. Odchylenie standardowe obu strategii wyjdzie identyczne co do ułamka procenta, a mimo to druga zaliczy znacznie głębsze maksymalne obsunięcie. Tę własność opisali Lisa Goldberg i Ola Mahmoud: obsunięcie wyłapuje układ strat w czasie i ich skłonność do chodzenia stadami (seryjną korelację zwrotów), której zwykła zmienność nie dostrzega.

## CDaR: formalna miara ogona obsunięć

Maksymalne obsunięcie (MDD) ma jedną wadę techniczną: opisuje wyłącznie pojedynczy najgorszy punkt w całej historii. Przez to mocno zależy od jednego pechowego zdarzenia i trudno użyć go bezpośrednio w algorytmach układających portfel. Rozwiązaniem jest miara patrząca na cały ogon najgłębszych zjazdów naraz: warunkowe obsunięcie zagrożone (Conditional Drawdown at Risk, CDaR), zaproponowane przez Alexa Chekhlova, Stanislava Uryaseva i Michaela Zabarankina. Działa ono na ścieżce obsunięć dokładnie tak samo, jak warunkowa wartość zagrożona (Conditional Value at Risk, CVaR) działa na rozkładzie pojedynczych strat.

```
proces obsunięcia:  DD(t) = ( M(t) − V(t) ) / M(t)
DaR_α  (kwantyl):   próg, który obsunięcie przekracza tylko w (1 − α) najgorszych przypadkach
CDaR_α:             średnia z tych (1 − α) najgłębszych obsunięć  (średnia ogona)

α -> 1:   CDaR dąży do maksymalnego obsunięcia (MDD)
α = 0:   CDaR równa się średniemu obsunięciu (AvDD)
```

Jednym pokrętłem, czyli parametrem α, ustawiasz tutaj, jak dużą część najgorszych spadków bierzesz pod uwagę. Gdy α dąży do jedynki, CDaR zamienia się w maksymalne obsunięcie (MDD), czyli w najczarniejszy scenariusz z historii. Gdy α wynosi zero, dostajesz zwykłe średnie obsunięcie (AvDD). Cała rodzina miar ryzyka mieści się więc między tymi dwiema granicami. Dodatkowa zaleta ma charakter matematyczny: krzywa CDaR jest wypukła i gładka w obliczeniach, więc można ją wpisać jako twardy limit w optymalizacji portfela metodami programowania liniowego. Surowe maksymalne obsunięcie na taki prosty rachunek nie pozwala.

Goldberg i Mahmoud rozwinęli ten temat od strony teorii i wprowadzili warunkowe oczekiwane obsunięcie (Conditional Expected Drawdown, CED), czyli średnią z najgorszego ogona maksymalnych zjazdów na wielu możliwych ścieżkach. Udowodnili, że jest to spójna, wypukła miara ryzyka i reaguje na serie powiązanych strat, których odchylenie standardowe nie zauważa. Z ogonem obsunięć da się więc pracować jak z konkretną liczbą do ograniczenia, a nie tylko jak z pamiątką w raporcie po fakcie.

## Obsunięcie, wielkość pozycji i Kelly

W tym miejscu obsunięcie bezpośrednio wyznacza wielkość pozycji (lot). Dobrze widać to na kryterium Kelly'ego: pełny Kelly, czyli wzór maksymalizujący długoterminowe tempo wzrostu kapitału, niesie ze sobą około **50%** szansy na spadek rachunku o połowę w trakcie gry. Zejście do ułamka tej stawki tnie prawdopodobieństwo tak głębokiego zjazdu wielokrotnie szybciej. Poniższe wyliczenie zakłada uproszczony model ciągły (idealizację ciągłą, w której zmiany cen i korekty stawki zachodzą płynnie):

```
idealizacja ciągła, gra ułamkiem λ pełnego Kelly'ego:
P(kapitał kiedykolwiek spadnie do frakcji c swojej wartości) = c^(2/λ − 1)

λ = ułamek pełnego Kelly'ego  (λ = 1 to pełny Kelly)
c = docelowy poziom           (c = 0,5 to utrata połowy)

pełny Kelly (λ = 1):    P(spadek o połowę) = 0,5^1 = 50%
pół Kelly   (λ = 0,5):  P(spadek o połowę) = 0,5^3 = 12,5%
```

Zależność między stawką a limitem strat sformalizowali Enzo Busseti i Stephen Boyd w modelu kryterium Kelly'ego z limitem obsunięcia (risk-constrained Kelly). Zamiast ślepo ścigać najwyższe tempo wzrostu, szukasz największej frakcji kapitału, która wciąż mieści się w zadanym limicie prawdopodobieństwa głębokiego zjazdu.

```
maksymalizuj   E[ log(1 + f · r) ]
przy warunku   P( obsunięcie > próg ) ≤ α

przykład:  próg = 30% kapitału,   α = 10%
```

Wszystkie trzy klocki składają się w jeden łańcuch decyzyjny. Arytmetyka odrabiania pokazuje, że głęboki dołek kosztuje nieliniowo drogo. Warunkowe obsunięcie zagrożone (CDaR) uczy mierzyć cały ogon najgorszych zjazdów zamiast jednego punktu. Kryterium Kelly'ego z limitem obsunięcia przekłada z kolei ten zadany limit bólu wprost na maksymalną dopuszczalną wielkość pozycji.

## Jak myśleć o obsunięciu

Z całej tej matematyki wynika prosta reguła zarządzania kapitałem. Miarą ryzyka najbliższą realnemu doświadczeniu inwestora jest obsunięcie kapitału (drawdown), a nie odchylenie standardowe, bo ono mierzy odległość od szczytu i czas oczekiwania na powrót. Ponieważ wymagany zysk rośnie szybciej niż głębokość straty i przy dużym spadku przekracza realne możliwości odrabiania, twardym ogranicznikiem strategii powinno być właśnie dopuszczalne obsunięcie. Płytkie spadki stanowią zwykły koszt działania na rynku; jedynym zadaniem limitów jest trzymać rachunek z dala od strefy, z której rachunek procentowy zamyka drogę powrotu.

Ten tekst ma charakter wyłącznie edukacyjny i objaśnia matematykę obsunięcia kapitału; nie stanowi porady inwestycyjnej. Źródła: Chekhlov, Uryasev i Zabarankin (Conditional Drawdown at Risk, miara obsunięcia w optymalizacji portfela), Goldberg i Mahmoud (teoria drawdown i Conditional Expected Drawdown, 2017) oraz Busseti i Boyd (risk-constrained Kelly, 2016). Własności odrabiania strat wynikają wprost ze wzoru g(d) = d/(1−d), a liczby w tabeli są jego dokładnymi przeliczeniami algebraicznymi, nie danymi rynkowymi.

OBSERVE_ONLY · MANUAL_DECISION_ONLY · NO_AUTO_TRADING
