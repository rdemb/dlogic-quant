"""Pure functions. Rates in percent, spreads in bp, crypto RV in annual percent."""
from math import atan2, cos, exp, log, sin, sqrt
from statistics import correlation, fmean, stdev


def realized_volatility(prices, days, annual=365):
    if len(prices) <= days:
        raise ValueError("short history")
    r = [log(b / a) for a, b in zip(prices[-days-1:], prices[-days:])]
    return 100 * sqrt(annual / days * sum(x*x for x in r))


def net_liquidity(walcl, wtregen, rrp):
    return (walcl - wtregen) / 1000 - rrp


def zscore(values, window):
    if len(values) < window:
        return None
    v = values[-window:]
    sd = stdev(v)
    return (v[-1] - fmean(v)) / sd if sd else 0.


def spreads(nominal, real, sofr, iorb):
    return {"2s10s": 100*(nominal["10Y"]-nominal["2Y"]),
            "3m10y": 100*(nominal["10Y"]-nominal["3M"]),
            "breakeven10": nominal["10Y"]-real["10Y"],
            "sofr_iorb": 100*(sofr-iorb)}


def jacobi_eigen(matrix):
    n = len(matrix)
    a = [list(row) for row in matrix]
    v = [[float(i == j) for j in range(n)] for i in range(n)]
    for _ in range(60*n*n):
        if n < 2:
            break
        val, i, j = max((abs(a[i][j]), i, j) for i in range(n) for j in range(i))
        if val < 1e-12:
            break
        angle = atan2(2*a[i][j], a[j][j]-a[i][i])/2
        c, s = cos(angle), sin(angle)
        for k in range(n):
            x, y = a[k][i], a[k][j]
            a[k][i], a[k][j] = c*x-s*y, s*x+c*y
            x, y = v[k][i], v[k][j]
            v[k][i], v[k][j] = c*x-s*y, s*x+c*y
        for k in range(n):
            x, y = a[i][k], a[j][k]
            a[i][k], a[j][k] = c*x-s*y, s*x+c*y
    order = sorted(range(n), key=lambda k: -a[k][k])
    return [a[i][i] for i in order], [[row[i] for i in order] for row in v]


def marchenko_pastur(n, t, evals=()):
    if n < 1 or t < 1:
        raise ValueError("N and T must be positive")
    # Fit residual variance after removing outliers above the upper edge.
    q, variance = sqrt(n/t), 1.
    for _ in range(n):
        bulk = [max(0., x) for x in evals if x <= variance*(1+q)**2+1e-12]
        if not bulk or abs(fmean(bulk)-variance) < 1e-12:
            break
        variance = fmean(bulk)
    return dict(lambda_minus=variance*(1-q)**2, lambda_plus=variance*(1+q)**2)


def denoise_corr_matrix(r, t):
    n = len(r)
    e, v = jacobi_eigen(r)
    mp = marchenko_pastur(n, t, e)
    p = [x/sum(e) for x in e if x > 0]
    bulk = [x for x in e if x <= mp['lambda_plus']+1e-12]
    clean = [max(0, fmean(bulk)) if x in bulk else x for x in e]
    b = [[sum(x*y*z for x, y, z in zip(u, w, clean)) for u in v] for w in v]
    corr = [[b[i][j]/sqrt(b[i][i]*b[j][j]) for j in range(n)] for i in range(n)]
    return dict(R=r, R_clean=corr, pc1_loadings=[row[0] for row in v],
                pc2_loadings=[row[1] for row in v] if n > 1 else [], eigenvalues=e, AR1=p[0], AR2=sum(p[:2]),
                N_eff=exp(-sum(x*log(x) for x in p)), **mp)


def cross_asset(series, t):
    # Compute changes only AFTER joining all trading dates (weekends included in deltas).
    days = sorted(set.intersection(*(set(s) for s in series.values())))[-t-1:]
    if len(days) != t+1:
        raise ValueError("not enough common closes")
    changes = [[s[b]-s[a] if name in ("US2Y", "US10Y")
                else log(s[b]/s[a]) for a, b in zip(days, days[1:])]
               for name, s in series.items()]
    r = [[correlation(x, y) for y in changes] for x in changes]
    return dict(as_of=days[-1], **denoise_corr_matrix(r, t))


def fx_strength(rates):
    # Equal weight log changes against the currency basket, standardized over 20 days.
    days = sorted(rates)[-21:]
    change = {k: [log(rates[a][k]/rates[b][k]) for a, b in zip(days, days[1:])]
              for k in rates[days[0]]}
    basket = [fmean(row) for row in zip(*change.values())]
    return {k: zscore([x-y for x, y in zip(v, basket)], 20) for k, v in change.items()}
