---
layout: labpost
title: "Zabiliśmy 25 strategii i sieć JEPA, żeby udowodnić jedno: jak model nauczony tylko na Nasdaq pobił S&P 500 w ślepym teście Zero-Shot"
description: "Trzyetapowa, kryptograficznie zapieczętowana pętla walidacji na danych CME (2020-2026): dlaczego model liniowy zawiódł przy podwojeniu ceny, dlaczego sieć FiLM-JEPA przegrała 0 na 18 zgodnie z nowym dowodem w Lean 4 (Chen 2026) oraz jak ściśle jednorodny model skali D-LOGIC HOM1 zaliczył 3 na 3 hipotezy w ślepym teście Zero-Shot na ES 2025."
dek: "W sieci każdy chwali się wykresami z backtestu, ale prawie nikt nie pokazuje, co naprawdę odpada w ślepym teście. Odrzuciliśmy 25 sygnałów kierunkowych oraz sieć JEPA, przyznaliśmy się do porażki kalibracji w roku 2025, a potem przenieśliśmy nasz model zmienności z Nasdaq na S&P 500 bez sekundy treningu na nowym rynku."
date: 2026-12-18 16:30:00 +0100
category: research
eyebrow: "D-LOGIC Research Note #06"
section_url: /research/
section_label: Research
series: warsztat-mnq-2026
readingTime: 12
math: true
image: /assets/img/scale-invariance-es2025/fig3_mcs_har_ret_and_es2025.png
tags: [quant, nasdaq, sp500, futures, cme, zero-shot, jepa, zmiennosc, ryzyko, e-process]
---
<div class="article-status">
  <span class="primary">ŚLEPY TEST ES 2025: 3 / 3 CONFIRMED PASS</span>
  <span>ZERO-SHOT MNQ NA ES: +4.95% VS LOG_HAR5</span>
  <span>SYGNAŁY KIERUNKU M1: 0 / 25</span>
  <span>RTY 2025: ZAMKNIĘTE (SKARBIEC R&amp;R)</span>
</div>

<div class="kpi-strip" aria-label="Podsumowanie wyników trzyetapowej walidacji D-LOGIC">
  <div class="kpi-tile"><small>ES 2025 Zero-Shot vs LOG_HAR5</small><strong class="ok">+4.95%</strong></div>
  <div class="kpi-tile"><small>Luka do modelu uczonego na ES</small><strong class="ok">0.057%</strong></div>
  <div class="kpi-tile"><small>Surowe pokrycie Q80 (cel 80%)</small><strong class="ok">79.83%</strong></div>
  <div class="kpi-tile"><small>Sygnały kierunku M1 (w tym JEPA)</small><strong class="lock">0 / 25</strong></div>
</div>

<div class="tldr-box">
  <strong class="tldr-title">W 30 sekund</strong>
  <ul>
    <li>Przez 12 rund badawczych odrzuciliśmy <strong>25 klas sygnałów kierunkowych</strong> na świecach minutowych (poziomy, OB/FVG, wybicia otwarcia, filtry makro i sieć <code>FiLM-JEPA</code> z wynikiem <code>0 na 18</code>). W grudniu 2026 niezależny dowód w systemie Lean 4 (Chen 2026) pokazał, dlaczego architektury JEPA matematycznie gubią szybki sygnał zadaniowy.</li>
    <li>Zamiast szukać magicznych strzałek, zbudowaliśmy model fizyki zmienności i prawdopodobieństwa dotknięcia bariery stop-loss. Gdy pierwszy ślepy test na roku 2025 obnażył błąd kalibracji przy podwojeniu ceny indeksu, zamroziliśmy ten wynik jako formalną porażkę i usunęliśmy źródło błędu przez ścisłą jednorodność skali (<code>HOM1</code>) oraz kwadraturę Gaussa-Hermite'a (<code>GH-3</code>).</li>
    <li>W jednorazowym, kryptograficznie zapieczętowanym teście <strong>Zero-Shot na całym roku 2025 dla S&amp;P 500 (<code>ES</code>, 4 547 slotów, 258 dni)</strong> model nauczony wyłącznie na Nasdaq (<code>MNQ 2020-2021</code>, zero sekund danych z <code>ES</code>) zaliczył <strong>3 na 3 hipotezy</strong>, pobił lokalne modele z literatury <code>HAR-RET</code> o <strong>+4.95% do +9.28%</strong> i zremisował z modelem uczonym bezpośrednio na <code>ES</code> (luka <strong>0.057%</strong>).</li>
  </ul>
