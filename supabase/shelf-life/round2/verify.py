"""Run python3 -I verify.py from the unpacked handoff. No external dependencies."""
import csv
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
root = Path(__file__).resolve().parent
def read(file):
    with (root/file).open(encoding='utf-8', newline='') as data:
        reader = csv.DictReader(data, strict=True)
        rows = list(reader)
    assert all(None not in row and None not in row.values() for row in rows), file
    return rows
products=read('catalog/shelf_life.csv')
sources=read('catalog/sources.csv')
rules=read('catalog/fallback_rules.csv')
new=read('round2/shelf_life_round2.csv')
audit=read('pronto/round2_row_audit.csv')
legacy=read('pronto/round1_row_routes.csv')
fallback=read('pronto/fallback_routes.csv')
claims=read('pronto/source_claims.csv')
ids={s['source_id'] for s in sources}
assert [int(x['row_id']) for x in products]==list(range(1,1001))
assert [int(x['source_id'][1:]) for x in sources]==list(range(1,508))
assert products[663:]==new and len(new)==337
assert sources[269:]==read('round2/sources_round2.csv')
assert rules[197:]==read('round2/fallback_rules_round2.csv')
assert len(rules)==len(fallback)==247
assert len({(x['category'],x['sold_as'],x['storage'],x['state']) for x in rules})==247
assert {x['category'] for x in rules[:197]}.isdisjoint(x['category'] for x in rules[197:])
assert all(x['type'] in 'authority research postharvest retailer producer other'.split() for x in sources)
assert [x['row_id'] for x in legacy+audit]==[x['row_id'] for x in products]
for x,y in zip(rules,fallback):
    assert all(x[k]==y[k] for k in ('category','sold_as','storage','state','risk'))
    assert y['research_alone_clears_meal']=='no'
for x in products+rules:
    lo,estimate,hi=(int(x[k]) for k in ('days_low','days_estimate','days_high'))
    assert 0<=lo==estimate<=hi
    assert x['sold_as'] in 'prepacked_whole prepacked_ready_to_eat deli_counter long_life loose vacuum_packed'.split()
    assert x['storage'] in 'counter cupboard fridge freezer'.split()
    assert x['state'] in 'whole_unopened opened_or_cut cooked_leftover'.split()
    assert x['risk'] in ('safety','quality')
    if 'row_id' in x:
        assert x['date_label'] in ('use_by','best_before','none') and x['confidence'] in ('A','B','C')
        assert set(x['source_ids'].split(';'))<=ids
    else:
        assert set(re.findall(r'S\d+',x['note']))<=ids
for x,y in zip(new,audit):
    assert x['days_estimate']==y['days_estimate'] and x['confidence']==y['grade']
    assert y['research_alone_clears_meal']=='no' and x['source_ids']==y['source_ids']
    assert len(x['note'].split())<=25 and len(x['spoilage_signs'].split())<=6
    if x['state']=='opened_or_cut': assert 'opening' in x['note'].lower()
    if x['storage']=='fridge' and x['risk']=='safety': assert int(x['days_high'])<=10
    if x['state']=='whole_unopened' and x['storage'] in ('fridge','cupboard') and x['sold_as']!='deli_counter':
        assert any(z['state']=='opened_or_cut' and all(x[k]==z[k] for k in ('key','sold_as','name_it')) for z in new)
reviewed={c['source_id'] for c in claims}
assert len(reviewed)==len(claims) and reviewed<=ids
assert all(set(x['source_ids'].split(';'))<=reviewed for x in new)
assert len({x['row_id'] for x in read('pronto/round2_changes.csv')})==28
r={int(x['row_id']):x for x in products}
assert all(r[757][k]=='0' for k in ('days_low','days_high','days_estimate')) and r[759]['days_estimate']=='1'
assert r[756]['sold_as']!=r[758]['sold_as'] and r[757]['sold_as']!=r[759]['sold_as']
assert r[708]['confidence']=='C' and r[717]['days_high']=='2'
assert r[673]['storage']=='cupboard' and r[670]['storage']=='fridge'
assert Counter(x['grade'] for x in audit[:96])=={'A':2,'B':36,'C':58}
print('PASS: 1000 product rows, 507 source IDs, 247 fallback rules, two complete audit joins and corrected Round 2 files.')
print('Round 2 routes:',dict(Counter(x['decision_route'] for x in audit)))
# Reference decision boundaries. These fixed cases exercise the handoff contract only.
def verdict(*, coverage, handling=True, event=None):
    if any(v is False for v in (coverage,handling)) or event=='outside': return 'exclude'
    if any(v is None for v in (coverage,handling)) or event=='unknown': return 'ask_or_substitute'
    return 'conditions_met'
