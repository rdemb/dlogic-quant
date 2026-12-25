"""Testy terminala V4: wzory zamknięte, niezależne obliczenia w Pythonie i parsery źródeł. Wymaga Pythona i Node."""
import hashlib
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
// Rozkład pomiarowy z grubym lewym ogonem, znany z góry dla 1, 5 i 21 sesji.
const u=Array.from({length:101},(_,i)=>i/100), shape=(h,k)=>u.map(p=>.01*Math.sqrt(h)*k*(p<.5?-((1-2*p)**1.7)*3.1:((2*p-1)**1.4)*2.2));
const table={u,h:Object.fromEntries([1,5,21].map(h=>[h,{q:shape(h,1),hi:u.map(p=>.012*Math.sqrt(h)*2.4*p),lo:u.map(p=>-.013*Math.sqrt(h)*2.6*(1-p))}]))};
// Ekstrema równe zero: dotknięcie nie może wtedy spaść poniżej szansy zamknięcia za poziomem.
const flat=T.law({u,h:Object.fromEntries(Object.entries(table.h).map(([h,x])=>[h,{...x,hi:u.map(()=>0),lo:u.map(()=>0)}]))});
const plain=T.law(null,.2), real=T.law(table), sim=T.grains({S,law:plain,days:5,n:8000,seed:3}), rough=T.grains({S,law:real,days:5,n:8000,seed:4});
const cut=(g,step)=>Array.from({length:g.n},(_,i)=>Math.log(g.path[i*g.width+step]/S));
const share=Array.from({length:46},(_,i)=>i===31?.55:.01);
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
 race:[.02,.0499,.05,.1,.3,.7,1.5,6].map(z=>T.barrierRace(10,30*z)), be:[T.breakEven(25,2,3.88),T.breakEven(10,2,3.88)],
 wells:[.02,.1,.4,1].map(well), sharp:Array.from({length:300},(_,i)=>T.wellDensity((i+.5)/300,.012)),
 rs:T.rogersSatchell([[100,103,99,102],[102,102.5,100,101]]), fwd:[T.forwardVol(9,14,30,16),T.forwardVol(9,40,30,16)],
 C, eff:T.effectiveMarkets(C,60), one:T.effectiveMarkets([[1,1],[1,1]],60).effective, ident:T.effectiveMarkets([[1,0,0],[0,1,0],[0,0,1]],60).effective,
 noise:T.effectiveMarkets(T.correlation(noise),60), self:T.overlap(C,C), share:emb.share, slip:Math.max(...back.flatMap((p,i)=>p.map((x,j)=>Math.abs(x-emb.points[i][j])))),
 tree:T.spanningTree(C), pct:T.percentile([1,2,3,4],2.5), strength:T.strength([.01,-.01,.01,-.01,.02,.02],2),
 aligned:T.alignedReturns(['2026-12-23','2026-12-24','2026-12-25','2026-12-28'],{A:[100,110,111,121],B:[50,50,51,null]}),
 probit:[.001,.16,.5,.975].map(T.probit), gauss:[25500,24000].map(K=>[plain.below(5,Math.log(K/S)),plain.touch(5,Math.log(K/S)),plain.quantile(5,.9),plain.map(5,1)]),
 law:[.25,1,2,5,40].map(t=>[t,real.quantile(t,.1),real.below(t,real.quantile(t,.1)),real.map(t,0),real.touch(t,real.quantile(t,.8)),real.touch(t,real.quantile(t,.2)),flat.touch(t,real.quantile(t,.8))]), table,
 ends:cut(sim,40), middle:cut(sim,12), rough:cut(rough,40), half:cut(rough,8), starts:[...new Set(cut(rough,0))], again:cut(T.grains({S,law:real,days:5,n:50,seed:4}),40), twice:cut(T.grains({S,law:real,days:5,n:50,seed:4}),40),
 globex:['2026-12-24T17:00:00Z','2026-12-24T18:30:00Z','2026-12-27T22:59:00Z','2026-12-28T21:30:00Z','2026-12-28T22:00:00Z','2026-07-06T12:00:00Z','2026-03-08T22:30:00Z','2026-07-03T12:00:00Z'].map(x=>{const g=T.globex(new Date(x));return [g.day,...[g.start,g.cash,g.end].map(t=>new Date(t).toISOString())];}),
 portion:[T.portion(share,0,1380),T.portion(share,930,960),T.portion(share,945,975),T.portion(share,500,500),T.portion(share,-60,30)],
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

    def test_flip_needs_a_sign_change_not_a_zero(self):
        # Kilka minut do wygaśnięcia gamma ze strike'ów odległych o 5% jest w środku dokładnie zerem.
        out = node("""const T=require('./assets/js/terminal-math.js'), S=28000, par={r:0,q:0,sigma:.2};
const flip=rows=>T.gammaFlip([{T:3e-5,rows}],S,par), low=S*.95, high=S*1.05;
console.log(JSON.stringify({mid:T.netGex([{T:3e-5,rows:[[low,9,0],[high,9,0]]}],S,par),
  none:T.gammaFlip([],S,par),cancelled:flip([[S,7,7]]),
  oneSided:[flip([[S,9,0]]),flip([[S,0,9]]),flip([[low,9,0],[high,9,0]]),flip([[low,0,9],[high,0,9]])],
  cross:[flip([[low,0,9],[high,9,0]]),flip([[low,9,0],[high,0,9]])]}));""")
        self.assertEqual(out["mid"], 0, "Przypadek ma sprawdzać dokładne zero")
        self.assertIsNone(out["none"], "Okno bez opcji nie ma flipu")
        self.assertIsNone(out["cancelled"], "Znoszące się pozycje nie mają flipu")
        self.assertEqual(out["oneSided"], [None] * 4, "Zero bez zmiany znaku to nie flip")
        for level in out["cross"]:
            self.assertTrue(28000 * .95 < level < 28000 * 1.05, "Zmiana znaku przez zero to nadal flip")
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

    def test_volatility_formulas(self):
        self.assertAlmostEqual(self.js["fwd"][0], math.sqrt((16**2*30-14**2*9)/21), places=9)
        self.assertIsNone(self.js["fwd"][1])
        rs = sum(math.log(h/c)*math.log(h/o)+math.log(low/c)*math.log(low/o) for o, h, low, c in ((100, 103, 99, 102), (102, 102.5, 100, 101)))
        self.assertAlmostEqual(self.js["rs"], math.sqrt(rs), places=12)

    def test_law(self):
        sd = .2*math.sqrt(5/252)
        for p, x in zip((.001, .16, .5, .975), self.js["probit"], strict=True):
            self.assertAlmostEqual(x, N.inv_cdf(p), places=5)
        for k, (below, touch, top, one) in zip((25500, 24000), self.js["gauss"], strict=True):
            d = math.log(k/25000)/sd
            self.assertAlmostEqual(below, N.cdf(d), places=6)
            self.assertAlmostEqual(touch, 2*(1-N.cdf(abs(d))), places=6)
            self.assertAlmostEqual(top, sd*N.inv_cdf(.9), places=6)
            self.assertAlmostEqual(one, sd, places=6)
        # Kwantyle rosną jak pierwiastek z czasu, bo tak zbudowaliśmy tabelę. Dystrybuanta odwraca kwantyl.
        for t, tenth, back, middle, up, down, least in self.js["law"]:
            self.assertAlmostEqual(tenth, self.js["table"]["h"]["1"]["q"][10]*math.sqrt(t), places=9, msg=f"t={t}")
            self.assertAlmostEqual(back, .1, places=9)
            self.assertAlmostEqual(middle, 0, places=6)
            # Ekstrema w tabeli rosną liniowo z prawdopodobieństwem, więc szansę dotknięcia znamy dokładnie.
            self.assertAlmostEqual(up, 1-.01*2.2*.6**1.4/(.012*2.4), places=9)
            self.assertAlmostEqual(down, 1-.01*3.1*.6**1.7/(.013*2.6), places=9)
            self.assertAlmostEqual(least, .2, places=9, msg="Dotknięcie nie może być rzadsze niż zamknięcie za poziomem")

    def test_grains(self):
        def gap(values, cdf):
            """Największa odległość dystrybuanty próbki od dystrybuanty rozkładu."""
            x = sorted(values)
            return max(abs((i+.5)/len(x)-cdf(v)) for i, v in enumerate(x))

        def measured(t):
            q, scale = self.js["table"]["h"]["1"]["q"], math.sqrt(t)

            def cdf(v):
                i = max(1, min(100, next((k for k, w in enumerate(q) if w*scale > v), 100)))
                return min(1, max(0, (i-1+(v/scale-q[i-1])/(q[i]-q[i-1]))/100))
            return cdf
        daily = .2/math.sqrt(252)
        # Koniec jest warstwowany, więc trafia w rozkład niemal dokładnie. Środek drogi ma zwykły błąd losowania.
        self.assertLess(gap(self.js["ends"], lambda v: N.cdf(v/daily/math.sqrt(5))), 5e-4)
        self.assertLess(gap(self.js["middle"], lambda v: N.cdf(v/daily/math.sqrt(1.5))), .02)
        self.assertLess(gap(self.js["rough"], measured(5)), 2e-3)
        self.assertLess(gap(self.js["half"], measured(1)), .02)
        self.assertEqual(self.js["starts"], [0])
        self.assertEqual(self.js["again"], self.js["twice"], "To samo ziarno losowania daje te same ścieżki")

    def test_contract_day(self):
        g = self.js["globex"]
        early = ["2026-12-24", "2026-12-23T23:00:00.000Z", "2026-12-24T18:00:00.000Z", "2026-12-24T18:00:00.000Z"]
        monday = ["2026-12-28", "2026-12-27T23:00:00.000Z", "2026-12-28T21:00:00.000Z", "2026-12-28T22:00:00.000Z"]
        self.assertEqual(g[:4], [early, monday, monday, monday])
        self.assertEqual(g[4][0], "2026-12-29", "O 17:00 ET zaczyna się przerwa, a potem kolejna doba")
        self.assertEqual(g[5][1:], ["2026-07-05T22:00:00.000Z", "2026-07-06T20:00:00.000Z", "2026-07-06T21:00:00.000Z"])
        self.assertEqual(g[6][:2], ["2026-03-09", "2026-03-08T22:00:00.000Z"], "W niedzielę zmiany czasu doba zaczyna się o 18:00 nowego czasu")
        self.assertEqual(g[7][0], "2026-07-06", "Święto przenosi nas do poniedziałku")
        for found, expected in zip(self.js["portion"], (1, .55, .28, 0, .01), strict=True):
            self.assertAlmostEqual(found, expected)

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
        self.assertLess(sum(abs(v) > c["memory"]["noise"] for v in c["memory"]["ret"]), 9, "Losowe zwroty nie mają pamięci")
        self.assertEqual((len(c["ranks"]["VIX"]), len(c["memory"]["size"])), (101, 60))

    @staticmethod
    def world(days=2900, seed=11):
        """Świat o znanej prawdzie: VXN zawyża zmienność o ćwierć, a zwroty mają gruby lewy ogon i stały wzrost."""
        rng, d, price, ndx, vxn, ohlc = random.Random(seed), date(2010, 1, 4), 1000., {}, {}, {}
        for i in range(days):
            level = 20*math.exp(.35*math.sin(i/70))
            key = d.isoformat()
            ndx[key], vxn[key] = price, level
            sd = level/125/math.sqrt(252)
            x = .0006+sd*rng.gauss(0, 1)*(1.6 if rng.random() < .15 else .855)
            top = (x+math.sqrt(x*x-2*sd*sd*math.log(rng.random())))/2
            low = (x-math.sqrt(x*x-2*sd*sd*math.log(rng.random())))/2
            d += timedelta(days=1)
            ohlc[d.isoformat()] = (price*math.exp(top), price*math.exp(low), 0)
            price *= math.exp(x)
        return ndx, vxn, ohlc

    def test_forecast_is_calibrated(self):
        ndx, vxn, ohlc = self.world()
        found, issued = snap.forecast(ndx, vxn, ohlc)
        self.assertEqual((found["as_of"], list(found["h"])), (max(ndx), [1, 5, 21]))
        last = vxn[max(ndx)]/125
        for h, x in found["h"].items():
            self.assertLess(abs(x["one"]-.68), .035, f"zakres 68% na {h} sesji")
            self.assertLess(abs(x["two"]-.95), .03, f"zakres 95% na {h} sesji")
            self.assertGreater(x["plain"], .72, "Wzór z zawyżonym VXN ma łapać za dużo")
            self.assertEqual(x["q"], sorted(x["q"]))
            self.assertEqual(len(x["q"]), len(found["u"]))
            self.assertLess(abs(sum(x["pit"])/20-1), .01)
            for t in x["touch"]:
                # Progi to trzy odchylenia zmierzone na 24 takich światach. Średnie odchylenie nie przekracza 0,022.
                self.assertLess(abs(t["own"]-t["real"]), {1: .04, 5: .075, 21: .16}[h], f"dotknięcie {t['x']} na {h} sesji")
        self.assertLess(abs(found["h"][1]["size"]/(last/math.sqrt(252))-1), .12, "Silnik ma odkryć, że VXN zawyża o ćwierć")
        self.assertGreater(found["h"][1]["gain"], .005)
        for x in found["h"].values():
            u, q = found["u"], x["q"]
            center = sum((a+b)/2*(d-c) for a, b, c, d in zip(q, q[1:], u, u[1:]))
            self.assertLess(abs(center), .02*x["size"], "Stały wzrost nie może trafić do prognozy")
        self.assertAlmostEqual(issued[max(ndx)], found["h"][1]["size"], places=6)
        self.assertEqual({r["id"] for r in found["race"]["rows"]}, {"own", "vxn", "rv", "twin"})

    def test_forecast_never_looks_ahead(self):
        ndx, vxn, ohlc = self.world(2300)
        cut = "2016-02-12"
        # Po dniu cut świat wywraca się do góry nogami. Wcześniejsze prognozy nie mogą drgnąć.
        # Dzień leży na początku roku, więc widać też uczenie się na roku, który właśnie oceniamy.
        changed = {d: v*(1 if d <= cut else 1.4+.3*math.sin(i)) for i, (d, v) in enumerate(ndx.items())}
        storm = {d: v if d <= cut else 3*v for d, v in vxn.items()}
        wild = {d: v if d <= cut else (9e9, 1e-9, 0) for d, v in ohlc.items()}
        before, after = snap.forecast(ndx, vxn, ohlc)[1], snap.forecast(changed, storm, wild)[1]
        self.assertEqual({d: v for d, v in before.items() if d <= cut}, {d: v for d, v in after.items() if d <= cut})
        self.assertNotEqual(before[max(ndx)], after[max(ndx)])

    def test_variance_regression(self):
        rng = random.Random(3)
        rows = [(1., math.log(rng.uniform(.1, .6)), math.log(rng.uniform(.05, .7))) for _ in range(4000)]
        b = snap.fit_variance(rows, [math.exp(-.3+1.2*a+.7*c)*rng.gauss(0, 1)**2 for _, a, c in rows], [0, 2, 0])
        for found, real in zip(b, (-.3, 1.2, .7), strict=True):
            self.assertLess(abs(found-real), .16)
        self.assertEqual([round(v, 9) for v in snap.solve([[0, 2], [4, 1]], [6, 11])], [2, 3])

    @staticmethod
    def chart(days, bars):
        """Świece w formacie dostawcy. bars(dzień) zwraca listę (minuta od 18:00 ET, otwarcie, zamknięcie)."""
        t, first, last = [], [], []
        for d in days:
            zero = snap.eastern(d-timedelta(days=1), 18)
            for minute, a, b in bars(d):
                t.append(int((zero+timedelta(minutes=minute)).timestamp()))
                first.append(a)
                last.append(b)
        return dict(chart=dict(result=[dict(timestamp=t, indicators=dict(quote=[dict(open=first, close=last)]))]))

    def test_clock_recovers_known_day(self):
        rng, days, d = random.Random(8), [], date(2024, 6, 3)
        while len(days) < 420:
            if snap.is_session(d):
                days.append(d)
            d += timedelta(days=1)
        truth = [.2 if k == 15 else .8/22 for k in range(23)]

        def path(width, count):
            def bars(_):
                price, out = 100., []
                for i in range(count):
                    hour = i*width//60
                    # W świecach 5 minut pierwsza połowa godziny jest trzy razy bardziej zmienna niż druga.
                    part = truth[hour]*width/60*((1.5 if i*width % 60 < 30 else .5) if width < 60 else 1)
                    after = price*math.exp(rng.gauss(0, .012*math.sqrt(part)))
                    out.append((i*width, price, after))
                    price = after
                return out
            return bars
        now = snap.eastern(days[-1], 18)
        hourly, fine = snap.parse_bars(self.chart(days, path(60, 23)), now), snap.parse_bars(self.chart(days[-60:], path(5, 276)), now)
        self.assertNotIn(date(2024, 11, 29), hourly, "Skrócone sesje nie wchodzą do profilu")
        self.assertIn(date(2024, 11, 27), hourly)
        self.assertNotIn(days[-1], snap.parse_bars(self.chart(days[-3:], path(60, 23)), now-timedelta(hours=2)), "Doba w toku czeka na koniec")
        found = snap.clock(hourly, fine, {(d-timedelta(days=1)).isoformat(): .012 for d in days})
        self.assertAlmostEqual(sum(found["share"]), 1, places=3)
        self.assertLess(abs(found["share"][30]+found["share"][31]-.2), .015)
        self.assertLess(abs(found["share"][30]/found["share"][31]-3), .8)
        for value in found["check"]:
            self.assertLess(abs(value-.68), .03)
        self.assertEqual((len(found["share"]), len(found["hour"]), len(found["rest"])), (46, 23, 22))
        self.assertLess(abs(sum(found["hour"])/23-N.inv_cdf(.84)), .06)

    def test_turbulence_sees_broken_pattern(self):
        rng, names, rows = random.Random(4), ["A", "B", "C", "D", "E"], []
        for i in range(700):
            common = rng.gauss(0, .01)
            rows.append([common+rng.gauss(0, .001) for _ in names])
        # Dwa ostatnie dni: duży wspólny ruch oraz mały ruch, który łamie wszystkie zależności.
        rows += [[.02]*5, [.008, .008, .008, .008, -.008]]
        days = [f"d{i:04d}" for i in range(len(rows))]
        found = snap.turbulence(rows, days, names)
        self.assertEqual((found["n"], found["markets"], found["top"][0]), (202, 5, "E"))
        rank = dict(found["rows"])
        self.assertGreater(rank["d0701"], .99, "Złamany układ jest bardziej nietypowy niż duży, ale zwykły ruch")
        self.assertGreater(rank["d0701"], rank["d0700"])
        self.assertLess(abs(sum(rank.values())/len(rank)-.5), .02)

    def test_unfinished_day_waits(self):
        days = [d.isoformat() for d in (date(2024, 1, 2)+timedelta(days=i) for i in range(1060)) if snap.is_session(d)]
        rng = random.Random(6)
        series = {k: {d: 100+rng.random() for d in days} for k in ("NDX", "SPX", "GOLD", "BTC", "DAX")}
        self.assertEqual(snap.aligned(series)[1][-1], days[-1])
        for k in ("NDX", "SPX", "DAX"):
            del series[k][days[-1]]
        self.assertEqual(snap.aligned(series)[1][-1], days[-2], "Dzień z dwoma rynkami na pięć jeszcze trwa")
        year = snap.get_universe(series, {"VIX": {days[-3]: 15.}})
        self.assertEqual(year["as_of"], days[-2])
        self.assertLess(len(year["dates"]), 256)
        self.assertEqual(sum(v is not None for v in year["series"]["VIX"]), 1)

    def test_daily_extremes(self):
        base_ = datetime(2020, 1, 2, 15, tzinfo=UTC)
        t = [int((base_+timedelta(days=i)).timestamp()) for i in range(1100)]
        ok = [100.]*1100
        obj = dict(chart=dict(result=[dict(timestamp=t, indicators=dict(quote=[dict(high=[99.]+ok[1:], low=[101.]+ok[1:], close=ok[:-1]+[None])]))]))
        rows = snap.parse_daily(obj, date(2030, 1, 1))
        self.assertEqual((len(rows), rows["2020-01-02"]), (1099, (100, 100, 100)), "Zamknięcie zawsze leży między ekstremami")
        self.assertEqual(max(snap.parse_daily(obj, date(2022, 12, 1))), "2022-12-01")
        with self.assertRaises(ValueError):
            snap.parse_daily(obj, date(2021, 1, 1))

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


