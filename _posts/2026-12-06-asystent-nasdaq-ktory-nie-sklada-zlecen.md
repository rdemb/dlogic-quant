---
layout: labpost
title: "Jak zbudowałem asystenta do kontraktów na Nasdaq, który nie składa zleceń (i dlaczego czasem blokuje mi kliknięcie)"
description: "Architektura półautomatycznego asystenta tylko do odczytu dla kontraktów futures na Nasdaq: sześć warstw kontekstu rynkowego, osobny silnik twardych bezpieczników oraz wnioski po odrzuceniu kandydata H1 w Chronicle #10."
dek: "Zamiast budować bota klikającego za mnie po każdym zielonym backteście, zbudowałem system doradczy tylko do odczytu. Jego podstawowym zadaniem jest powiedzieć stop, zanim emocje i zmienność zepsują cały tydzień."
date: 2026-12-06 10:00:00 +0100
category: algo
eyebrow: "D-LOGIC Architecture #02"
section_url: /chronicle/
section_label: Chronicle
readingTime: 9
tags: [semi-algo, nasdaq, architektura, ryzyko, oos, bezpieczenstwo]
---
<div class="article-status">
  <span class="primary">TRYB: TYLKO DO ODCZYTU (READ-ONLY)</span>
  <span>SEMI-ALGO</span>
  <span>ZERO AUTO-TRADINGU</span>
  <span>PRZYCZYNOWOŚĆ: 100%</span>
</div>

<div class="tldr-box">
  <strong class="tldr-title">W 30 sekund</strong>
  <ul>
    <li>Mój asystent do kontraktów terminowych na Nasdaq (futures) działa wyłącznie w trybie tylko do odczytu (read-only): ocenia rynek, sprawdza bezpieczniki ryzyka i nigdy sam nie wysyła żadnego zlecenia.</li>
    <li>Układ składa się z sześciu warstw kontekstu rynkowego (od kalendarza makro i stóp procentowych po przepływ zleceń) oraz z osobnego silnika twardych bezpieczników pod spodem.</li>
    <li>Test na zamrożonych danych spoza próby (OOS) opisany w <a href="{{ '/2026/12/06/falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony/' | relative_url }}">Chronicle #10</a> odrzucił pierwszego kandydata sygnałowego (23.26% trafień przy progu 36.99%), ale potwierdził obronną wartość bezpieczników.</li>
  </ul>
</div>

## Dlaczego program tylko do odczytu wygrywa z automatycznym klikaczem

Większość osób wyobraża sobie algorytmiczny trading jako program, który siedzi przed ekranem, znajduje okazję i bez mrugnięcia okiem klika za człowieka. Przez długi czas też tak myślałem. Problem polega na tym, że zanim automat dostanie prawo do wysyłania zleceń prawdziwymi pieniędzmi, musi udowodnić trzy rzeczy naraz: że dane nie podglądają przyszłości, że przewaga przetrwa po odjęciu kosztów oraz że awaria nie wyzeruje konta w dziesięć sekund.

Zamiast udawać, że taki dowód już mamy, podzieliłem pracę na dwie role opisaną w manifeście [półautomatu przed autonomią (Semi-algo first)]({{ '/2026/08/13/semi-algo-first-autonomia-dopiero-po-dowodzie/' | relative_url }}):

1. **Człowiek odpowiada za samą decyzję o wejściu w transakcję i ponosi za nią pełną odpowiedzialność.**
2. **Asystent pilnuje kontekstu, liczy koszty i podnosi czerwony szlaban wtedy, gdy warunki na rynku robią się przeciwne matematyce.**

Taki podział ma jedną ogromną zaletę: system niczego nie ukrywa. Jeśli program mówi, że w danych jest chaos albo za trzy minuty wychodzą ważne dane o inflacji w USA, nie walczy o kliknięcia na siłę. Przypomina pilota na liście kontrolnej przed startem: nie przejmuje sterów, ale potrafi odmówić zgody na start w burzy.

## Sześć warstw kontekstu rynkowego (zanim zapadnie jakakolwiek decyzja)

Kontrakty terminowe na indeks technologiczny Nasdaq rzadko poruszają się w próżni. Gdy patrzy się wyłącznie na jeden wykres pięciominutowy, łatwo pomylić przypadkowe szarpnięcie z trwałym ruchem. Dlatego asystent zbiera sygnały wyłącznie z informacji już znanych w danej sekundzie i układa je w sześć czytelnych warstw:

