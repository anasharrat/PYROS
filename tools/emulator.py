"""Leave one landscape out and predict the solver's 60-minute area."""
import csv
import json
import math
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def features(row):
    u = float(row["wind"]) / 35
    a = math.radians(float(row["bearing"]))
    t = (float(row["temp"])-30)/15
    h = (float(row["rh"])-35)/30
    return [1, t, h, u, u*u, u*math.sin(a), u*math.cos(a), t*h, t*t, h*h]


def fit():
    with (ROOT / 'data/scenarios.csv').open() as stream:
        rows = list(csv.DictReader(stream))
    x = np.array([features(r) for r in rows])
    y = np.array([float(r["area_ha"]) for r in rows])
    penalties = np.eye(x.shape[1]) * 0.25
    penalties[0,0] = 0
    outputs = {}
    for name in sorted(set(r["site"] for r in rows)):
        test = np.array([r["site"] == name for r in rows])
        train = ~test
        a = x[train]
        beta = np.linalg.solve(a.T @ a + penalties, a.T @ np.log(y[train]))
        actual = y[test]
        pred = np.exp(x[test] @ beta)
        errors = np.abs(pred - actual)
        ref = np.abs(actual - np.median(y[train]))
        outputs[name] = dict(beta=beta.tolist(), mae=float(errors.mean()),
                             baseline=float(ref.mean()), p90=float(np.quantile(errors,.9)),
                             count=int(test.sum()))
    return outputs


if __name__ == "__main__":
    results = fit()
    for name, r in results.items():
        print(name, {k:round(v,2) for k,v in r.items() if k!='beta'})
    (ROOT/'data/emulator.js').write_text('const emulator = '+json.dumps(results)+';\n')
