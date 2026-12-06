---
title: "Ile naprawdę kosztuje twój trade. Implementation shortfall po ludzku"
description: "Prawdziwy koszt transakcji wykracza poza reklamowany spread: tworzy go luka realizacji (implementation shortfall), czyli różnica między ceną w chwili decyzji a faktyczną ceną wykonania zlecenia (fill). Jak rozłożyć koszt na spread, prowizję, wpływ na rynek i poślizg, jak przeprowadzić analizę kosztów transakcji (TCA) i dlaczego mediana opisuje typowy koszt lepiej niż średnia."
date: 2026-07-09 14:30:00 +0200
eyebrow: "Edukacja · koszty egzekucji"
category: edukacja
dek: "Broker pokazuje w cenniku różnicę między ceną kupna a sprzedaży (spread) jako główny koszt wejścia. W praktyce płacisz całą lukę realizacji (implementation shortfall): różnicę między kursem widocznym w chwili kliknięcia a faktyczną ceną zawarcia transakcji. Jak ją policzyć na własnym rachunku krok po kroku."
readingTime: 7
tags: [TCA, "koszty transakcyjne", "implementation shortfall", spread, egzekucja, slippage, Forex, quant]
---

> **W skrócie**
>
> - Różnica między ceną kupna a sprzedaży (spread) stanowi tylko pierwszą część wydatku. Cały realny rachunek wyznacza luka realizacji (implementation shortfall), czyli dystans między kursem z chwili podjęcia decyzji a faktyczną ceną zawarcia transakcji (fill).
> - Pełny koszt składa się z kilku warstw: połowy spreadu na wejściu i wyjściu, prowizji, wpływu własnego zlecenia na rynek (market impact), poślizgu cenowego (slippage) oraz opóźnienia czasowego (timing).
> - Analiza kosztów transakcji (Transaction Cost Analysis, TCA) porównuje faktyczną cenę wykonania z rynkową ceną odniesienia z momentu kliknięcia, a nie z tabelą opłat brokera.
> - Do oceny typowego kosztu służy mediana, a nie średnia arytmetyczna, ponieważ pojedyncze drogie zlecenia zawyżają średnią. Dokładny pomiar wymaga historii pojedynczych zmian cen kupna i sprzedaży (danych tickowych bid/ask).

**Teza w jednym zdaniu:** faktyczny koszt transakcji tworzy luka realizacji (implementation shortfall), czyli różnica między kursem z chwili decyzji a realną ceną wykonania zlecenia; aby ją poznać, musisz zmierzyć ją na własnych transakcjach względem ceny odniesienia, zamiast polegać na samym cenniku z platformy.

## Mit: „spread to twój koszt"

Otwierasz platformę, widzisz na parze walutowej EURUSD różnicę między ceną kupna a sprzedaży (spread) równą ułamkowi pipsa (najmniejszego standardowego kroku notowania kursu) i zakładasz, że tyle kosztuje wejście na rynek. Działa tu ten sam mechanizm co w reklamie linii lotniczych: bilet za 99 złotych wygląda świetnie na banerze, ale przy kasie dochodzi opłata za bagaż, wybór miejsca oraz płatność kartą i końcowy rachunek okazuje się wyraźnie wyższy.

Spread z tabeli opłat jest tylko pierwszą warstwą kosztu. Dochodzą do niego prowizja brokera, poślizg cenowy (slippage, gdy kurs ucieka między kliknięciem a zawarciem transakcji), opóźnienie przesyłu zlecenia (timing) oraz wpływ samego zlecenia na arkusz ofert (market impact). Dopiero suma tych składników daje prawdziwy koszt wykonania (egzekucji) i bez zmierzenia go na własnym koncie pozostaje zgadywanką.

## Luka realizacji (implementation shortfall) w praktyce

Termin luka realizacji (implementation shortfall) brzmi jak żargon z banku inwestycyjnego, ale opisuje bardzo prostą rzecz. Jest to różnica między ceną, jaką widziałeś na ekranie w sekundzie podejmowania decyzji, a ceną, po której broker faktycznie zawarł Twoją transakcję (czyli ceną wykonania, fill). Liczy się tu cały rozjazd między planem a rzeczywistością na rachunku, wyrażony w pipsach.