</div>

Wyobraź sobie badanie kliniczne, w którym naukowcy przed otwarciem koperty z wynikami zapisują każdy szczegół testu, pieczętują go kryptograficznym skrótem `SHA-256`, a potem publicznie przyznają się do każdej hipotezy, która upadła. W świecie tradingu detalicznego taki rygor prawie nie istnieje. Zamiast niego dominują zrzuty ekranu dopasowane po fakcie, „wskaźniki AI” bez testów kontrolnych i ciche kasowanie nieudanych pomysłów.

W laboratorium **D-LOGIC Quant Research Lab** poszliśmy w dokładnie odwrotnym kierunku. Postawiliśmy na zasady znane z recenzowanej ekonometrii: **zero podglądania przyszłości, jeden nieodwracalny strzał na każdy zamknięty rok oraz pełna jawność porażek**. Jednocześnie żaden prywatny kod, żadne wagi modelu ani żadne parametry produkcyjne nie trafiają do sieci. Pokazujemy publicznie wyłącznie metodologię, twarde dowody statystyczne i to, co naprawdę przetrwało zderzenie z giełdą CME.

Oto pełna historia drogi, w której najpierw zabiliśmy własne złudzenia, a potem udowodniliśmy działanie modelu w jednym z najtrudniejszych testów w finansach ilościowych: **przeniesieniu Zero-Shot z jednego rynku futures na zupełnie inny**.

## 1. Jak działa trzyetapowa zapieczętowana pętla walidacji

Zwykły test historyczny (backtest) łatwo oszukać, bo wystarczy sprawdzić sto wariantów i pokazać jeden ładny wykres. Żeby odciąć się od tej pułapki, podzieliliśmy dane minutowe z giełdy CME dla kontraktów **Micro E-mini Nasdaq-100 (`MNQ`)** oraz **E-mini S&amp;P 500 (`ES`)** na ściśle odseparowane etapy.

Wszystkie wagi modeli powstawały wyłącznie na danych **`MNQ` z lat 2020-2021**. Po zamknięciu treningu nie były już ani razu douczane. Przed każdym kolejnym etapem zamykaliśmy w pliku manifestu kolejność testów i progi zaliczenia (kontrola błędu rodziny hipotez `FWER <= 0.05` za pomocą sekwencyjnych e-procesów, czyli testów dopuszczających bieżące śledzenie dowodu bez psucia statystyki).

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig1_validation_loop.png' | relative_url }}" alt="Diagram trzyetapowej zapieczętowanej pętli walidacji D-LOGIC od treningu MNQ 2020-2021 przez ślepy MNQ 2025, MNQ 2026 aż do ślepego testu Zero-Shot na ES 2025 oraz zamkniętego skarbca RTY 2025" loading="lazy">
<figcaption>Trzyetapowa zapieczętowana pętla walidacji D-LOGIC (2020-2026). Każdy etap potwierdzający uruchamiano raz, bez douczania wag z 2020-2021. Kontrakt RTY 2025 pozostaje całkowicie zamknięty jako rezerwa na recenzję naukową.</figcaption>
</figure>

W tej architekturze każdy z trzech ślepych etapów miał jasną rolę:

1. **Etap 1 (ślepy `MNQ 2025`, 4 555 slotów, 255 dni):** pierwszy test zamrożonego rdzenia liniowego (`v3.2`). Trzy z czterech hipotez amplitudy ruchu przeszły z ogromnym zapasem (`+4.29%` w trybie 24h, `+6.20%` w oknie 10:30 ET, dodatnie wyniki w obu sesjach i obu półroczach). Jednak czwarta hipoteza, czyli kalibracja prawdopodobieństwa trafienia bariery stop-loss (`B1`), **formalnie upadła** (`2.73` punktu procentowego błędu ogółem oraz `3.91 pp` w sesji nowojorskiej wobec pasma szumu idealnego modelu `0.41 pp`).
2. **Diagnoza i Etap 2 (ślepy `MNQ 2026`, 2 926 slotów, 165 czystych dni; okres skażony wcześniejszą eksploracją został trwale wykluczony):** zamiast pudrować porażkę `B1`, znaleźliśmy jej fizyczną przyczynę i przetestowaliśmy naprawę w kolejnym ślepym oknie. Błąd kalibracji w Nowym Jorku spadł **ponad ośmiokrotnie**, z `7.80 pp` do **`0.95 pp`**, a resztkowe skupianie się kolejnych stop-lossów po sobie zniknęło (`O/E` spadło z `1.10` do `1.02`).
3. **Etap 3 (ślepy Zero-Shot `ES 2025`, 4 547 slotów, 258 dni):** ostateczny sprawdzian bez żadnej taryfy ulgowej. Przenieśliśmy wagi wyuczone przed pięcioma laty na `MNQ` na zupełnie inny indeks, czyli **S&amp;P 500 (`ES`)**, który ma niemal czterokrotnie niższy poziom punktowy, czterokrotnie grubszy relatywny krok notowania (tik) i pięćset spółek zamiast stu.

## 2. Dlaczego modele liniowe psują się, gdy rynek rośnie dwukrotnie

Porażka `B1` w Etapie 1 okazała się cenniejsza niż łatwy sukces. Pokazała wprost, dlaczego większość modeli zbudowanych w punktach cenowych po cichu traci kalibrację po kilku latach hossy.

Kiedy indeks Nasdaq rośnie z okolic 10-12 tysięcy punktów w latach 2020-2021 do ponad 25 tysięcy w roku 2026, typowy ruch w punktach podwaja się lub potraja nawet przy identycznej zmienności procentowej. Model liniowy ze stałym wyrazem wolnym i bez ścisłej jednorodności skali zaczyna wtedy systematycznie zaniżać lub zawyżać przewidywany zasięg ruchu. W naszych danych mostek między prognozą zakresu a zrealizowaną zmiennością rozjechał się dla modelu liniowego o **`+31.7%`** w ciągu sześciu lat. Nawet model logarytmiczny bez ścisłego wymuszenia sumy elastyczności równej dokładnie jeden zachował resztkowy dryf **`+3.9%`**, który przy przeniesieniu na czterokrotnie tańszy kontrakt `ES` automatycznie zamienia się w zawyżenie skali o ponad `5-6` punktów procentowych.

Rozwiązaniem okazała się **ścisła jednorodność stopnia pierwszego (`HOM1`)**. W zapisie matematycznym oznacza to prosty, twardy warunek fizyczny: jeśli wszystkie ceny na wykresie pomnożymy przez dowolną dodatnią liczbę \\(c\\) (na przykład `0.25x` przy przejściu z Nasdaq na S&amp;P 500 albo `3x` po latach hossy), prognoza zakresu ruchu musi przeskalować się dokładnie o czynnik \\(c\\):

$$\widehat{Y}_q(c\mathbf{X}, \mathbf{Z}) = c\,\widehat{Y}_q(\mathbf{X}, \mathbf{Z}) \quad \text{dla każdego } c > 0$$

Gdy rozwiązaliśmy ten problem za pomocą dokładnego programowania liniowego (metoda punktu wewnętrznego Frischa-Newtona), niezależność wyniku od wyboru miary bazowej (numeraire) oraz ekwiwariancja skali osiągnęły dokładność maszynową rzędu **`10^-15`**, a sześcioletni dryf skali na `MNQ` spadł z `+31.7%` do **`+0.07%`**.

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig2_scale_invariance_drift.png' | relative_url }}" alt="Wykres 6-letniego względnego dryfu skali na MNQ porównujący model liniowy +31.7%, model logarytmiczny bez więzu +3.9% oraz model HOM1 +0.07% wraz z tabelą dokładności numerycznej LP" loading="lazy">
<figcaption>Względny dryf skali przez 6 lat bez douczania wag (lewy panel) oraz weryfikacja numeryczna ścisłej niezmienniczości skali w solverze LP z dokładnością do 10^-15 (prawy panel).</figcaption>
</figure>

