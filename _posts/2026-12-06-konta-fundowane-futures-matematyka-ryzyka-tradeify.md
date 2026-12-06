---
layout: post
title: "Konta fundowane futures bez lukru: prawdziwa matematyka ryzyka na przykładzie Tradeify"
description: "Ile naprawdę wynosi ryzyko na koncie ewaluacyjnym futures: nominalne 100k USD vs bufor obsunięcia EOD Trailing Drawdown, reguła konsystencji 40%, koszty poślizgu i resetów oraz uczciwe plusy i minusy Tradeify (stan na 6 grudnia 2026)."
dek: "Marketing kont fundowanych sprzedaje wielką liczbę z banera, a prawdziwa gra toczy się o wąski bufor dopuszczalnej straty. Zobacz na twardych liczbach Tradeify, jak policzyć swoje szanse zanim kupisz ewaluację."
date: 2026-12-06 09:30:00 +0100
category: edukacja
eyebrow: "Prop Firms · Matematyka ryzyka"
readingTime: 10
tags: [prop-trading, futures, ryzyko, drawdown, tradeify, tca]
---
<div class="tldr-box">
  <strong class="tldr-title">W 30 sekund</strong>
  <ul>
    <li>„Konto na 100 000 USD” nie daje stu tysięcy dolarów przestrzeni na błąd: w planie Tradeify Select (stan na 6 grudnia 2026) prawdziwy bufor maksymalnej straty (<code>EOD Trailing Drawdown</code>) wynosi <strong>3 000 USD</strong> przy celu <strong>6 000 USD</strong>.</li>
    <li>Próg straty przeliczany na koniec dnia (<code>EOD Trailing Drawdown</code>) jest dużo łagodniejszy niż próg goniący za niezrealizowanym zyskiem w trakcie sesji (<code>Intraday Trailing Drawdown</code>).</li>
    <li>Reguła konsystencji 40%, ukryte koszty prowizji oraz poślizgu (<code>slippage</code>), a także koszt kolejnych resetów potrafią odwrócić opłacalność nawet niezłej strategii. Policz wszystko przed startem w naszym <a href="{{ '/narzedzia/#c-prop' | relative_url }}">kalkulatorze kont fundowanych (<code>#c-prop</code>)</a>.</li>
  </ul>
</div>

## Złudzenie „konta na sto tysięcy dolarów”

Gdy patrzysz na ofertę konta fundowanego (prop firm) do kontraktów terminowych (`futures`), pierwsza liczba bijąca po oczach to nominał: `50 000 USD`, `100 000 USD` albo `150 000 USD`. Podświadomie liczysz procenty od tej dużej kwoty. Jeśli stracisz na jednej transakcji `300 USD`, wygląda to niewinnie: zaledwie `0.3%` z `100 000 USD`.

W rzeczywistości konto wyłącza się w chwili, gdy przekroczysz limit maksymalnego obsunięcia (`drawdown`). Dla typowego konta `Select 100k` w Tradeify ten bufor wynosi dokładnie **3 000 USD**.

Zmiana punktu odniesienia całkowicie zmienia matematykę ryzyka:
- Strata `300 USD` to **10% prawdziwego bufora** (a nie `0.3%`), czyli dziesięć gorszych transakcji z rzędu zamyka rachunek.
- Aby zarobić wymagane `6 000 USD` celu, musisz zrobić **+200% zwrotu na realnie dostępnym buforze ryzyka** (`6 000 / 3 000`), a nie `6%`.
- Całe „100k” z nazwy oznacza wyłącznie limit wielkości pozycji (maksymalnie 8 kontraktów Mini lub 80 kontraktów Micro na `Select 100k`). Dla ryzyka liczy się wyłącznie bufor `3 000 USD`.

Tę samą zasadę opisujemy od strony matematycznej w materiale o [asymetrii obsunięcia kapitału (drawdown)]({{ '/2026/07/08/drawdown-matematyka-obsuniecia/' | relative_url }}).

## Zasady i warianty kont Tradeify (stan na 6 grudnia 2026)

Tradeify działa w modelu **jednorazowej opłaty za ewaluację**: bez comiesięcznego abonamentu (`$0 / mies.`) oraz bez dodatkowej opłaty aktywacyjnej po zdaniu (`$0` aktywacji). Standardowy podział zysku po przejściu na konto symulowane finansowane (`Sim Funded`) wynosi `90%` dla tradera.

<div class="lab-note"><strong>Ważna uwaga o aktualności cennika (stan na 6 grudnia 2026):</strong> Poniższe stawki i parametry zostały zweryfikowane bezpośrednio wobec aktualnej oferty na <code>tradeify.co</code> w dniu 6 grudnia 2026 roku. Firmy prop często aktualizują cenniki, udostępniają kody rabatowe (często obniżające cenę bazową) oraz wprowadzają warianty z innym progiem konsystencji. Przed jakimkolwiek zakupem sprawdź bieżący regulamin bezpośrednio u dostawcy.</div>

| Plan i wielkość | Cel zysku | Maks. obsunięcie (`EOD DD`) | Dzienny limit straty (`DLL`) | Reguła konsystencji | Maks. wielkość pozycji | Cena bazowa / Reset |
|---|---|---|---|---|---|---|
| **Select $50k** | `$3 000` | `$2 000` | Brak w ewaluacji | `40%` w ewaluacji (`0%` po przejściu) | 4 Mini / 40 Micro | ok. `$174` / `$119` |
| **Select $100k** | `$6 000` | `$3 000` | Brak w ewaluacji | `40%` w ewaluacji (`0%` po przejściu) | 8 Mini / 80 Micro | ok. `$265` / `$169` |
| **Select $150k** | `$9 000` | `$4 500` | Brak w ewaluacji | `40%` w ewaluacji (`0%` po przejściu) | 12 Mini / 120 Micro | ok. `$369` / `$239` |
| **Growth $50k** | `$3 000` | `$2 000` | `$1 250` (miękki) | Brak w ewaluacji (`35%` po przejściu) | wg limitu planu | ok. `$145` / `$95` |
| **Growth $100k** | `$6 000` | `$3 500` | `$2 500` (miękki) | Brak w ewaluacji (`35%` po przejściu) | wg limitu planu | ok. `$255` / `$169` |
| **Growth $150k** | `$9 000` | `$5 000` | `$3 750` (miękki) | Brak w ewaluacji (`35%` po przejściu) | wg limitu planu | ok. `$369` / `$229` |

Warto też wiedzieć o trzeciej ścieżce bez ewaluacji (**Straight to Sim Funded / Lightning Funded**): omijasz w niej test wstępny, ale w zamian dostajesz ostrzejsze progi konsystencji przy wypłatach (startujące od okolic `20%` do `30%`). Natomiast w głównym planie `Select` masz do przepracowania minimum 3 dni handlowe i po zdaniu wybierasz wariant wypłat (`Select Daily` albo `Select Flex`) bez limitu konsystencji.

## EOD Trailing Drawdown kontra Intraday Trailing Drawdown

Wiele osób przegrywa pierwszą ewaluację jeszcze zanim zrozumie, w którym momencie dnia przesuwa się jej próg bezpieczeństwa. Zarówno `Select`, jak i `Growth` w Tradeify stosują **ruchomy próg obsunięcia liczony na koniec dnia (`EOD Trailing Drawdown`)**, a nie wersję śródsesyjną (`Intraday Trailing Drawdown`). Różnica potrafi zdecydować o przetrwaniu zwykłej sesji.

<figure>
<svg viewBox="0 0 1040 340" role="img" aria-labelledby="eod-vs-intraday-title eod-vs-intraday-desc" xmlns="http://www.w3.org/2000/svg">
  <title id="eod-vs-intraday-title">Porównanie EOD Trailing Drawdown oraz Intraday Trailing Drawdown na przykładzie jednej sesji</title>
  <desc id="eod-vs-intraday-desc">Ten sam zysk niezrealizowany plus 1200 USD w trakcie sesji wraca na koniec dnia do plus 200 USD. Próg Intraday podnosi się od razu o 1200 USD i zabiera ponad połowę bufora mimo ostrożnego zamknięcia z małym zyskiem. Próg EOD podnosi się wyłącznie o wynik zamknięty na koniec dnia, czyli o 200 USD.</desc>
  <rect x="8" y="8" width="1024" height="324" rx="16" fill="var(--surface)" stroke="var(--line)" stroke-width="1.2"/>
  <g font-family="Inter,-apple-system,Segoe UI,sans-serif">
    <text x="36" y="42" font-size="14" font-weight="700" fill="var(--ink)">Ta sama sesja: w trakcie dnia +1 200 USD niezrealizowanego zysku, na zamknięciu +200 USD (bufor 3 000 USD)</text>

    <line x1="70" y1="264" x2="500" y2="264" stroke="var(--line-strong)" stroke-width="1"/>
    <text x="36" y="80" font-size="12" font-weight="700" fill="var(--up)">MODEL EOD TRAILING DD (Tradeify Select / Growth)</text>
    <path d="M70 210 L170 198 L280 96 L390 148 L480 194" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M70 250 H480" fill="none" stroke="var(--up)" stroke-width="2" stroke-dasharray="6 5"/>
    <line x1="480" y1="250" x2="480" y2="244" stroke="var(--up)" stroke-width="3"/>
    <circle cx="280" cy="96" r="4.5" fill="var(--acc)"/>
    <text x="290" y="92" font-size="11.5" font-weight="600" fill="var(--acc)">Szczyt w sesji: +1 200 USD</text>
    <text x="290" y="108" font-size="11" fill="var(--mut)">(próg EOD jeszcze nie drgnął)</text>
    <circle cx="480" cy="194" r="4.5" fill="var(--up)"/>
    <text x="74" y="286" font-size="11.5" fill="var(--ink2)">Zamknięcie dnia: +200 USD -> próg przesuwa się tylko o +200 USD.</text>

    <line x1="540" y1="68" x2="540" y2="300" stroke="var(--line)" stroke-width="1"/>

    <text x="572" y="80" font-size="12" font-weight="700" fill="var(--dn)">MODEL INTRADAY TRAILING DD (brutalniejszy wariant)</text>
    <line x1="572" y1="264" x2="1002" y2="264" stroke="var(--line-strong)" stroke-width="1"/>
    <path d="M572 210 L672 198 L782 96 L892 148 L982 194" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M572 250 L672 246 L782 152 L982 152" fill="none" stroke="var(--dn)" stroke-width="2.2" stroke-dasharray="6 4"/>
    <circle cx="782" cy="96" r="4.5" fill="var(--acc)"/>
    <circle cx="782" cy="152" r="4.5" fill="var(--dn)"/>
    <line x1="782" y1="158" x2="782" y2="206" stroke="var(--dn)" stroke-width="1.2" stroke-dasharray="3 3"/>
    <text x="772" y="222" font-size="11.5" font-weight="600" fill="var(--dn)">Próg podbity natychmiast!</text>
    <text x="772" y="238" font-size="11" fill="var(--mut)">Straciłeś 1 000 USD bufora w górę</text>
    <text x="576" y="286" font-size="11.5" fill="var(--ink2)">Zamknięcie +200 USD zostawia Cię zaledwie 2 000 USD zapasu na kolejny dzień.</text>
  </g>
</svg>
<figcaption>Porównanie dwóch mechanizmów limitu strat: przy progu na koniec dnia (EOD) cofnięcie niezrealizowanego zysku w trakcie sesji nie zmniejsza trwale bufora.</figcaption>
</figure>

W `EOD Trailing Drawdown` limit podnosi się dopiero po zamknięciu sesji giełdowej według najwyższego zamkniętego salda dnia, a po osiągnięciu poziomu startowego powiększonego o bufor zatrzymuje się i blokuje na stałe. Pamiętaj jednak o jednym warunku: mimo przeliczania limitu na koniec dnia, samo naruszenie twardej podłogi straty w trakcie sesji nadal zamyka konto od razu.

## Reguła konsystencji 40% na prostych liczbach

Plan `Select` nie ma dziennego limitu strat w trakcie ewaluacji, ma natomiast **regułę konsystencji 40%**. Mówi ona prosto: najlepszy pojedynczy dzień w całej ewaluacji nie może odpowiadać za więcej niż `40%` Twojego łącznego zysku.

Zobaczmy to na koncie `Select $100k` (cel `6 000 USD`):
- `40%` z `6 000 USD` to **2 400 USD maksymalnego zysku z jednego dnia**.
- Jeśli jednego dnia przy dużym ruchu złapiesz przypadkiem `4 000 USD`, nie zdałeś testu szybciej. Zrobiłeś sobie wyższy próg docelowy: aby `4 000 USD` stanowiło najwyżej `40%` całości, musisz dobić łączny zysk do **`10 000 USD`** (`4 000 / 0.40`).

Reguła konsystencji zmusza do rozłożenia wyniku na przynajmniej trzy dni (`Select`), zniechęcając do grania „wszystko albo nic” w jedną publikację makro. Plan `Growth` znosi ten wymóg w fazie testu (można przejść w 1 dzień), ale w zamian wprowadza miękki limit dzienny i przenosi `35%` konsystencji już na etap wypłat.

## Ukryty podatek: prowizje, poślizg i cena resetów

W reklamach liczy się cel minus koszt zakupu konta. W prawdziwym świecie między Tobą a wypłatą stoją dwa filtry kosztów opisane szerzej w artykule o [analizie kosztów transakcji (TCA)]({{ '/2026/07/09/ile-naprawde-kosztuje-twoj-trade-tca/' | relative_url }}):

1. **Koszt każdej transakcji (`round-trip`: wejście i wyjście).** Załóżmy ostrożnie `12 USD` łącznego kosztu prowizji i minimalnego poślizgu cenowego (`slippage`) przy pozycji wielkości 2 kontraktów Mini lub większego pakietu Micro. Jeśli robisz 3 transakcje dziennie przez 15 dni roboczych, oddajesz **540 USD** samych kosztów tarcia, czyli prawie `10%` całego celu `6 000 USD`.
2. **Koszt resetów i ponownych prób.** Pierwsza porażka kosztuje cenę zakupu (`$265` w `Select 100k`), a każdy kolejny reset to wydatek `169 USD` (bez zniżek). Przy 4 nieudanych próbach z rzędu realny wkład gotówkowy przed pierwszym dniem na koncie `Sim Funded` dobija do okolic `940 USD`, bez gwarancji przejścia weryfikacji wypłaty.

## Przelicz swój własny scenariusz w 15 sekund

Zamiast zgadywać, wrzuć swój rozmiar stopa (`1R`), relację zysku do ryzyka (`TP / SL`), realną skuteczność (`Win Rate`) oraz prowizje do naszego interaktywnego narzędzia:

- **[Otwórz Kalkulator Matematyki Kont Fundowanych (`#c-prop`) w dziale Narzędzia]({{ '/narzedzia/#c-prop' | relative_url }})**

Zobaczysz tam od razu na wykresie trzy liczby, od których trzeba zacząć każdą ocenę prop firmy: ile strat `1R` naprawdę mieści się w buforze `EOD DD`, jak koszty podnoszą próg wyjścia na zero oraz jakie jest matematyczne ryzyko wyzerowania konta przed dojściem do celu. Przydatne definicje znajdziesz też w [Słowniku pojęć]({{ '/slownik/' | relative_url }}), w [Mapie prawdy]({{ '/status/' | relative_url }}) oraz w centrum [Prop Trading i Konta Fundowane Futures]({{ '/prop-trading/' | relative_url }}).

## Uczciwe plusy i minusy Tradeify (bez marketingu)

| Co przemawia na plus | Na co trzeba uważać (minusy i ryzyko) |
|---|---|
| **Próg na koniec dnia (`EOD Trailing DD`)** zamiast brutalnego progu śródsesyjnego w trakcie otwartej pozycji. | **Ciasny bufor wobec celu w `Select 100k`:** `3 000 USD` zapasu na cel `6 000 USD` wymaga bardzo zdyscyplinowanego rozmiaru pozycji. |
| **Brak miesięcznego abonamentu i `$0` opłaty aktywacyjnej** po zdaniu (stan na 6 grudnia 2026). | **Środowisko symulowane (`Sim Funded`) i warunki wypłat:** po zdaniu nadal podlegasz regułom firmy, buforom bezpieczeństwa i progom wypłat. |
| **Rozdzielenie rygorów:** `Select` bez dziennego limitu straty i `0%` konsystencji po zdaniu vs szybki `Growth`. | **Koszt resetów kusi do hazardu:** szybki przycisk ponowienia (`$95` do `$239`) łatwo zamienia naukę w spiralę wydatków. |
| **Wysoki podział zysku (`90%`)** na rzecz tradera po wejściu w wypłaty. | **Zmienność regulaminów i promocji:** przed zakupem zawsze weryfikuj aktualne warunki na oficjalnej stronie `tradeify.co`. |

## Kto NIE powinien kupować ewaluacji

Nie kupuj konta fundowanego (ani w Tradeify, ani u żadnego innego dostawcy), jeśli spełniasz chociaż jeden z poniższych warunków:

- **Nie masz sprawdzonej strategii po odjęciu kosztów.** Jeśli system nie zarabia ani na koncie demonstracyjnym, ani w uczciwych testach na nowych, zamrożonych danych (jak w naszym raporcie [Chronicle #10]({{ '/2026/12/06/falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony/' | relative_url }})), prop firma tylko przyspieszy utratę wpisowego.
- **Płacisz pieniędzmi potrzebnymi na życie, czynsz albo poduszkę bezpieczeństwa.** Ewaluacja to wydatek o wysokim ryzyku, nie lokata ani pewna droga do szybkiej pensji.
- **Twój wynik zależy od jednego „złotego strzału” w tygodniu.** Reguły konsystencji (`40%` w `Select`, `35%` w `Growth`) i wąski bufor `EOD DD` bezlitośnie karzą grę pod korek limitu kontraktów.
- **Masz nawyk klikania „reset” pod wpływem złości.** W takim układzie zamiast testować strategię, sponsorujesz dostawcę serią opłat za kolejne podejścia.

<section class="ip-boundary">
  <h2>Jawny disclaimer i status transparentności</h2>
  <p>Ten materiał ma wyłącznie charakter edukacyjny i matematyczny. Nie stanowi porady inwestycyjnej, rekomendacji finansowej, sygnału transakcyjnego ani zachęty do korzystania z usług jakiegokolwiek dostawcy. Zarówno ewaluacje, jak i konta <code>Sim Funded</code> w firmach prop tradingowych działają w środowisku symulowanym (wyniki symulowane nie gwarantują rezultatów na żywym rynku).</p>
  <p><strong>Przejrzystość afiliacji:</strong> Na dzień publikacji (6 grudnia 2026) <strong>wszystkie linki partnerskie na stronie pozostają wyłączone</strong> (<code>enabled: false</code>). Zasady przyszłych, jawnie oznaczanych współprac partnerskich opisuje strona <a href="{{ '/partnerstwa/' | relative_url }}">Partnerstwa i transparentność</a>.</p>
</section>
