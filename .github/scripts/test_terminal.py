"""Testy terminala V3: wzory zamknięte, niezależne obliczenia w Pythonie i parsery źródeł. Wymaga Pythona i Node."""
import json
import math
import random
import re
import subprocess
import sys
import unittest
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from statistics import NormalDist

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from terminal_pipeline import build_snapshot as snap  # noqa: E402

N = NormalDist()
CHAIN = [
    dict(root="NDX", expiry="2026-12-18", settle_utc="2026-12-18T14:30:00Z", rows=[[24500, 5000, 5000]]),
    dict(root="NDXP", expiry="2026-12-18", settle_utc="2026-12-18T21:00:00Z", rows=[[25000, 100, 0], [24800, 0, 80], [25200, 300, 10], [24000, 5, 900]]),
    dict(root="NDX", expiry="2027-01-15", settle_utc="2027-01-15T14:30:00Z", rows=[[25500, 900, 50], [24000, 40, 1500], [25000, 200, 210]]),
    dict(root="NDXP", expiry="2027-06-30", settle_utc="2027-06-30T20:00:00Z", rows=[[25000, 9000, 9000]])]
SCRIPT = r"""
const T=require('./assets/js/terminal-math.js'), Q=require('./assets/js/quant-core.js');
const chain=CHAIN_JSON, par={r:.042,q:.0075,sigma:.2}, S=25000, session='2026-12-18';
const series=T.liveSeries(chain,session,45), strikes=T.gexByStrike(series,S,par);
const days=[];for(let d='2024-01-01';d<'2031-01-01';d=T.shift(d,1)) if(!T.isSession(d)&&![0,6].includes(new Date(d).getUTCDay())||T.isSession(d)&&T.closeMinute(d)===780) days.push(d+':'+(T.isSession(d)?'skrót':'święto'));
const shocks=Array.from({length:401},(_,i)=>.85*Math.tan(Math.PI*((i+.5)/401-.5)*.8)/1.6+.4);
const plain=T.grains({S,sigma:.2,days:5,n:20000,seed:3}), real=T.grains({S,sigma:.2,days:1,n:20000,seed:4,shocks});
const ends=(g)=>Array.from({length:g.n},(_,i)=>Math.log(g.path[(i+1)*g.width-1]/S));
const rnd=Q.mulberry32(9), base=Array.from({length:60},()=>Array.from({length:6},()=>rnd()-.5)), rows=base.map(r=>[r[0],r[0]+.3*r[1],r[2],r[2]+.3*r[3],r[4],r[5]]);
const C=T.correlation(rows), emb=T.embed(C,Q.jacobiEigen), turn=[[.6,.8,0],[-.8,.6,0],[0,0,-1]];
const turned=emb.points.map(p=>[0,1,2].map(j=>p[0]*turn[0][j]+p[1]*turn[1][j]+p[2]*turn[2][j])), back=T.alignMap(turned,emb.points);
const noise=Array.from({length:60},()=>Array.from({length:40},()=>rnd()-.5));
const well=z=>{let s=0;for(let i=0;i<3000;i++) s+=T.wellDensity((i+.5)/3000,z)/3000;return s;};
const m=T.metaorders({});
console.log(JSON.stringify({
 days, active:['2026-12-18T20:59:00Z','2026-12-18T21:00:00Z','2026-12-24T17:59:00Z','2026-12-24T18:01:00Z','2026-07-02T19:59:00Z','2026-12-25T15:00:00Z'].map(x=>T.activeSession(new Date(x))),
 anchors:T.flowAnchors('2026-12-24',{fomc:['2027-01-27'],nfp:['2027-01-08']},2),
 between:[T.sessionsBetween('2026-12-24','2026-12-28'),T.sessionsBetween('2026-12-28','2026-12-24'),T.sessionsBetween('2026-12-28','2026-12-28')],
 r:T.sofrContinuous(4.19), gamma:T.bsGamma(100,95,.25,.05,.01,.2), live:series.map(e=>[e.root,e.expiry,e.hours]),
 net:T.netGex(series,S,par), byStrike:strikes.reduce((s,x)=>s+x.call-x.put,0), flip:T.gammaFlip(series,S,par), noflip:T.gammaFlip([{T:.1,rows:[[25000,100,0]]}],S,par),
 desk:(({call,put,cases})=>({call,put,cases}))(T.gexDesk(chain,session,S,par)),
 wall:[T.wall([{K:101,call:10,put:0},{K:110,call:9,put:0},{K:160,call:12,put:0},{K:104,call:11,put:0}],100,'call',{window:.7,half:5}),T.wall([{K:120,call:9,put:0}],100,'call')],
 cone:T.cone(25000,.2,5,25500), race:[.02,.0499,.05,.1,.3,.7,1.5,6].map(z=>T.barrierRace(10,30*z)), be:[T.breakEven(25,2,3.88),T.breakEven(10,2,3.88)],
 wells:[.02,.1,.4,1].map(well), sharp:Array.from({length:300},(_,i)=>T.wellDensity((i+.5)/300,.012)),
 rs:T.rogersSatchell([[100,103,99,102],[102,102.5,100,101]]), fwd:[T.forwardVol(9,14,30,16),T.forwardVol(9,40,30,16)],
 C, eff:T.effectiveMarkets(C,60), one:T.effectiveMarkets([[1,1],[1,1]],60).effective, ident:T.effectiveMarkets([[1,0,0],[0,1,0],[0,0,1]],60).effective,
 noise:T.effectiveMarkets(T.correlation(noise),60), self:T.overlap(C,C), share:emb.share, slip:Math.max(...back.flatMap((p,i)=>p.map((x,j)=>Math.abs(x-emb.points[i][j])))),
 tree:T.spanningTree(C), pct:T.percentile([1,2,3,4],2.5), strength:T.strength([.01,-.01,.01,-.01,.02,.02],2),
 aligned:T.alignedReturns(['2026-12-23','2026-12-24','2026-12-25','2026-12-28'],{A:[100,110,111,121],B:[50,50,51,null]}),
 plain:ends(plain), real:ends(real), shocks, odds:[25500,24000].map(K=>[T.grainOdds(plain,K),T.cone(S,.2,5,K)]),
 vwap:T.vwapIllusion({paths:6000}), orb:T.orb(108,100,110),
 ofi:T.ofiStep({bid:25100,bidSize:12,ask:25100.25,askSize:9},{bid:25100,bidSize:17,ask:25100.5,askSize:6}), lift:T.ofiStep({bid:1,bidSize:4,ask:2,askSize:5},{bid:1.5,bidSize:7,ask:2,askSize:3}),
 split:T.flowSplit(100,10,150,6), impact:[.01,.04].map(s=>T.squareRootImpact(s,1)), trend:T.varianceRatio(m.permanent,64), calm:T.varianceRatio(m.surprise,64), memory:m.memory[10],
 states:[[0,0],[0,19],[19,0],[15,15]].map(([a,b])=>T.marketState(a,b,20))
}));
""".replace("CHAIN_JSON", json.dumps(CHAIN))


