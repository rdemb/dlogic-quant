"""Reference identities and cross-language regression tests. Run using Python and Node."""
import json
import math
import subprocess
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from statistics import NormalDist
from unittest.mock import patch

from market_pipeline import quant_stats as stats
from market_pipeline import update_market_data as pipeline
from validate_security_boundary import audit_text, validate_keys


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
console.log(JSON.stringify({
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

    def test_calendar_and_rates(self):
        ics = ("BEGIN:VEVENT\r\nSUMMARY:Employment Situation\r\nDTSTART;TZID=America/New_York:20270108T083000\r\nEND:VEVENT\r\n"
               "BEGIN:VEVENT\r\nSUMMARY:Consumer Price In\r\n dex\r\nDTSTART:20270113T133000Z\r\nEND:VEVENT")
        with patch.object(pipeline, "fetch", return_value=ics), patch.object(pipeline, "STAMP", "2026-12-01T00:00:00Z"):
            events = pipeline.bls()["events"]
            self.assertEqual([e["category"] for e in events], ["NFP", "CPI"])
            self.assertTrue(all(e["date_utc"].endswith("13:30:00Z") for e in events))
        ops = [{"operationDate": "2026-12-01", "term": "Overnight", "totalAmtAccepted": 2200000000},
               {"operationDate": "2026-12-01", "term": "Term", "totalAmtAccepted": 1000000000}]
        with patch.object(pipeline, "fetch", return_value={"repo": {"operations": ops}}):
            self.assertEqual(pipeline.nyfed("RRP")["history"][0][1], 2.2)

    def test_payload_cap_and_retry(self):
        with patch.object(pipeline, "urlopen") as request, patch.object(pipeline.time, "sleep"):
            request.return_value.__enter__.return_value.read.return_value = b" "*(pipeline.LIMIT+1)
            with self.assertRaises(ValueError):
                pipeline.fetch(pipeline.BLS, "ics")
            self.assertEqual(request.call_count, 3)
            self.assertEqual(request.call_args.kwargs["timeout"], 8)

    def test_published_data(self):
        for name in ("market_snapshot", "cross_asset", "macro_liquidity", "health", "calendar"):
            doc = pipeline.read(name)
            self.assertTrue(doc["attribution"])
            self.assertFalse(audit_text("assets/data/"+name+".json", json.dumps(doc)))
        cross = pipeline.read("cross_asset")["data"]
        for key in ("D20", "D60"):
            m = cross[key]
            self.assertEqual(len(m["R"]), 9)
            self.assertAlmostEqual(sum(m["eigenvalues"]), 9, places=6)
            for i, row in enumerate(m["R_clean"]):
                self.assertAlmostEqual(row[i], 1)
                self.assertTrue(all(-1 <= v <= 1 for v in row))

    def test_public_boundary(self):
        for key in ("weights", "signal", "entry", "alpha", "pnl", "account_balance", "unknown"):
            with self.assertRaises(ValueError):
                validate_keys({"sources": [{"BTC": {key: 1}}]})
        for case in ("buy"+" now", "app"+"data", "token="+"x"*35, "login: "+"1"*9):
            self.assertTrue(audit_text("test.js", case))


if __name__ == "__main__":
    unittest.main(verbosity=2)