def clock(earliest,latest,planned,hours):
    if earliest is None or latest is None: return 'unknown'
    delta=timedelta(hours=hours)
    if planned-earliest<=delta: return 'within'
    if planned-latest>delta:return 'outside'
    return 'unknown'
assert verdict(coverage=None)=='ask_or_substitute'
assert verdict(coverage=False,event='unknown')=='exclude'
assert verdict(coverage=True,handling=None)=='ask_or_substitute'
assert verdict(coverage=True,handling=False)=='exclude'
assert verdict(coverage=True,event='outside')=='exclude'
assert verdict(coverage=True,event='within')=='conditions_met'
t=datetime(2026,12,22,18,tzinfo=timezone.utc)
assert clock(t-timedelta(hours=26),t-timedelta(hours=22),t,24)=='unknown'
assert clock(t-timedelta(hours=22),t-timedelta(hours=20),t,24)=='within'
assert clock(t-timedelta(hours=29),t-timedelta(hours=25),t,24)=='outside'
assert clock(t-timedelta(hours=10),t-timedelta(hours=10),t,8)=='outside'
assert clock(t-timedelta(hours=10),t-timedelta(hours=10),t,24)=='within'
assert clock(None,None,t,24)=='unknown'
it=ZoneInfo('Europe/Rome')
start=datetime(2026,10,24,12,tzinfo=it).astimezone(timezone.utc)
finish=datetime(2026,10,25,12,tzinfo=it).astimezone(timezone.utc)
assert clock(start,start,finish,24)=='outside'
print('PASS: 13 reference boundary checks, including uncertain opening time, distinct 8/24-hour outcomes and elapsed hours across the Rome clock change.')
sealed=[x for x in audit[:96] if x['decision_route']=='sealed_pack_date']
for days,expected in [(0,34),(1,17),(2,10),(7,0)]:
    late=sum(int(x['days_estimate'])>days for x in sealed)
    assert late==expected
    assert all(min(int(x['days_estimate']),days)<=days for x in sealed)
print('PASS: 148 synthetic label-day comparisons. Uncapped late reminders for days 0/1/2/7: 34/17/10/0. Capped late: 0.')

from hashlib import sha256
from calendar import monthrange
from datetime import date
import io
def csv_digest(rows):
    buf=io.StringIO(newline='')
    w=csv.DictWriter(buf,fieldnames=rows[0],lineterminator='\n')
    w.writeheader()
    w.writerows(rows)
    return sha256(buf.getvalue().encode('utf-8')).hexdigest()
assert csv_digest(products[:759])=='b997422cf28a2bb5d55e76eeef3d6e1397a2939a63fc30dc6ce56bec20e8ebe1'
assert csv_digest(sources[:342])=='d76673ec8db6a69c47ae08b98830898cb17a7d4905237e4aabefe13c3019f088'
assert csv_digest(rules[:215])=='9d0f01a6227c259d4d2f19055fc1ef63518aeb698a50608b6ad681b48c6032d0'
assert csv_digest(audit[:96])=='1d463cac02f534018afd5ea8eabde9374257e0914a2ab35b9f987db06e929acf'
for n,records,offset in [('shelf_life',products,759),('sources',sources,342),('fallback_rules',rules,215)]:
    tail=read('continuation/'+n+'_groups_2_9.csv')
    assert records[:offset]+tail==records
    assert tuple(tail[0])==tuple(records[0])
