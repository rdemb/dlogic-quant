---
layout: labpost
title: "Wracamy z wynikiem negatywnym. Kandydat H1 odrzucony na zamrożonym OOS"
description: "Po przerwie publikacyjnej przedstawiamy pierwszą pełną falsyfikację kandydata H1 na zamrożonym zbiorze OOS: 100% kauzalny pipeline, preregistracja SHA-256, Matched 4D Placebo, e-process, 90.18% zgodności bar-vs-tick i wynik 23.26% TP wobec 36.99% progu BE."
dek: "Najuczciwszy sposób na wznowienie publicznej kroniki badawczej prowadzi przez wynik, którego nie trzeba upiększać: metodologia zadziałała zgodnie z planem, a kandydat H1 nie przekroczył progu rentowności."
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
    <li>Po przerwie publikacyjnej wznawiamy D-LOGIC Chronicle wynikiem falsyfikacji na zamrożonym zbiorze poza próbą (OOS).</li>
    <li>Preregistracja SHA-256, 100% kauzalność, kontrola Matched 4D Placebo, sekwencyjny e-process oraz zgodność bar-vs-tick (90.18%) przeszły kontrolę metodologiczną.</li>
    <li>Pierwszy kandydat (<strong>H1</strong>) został <strong>odrzucony</strong>: osiągnął <strong>23.26% TP</strong> wobec progu <strong>36.99% BE</strong> (deficyt -13.73 p.p.). Filtry ochronne potwierdziły pozytywną rolę defensywną, bez roszczenia alfy.</li>
  </ul>
</div>

## Dlaczego wracamy właśnie takim wpisem

Ostatnia publikacja w kronice ukazała się 14 sierpnia 2026 roku. Zakończyliśmy tamten etap blokadami, które zatrzymały dalsze działania z powodu niepełnych dowodów. W świecie badań ilościowych cisza po takim komunikacie często kończy się jednym z dwóch scenariuszy: projekt znika albo wraca z wyselekcjonowanym wykresem zysku.

Manifest D-LOGIC wyklucza drugi scenariusz. Jeśli laboratorium ma mieć wartość poznawczą, **wynik `REJECTED` musi zajmować na stronie głównej dokładnie takie samo miejsce jak wynik `PASS`**. Ten wpis dokumentuje, jak wyglądał pełny cykl falsyfikacji kandydata H1 oraz co z niego wynika dla statusu projektu.

## Liczby na stole (zanonimizowany raport metodologiczny)

Wszystkie wartości poniżej pochodzą z publicznej, zanonimizowanej warstwy metodologicznej. Pomijamy definicje cech, konkretne parametry, nazwy instrumentów, progi oraz szczegóły prywatnej infrastruktury.

| Element weryfikacji | Wynik / status | Interpretacja w ramach zasad twierdzeń |
|---|---|---|
| Kauzalność pipeline'u | **100%** | `CURRENT FACT`: brak przecieku przyszłej informacji (look-ahead) w sprawdzanym torze |
| Preregistracja przed odczytem | **SHA-256** | `CURRENT FACT`: zamrożenie hipotezy i reguł oceny przed otwarciem OOS |
| Kontrola pozorna (placebo) | **Matched 4D Placebo** | `CURRENT FACT`: porównanie względem dopasowanego rozkładu kontrolnego |
| Testowanie sekwencyjne | **e-process** | `CURRENT FACT`: ciągła kontrola błędu I rodzaju bez psucia progu przez podglądanie |
| Zgodność symulacji bar-vs-tick | **90.18%** | `CURRENT FACT`: wysoka, jawnie zmierzona spójność rozliczeń, ale nie 100% |
| Skuteczność kandydata H1 (TP) | **23.26%** | `REJECTED`: wynik poniżej wymaganego progu rentowności |
| Wymagany próg break-even (BE) | **36.99%** | Punkt odniesienia dla tej geometrii wypłaty (deficyt: **-13.73 p.p.**) |
| Filtry ochronne | **Pozytywna rola** | `CURRENT FACT` w ograniczonym zakresie: redukcja ekspozycji, brak samodzielnej alfy |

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
<figcaption>Porównanie wyniku H1 z progiem break-even (góra) oraz zmierzona zgodność symulacji bar-vs-tick (dół).</figcaption>
</figure>

## Jak zabezpieczyliśmy eksperyment przed autooszustwem

Większość fałszywych przewag w badaniach rynkowych nie powstaje przez złą wolę. Powstaje wtedy, gdy badacz ogląda wynik i niepostrzeżenie dopasowuje definicję pytania do tego, co już zobaczył. Dlatego protokół przed otwarciem zamrożonego OOS opierał się na czterech barierach:

1. **100% kauzalność.** Każda informacja używana w chwili decyzji musi być dostępna w tym samym lub wcześniejszym momencie czasu. Audyt przyczynowości poprzedza ocenę wyniku.
2. **Preregistracja SHA-256.** Specyfikacja kandydata H1, reguły filtrów i kryterium odrzucenia zostały zamrożone kryptograficznym skrótem przed odczytem OOS. Po otwarciu zbioru nie wolno zmienić progu ani dopisać nowej hipotezy jako rzekomo pierwotnej.
3. **Matched 4D Placebo.** Zamiast porównywać sygnał wyłącznie z pustym zerem, sprawdzaliśmy go wobec dopasowanej grupy kontrolnej w czterech wymiarach. Dzięki temu łatwiej odróżnić rzeczywistą selekcję od efektu samej pory, zmienności czy geometrii zlecenia.
4. **Sekwencyjny `e-process`.** Klasyczne wartości `p` zakładają z góry ustalony moment zatrzymania testu. Aparat e-procesów pozwala kontrolować dowód w sposób odporny na wielokrotne sprawdzanie bez pompowania fałszywych alarmów.

