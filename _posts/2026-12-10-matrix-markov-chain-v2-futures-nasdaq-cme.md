---
layout: labpost
title: "Dlaczego klasyczne Łańcuchy Markova zawodzą na futures (i jak Matrix Markov Chain v2 rozwiązał ten problem)"
description: "Pełna weryfikacja naszego autorskiego modelu Matrix Markov Chain v2 na 168 370 rozłącznych 5-minutowych blokach CME dla kontraktów Nasdaq (2020-2024, zamrożony OOS 2024) i GPU Tesla T4: test Chapmana-Kołmogorowa, pamięć czasu trwania Semi-Markov, przewaga +7.18% ponad zegar pory dnia dla reżimu (AUC 0.603) oraz uczciwy wynik 0 na 32 dla samego kierunku."
dek: "Internetowe poradniki obiecują przewidywanie rynku przez podnoszenie prostej macierzy przejść do potęgi P^n. Sprawdziliśmy to na 168 370 blokach giełdy CME dla Nasdaq i zbudowaliśmy model v2, który wyraźnie oddziela przewidywalność reżimu od szumu kierunku."
date: 2026-12-10 14:30:00 +0100
category: research
eyebrow: "D-LOGIC Research Note #03"
section_url: /research/
section_label: Research
readingTime: 11
math: true
tags: [markov, nasdaq, futures, cme, rezim, oos, gpu, statystyka]
---
<div class="article-status">
  <span class="primary">CME NQ/MNQ: 168 370 BLOKÓW 5M</span>
  <span>VAL OOS: 2024 (2025 LOCKED)</span>
  <span>REŻIM M3: +7.18% VS TOD</span>
  <span>KIERUNEK: 0 / 32 (BRAK SYGNAŁU)</span>
</div>

<div class="kpi-strip" aria-label="Podsumowanie metryk badania Matrix Markov Chain v2">
  <div class="kpi-tile"><small>Bloki 5m CME</small><strong>168 370</strong></div>
  <div class="kpi-tile"><small>M3 vs zegar ToD (NY)</small><strong class="ok">+7.18%</strong></div>
  <div class="kpi-tile"><small>AUC ekspansji (NY)</small><strong class="ok">0.603</strong></div>
  <div class="kpi-tile"><small>Modele kierunku OOS</small><strong class="lock">0 / 32</strong></div>
</div>

<div class="tldr-box">
  <strong class="tldr-title">W 30 sekund</strong>
  <ul>
    <li>Klasyczne łańcuchy Markova bez pamięci (<code>P^n</code>) rozpadają się na kontraktach Nasdaq już po kilkunastu minutach, ponieważ zmienność i chaos na giełdzie mają długą pamięć.</li>
    <li>Nasz autorski model <strong>Matrix Markov Chain v2</strong> łączy cztery fizyczne stany aukcji, pamięć czasu trwania (<code>Semi-Markov</code>: szansa utrzymania chopu rośnie z <code>27.3%</code> do <code>69.1%</code>) oraz przyczynową sieć na GPU (<code>M3 IO-Tensor</code>), osiągając na zamrożonym roku 2024 przewagę <strong>+7.18%</strong> ponad zegar pory dnia w Nowym Jorku (<code>AUC = 0.603</code>).</li>
    <li>Test uczciwości pokazuje wyraźną granicę: model świetnie wykrywa reżim i energię rynku, ale <strong>0 z 32 modeli</strong> kierunkowych przeszło próg opłacalności (<code>Reżim != Kierunek</code>).</li>
  </ul>
</div>

W internecie regularnie pojawiają się efektowne poradniki: *„weź ceny, podziel rynek na 3 stany (Hossa / Bessa / Bok), policz macierz przejść `P` i podnoś ją do potęgi `P^n`, aby przewidzieć przyszłość”*. Matematyka brzmi elegancko, a cytaty z Jima Simonsa działają na wyobraźnię.

Problem w tym, że **na prawdziwych danych z giełdy CME takie podejście rozpada się przy pierwszym zderzeniu z rzeczywistością**.

W naszym laboratorium badawczym przetestowaliśmy klasyczne łańcuchy Markova krok po kroku i zaprojektowaliśmy od podstaw własny, autorski i ulepszony model: **Matrix Markov Chain v2**. Całość zweryfikowaliśmy na **`168 370` rozłącznych, 5-minutowych blokach giełdowych kontraktów futures na indeks Nasdaq (`NQ/MNQ`)** z lat **`2020-2024`**, przy bezwzględnym rygorze naukowym:

