#!/usr/bin/env python3
"""Builds src/compare/peerData.json from the Federal Reserve's 2025 Survey of Consumer Finances.

Get "Summary Extract Public Data" (CSV) from https://www.federalreserve.gov/econres/scfindex.htm, then:
  python3 -I scripts/build-peer-data.py SCFP2025.csv src/compare/peerData.json
Dollars are the survey's own (2025). Figures are weighted. "Couple" is the Fed's MARRIED=1: married or living with a partner.
"""
import csv, json, sys

BANDS = [(25, 34), (35, 44), (45, 54), (55, 64), (65, 74), (75, None)]
FIELDS = "YY1 WGT AGE MARRIED NETWORTH RETQLIQ EQUITY FIN".split()
with open(sys.argv[1], newline="") as f:
    rows = [{k: float(r[k] or 0) for k in FIELDS} for r in csv.DictReader(f)]


def quantile(pairs, p):
    pairs = sorted(pairs)
    target, seen = p * sum(w for _, w in pairs), 0
    for x, w in pairs:
        seen += w
        if seen >= target:
            return x
    return pairs[-1][0]


def share(group, test):
    return round(100 * sum(r["WGT"] for r in group if test(r)) / sum(r["WGT"] for r in group))


groups = []
for low, high in BANDS:
    for married, household in ((1, "couple"), (2, "single")):
        g = [r for r in rows if low <= r["AGE"] <= (high or 999) and r["MARRIED"] == married]
        owners = [r for r in g if r["EQUITY"] > 0]
        cuts = lambda k: [round(quantile([(r[k], r["WGT"]) for r in g], p / 100)) for p in range(5, 100, 5)]
        groups.append({
            "from": low, "to": high, "household": household, "families": len({r["YY1"] for r in g}),
            "netWorth": cuts("NETWORTH"), "retirement": cuts("RETQLIQ"),
            "noRetirement": share(g, lambda r: r["RETQLIQ"] <= 0),
            "ownStocks": share(g, lambda r: r["EQUITY"] > 0),
            "stockShare": [round(100 * quantile([(r["EQUITY"] / r["FIN"], r["WGT"]) for r in owners], p)) for p in (.25, .5, .75)],
        })
with open(sys.argv[2], "w") as f:
    f.write("[\n" + ",\n".join(" " + json.dumps(g) for g in groups) + "\n]\n")