1. **Makroekonomia i kalendarz USA.** System śledzi zaplanowane publikacje o inflacji (`CPI`, `PCE`), rynku pracy (`NFP`), decyzje banku centralnego (`FOMC`) oraz aukcje amerykańskich obligacji skarbowych. Wokół największych odczytów włącza sztywne okna wyciszenia, bo wtedy spread potrafi się rozjechać wielokrotnie ponad normę.
2. **Stopy procentowe, dolar i zmienność.** Wyższe rentowności amerykańskich obligacji skarbowych oraz silniejszy dolar często dociskają wyceny spółek technologicznych. Do tego dochodzą indeksy strachu i zmienności oraz bieżąca amplituda wahań, która mówi, czy rynek porusza się spokojnym krokiem, czy wpada w skoki po kilkadziesiąt punktów na minutę.
3. **Silnik indeksu (szerokość ruchu).** Sam indeks Nasdaq mocno zależy od garstki największych spółek technologicznych oraz producentów półprzewodników. Asystent sprawdza, czy ruch ciągnie cały koszyk liderów naraz, czy tylko jedna spółka z nagłówka prasowego, podczas gdy reszta stoi w miejscu.
4. **Kontekst międzyrynkowy.** Porównujemy relatywną siłę Nasdaq z szerszym rynkiem akcji (S&P 500), kondycją małych spółek oraz rynkiem ropy naftowej. Kiedy indeks technologiczny rośnie samotnie bez potwierdzenia szerszego rynku albo wbrew nagłemu skokowi ropy, ryzyko fałszywego wybicia rośnie.
5. **Geopolityka i ryzyko nagłówkowe.** Niezapowiedziane cła, sankcje lub ostre wypowiedzi polityczne potrafią w sekundę przełączyć cały rynek w tryb ucieczki od ryzyka (`risk-off`) albo nagłego powrotu apetytu na ryzyko (`risk-on`). Asystent oznacza podwyższoną wrażliwość na nagłówki, żeby traktować taki dzień jako środowisko wysokiego ryzyka, a nie zwykłą sesję.
6. **Przepływ zleceń i struktura sesji.** Na samym końcu patrzymy na mechanikę danej sesji: gdzie cena stoi względem strefy wartości, średniej ważonej wolumenem (`VWAP`), krótkoterminowych poziomów wynikających z rynku opcji oraz jak w rejonach zwrotnych reagują agresywni kupujący i sprzedający.

Sam obraz z tych sześciu warstw daje wyłącznie mapę pogody. Pod spodem działa jednak zupełnie oddzielny układ: w 100% przyczynowy silnik twardych bezpieczników ryzyka, którego zadaniem nie jest szukanie okazji, tylko zatrzymanie gracza przed głupim błędem.