```
Cena decyzji  = środek rynku (mid) w chwili kliknięcia (kurs odniesienia)
Cena wykonania (fill) = kurs, po którym broker faktycznie zrealizował zlecenie
Luka realizacji (implementation shortfall) = |cena wykonania - cena decyzji|  [w pipsach]

Pełny obrót (round-trip, RT) = luka na wejściu + luka na wyjściu
```

Ta miara jest dokładniejsza niż sam spread, bo chwyta wszystkie warstwy naraz. Gdy wchodzisz w spokojny rynek zleceniem z limitem ceny (limit), faktyczny koszt bywa nawet niższy od standardowego spreadu. Gdy natomiast wysyłasz zlecenie natychmiastowe po cenie rynkowej (market) w trakcie gwałtownego skoku kursu po publikacji danych makroekonomicznych (news), luka realizacji potrafi wzrosnąć wielokrotnie powyżej cennikowej różnicy kupna i sprzedaży. Spread z reklamy opisuje cennik, a luka realizacji opisuje pieniądze, które realnie znikają z Twojego salda.

## Z czego składa się koszt

Koszt wykonania zlecenia warto rozbić na pojedyncze warstwy, ponieważ każda ma inną przyczynę i na każdą inaczej się wpływa:

```
Warstwa 1: połowa spreadu na każdą stronę transakcji
  Kupujesz po cenie sprzedających (ask), sprzedajesz po cenie kupujących (bid).
  W pełnym obrocie (round-trip) płacisz cały spread, po połowie przy wejściu i wyjściu.

Warstwa 2: prowizja i wpływ na rynek (market impact)
  Stała opłata brokera oraz przesunięcie ceny przez samo Twoje zlecenie,
  jeśli jego rozmiar wyczerpuje najbliższe oferty w arkuszu.

Warstwa 3: poślizg cenowy (slippage) i czas realizacji (timing)
  Kurs zdąża uciec między momentem decyzji a faktycznym wykonaniem (fillem).
  Ten koszt rośnie przy niskiej płynności, podczas danych makro oraz przy zleceniach rynkowych.
```

Luka realizacji sumuje wszystkie te składniki do jednej liczby. Z wykresu poniżej łatwo odczytać, dlaczego patrzenie na sam spread myli: pierwsza warstwa to często tylko ułamek całego słupka końcowego.

<figure>
<svg viewBox="0 0 640 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wykres schodkowy: koszt egzekucji narasta od połowy spreadu, przez prowizję i wpływ na rynek, po poślizg, a ostatni słupek to koszt całkowity">
  <title>Dekompozycja pełnego kosztu transakcji</title>
  <g font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">
    <text x="60" y="26" font-size="16" font-weight="600" fill="currentColor" opacity="0.85">Dekompozycja pełnego kosztu transakcji</text>

    <g stroke="currentColor" stroke-width="1" opacity="0.18">
      <line x1="60" y1="330" x2="620" y2="330"/>
      <line x1="60" y1="260" x2="620" y2="260"/>
      <line x1="60" y1="190" x2="620" y2="190"/>
      <line x1="60" y1="120" x2="620" y2="120"/>
      <line x1="60" y1="50" x2="620" y2="50"/>
    </g>

    <g stroke="currentColor" stroke-width="1.5" opacity="0.5">
      <line x1="60" y1="50" x2="60" y2="330"/>
      <line x1="60" y1="330" x2="620" y2="330"/>
    </g>

    <g font-size="12" fill="currentColor" opacity="0.6" text-anchor="end">
      <text x="52" y="334">0,0</text>
      <text x="52" y="264">0,5</text>
      <text x="52" y="194">1,0</text>
      <text x="52" y="124">1,5</text>
      <text x="52" y="54">2,0</text>
    </g>

    <text transform="translate(20 190) rotate(-90)" text-anchor="middle" font-size="12.5" fill="currentColor" opacity="0.6">koszt egzekucji (pip)</text>

    <g stroke="currentColor" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.35">
      <line x1="147" y1="274" x2="197" y2="274"/>
      <line x1="259" y1="232" x2="309" y2="232"/>
      <line x1="371" y1="190" x2="421" y2="190"/>
      <line x1="483" y1="106" x2="533" y2="106"/>
    </g>

    <rect x="85"  y="274" width="62" height="56"  fill="currentColor" opacity="0.30"/>
    <rect x="197" y="232" width="62" height="42"  fill="currentColor" opacity="0.45"/>
    <rect x="309" y="190" width="62" height="42"  fill="currentColor" opacity="0.62"/>
    <rect x="421" y="106" width="62" height="84"  fill="currentColor" opacity="0.80"/>
    <rect x="533" y="106" width="62" height="224" fill="#0b66c3"/>

    <g font-size="12.5" fill="currentColor" opacity="0.7" text-anchor="middle">
      <text x="116" y="266">0,4</text>
      <text x="228" y="224">0,3</text>
      <text x="340" y="182">0,3</text>
      <text x="452" y="98">0,6</text>
    </g>
    <text x="564" y="98" font-size="13" font-weight="600" text-anchor="middle" fill="currentColor" opacity="0.85">1,6 pip</text>

    <g font-size="13" fill="currentColor" opacity="0.75" text-anchor="middle">
      <text x="116" y="350">Połowa<tspan x="116" dy="16">spreadu</tspan></text>
      <text x="228" y="350">Prowizja</text>
      <text x="340" y="350">Wpływ na<tspan x="340" dy="16">rynek</tspan></text>
      <text x="452" y="350">Poślizg</text>
      <text x="564" y="350">Koszt<tspan x="564" dy="16">całkowity</tspan></text>
    </g>
  </g>
