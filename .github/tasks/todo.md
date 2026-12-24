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

## Znane granice

- Plik OCC nie podaje daty stanu, więc terminal pokazuje dzień pobrania.
- Terminy CPI i NFP z FRED wymagają klucza `FRED_API_KEY`, który jest tylko w Actions. Bez niego zostają terminy z seeda witryny z dopiskiem KOPIA.
- GDELT przyjmuje jedno zapytanie na 5 sekund i bywa zajęty. Brakujący temat zostaje z poprzedniej migawki z własną datą.
- Przepływów ETF nie ma, bo licencja źródła zakazuje publikacji. Zastępuje je raport CFTC.
- Dokładne okna wejścia i wyjścia HYBRID_V1 nie są publiczne. Partytura pokazuje tylko dni kotwicy.
