---
layout: labpost
title: "Wracamy z wynikiem negatywnym. Kandydat H1 odrzucony na zamrożonym OOS"
description: "Pierwsza pełna weryfikacja kandydata H1 na zamrożonych danych poza próbą (OOS): 100% testu przyczynowości, cyfrowa pieczęć założeń (preregistracja SHA-256), kontrola Matched 4D Placebo, testowanie ciągłe (e-process), 90.18% zgodności świec z pojedynczymi transakcjami (bar-vs-tick) oraz 23.26% trafień zysku (TP) wobec 36.99% progu wyjścia na zero (BE)."
dek: "Wznawiamy kronikę badawczą od wyniku, którego nie trzeba pudrować: sita kontrolne zadziałały zgodnie z planem, a kandydat H1 nie przekroczył progu opłacalności."
date: 2026-12-06 08:30:00 +0100
category: algo
eyebrow: "D-LOGIC Chronicle #10"
readingTime: 7
section_url: /chronicle/
section_label: Chronicle
cover_brand: "D-LOGIC CHRONICLE #10"
cover_title: "KANDYDAT H1 ODRZUCONY"
cover_subtitle: "FROZEN OOS / SHA-256 PREREG / 23.26% TP VS 36.99% BE"
cover_kind: evidence
---
<div class="article-status">
  <span class="primary">VERDICT: REJECTED (H1)</span>
  <span>CAUSALITY: 100%</span>
  <span>BAR-VS-TICK: 90.18%</span>
  <span>MODEL EDGE: FALSE</span>
  <span>LIVE: NOT AUTHORIZED</span>
</div>

<div class="kpi-strip" aria-label="Podsumowanie metryk zamrożonego OOS">
  <div class="kpi-tile"><small>Kauzalność</small><strong class="ok">100%</strong></div>
  <div class="kpi-tile"><small>Bar-vs-tick</small><strong class="ok">90.18%</strong></div>
  <div class="kpi-tile"><small>Wynik H1 (TP)</small><strong class="lock">23.26%</strong></div>
  <div class="kpi-tile"><small>Próg BE</small><strong>36.99%</strong></div>
</div>

<div class="tldr-box">
  <strong class="tldr-title">W 30 sekund</strong>
  <ul>
    <li>Po przerwie wracamy z pełnym sprawdzianem na zamrożonych danych poza próbą (OOS), czyli fragmencie historii ukrytym przed modelem aż do dnia testu.</li>
    <li>Wszystkie zabezpieczenia zadziałały: cyfrowe zapieczętowanie reguł (preregistracja SHA-256), 100% zgodności przyczynowej, dopasowana grupa kontrolna (Matched 4D Placebo), testowanie ciągłe (e-process) i 90.18% zgodności świec z pojedynczymi transakcjami (bar-vs-tick).</li>
    <li>Kandydat <strong>H1</strong> został <strong>odrzucony</strong>: trafił cel zysku w <strong>23.26%</strong> przypadków (TP) przy wymaganym progu wyjścia na zero <strong>36.99%</strong> (BE), co daje deficyt <strong>-13.73 p.p.</strong> Filtry ochronne ograniczały straty w trudnych momentach (pozytywna rola defensywna), bez dowodu na samodzielną przewagę zyskowną (alfa).</li>
  </ul>
</div>

## Dlaczego wracamy właśnie takim wpisem

Ostatnia publikacja w kronice ukazała się 14 sierpnia 2026 roku. Tamten etap zamknęły blokady bezpieczeństwa, ponieważ zebrane dowody okazały się niepełne. Po takiej pauzie w badaniach rynkowych często dzieją się dwie rzeczy: projekt cicho znika albo wraca po miesiącach z jednym ładnym wykresem wyciętym z historii.

Zasady D-LOGIC wykluczają ukrywanie porażek. Aby publiczne laboratorium miało jakąkolwiek wartość, wynik `REJECTED` (odrzucony) musi stać na pierwszej stronie na równi z wynikiem `PASS`. Poniżej rozkładamy na czynniki pierwsze cały sprawdzian kandydata H1 i pokazujemy, dlaczego zatrzymaliśmy go już na bramce kontrolnej.

## Liczby na stole (zanonimizowany raport metodologiczny)

