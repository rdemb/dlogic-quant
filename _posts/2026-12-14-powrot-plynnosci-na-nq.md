---
layout: labpost
title: Czy odbudowa ofert na najlepszej cenie NQ zatrzymuje rynek?
description: Sprawdziliśmy parami na 13 datach E-mini Nasdaq, co dzieje się z ceną po sekundzie od uderzenia w odnowioną ofertę w arkuszu zleceń.
dek: Gdy liczba widocznych kontraktów na najlepszej cenie NQ maleje i wraca, w Nowym Jorku 20 z 34 par kończy się remisem, a w Londynie oba warianty wypadają dokładnie tak samo.
date: 2026-12-14 10:54:56 +0100
category: research
eyebrow: 'D-LOGIC Research Note #05'
section_url: /research/
section_label: Research
series: warsztat-mnq-2026
part: 2
readingTime: 3
tags:
- NQ
- mikrostruktura
- płynność
---
W arkuszu zleceń kontraktu E-mini Nasdaq (NQ) regularnie pojawia się ten sam obraz. Liczba widocznych kontraktów na najlepszej ofercie kupna albo sprzedaży maleje, a po chwili wraca na tej samej cenie. Samo zmniejszenie wyświetlanej liczby nie dowodzi jeszcze, że płynność zniknęła wskutek transakcji. W Research Note #05 sprawdziliśmy, jak cena po tej samej stronie arkusza wygląda sekundę po uderzeniu w odnowioną ofertę.

## Próba z 13 dat NQ i pary dobierane po fakcie

Pracowaliśmy na zapisach kontraktu E-mini Nasdaq (NQ) z 13 wcześniej wybranych dat maja i października 2024 roku. Dla mniejszego kontraktu Micro E-mini (MNQ) nie mieliśmy zweryfikowanego odpowiednika tej próby, więc wniosków z NQ nie wolno przenosić automatycznie na MNQ.

Surowe dane przed filtrami liczyły 129 123 066 wierszy. W całym zestawieniu 13 dat mieliśmy łącznie 390 możliwych okien w każdym regionie. Po wyodrębnieniu pełnych okien z badanym cofnięciem zostało 35 okien w Nowym Jorku oraz 33 okna w Londynie.

Wewnątrz tych okien dobraliśmy po fakcie 34 pary w Nowym Jorku i 10 par w Londynie, zestawiając uderzenie w odnowioną ofertę ze zbliżonym zdarzeniem bez odbudowy. Takie dopasowanie służy wyłącznie do diagnozy wstecznej i nie symuluje reguły w czasie rzeczywistym.

## Wynik po sekundzie i różnica między remisem a ceną

Porównaliśmy cenę tuż przed uderzeniem z ceną po sekundzie po tej samej stronie arkusza. Po stronie popytu sprawdzaliśmy na przykład, czy najlepsza oferta kupna nie spadła po sekundzie poniżej poziomu sprzed uderzenia. Tabela zestawia liczbę takich wyników oraz podział par na korzyść odbudowy, przeciw niej i remisy.

| Region (okna) | Po odnowieniu | Bez odnowienia | Pary (za, przeciw, remis) |
| --- | --- | --- | --- |
| NY (35) | 16 z 34 | 12 z 34 | 9, 5, 20 |
| Londyn (33) | 3 z 10 | 3 z 10 | 3, 3, 4 |

Same surowe sumy z Nowego Jorku, czyli 16 wobec 12, wyglądają jak przewaga odnowionej oferty, ale po zestawieniu parami aż 20 z 34 par kończy się remisem. W Londynie bilans rozstrzygnięć rozkłada się równo na 3 za odbudową i 3 przeciw niej przy 4 remisach.

Remis w parze nie oznacza tej samej ceny ani identycznego przebiegu tej sekundy. Informuje wyłącznie, że oba zdarzenia trafiły do tej samej kategorii oceny. Gdy po stronie popytu najlepsza oferta kupna nie spadła po sekundzie w żadnym z dwóch przypadków, para trafia do remisów nawet wtedy, gdy raz rynek odskoczył wyżej, a drugi raz stał w miejscu.

## Granice diagnozy z 13 sesji

Liczba 129 123 066 surowych wierszy robi wrażenie na papierze, ale wszystkie pary pochodzą z zaledwie 13 wcześniej wybranych dat. Kilka rozstrzygających par z kilkunastu sesji nie pozwala wyciągać ogólnych reguł zachowania arkusza.

Z tego pomiaru nie wynika żaden wniosek o przyczynowości, intencjach uczestników rynku ani miejscu w kolejce zleceń. To robocza diagnoza bez dowodu przewagi finansowej, bez porady i bez podstaw, aby wstrzymywać wyjście z pozycji w oczekiwaniu na obronę poziomu.
