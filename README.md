# D-LOGIC Quant Research Lab

[![Validate Jekyll site](https://github.com/rdemb/dlogic-quant/actions/workflows/validate-site.yml/badge.svg)](https://github.com/rdemb/dlogic-quant/actions/workflows/validate-site.yml)

Publiczne laboratorium badawcze i polskojęzyczna baza wiedzy o rynkach, statystyce, mikrostrukturze, ryzyku oraz budowie systemów quant.

**Strona:** [rdemb.github.io/dlogic-quant](https://rdemb.github.io/dlogic-quant/)  
**Stan projektu:** [Public Truth Map](https://rdemb.github.io/dlogic-quant/status/)  
**Kronika:** [D-LOGIC Chronicle](https://rdemb.github.io/dlogic-quant/chronicle/)  
**Kanał RSS:** [feed.xml](https://rdemb.github.io/dlogic-quant/feed.xml)

## Czym jest D-LOGIC

D-LOGIC dokumentuje drogę od hipotezy do dowodu. Publikowane są decyzje architektoniczne, audyty, falsyfikacje, wyniki negatywne, ograniczenia oraz materiały edukacyjne. Zielony test, działający interfejs albo dobry backtest nie są przedstawiane jako dowód przewagi rynkowej.

Repozytorium zawiera źródła publicznej witryny. Nie zawiera kompletnej prywatnej implementacji systemu transakcyjnego ani danych pozwalających odtworzyć jego logikę wykonawczą.

## Główne obszary

- **D-LOGIC Chronicle** - decyzje, audyty, pivoty i kolejne etapy budowy systemu.
- **Research** - jakość danych, leakage, koszty, baseline, holdout governance i falsyfikacja.
- **Baza wiedzy** - statystyka, matematyka, mikrostruktura, makro, ryzyko i programowanie.
- **Public Truth Map** - rozdzielenie faktów, hipotez, ambicji, blokad i następnych gate'ów.
- **Narzędzia** - proste kalkulatory edukacyjne działające lokalnie w przeglądarce.

## Standard publikacji

Każda publiczna zmiana przechodzi przez pull request i automatyczną walidację:

1. kontrolę źródeł i niedozwolonej typografii,
2. build Jekylla zgodny z GitHub Pages,
3. kontrolę artefaktu publikacyjnego,
4. sprawdzenie lokalnych odnośników, zasobów i identyfikatorów HTML,
5. kontrolę, czy pliki utrzymaniowe nie wyciekły do witryny.

Status techniczny nie zastępuje statusu naukowego. Aktualne granice twierdzeń są utrzymywane na stronie [Stan projektu](https://rdemb.github.io/dlogic-quant/status/).

## Granica publikacji

Publiczne są:

- problem badawczy i metodologia,
- kryteria falsyfikacji,
- wyniki oraz ich ograniczenia,
- status artefaktów i decyzji.

Prywatne pozostają między innymi pełne definicje cech i targetów, parametry, wagi, progi, dane rachunku, konfiguracja bezpieczeństwa, topologia infrastruktury oraz reguły egzekucji.

## Struktura repozytorium

| Ścieżka | Rola |
|---|---|
| `_posts/` | artykuły, Chronicle i notatki badawcze |
| `_layouts/` | szablony stron i wpisów |
| `_includes/` | współdzielone komponenty interfejsu |
| `_data/` | kanoniczne dane Public Truth Map (`truth.yml`) |
| `assets/` | style, obrazy i ikona używane przez witrynę |
| strony `*.html` | sekcje, mapy treści, narzędzia i `404.html` |
| `.github/workflows/` | automatyczna walidacja i publikacja na GitHub Pages |
| `.github/scripts/` | narzędzia kontroli jakości, wykluczone z publikacji |

## Uruchamianie kontroli źródeł

```bash
python3 .github/scripts/validate_editorial.py
```

Pełny build Jekylla, kontrola wyrenderowanego artefaktu (`validate_rendered_site.py`) oraz publikacja na GitHub Pages (`actions/deploy-pages`) są wykonywane w GitHub Actions: pull requesty przechodzą pełny build i walidację, a merge do `main` publikuje witrynę dopiero po zaliczeniu obu kontroli.

## Workflow codziennego publikowania (3 szablony)

Nowe wpisy dodajemy w `_posts/YYYY-MM-DD-tytul.md` (z godziną w `date:` ustawioną w przeszłości względem czasu UTC ze względu na `future: false` w `_config.yml`). Kanał `/feed.xml` udostępnia 25 najnowszych publikacji w pełnej treści, a strona główna automatycznie rozdziela wpisy na świat **Lab & Rynki** oraz **Poza wykresem**.

### 1. Krótka notatka rynkowa / psychologia tradingu (`3-5 min`)

```yaml
---
layout: post
title: "Tytuł notatki rynkowej lub psychologicznej"
description: "Jednozdaniowe podsumowanie do kart i meta SEO (ok. 140-160 znaków)."
dek: "Krótki lead wyjaśniający tezę i ograniczenie wpisu."
date: 2026-12-07 09:00:00 +0100
category: edukacja
eyebrow: "Rynki · Psychologia"
readingTime: 4
tags: [ryzyko, psychologia, dyscyplina]
---
```

### 2. Wpis badawczy / Kronika Labu (z kartą metryk i statusem)

```yaml
---
layout: labpost
title: "D-LOGIC Chronicle #XX: krótki, konkretny tytuł"
description: "Zanonimizowany opis hipotezy, kryterium falsyfikacji i wyniku."
dek: "Lead redakcyjny oddzielający fakt od ambicji."
date: 2026-12-07 10:00:00 +0100
category: algo
eyebrow: "D-LOGIC Chronicle #XX"
readingTime: 7
section_url: /chronicle/
section_label: Chronicle
---
```

W treści wpisu badawczego warto użyć gotowych bloków `.article-status`, `.kpi-strip`, `.tldr-box`, `.callout-fact` / `.callout-verdict` oraz zamykającej sekcji `.ip-boundary`.

### 3. Wpis „Poza wykresem” (`category: luzne`)

```yaml
---
layout: labpost
title: "Tytuł eseju o AI, nauce, historii lub książce"
description: "Krótki opis pytania badawczego lub tropu poza wykresem."
dek: "Lead otwierający esej bez żargonu."
date: 2026-12-07 18:00:00 +0100
category: luzne
eyebrow: "Poza wykresem · AI i technologia"
readingTime: 6
section_url: /luzne-tematy/
section_label: Luźne tematy
---
```

### Checklista przed pushem i włączaniem partnerstw

1. Zero niedozwolonych znaków typograficznych (pauzy, półpauzy, wielokropka Unicode, dekoracyjnych strzałek i haczyków) oraz brak `--` i `...` w treści Markdown (Kramdown zamienia je na pauzy i wielokropki).
2. Zero prywatnych ścieżek, numerów kont, prywatnych logów wykonań, dokładnych progów z konfiguracji lub wycieków prywatnego systemu handlowego.
3. Uruchomienie `python3 .github/scripts/validate_editorial.py` przed utworzeniem PR.
4. Przełącznik ujawnień partnerskich znajduje się w `_data/partners.yml` (`enabled: false` domyślnie; polityka dostępna na `/partnerstwa/`).

## Second Brain i obieg codziennych publikacji

Witryna ma warstwę „drugiego mózgu”, która łączy wszystkie wpisy w jeden graf wiedzy i aktualizuje się przy każdym buildzie.

| Element | Rola |
|---|---|
| `/brain/` (`brain.html` + `assets/js/brain-graph.js`) | interaktywny graf (Canvas, bez bibliotek): wyszukiwarka, filtry, inspektor węzła z backlinkami i proweniencją, link do węzła `/brain/?node=slug-wpisu` |
| `_data/knowledge.yml` | kuratorowany rejestr: 13 ścieżek edukacji (`branches`), powiązania wpisów z bramkami Truth Map (`provenance`) i mosty pojęciowe między światami (`bridges`) |
| `/brain.json` | graf generowany przez Liquid: węzły (wpisy, ścieżki, bramki) oraz połączenia `cites`, `branch`, `proves`/`falsifies`/`blocks`/`context` i `bridge` |
| `/llms.txt` | publiczny indeks Markdown dla modeli językowych: zasady epistemiczne, pełny stan Truth Map i lista publikacji z adresami absolutnymi |
| `_includes/brain-context.html` | blok pod każdym artykułem: statyczna proweniencja z Truth Map oraz dynamiczne backlinki, cytowania i mosty |

Jak nowy codzienny wpis trafia do grafu:

1. Każdy plik w `_posts/` staje się węzłem automatycznie (kategoria `luzne` trafia do świata Poza wykresem, pozostałe do Lab & Rynki).
2. Każdy link w treści do innego wpisu, np. `[tekst](/dlogic-quant/2026/07/09/stylizowane-fakty-rynkow-grube-ogony/)` albo `{{ '/2026/07/09/stylizowane-fakty-rynkow-grube-ogony/' | relative_url }}`, staje się cytowaniem. Wpis docelowy pokaże go w sekcji „Wzmiankowane w (Backlinks)” bez żadnej ręcznej konfiguracji.
3. Wpis edukacyjny dopisujemy do odpowiedniej ścieżki w `branches` (lista `slugs`), a esej Poza wykresem może dostać most w `bridges` (`from`, `to`, `note`).
4. Wpis Chronicle lub Research, który zmienia stan bramki, dopisujemy do `provenance` (`slug`, `gate: gate-N`, `rel`, `epoch`, `note`, `flags`). Wartości flag są czytane na żywo z `_data/truth.yml`, więc w rejestrze podajemy wyłącznie klucze.

Slug to nazwa pliku bez prefiksu daty: `2026-12-06-falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony.md` ma slug `falsyfikacja-na-zamrozonym-oos-kandydat-h1-odrzucony`. Rejestr nie może zawierać wymyślonych liczb ani odniesień do prywatnej infrastruktury.

## Zastrzeżenie

Materiały mają charakter badawczy i edukacyjny. Nie są poradą inwestycyjną, sygnałem transakcyjnym ani obietnicą wyniku. Każda zmiana statusu wykonawczego wymaga odrębnej, audytowalnej ścieżki dowodowej i jest publikowana w Public Truth Map.

## Kontakt

Krótsze publikacje i informacje o nowych materiałach: [@takitamrafal](https://x.com/takitamrafal).