<figure>
<svg viewBox="0 0 1040 360" role="img" aria-labelledby="nasdaq-arch-title nasdaq-arch-desc" xmlns="http://www.w3.org/2000/svg">
  <title id="nasdaq-arch-title">Schemat przepływu decyzji w asystencie tylko do odczytu dla Nasdaq</title>
  <desc id="nasdaq-arch-desc">Od danych przyczynowych (100% bez podglądania przyszłości), przez sześć warstw kontekstu rynkowego i osobny silnik twardych bezpieczników ryzyka, aż po werdykt: dozwolona obserwacja albo blokada kliknięcia, zawsze bez wysyłania zleceń.</desc>
  <rect x="8" y="8" width="1024" height="344" rx="16" fill="var(--surface)" stroke="var(--line)" stroke-width="1.2"/>

  <g font-family="Inter,-apple-system,Segoe UI,sans-serif">
    <rect x="28" y="42" width="175" height="276" rx="12" fill="var(--recessed)" stroke="var(--acc)" stroke-width="1.5"/>
    <text x="44" y="72" font-size="11" font-weight="700" fill="var(--acc)" letter-spacing="0.8">1. DANE WEJŚCIOWE</text>
    <text x="44" y="102" font-size="14" font-weight="700" fill="var(--ink)">100% przyczynowe</text>
    <text x="44" y="124" font-size="12" fill="var(--mut)">Zero informacji z przyszłości</text>
    <text x="44" y="142" font-size="12" fill="var(--mut)">(look-ahead = 0%)</text>
    <line x1="44" y1="164" x2="187" y2="164" stroke="var(--line)" stroke-width="1"/>
    <text x="44" y="190" font-size="12" fill="var(--ink2)">Zgodność świec z tickiem</text>
    <text x="44" y="212" font-size="15" font-weight="700" fill="var(--up)">90.18%</text>
    <text x="44" y="232" font-size="11" fill="var(--mut)">(9.82% jawnego ryzyka)</text>
    <text x="44" y="286" font-size="11" font-weight="700" fill="var(--mut)">TRYB: READ-ONLY</text>

    <path d="M206 180 H236 M228 173 L236 180 L228 187" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>

    <rect x="240" y="42" width="278" height="276" rx="12" fill="var(--recessed)" stroke="var(--line-strong)" stroke-width="1.2"/>
    <text x="256" y="72" font-size="11" font-weight="700" fill="var(--acc)" letter-spacing="0.8">2. SZEŚĆ WARSTW KONTEKSTU</text>
    <text x="256" y="104" font-size="12.5" font-weight="600" fill="var(--ink)">1. Makro i kalendarz USA (CPI, FOMC)</text>
    <text x="256" y="136" font-size="12.5" font-weight="600" fill="var(--ink)">2. Stopy procentowe, dolar i zmienność</text>
    <text x="256" y="168" font-size="12.5" font-weight="600" fill="var(--ink)">3. Silnik indeksu (giganci tech i chipy)</text>
    <text x="256" y="200" font-size="12.5" font-weight="600" fill="var(--ink)">4. Kontekst międzyrynkowy (S&amp;P, ropa)</text>
    <text x="256" y="232" font-size="12.5" font-weight="600" fill="var(--ink)">5. Geopolityka i nastrój (risk-on/off)</text>
    <text x="256" y="264" font-size="12.5" font-weight="600" fill="var(--ink)">6. Przepływ zleceń, VWAP i opcje</text>
    <text x="256" y="298" font-size="11" fill="var(--mut)">Wyłącznie mapa sytuacji, zero rozkazów kliknięcia</text>

    <path d="M522 180 H552 M544 173 L552 180 L544 187" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>

    <rect x="556" y="42" width="232" height="276" rx="12" fill="var(--recessed)" stroke="var(--warn)" stroke-width="1.5"/>
    <text x="572" y="72" font-size="11" font-weight="700" fill="var(--warn)" letter-spacing="0.8">3. TWARDE BEZPIECZNIKI</text>
    <text x="572" y="102" font-size="14" font-weight="700" fill="var(--ink)">Niezależny strażnik ryzyka</text>
    <text x="572" y="136" font-size="12.5" fill="var(--ink2)">Okno czasowe sesji</text>
    <text x="572" y="164" font-size="12.5" fill="var(--ink2)">Wyciszenie przed danymi makro</text>
    <text x="572" y="192" font-size="12.5" fill="var(--ink2)">Skokowa zmienność i rozjazd spreadu</text>
    <text x="572" y="220" font-size="12.5" fill="var(--ink2)">Dzienny limit strat i liczba prób</text>
    <line x1="572" y1="244" x2="772" y2="244" stroke="var(--line)" stroke-width="1"/>
    <text x="572" y="270" font-size="12" font-weight="600" fill="var(--warn)">Zasada: jeden naruszony warunek</text>
    <text x="572" y="288" font-size="12" font-weight="600" fill="var(--warn)">wystarcza, by podnieść blokadę.</text>

    <path d="M792 124 H822 M814 117 L822 124 L814 131" fill="none" stroke="var(--up)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M792 246 H822 M814 239 L822 246 L814 253" fill="none" stroke="var(--dn)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>

    <rect x="826" y="42" width="186" height="128" rx="12" fill="var(--surface)" stroke="var(--up)" stroke-width="1.6"/>
    <text x="840" y="68" font-size="10.5" font-weight="700" fill="var(--up)" letter-spacing="0.7">WSZYSTKIE BRAMKI CZYSTE</text>
    <text x="840" y="96" font-size="14" font-weight="700" fill="var(--ink)">Dozwolona obserwacja</text>
    <text x="840" y="120" font-size="11.5" fill="var(--mut)">Decyzję podejmuje człowiek.</text>
    <text x="840" y="138" font-size="11.5" fill="var(--mut)">Asystent nic nie wysyła.</text>

    <rect x="826" y="190" width="186" height="128" rx="12" fill="var(--surface)" stroke="var(--dn)" stroke-width="1.8"/>
    <text x="840" y="216" font-size="10.5" font-weight="700" fill="var(--dn)" letter-spacing="0.7">NARUSZONY BEZPIECZNIK</text>
    <text x="840" y="244" font-size="14" font-weight="700" fill="var(--dn)">Blokada kliknięcia</text>
    <text x="840" y="268" font-size="11.5" fill="var(--mut)">Czerwone światło chroni bufor</text>
    <text x="840" y="286" font-size="11.5" fill="var(--mut)">przed stratą w złych warunkach.</text>
  </g>
</svg>
<figcaption>Architektura przepływu decyzji: sześć warstw kontekstu opisuje rynek, a osobny silnik twardych bezpieczników zatrzymuje grę przed naruszeniem limitów czasu, kosztów lub strat.</figcaption>
</figure>

## Cztery twarde bezpieczniki, które najczęściej ratują tydzień

Większość bolesnych strat na kontraktach na Nasdaq nie bierze się z jednej pomyłki o kilka punktów. Bierze się z próby handlu w chwili, gdy zasady gry uległy gwałtownej zmianie, albo z chęci natychmiastowego odegrania się po porannej wpadce. Dlatego pod sześcioma warstwami kontekstu działają cztery twarde bezpieczniki:

- **Okno czasowe sesji.** Poza głównymi godzinami płynności ruchy potrafią być przypadkowe, a koszty poślizgu cenowego (`slippage`) rosną. Bezpiecznik gasi zielone światło, gdy rynek jest zbyt płytki albo sesja zbliża się do rozliczenia.
- **Publikacje danych makroekonomicznych.** W minutach wokół `CPI`, `NFP` lub wystąpień banku centralnego wykres zamienia się w loterię na milisekundy. Zamiast zgadywać kierunek, asystent zamyka okno decyzyjne.
- **Skokowa zmienność i rozjazd kosztów.** Gdy jedna świeca zaczyna mieć amplitudę większą niż normalny dzienny zasięg, stałe zlecenie obronne (`stop loss`) staje się fikcją, bo rynek przeskakuje je z poślizgiem.
- **Dzienny limit strat i limit prób.** Najprostszy ludzki błąd po dwóch stratach z rzędu to podniesienie stawki albo szukanie kolejnego wejścia „żeby wrócić na zero przed końcem dnia”. Zabezpieczenie wyłącza rekomendację obserwacji po przekroczeniu dziennego progu straty albo liczby prób, zanim pęknie bufor całego miesiąca.

W praktyce najwięcej spokoju daje sytuacja, w której przed ekranem pojawia się jasna blokada i komunikat powodu. Człowiek pod presją sesji zawsze znajdzie wytłumaczenie, żeby jeszcze raz kliknąć. Dobrze napisany bezpiecznik nie dyskutuje.

## Co naprawdę pokazało sprawdzenie na zamrożonych danych (Chronicle #10)

Ładny projekt architektury łatwo sprzedać samemu sobie na papierze. Prawdziwym sprawdzianem było dopiero przejście przez pełną falsyfikację opisaną w [D-LOGIC Chronicle #10]({{ '/2026/12/06/falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony/' | relative_url }}) i na stronie [Mapa prawdy]({{ '/status/' | relative_url }}):

| Co zmierzono | Wynik | Co to oznacza dla asystenta |
|---|---|---|
| Test przyczynowości | **100%** | Dane wejściowe w badanym torze nie korzystały z żadnej informacji z przyszłości (`look-ahead = 0%`). |
| Zgodność świec z pojedynczymi transakcjami (`bar-vs-tick`) | **90.18%** | Wysoka zgodność, z jawnym marginesem `9.82%` ryzyka ukrytego wewnątrz świecy. |
| Pierwszy kandydat sygnałowy `H1` na zamrożonym `OOS` | **23.26% TP vs 36.99% BE** | Deficyt `-13.73 p.p.` do progu wyjścia na zero. Kandydat został **ODRZUCONY (`REJECTED`)**. |
| Filtry ochronne | **Pozytywna rola defensywna** | Filtry skutecznie ograniczały ekspozycję w złych stanach rynku, bez tworzenia samodzielnej przewagi zysku. |

Z tego zestawienia płynie bardzo konkretna lekcja praktyczna: **ochrona kapitału i wycinanie złych warunków działają już dziś dużo lepiej niż sam kandydat na sygnał wejścia**. Właśnie dlatego asystent pozostaje w trybie doradczym tylko do odczytu (`read-only`), a flagi `MODEL_EDGE_PROVEN` oraz `LIVE_TRADING_APPROVED` nadal mają wartość `false`.

## Granica otwartości i dalsza droga

Publicznie opisuję architekturę, sześć warstw obserwacji, mechanizm twardych bezpieczników i pełne wyniki falsyfikacji z [Mapy prawdy]({{ '/status/' | relative_url }}). Prywatne pozostają kody robocze, konkretne progi liczbowe z konfiguracji, definicje cech wejściowych, wagi, prywatne logi wykonań oraz numery kont.

Jeśli ciekawi Cię, jak po drugiej stronie wygląda matematyka pieniędzy i ryzyka na kontach ewaluacyjnych dla kontraktów futures, zobacz towarzyszący poradnik [Konta fundowane futures bez lukru na przykładzie Tradeify]({{ '/2026/12/06/konta-fundowane-futures-matematyka-ryzyka-tradeify/' | relative_url }}) oraz przelicz własne liczby w [kalkulatorze kont fundowanych (`#c-prop`)]({{ '/narzedzia/#c-prop' | relative_url }}).

<section class="ip-boundary">
  <h2>Status i brak porady</h2>
  <p>Opisany układ działa wyłącznie badawczo i doradczo w trybie tylko do odczytu (<code>OBSERVE_ONLY</code>, <code>NO_AUTO_TRADING</code>). Żaden element tego wpisu nie stanowi porady inwestycyjnej, sygnału transakcyjnego ani dowodu potwierdzonej przewagi rynkowej.</p>
</section>
