#!/usr/bin/env python3
"""analyze.py <prefix>: what went wrong across a round's seeds (train people only):
bad-experience types, why people quit, messages Pronto didn't understand, foods in ideas that weren't there."""
import json, glob, sys, collections
H = "/home/claude/simenv/truth"
pre = sys.argv[1]
types, quits, nu, miss, groups = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter(), collections.defaultdict(list)
for f in sorted(glob.glob(f"{H}/out-{pre}-s*/metrics.json")):
    for r in json.load(open(f)):
        if r['holdout']: continue
        groups[r['group']].append(r['active'])
        for x in r.get('fails', []):
            t = x['type']
            if t.startswith('not understood'): nu[t[16:]] += 1; t = 'not_understood'
            if t == 'quit': quits[x.get('detail', '').split(':')[0]] += 1
            types[t] += 1
        for k, v in r.get('missItems', {}).items(): miss[k] += v
print('bad experiences:', dict(types.most_common()))
print('why people quit:', dict(quits.most_common()))
print('not understood:', nu.most_common(12))
print('missing foods in ideas:', miss.most_common(8))
print('retention by group:', {g: round(sum(v)/len(v), 2) for g, v in groups.items()})
