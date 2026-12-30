from pathlib import Path
import json, hashlib
p=Path(__file__).resolve().parent
def read(f):
    return json.loads(f.read_text())
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
def src(s):
    return read(Path('results/audit/phase15cc_'+s+'.json'))
for report,script,rerun in [('oral_pose','oral_pose_budget','oral'),('landing_budget','landing_budget','landing'),('lineage','lineage_probe','lineage'),('thirst_verify','thirst_orbit_audit',None)]:
    q=src(report)
    assert q['harness']==digest(Path('audit/'+script+'.mjs'))
    if rerun:
        j=read(p/(rerun+'.json'))
        for name in ('generatedAt','gitHead','dirtyTrackedFiles','node'):
            q.pop(name)
            j.pop(name)
        assert q==j,report
        print('Replay matched',report)
for js,data in [('check','independent'),('lineage-check','physical')]:
    assert digest(p/(js+'.mjs'))==read(p/(data+'.json'))['harness']
for r in src('thirst_verify')['results']:
    for d in r['dishes']:
        assert len(d['visitTurns'])==d['visits']
        assert abs(sum(t['dwellS'] for t in d['visitTurns'])-d['totalDwellS'])<1e-5
    loss=150*sum(d['amountDrawn'] for d in r['dishes'])
    assert abs(loss-r['foodNL']-r['waterNL']-r['endMouthResidualNL'])<.004
    if 'allWater' in r['label']:
        w=read(p/'independent.json')['allWater']
        assert r['foodNL']==w['foodNL']==0 and round(w['waterNL'],3)==r['waterNL']
        assert w['wetMs']==r['observationsMs']['physicalLipMs']
print('Visit counts, time sums, rounded fluid balances, all-water cross-check OK')
s=src('survival_180s')
for r in s['rows']:
    mode=r['mode']
    data=next(x for x in read(p/'inventory.json') if r['tag'] in x['room'])
    assert data['ms']==180000
    for k in ['foodNL','waterNL']:
        assert round(data[k],3)==r[k]
    for k in ['water','energy']:
        assert round(data[k],4)==r['end'+k.title()]
    x=read(p/'resume'/(mode+'.json'))
    assert x['runtimeSha256']==s['runtimeSha256']
    y=x['rows'][0]
    assert y['mode']==mode and y['tag']==r['tag'] and y['alive'] and y['nanFree']
    assert y['restores'][-1]['ms']==180000 and y['dayMs']==180360
    print(mode,'restored from 180000 ms, verified through',y['dayMs'])
a=read(p/'independent.json')
f=read(p/'free/free.json')
assert f['harness']==digest(p/'free/free.mjs')
for height,data in [(0,f),(19,a)]:
    q=read(p/f'more/extra{height}.json')
    assert q['harness']==digest(p/f'more/extra{height}.mjs')
    assert q['raiseToPower']['frames'][:7]==data['raiseToPower']['frames']
    print(height,'mm, raiseToPower first wing quiet at',q['raiseToPower']['firstQuiet'])
r=read(p/'physical.json')
assert r['child']['lastMs']-r['child']['firstMs']==60000
assert r['court']['steps']==6000 and r['court']['final']['sperm']==r['court']['final']['ejected']
print('Physical lineage checks passed')