def node(script, data=None):
    run = subprocess.run(["node", "-e", script], input=json.dumps(data), text=True, capture_output=True, cwd=ROOT, check=False)
    if run.returncode:
        raise AssertionError(run.stderr)
    return json.loads(run.stdout)


class Shock(unittest.TestCase):
    """Fala uderzeniowa: kalibracja w Pythonie, reakcja w przeglądarce."""
    @classmethod
    def setUpClass(cls):
        # Wielowymiarowy rozkład t: duże ruchy jednego rynku idą w parze z większym rozrzutem całej reszty.
        rng, cls.rows = random.Random(8), []
        for _ in range(1400):
            heat = math.sqrt(7/rng.gammavariate(3.5, 2))
            a, b, c, d = (rng.gauss(0, 1) for _ in range(4))
            cls.rows.append([.01*heat*v for v in (a, .8*a+.6*b, -.5*a+.9*c, d)])
        cls.days = [f"d{i:04d}" for i in range(1400)]

    def test_known_world(self):
        found = snap.shock(self.rows, self.days)
        self.assertEqual((found["as_of"], found["markets"], found["sessions"]), ("d1399", 4, 575))
        self.assertEqual(sum(b["n"] for b in found["check"]), 575*4*3)
        # Dla t z 7 stopniami swobody rozkład warunkowy ma ich 8. Jego kwantyl 84% razy pierwiastek z 6/8 daje 0,916.
        self.assertAlmostEqual(found["k"], .916, delta=.03)
        for b in found["check"]:
            self.assertAlmostEqual(b["hit"], .68, delta=.05)
        self.assertLess(found["check"][2]["plain"], found["check"][2]["hit"]-.1, "Zwykła regresja zaniża rozrzut po dużym ruchu")
        self.assertGreater(found["sign"], .84)

    def test_calibration_ignores_the_checked_half(self):
        broken = [[v*(9 if i >= 825 else 1) for v in r] for i, r in enumerate(self.rows)]
        self.assertEqual(snap.shock(broken, self.days)["k"], snap.shock(self.rows, self.days)["k"])

    def test_browser_uses_the_calibrated_formula(self):
        rows = self.rows[:330]
        found = snap.shock(rows, self.days[:330])
        js = node("""
const T=require('./assets/js/terminal-math.js'), {rows,s}=JSON.parse(require('fs').readFileSync(0)), bins=[[0,0],[0,0],[0,0]], sure=[0,0];
for(let t=290;t<330;t++) for(let i=0;i<4;i++){
  const past=rows.slice(t-250,t), to=T.shockWave(past,i,rows[t][i],s), box=bins[Math.min(2,Math.floor(Math.abs(rows[t][i])/to[i].sigma))];
  for(let j=0;j<4;j++) if(j!==i){
    box[0]++;box[1]+=Math.abs(rows[t][j]-to[j].mid)<to[j].wide;
    if(Math.abs(to[j].mid)>to[j].wide){sure[0]++;sure[1]+=to[j].mid*rows[t][j]>0;}
  }
}
const own=T.shockWave(rows,2,.03,s)[2], flip=T.shockWave(rows,2,-.03,s);
console.log(JSON.stringify({bins,sign:sure[1]/sure[0],own,odd:T.shockWave(rows,2,.03,s).every((e,j)=>Math.abs(e.mid+flip[j].mid)<1e-15&&e.wide===flip[j].wide)}));
""", dict(rows=rows, s=found))
        self.assertEqual([n for n, _ in js["bins"] if n], [b["n"] for b in found["check"]])
        for (n, hit), b in zip([x for x in js["bins"] if x[0]], found["check"]):
            self.assertAlmostEqual(hit/n, b["hit"], delta=.0021, msg="Inny wzór w przeglądarce niż w kalibracji")
        self.assertAlmostEqual(js["sign"], found["sign"], delta=.0006)
        self.assertAlmostEqual(js["own"]["mid"], .03)
        self.assertEqual(js["own"]["wide"], 0)
        self.assertTrue(js["odd"], "Spadek i wzrost tej samej siły mają dać lustrzany obraz")


