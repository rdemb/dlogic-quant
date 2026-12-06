# D-LOGIC Standard Redakcyjny: Polski dla każdego (bez żargonu i bez AI-mowy)

Ten dokument wyznacza styl wszystkich stron i artykułów w publicznym laboratorium D-LOGIC Quant Research Lab. Łączy prostą, ludzką polszczyznę z rygorem dowodowym oraz zasadami usuwania schematów sztucznej inteligencji (na bazie wzorców Humanizer v4.0 oraz reguł CI w `.github/scripts/validate_editorial.py`).

## 1. Złota zasada zrozumiałości (bez ściany żargonu)

Czytelnikiem nie musi być programista ani statystyk. Każda osoba ciekawa świata ma po pierwszym przeczytaniu zrozumieć, o co chodzi, jak to działa w praktyce i dlaczego to ważne.

- **Tłumacz albo zastępuj terminy techniczne po polsku:** zamiast pisać sam skrót (`OOS`, `TP vs BE`, `bar-vs-tick`, `leakage`, `approval`, `feature sets`, `cost-adjusted edge`, `preflight`, `custody`, `e-process`), pisz po polsku lub podaj od razu krótkie ludzkie wyjaśnienie w nawiasie albo kolejnym zdaniu.
  - Przykład dobry: *dane zamrożone poza próbą (czyli takie, na których model nie uczył się ani razu wcześniej)* zamiast suchego *zbiór OOS*.
  - Przykład dobry: *przeciek danych z przyszłości (gdy model przypadkiem widzi coś, czego w chwili decyzji jeszcze nie mógł wiedzieć)* zamiast *look-ahead leakage*.
  - Przykład dobry: *zgodność wykresu świecowego z pojedynczymi transakcjami (bar-vs-tick)* zamiast samego *bar-vs-tick*.
- **Zero ponglisza tam, gdzie istnieje normalne polskie słowo:** `zgoda / dostęp` zamiast `approval`, `próg wyjścia na zero` zamiast samego `BE`, `przewaga po odjęciu kosztów` zamiast `cost-adjusted edge`, `zestawy sygnałów wejściowych` zamiast `feature sets`, `wstępne sprawdzenie` zamiast `preflight`.
- **Wyjątek dla kanonicznych flag i wykresów:** w tabeli flag (`MODEL_EDGE_PROVEN = false`) oraz w konkretnych nazwach procedur (`Matched 4D Placebo`, `SHA-256`, `e-process`) zachowujemy dokładną nazwę techniczną, ale obok niej zawsze stoi proste polskie objaśnienie.

## 2. Jak pisać po ludzku (zasady anty-AI)

Usuwamy nawyki typowe dla automatycznych tekstów i wracamy do żywej, zwięzłej polszczyzny:

1. **Zero konstrukcji kontrastowych na siłę:** nie pisz schematów typu *„zwykły wykres -> zmiana paradygmatu”*, *„Nie chodzi o X, ale o Y”*. Powiedz wprost, czym rzecz jest i jak działa.
2. **Zero dramatycznych jednozdaniowych puent:** unikaj kończenia co drugiej sekcji urwanym sloganem typu *„Liczby nie kłamią.”* albo *„I właśnie w tym tkwi haczyk.”*.
3. **Zero pustych rozbiegówek przed treścią:** wytnij *„Prawda jest taka, że...”*, *„Warto tutaj zauważyć, że...”*, *„Spójrzmy prawdzie w oczy:”*. Zacznij od konkretu.
4. **Zero wymuszonych trójek i nadmiarowych przymiotników:** nie upychaj trzech synonimów obok siebie w każdym akapicie ani pustych słów podbijających wagę (*przełomowy*, *fundamentalny*, *rewolucyjny*, *decydujący*, *fundamentalnie*).
5. **Strona czynna zamiast bezosobowej biurokracji:** zamiast *„Przez system przeprowadzona została weryfikacja”* pisz *„Sprawdziliśmy tor w teście”* albo *„Test zatrzymał kandydata”*.
6. **Zero wytłuszczeń jako ozdoby:** używaj pogrubienia wyłącznie wtedy, gdy realnie pomaga wyłapać liczbę lub werdykt, nie na początku każdego podpunktu w liście.
7. **Zróżnicowany rytm zdań i konkret:** krótkie zdania mieszaj z dłuższymi. Zamiast abstraktu daj porównanie z życia codziennego (np. jak sprawdzenie prognozy pogody na wczoraj nie dowodzi skuteczności na jutro).
8. **Nie powtarzaj nagłówka w pierwszym zdaniu i nie opisuj samego dokumentu:** zamiast *„W tym artykule omówimy, dlaczego...”* wejdź od razu w problem czytelnika.

## 3. Twarde reguły CI (`.github/scripts/validate_editorial.py` i `validate_rendered_site.py`)

Każdy plik `.md`, `.html`, `.yml` i `.txt` w repozytorium musi przejść automatyczną kontrolę w GitHub Actions:

- **Zakazane znaki:** nigdy nie używaj w kodzie źródłowym ani w wyrenderowanym HTML znaków Unicode: pauzy (em-dash), półpauzy (en-dash), wielokropka jednym znakiem, strzałek w prawo i w lewo ani znaku odhaczenia (checkmark). W prozie Markdown unikaj także podwójnych myślników i trzech kropek pod rząd, ponieważ parser zamienia je automatycznie na zakazane znaki typograficzne.
- **Słowa z ostrzeżeń walidatora (trzymamy poziom 0):** unikaj słów z listy ostrzeżeń w `.github/scripts/validate_editorial.py` (formalnego spójnika kontrastowego, sztywnych konstrukcji zaprzeczających oraz wytartych przymiotników typu „główny/ważny” w szablonowych formach). Zastępuj je naturalniejszym polskim słownictwem (*ale*, *jednak*, *zamiast tego*, *główny*, *podstawowy*, *oznacza to*).
- **Prawda i izolacja D-LOGIC:**
  - Wszystkie liczby publiczne biorą się wyłącznie z `_data/truth.yml` (np. `100%` testu przyczynowości, `SHA-256`, `Matched 4D Placebo`, `e-process`, `90.18%` zgodności świecy z pojedynczymi transakcjami, odrzucenie kandydata `H1` przy `23.26%` skuteczności wobec progu `36.99%` czyli `-13.73 p.p.`, defensywna rola filtrów ochronnych bez roszczenia przewagi, `MODEL_EDGE_PROVEN = false`, `LIVE_TRADING_APPROVED = false`).
  - Zero prywatnego kodu, ścieżek lokalnych użytkownika, numerów kont, prywatnych logów wykonań, dokładnych progów i parametrów z konfiguracji ani historii z prywatnego handlu.