Wszystkie dane w tabeli pochodzą z publicznej, zanonimizowanej warstwy raportu. Świadomie pomijamy definicje sygnałów wejściowych, parametry, nazwy instrumentów oraz szczegóły prywatnej infrastruktury.

| Element weryfikacji | Wynik / status | Interpretacja w ramach zasad twierdzeń |
|---|---|---|
| Przyczynowość toru obliczeń (pipeline) | **100%** | `CURRENT FACT`: pełna czystość czasowa, bez podglądania danych z przyszłości (look-ahead leakage) |
| Pieczęć założeń przed testem | **SHA-256** | `CURRENT FACT`: zamrożenie hipotezy i reguł oceny przed otwarciem danych poza próbą (OOS) |
| Grupa kontrolna (placebo) | **Matched 4D Placebo** | `CURRENT FACT`: porównanie kandydata z losowymi wyborami w identycznych czterech warunkach tła |
| Testowanie ciągłe | **e-process** | `CURRENT FACT`: kontrola fałszywych alarmów mimo wielokrotnego zaglądania do wyników |
| Zgodność symulacji bar-vs-tick | **90.18%** | `CURRENT FACT`: wysoka, jawnie zmierzona spójność świec z pojedynczymi transakcjami, choć poniżej 100% |
| Skuteczność kandydata H1 (TP) | **23.26%** | `REJECTED`: odsetek trafień zysku poniżej progu opłacalności |
| Próg wyjścia na zero (BE) | **36.99%** | Punkt równowagi dla tej relacji zysku do ryzyka (deficyt: **-13.73 p.p.**) |
| Filtry ochronne | **Pozytywna rola** | `CURRENT FACT` w wąskim zakresie: zmniejszały ekspozycję na ryzyko, bez samodzielnej przewagi (alfa) |

<figure>
<svg viewBox="0 0 1040 320" role="img" aria-labelledby="h1-oos-title h1-oos-desc" xmlns="http://www.w3.org/2000/svg">
  <title id="h1-oos-title">Kandydat H1 na zamrożonym OOS wobec progu break-even</title>
  <desc id="h1-oos-desc">Wykres słupkowy: kandydat H1 osiągnął 23.26 procent TP wobec 36.99 procent progu BE, co daje deficyt 13.73 punktu procentowego. Zgodność bar-vs-tick wyniosła 90.18 procent.</desc>
  <g font-family="-apple-system,Segoe UI,Roboto,sans-serif">
    <text x="36" y="42" font-size="15" font-weight="700" fill="var(--ink)">Skala 0% do 50%: wynik H1 (TP) vs wymagany próg break-even (BE)</text>
    <line x1="240" y1="64" x2="240" y2="178" stroke="var(--line)" stroke-width="2"/>
    <line x1="940" y1="64" x2="940" y2="178" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 6"/>

    <text x="224" y="102" text-anchor="end" font-size="14" fill="var(--ink)">Kandydat H1 (TP)</text>
    <rect x="240" y="80" width="700" height="32" rx="6" fill="var(--bg)" stroke="var(--line)" stroke-width="1"/>
    <rect x="240" y="80" width="326" height="32" rx="6" fill="var(--dn)"/>
    <text x="578" y="101" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="700" fill="var(--dn)">23.26% (-13.73 p.p.)</text>

    <text x="224" y="156" text-anchor="end" font-size="14" fill="var(--ink)">Próg BE</text>
    <rect x="240" y="134" width="700" height="32" rx="6" fill="var(--bg)" stroke="var(--line)" stroke-width="1"/>
    <rect x="240" y="134" width="518" height="32" rx="6" fill="var(--acc)"/>
    <text x="770" y="155" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="700" fill="var(--acc)">36.99%</text>

    <line x1="758" y1="66" x2="758" y2="176" stroke="var(--acc)" stroke-width="2" stroke-dasharray="5 5"/>

    <text x="36" y="232" font-size="15" font-weight="700" fill="var(--ink)">Skala 0% do 100%: zgodność rozliczeń bar-vs-tick</text>
    <text x="224" y="274" text-anchor="end" font-size="14" fill="var(--ink)">Bar vs tick</text>
    <rect x="240" y="252" width="700" height="30" rx="6" fill="var(--bg)" stroke="var(--line)" stroke-width="1"/>
    <rect x="240" y="252" width="631" height="30" rx="6" fill="var(--up)"/>
    <text x="883" y="272" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="700" fill="var(--up)">90.18%</text>
  </g>