- **Ścisły podział czasowy:** wszystkie progi i parametry uczone wyłącznie na danych historycznych **`2020-2023` (`TRAIN`)**, a następnie zamrożone i sprawdzone na nieznanym modelu roku **`2024` (`VAL OOS`)** (*dane z roku 2025 pozostały całkowicie zablokowane i nietknięte*).
- **Zero nakładania okien i zero „zaglądania w przyszłość”:** każdy krok to oddzielny, niepokrywający się blok `5` minut (`300` sekund), bez łączenia sesji nocnych z dziennymi i **bez algorytmu Viterbiego** (procedury wygładzania historii, która w badaniach wstecznych po cichu korzysta z przyszłych świec).
- **Weryfikacja statystyczna:** `5`-sesyjny block-bootstrap (`B = 5 000` losowań, czyli wielokrotne losowanie całych bloków czasowych dla oszacowania błędu) oraz konfrontacja nie tylko z płaskim rozkładem stacjonarnym \\(\pi\\), ale przede wszystkim z **zegarem pory dnia \\(\pi\_{\text{ToD}}\\)** (15-minutowe sloty czasowe).

Wynik nie tylko obnażył, **dlaczego podręcznikowe modele nie działają**, ale też pokazał, **gdzie naprawdę leży przewaga matematyczna na poziomie statystycznym (`p > 0.999`)**.

## 1. Test Chapmana-Kołmogorowa: dlaczego naiwne `P^n` łamie się na rynku

Każdy klasyczny łańcuch Markova zakłada brak pamięci: to, co stanie się za 15 czy 60 minut, ma wynikać wyłącznie z podnoszenia jednokrokowej macierzy przejść do potęgi \\(P^n\\). W równaniach Chapmana-Kołmogorowa (teście zgodności prognozy wielokrokowej z rzeczywistością) teoretyczne \\(P(\Delta t)^n\\) musi zgadzać się z empiryczną macierzą przejść \\(P\_{\text{emp}}^{(n)}\\).

Na danych `CME 2020-2023` przeprowadziliśmy formalny test rozbieżności (dystans wierszowy \\(L\_1\\), czyli sumę różnic prawdopodobieństw w wierszach, oraz statystykę zgodności \\(\chi^2\\)) na horyzontach `15`, `30` i `60` minut dla dwóch niezależnych okien: **Londyn** i **Nowy Jork**:

- W **Nowym Jorku** rozbieżność \\(L\_1(P^n, P\_{\text{emp}}^{(n)})\\) rośnie z **`0.453` (15m)** przez **`0.608` (30m)** do **`0.675` (60m)**.
- W **Londynie** z **`0.425` (15m)** przez **`0.592` (30m)** do **`0.641` (60m)** (statystyka \\(\chi^2 > 15~700\\) przy akceptowalnym progu `L1 <= 0.12`).

**Co to oznacza po ludzku?**  
Klasyczne potęgowanie \\(P^n\\) zbyt szybko „rozmywa” prognozę do długoterminowej średniej \\(\pi\\). Prawdziwy rynek futures ma **długą pamięć zmienności i płynności**. Jeśli giełda wpada w chaotyczną konsolidację lub okres napięcia różnicy między ceną kupna a sprzedaży (spreadów), ten stan utrzymuje się znacznie dłużej, niż przewiduje prosta macierz bez pamięci.

<figure>
<img src="{{ '/assets/img/markov-v2/fig3_chapman_kolmogorov_and_decay.jpg' | relative_url }}" alt="Test Chapmana-Kołmogorowa pokazujący rozbieżność naiwnego P^n na dystansach 15, 30 i 60 minut oraz wygasanie przewagi modeli M1, M2 i M3 w horyzoncie 5, 10 i 30 minut na danych NY VAL 2024" loading="lazy">
<figcaption>Test Chapmana-Kołmogorowa (lewy panel) oraz zanik pamięci prognozy w horyzoncie czasowym dla modeli M1, M2 i M3 (prawy panel, Nowy Jork, zamrożony zbiór 2024).</figcaption>
</figure>

## 2. Pierwszy filar naszego modelu v2: pułapka czasu trwania (**Semi-Markov Dwell-Time Hazard, `M2`**)

Skoro sama nazwa stanu i bezpamięciowe `P^n` nie wystarczają, w naszym autorskim modelu **Matrix Markov Chain v2** zastąpiliśmy naiwny podział (Hossa / Bessa / Bok) **4 fizycznymi stanami aukcji** (progi wyliczone wyłącznie na latach `2020-2023`) oraz dołożyliśmy jawną pamięć czasu trwania:

1. **`S0: BALANS / MAGNES`**: niska zmienność, cena blisko równowagi (średniej ważonej wolumenem `VWAP` oraz strefy wartości).
2. **`S1: IMPULS W GÓRĘ`**: ekspansja cenowa w górę potwierdzona na powiązanych rynkach.
3. **`S2: IMPULS W DÓŁ`**: ekspansja cenowa w dół potwierdzona na powiązanych rynkach.
4. **`S3: CHOP / SZOK`**: podwyższona zmienność, szarpany ruch bez akceptacji ceny lub stres płynności i rozbieżności między rynkami.

Następnie zmierzyliśmy **Semi-Markov Dwell Hazard** (szansę przetrwania stanu w zależności od jego wieku): jak zmienia się prawdopodobieństwo pozostania w danym stanie, w zależności od tego, **jak długo rynek już w nim przebywa** (`1` blok = 5 min, `2-3` bloki = 10-15 min, `4-6` bloków = 20-30 min, `7+` bloków = 35+ min). Przy rzadszych grupach (`n < 30`) zastosowaliśmy wygładzanie Dirichleta (\\(\alpha = 30\\), czyli ostrożne przyciąganie małych próbek do średniej bazowej, żeby przypadek nie fałszował statystyki).

Odkrycie w danych z **Nowego Jorku** okazało się uderzające:
- Kiedy rynek dopiero co wszedł w **`S3: CHOP / SZOK`** (`1` blok = 5 min), szansa, że kolejny blok też będzie chaotycznym mieleniem, wynosi zaledwie **`27.3%`**.
- Ale gdy chop trwa już **`2-3` bloki**, bezwładność rośnie do **`44.2%`**.
- Po **`4-6` blokach** sięga **`60.9%`**.
- Po **`7+` blokach (35+ minut)** prawdopodobieństwo dalszego mielenia w miejscu skacze do **`69.1%`!**
- Odwrotnie zachowuje się **`S1: IMPULS W GÓRĘ`**: rozpędza się z **`32.4%`** (`1` blok) do szczytu **`37.3%`** (`2-3` bloki), po czym po `7+` blokach opada z sił do **`30.6%`**.

Ta jedna obserwacja wyjaśnia jedną z najczęstszych frustracji na rynku: **im dłużej wykres stoi w chaotycznym boku, tym bardziej rośnie prawdopodobieństwo, że kolejny kwadrans również zmieli płynność**, zamiast magicznie „wybić”.

<figure>
<img src="{{ '/assets/img/markov-v2/fig2_chop_dwell_hazard_and_matrix.jpg' | relative_url }}" alt="Wykres pamięci czasu trwania Semi-Markov Dwell Hazard pokazujący wzrost utrzymania stanu chop z 27.3% do 69.1% oraz macierz przejść M1 P(t -> t+5m) dla Nowego Jorku" loading="lazy">
<figcaption>Pułapka czasu trwania (lewy panel): bezwładność stanu CHOP/SZOK rośnie z 27.3% do 69.1%, podczas gdy impuls słabnie po 30 minutach. Po prawej bazowa macierz przejść M1 dla Nowego Jorku.</figcaption>
</figure>

## 3. Pułapka zegara sesji (\\(\pi\_{\text{ToD}}\\)) i przełom z **GPU Input-Output Tensor (`M3`)**

Nawet przy tak wyraźnej poprawie (`M2` pokonał klasyczny model `M1` w Nowym Jorku z niemal stuprocentową pewnością `p ~ 1.000`), nałożyliśmy jeszcze trudniejszy sprawdzian rzetelności: **porównanie z prostym zegarem pory dnia \\(\pi\_{\text{ToD}}\\)** (czyli samą wiedzą o tym, że na przykład o otwarciu sesji panuje większa zmienność niż w porze lunchu).

Ten test bezlitośnie rozdzielił dwa światy:
- W **Londynie** niemal cały pozorny zysk prostych modeli (`M1` i `M2`) nad stacjonarnym \\(\pi\\) okazał się **efektem zegara sesji** (`BSS vs pi_ToD = -0.06%`, brak realnej przewagi ponad kalendarz minutowy).
- Dopiero w **Nowym Jorku** sam model `M2 Semi-Markov` zachował istotną przewagę ponad zegar pory dnia (**`+1.04%`**, 95-procentowy przedział ufności `95% CI = [+0.39%, +1.77%]`).

