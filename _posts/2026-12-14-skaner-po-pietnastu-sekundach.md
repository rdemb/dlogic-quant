---
layout: labpost
title: Co dzieje się na taśmie MNQ przez 15 sekund?
description: Opisowe badanie wydruków MNQ z 58 dat przez 15 s po zamknięciu świecy oraz osobna kontrola wolumenu na dwóch świecach.
dek: Dwie migawki oddalone o 15 s potrafią pokazać tę samą stronę poziomu, choć cena zdążyła po drodze przekroczyć granicę.
date: 2026-12-14 10:54:57 +0100
category: algo
eyebrow: 'D-LOGIC Chronicle #11'
section_url: /chronicle/
section_label: Chronicle
series: warsztat-mnq-2026
part: 3
readingTime: 3
tags:
- MNQ
- skaner
- dane
---
Świeca MNQ zamyka się po wymaganej stronie poziomu, a 15 s później cena nadal stoi w tej samej strefie. Dwie migawki wyglądają zgodnie, choć taśma transakcji między nimi potrafi pokazać inną drogę. W Chronicle #11 rozdzielamy historyczny pomiar z 58 dat od osobnej kontroli dwóch świec.

## Badanie historyczne MNQ i limity próby

Wyszliśmy od 58 znanych dat MNQ od września do grudnia 2026 roku w każdej sesji. W obu regionach odpadła 1 data pomocnicza, a w Nowym Jorku wyłączyliśmy jeszcze 2 daty przez niespójność ceny bieżącej lub wcześniejszej. Zostało 57 dat w Londynie i 55 w Nowym Jorku.

Próbę zawęziliśmy na dwa osobne sposoby. Najpierw liczyliśmy najwyżej jedno potwierdzenie dziennie w regionie, żeby ten sam stan na kolejnych świecach nie udawał osobnych przypadków, co dało 16 zdarzeń w Londynie i 23 w Nowym Jorku. Potem wcześniejsze kryterium ryzyka bez ujawniania parametrów zostawiło 14 w Londynie i 12 w Nowym Jorku.

## Wydruki przez 15 s i kontrola po 30 s

W węższej grupie badaliśmy 15 s od pierwszego wydruku po zamknięciu świecy, czyli pierwszego zapisu pojedynczej transakcji z ceną i czasem. Odczyt końcowy braliśmy po pierwszej grupie transakcji z tym samym czasem na progu 15 s lub po nim, bez grup niejednoznacznych.

| Sesja (daty) | Po kryterium | Koniec 15 s | Przebieg 15 s |
| --- | --- | --- | --- |
| Londyn (57) | 14 z 16 | 14 po stronie | 10 ciągle, 4 odzyskane |
| NY (55) | 12 z 23 | 11 po stronie | 11 ciągle, 1 utrata |

W Londynie porównanie zamknięcia świecy z odczytem po 15 s wygląda czysto, bo każdy z 14 przypadków kończył się po wymaganej stronie. Pełna ścieżka transakcji odsłoniła jednak 4 zdarzenia z dotknięciem albo przekroczeniem granicy i późniejszym powrotem.

Przy kontroli wrażliwości dla 30 s na węższej próbie Nowego Jorku dostaliśmy 9 przypadków bez przerwy po wymaganej stronie, 2 odzyskania po cofnięciu i 1 utratę. Zostawiamy to bez szukania optymalnego okna.

Te liczby opisują wyłącznie zapisane transakcje. Nie oddają ludzkiego czasu reakcji, chwili wyświetlenia ceny na ekranie, opóźnienia odbioru danych ani czasu realizacji zlecenia. Nie przekładają się też na wynik finansowy.

## Osobna kontrola wolumenu na dwóch świecach

W osobnej kontroli dwóch świec łączny wolumen wyniósł 4815 kontraktów (3099 i 1716), a sumy odtworzone na drugim interwale tego samego źródła były zgodne. Taka zgodność nie dowodzi jednak kompletności ani poprawności danych. W tej łącznej puli 4582 kontrakty miały niepewną stronę inicjatora w naszym pomiarze, co nie wskazuje na błąd dostawcy ani nie opisuje całej sesji.

Opisane testy dotyczą nowej wersji mechanizmu sprawdzanej poza platformą, odrębnej od istniejącego panelu obserwacyjnego, bez porady i dowodu zarobku. Co ten badany układ wiedział dokładnie w chwili odczytu, opisujemy w [Chronicle #12 o wiarygodności wskazań skanera](/dlogic-quant/2026/12/14/skaner-co-wiedzielismy-w-chwili-odczytu/).
