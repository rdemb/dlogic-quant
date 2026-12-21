"""Polish market commentary built exclusively from the supplied V2 snapshot."""
from datetime import datetime, timedelta
from hashlib import sha256
from statistics import fmean
from zoneinfo import ZoneInfo

from market_pipeline import news, quant_stats

HOURS = {"ldn": "07:00", "ny": "14:30", "mid": "18:30", "eod": "22:30"}
SESSIONS = {"ldn": "Londyn przed otwarciem", "ny": "Przed sesją w Nowym Jorku",
            "mid": "Puls śródsesyjny NY", "eod": "Podsumowanie dnia", "weekly": "Przegląd tygodnia"}
NY = ZoneInfo("America/New_York")


def fmt(value, digits=2, sign=False):
    if value is None:
        return "n/d"
    return (f"{value:+.{digits}f}" if sign else f"{value:.{digits}f}").replace(".", ",")


def variant(day, mode, key, choices):
    digest = sha256(f"{day}|{mode}|{key}".encode()).digest()
    return choices[int.from_bytes(digest[:4], "big") % len(choices)]


def anomaly_scores(eq, cross, options, macro, wire, stamp):
    quotes = eq["indices"] | cross["fx_pairs"] | cross["commodities"] | options["indices"]
    scores = {k: quotes[k]["z20d"] for k in
              "NDX SPX RUT DAX N225 VXN DXY EURUSD USDPLN GOLD WTI COPPER".split()}
    rates = [row for _, row in macro["sources"]["UST"]["history"]]
    history = options["history"]
    ratios = [a/b for a, b in zip(history["VIX9D"], history["VIX"]) if a and b]
    scores["US10Y"] = quant_stats.zscore([r["10Y"] for r in rates], 20)
    scores["2s10s"] = quant_stats.zscore([r["10Y"]-r["2Y"] for r in rates], 20)
    scores["VIX9D/VIX"] = quant_stats.zscore(ratios, 20)
    scores["HY OAS"] = macro["credit_stress"]["hy_oas_z20d"]
    # Reconstruct past hourly readings only from items already published by each cut.
    risk = []
    for offset in range(19, 0, -1):
        cut = stamp-timedelta(hours=offset)
        items = [i for i in wire["items"] if datetime.fromisoformat(i["published_utc"]) <= cut]
        risk.append(news.risk_summary(items, cut, 0)["headline_risk_score"])
    risk.append(wire["risk_summary"]["headline_risk_score"])
    scores["Headline Risk"] = quant_stats.zscore(risk, 20) if wire["items"] else None
    return scores


def strongest(scores):
    return max(((key, z) for key, z in scores.items() if z is not None), key=lambda pair: abs(pair[1]))


def post_mortem(eq, options, stamp):
    lines = []
    local = stamp.astimezone(NY)
    for symbol, index in (("NDX", "VXN"), ("SPX", "VIX")):
        q = eq["indices"][symbol]
        day = q["as_of"]
        previous = [d for d, p in zip(eq["history"]["dates"], eq["history"][symbol]) if p and d < day]
        history = options["history"]
        values = dict(zip(history["dates"], history[index]))
        iv = values.get(previous[-1]) if previous else None
        if not iv:
            lines.append(f"{symbol} | Brak {index} na poprzednim zamknięciu. Pomijamy porównanie.")
            continue
        implied = iv/252**.5
        actual = abs(q["chg_1d_pct"])
        multiple = actual/implied
        phase = "w trakcie sesji" if day == local.date().isoformat() and local.hour < 16 else "na zamknięciu"
        lines.append(f"{symbol} {day} {phase} | Ruch bezwzględny wyniósł {fmt(actual)}%. "
                     f"Implied Move 1D z {index} {fmt(iv)} z {previous[-1]} wynosił {fmt(implied)}%. "
                     f"Rynek pokonał {fmt(multiple)}x zakresu opcyjnego.")
    return lines