</svg>
<figcaption>Porównanie wyniku kandydata H1 z progiem wyjścia na zero (góra) oraz zmierzona zgodność symulacji świecowej z pojedynczymi transakcjami bar-vs-tick (dół).</figcaption>
</figure>

## Cztery zapory przed oszukaniem samego siebie

Fałszywe odkrycia na rynkach rzadko biorą się ze złej woli. Najczęściej rodzą się z ludzkiego odruchu: badacz widzi wykres i po cichu dopasowuje pytanie do odpowiedzi, którą właśnie zobaczył. Przypomina to sprawdzanie wczorajszej prognozy pogody, gdy już wiemy, że padało, i dopisywanie po fakcie, dlaczego „od początku było wiadomo”.

Aby uciąć takie pokusy, przed otwarciem zamrożonego zbioru poza próbą (OOS) ustawiliśmy cztery zapory kontrolne:

1. Pełna czystość czasowa (100% kauzalności). W każdej sekundzie symulacji model może korzystać wyłącznie z danych, które naprawdę były już znane w tamtej chwili lub wcześniej. Sprawdzian kolejności czasu (audyt przyczynowości) odbył się przed liczeniem zysków.
2. Cyfrowa pieczęć założeń (preregistracja SHA-256). Dokładny przepis na kandydata H1, reguły filtrów oraz próg odrzucenia zamieniliśmy w kryptograficzny skrót SHA-256 jeszcze przed odczytaniem zamrożonego zbioru OOS. Taki zapis działa jak zaklejona i podstemplowana koperta: po jej otwarciu nikt nie może zmienić definicji sukcesu ani udawać, że celował w coś innego.
3. Dopasowana grupa kontrolna (Matched 4D Placebo). Zamiast porównywać strategię z pustą tablicą, zestawiliśmy ją z losowymi wejściami dobranymi w dokładnie tych samych czterech wymiarach warunków rynkowych. To jak sprawdzian nowych butów biegowych na tej samej bieżni, w tej samej pogodzie i przy tym samym nachyleniu, żeby odróżnić jakość buta od sprzyjającego wiatru.
4. Testowanie ciągłe bez psucia statystyki (sekwencyjny e-process). Zwykły test istotności (wartość p) zakłada, że zaglądasz do wyników dokładnie raz, na końcu eksperymentu. Kiedy sprawdzasz postępy co tydzień, rośnie ryzyko przypadkowego trafienia w szum. Sekwencyjny e-process pilnuje poprawności dowodu przy każdym kolejnym odczycie.

Równolegle sprawdziliśmy, czy uproszczona symulacja na słupkach cenowych (świecach) zgadza się z dokładną taśmą pojedynczych transakcji (bar-vs-tick). Zgodność wyniosła **90.18%**, co zostawia **9.82%** rozbieżności. Dlaczego to takie ważne? Jedna świeca pokazuje tylko najwyższą i najniższą cenę w danym przedziale czasu, ale ukrywa kolejność ruchów w środku. Jeśli nie wiesz, czy cena najpierw uderzyła w zlecenie obronne (stop loss), czy w cel zysku (TP), cieniutka przewaga na świecach potrafi wyparować po przejściu na rzeczywistą kolejność uderzeń.

<details class="lab-details">
  <summary>Notatka metodologiczna: czym w skrócie są Matched 4D Placebo i e-process?</summary>
  <div class="lab-details-body">
    <p><strong>Matched 4D Placebo</strong> tworzy grupę porównawczą o identycznym rozkładzie czterech wybranych cech tła (np. pory dnia czy zmienności). Dzięki temu testujemy realną umiejętność wyboru momentu przez kandydata ponad przypadek działający w zbliżonych warunkach.</p>
    <p><strong>e-process</strong> (martyngałowy proces testowania hipotez) zachowuje rzetelność statystyczną przy wielokrotnym sprawdzaniu wyników w trakcie trwania próby (anytime-valid inference), chroniąc badanie przed pompowaniem fałszywych odkryć.</p>
  </div>