## 3. Obrona recenzencka: uczciwa walka z literaturą `HAR` w procentach

Pierwszy zarzut, jaki postawiłby surowy recenzent czasopisma ekonometrycznego, brzmi: *„klasyczne modele zmienności z literatury, jak HAR (Corsi 2009), HARQ (Bollerslev, Patton i Quaedvlieg 2016) czy HAR ze semiwariancjami (Patton i Sheppard 2015), liczy się w zwrotach procentowych, a nie w punktach”*.

Dlatego wyrównaliśmy szanse do zera. Przeliczyliśmy wszystkie cztery klasyczne benchmarki w **zwrotach procentowych ceny** (`HAR5-RET`, `HARQ-RET` z obowiązkowym filtrem stabilności z sekcji 2.3 pracy BPQ 2016, `HAR-SV-RET` oraz logarytmiczny `LOG_HAR5-RET`), dając im ten sam zegar sezonowości dobowej i oceniając całą rodzinę testem **Model Confidence Set (`MCS 95%`, Hansen, Lunde i Nason 2011)** na dziennych stratach.

Wynik zamknął dyskusję na dwóch frontach naraz:

- Na **Nasdaqu (`MNQ`)** we wszystkich czterech okresach (2022, 2023-2024, 2025 i 2026) nasz model `HOM1` wygrywa z najsilniejszym benchmarkiem literatury `LOG_HAR5-RET` o **`+3.26%` do `+4.89%`** (statystyka Diebolda-Mariano `t = +4.22` do `+7.32`), a wszystkie modele `HAR-RET` wypadają z `MCS 95%` (`p <= 0.0075`).
- Na **ślepym `ES 2025`** (czyli w teście Zero-Shot na obcym rynku) `HOM1` wyuczone wyłącznie na `MNQ` z lat 2020-2021 pokonuje lokalnie wyuczone na `ES` modele: `HAR5-RET(ES)` o **`+9.28%`**, `HARQ-RET(ES)` o **`+6.17%`** oraz `LOG_HAR5-RET(ES)` o **`+4.95%`** (`t = +7.82`).

Co najbardziej zaskakujące: w 8-modelowym zbiorze `MCS 95%` na ślepym `ES 2025` przetrwały **wyłącznie dwa modele**, czyli ten sam model `HOM1` wyuczony lokalnie na danych `ES` (`Pinball = 2.60994`, `p = 1.000`) oraz nasz **model Zero-Shot z `MNQ`** (`Pinball = 2.61144`, `p = 0.554`). Różnica między modelem, który widział dane `ES`, a modelem, który nie widział ani jednej sekundy `ES`, wyniosła **`0.057%`** (statystycznie nierozróżnialny remis). Wszystkie cztery lokalne benchmarki `HAR-RET` z `ES`, nieskorygowane `v4.0` oraz kontrola negatywna `v3.2-LIN` (`-30.04%`) zostały odrzucone z `MCS` na poziomie `p = 0.0005`.

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig3_mcs_har_ret_and_es2025.png' | relative_url }}" alt="Porównanie Model Confidence Set 95% dla MNQ w 4 okresach oraz dla 8 modeli na ślepym ES 2025 pokazujące wygraną HOM1 Zero-Shot nad wszystkimi lokalnymi modelami HAR-RET" loading="lazy">
<figcaption>Porównanie z modelami HAR w procentach ceny na MNQ (lewy panel) oraz 8-modelowy test MCS 95% na ślepym ES 2025 (prawy panel). Model Zero-Shot z MNQ remisuje z modelem uczonym na ES i wyrzuca z MCS wszystkie 4 lokalne benchmarki literatury.</figcaption>
</figure>

## 4. Ślepy test Zero-Shot `ES 2025`: trzy na trzy potwierdzone hipotezy

