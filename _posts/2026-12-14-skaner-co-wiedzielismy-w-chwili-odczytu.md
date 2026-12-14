---
layout: labpost
title: Skaner na wykresie i pytanie, co wiedzieliśmy w chwili odczytu
description: Sprawdziliśmy, jak prototyp skanera MNQ rozdziela obserwację, pamięć sesji i brak podstaw do oceny, na przykładzie 29 października oraz testów kolejności i restartu.
dek: Użyteczny skaner nie udaje pewności po restarcie ani nie usuwa po fakcie odczytu tylko dlatego, że niespójność w danych ujawniła się dopiero później w trakcie sesji.
date: 2026-12-14 10:54:58 +0100
category: algo
eyebrow: 'D-LOGIC Chronicle #12'
section_url: /chronicle/
section_label: Chronicle
series: warsztat-mnq-2026
part: 4
readingTime: 4
tags:
- MNQ
- skaner
- chronologia
---
Jedna etykieta przy wykresie rzadko zdradza, czy opisuje świeże zdarzenie, czy pamięta coś sprzed godziny. W badaniach nad wiarygodnością naszego prototypu skanera MNQ rozdzieliliśmy trzy osobne stany, czyli bieżącą obserwację, historię tej samej sesji oraz brak podstaw do oceny. Dopiero taki podział pozwala uczciwie sprawdzić, co obserwator mógł wiedzieć w samej chwili odczytu, a co widać dopiero po zamknięciu dnia.

## Co musi odróżniać człowiek patrzący na skaner

Pierwsze spełnienie warunku ceny na zamknięciu w oknie tworzy bieżącą obserwację. Kolejne świece mogą nadal wyświetlać informację, że zdarzenie już wcześniej zaszło, ale pokazują wtedy historię tej samej sesji. Trzeci stan wchodzi do gry przy niespójności lub braku ciągłości zapisu, gdy skaner sygnalizuje wprost brak podstaw do oceny.

Człowiek patrzący na ekran powinien rozumieć, z którym z tych trzech stanów ma do czynienia. Widoczna pamięć wcześniejszego faktu nie oznacza nowego zdarzenia ani kolejnego niezależnego potwierdzenia, a braku danych nie wolno wypełniać zgadywaniem.

## 29 października i 45 minut przed pierwszym błędem

Najlepiej pokazał to faktyczny przypadek MNQ z 29 października w Nowym Jorku, który wyłapaliśmy w historycznej symulacji obserwatora. Warunek ceny na zamknięciu spełnił się tam w 75. minucie okna, podczas gdy pierwsza niespójność danych pojawiła się dopiero w minucie 120, czyli 45 minut później. Gdybyśmy oznaczyli cały dzień jako wadliwy po zakończeniu sesji, usunęlibyśmy tamten przypadek, zanim dało się o błędzie wiedzieć.

Ten konkretny przypadek już wcześniej przekraczał osobny limit ryzyka, więc nie zmienił węższej próby. Porównaliśmy jednak opisowo całą dostępność przy idealnym założeniu, że każdą zamkniętą minutę sprawdzamy natychmiast. Tabela zestawia liczbę pierwszych potwierdzeń ceny przed osobnym filtrem ryzyka oraz wynik końcowy w limicie.

| Sesja | Audyt po fakcie | Do chwili odczytu | W limicie ryzyka |
| --- | --- | --- | --- |
| Londyn | 16 | 16 | 14 |
| NY | 23 | 24 | 12 |

Różnica między audytem po zamknięciu dnia a sprawdzeniem do chwili odczytu zmieniła więc wyłącznie surową liczbę pierwszych potwierdzeń ceny w Nowym Jorku, właśnie przez 29 października. Po osobnym limicie ryzyka końcowa próba pozostała jednak bez zmian i liczyła łącznie 26 przypadków, co pokazuje, że czyszczenie po fakcie potrafi zmieniać obraz wcześniejszego etapu nawet wtedy, gdy nie rusza końcowego bilansu.

## Pamięć stanu w archiwum a liczba zdarzeń

Osobne rozróżnienie pokazała archiwalna symulacja kolejnych odczytów. Na 57 dopuszczonych datach Londynu i 55 datach Nowego Jorku zapis wykazał 393 i 563 stany pamiętające potwierdzenie, choć za tymi liczbami stało tylko 16 i 23 różne zdarzenia. Nie były to duplikaty powiadomień, tylko podtrzymywany w kolejnych krokach symulacji zapis jednego wcześniejszego potwierdzenia w sesji.

## Kolejność danych, restart na granicy i granice prototypu

Sprawdziliśmy też kod działający poza platformą przy sztucznym przesunięciu czasu odbioru danych. Na tych samych danych dostaliśmy pełną zgodność wszystkich 39 przypadków w obu kolejnościach, niezależnie od tego, czy najpierw docierał pierwszy wydruk transakcji, czy zamknięcie pięciominutowej świecy M5. Przy restarcie dokładnie na granicy czasu skaner nie udawał nowego pomiaru i nie dopisywał świeżego zdarzenia.

Badania obejmują wyłącznie roboczy prototyp nowej wersji mechanizmu testowany poza platformą, oddzielny od istniejącego panelu obserwacyjnego. Ten prototyp nie mierzy intencji uczestników rynku, a zgodność 39 przypadków sprawdza zachowanie naszego kodu na tym samym zapisie. Nie daje to niezależnego potwierdzenia przewagi rynkowej, porady ani zachęty do transakcji.

Jeśli chcesz podyskutować o metodologii takich testów i konstrukcji pomiaru na danych z sesji, zapraszamy na [Rafal D-LOGIC](https://discord.gg/nXmxzWsBb).
