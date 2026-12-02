#!/usr/bin/env python3
"""Weights for Pronto's idea scoring from pairwise answers (Analytic Hierarchy Process).

    python3 -I tools/scoring/ahp.py answers.json

answers.json: {"factors": [...], "pairs": [["use", "health", 3], ...]} where a positive number
means the first factor matters that much more (Saaty scale: 1 equal, 3 a bit more, 5 clearly
more, 7 much more, 9 overwhelmingly more; 2, 4, 6, 8 in between), and a negative number means
the second one does. Every pair must be answered once.

Prints the weights (principal eigenvector, scaled to 100 and rounded so they still add up to
100) and the consistency ratio (CR). CR under 0.10 means the answers agree with each other well
enough to use; above it, the script names the answers that disagree most, to be asked again.
No judgement is made here: the numbers come only from the answers.
"""
import itertools, json, sys
import numpy as np

RI = {1: 0, 2: 0, 3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45}  # Saaty's random index


def weights(factors, pairs):
    n, idx = len(factors), {f: i for i, f in enumerate(factors)}
    need = set(itertools.combinations(range(n), 2))
    m = np.ones((n, n))
    for a, b, v in pairs:
        i, j = idx[a], idx[b]
        if not (1 <= abs(v) <= 9):
            sys.exit(f"{a} vs {b}: {v} is outside 1 to 9")
        r = float(v) if v > 0 else 1 / float(-v)
        m[i, j], m[j, i] = r, 1 / r
        need.discard(tuple(sorted((i, j))))
    if need:
        sys.exit("missing pairs: " + ", ".join(f"{factors[i]} vs {factors[j]}" for i, j in sorted(need)))
    vals, vecs = np.linalg.eig(m)
    k = int(np.argmax(vals.real))
    w = np.abs(vecs[:, k].real); w = w / w.sum()
    lam = vals[k].real
    ci = (lam - n) / (n - 1) if n > 2 else 0.0
    cr = ci / RI[n] if RI[n] else 0.0
    # Largest disagreements: answer vs the ratio the final weights imply.
    worst = sorted(((abs(np.log(m[i, j] / (w[i] / w[j]))), factors[i], factors[j]) for i, j in itertools.combinations(range(n), 2)), reverse=True)[:3]
    return w, cr, worst


def to_100(w):
    raw = w * 100
    out = np.floor(raw).astype(int)
    for i in np.argsort(-(raw - out))[: 100 - out.sum()]:  # largest remainders get the leftover points
        out[i] += 1
    return out


if __name__ == "__main__":
    d = json.load(open(sys.argv[1]))
    w, cr, worst = weights(d["factors"], d["pairs"])
    for f, p, x in zip(d["factors"], to_100(w), w):
        print(f"{f:12s} {p:3d}   ({x * 100:.2f})")
    print(f"consistency ratio {cr:.3f} ({'OK' if cr < 0.10 else 'TOO HIGH: re-ask the answers below'})")
    if cr >= 0.10:
        for gap, a, b in worst:
            print(f"  most out of line: {a} vs {b}")