Zanim uruchomiliśmy jednorazowy skrypt dla `ES 2025`, przeprowadziliśmy pełną próbę generalną mocy na historycznym `ES 2022-2024` i wyeliminowaliśmy pułapkę klasycznych e-procesów o stałej stawce (które przy skoku zmienności potrafią wyzerować kapitał dowodowy mimo prawdziwej przewagi). Zastosowaliśmy bezskalowe e-procesy z przyczynową klamrą Lipschitza gwarantującą brak ujemnego kapitału na dowolnym szoku rynkowym.

Oto pełny, nieedytowany werdykt z jednego terminalnego odczytu na **`ES 2025` (`4 547` slotów, `258` dni handlowych, kolejność łańcucha Bretza `E1`, `E3`, `E2`, `FWER <= 0.05`)**:

| Kolejność | Hipoteza Zero-Shot (`MNQ 2020-21` na `ES 2025`) | Główny dowód (próg `E >= 20`) | Wsparcie (`E_ONS` / `t_DM`) | Wynik | Werdykt |
| :---: | :--- | :---: | :---: | :--- | :---: |
| **1 (`E1`)** | `HOM1(MNQ)` bije lokalny `LOG_HAR5-RET(ES)` | **`E = 11 870`** (bez 2 skrajnych dni: `9 202`) | `E_ONS = 27 169`, `t = +7.82` | **`+4.95%`** (`H1 +4.55%`, `H2 +5.55%`, `LDN +5.38%`, `NY +4.76%`) | **CONFIRMED PASS** |
| **2 (`E3`)** | Bariery `GH-3` (MNQ) biją model Gaussa `G0` na siatce bezwymiarowej | **`E_K2 = 383`** i **`CORP = 1.24 pp <= 2.0 pp`** | `E_ONS_K2 = 182`, `t = +4.13` | `ECE = 1.16 pp` (nadwyżka ponad szum `H0`: `+0.92 pp`) | **CONFIRMED PASS** |
| **3 (`E2`)** | `HOM1(MNQ)` usuwa błąd elastyczności nieskorygowanego `v4.0` | **`E = 318`** i `Q80` bliżej celu `80%` | `E_ONS = 238`, `t = +3.82` | **`Q80 = 79.83%`** (błąd `-0.17 pp`) vs `v4.0 = 85.59%` | **CONFIRMED PASS** |

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig4_es2025_q80_and_evalues.png' | relative_url }}" alt="Surowe pokrycie kwantyla Q80 na ślepym ES 2025 bez adaptacyjnej kalibracji oraz sekwencyjne wartości log10 E dla hipotez E1, E3 i E2" loading="lazy">
<figcaption>Surowe pokrycie 80-procentowego kwantyla zasięgu na ślepym ES 2025 bez żadnej kalibracji na ES (lewy panel: HOM1 trafia 79.83% przy celu 80.0%) oraz logarytmiczna skala dowodów sekwencyjnych E wobec progu E = 20 (prawy panel).</figcaption>
</figure>

## 5. Fizyka barier stop-loss: dlaczego krzywizna zmienia znak w `z = 1`

Skąd brał się błąd kalibracji barier w starym modelu liniowym? Matematyka pierwszych trafień dla procesu ze zmienną zmiennością daje bardzo konkretną odpowiedź. Jeśli bariera stop-loss leży w odległości \\(z = a / \hat{\sigma}_h\\) od obecnej ceny, to druga pochodna prawdopodobieństwa dotknięcia bariery względem szoku log-zmienności ma postać:

$$h''(u) = 2\phi(z)\,z\,(z^2 - 1)$$

Dla dalekich barier (\\(z > 1\\)) funkcja jest wypukła: niepewność przyszłej zmienności podbija realne ryzyko wybicia stop-lossa znacznie ponad prosty wzór Gaussa. Jednak dokładnie w punkcie **\\(z = 1\\)** krzywizna znika, a dla ciasnych stopów w wysokiej zmienności (\\(z < 1\\)) zmienia znak na przeciwny. Stara korekta liniowa w logicie nie umiała zmienić znaku, więc w latach 2025-2026 zawyżała ryzyko w ciasnych strefach Nowego Jorku o `8-10` punktów procentowych.