def pivot_groups(eq, cross, macro):
    quotes = eq["indices"] | cross["commodities"] | cross["fx_pairs"] | macro["credit_stress"]["credit_etfs"]
    history = eq["history"] | cross["history"] | {"TLT": [v for _, v in macro["sources"]["TLT"]["history"]]}
    groups = {"trend wzrostowy": [], "strefa pivot": [], "presja spadkowa": []}
    for key in ("NDX", "SPX", "RUT", "GOLD", "WTI", "DXY", "TLT"):
        q = quotes[key]
        prices = [v for v in history[key] if v is not None]
        state = "strefa pivot"
        if len(prices) >= 60:
            short, long = fmean(prices[-20:]), fmean(prices[-60:])
            if q["close"] > max(short, long) and q["z20d"] >= .5 and q["dd60d_pct"] > -5:
                state = "trend wzrostowy"
            if q["close"] < min(short, long) and q["z20d"] <= -.5 and q["dd60d_pct"] <= -2:
                state = "presja spadkowa"
        groups[state].append(key)
    return groups


def expiry_days(options, now):
    def days(category):
        dates = [datetime.fromisoformat(e["date_utc"]) for e in options["opex_dates"] if e["category"] == category]
        return min(((d.date()-now.date()).days for d in dates if d >= now), default=None)
    return days("OPEX"), days("QUAD")