def reference_gamma(s, k, t, r, q, sigma):
    """Gamma z drugiej różnicy ceny opcji: nie korzysta ze wzoru testowanego w JavaScript."""
    def price(x):
        d = (math.log(x/k)+(r-q+sigma**2/2)*t)/(sigma*math.sqrt(t))
        return x*math.exp(-q*t)*N.cdf(d)-k*math.exp(-r*t)*N.cdf(d-sigma*math.sqrt(t))
    h = s*2e-4
    return (price(s+h)-2*price(s)+price(s-h))/h**2


def reference_race(z):
    """Metoda odbić zamiast szeregu Fouriera. Studnia [0,3], start w 1, sigma okna 3z."""
    s = 3*z

    def cross(a, b):
        """Szansa, że pierwsza dotknięta bariera leży w odległości a, a druga po przeciwnej stronie w odległości b."""
        width = a+b
        return sum(2*N.cdf(-(a+2*n*width)/s)-2*N.cdf(-(a+2*n*width+2*b)/s) for n in range(60))
    return cross(1, 2), cross(2, 1)


class Formulas(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", "-"], input=SCRIPT, text=True, capture_output=True, cwd=ROOT, check=False)
        if run.returncode:
            raise AssertionError(run.stderr)
        cls.js = json.loads(run.stdout)

    def test_calendar_matches_python(self):
        expected = []
        d = date(2024, 1, 1)
        while d < date(2031, 1, 1):
            if d.weekday() < 5 and not snap.is_session(d):
                expected.append(f"{d}:święto")
            elif snap.is_session(d) and snap.close_time(d) == 13:
                expected.append(f"{d}:skrót")
            d += timedelta(days=1)
        self.assertEqual(self.js["days"], expected)
        # Daty z ogłoszeń NYSE, a nie z reguły.
        for known in ("2026-04-03:święto", "2026-07-03:święto", "2026-11-27:skrót", "2026-12-24:skrót", "2027-06-18:święto", "2027-12-24:święto"):
            self.assertIn(known, expected)
        self.assertNotIn("2027-12-31:święto", expected)
        self.assertEqual(self.js["between"], [1, -1, 0])

    def test_active_session(self):
        expected = ["2026-12-18", "2026-12-21", "2026-12-24", "2026-12-28", "2026-07-02", "2026-12-28"]
        self.assertEqual(self.js["active"], expected)
        self.assertEqual(snap.active_session(datetime(2026, 12, 24, 18, 1, tzinfo=UTC)), date(2026, 12, 28))

    def test_flow_anchors(self):
        a = self.js["anchors"]
        self.assertEqual(a["L1"], ["2027-01-15"])
        self.assertEqual(a["L2"], ["2026-12-31", "2027-01-04", "2027-01-29", "2027-02-01"])
        self.assertEqual(a["N2"], ["2026-12-31", "2027-01-29"])
        self.assertEqual(a["B1"], a["N2"])
        self.assertEqual(a["N5"], ["2027-01-15"])
        self.assertEqual(a["N1"][:4], ["2026-12-24", "2026-12-31", "2027-01-15", "2027-02-12"])
        self.assertEqual(a["L3"], ["2027-01-08", "2027-01-27"])

    def test_gamma_and_net_exposure(self):
        self.assertAlmostEqual(self.js["gamma"], reference_gamma(100, 95, .25, .05, .01, .2), places=6)
        self.assertAlmostEqual(self.js["r"], 365*math.log(1+.0419/360), places=12)
        # NDX z rozliczeniem na otwarciu już wygasł, a czerwiec leży poza 45 dniami.
        self.assertEqual(self.js["live"], [["NDXP", "2026-12-18", 6.5], ["NDX", "2027-01-15", 672]])
        total = 0
        for hours, rows in ((6.5, CHAIN[1]["rows"]), (672, CHAIN[2]["rows"])):
            for k, call, put in rows:
                total += reference_gamma(25000, k, hours/8760, .042, .0075, .2)*(call-put)*100*25000**2*.01
        self.assertLess(abs(self.js["net"]/total-1), 2e-3)
        self.assertLess(abs(self.js["byStrike"]/self.js["net"]-1), 1e-9)

    def test_walls_and_flip(self):
        def exposure(x):
            return sum(reference_gamma(x, k, hours/8760, .042, .0075, .2)*(call-put) for hours, rows in ((6.5, CHAIN[1]["rows"]), (672, CHAIN[2]["rows"]))
                       for k, call, put in rows)
        flip = self.js["flip"]
        self.assertLess(exposure(flip-15)*exposure(flip+15), 0)
        self.assertIsNone(self.js["noflip"], "Brak zmiany znaku nie może dać fałszywego poziomu")
        # Ceny wykonania w próbce dzieli ponad 50 pkt, więc klaster to pojedyncza cena.
        for side, column, allowed in (("call", 1, lambda k: k >= 25000), ("put", 2, lambda k: k <= 25000)):
            size = {}
            for hours, rows in ((6.5, CHAIN[1]["rows"]), (672, CHAIN[2]["rows"])):
                for row in rows:
                    if allowed(row[0]):
                        size[row[0]] = size.get(row[0], 0)+reference_gamma(25000, row[0], hours/8760, .042, .0075, .2)*row[column]
            order = sorted(size, key=size.get, reverse=True)
            found = self.js["desk"][side]
            self.assertEqual(found["level"], order[0], side)
            self.assertAlmostEqual(found["ratio"], size[order[0]]/size[order[1]], places=2)
            self.assertEqual(found["tentative"], found["ratio"] < 1.25)
        self.assertEqual([c["name"] for c in self.js["desk"]["cases"]], ["7 dni", "45 dni", "90 dni", "sigma 16%", "sigma 25%"])
        best, nothing = self.js["wall"]
        self.assertEqual((best["level"], best["total"], best["tentative"]), (104, 21, False))
        self.assertIsNone(nothing)

    def test_barrier_race(self):
        for z, race in zip((.02, .0499, .05, .1, .3, .7, 1.5, 6), self.js["race"], strict=True):
            stop, target = reference_race(z)
            self.assertAlmostEqual(race["sl"], stop, places=8, msg=f"z={z}")
            self.assertAlmostEqual(race["tp"], target, places=8, msg=f"z={z}")
            self.assertGreaterEqual(min(race["sl"], race["tp"], race["none"]), -1e-10)
        self.assertAlmostEqual(self.js["race"][-1]["sl"], 2/3, places=9)
        self.assertAlmostEqual(self.js["race"][-1]["tp"], 1/3, places=9)
        self.assertAlmostEqual(self.js["be"][0], (2*25+3.88)/(6*25), places=12)
        self.assertAlmostEqual(self.js["be"][1], (2*10+3.88)/(6*10), places=12)

    def test_well_density_conserves_probability(self):
        # Masa, która została w studni, musi równać się szansie, że żadna bariera nie padła.
        for z, mass in zip((.02, .1, .4, 1), self.js["wells"], strict=True):
            stop, target = reference_race(z)
            self.assertAlmostEqual(mass, 1-stop-target, places=4, msg=f"z={z}")
        peak = max(self.js["sharp"])
        self.assertLess(max(v for i, v in enumerate(self.js["sharp"]) if abs((i+.5)/300-1/3) > .1), 1e-3*peak, "Ucięty szereg faluje")

    def test_diffusion(self):
        sd = .2*math.sqrt(5/252)
        d = math.log(25500/25000)/sd
        self.assertAlmostEqual(self.js["cone"]["above"], 1-N.cdf(d), places=6)
        self.assertAlmostEqual(self.js["cone"]["touch"], 2*(1-N.cdf(d)), places=6)
        self.assertAlmostEqual(self.js["fwd"][0], math.sqrt((16**2*30-14**2*9)/21), places=9)
        self.assertIsNone(self.js["fwd"][1])
        rs = sum(math.log(h/c)*math.log(h/o)+math.log(low/c)*math.log(low/o) for o, h, low, c in ((100, 103, 99, 102), (102, 102.5, 100, 101)))
        self.assertAlmostEqual(self.js["rs"], math.sqrt(rs), places=12)

    def test_grains(self):
        x = self.js["plain"]
        sd = .2*math.sqrt(5/252)
        self.assertLess(abs(sum(x)/len(x)), 4*sd/math.sqrt(len(x)))
        self.assertLess(abs(math.sqrt(sum(v*v for v in x)/len(x))/sd-1), .02)
        for grains, cone in self.js["odds"]:
            self.assertLess(abs(grains["above"]-cone["above"]), .012)
            self.assertLess(abs(grains["touch"]-cone["touch"]), .015)
        # Ziarna z prawdziwych dni odtwarzają zmierzony kształt, nie krzywą Gaussa.
        shocks, daily = self.js["shocks"], .2/math.sqrt(252)
        m = sum(shocks)/len(shocks)
        want, got = sorted(v-m for v in shocks), sorted(v/daily for v in self.js["real"])
        for p in (.02, .1, .5, .9, .98):
            self.assertLess(abs(got[int(p*len(got))]-want[int(p*len(want))]), .09, f"kwantyl {p}")

    def test_market_state_geometry(self):
        c, n = self.js["C"], 6
        self.assertAlmostEqual(self.js["eff"]["effective"], n*n/sum(v*v for row in c for v in row), places=9)
        self.assertAlmostEqual(self.js["one"], 1)
        self.assertAlmostEqual(self.js["ident"], 3)
        self.assertLess(abs(self.js["noise"]["effective"]/self.js["noise"]["noise"]-1), .1, "Czysty szum ma trafić w sufit szumu")
        self.assertAlmostEqual(self.js["self"], 1)
        self.assertLess(self.js["slip"], 1e-6, "Obrót mapy musi być odwracalny")
        self.assertTrue(0 < self.js["share"] <= 1)
        tree = self.js["tree"]
        self.assertEqual(len(tree), n-1)
        self.assertEqual({e["b"] for e in tree}, {1, 2, 3, 4, 5})
        pairs = {frozenset((e["a"], e["b"])) for e in tree}
        self.assertTrue({frozenset((0, 1)), frozenset((2, 3))} <= pairs)
        aligned = self.js["aligned"]
        self.assertEqual(aligned["days"], ["2026-12-24"], "Święto i niepełny dzień nie tworzą sesji")
        self.assertAlmostEqual(aligned["rows"][0][0], math.log(1.1))
        self.assertEqual(self.js["pct"], .5)
        self.assertAlmostEqual(self.js["strength"], .04/(math.sqrt(.0012/6)*math.sqrt(2)))

    def test_microstructure(self):
        v = self.js["vwap"]
        self.assertTrue(.94 < v["touch"] < .97)
        self.assertLess(abs(v["mean"]), 4*v["se"], "Bez przewagi średni wynik to zero")
        self.assertAlmostEqual(self.js["orb"], .8)
        self.assertEqual(self.js["ofi"], dict(dBid=5, dAsk=-9, ofi=14))
        self.assertEqual(self.js["lift"], dict(dBid=7, dAsk=-2, ofi=9))
        s = self.js["split"]
        self.assertAlmostEqual(s["pressure"]+s["fragility"], s["total"])
        self.assertAlmostEqual(math.exp(s["total"]), 2.5)
        self.assertAlmostEqual(self.js["impact"][1]/self.js["impact"][0], 2)
        self.assertGreater(self.js["trend"], 3)
        self.assertLess(abs(self.js["calm"]-1), .25)
        self.assertGreater(self.js["memory"], .05)
        self.assertEqual([s["name"] for s in self.js["states"]], ["Ekspansja", "Próżnia", "Wysiłek bez efektu", "Cisza"])
        self.assertEqual(self.js["states"][0]["rarity"], 21)


class Sources(unittest.TestCase):
    @staticmethod
    def row(root, day, strike, call, put, kinds="C P", cents="000"):
        return f"{root:<8}{day:%Y}  {day.month:>2}  {day.day:>2}  {strike:>6} {cents}  {kinds:<4} {call:>8} {put:>8}  100000"

    def test_occ(self):
        session, near, monthly = date(2026, 12, 24), date(2026, 12, 28), date(2027, 1, 15)
        rows = ["Series/contract nagłówek", self.row("NDXP", near, 28000, 7, 9), self.row("NDXP", near, 28000, 70, 90),
                self.row("2NDX", near, 28000, 1000, 0), self.row("4NDX", near, 28000, 1000, 0), self.row("NDX", session, 28000, 50, 50),
                self.row("NDXP", session, 28100, 3, 4), self.row("NDX", monthly, 27000, 11, 0, "C"), self.row("NDX", monthly, 27100, 0, 0),
                self.row("NDXP", date(2027, 6, 30), 28000, 5, 5), self.row("NDXP", near, 28050, 2, 1, cents="500")]
        rows += [self.row("NDX", monthly, 20000+10*i, i+1, 1) for i in range(110)]
        chain, stats = snap.parse_occ("\n".join(rows), session)
        found = {(e["root"], e["expiry"]): e for e in chain}
        self.assertEqual(set(found), {("NDXP", "2026-12-24"), ("NDXP", "2026-12-28"), ("NDX", "2027-01-15")})
        self.assertEqual(found["NDXP", "2026-12-28"]["rows"], [[28000, 7, 9], [28050.5, 2, 1]], "Pierwszy wiersz wygrywa z duplikatem")
        self.assertEqual(found["NDXP", "2026-12-24"]["settle_utc"], "2026-12-24T18:00:00Z", "Skrócona sesja kończy się o 13:00 ET")
        self.assertEqual(found["NDX", "2027-01-15"]["settle_utc"], "2027-01-15T14:30:00Z")
        self.assertIn([27000, 11, 0], found["NDX", "2027-01-15"]["rows"])
        self.assertEqual((stats["foreign"], stats["duplicates"], stats["skipped"], stats["single_letter"]), (2, 1, 1, 1))
        with self.assertRaises(ValueError):
            snap.parse_occ("\n".join(rows[:12]), session)

    def test_series_files(self):
        self.assertEqual(snap.parse_fred("observation_date,DGS10\n2026-12-22,4.9\n2026-12-23,.\n2026-12-24,\n"), {"2026-12-22": 4.9})
        with self.assertRaises(ValueError):
            snap.parse_fred("observation_date,DGS10\n")
        start = date(2020, 1, 1)
        text = "DATE,OPEN,HIGH,LOW,CLOSE\n"+"\n".join(f"{start+timedelta(days=i):%m/%d/%Y},1,1,1,{20+i % 5}" for i in range(1200))
        rows = snap.parse_cboe(text)
        self.assertEqual((len(rows), rows["2020-01-02"]), (1200, 21))
        with self.assertRaises(ValueError):
            snap.parse_cboe(text[:4000])
        noon = [int(datetime(2026, 12, d, 17, tzinfo=UTC).timestamp()) for d in (23, 24, 26, 28)]
        spark = snap.parse_spark(dict(timestamp=noon, close=[1.23456789, None, 5, 9]), "America/New_York", date(2026, 12, 26))
        self.assertEqual(spark, {"2026-12-23": 1.23457}, "Bez luk, weekendów i dnia w toku")

    def test_quarters(self):
        def fact(start, end, val):
            return dict(start=start, end=end, val=val)
        rows = [fact("2025-01-01", "2025-03-31", 10), fact("2025-10-01", "2025-12-31", 14), fact("2026-01-01", "2026-03-31", 15),
                fact("2024-01-01", "2024-12-31", 40), fact("2024-01-01", "2024-09-30", 28), dict(end="2026-03-31", val=999)]
        q = snap.quarters(rows)
        self.assertEqual(q[date(2024, 12, 31)], 12, "Czwarty kwartał to rok minus dziewięć miesięcy")
        self.assertEqual(snap.growth([rows, []]), ("2026-03-31", 50.0))
        self.assertEqual(snap.growth([[]]), (None, None))
        self.assertEqual(snap.growth([[fact("2025-01-01", "2025-03-31", -3), fact("2026-01-01", "2026-03-31", 4)]]), ("2026-03-31", None),
                         "Zmiana procentowa od straty nie ma sensu")

    def test_weekly_positions(self):
        start = date(2025, 1, 7)
        net = {(start+timedelta(days=7*i)).isoformat(): float(i % 2) for i in range(60)}
        move = snap.weekly(net)
        self.assertEqual((move["now"], move["was"], move["z"], move["before"]), (1, 0, 1, (start+timedelta(days=7*58)).isoformat()))
        self.assertIsNone(snap.weekly(dict(list(net.items())[:20])))
        # Dodatkowy raport w środku tygodnia nie może udawać tygodniowej zmiany.
        net[(start+timedelta(days=7*59+2)).isoformat()] = 5.
        self.assertEqual(snap.weekly(net)["before"], (start+timedelta(days=7*58)).isoformat())

    def test_calibration_recovers_known_world(self):
        # Świat, w którym VXN ma rację co do kształtu, ale zawyża zmienność o ćwierć.
        rng, d, price, ndx, vxn = random.Random(5), date(2010, 1, 4), 1000., {}, {}
        for i in range(4200):
            level = 20+6*math.sin(i/90)
            ndx[d.isoformat()], vxn[d.isoformat()] = price, level
            price *= math.exp(rng.gauss(0, level/125/math.sqrt(252)))
            d += timedelta(days=1)
        vols = {k: vxn for k in snap.VOLS}
        c = snap.calibrate(ndx, vols)
        self.assertLess(abs(c["cover"][1]["one"]-(2*N.cdf(1.25)-1)), .02)
        self.assertLess(abs(c["cover"][1]["sd"]-.8), .02)
        self.assertLess(abs(c["cover"][5]["one"]-(2*N.cdf(1.25)-1)), .04)
        self.assertEqual(c["cover"][5]["n"], (4200-5)//5)
        cut = [N.inv_cdf(i/20) if 0 < i < 20 else math.copysign(40, i-10) for i in range(21)]
        for i, share in enumerate(c["cover"][1]["pit"]):
            self.assertLess(abs(share-20*(N.cdf(1.25*cut[i+1])-N.cdf(1.25*cut[i]))), .3, f"przedział {i}")
        self.assertLess(abs(c["race"]["rows"][0]["bias"]-1.25), .04)
        self.assertLess(sum(abs(v) > c["memory"]["noise"] for v in c["memory"]["ret"]), 9, "Losowe zwroty nie mają pamięci")
        self.assertEqual((len(c["z"]), len(c["ranks"]["VIX"]), len(c["memory"]["size"])), (401, 101, 60))
        self.assertEqual(c["z"], sorted(c["z"]))

    def test_event_power(self):
        d0, price, ndx, dates = date(2025, 1, 1), 100., {}, set()
        for i in range(200):
            d = (d0+timedelta(days=i)).isoformat()
            big = i % 20 == 10
            price *= math.exp(.03 if big else .01*(-1)**i)
            ndx[d] = price
            if big:
                dates.add(d)
        power = snap.event_power(ndx, dates)
        self.assertEqual((power["x"], power["n"]), (3, 10))
        self.assertIsNone(snap.event_power(ndx, set(sorted(dates)[:7])), "Siedem przypadków to za mało")

    def test_tape(self):
        days = []
        d = date(2026, 11, 2)
        while len(days) < 23:
            if snap.is_session(d) and snap.close_time(d) == 16:
                days.append(d)
            d += timedelta(days=1)
        t, high, low, volume = [], [], [], []
        for i, day in enumerate(days):
            for minute in range(570, 960, 5):
                t.append(int((snap.eastern(day, 0)+timedelta(minutes=minute)).timestamp()))
                low.append(100.)
                high.append(100.+(50 if i == 22 and minute == 600 else 1+i))
                volume.append(9999 if i == 22 and minute == 600 else 100)
        obj = dict(chart=dict(result=[dict(timestamp=t, indicators=dict(quote=[dict(high=high, low=low, volume=volume)]))]))
        after = snap.eastern(days[-1], 16)+timedelta(minutes=1)
        tape = snap.parse_tape(obj, after)
        self.assertEqual((tape["as_of"], len(tape["bins"])), (days[-1].isoformat(), 78))
        self.assertEqual(dict((b[0], b[1:]) for b in tape["bins"])["10:00"], [0, 0, 50, 9999])
        self.assertEqual(snap.parse_tape(obj, after-timedelta(hours=2))["as_of"], days[-2].isoformat(), "Trwająca sesja czeka na zamknięcie")

    def test_gdelt(self):
        points = [dict(date=f"{date(2026, 1, 1)+timedelta(days=i//2):%Y%m%d}T{12*(i % 2):02d}0000Z", value=i % 2) for i in range(80)]
        rows = snap.parse_gdelt(dict(timeline=[dict(data=points)]))
        self.assertEqual((len(rows), rows[0]), (39, ["2026-01-01", .5]))

    def test_missing_source_never_becomes_a_number(self):
        def fail(_):
            raise OSError("brak sieci")
        good = {k: (lambda _: dict(as_of="2026-12-23", value=1)) for k in snap.SOURCES}
        now = datetime(2026, 12, 24, 20, tzinfo=UTC)
        old = snap.build(now-timedelta(days=1), {}, good)
        carried = snap.build(now, old, dict(good, OCC=fail))
        self.assertEqual(carried["sources"]["OCC"]["status"], "carried")
        self.assertEqual(carried["sources"]["OCC"]["fetched_utc"], "2026-12-23T20:00:00Z", "Kopia zachowuje pierwotny czas pobrania")
        empty = snap.build(now, {}, dict(good, OCC=fail))
        self.assertEqual((empty["sources"]["OCC"]["status"], empty["data"]["OCC"]), ("missing", None))
        self.assertEqual(empty["sources"]["VXN"]["status"], "ok")


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT/"terminal.html").read_text(encoding="utf8")
        cls.js = {k: (ROOT/f"assets/js/{k}.js").read_text(encoding="utf8") for k in ("terminal", "terminal-math", "quant-visuals")}

    def test_every_id_exists(self):
        ids = set(re.findall(r'id="dlq-([\w-]+)"', self.html))
        ids |= set(re.findall(r"\.id='dlq-(\w+)'", self.js["terminal"]))
        used = set(re.findall(r"\$\('([\w-]+)'\)|(?<![\w.])(?:set|metrics|kpis|table|choices)\('([\w-]+)'", self.js["terminal"]))
        used = {a or b for a, b in used} | set(re.findall(r"V\.\w+\('([\w-]+)'", self.js["terminal"]))
        self.assertEqual(sorted(used-ids), [], "Skrypt odwołuje się do nieistniejącego elementu")
        canvases = set(re.findall(r'<canvas id="dlq-([\w-]+)"', self.html))
        self.assertEqual(sorted(k for k in canvases if f"'{k}'" not in self.js["terminal"]), [], "Płótno, którego nikt nie rysuje")

    def test_every_panel_declares_provenance(self):
        for name, body in re.findall(r'<article class="[^"]*" id="dlq-p-([\w-]+)">(.*?)</article>', self.html, re.S):
            head = body[:body.index("</header>")]
            self.assertRegex(head, r'data-kind="(eod|est|observe|live)"', f"{name} bez etykiety pochodzenia")

    def test_citations(self):
        known = set(re.findall(r"- \{ id: (\w+),", (ROOT/"_data/terminal.yml").read_text(encoding="utf8")))
        asked = {k for ids in re.findall(r'terminal-cite\.html ids="([^"]+)"', self.html) for k in ids.split()}
        self.assertEqual(sorted(asked-known), [])

    def test_ledger(self):
        text = (ROOT/"_data/terminal.yml").read_text(encoding="utf8")
        self.assertIn("124", text)
        for refuted in ("Vol-Control", "LQD", "WM/R", "VIX/VIX3M"):
            self.assertIn(refuted, text)

    def test_safe_and_silent(self):
        for name, code in self.js.items():
            for banned in ("innerHTML", "outerHTML", "eval(", "document.write", "console.log", "debugger"):
                self.assertNotIn(banned, code, name)
        self.assertNotIn("Math.random", self.js["terminal-math"], "Symulacje mają być odtwarzalne")

    def test_snapshot(self):
        doc = json.loads((ROOT/"terminal/data/snapshot.json").read_text(encoding="utf8"))
        self.assertEqual(doc["schema"], snap.SCHEMA)
        self.assertEqual(list(doc["sources"]), list(snap.SOURCES))
        for name, source in doc["sources"].items():
            self.assertIn(source["status"], ("ok", "carried", "missing"))
            self.assertEqual(source["status"] == "missing", doc["data"][name] is None, name)
            if source["status"] != "missing":
                self.assertRegex(source["fetched_utc"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
                self.assertLessEqual(source["as_of"], (datetime.now(UTC)+timedelta(days=1)).date().isoformat())


if __name__ == "__main__":
    unittest.main()