Zastąpienie jej prostą, 3-punktową mieszanką kwadratury Gaussa-Hermite'a (`GH-3`) naturalnie odtwarza ten punkt przegięcia przy mniejszej liczbie parametrów. Na ślepym `MNQ 2026` zbiło to błąd kalibracji Nowego Jorku z `7.80 pp` do **`0.95 pp`**. Na ślepym `ES 2025` model zaliczył test (`ECE = 1.16 pp` na siatce bezwymiarowej oraz `0.97 pp` na stałych barierach punktowych), przy czym mówimy wprost o uczciwej granicy tego transferu: widać tam niewielką, fizycznie przewidywalną resztkową nadkalibrację rzędu `-1.16 pp`, wynikającą z niższej zmienności zmienności (500 spółek w `ES`) i grubszego kroku notowania.

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig5_barrier_calibration_es2025.png' | relative_url }}" alt="Porównanie błędu kalibracji ECE na MNQ 2025, MNQ 2026 i ES 2025 oraz porównanie prognozowanych i rzeczywistych trafień barier na ślepym ES 2025" loading="lazy">
<figcaption>Spadek błędu kalibracji ECE na trzech ślepych etapach (lewy panel) oraz zgodność prognozy z rzeczywistymi trafieniami na 54 564 zdarzeniach barierowych ślepego ES 2025 (prawy panel).</figcaption>
</figure>

## 6. Pełna uczciwość: `0 na 25` sygnałów kierunku i dlaczego sieć JEPA przegrała

W tym miejscu wiele tekstów o algorytmach kończy się triumfalnym hasłem. My robimy dokładnie odwrotnie i kładziemy na stole również drugą połowę prawdy, bo w realnym handlu to ona chroni kapitał.

W trakcie 12 rund przetestowaliśmy **25 klas sygnałów kierunkowych** na samych świecach minutowych `M1`, zawsze z kosztami transakcyjnymi i kontrolą sztucznych poziomów placebo. **Żaden z 25 nie przetrwał (`0 / 25`):**

- reakcje na klasyczne poziomy (ekstrema poprzedniego dnia, nocy, otwarcia, okrągłe liczby, VWAP) wobec poziomów placebo: **`0 na 11`**;
- formacje wykresowe typu Order Block, FVG, wybicia zakresu otwarcia i zestawy wskaźników: **`0 na 6`**;
- przepływy końca sesji (LETF), dzienne indeksy zmienności VXN, wybuchy wolumenu oraz proste relacje międzyrynkowe na świecach minutowych: **brak przewagi po kosztach**;
- głęboka sieć samopredykcyjna **`FiLM-JEPA`** (5 904 wagi): **`0 na 18` porażek**.

Co niesamowite, w grudniu 2026 roku na arXiv ukazała się praca **Tianhao Chena (`arXiv:2612.26987`)** z dowodami zweryfikowanymi maszynowo w systemie **Lean 4**, zatytułowana *„Why JEPA and LeJEPA Can Fail at Every Global Optimum”*. Autor udowadnia w niej formalnie, że gdy proces zawiera wolnozmienne tło oraz szybki sygnał potrzebny do zadania docelowego, **każde globalne optimum celów samopredykcyjnych JEPA i LeJEPA (nawet z regularyzacją przeciw kolapsowi) potrafi matematycznie odrzucić szybki sygnał i zachować wyłącznie tło**. Na kontraktach futures tym wolnym tłem jest reżim zmienności, a szybkim sygnałem jest kierunek kolejnego ruchu. Nasz wynik `0 na 18` dla JEPA przestał być zagadką i dostał formalny dowód matematyczny.