class Desk:
    def __init__(self, mode, now, stamp, eq, cross, options, macro, wire, calendar):
        self.mode, self.now, self.stamp = mode, now, stamp
        self.eq, self.cross, self.options, self.macro, self.wire = eq, cross, options, macro, wire
        self.calendar = [e for e in calendar["events"] if datetime.fromisoformat(e["date_utc"]) >= now]
        self.q = eq["indices"] | eq["leaders"] | eq["sectors"] | cross["fx_pairs"] | cross["commodities"] | options["indices"]
        self.v = {k: q["close"] for k, q in self.q.items()}
        self.ratio = self.v["VIX9D"]/self.v["VIX"]
        self.rates = macro["sources"]["UST"]["history"]
        self.ten = self.rates[-1][1]["10Y"]
        self.credit = macro["credit_stress"]
        self.breadth = eq["breadth"]
        self.scores = anomaly_scores(eq, cross, options, macro, wire, stamp)
        self.winner, self.z = strongest(self.scores)
        self.recent = [i for i in wire["items"] if now-timedelta(hours=4) <= datetime.fromisoformat(i["published_utc"]) <= now]
        self.headlines = (self.recent if mode == "mid" else wire["items"])[:5]
        self.zones = wire["risk_summary"]["geo_zones"]
        self.zone = max(self.zones, key=self.zones.get, default=None)
        self.opex, self.quad = expiry_days(options, now)

    def change(self, key, days=1):
        return self.q[key][f"chg_{days}d_pct"]

    def moves(self, keys, days=1):
        return ", ".join(f"{key} {fmt(self.change(key, days), sign=True)}%" for key in keys.split())

    def ranking(self, group):
        names = sorted((k for k in self.eq[group] if k != "SMH"), key=self.change)
        return f"lider {self.moves(names[-1])}, na końcu {self.moves(names[0])}"

    def rate_changes(self, days=1):
        row = self.rates[-1-days][1]
        ten = 100*(self.ten-row["10Y"])
        slope = self.macro["2s10s"]-100*(row["10Y"]-row["2Y"])
        return ten, slope

    def opening(self):
        names = {"GOLD": "Złoto", "COPPER": "Miedź", "EURUSD": "EUR/USD", "USDPLN": "USD/PLN",
                 "Headline Risk": "Ryzyko nagłówków", "N225": "Nikkei 225"}
        asset = names.get(self.winner, self.winner)
        side = "powyżej średniej" if self.z > 0 else "poniżej średniej" if self.z < 0 else "na średniej"
        focus = {
            "ldn": self.moves("DAX"), "ny": "VXN "+fmt(self.v["VXN"]),
            "mid": f"{self.breadth['sectors_pos_1d']}/11 sektorów na plusie",
            "eod": self.moves("SPX"), "weekly": "NDX 5D "+fmt(self.change("NDX", 5), sign=True)+"%"
        }
        title = f"{SESSIONS[self.mode]} | {asset} {side} · {focus[self.mode]}"
        window = ("20 godzin odtworzonych z dostępnych nagłówków RSS" if self.winner == "Headline Risk"
                  else "20 ostatnich obserwacji")
        angles = {
            "ldn": f"Dla Europy pierwszym punktem odniesienia jest Nikkei 225 ({self.moves('N225')}).",
            "ny": f"Przed otwarciem USA różnica między zmianą SMH i NDX wynosi {fmt(self.change('SMH')-self.change('NDX'), sign=True)} pkt proc.",
            "mid": f"O zasięgu ruchu w technologii mówi udział spółek Mag7 na plusie ({self.breadth['mag7_pos_1d']}/7 według ostatnich danych).",
            "eod": "Na zamknięciu porównujemy ruch indeksów z zakresem wycenionym dzień wcześniej.",
            "weekly": f"W pięć sesji dolar i obligacje zmieniły warunki finansowania. Zmiana DXY wyniosła {fmt(self.change('DXY', 5), sign=True)}%, a US10Y {fmt(self.rate_changes(5)[0], 1, True)} pb."
        }
        context = ""
        if self.winner == "Headline Risk":
            risk = self.wire["risk_summary"]
            context = f"Wskaźnik RSS wynosi {fmt(risk['headline_risk_score'], 1)}/100. "
            if self.zone and self.zones[self.zone]:
                context += f"Najwięcej wzmianek ma kategoria „{self.zone}” ({self.zones[self.zone]}). "
        thesis = (f"{asset} odbiega od średniej najsilniej w całym zestawie (z = {fmt(self.z, sign=True)}, {window}). "
                  + context + angles[self.mode])
        return title, thesis

    def rules(self):
        v, c, b, m = self.v, self.change, self.breadth, self.macro
        ten, slope = self.rate_changes()
        hy = self.credit["hy_oas_z20d"]
        vrp = self.options["vrp"]["ndx_iv_rv20_spread"]
        risk = self.wire["risk_summary"]["headline_risk_score"]
        zone = self.zone
        return [
            (ten > 0 and c("NDX") < c("SPX"),
             f"Wzrost US10Y o {fmt(ten, 1)} pb podnosi stopę dyskontową. NDX ustępuje szerokiemu rynkowi.",
             "Droższy pieniądz obniża dzisiejszą wartość odległych zysków. Przy wyższej rentowności dziesięciolatek NDX wypada słabiej od SPX."),
            (slope > 0 and c("RUT") > c("SPX"),
             f"Krzywa 2s10s wystromiła się o {fmt(slope, 1)} pb. Przewaga RUT nad SPX pasuje do poprawy oczekiwań dla mniejszych firm.",
             "Wraz ze wzrostem różnicy między US10Y i US2Y przewagę zyskują małe spółki. O trwałości tego ruchu wiele powiedzą koszty kredytu."),
            (c("DXY") > 0 and c("EURUSD") < 0,
             "Dolar zyskuje, a EUR/USD spada. Dla importerów ze strefy euro oznacza to wyższy koszt zakupów w USD przy tej samej cenie towaru.",
             "Spadek EUR/USD pomaga wyjaśnić wzrost DXY. Euro ma duży udział w tym koszyku, więc oba ruchy częściowo opisują to samo."),
            (c("USDPLN") > 0 and c("EURPLN") < c("USDPLN") and c("EURUSD") < 0,
             "Dolar zyskuje do złotego i do euro. Zmiana USD/PLN przewyższa zmianę EUR/PLN.",
             "Wzrost kursu dolara w złotych przewyższa zmianę kursu euro. Zakupy rozliczane w USD drożeją względem tych w EUR."),
            (c("NDX") > c("SPX") and b["mag7_pos_1d"] >= 5,
             f"NDX wyprzedza SPX. W Mag7 przeważają wzrosty ({b['mag7_pos_1d']}/7), co sprzyja indeksowi o dużej wadze technologii.",
             f"Na plusie jest {b['mag7_pos_1d']} spółek Mag7. Ich udział w indeksie pomaga wyjaśnić przewagę NDX nad SPX."),
            (b["sectors_pos_1d"] >= 8 and c("SPX") > 0,
             f"Wzrost SPX obejmuje też branże spoza technologii. Liczba sektorów na plusie wynosi {b['sectors_pos_1d']} z 11.",
             f"Wraz z SPX zyskuje {b['sectors_pos_1d']} sektorów. Wzrost indeksu ma oparcie w wielu branżach."),
            (c("RUT") < c("SPX") and hy > 0,
             "Wyższy od średniej spread HY utrudnia refinansowanie słabszym emitentom. RUT pozostaje za SPX.",
             "Małe spółki ustępują SPX przy podwyższonym koszcie ryzyka kredytowego. Droższe finansowanie może ograniczać ich inwestycje."),
            (v["VIX9D"] > v["VIX"] or v["VIX"] > v["VIX3M"],
             "Inwersja na krzywej VIX podnosi względny koszt krótkiej ochrony. Rynek wyżej wycenia ryzyko bliższego terminu.",
             "Na części krzywej VIX bliższy termin jest droższy. Przedłużenie ochrony zmienia więc koszt ryzyka w przeliczeniu na rok."),
            (v["VIX9D"] <= v["VIX"] <= v["VIX3M"],
             "Krzywa od VIX9D po VIX3M nie opada. Krótka ochrona ma niższą lub równą roczną wycenę zmienności.",
             "VIX9D pozostaje na poziomie VIX lub niżej, a VIX3M nie schodzi pod VIX. Na froncie krzywej brak premii za bliski termin."),
            (v["VXN"] > v["VIX"] and v["SKEW"] >= 140,
             f"Przewaga VXN nad VIX o {fmt(v['VXN']-v['VIX'])} pkt poszerza procentowy zakres NDX. SKEW {fmt(v['SKEW'])} wskazuje też na koszt ochrony przed dużym spadkiem SPX.",
             f"Opcje na NDX wyceniają szerszy ruch procentowy niż opcje na SPX. SKEW na poziomie {fmt(v['SKEW'])} przypomina o asymetrii ryzyka w S&P 500."),
            (vrp < 0,
             f"VRP dla NDX wynosi {fmt(vrp)} pkt proc. Powtórzenie zmienności z ostatnich 20 sesji oznaczałoby większy rozrzut, niż sugeruje VXN.",
             f"VXN jest o {fmt(-vrp)} pkt proc. niżej od RV20. Jeśli tempo wahań się utrzyma, zakres opcyjny może okazać się ciasny."),
            (hy > 0 and self.credit["hyg_lqd_z20d"] < 0,
             "Relacja HYG/LQD schodzi pod średnią przy podwyższonym HY OAS. Rynek żąda wyższej premii za ryzyko słabszych emitentów.",
             "Kredyt niższej jakości traci względem obligacji inwestycyjnych. HY OAS powyżej średniej potwierdza droższe refinansowanie."),
            (c("GOLD", 5) > c("COPPER", 5),
             "Złoto wyprzedza miedź w pięć sesji. Taka relacja może wynikać z popytu na ochronę przy słabszych oczekiwaniach dla przemysłu.",
             "Miedź pozostaje za złotem w ujęciu pięciodniowym. Rynek metali daje mniej wsparcia tezie o przyspieszeniu produkcji."),
            (c("WTI") != 0 and self.zones.get("Bliski Wschód / Ropa", 0) > 0,
             f"Wiadomości z obszaru Bliskiego Wschodu i ropy mogą zmieniać ocenę ryzyka dostaw. Baryłka WTI kosztuje {fmt(v['WTI'])} USD po zmianie o {fmt(c('WTI'), sign=True)}%.",
             f"Przy wiadomościach z Bliskiego Wschodu warto oddzielić ryzyko dostaw od ceny. Dzienna zmiana WTI wynosi {fmt(c('WTI'), sign=True)}%."),
            (m["z4w"] < 0 and m["sofr_iorb"] > 0,
             "Płynność Fed po odjęciu TGA i RRP spada poniżej średniej czterotygodniowej. Premia SOFR nad IORB podnosi koszt finansowania repo.",
             "Dodatni spread SOFR względem IORB zbiega się z mniejszym zasobem płynności netto. Taki układ może utrudniać utrzymanie dźwigni."),
            (bool(self.recent and zone and self.zones[zone] and risk >= 30),
             f"W ostatnich czterech godzinach dotarły nowe wiadomości. W RSS najwięcej wzmianek geopolitycznych ma strefa {zone}. Niespodziewany komunikat może zwiększyć ryzyko luki.",
             f"Przy wyniku RSS {fmt(risk, 1)}/100 źródłem ryzyka nagłego przeszacowania są kolejne komunikaty. Najczęściej oznaczana strefa to {zone}.")
        ]

    def causes(self):
        rules = self.rules()
        priority = {"ldn": (2, 3, 12, 13), "ny": (0, 4, 9, 10), "mid": (5, 4, 15, 7),
                    "eod": (1, 6, 10, 11), "weekly": (14, 11, 12, 1)}
        order = dict.fromkeys((*priority[self.mode], *range(len(rules))))
        return [variant(self.now.date(), self.mode, i, rules[i][1:]) for i in order if rules[i][0]]

    def mechanics(self):
        controls = []
        for key in ("SPX", "NDX"):
            rv = self.q[key]["rv20d"]
            if rv <= 0:
                controls.append(f"{key} bez wyceny mnożnika")
                continue
            state = "presja dokładania" if rv <= 10 else "presja redukcji" if rv >= 15 else "neutralnie"
            controls.append(f"{key} przy RV20 {fmt(rv)}% ma mnożnik {fmt(12/rv)}x ({state})")
        groups = pivot_groups(self.eq, self.cross, self.macro)
        pivots = ". ".join(label.capitalize()+" | "+", ".join(keys) for label, keys in groups.items() if keys)
        skew, vvix = self.v["SKEW"], self.v["VVIX"]
        stress = sum((self.ratio > 1, vvix >= 100, skew >= 150))
        near = any(d is not None and d <= 3 for d in (self.opex, self.quad))
        gamma = ("akceleracja ruchów" if stress >= 2 or self.ratio >= 1.1 else
                 "tłumienie / pinning" if near and not stress else "neutralnie")
        hy, z = self.credit["hy_oas_bp"], self.credit["hy_oas_z20d"]
        spread, liquidity = self.macro["sofr_iorb"], self.macro["z4w"]
        tight = sum((hy >= 450 or z >= 1, spread >= 5, liquidity <= -1))
        squeeze = ("zacisk" if tight >= 2 else "obfita płynność"
                   if hy < 400 and z < 1 and spread < 5 and liquidity >= .5 else "neutralnie")
        return [
            "OBSERVE_ONLY · Mechanika przepływów (nie sygnał). Model opisuje presję przy stałych regułach. Pozycje funduszy i dealerów pozostają nieznane.",
            "Vol-Control / Risk-Parity | Cel 12%, progi 10% i 15%. "+". ".join(controls)+".",
            "CTA Pivot Map | Położenie względem średnich z 20 i 60 sesji, z-score i obsunięcie ze szczytu dzielą rynki na grupy. "+pivots+".",
            f"OPEX / Gamma-Feel | Do Monthly OPEX {fmt(self.opex, 0)} dni, do Quad Witching {fmt(self.quad, 0)} dni. "
            f"VIX9D/VIX wynosi {fmt(self.ratio, 3)}, VVIX {fmt(vvix)}, SKEW {fmt(skew)}. Ocena modelu | {gamma}.",
            f"Credit Squeeze | HY OAS wynosi {fmt(hy, 0)} pb, SOFR względem IORB {fmt(spread, 1, True)} pb. "
            f"Płynność netto Fed (WALCL po odjęciu TGA i RRP) ma z-score {fmt(liquidity, sign=True)} za cztery tygodnie. Ocena modelu | {squeeze}."
        ]

    def edition(self, im, sl):
        v, b = self.v, self.breadth
        ten, slope = self.rate_changes(5 if self.mode == "weekly" else 1)
        rates = (f"US10Y wynosi {fmt(self.ten)}% ({fmt(ten, 1, True)} pb), a 2s10s {fmt(self.macro['2s10s'], 1)} pb "
                 f"({fmt(slope, 1, True)} pb). Zmiany za {'pięć sesji' if self.mode == 'weekly' else 'jedną sesję'} do {self.rates[-1][0]}.")
        date = self.q["NDX"]["as_of"]
        breadth = (f"Mag7 | Na plusie {b['mag7_pos_1d']} z 7, {self.ranking('leaders')}. "
                   f"Sektory | Wzrost w {b['sectors_pos_1d']} z 11, {self.ranking('sectors')}. "
                   f"Nad średnią z 20 sesji znajduje się {b['sectors_above_ma20']} sektorów.")
        if self.mode == "ldn":
            return "Azja i otwarcie DAX", [
                f"Nikkei 225 zmienił się o {fmt(self.change('N225'), sign=True)}%. Punktem odniesienia dla Frankfurtu jest DAX "
                f"na poziomie {fmt(v['DAX'])} pkt ({fmt(self.change('DAX'), sign=True)}%, odczyt z {self.q['DAX']['as_of']}).",
                f"EUR/USD wynosi {fmt(v['EURUSD'], 4)}, USD/PLN {fmt(v['USDPLN'], 4)}, a EUR/PLN {fmt(v['EURPLN'], 4)}. "
                f"Na rynku surowców zmiany za sesję wynoszą {self.moves('GOLD WTI COPPER')}.",
                "W kalendarzu Europy i USA zestawiamy termin decyzji EBC z publikacjami NFP, CPI i decyzją Fed. Tabela podaje czas polski i UTC."
            ]
        if self.mode == "ny":
            return "Otwarcie USA i ryzyko w technologii", [
                f"Ostatni odczyt NDX pochodzi z {date}. Zmiany indeksów USA i funduszu półprzewodników za sesję wynoszą {self.moves('NDX SPX RUT SMH')}. "
                f"W Mag7 na plusie jest {b['mag7_pos_1d']} spółek. W tej grupie {self.ranking('leaders')}.",
                rates, f"VXN przewyższa VIX o {fmt(v['VXN']-v['VIX'], sign=True)} pkt." if v["VXN"] > v["VIX"] else
                f"Różnica VXN względem VIX wynosi {fmt(v['VXN']-v['VIX'], sign=True)} pkt.",
                f"Strefa stopa dla {sl} USD na jednym kontrakcie to {fmt(sl/2, 0)} pkt MNQ i {fmt(sl/5, 0)} pkt MES. "
                f"To odpowiednio {fmt(sl/2/im[0]*100, 1)}% i {fmt(sl/5/im[1]*100, 1)}% jednodniowego ruchu implikowanego indeksów."
            ]
        if self.mode == "mid":
            local = self.stamp.astimezone(NY)
            intraday = date == local.date().isoformat() and 570 <= local.hour*60+local.minute < 960
            phase = "Odczyt w trakcie sesji NY" if intraday else "Brak notowań z połowy bieżącej sesji. Ostatni dostępny odczyt NDX"
            return "Połowa sesji i rotacja sektorów", [
                f"{phase} z {date}. Zmiany od poprzedniego zamknięcia wynoszą {self.moves('NDX SPX RUT')}.",
                breadth, rates, f"VIX9D zmienił się o {fmt(self.change('VIX9D'), sign=True)}%. "
                f"W ciągu czterech godzin do wydania w RSS pojawiło się {len(self.recent)} pozycji. "
                + ("Najnowsze tytuły znajdują się w serwisie poniżej." if self.recent else "Czekamy na kolejne publikacje.")
            ]
        if self.mode == "eod":
            return "Wall Street | Post-Mortem i Implied Move", [
                f"Zmiany indeksów za sesję ({date}) wynoszą {self.moves('NDX SPX RUT')}. "
                "Porównujemy moduł zmiany procentowej z poprzednią roczną wyceną zmienności podzieloną przez pierwiastek z 252.",
                *post_mortem(self.eq, self.options, self.stamp), breadth, rates,
                f"Na otwarcie Azji przechodzi pytanie, czy jen i ropa utrzymają kierunek ostatnich zmian ({self.moves('USDJPY WTI')}). "
                f"Punktem odniesienia dla Tokio jest Nikkei 225 na poziomie {fmt(v['N225'])} pkt."
            ]
        pulse = self.macro["macro_pulse"]
        end = self.now+timedelta(days=7)
        events = [f"{e['category']} {e['date_utc'][:10]}" for e in self.calendar if datetime.fromisoformat(e["date_utc"]) < end]
        auctions = [e for e in self.calendar if e["category"].startswith("UST")]
        auction = f"{auctions[0]['category']} w dniu {auctions[0]['date_utc'][:10]}" if auctions else "brak terminu"
        return "Mapa tygodnia i aukcje USA", [
            f"Bilans pięciu sesji | {self.moves('NDX SPX RUT DAX N225 DXY GOLD WTI COPPER', 5)}.", rates,
            f"Zmiana zatrudnienia poza rolnictwem (NFP) wyniosła {fmt(pulse['nfp_change_k']['value'], 0, True)} tys. etatów. "
            f"Realny PKB w USA zmienił się o {fmt(pulse['real_gdp_qoq_saar_pct']['value'], 1, True)}% kwartał do kwartału w przeliczeniu na rok. "
            f"Stopa funduszy federalnych wynosi {fmt(pulse['fedfunds_pct']['value'])}%.",
            "W kalendarzu na siedem dni | "+(", ".join(events) if events else "brak zaplanowanych publikacji w dostępnym zestawie")+f". Najbliższa aukcja skarbowa USA | {auction}. "
            f"Do OPEX pozostaje {fmt(self.opex, 0)} dni."
        ]