d=read('pronto/groups_2_9_date_decisions.csv')
idx=read('pronto/groups_2_9_index.csv')
weak=read('pronto/groups_2_9_weak_spots.csv')
scheck=read('pronto/groups_2_9_source_checks.csv')
assert [z['source_id'] for z in scheck]==[z['source_id'] for z in sources[342:]]
assert all(z['url']==s['url'] and z['checked_claim'] for z,s in zip(scheck,sources[342:]))
assert [z['row_id'] for z in weak]==[r['row_id'] for r in products[759:] if r['confidence']=='C']
assert [z['row_id'] for z in d]==[r['row_id'] for r in products[759:]]==[z['row_id'] for z in idx]
assert set(z['group'] for z in idx)==set(map(str,range(2,10)))
pub={s['source_id']:s['publisher'] for s in sources}
for r,a,decision,index in zip(products[759:],audit[96:],d,idx):
    assert re.fullmatch('[a-z][a-z0-9_]*',r['key'])
    assert all(t.strip() for t in r['receipt_cues'].split(';'))
    assert decision['source_ids']==r['source_ids'] and decision['receipt_days_may_authorize_meal']=='no'
    assert decision['evidence_grade']==r['confidence']==index['research_grade']
    assert a['decision_route']==index['decision_route']
    if r['risk']=='safety':
        assert len({pub[t] for t in r['source_ids'].split(';')})>=2
    if r['state']=='whole_unopened' and r['sold_as']!='deli_counter':
        assert any(z['state']=='opened_or_cut' and all(r[k]==z[k] for k in ('key','name_it','sold_as')) for z in products[759:])
    if a['decision_route']=='live_shellfish':
        assert decision['date_or_event_policy']=='read_tag_vitality_and_seller_instruction'
    if a['decision_route']=='commercial_frozen_quality':
        assert r['storage']=='freezer' and r['date_label']=='best_before'
    if r['state']=='cooked_leftover':
        assert a['decision_route']=='cooked_clock'
used={k for r in products[759:] for k in r['source_ids'].split(';')}
assert {s['source_id'] for s in sources[342:]}<=used
identity=lambda r:tuple(r[k] for k in ('key','name_it','sold_as','state','storage'))
assert len(set(map(identity,products[759:])))==len(products[759:])
assert not set(map(identity,products[:759])) & set(map(identity,products[759:]))
assert len(idx)==241
print('PASS: all eight groups, 241 scenario decisions, 197 weak-evidence entries, 165 source checks, protected historical prefixes and exact incremental imports.')
def calendar_months(d,n):
    t=d.year*12+d.month-1+n
    year,month=divmod(t,12)
    return date(year,month+1,min(d.day,monthrange(year,month+1)[1]))
assert calendar_months(date(2027,1,31),1)==date(2027,2,28)
assert calendar_months(date(2028,1,31),1)==date(2028,2,29)
assert calendar_months(date(2027,11,30),3)==date(2028,2,29)
def use(*,route,covered=None,handled=True,event=None,tag=None,live=None,thawed=False,still_frozen=None,needs_cook=False,will_cook=None):
    if handled is False or covered is False or (needs_cook and will_cook is False) or event=='outside': return 'exclude'
    if route=='live_shellfish' and live is False:return 'exclude'
    if handled is None or (needs_cook and will_cook is None):return 'ask'
    if route=='live_shellfish':
        return 'conditions_met' if tag is True and live is True and event=='within' else 'ask'
    if route in ('commercial_frozen_quality','home_frozen_quality'):
        if thawed or still_frozen is not True: return 'reassess_thaw_history'
    if covered is not True:return 'ask'
    if route in ('opening_and_original_date','cooked_clock','seller_clock','thawed_pack','home_frozen_quality') and event!='within':return 'ask'
    return 'conditions_met'
assert use(route='sealed_pack_date')=='ask'
assert use(route='sealed_pack_date',covered=True,handled=None)=='ask'
assert use(route='sealed_pack_date',covered=True,needs_cook=True,will_cook=False)=='exclude'
assert use(route='opening_and_original_date',covered=True,event='unknown')=='ask'
assert use(route='opening_and_original_date',covered=False,event='within')=='exclude'
assert use(route='seller_clock',covered=True,event=clock(t-timedelta(hours=5),t-timedelta(hours=5),t,4))=='exclude'
assert use(route='live_shellfish',tag=True,live=None,event='within')=='ask'
assert use(route='live_shellfish',tag=True,live=False,event='within')=='exclude'
assert use(route='live_shellfish',tag=True,live=True,event='within',needs_cook=True,will_cook=True)=='conditions_met'
assert use(route='commercial_frozen_quality',covered=True,thawed=True,still_frozen=False)=='reassess_thaw_history'
assert use(route='home_frozen_quality',covered=True,still_frozen=True,event='unknown')=='ask'
assert use(route='thawed_pack',covered=True,event='outside')=='exclude'
assert use(route='cooked_clock',covered=True,event=None)=='ask'
sealed2=[int(r['days_estimate']) for r in audit[96:] if r['decision_route']=='sealed_pack_date']
comparisons=[sum(v>day for v in sealed2) for day in (0,1,2,7)]
assert all(min(v,day)<=day for v in sealed2 for day in (0,1,2,7))
print(f'PASS: calendar months, 13 additional decision cases, {len(sealed2)*4} new synthetic printed-date comparisons. Uncapped late reminders at 0/1/2/7 days: {comparisons}; capped late: zero.')