Równie ważna granica wyszła z naszej analizy dwustronnych zleceń `OCO` (jednoczesny stop-loss i take-profit w ograniczonym oknie czasu). Nawet przy rzucie monetą i układzie ryzyka do zysku `1:2` (`53` na `106` punktów), w oknie 30 minut udział wygranych wśród rozstrzygniętych pozycji spada z `33.3%` do **`12.7%`**, ponieważ brakująca wartość oczekiwana siedzi w pozycjach nadal otwartych w chwili wygaśnięcia okna. Dlatego w naszym kokpicie **obowiązuje zakaz wyświetlania surowego prawdopodobieństwa `P_OCO` na żywo**, żeby nie karmić poznawczych złudzeń.

<figure>
<img src="{{ '/assets/img/scale-invariance-es2025/fig6_oco_trap_and_jepa_ledger.png' | relative_url }}" alt="Wykres pułapki selekcji czasowej OCO w 30 minutach oraz pełny bilans 0 na 25 obalonych sygnałów kierunkowych w tym JEPA kontra potwierdzona fizyka ryzyka" loading="lazy">
<figcaption>Pułapka selekcji czasowej dla zleceń OCO (lewy panel) oraz pełny bilans 12 rund badawczych: 0 na 25 obalonych sygnałów kierunkowych na M1 obok potwierdzonej fizyki ryzyka (prawy panel).</figcaption>
</figure>

## 7. Co ten model realnie daje i gdzie stawiamy twardy STOP

Warto nazwać sprawy po imieniu. **Idealny model zmienności i barier nie tworzy magicznie zyskownego kierunku.** Z matematyki martyngałów i tożsamości Walda wynika twarda reguła: jeśli kierunek wejścia jest losowy, nawet najlepiej skalibrowany stop-loss da w długim terminie dokładnie minus koszty prowizji i poślizgu.

Jaka jest więc realna wartość tego, co udowodniliśmy?

1. **Prawdziwa mapa ryzyka zamiast zgadywania:** model nie myli się o kilkadziesiąt procent przy zmianie ceny indeksu i działa nawet po przeniesieniu na zupełnie inny kontrakt. Pokazuje natychmiast, czy dany stop-loss leży w zwykłym szumie rynkowym, oraz jak wysoka trafność byłaby potrzebna, żeby pokryć koszty.
2. **Ochrona przed samym sobą:** zamienia niejasne przeczucia w twarde bezpieczniki, bez automatycznego składania zleceń (kokpit pozostaje w 100% w trybie odczytu `Read-Only`).
3. **Koniec marnowania czasu na historyczne świece `M1`:** wraz ze ślepym testem `ES 2025` stawiamy **twardy STOP** dla dalszego kopania w tych samych danych minutowych. Kontrakt **`RTY 2025`** zostaje w zamkniętym skarbcu wyłącznie na ewentualne żądanie recenzentów.

Kolejny etap naszych badań nie odbywa się już w historii sprzed lat, tylko **na żywych danych prospektywnych**, gdzie wchodzą dwa zupełnie nowe źródła informacji:

- **prawdziwa książka zleceń `L1` z giełdy CME** (pomiar realnej głębokości arkusza, spreadu i fizycznego poślizgu zleceń Stop-Market w milisekundach),
- **kliniczny, zapieczętowany pomiar decyzji człowieka** na horyzontach `15 / 30 / 60 / 120` minut, który bez pudrowania sprawdzi, czy operator dyskrecjonalny ma realną przewagę kierunkową ponad prostymi strategiami bazowymi.

---

### Ograniczenia badania i nota transparentności

- Rok `ES 2025` dzieli kalendarz i szoki makroekonomiczne z `MNQ 2025`, więc stanowi dowód przeniesienia międzyrynkowego, a nie całkowicie niezależnego roku kalendarzowego.
- Na `ES 2025` w teście barier pozostaje niewielka, przewidywalna resztkowa nadkalibracja (`-1.16 pp`), wynikająca z różnic mikrostruktury między Nasdaq a S&amp;P 500.
- Niniejszy materiał ma charakter wyłącznie badawczo-edukacyjny. Nie stanowi rekomendacji inwestycyjnej, nie zawiera prywatnego kodu ani wag modelu, a wszystkie flagi gotowości handlowej pozostają podporządkowane rygorowi walidacji prospektywnej.
