# Terminal V3.0: audyt i plan

Plik leży w `.github/`, bo katalog `tasks/` w korzeniu trafiłby do publikacji i zatrzymał `validate_rendered_site.py`.

## Audyt V2.5

| # | Luka | Dowód | Decyzja |
|---|---|---|---|
| 1 | Losowe historie cen jako dane zastępcze | `update_market_data.py: seed()`, 22 z 86 źródeł w zapisanych plikach JSON | Terminal nie pokazuje wartości ze źródła `seed`. Wspólnego pipeline'u nie ruszamy, bo zasila odprawy |
| 2 | Skrzydła powierzchni IV z wymyślonych stałych `.13`, `.045`, `.45` | `quant-visuals.js: surface()` | Usunąć. W zamian obserwowane węzły VIX9D/VIX/VIX3M i zmienność terminowa |
| 3 | Mapa przepływów dodaje z-score do procentów | `quant-core.js: capitalFlow()` | Usunąć z widoku |
| 4 | Etykiety BUY i SELL dla vol-control, który w testach odpadł | `quant-core.js: volControl()` | Usunąć z widoku, wpisać do rejestru jako OBALONE |
| 5 | Gamma-Feel liczony z progów VVIX i SKEW, bez otwartych pozycji | `quant-core.js: gammaTension()` | Zastąpić silnikiem Blacka-Scholesa na OI z OCC |
| 6 | Brak statusu pochodzenia przy połowie paneli, brak godziny pobrania | `terminal.html` | Jeden z czterech tagów i data UTC w każdym panelu |
| 7 | Skróty tylko 0-5, Ctrl+K otwiera wyszukiwarkę bloga | `_layouts/default.html` | Linia poleceń terminala, layout bez zmian |

## Etapy

- [x] Audyt, baza testów (33/33), lokalny build Jekylla
- [x] Weryfikacja wzorów ze specyfikacji niezależną metodą
- [x] Rdzeń matematyczny `terminal-math.js`: kalendarz sesji, Black-Scholes, bariery, uniwersum, ziarna
- [x] Pipeline `terminal/data/snapshot.json`: 12 źródeł, każde z własnym stanem, datą i kopią poprzedniego odczytu
- [x] Audyt własnego wzoru na sesjach NDX od 2009 roku: pokrycie, kształt, pamięć, turniej prognoz
- [x] Interfejs: zdanie o rynku, pięć odpowiedzi, Pole, Uniwersum, Partytura, Studnia, rejestr prób, linia poleceń
- [x] Testy `test_terminal.py`: 26 testów, w tym metoda odbić wobec szeregu Fouriera i kalendarz Python wobec JavaScript. 12 celowych błędów wykrytych z 12
- [x] Walidatory repozytorium, build, przeglądarka: komputer, telefon, konsola, praca bez migawki
- [ ] Scalenie do `main` przez pull request z zielonym `build`

## Etap 2: głębiej, a nie więcej

Zasada: nowy mechanizm zastępuje założenie albo panel, zamiast stawać obok niego.

- [x] Silnik prognozy zakresu: VXN i zmienność z 5 sesji, reszty tylko z przeszłości, skala poprawiana własnymi pomyłkami. Zastępuje wzór Gaussa jako domyślny
- [x] Szansa dotknięcia zmierzona na dziennych ekstremach NDX zamiast zasady odbicia
- [x] Rozliczenie na wykresie: lewa strona Pola pokazuje zakresy zapowiedziane wcześniej, reguły zamrożone 24.12.2026
- [x] Turniej pełnych rozkładów razem z metodą, która przegrywa (podobne dni z przeszłości)
- [x] Doba NQ: zmierzony rozkład zmienności w ciągu doby. Zastępuje założony profil U i przeciętną godzinę w Studni
- [x] Turbulencja: jedno zdanie, czy dzień był zwykły
- [x] Dziennik prognoz: użytkownik kontra terminal, zapis tylko w przeglądarce
- [x] Zakładki 1-5 zaczynają się listą odpowiedzi, a panel otwiera się na żądanie
- [x] Testy, celowe błędy, walidatory, przeglądarka

## Etap 3: jeden system wizualny i dowód w przód (V4.0)

Werdykt z przeglądu całej strony: witryna ma dojrzały system (granat, niebieski akcent, nagłówki Newsreader, zaokrąglone karty, dwa motywy), a obco wyglądał tylko terminal i częściowo odprawy. Dlatego terminal przejmuje system strony, a nie odwrotnie.

- [x] Terminal na tokenach strony: karty, pigułki, akcent, motyw ciemny i jasny, płótna przerysowują się po zmianie motywu
- [x] Uniwersum: fala uderzeniowa. Pytanie „co zwykle robi reszta, gdy ten rynek ruszy o X” z zakresem niepewności sprawdzonym na danych spoza kalibracji
- [x] Zapieczętowane zapowiedzi: łańcuch SHA-256, wpis przed otwarciem sesji, sprawdzenie w przeglądarce, test ścian GEX zapisany z góry
- [x] Od ostatniej wizyty: jedno zdanie o tym, co się zmieniło
- [x] Odprawy: karty i pigułki strony, liczby z przecinkiem (YAML czytał `27826,76` jako 2782676)
- [x] Strona: pasek z ostatnią zapieczętowaną zapowiedzią na stronie głównej, Terminal w głównym menu, kolejność nagłówków, tabele i kod dostępne z klawiatury, kontrast kart w trybie jasnym
- [x] Testy, celowe błędy, walidatory, przeglądarka w obu motywach, audyt dostępności

## Znane granice

- Plik OCC nie podaje daty stanu, więc terminal pokazuje dzień pobrania.
- BLS zabrania automatom pobierania, więc jego plan CPI i NFP na cały rok leży w `data_seeds/bls_schedule.json`. FRED ma pierwszeństwo do ostatniej daty, którą sam zna. Plan na 2028 trzeba dopisać pod koniec 2027. Gdy zostanie mniej niż 30 dni terminów, terminal sam o tym ostrzega.
- Terminy PPI i JOLTS znikają z kalendarza, dopóki FRED nie opublikuje dat na nowy rok.
- GDELT przyjmuje jedno zapytanie na 5 sekund i bywa zajęty. Brakujący temat zostaje z poprzedniej migawki z własną datą.
- Przepływów ETF nie ma, bo licencja źródła zakazuje publikacji. Zastępuje je raport CFTC.
- Skrzydeł zmienności nie ma, bo regulamin Cboe wymaga zgody na publikację kwotowań i danych pochodnych.
- Fala uderzeniowa opisuje ruchy z tego samego dnia. Kształt rozkładu (t z 7 stopniami swobody) wybrałem z sześciu na tych samych pięciu latach danych. Stałą k ustala pierwsza połowa sesji, a trafność liczymy na drugiej.
- Rejestr zapowiedzi żyje w opublikowanej witrynie, a repozytorium trzyma tylko pierwszy wpis. Gdy rejestru nie da się odczytać, wydanie się zatrzymuje, żeby nie skasować nowszych wpisów.
- Łańcuch SHA-256 dowodzi spójności, a nie daty. Świadkami daty są przeglądarki czytelników i historia wydań GitHub.
- Dokładne okna wejścia i wyjścia HYBRID_V1 nie są publiczne. Partytura pokazuje tylko dni kotwicy.