Czy da się pójść krok dalej? Zamiast zamykać rynek w jednej statycznej tabeli przejść, w naszym autorskim modelu **Matrix Markov Chain v2** zbudowaliśmy na **Google Colab Pro+ (karta GPU Tesla T4, PyTorch CUDA)** przyczynową architekturę **`M3: Input-Output Markov Transition Tensor P(x_t)`** (macierz przejść zależną od bieżącego stanu rynku). W tej własnej konstrukcji dynamiczny zestaw wejść \\(x\_t\\) (między innymi relacja do `S&P 500`, obligacji `10Y ZN`, rozpiętość spreadu względem normy dla danej minuty, głębokość arkusza zleceń, odległość od `VWAP`, czas trwania `log(1 + dwell)` i pora sesji) na bieżąco **odkształca całą macierz przejść `4x4` w czasie rzeczywistym**. Całość była uczona wyłącznie w walidacji krzyżowej z buforem czasowym (`5-Fold Purged CV`, czyli bez mieszania sąsiednich dni) na latach `2020-2023`, całkowicie zamrożona na `VAL 2024` i pozbawiona wygładzania Viterbiego.

Wyniki na nieznanym wcześniej roku **`2024`** przyniosły prawdziwy skok jakościowy w prognozowaniu **reżimu i zmienności** (mierzonej poprawą jakości prognozy `Brier Skill Score` oraz zdolnością rozróżniania ekspansji od balansu `AUC`, gdzie `0.500` oznacza rzut monetą):

- **Nowy Jork (`5m`, `n = 18 051` bloków):**
  - Klasyczny `M1`: **`+1.90%`** względem \\(\pi\\) (`AUC ekspansji = 0.531`)
  - `M2 Semi-Markov`: **`+2.52%`** względem \\(\pi\\) (`AUC ekspansji = 0.535`)
  - **`M3 GPU IO-Tensor`:** **`+8.57%`** względem \\(\pi\\) (`95% CI: [+7.38%, +9.85%]`), **`+7.18%` ponad zegar pory dnia \\(\pi\_{\text{ToD}}\\)** oraz **`AUC ekspansji = 0.603`** (`P > 0 = 1.000` przeciwko `M1` i `M2`).
- **Londyn (`5m`, `n = 15 281` bloków):**
  - `M1` i `M2` przegrywały lub remisowały z zegarem \\(\pi\_{\text{ToD}}\\) (`-0.18%` oraz `-0.06%`),
  - **`M3 GPU IO-Tensor`:** **`+5.19%`** względem \\(\pi\\) (`95% CI: [+4.48%, +5.88%]`), **`+4.13%` ponad zegar pory dnia \\(\pi\_{\text{ToD}}\\)** oraz **`AUC ekspansji = 0.579`** (`P > 0 = 1.000`).

<figure>
<img src="{{ '/assets/img/markov-v2/fig1_markov_v2_model_battle.jpg' | relative_url }}" alt="Porównanie Brier Skill Score dla modeli M1, M2 i M3 na zamrożonym OOS 2024 w Londynie i Nowym Jorku względem bazy stacjonarnej oraz zegara pory dnia pi_ToD" loading="lazy">
<figcaption>Bitwa modeli reżimu na zamrożonym zbiorze z 2024 roku (bloki 5m, 95% przedział ufności bootstrap): dopiero tensor M3 na GPU wyraźnie pokonuje zegar pory dnia w obu sesjach.</figcaption>
</figure>

## 4. Główna lekcja uczciwości: **Reżim działa. Kierunek nie.**

W tym miejscu wiele projektów w internecie ogłosiłoby triumf i sprzedawało „automat do zgadywania kierunku”. My zastosowaliśmy jeszcze jeden filtr: **dekompozycję Murphy'ego (rozkład błędu prognozy na jakość kalibracji i siłę rozróżniania) oraz Brier Skill Score dla samego kierunku wzrost/spadek (`S1` kontra `S2`)** na tle przyczynowej statystyki z ostatnich dni.

Werdykt z `VAL 2024` jest bezlitosny i niezwykle ważny:
- **`0` z `32`** przetestowanych modeli kierunkowych przeszło próg użyteczności (`dolna granica przedziału ufności CI95 > 0` oraz `rozdzielczość Murphy'ego >= 0.005`).
- Krzywa rzetelności dla `12 508` prognoz `P(UP 30m)` jest niemal płaska wokół bazowych `52.2%`, a `M3 IO-Tensor` na horyzoncie `5m` uzyskał w prognozie samego kierunku **`BSS_dir = -3.85%`** w Nowym Jorku oraz **`-3.26%`** w Londynie (czyli **pogorszył** bazę kierunkową).

