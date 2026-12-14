---
layout: labpost
title: Czy bieżący stan Markowa pomaga przewidzieć rozmiar ruchu MNQ?
description: Sprawdzamy na 58 sesjach kontraktu MNQ 12-26, czy aktualizowane na bieżąco prawdopodobieństwo wyższej zmienności zmniejsza błąd prognozy półgodzinnego przemieszczenia ceny.
dek: Po grudniowym badaniu klasyfikacji reżimu postawiliśmy inne pytanie na nowszej próbie MNQ 12-26. Bieżący stan z ukrytego modelu Markowa zwiększył błąd prognozy zamiast go obniżyć.
date: 2026-12-14 10:54:55 +0100
category: research
eyebrow: 'D-LOGIC Research Note #04'
section_url: /research/
section_label: Research
series: warsztat-mnq-2026
part: 1
readingTime: 4
tags:
- markov
- zmienność
- MNQ
---
W [raporcie Matrix Markov Chain v2 z 10 grudnia](https://rdemb.github.io/dlogic-quant/2026/12/10/matrix-markov-chain-v2-futures-nasdaq-cme/) zbadaliśmy 168 370 pięciominutowych bloków futures Nasdaq z lat 2020 do 2024. Na danych z 2024 roku model M3 poprawił prognozę reżimu wobec samej pory dnia o 7,18% w Nowym Jorku i o 4,13% w Londynie według względnego wyniku Briera. W teście kierunku żaden z 32 wariantów nie spełnił kryterium.

Oba procenty pokazują wyłącznie, o ile spadł błąd w ocenie prawdopodobieństwa stanu rynku wobec samego zegara sesji. Nie oznaczają stopy zwrotu, punktów na wykresie ani wyższej skuteczności wejść.

W Research Note #04 postawiliśmy inne pytanie i użyliśmy innego modelu. Sprawdziliśmy, czy prawdopodobieństwo wyższej zmienności z ukrytego modelu Markowa (HMM) dokładniej prognozuje rozmiar półgodzinnego ruchu ceny. Poprzedni raport i nowy HMM mają różne cele, więc ten test nie jest replikacją ani kolejną wersją M3.

## Próba MNQ i pomiar przemieszczenia

Użyliśmy kontraktu MNQ 12-26 od 14 września do 4 grudnia 2026 roku, na 58 wcześniej oglądanych sesjach w każdym regionie. Jedna data posłużyła do przesunięcia, 24 sesje tworzyły zbiór uczący, a 33 sesje weszły do oceny.

Mierzyliśmy przemieszczenie ceny w pół godziny po przesuniętym starcie, liczone bez znaku kierunku i po przekształceniu logarytmicznym. Na wykresie MNQ zakres ruchu i przemieszczenie potrafią pokazać dwie różne historie. Cena może gwałtownie wyrwać w górę, a przed końcem 30 minut wrócić niemal w miejsce startu, dając szeroki zakres przy przemieszczeniu bliskim zera.

Logarytm łagodzi skrajne wyskoki na całej skali. Jako miarę przyjęliśmy średni błąd kwadratowy, gdzie niższy wynik oznacza dokładniejszą prognozę, a każda sesja liczy się w końcowej średniej po równo, niezależnie od liczby swoich pomiarów. Dzięki temu sesja z większą liczbą pomiarów nie przytłacza dnia, który miał ich mniej, choć jedna sesja z dużymi pomyłkami wciąż potrafi podbić średnią.

## Aktualizacja stanu i dwa punkty odniesienia

Prawdopodobieństwo stanu wyższej zmienności z ukrytego modelu Markowa aktualizowaliśmy wyłącznie do przodu, krok po kroku na danych już widocznych na wykresie. Model w żadnym momencie nie podglądał przyszłych minut i na bieżąco przeliczał szansę, że rynek wszedł w bardziej rozchwiany tryb.

Wobec grudniowego raportu zmieniły się cel i poprzeczka. Pierwsza prosta baza zna już porę sesji, niedawną zmienność i pamięć ostatnich ruchów, więc sama odróżnia spokojny środek dnia od żywego otwarcia. Druga kontrola dokłada stan z poprzedniej dostępnej daty, aby sprawdzić, czy bieżące przeliczanie wnosi coś ponad tło z poprzedniej sesji.

## Wyniki z 33 dni oceny

Tabela zestawia 33 dni oceny, przy czym Londyn traktujemy opisowo. Kolumna z lepszymi dniami dotyczy porównania z pierwszą prostą bazą.

| Region (pomiary) | Wobec bazy | Wobec poprz. daty | Lepsze dni (baza) |
| --- | --- | --- | --- |
| NY (885) | błąd większy o 0,49% | błąd większy o 0,96% | 13 z 33 |
| Londyn opisowo (957) | błąd większy o 0,76% | błąd większy o 0,45% | 15 z 33 |

Ten układ pokazuje prostą rzecz, bo użyteczność każdej nowej cechy zależy od tego, co już wie model bazowy. Kiedy prosta baza sama uwzględnia porę sesji, niedawną zmienność i pamięć ostatnich ruchów, bieżące przeliczanie stanu w trakcie dnia nie poprawiło prognozy. Nie pomogło także wobec drugiej kontroli, która obejmuje te same podstawowe cechy i dokłada do nich stan z poprzedniej dostępnej daty.

Przedziały niepewności dla wszystkich różnic obejmują zero, więc dane nie wykazują ani korzyści, ani trwałej szkody. Odrzuciliśmy ten konkretny dodatek w tej konfiguracji. Sama klasa modeli Markowa pozostaje jednak otwarta dla innych pytań, choćby przy krótszym oknie czasowym lub innej definicji celu.

## Zgodność rachunków i granice testu

Druga ścieżka obliczeniowa odtworzyła wszystkie 1842 prognozy z dokładnością numeryczną. Taka zgodność sprawdza spójność dwóch dróg rachunkowych, ale obie mogą dzielić ten sam błąd danych lub przyjętych założeń. Nie gwarantuje poprawności obliczeń i nie jest niezależnym potwierdzeniem wartości modelu.

Cały test traktujemy jako roboczą notatkę badawczą opartą na wcześniej oglądanych sesjach. Taki wynik nie dopuszcza żadnego układu do handlu na żywo, nie służy za poradę inwestycyjną i nie daje dowodu na zysk.
