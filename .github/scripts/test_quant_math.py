"""Reference identities and cross-language regression tests. Run using Python and Node."""
import json
import math
import subprocess
import unittest
from contextlib import redirect_stdout
from io import StringIO
from datetime import UTC, datetime, date, timedelta
from tempfile import TemporaryDirectory
from market_pipeline import news
from pathlib import Path
from statistics import NormalDist
from unittest.mock import patch
from urllib.error import HTTPError

from market_pipeline import quant_stats as stats
from market_pipeline import update_market_data as pipeline
from validate_security_boundary import audit_text, validate_keys
from validate_editorial import AUDIT_PATTERNS, ROOT
from verify_local_prebuild import front, prose_issues
from brief_engine import generate_brief as brief, narrative


class Quant(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = r"""
const q=require('./assets/js/quant-core.js');
const fake=['EMA','Donchian','RSI'].map(strategy=>{
 const {bars,...v}=q.generateFake2({seed:42,strategy,n:8000});
 return {...v,valid:bars.every(b=>b.low<=Math.min(b.close,b.open)&&b.high>=Math.max(b.close,b.open))};
});
const evals=[4,1,1,1,1,.25,.25,.25,.25];
const R=Array.from({length:9},(_,i)=>Array.from({length:9},(_,j)=>i===j?1:.4));
const base={sr:.17,n:230,trials:22,gamma_3:-.7,gamma_4:5,rho_bar:.25,V_sr:.005};
const regime=q.classifyVolRegime({vix9d:42,vix:34,vix3m:29,vxn:44});
const rng=q.mulberry32(42);
const shocks=Array.from({length:80000},()=>q.sampleStdT(8,rng));
const [eq,vol,macro,cross]=['equities_sectors','options_vol','macro_liquidity','cross_asset']
  .map(k=>require('./assets/data/'+k+'.json').data);
const now=new Date('2026-12-17T14:00:00Z');
const dates=['OPEX','QUAD'].map(category=>({category,date_utc:'2026-12-18T21:00:00Z'}));
const pivots=[[-1,95,-5],[0,100,-3],[1,105,0]].map(([z20d,close,dd60d_pct])=>
  q.trendPivot({close,z20d,dd60d_pct},[null,...Array(60).fill(100)]));
console.log(JSON.stringify({
 controls:[0,10,12,15,20].map(rv=>q.volControl(rv)), pivots,
 gamma:[[.9,90,120],[1.02,101,140],[.9,110,151]].map(row=>q.gammaTension(...row,dates,now)),
 expired:q.gammaTension(.9,90,120,dates,new Date('2026-12-18T22:00:00Z')),
 credit:[[300,0,1,.6],[350,0,0,0],[460,1.2,6,0],[300,1.1,2,-1]].map(row=>q.creditSqueeze(...row)),
 flow:q.forcedFlow(eq,vol,macro,cross,now),
 map:q.capitalFlow(eq,{...macro,z4w:-3},cross),
 im:[1,5,21].map(n=>q.calcImpliedMove(24000,22,n)),vrp:q.calcVrp(21,24.5),
 twelve:q.denoiseCorrMatrix(Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>i===j?1:.4)),12,60),
 fake,regime,second:shocks.reduce((s,x)=>s+x*x,0)/shocks.length,
 dsr:q.calcFullDsr(base), single:q.calcFullDsr({...base,trials:1}),
 survival:[-1000,-.7,0,.7,1000].map(mu=>q.stopSurvivalSingle(1,1,1,mu)),
 two:q.stopSurvivalDouble(1,1,1),
 u:q.intradayUShapeVariance(0,390,3),
 hit:[-1000,-.5,0,.5,1000].map(mu=>q.pHitTpBeforeSl(2,1,.1,mu,1)),
 ppf:[.001,.25,.5,.75,.999].map(q.normPpf),
 cal:q.calcCalibration([[.15,0],[.15,1],[.6,1],[.6,1],[.9,1],[.9,0]]),
 mc:q.runPropMonteCarlo(),mp:q.marchenkoPastur(9,60,evals),
 eigen:q.denoiseCorrMatrix(R,9,60),
 dst:['2026-03-16T13:45:00Z','2026-04-02T13:45:00Z'].map(t=>q.sessionStatus(new Date(t)))
}));
"""
        cls.js = json.loads(subprocess.check_output(["node", "-e", script], cwd=Path(__file__).resolve().parents[2]))

    def test_forced_flow(self):
        controls = self.js["controls"]
        self.assertIsNone(controls[0]["multiple"])
        self.assertEqual([r["multiple"] for r in controls[1:]], [1.2, 1, .8, .6])
        self.assertIn("BUY", controls[1]["status"])
        self.assertEqual(controls[2]["status"], "NEUTRALNA")
        self.assertIn("SELL", controls[3]["status"])
        self.assertEqual([row["status"] for row in self.js["pivots"]],
                         ["PRESJA SPADKOWA", "STREFA PIVOT", "TREND WZROSTOWY"])
        self.assertEqual([row["status"] for row in self.js["gamma"]],
                         ["TŁUMIENIE / PINNING", "AKCELERACJA RUCHÓW", "AKCELERACJA RUCHÓW"])
        self.assertEqual(self.js["gamma"][0]["quad"], 1)
        self.assertIsNone(self.js["expired"]["opex"])
        self.assertEqual(self.js["expired"]["status"], "NEUTRALNA")
        self.assertEqual(self.js["credit"], ["OBFITA", "NEUTRALNA", "ZACISK", "ZACISK"])
        flow = self.js["flow"]
        eq, cross, macro = (pipeline.read(k)["data"] for k in ("equities_sectors", "cross_asset", "macro_liquidity"))
        groups = narrative.pivot_groups(eq, cross, macro)
        self.assertEqual(len(flow["pivots"]), 7)
        for row in flow["pivots"]:
            self.assertIn(row["key"], groups[row["status"].lower()])
        for row in flow["risk"]:
            if row["rv"]:
                self.assertAlmostEqual(row["multiple"], 12/row["rv"])
        self.assertEqual(len(self.js["map"]["scores"]), 5)
        self.assertIn("warn", [r["color"] for r in self.js["map"]["links"]])
        h = cross["history"]
        expected = stats.zscore([g/c for g, c in zip(h["GOLD"], h["COPPER"]) if g and c], 20)
        self.assertAlmostEqual(self.js["map"]["goldZ"], expected)

    def test_jacobi(self):
        for rho in (-.1, 0, .4, .975):
            r = [[1 if i == j else rho for j in range(9)] for i in range(9)]
            e, v = stats.jacobi_eigen(r)
            for x, y in zip(e, sorted([1+8*rho]+[1-rho]*8, reverse=True)):
                self.assertAlmostEqual(x, y, 10)
            for i in range(9):
                for j in range(9):
                    self.assertAlmostEqual(sum(e[k]*v[i][k]*v[j][k] for k in range(9)), r[i][j])
            if rho == .4:
                other = self.js["eigen"]
                for key in ("AR1", "AR2", "N_eff", "lambda_plus"):
                    self.assertAlmostEqual(stats.denoise_corr_matrix(r, 60)[key], other[key])
                self.assertAlmostEqual(other["R_clean"][0][4], rho)

    def test_mp(self):
        for t in (20, 60, 252):
            mp = stats.marchenko_pastur(9, t)
            for sign, k in [(-1, "minus"), (1, "plus")]:
                self.assertAlmostEqual(mp["lambda_"+k], (1+sign*math.sqrt(9/t))**2)
        mp = stats.marchenko_pastur(9, 60, [4]+[1]*4+[.25]*4)
        self.assertAlmostEqual(mp["lambda_plus"], self.js["mp"]["lambda_plus"])

    def test_liquidity_and_units(self):
        self.assertEqual(stats.net_liquidity(7000000, 800000, 12.5), 6187.5)
        spreads = stats.spreads({"3M": 4.5, "2Y": 4., "10Y": 4.25}, {"10Y": 2.}, 4.17, 4.15)
        for k, v in zip(("2s10s", "3m10y", "breakeven10", "sofr_iorb"), [25, -25, 2.25, 2]):
            self.assertAlmostEqual(spreads[k], v)
        self.assertAlmostEqual(stats.zscore([1, 2, 3, 4], 4), 1.161895, 5)
        for n in (7, 30, 90):
            self.assertAlmostEqual(stats.realized_volatility([math.exp(i*.01) for i in range(91)], n), math.sqrt(365))

    def test_brownian(self):
        cdf = NormalDist().cdf
        s, h = self.js["survival"], self.js["hit"]
        self.assertEqual((s[0], s[-1], h[0], h[-1]), (0, 1, 0, 1))
        for mu, actual in zip((-.7, 0, .7), s[1:]):
            self.assertAlmostEqual(actual, cdf(1+mu)-math.exp(-2*mu)*cdf(mu-1), 6)
        self.assertAlmostEqual(self.js["two"], .37077743, 6)
        self.assertAlmostEqual(self.js["u"], 9)
        for mu, actual in zip((-.5, 0, .5), h[1:]):
            expected = math.expm1(-2*mu*.9)/math.expm1(-6*mu) if mu else .3
            self.assertAlmostEqual(actual, expected)
        for p, q in zip((.001, .25, .5, .75, .999), self.js["ppf"]):
            self.assertAlmostEqual(q, NormalDist().inv_cdf(p), 7)

    def test_stylized_facts(self):
        self.assertAlmostEqual(self.js["second"], 1, delta=.04)
        self.assertEqual(self.js["regime"]["state"], "SL-KILLER")
        for f in self.js["fake"]:
            self.assertTrue(f["valid"])
            self.assertEqual(f["split"], 5600)
            self.assertLess(abs(f["mean"]), .0005)
            self.assertGreater(f["acf"], 0)
            self.assertLess(f["leverage"], 0)
            self.assertGreater(f["kurtosis"], 3)
            self.assertTrue(math.isfinite(f["OOS"]))

    def test_dsr(self):
        q = NormalDist()
        trials = 1+21*.75
        gamma = .5772156649
        sr0 = math.sqrt(.005)*((1-gamma)*q.inv_cdf(1-1/trials)+gamma*q.inv_cdf(1-1/(trials*math.e)))
        var = 1+.7*.17+.17**2
        dsr = self.js["dsr"]
        self.assertAlmostEqual(dsr["DSR"], q.cdf((.17-sr0)*math.sqrt(229/var)), 6)
        self.assertEqual(dsr["MinTRL"], math.ceil(1+var*(q.inv_cdf(.95)/(.17-sr0))**2))
        self.assertEqual(self.js["single"]["benchmark"], 0)

    def test_murphy(self):
        c = self.js["cal"]
        self.assertAlmostEqual(c["Brier"], c["REL"]-c["RES"]+c["UNC"])
        self.assertAlmostEqual(c["BSS"], 1-c["Brier"]/c["Brier_ref"])
        for b in c["bins"]:
            self.assertLessEqual(b["low"], b["o"]+1e-14)
            self.assertGreaterEqual(b["high"], b["o"]-1e-14)

    def test_trailing(self):
        previous = 1
        for m in self.js["mc"]:
            self.assertAlmostEqual(m["pass"]+m["ruin"]+m["timeout"], 1)
            self.assertLessEqual(m["pass"], previous)
            self.assertAlmostEqual(m["curve"][-1], m["pass"])
            previous = m["pass"]

    def test_dst(self):
        first, second = self.js["dst"]
        self.assertTrue(first[2]["open"] and second[2]["open"])
        self.assertEqual(second[3]["minutes"]-first[3]["minutes"], 60)

    def test_ingestion(self):
        rows = [{"record_date": "2026-12-01", "account_type": "Treasury General Account (TGA) Closing Balance",
                 "open_today_bal": "822000", "close_today_bal": "5"}]
        with patch.object(pipeline, "fetch", return_value={"data": rows}):
            self.assertEqual(pipeline.fiscal("TGA")["history"][0][1], 822000)
        with patch.object(pipeline, "get_source", side_effect=TimeoutError), redirect_stdout(StringIO()):
            s, f = pipeline.refresh({"BTC": {}}, {"BTC": {"as_of": "2026-01-02"}},
                                    {"BTC": {"seed": False, "consecutive_failures": 3}})
            self.assertTrue(f["BTC"]["carried_forward"] and f["BTC"]["stale"])
            self.assertEqual(f["BTC"]["consecutive_failures"], 4)
            self.assertEqual(s["BTC"]["as_of"], "2026-01-02")

    def test_release_plan(self):
        plan = json.loads((pipeline.SCRIPTS/"data_seeds/bls_schedule.json").read_text(encoding="utf8"))
        for kind in ("NFP", "CPI"):
            days = [pipeline.date.fromisoformat(d) for d in plan[kind]]
            self.assertEqual(days, sorted(set(days)))
            self.assertTrue(all(d.weekday() < 5 for d in days), "Publikacja nie wypada w weekend")
            self.assertEqual({(d.year, d.month) for d in days}, {(days[0].year, m) for m in range(1, 13)})
        self.assertTrue(all(pipeline.date.fromisoformat(d).weekday() == 4 for d in plan["NFP"]))

    def test_release_dates(self):
        plan = {"checked": "2026-12-25", "NFP": ["2027-01-08", "2027-02-05", "2027-07-02"], "CPI": ["2027-01-13", "2027-02-11"]}

        def run(**known):
            def answer(url):
                self.assertNotIn("bls.gov", url, "BLS zabrania automatom pobierania")
                kind = {"release_id=50": "nfp", "release_id=10": "cpi"}[next(x for x in url.split("?")[1].split("&") if x.startswith("release_id"))]
                return {"release_dates": [{"date": d} for d in known[kind]]}
            with patch.object(pipeline, "fetch", side_effect=answer), patch.object(pipeline, "TODAY", pipeline.date(2026, 12, 28)), \
                    patch.object(pipeline, "STAMP", "2026-12-28T00:00:00Z"), patch.object(pipeline.Path, "read_text", return_value=json.dumps(plan)):
                out = pipeline.bls("key" if known else None)
            return out["as_of"], [e["id"] for e in out["events"]], [e["date_utc"][11:] for e in out["events"]]

        full = ["nfp-2027-01-08", "nfp-2027-02-05", "nfp-2027-07-02", "cpi-2027-01-13", "cpi-2027-02-11"]
        as_of, ids, hours = run()
        self.assertEqual((as_of, ids), ("2026-12-25", full))
        self.assertEqual(hours, ["13:30:00Z", "13:30:00Z", "12:30:00Z", "13:30:00Z", "13:30:00Z"], "8:30 w Nowym Jorku latem to 12:30 UTC")
        # FRED zna tylko przeszłość, tak jak pod koniec 2026 roku: zostaje plan i data jego sprawdzenia.
        self.assertEqual(run(nfp=["2026-12-04"], cpi=["2026-12-10"])[:2], ("2026-12-25", full))
        # Przesunięty termin z FRED zastępuje plan aż do ostatniej daty, którą FRED zna.
        as_of, ids, _ = run(nfp=["2026-12-04", "2027-01-15", "2027-02-05"], cpi=["2026-12-10", "2027-01-20"])
        self.assertEqual(as_of, "2026-12-28", "Obie publikacje potwierdzone dzisiaj")
        self.assertEqual(ids, ["nfp-2027-01-15", "nfp-2027-02-05", "nfp-2027-07-02", "cpi-2027-01-20", "cpi-2027-02-11"])
        self.assertEqual(run(nfp=["2026-12-04", "2027-01-08"], cpi=["2026-12-10"])[0], "2026-12-25", "Potwierdzenie jednej publikacji nie wystarcza")
        self.assertEqual(run(nfp=["2026-12-28"], cpi=["2026-12-28"])[0], "2026-12-25", "Dzisiejsza publikacja nie potwierdza następnych")
        # Publikacja przesunięta na wcześniej zastępuje termin z planu, a opóźniona nie kasuje następnej.
        self.assertEqual(run(nfp=["2026-12-04", "2027-01-07"], cpi=["2026-12-10", "2027-01-25"])[1],
                         ["nfp-2027-01-07", "nfp-2027-02-05", "nfp-2027-07-02", "cpi-2027-01-25", "cpi-2027-02-11"])
        with self.assertRaises(ValueError):
            run(nfp=[], cpi=[])

    def test_reverse_repo_ignores_term_operations(self):
        ops = [{"operationDate": "2026-12-01", "term": "Overnight", "totalAmtAccepted": 2200000000},
               {"operationDate": "2026-12-01", "term": "Term", "totalAmtAccepted": 1000000000}]
        with patch.object(pipeline, "fetch", return_value={"repo": {"operations": ops}}):
            self.assertEqual(pipeline.nyfed("RRP")["history"][0][1], 2.2)

    def test_payload_cap_and_retry(self):
        with patch.object(pipeline, "urlopen") as request, patch.object(pipeline.time, "sleep"):
            request.return_value.__enter__.return_value.read.return_value = b" "*(pipeline.LIMIT+1)
            with self.assertRaises(ValueError):
                pipeline.fetch("https://example.com/data", "text")
            self.assertEqual(request.call_count, 3)
            self.assertEqual(request.call_args.kwargs["timeout"], 8)

    def test_published_data(self):
        for name in pipeline.DOMAIN_SOURCES:
            doc = pipeline.read(name)
            self.assertTrue(doc["attribution"])
            self.assertFalse(audit_text("assets/data/"+name+".json", json.dumps(doc)))
        cross = pipeline.read("cross_asset")["data"]
        for key in ("D20", "D60"):
            m = cross[key]
            self.assertEqual(len(m["R"]), 12)
            self.assertAlmostEqual(sum(m["eigenvalues"]), 12, places=6)
            for i, row in enumerate(m["R_clean"]):
                self.assertAlmostEqual(row[i], 1)
                self.assertTrue(all(-1 <= v <= 1 for v in row))

    def test_implied_move_and_vrp(self):
        for v, days in zip(self.js["im"], [1, 5, 21]):
            self.assertAlmostEqual(v["pct"], 22*math.sqrt(days/252))
            self.assertAlmostEqual(v["points"], 240*v["pct"])
        self.assertEqual(self.js["vrp"], -3.5)

    def test_pca_twelve(self):
        r = [[1 if i == j else .4 for j in range(12)] for i in range(12)]
        for m in (stats.denoise_corr_matrix(r, 60), self.js["twelve"]):
            self.assertAlmostEqual(m["AR1"], 5.4/12)
            self.assertAlmostEqual(m["AR2"], .5)
            a, b = m["pc1_loadings"], m["pc2_loadings"]
            self.assertAlmostEqual(sum(x*y for x, y in zip(a, b)), 0)
            for vec, eigen in ((a, 5.4), (b, .6)):
                self.assertAlmostEqual(sum(x*x for x in vec), 1)
                for i, row in enumerate(r):
                    self.assertAlmostEqual(sum(x*y for x, y in zip(row, vec)), vec[i]*eigen)

    def test_opex(self):
        rows = pipeline.opex_dates(date(2026, 1, 1), 6)
        dates = [(x["category"], x["date_utc"][:10]) for x in rows]
        for pair in [("OPEX", "2026-01-16"), ("VIX_EXP", "2026-01-21"),
                     ("QUAD", "2026-03-20"), ("QUAD", "2026-06-18"), ("VIX_EXP", "2026-05-19")]:
            self.assertIn(pair, dates)

    def test_rss_quarantine(self):
        def clean(t, url="https://www.bbc.com/news"):
            return news.sanitize_item("BBC_WORLD", url, t, "b"*300, pipeline.NOW)
        item = clean("<script>bad</script><style>bad</style>&amp;lt;i&amp;gt;Fed \u2014 {{ {% ..."+"a"*200)
        self.assertTrue(item["title"].startswith("Fed"))
        self.assertEqual((len(item["title"]), len(item["summary"])), (140, 220))
        for url in ["http://bbc.com", "https://bbc.com.evil.org", "https://user@bbc.com", "https://bbc.com/d"+"k-x"]:
            self.assertIsNone(clean("abc", url))
        for t in ["x"*160+" buy"+" now", "a"+"ppdata", "l"+"ecz", "kl"+"uczowa"]:
            self.assertIsNone(clean(t))
        for xml in ["<!ENTITY test>", "x"*(news.LIMIT+1)]:
            with self.assertRaises(ValueError):
                news.parse_rss("FED_PRESS", xml, pipeline.NOW)

    def test_headline_decay(self):
        t = datetime(2026, 12, 1, tzinfo=UTC)
        item = news.sanitize_item("BBC_WORLD", "https://bbc.com/news", "Tariffs on chips", "", t)
        self.assertEqual(item["topic"], "CLA_HANDEL")
        self.assertEqual(len(item["zones"]), 2)
        def risk(dt, n):
            return news.risk_summary([item]*n, t+timedelta(hours=dt), 1)["headline_risk_score"]
        self.assertAlmostEqual(risk(18, 1), risk(0, 1)/math.e, places=2)
        self.assertEqual(risk(0, 50), 100)

    def test_v2_sources(self):
        self.assertEqual((len(pipeline.YAHOO), len(pipeline.FRED), len(news.FEEDS)), (42, 20, 7))
        self.assertEqual(set(pipeline.seed()), pipeline.DOMAIN_SOURCES["health"])
        csv = "Metadata\nDATE,VVIX\n"+"".join(f"{date(2026,1,1)+timedelta(days=i):%m/%d/%Y},85\n" for i in range(65))
        with patch.object(pipeline, "fetch", return_value=csv):
            self.assertEqual(len(pipeline.cboe("VVIX")["history"]), 60)
        self.assertGreater(pipeline.ttl("CPIAUCSL"), 60)
        self.assertGreater(pipeline.ttl("A191RL1Q225SBEA"), 120)

    def test_seed_domains_and_roundtrip(self):
        seed = pipeline.seed()
        flags = {k: {"seed": True, "status": "offline"} for k in seed}
        docs = pipeline.assemble(seed, flags)
        self.assertEqual(len(docs["macro_liquidity"]["liquidity_history"]), 26)
        self.assertEqual(len(docs["cross_asset"]["strength"]), 9)
        self.assertEqual(len(docs["equities_sectors"]["sectors"]), 11)
        wire = docs["news_geo"]
        self.assertEqual({row["topic"] for row in wire["items"]}, set(news.TOPICS))
        self.assertEqual({row["source"] for row in wire["items"]}, set(news.FEEDS))
        self.assertTrue(all(wire["risk_summary"]["geo_zones"].values()))
        restored = {}
        for k, data in docs.items():
            if k != "market_snapshot":
                restored.update(pipeline.unpack({"data": data, "source_status": seed}))
        self.assertEqual(set(restored), set(seed))
        # The compact history discards older dates outside the alignment window.
        for n in (20, 60):
            self.assertEqual(stats.cross_asset(pipeline.basket_for(seed), n),
                             stats.cross_asset(pipeline.basket_for(restored), n))

    def test_complete_outage(self):
        fixtures = pipeline.seed()
        with TemporaryDirectory() as tmp, patch.object(pipeline, "OUT", Path(tmp)), \
                patch.dict(pipeline.os.environ, {"FRED_API_KEY": "test", "GITHUB_ACTIONS": "false"}), \
                redirect_stdout(StringIO()):
            with patch.object(pipeline, "get_source", side_effect=fixtures.__getitem__):
                pipeline.main()
            before = {k: pipeline.read(k) for k in pipeline.DOMAIN_SOURCES}
            with patch.object(pipeline, "get_source", side_effect=TimeoutError), \
                    patch.object(pipeline, "frankfurter", side_effect=TimeoutError), patch.object(pipeline.time, "sleep"):
                pipeline.main()
            health = pipeline.read("health")["source_status"]
            self.assertTrue(all(v["carried_forward"] and not v["seed"] for v in health.values()))
            for k in set(pipeline.DOMAIN_SOURCES)-{"health", "news_geo"}:
                self.assertEqual(pipeline.read(k)["checksum_sha256"], before[k]["checksum_sha256"], k)
            self.assertEqual(pipeline.read("news_geo")["data"]["risk_summary"]["feeds_ok"], 0)

    def test_yahoo_429(self):
        dates = [int(datetime(2026, 8, 1, tzinfo=UTC).timestamp())+i*86400 for i in range(65)]
        chart = {"meta": {"exchangeTimezoneName": "UTC"}, "timestamp": dates,
                 "indicators": {"quote": [{"close": [123]*65}]}}
        with patch.object(pipeline, "fetch", side_effect=[HTTPError("test", 429, "", None, None),
                {"chart": {"result": [chart]}}]) as fetch, patch.object(pipeline.time, "sleep"):
            self.assertEqual(pipeline.yahoo("SPX")["venue"], "query2")
            self.assertIn("query1", fetch.call_args_list[0].args[0])
            self.assertIn("query2", fetch.call_args_list[1].args[0])

    def test_alternate_sources(self):
        seed = pipeline.seed()
        def fake(key):
            if key in ("ECB", "VIXCLS"):
                return seed[key]
            raise TimeoutError()
        subset = {k: seed[k] for k in ["VIX", "VIXCLS", "ECB", "EURPLN", "USDPLN"]}
        with patch.dict(pipeline.os.environ, {"FRED_API_KEY": "test"}), patch.object(pipeline, "get_source", fake), \
                patch.object(pipeline, "frankfurter", side_effect=TimeoutError) as fx:
            s, flags = pipeline.refresh(subset, {}, {})
            fx.assert_called_once()
            self.assertEqual(flags["VIX"]["venue"], "VIXCLS")
            self.assertEqual(flags["USDPLN"]["venue"], "ECB")
            self.assertAlmostEqual(s["USDPLN"]["history"][-1][1], 4.26/1.0704)
            self.assertAlmostEqual(s["EURPLN"]["history"][-1][1], 4.26)

    def test_rss_xml(self):
        rss = """<rss><channel><item><title>Ukraine &amp;amp; Europe</title>
          <description><script>hidden</script>Clean</description>
          <link>https://www.bbc.com/news/1</link>
          <pubDate>Wed, 01 Jul 2026 10:00:00 GMT</pubDate></item>
          <item><title>Bad</title><link>https://invalid.example</link>
          <pubDate>Wed, 01 Jul 2026 10:01:00 GMT</pubDate></item></channel></rss>"""
        items = news.parse_rss("BBC_WORLD", rss, pipeline.NOW)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["summary"], "Clean")
        self.assertEqual(items[0]["title"], "Ukraine & Europe")
        self.assertEqual(items[0]["topic"], "GEOPOLITYKA")

    def test_public_boundary(self):
        for key in ("weights", "signal", "entry", "alpha", "pnl", "account_balance", "unknown"):
            with self.assertRaises(ValueError):
                validate_keys({"sources": [{"BTC": {key: 1}}]})
        for case in ("buy"+" now", "app"+"data", "token="+"x"*35, "login: "+"1"*9):
            self.assertTrue(audit_text("test.js", case))