</details>

## Werdykt dla H1: dlaczego 23.26% zamyka sprawę

Przy przyjętej relacji wielkości celu zysku (TP) do ryzyka i kosztów transakcji kandydat H1 musiał trafiać przynajmniej w **36.99%** przypadków, żeby wyjść na zero (próg BE, czyli break-even). Na zamrożonych danych poza próbą (OOS) osiągnął zaledwie **23.26%** trafień.

Brakuje dokładnie **-13.73 punktu procentowego**. Tu nie ma miejsca na przesuwanie okien czasowych ani szukanie wymówki w jednym trudniejszym tygodniu. Zgodnie z naszą [polityką publicznych twierdzeń]({{ '/public-claims/' | relative_url }}) stawiamy sprawę jasno: kandydat zostaje **ODRZUCONY** (`REJECTED`).

Próba „podregulowania” tego samego pomysłu po obejrzeniu wyników z zamrożonego OOS zniszczyłaby cały sens niezależnego sprawdzianu. W tym wariancie H1 trafia do archiwum.

## Co zadziałało: rola filtrów ochronnych i jej wyraźna granica

Obok porażki samego sygnału wejściowego test wykazał **pozytywną rolę filtrów ochronnych**. Gdy na rynku panowały niekorzystne warunki, filtry rzeczywiście ograniczały ekspozycję i trzymały kandydata z dala od gorszych fragmentów sesji.

W tym miejscu stawiamy jednak twardą granicę wnioskowania:

- Wolno powiedzieć, że filtry ochronne zadziałały jako użyteczny hamulec ryzyka w badanym układzie.
- Błędem byłoby uznanie, że wystarczy wyrzucić sygnał H1, zostawić same filtry i ogłosić gotową strategię. Parasol chroni przed deszczem i zmniejsza przemoczenie, ale od samego trzymania parasola pieniędzy w portfelu nie przybywa. Filtr ograniczający stratę słabego pomysłu automatycznie nie tworzy dodatniej przewagi netto (alfa).

## Dlaczego taki raport wzmacnia laboratorium

Marketingowiec schowałby taki wynik głęboko do szuflady. Inżynier i statystyk widzą w nim dokładnie ten mechanizm kontrolny, po który zbudowano cały warsztat badawczy:

```text
preregistration (SHA-256) : LOCKED BEFORE OOS
causality audit           : 100%
bar-vs-tick agreement     : 90.18%
candidate H1 on frozen OOS: 23.26% TP vs 36.99% BE -> REJECTED
protective filters        : POSITIVE DEFENSIVE ROLE (NO ALPHA CLAIM)
MODEL_EDGE_PROVEN         : false
LIVE_TRADING_APPROVED     : false
```

Każdy słaby kandydat zatrzymany twardo i bez dyskusji na zamrożonych danych poza próbą (OOS) oszczędza czas, budżet testowy i chroni zaufanie do przyszłych publikacji. Jeśli kiedyś w kronice pojawi się status inny niż `REJECTED` (odrzucony) albo `INCONCLUSIVE` (nierozstrzygnięty), czytelnik będzie mieć pewność, że projekt przeszedł przez sito, które naprawdę potrafi powiedzieć „stop”.

## Co dalej

Prace pozostają wyłącznie na etapie badawczym. Każda kolejna hipoteza wymaga osobnej pieczęci założeń (SHA-256), świeżego budżetu prób i identycznego prawa do porażki. Aktualny stan dowodów i granice naszych twierdzeń utrzymujemy na stronie [Stan projektu]({{ '/status/' | relative_url }}).

<section class="ip-boundary">
  <h2>Granica dowodu i prywatności</h2>
  <p>Niniejszy wpis ma charakter wyłącznie badawczy i edukacyjny. Wszystkie liczby pochodzą z publicznej, zanonimizowanej warstwy metodologicznej. Celowo pominięto prywatny kod, definicje sygnałów wejściowych, cele, wagi, progi, nazwy instrumentów, ścieżki lokalne oraz jakiekolwiek informacje operacyjne lub rachunkowe. Odrzucenie kandydata H1 potwierdza działanie procedury falsyfikacji i nie stanowi porady inwestycyjnej ani obietnicy przyszłych wyników.</p>
</section>
