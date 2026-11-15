#!/usr/bin/env python3
"""compare.py <run-prefix> [<run-prefix> ...]: averages each run prefix over its seeds (out-<prefix>-s1..s3).
Prints overall, non-holdout and holdout numbers, so before/after can be read side by side."""
import json, sys, glob, os
H = "/home/claude/simenv/truth"
def agg(rows):
    n = len(rows) or 1
    ad = sum(r['activeDays'] for r in rows) or 1
    w4 = lambda k: [x[k] for r in rows for x in r['weekly'] if x['day'] == 28]
    p, rc = w4('precision'), w4('recall')
    return dict(retention=sum(r['active'] for r in rows)/n,
        fit=sum(r['ideaOptionsFit'] for r in rows)/max(1, sum(r['ideaOptions'] for r in rows)),
        prec4=sum(p)/max(1, len(p)), rec4=sum(rc)/max(1, len(rc)),
        ideas_day=sum(r['ideasMsgs'] for r in rows)/ad, effort_day=sum(r['effort'] for r in rows)/ad,
        questions=sum(r['questionsSeen'] for r in rows)/n, repeatQ=sum(r['repeatQuestions'] for r in rows)/n,
        overcap=sum(r['overCapDays'] for r in rows)/n, hedgedMiss=sum(r['hedgedMiss'] for r in rows)/n, complaints=sum(r['complaints'] for r in rows)/n,
        misses=sum(sum(r.get('missItems', {}).values()) for r in rows)/n, noneFit=sum(r['ideasNoneFit'] for r in rows)/n,
        binned=sum(r.get('binned', 0) for r in rows)/n, swaps=sum(r.get('swaps', 0) for r in rows)/n)
def load(prefix):
    runs = sorted(glob.glob(f"{H}/out-{prefix}-s*/metrics.json"))
    return [json.load(open(f)) for f in runs]
keys = ['retention','fit','prec4','rec4','ideas_day','effort_day','questions','repeatQ','overcap','hedgedMiss','complaints','misses','noneFit','binned','swaps']
print('run'.ljust(14), 'part'.ljust(8), ' '.join(k[:9].rjust(9) for k in keys))
for prefix in sys.argv[1:]:
    runs = load(prefix)
    for part, f in [('all', lambda r: True), ('train', lambda r: not r['holdout']), ('holdout', lambda r: r['holdout'])]:
        vals = [agg([r for r in run if f(r)]) for run in runs]
        avg = {k: sum(v[k] for v in vals)/len(vals) for k in keys}
        print(f"{prefix}x{len(runs)}".ljust(14), part.ljust(8), ' '.join(f"{avg[k]:9.3f}" for k in keys))
