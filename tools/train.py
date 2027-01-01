"""Cross-region classification from weather only. Python 3, no dependencies."""
import csv
import json
import math
from pathlib import Path
from statistics import mean, pstdev

ROOT = Path(__file__).resolve().parents[1]
REGIONS = ["Béjaïa", "Sidi Bel Abbès"]


def rows():
    areas = [[], []]
    region = 0
    with (ROOT / "data/weather.csv").open() as stream:
        for row in csv.reader(stream):
            if not row:
                continue
            if row[0].startswith("Sidi"):
                region = 1
            if not row[0].strip().isdigit():
                continue
            # One row has a merged pair of FWI fields. Skip all indices.
            label = row[-1].strip()
            assert label in ("fire", "not fire")
            areas[region].append(([float(x) for x in row[3:7]], int(label == "fire")))
    assert [len(a) for a in areas] == [122, 122]
    return areas


def fit(data):
    columns = list(zip(*(x for x, _ in data)))
    mu = list(map(mean, columns))
    sd = list(map(pstdev, columns))
    w = [0.] * 5
    standardized = [([1.] + [(a-b)/s for a,b,s in zip(x, mu, sd)], label)
                    for x, label in data]
    for _ in range(1300):
        grad = [0.] * 5
        for features, y in standardized:
            err = predict(w, features) - y
            for j, f in enumerate(features):
                grad[j] += f*err
        for j in range(5):
            w[j] -= 0.12*(grad[j]/len(data) + (0.01*w[j] if j else 0.))
    return dict(mu=mu, sd=sd, weights=w)


def predict(w, x):
    return 1/(1+math.exp(-sum(a*b for a,b in zip(w,x))))


def evaluate(train, test):
    model = fit(train)
    tp = tn = fp = fn = 0
    preds = []
    for x, y in test:
        z = [(v-m)/s for v,m,s in zip(x, model['mu'], model['sd'])]
        score = predict(model['weights'], [1]+z)
        label = score >= 0.5
        preds.append([round(score,6),y])
        tp += label and y
        tn += not label and not y
        fp += label and not y
        fn += not label and y
    majority = int(sum(y for _,y in train) >= len(train)/2)
    return dict(model=model, tp=tp, tn=tn, fp=fp, fn=fn, predictions=preds,
                accuracy=(tp+tn)/len(test), recall=tp/(tp+fn), precision=tp/(tp+fp),
                f1=2*tp/(2*tp+fp+fn), majority=majority,
                baseline=sum(y==majority for _, y in test)/len(test))


def report():
    areas = rows()
    return [dict(train=REGIONS[i],test=REGIONS[1-i],**evaluate(areas[i],areas[1-i]))
            for i in (0,1)]


if __name__ == "__main__":
    results = report()
    for r in results:
        print(r["test"], {k:r[k] for k in ("tp","tn","fp","fn","accuracy","baseline","f1")})
    (ROOT/"data/models.js").write_text("const models = "+json.dumps(results)+";\n")