Dodatkowo zestawiliśmy symulację opartą na świecach z rozliczeniem na danych tickowych. **Zgodność `bar-vs-tick` wyniosła 90.18%.** Pozostałe **9.82% rozbieżności** traktujemy jako jawne ostrzeżenie: cienki, pozorny zysk na świecach potrafi zniknąć przy samej kolejności uderzeń w poziomy wewnątrz bara.

<details class="lab-details">
  <summary>Notatka metodologiczna: czym w skrócie są Matched 4D Placebo i e-process?</summary>
  <div class="lab-details-body">
    <p><strong>Matched 4D Placebo</strong> buduje próbę kontrolną o tych samych podstawowych własnościach kontekstowych w czterech wybranych wymiarach, tak aby testować rzeczywistą zdolność selekcji kandydata ponad losowy dobór w zbliżonym reżimie.</p>
    <p><strong>e-process</strong> (martingale'owy proces testowania hipotez) zachowuje poprawność statystyczną przy sekwencyjnym monitorowaniu wyników (anytime-valid inference), ograniczając błąd fałszywego odkrycia podczas kolejnych odczytów.</p>
  </div>
</details>

## Werdykt dla H1: dlaczego 23.26% kończy temat

Dla kandydata H1 wymagany próg break-even wynosił **36.99%**. Na zamrożonym OOS zrealizowany odsetek trafień TP sięgnął **23.26%**.

Różnica wynosi **-13.73 punktu procentowego**. Tu nie ma pola na retoryczne ratowanie wyniku, przesuwanie okna ani szukanie „jednego złego tygodnia”. Zgodnie z naszą [polityką publicznych twierdzeń]({{ '/public-claims/' | relative_url }}) używamy najprostszego właściwego słowa: **ODRZUCIŁEM**.

W praktyce oznacza to koniec dla H1 w tej postaci. Próba „podkręcenia” tego samego kandydata po obejrzeniu zamrożonego OOS zmieniłaby test niezależny w dopasowanie do historii.

## Co zadziałało: rola filtrów ochronnych (i jej granica)

Poza samym odrzuceniem H1 analiza wskazała **pozytywną rolę filtrów ochronnych**, które ograniczały udział w niekorzystnych stanach.

Trzymamy się tu rygorystycznej granicy wnioskowania:

- **Wolno powiedzieć:** filtry ochronne pełniły użyteczną funkcję defensywną i stanowiły realny hamulec ryzyka w badanym reżimie.
- **Nie wolno powiedzieć:** „wystarczy zostawić filtry i mamy działającą strategię”. Filtr, który ogranicza stratę słabego sygnału, **nie zamienia go automatycznie w dodatnią przewagę netto**.

## Dlaczego taki wynik wzmacnia laboratorium

Z perspektywy marketingu taki raport wygląda źle. Z perspektywy inżynierii i statystyki stanowi dokładnie ten efekt, po który zbudowano cały aparat kontrolny:

```text
preregistration (SHA-256) : LOCKED BEFORE OOS
causality audit           : 100%
bar-vs-tick agreement     : 90.18%
candidate H1 on frozen OOS: 23.26% TP vs 36.99% BE -> REJECTED
protective filters        : POSITIVE DEFENSIVE ROLE (NO ALPHA CLAIM)
MODEL_EDGE_PROVEN         : false
LIVE_TRADING_APPROVED     : false
```

Każdy słaby kandydat odrzucony wcześnie, twardo i bez dyskusji na zamrożonym OOS oszczędza czas, kapitał badawczy i zaufanie do przyszłych wyników. Jeśli kiedyś w kronice pojawi się status inny niż `REJECTED` lub `INCONCLUSIVE`, czytelnik będzie wiedział, że przeszedł przez sito, które naprawdę zatrzymuje.

## Co dalej

Kolejne prace pozostają w warstwie badawczej: nowe hipotezy wymagają osobnej preregistracji SHA-256, świeżego budżetu prób oraz takiego samego prawa do porażki. Aktualne granice twierdzeń utrzymujemy na stronie [Stan projektu]({{ '/status/' | relative_url }}).

<section class="ip-boundary">
  <h2>Granica dowodu i prywatności</h2>
  <p>Niniejszy wpis ma charakter wyłącznie badawczy i edukacyjny. Wszystkie liczby pochodzą z publicznej, zanonimizowanej warstwy metodologicznej. Celowo pominięto prywatny kod, definicje cech, targety, wagi, progi, nazwy instrumentów, ścieżki lokalne oraz jakiekolwiek informacje operacyjne lub rachunkowe. Odrzucenie kandydata H1 potwierdza działanie procedury falsyfikacji i nie stanowi porady inwestycyjnej ani obietnicy przyszłych wyników.</p>
</section>