class Editorial(unittest.TestCase):
    def test_comma_numbers_stay_text(self):
        values = dict(a="27826,76", b="-1,0684", c="1,234,567", d="4,98%", e="tekst, 5", f=7)
        text = "---\n"+brief.yaml.dump(values, Dumper=brief.Dumper, sort_keys=False)+"---\n"
        self.assertIn("a: '27826,76'\nb: '-1,0684'\nc: '1,234,567'\n", text)
        self.assertEqual(front(text)[0], values)
        with self.assertRaises(ValueError):
            front("---\nkpis:\n- label: NDX\n  value: 27826,76\n---\n")

    @classmethod
    def setUpClass(cls):
        cls.docs = brief.snapshots()
        cls.stamp = datetime.fromisoformat(cls.docs[0]["generated_at_utc"])
        cls.data = [d["data"] for d in cls.docs[1:-1]]

    def test_anomalies(self):
        desk = narrative.Desk("ny", self.stamp, self.stamp, *self.data)
        self.assertEqual(set(desk.scores), set("NDX SPX RUT DAX N225 US10Y 2s10s VIX9D/VIX VXN DXY EURUSD USDPLN GOLD WTI COPPER".split())
                         | {"HY OAS", "Headline Risk"})
        self.assertEqual(abs(desk.z), max(abs(z) for z in desk.scores.values() if z is not None))
        self.assertEqual(narrative.strongest({"a": 2, "b": -3, "c": None}), ("b", -3))
        h = desk.options["history"]
        self.assertAlmostEqual(desk.scores["VIX9D/VIX"],
                               stats.zscore([a/b for a, b in zip(h["VIX9D"], h["VIX"]) if a and b], 20))
        with patch.object(narrative, "strongest", return_value=("USDPLN", -3.1)):
            title, lead = narrative.Desk("ldn", self.stamp, self.stamp, *self.data).opening()
            self.assertIn("USD/PLN poniżej średniej", title)
            self.assertIn("-3,10", lead)

    def test_variants(self):
        desk = narrative.Desk("ny", self.stamp, self.stamp, *self.data)
        self.assertEqual(len(desk.rules()), 16)
        self.assertEqual(desk.causes(), desk.causes())
        for key, (active, a, b) in enumerate(desk.rules()):
            self.assertNotEqual(a, b)
            options = {narrative.variant(self.stamp.date()+timedelta(days=i), mode, key, (a, b))
                       for i in range(10) for mode in narrative.SESSIONS}
            self.assertEqual(options, {a, b})
            if active:
                self.assertTrue(options.intersection(desk.causes()))
        source = Path(narrative.__file__).read_text(encoding="utf-8")
        self.assertFalse(any(rx.search(source) for rx in AUDIT_PATTERNS.values()))

    def test_editions(self):
        titles = set()
        for mode, marker in [("ldn", "EUR/PLN"), ("ny", "pkt MES"), ("mid", "rotacja sektorów"),
                             ("eod", "Post-Mortem"), ("weekly", "Realny PKB")]:
            with self.subTest(mode=mode):
                live = mode != "weekly"
                name, text, png, fb = brief.make(mode, self.stamp, live, self.docs)
                meta, body = front(text)
                self.assertFalse(prose_issues(body))
                self.assertFalse(any(rx.search(text) for rx in AUDIT_PATTERNS.values()))
                self.assertIn(marker, body)
                for phrase in ("Vol-Control", "CTA Pivot Map", "Gamma-Feel", "Credit Squeeze", "OBSERVE_ONLY"):
                    self.assertIn(phrase, body)
                titles.add(meta["title"])
                if live:
                    self.assertEqual(name, "odprawy-"+mode)
                    self.assertTrue(fb.endswith(f"/odprawy/{mode}/?v={self.stamp:%Y%m%d-%H}"))
                    self.assertEqual(meta["fb_copy"], fb)
                    self.assertEqual(meta["image"], "/assets/og/live-"+mode+".png")
                    path = ROOT/(name+".html")
                else:
                    path = ROOT/"_posts"/(name+".md")
                with redirect_stdout(StringIO()):
                    brief.gate(path, text, png, self.stamp)
        self.assertEqual(len(titles), 5)

    def test_mid_freshness(self):
        later = self.stamp+timedelta(hours=5)
        mid = narrative.Desk("mid", later, self.stamp, *self.data)
        self.assertFalse(mid.headlines)
        self.assertIn("Czekamy", " ".join(mid.edition([], 250)[1]))

    def test_live_batch_permissions_and_repeatability(self):
        with TemporaryDirectory() as tmp, patch.object(brief, "ROOT", Path(tmp)), \
                patch.object(brief, "site_url", return_value="https://example.org"), \
                patch.object(pipeline.os, "chmod", wraps=pipeline.os.chmod) as chmod, redirect_stdout(StringIO()):
            brief.live_all(self.stamp)
            files = {p.relative_to(tmp).as_posix(): p.read_bytes() for p in Path(tmp).rglob("*") if p.is_file()}
            expected = {f"odprawy-{m}.html" for m in narrative.HOURS} | {f"assets/og/live-{m}.png" for m in narrative.HOURS}
            self.assertEqual(set(files), expected)
            self.assertEqual([call.args[1] for call in chmod.call_args_list], [0o644]*8)
            brief.live_all(self.stamp)
            for name in files:
                self.assertEqual(files[name], (Path(tmp)/name).read_bytes())

    def test_session_schedule_and_publish_boundary(self):
        from verify_local_prebuild import StrictYaml
        import yaml
        for name in ("update-market-data", "validate-site"):
            config = yaml.load((ROOT/".github/workflows"/(name+".yml")).read_text(encoding="utf-8"), Loader=StrictYaml)
            job = config["jobs"]["update" if name == "update-market-data" else "build"]
            steps = job["steps"]
            def index(term):
                return next(i for i, s in enumerate(steps) if term in s.get("run", "") or term in s.get("uses", ""))
            order = [index(term) for term in ("update_market_data.py", "--only-binary=:all:", "--live-all",
                                             "validate_editorial.py", "jekyll-build-pages")]
            self.assertEqual(sorted(order), order)
            self.assertEqual(job.get("permissions", config["permissions"]).get("contents"), "read")
            if name == "validate-site":
                self.assertIn("!= 'pull_request'", steps[order[2]]["if"])
            else:
                triggers = config.get("on", config.get(True))
                self.assertEqual([r["cron"] for r in triggers["schedule"]],
                                 ["55 5 * * 1-5", "25 13 * * 1-5", "25 17 * * 1-5", "25 21 * * 1-5"])

    def test_post_mortem_uses_prior_iv(self):
        dates = ["2026-12-17", "2026-12-18"]
        eq = {"indices": {k: {"as_of": dates[-1], "chg_1d_pct": x} for k, x in [("NDX", -.95), ("SPX", 2.84)]},
              "history": {"dates": dates, "NDX": [1, 2], "SPX": [3, 4]}}
        options = {"history": {"dates": dates, "VXN": [math.sqrt(252), 60], "VIX": [2*math.sqrt(252), 70]}}
        stamp = datetime(2026, 12, 18, 22, tzinfo=UTC)
        ndx, spx = narrative.post_mortem(eq, options, stamp)
        self.assertIn("0,95x", ndx)
        self.assertIn("1,42x", spx)
        options["history"]["VXN"][0] = None
        self.assertIn("Brak VXN", narrative.post_mortem(eq, options, stamp)[0])


if __name__ == "__main__":
    unittest.main(verbosity=2)