Dlaczego tak się dzieje? Ponieważ **energia rynku (zmienność, płynność, skupiska chopu i ekspansji) jest fizycznie lepka i częściowo przewidywalna**, podczas gdy sam krótkoterminowy znak kolejnego ruchu (`+` albo `-`) pozostaje w skali `5-30` minut niemal nieodróżnialny od szumu wokół lekkiego dryfu sesji.

<figure>
<img src="{{ '/assets/img/markov-v2/fig4_regime_vs_direction_honesty.jpg' | relative_url }}" alt="Krzywa rzetelności kierunku P(UP 30m) na 12 508 próbkach oraz zestawienie pokazujące dodatni wynik dla reżimu M3 (+8.57% i +7.18%) kontra ujemny dla kierunku (-3.85%)" loading="lazy">
<figcaption>Uczciwość badawcza na danych z 2024 roku: reżim i zmienność dają wyraźną przewagę ponad zegar sesji (+7.18%), podczas gdy wszystkie modele prognozy samego kierunku pozostają poniżej zera.</figcaption>
</figure>

## 5. Podsumowanie: co wyróżnia nasz autorski model **Matrix Markov Chain v2**?

W odróżnieniu od podręcznikowych łańcuchów `P^n`, nasza autorska, ulepszona architektura **Matrix Markov Chain v2** opiera się na czterech uzupełniających się warstwach:
- **4 fizyczne stany aukcji** (`BALANS / MAGNES`, `IMPULS W GÓRĘ`, `IMPULS W DÓŁ`, `CHOP / SZOK`) zamiast naiwnej klasyfikacji Hossa / Bessa / Bok,
- **pamięć czasu trwania `Semi-Markov Dwell-Time Hazard`** z wygładzaniem Dirichleta (`alfa = 30`) dla rzadszych komórek,
- **przyczynowy tensor GPU `Input-Output Markov Transition Tensor P(x_t)`** uczony w `5-Fold Purged CV` (całkowicie bez algorytmu Viterbiego),
- **rygorystyczna walidacja ponad zegar pory dnia \\(\pi\_{\text{ToD}}\\)** oraz jawny rozdział między przewidywalnością reżimu a szumem kierunkowym (`Reżim != Kierunek`).

Co to daje w praktyce badawczej?

1. **Zrywa z mitem „magicznej strzałki”:** nawet nowoczesna sieć GPU uczona na 4 latach danych `CME` nie zamienia krótkoterminowych indeksów w maszynkę do zgadywania kierunku kolejnej świecy `5m`.
2. **Daje twardy radar fizyki rynku:** wiedza o tym, że w danym momencie trwa stan **`CHOP / SZOK`** (z bezwładnością rosnącą do `69.1%`) albo że czynniki międzyrynkowe właśnie przechylają tensor `P(x_t)` w stronę **ekspansji zmienności (`AUC = 0.603`, `+7.18%` ponad zegar `ToD`)**, pozwala **dopasować zarządzanie ryzykiem i oczekiwaną strukturę ruchu do aktualnego reżimu**, zamiast walczyć z rynkiem w najgorszych oknach dnia.
3. **Zegary i czysta statystyka zamiast iluzji:** w nauce o rynkach największą przewagą jest **wiedzieć dokładnie, czego model NIE potrafi**, zanim zobaczy to rynek na żywo.

<section class="ip-boundary">
  <h2>Granica otwartości i status wykorzystania</h2>
  <p>Niniejszy raport opisuje wyłącznie wyniki badań statystycznych i architekturę badawczą (bez publikowania prywatnego kodu treningowego, wag sieci, zestawów cech ani dokładnych progów z konfiguracji). Dane z 2025 roku pozostają nietknięte i zamrożone poza tym eksperymentem.</p>
  <p>Model nie generuje rekomendacji kupna ani sprzedaży, a flaga automatycznego handlu na żywo (<code>LIVE_TRADING_APPROVED</code>) w <a href="{{ '/status/' | relative_url }}">Mapie prawdy</a> pozostaje ustawiona na <code>false</code>. Zobacz też, jak radar warunków rynkowych działa w praktyce w opisie <a href="{{ '/2026/12/06/asystent-nasdaq-ktory-nie-sklada-zlecen/' | relative_url }}">asystenta do Nasdaq tylko do odczytu</a>, porównaj z raportem <a href="{{ '/2026/12/06/falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony/' | relative_url }}">Chronicle #10</a> oraz przetestuj zjawisko przeuczenia w <a href="{{ '/narzedzia/#c-oos' | relative_url }}">Symulatorze Overfittingu OOS</a>.</p>
</section>
