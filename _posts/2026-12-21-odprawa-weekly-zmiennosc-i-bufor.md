---
layout: brief
category: odprawy
strict_front_matter: true
mode: weekly
title: Tydzień | Ile ruchu zmieści stop?
description: Wariant bazowy | STALE. Przy zmienności 500 USD dziennie sprawdź, jak często model dotyka bariery 250 USD w godzinę.
quality: Wariant bazowy | STALE
date: 2026-12-21 07:42:34 +0000
image: /assets/og/2026-12-21-odprawa-weekly-zmiennosc-i-bufor.png
kpis:
- label: BTC RV 7D
  value: 48,2%
  stamp: '2026-12-20'
- label: 2s10s
  value: +17 pb
  stamp: '2026-12-18'
- label: STLFSI4
  value: -0,22
  stamp: 2026-12-11 | baza
sl: 250
sigma: 500
fb_copy: 'Tydzień | Ile ruchu zmieści stop?

  Wariant bazowy | STALE

  Przy zmienności 500 USD dziennie sprawdź, jak często model dotyka bariery 250 USD w godzinę.

  BTC RV 7D 48,2% · 2s10s +17 pb · STLFSI4 -0,22

  OBSERVE_ONLY'
attribution: 'The SOFR and EFFR data is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the SOFR and EFFR data by D-LOGIC Quant, does not sanction or endorse any particular republication,
  and has no liability for your use. ECB Data Portal EXR, transformed. U.S. Treasury and Fiscal Data, BLS, Federal Reserve Board, NY Fed, St. Louis Fed and EIA via FRED, Kraken / Coinbase. IORB: https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm'
model_note: Dla przykładowego nominału 20 000 USD dzienna sigma to roczna RV 7D BTC podzielona przez pierwiastek z 365 i pomnożona przez nominał. Model rozkłada ruch na 390 minut sesji USA. Kwota jest zaokrąglona do 10 USD i ograniczona do zakresu
  suwaka.
---

## Reżim zmienności

<table>
<tr><th>Miara</th><th>Odczyt</th></tr>
<tr><td>RV BTC 7D / 30D / 90D</td><td>48.2% / 85.2% / 58.6%</td></tr>
<tr><td>Zmienność 7D względem 30D</td><td>mniejsza lub równa</td></tr>
<tr><td>Zmiana rentowności 10Y, odchylenie dzienne</td><td>6.1 pb</td></tr>
</table>

Porównaj tę samą barierę o otwarciu i w środku sesji. W profilu U przy otwarciu na każdą minutę przypada więcej wariancji.

## Kalendarz ryzyk

<table>
<tr><th>Wydarzenie</th><th>UTC</th><th>Polska</th></tr>
<tr><td><a href="https://www.bls.gov/schedule/2027/home.htm">NFP | USA</a></td><td>08.01 13:30</td><td>08.01 14:30</td></tr>
<tr><td><a href="https://www.bls.gov/schedule/2027/home.htm">CPI | USA</a></td><td>13.01 13:30</td><td>13.01 14:30</td></tr>
<tr><td><a href="https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm">FOMC | decyzja o stopach</a></td><td>27.01 19:00</td><td>27.01 20:00</td></tr>
<tr><td><a href="https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html">ECB | decyzja o stopach</a></td><td>04.02 13:15</td><td>04.02 14:15</td></tr>
<tr><td><a href="https://www.bls.gov/schedule/2027/home.htm">NFP | USA</a></td><td>05.02 13:30</td><td>05.02 14:30</td></tr>
<tr><td><a href="https://www.bls.gov/schedule/2027/home.htm">CPI | USA</a></td><td>11.02 13:30</td><td>11.02 14:30</td></tr>
</table>

Terminy decyzji mogą ulec zmianie. Przed sesją sprawdź harmonogram u źródła.

[Otwórz model stopa]({{ '/terminal/' | relative_url }}?view=physics&sl=250&sigma=500&duration=60)