class Seal(unittest.TestCase):
    """Zapieczętowane zapowiedzi: kiedy powstaje wpis, czy łańcuch wykrywa zmianę i jak liczymy trafienia."""
    SNAP = json.loads((ROOT/"terminal/data/snapshot.json").read_text(encoding="utf8"))

    def compose(self, now, last="", **change):
        doc = json.loads(json.dumps(self.SNAP))
        doc["data"]["FORECAST"].update(as_of="2026-12-24", bars=[["2026-12-23", 25100, 24900, 25050], ["2026-12-24", 25200, 24980, 25000]])
        doc["data"]["OCC"] = dict(session="2026-12-28", chain=[
            dict(root="NDXP", expiry="2026-12-28", settle_utc="2026-12-28T21:00:00Z", rows=[[25200, 900, 10], [24800, 10, 800]])])
        doc["sources"]["OCC"]["status"] = "ok"
        for path, value in change.items():
            part, key, leaf = path.split("__")
            doc[part][key][leaf] = value
        return node("""const s=require('./.github/scripts/terminal_pipeline/seal.js'), [doc,now,last]=JSON.parse(require('fs').readFileSync(0));
console.log(JSON.stringify(s.compose(doc,new Date(now),last)));""", [doc, now, last])

    def test_only_before_the_open(self):
        self.assertIsNotNone(self.compose("2026-12-28T14:29:59Z"))
        self.assertIsNone(self.compose("2026-12-28T14:30:00Z"), "Po otwarciu sesji nie wolno niczego dopisać")
        self.assertIsNone(self.compose("2026-12-25T12:00:00Z", "2026-12-24"), "Jedna sesja, jeden wpis")
        self.assertIsNone(self.compose("2026-12-25T12:00:00Z", data__FORECAST__bars=[]), "Bez zamknięcia nie ma zapowiedzi")

    def test_entry(self):
        e = self.compose("2026-12-25T12:00:00Z", "2026-12-22")
        self.assertEqual((e["day"], e["made"], e["spot"]), ("2026-12-24", "2026-12-25T12:00:00Z", 25000))
        self.assertEqual([b[0] for b in e["bars"]], ["2026-12-23", "2026-12-24"])
        self.assertEqual([b[0] for b in self.compose("2026-12-25T12:00:00Z", "2026-12-23")["bars"]], ["2026-12-24"])
        q = self.SNAP["data"]["FORECAST"]["h"]
        for h in ("1", "5", "21"):
            # Wartości 16% i 84% leżą między węzłami siatki kwantyli, więc odtwarzamy tę samą interpolację liniową.
            grid = self.SNAP["data"]["FORECAST"]["u"]
            for side, p in enumerate((N.cdf(-1), N.cdf(1))):
                i = next(i for i, u in enumerate(grid) if u >= p)
                x = q[h]["q"][i-1]+(p-grid[i-1])/(grid[i]-grid[i-1])*(q[h]["q"][i]-q[h]["q"][i-1])
                self.assertAlmostEqual(e["range"][h][side], 25000*math.exp(x), delta=.06)
        self.assertEqual((e["gex"]["call"], e["gex"]["put"]), (25200, 24800))
        self.assertIsNone(self.compose("2026-12-25T12:00:00Z", sources__OCC__status="carried")["gex"], "Wczorajsze OI to nie dzisiejszy poziom")
        self.assertIsNone(self.compose("2026-12-25T12:00:00Z", data__OCC__session="2026-12-24")["gex"])

    def test_any_change_breaks_the_chain(self):
        found = node("""const s=require('./.github/scripts/terminal_pipeline/seal.js');
let c=[];for(const day of ['a','b','c','d']) c=s.append(c,{day,v:1.5});
const spoil=(i,f)=>s.broken(c.map((e,j)=>j===i?f(e):e));
console.log(JSON.stringify({c,ok:s.broken(c),empty:s.broken([]),body:spoil(1,e=>({...e,body:e.body.replace('1.5','1.6')})),
  hash:spoil(2,e=>({...e,hash:'0'+e.hash.slice(1)==='0'+e.hash?e.hash:'f'.repeat(64)})),
  forged:spoil(1,e=>{const body=e.body.replace('1.5','1.6');return {body,hash:s.digest(c[0].hash,body)};}),gone:s.broken([c[0],...c.slice(2)])}));""")
        before = "0"*64
        for link in found["c"]:
            before = hashlib.sha256((before+"\n"+link["body"]).encode()).hexdigest()
            self.assertEqual(link["hash"], before, "Skrót policzony niezależnie w Pythonie")
        self.assertEqual([found[k] for k in ("ok", "empty", "body", "hash", "forged", "gone")], [-1, -1, 1, 2, 2, 1])

    def test_settlement(self):
        band = {"1": [24800, 25200], "5": [24500, 25500]}
        entries = [dict(rules={}), dict(day="2026-12-23", spot=25000, range=band, gex=None, bars=[["2026-12-23", 25100, 24900, 25000]]),
                   # 24.12: szczyt dotyka Call Wall 25100 i zamknięcie zostaje pod nią. Lustro 24900,4 dotknięte, zamknięcie nad nim.
                   dict(day="2026-12-24", spot=25000, range=band, gex=dict(call=25100, put=24000), bars=[["2026-12-24", 25150, 24850, 25000]]),
                   # 28.12: zakres pudłuje, a cena przebija Call Wall 25100 i zamyka się nad nią. Lustra nie dotyka.
                   dict(day="2026-12-28", spot=25000, range=band, gex=dict(call=25100, put=None), bars=[["2026-12-28", 25150, 24850, 25000]]),
                   dict(day="2026-12-29", spot=25300, range=band, gex=None, bars=[["2026-12-29", 25350, 24950, 25300]])]
        found = node("""const T=require('./assets/js/terminal-math.js');console.log(JSON.stringify(T.settle(JSON.parse(require('fs').readFileSync(0)))));""", entries)
        one = [r for r in found["rows"] if r["h"] == 1]
        self.assertEqual([(r["day"], r["due"], r.get("hit")) for r in one], [
            ("2026-12-23", "2026-12-24", True), ("2026-12-24", "2026-12-28", True), ("2026-12-28", "2026-12-29", False), ("2026-12-29", "2026-12-30", None)])
        self.assertEqual([r["due"] for r in found["rows"] if r["h"] == 5][:2], ["2026-12-31", "2027-01-04"])
        self.assertEqual(found["walls"], dict(days=2, real=[2, 1], mirror=[1, 1]))

    def test_published_ledger(self):
        doc = json.loads((ROOT/"terminal/data/ledger.json").read_text(encoding="utf8"))
        self.assertEqual(doc["schema"], "terminal-ledger/1")
        before, last = "0"*64, ""
        for i, link in enumerate(doc["chain"]):
            before = hashlib.sha256((before+"\n"+link["body"]).encode()).hexdigest()
            self.assertEqual(link["hash"], before, f"Zerwany łańcuch we wpisie {i}")
            e = json.loads(link["body"])
            if not i:
                self.assertEqual(set(e["rules"]), {"range", "walls"}, "Pierwszy wpis zapisuje reguły oceny")
                continue
            self.assertGreater(e["day"], last)
            last, opening = e["day"], date.fromisoformat(e["day"])+timedelta(days=1)
            while not snap.is_session(opening):
                opening += timedelta(days=1)
            self.assertLess(e["made"], f"{opening}T14:30:00Z", "Wpis powstał po otwarciu sesji")
            self.assertEqual(e["bars"][-1][3], e["spot"])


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
        found = re.findall(r'<article [^>]*id="dlq-p-([\w-]+)"[^>]*>(.*?)</article>', self.html, re.S)
        self.assertEqual(len(found), self.html.count("<article"))
        for name, body in found:
            head = body[:body.index("</header>")]
            self.assertRegex(head, r'data-kind="(eod|est|observe|live)"', f"{name} bez etykiety pochodzenia")

    def test_every_panel_opens_from_a_tile(self):
        # Każda zakładka poza Command zaczyna się listą kafelków, a każdy kafelek ma swoją liczbę i swój rysunek.
        for section in re.findall(r'<section class="dlq-grid" hidden.*?</section>', self.html, re.S):
            self.assertIn('class="dlq-index"', section)
            self.assertRegex(section, r'^[^\n]*\n[^\n]*\n  <article [^>]*data-tile=', "Pierwszy panel musi otwierać grupę")
        tiles = set(re.findall(r'id="dlq-p-(\w+)" data-tile=', self.html))
        head = self.js["terminal"].split("const HEAD={")[1].split("\n  const indexes")[0]
        self.assertEqual(tiles-set(re.findall(r"^    (\w+)[(:]", head, re.M)), set(), "Kafelek bez liczby")
        links = set(re.findall(r'data-focus="([\w-]+)"', self.html)) | set(re.findall(r"jump\('\w+','([\w-]+)'\)", self.js["terminal"]))
        self.assertEqual({k for k in links if f'id="dlq-p-{k}"' not in self.html}, set())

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