</svg>
<figcaption>Koszt wykonania transakcji narasta warstwami: od połowy spreadu (0,4 pip), przez prowizję (0,3 pip) i wpływ zlecenia na rynek (0,3 pip), aż po poślizg cenowy (0,6 pip). Ostatni słupek pokazuje sumę wszystkich warstw (1,6 pip), czyli pełną lukę realizacji (implementation shortfall).</figcaption>
</figure>

## Jak liczy się analizę kosztów transakcji (TCA)

Analiza kosztów transakcji (Transaction Cost Analysis, TCA) to przyjęty na rynku finansowym sposób sprawdzania realnej ceny wykonania zleceń. Jej zasada jest prosta: stawiasz obok siebie faktyczną cenę zawarcia transakcji oraz cenę odniesienia z chwili podjęcia decyzji i mierzysz, ile pipsów uciekło po drodze.

Jako punkt odniesienia przyjmuje się zwykle środek rynku (mid), czyli średnią między najwyższą ofertą kupna (bid) a najniższą ofertą sprzedaży (ask) w sekundzie zlecenia. Gdy nie dysponujesz tak dokładnymi danymi, w pierwszym przybliżeniu możesz użyć środka jednominutowej świecy (baru M1), czyli wartości `(High + Low) / 2` z minuty wejścia. Następnie powtarzasz to samo dla zamknięcia pozycji, a suma obu różnic daje koszt całego obrotu (round-trip) w pipsach.

Właśnie takie zestawienie zalecają standardy instytucjonalne: porównuj swoje realne wykonania z ceną rynku w sekundzie decyzji, zamiast kierować się tabelką opłat z reklamy. Reszta rachunku to proste odejmowanie na historii własnych zleceń.

## Czemu mediana jest odporniejsza od średniej

Kiedy zbierzesz koszty z kilkudziesięciu transakcji, pierwszym odruchem jest wyliczenie średniej arytmetycznej. W danych o egzekucji zleceń taki nawyk systematycznie zafałszowuje wynik.

Działa tu dokładnie ta sama pułapka co przy średnim czasie dojazdu do pracy. Jeśli dziewięć razy jedziesz 20 minut, a dziesiątego dnia stoisz dwie godziny przez wypadek na autostradzie, średnia skacze w górę i przestaje opisywać Twój zwykły poranek. Rozkład kosztów wykonania ma długi prawy ogon: większość zleceń wchodzi po spokojnej cenie, ale pojedyncze transakcje w gwałtownej minucie potrafią kosztować wielokrotność normy. Kilka takich ekstremów ciągnie średnią w górę i psuje obraz typowego zlecenia.

Mediana wybiera wartość środkową z uporządkowanej listy, więc nawet jeden koszt dziesięć razy większy od reszty niemal jej nie przesuwa. Dlatego typowy wydatek na wejście i wyjście najlepiej opisywać medianą: mówi ona uczciwie, ile płacisz w normalnych warunkach, a nie ile wychodzi na całym rachunku po doliczeniu kilku skrajnych wstrząsów. Same skrajne wpadki mierzy się osobno, na przykład za pomocą górnego progu rozkładu (95. percentyla, czyli poziomu, poniżej którego mieści się 95% transakcji), zamiast chować je w jednej średniej.

## Dlaczego dokładny pomiar TCA wymaga danych tickowych

Użycie środka minutowej świecy `(High + Low) / 2` jako ceny odniesienia stanowi jedynie przybliżenie (proxy), a nie dokładny zapis stanu arkusza. Pokazuje środek wahań z całych sześćdziesięciu sekund, zamiast prawdziwego środka między ofertą kupna i sprzedaży (bid/ask) z milisekundy kliknięcia. W spokojnych minutach takie przybliżenie bywa blisko prawdy, natomiast podczas gwałtownych ruchów rozpiętość jednej minuty potrafi być ogromna i sztucznie zawyża prawy ogon pomiaru.

Precyzyjna analiza kosztów transakcji (TCA) wymaga historii pojedynczych zmian kwotowań kupna i sprzedaży (danych tickowych bid/ask, dostępnych na przykład u wyspecjalizowanych dostawców historii rynku) oraz liczenia luki realizacji względem prawdziwego środka rynku (mid) w ułamku sekundy zlecenia. W ten sposób prowadzą badania prace naukowe o szczegółowej mechanice rynku walutowego (mikrostrukturze FX). Do opanowania samej metody w zupełności wystarczy przybliżenie ze świecy minutowej, o ile pamiętasz o jego ograniczeniach i patrzysz na medianę zamiast na średnią.

Równie istotna jest wielkość próby. Kilka pojedynczych obserwacji na jednej parze walutowej daje jedynie anegdotę, z której nie wolno wyciągać twardych wniosków o jakości brokera. Wiarygodne statystyki wymagają co najmniej kilkudziesięciu, a najlepiej kilkuset zrealizowanych transakcji na tym samym instrumencie.

## Jak policzyć to u siebie

Całą procedurę można przeprowadzić w arkuszu kalkulacyjnym na własnej historii konta. Wystarczy pięć kroków:

```
1. Wyeksportuj historię swoich zrealizowanych zleceń (filli) z platformy: dokładną cenę i czas.
2. Do każdego zlecenia dopisz cenę odniesienia z chwili decyzji
   (dokładny środek bid/ask z ticku albo przybliżenie (High + Low) / 2 ze świecy M1).
3. Policz bezwzględną różnicę w pipsach: |cena wykonania - cena odniesienia|.
4. Zsumuj wynik wejścia i wyjścia, żeby otrzymać koszt pełnego obrotu (round-trip).
5. Jako typowy koszt przyjmij medianę z zestawu, a skrajne odczyty (np. 95. percentyl) badaj osobno.
```

Otrzymane wyniki będą zależeć od Twojego brokera, wybranych par walutowych oraz godzin handlu, dlatego nie warto porównywać ich bezpośrednio z reklamami ani z wynikami innych osób. Własny pomiar pozwala oddzielić koszt samego wykonania zleceń od jakości strategii i zobaczyć dokładnie, ile pieniędzy znika w trakcie samego przejścia przez rynek.

## Co przeczytać

Opisana metoda należy do powszechnego standardu instytucjonalnego na rynku walutowym. Dwa publiczne źródła dobrze porządkują ten temat:

- FX Global Code, czyli międzynarodowy kodeks dobrych praktyk rynku walutowego. Wyjaśnia, jak wyznaczać uczciwą cenę odniesienia oraz jak oceniać jakość wykonania zleceń niezależnie od marketingowych tabel opłat.
- Materiały LMAX FX TCA o analizie kosztów transakcji na rynku walutowym (FX). Pokazują krok po kroku podział kosztu na spread, poślizg cenowy (slippage) oraz czas realizacji (timing) względem ceny z momentu decyzji.

Ten materiał ma charakter wyłącznie edukacyjny i przedstawia metodę pomiaru realnych kosztów wykonania zleceń (implementation shortfall); nie stanowi porady inwestycyjnej ani obietnicy zysku. Służy wyłącznie do samodzielnego sprawdzenia, gdzie faktycznie uciekają koszty przy zawieraniu transakcji.

OBSERVE_ONLY · MANUAL_DECISION_ONLY · NO_AUTO_TRADING
