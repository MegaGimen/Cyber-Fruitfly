from pathlib import Path
from hashlib import sha256
import json
root=Path(__file__).resolve().parent
def get(f):
    return json.loads(f.read_text())
def raw(f):
    return get(Path('results/audit/phase15cd_'+f+'.json'))
def read(name):
    return get(root/(name+'.json'))
def hashfile(path):
    return sha256(path.read_bytes()).hexdigest()
for report,script,replay in [('oral_pose','oral_pose_budget','oral'),('landing_an19','landing_an19_study','landing'),('lineage','lineage_probe',None),('court_bottleneck','court_bottleneck',None)]:
    src=raw(report)
    assert src['harness']==hashfile(Path('audit/'+script+'.mjs'))
    if replay:
        other=read(replay)
        for k in ('gitHead','generatedAt','dirtyTrackedFiles','node'):
            src.pop(k)
            other.pop(k)
        assert src==other,report
        print('All arms match',report)
poses=[r for arm in read('oral')['arms'] for r in arm['rows']]
assert len(poses)==30 and all(r['poseAt']==r['ms']-10 and r['lipLowMm'] is not None for r in poses)
inventory=sorted(read('inventory'),key=lambda x:x['room'])
assert inventory==sorted(raw('inventory_15m'),key=lambda x:x['room'])
for mode in ('normal','noFood','noWater'):
    source=raw('survival_15m_'+mode)
    resumed=read('resume/'+mode)
    assert source['runtimeSha256']==resumed['runtimeSha256']
    row=resumed['rows'][0]
    assert row['tag']==source['rows'][0]['tag'] and row['mode']==mode
    assert row['dayMs']==900360 and row['restores'][-1]['ms']==900000 and row['alive'] and row['nanFree']
    print(mode,'restored through 900.36s')
phys=get(Path('results/audit/independent-15cc/physical.json'))
d=raw('lineage')
for k in ['nearMs','sitesMs','frontLegMs','songMotorMs','engagedMs']:
    assert d['unmatedCourt'][k]==phys['court'][k]
for k in ['peakClasp','peakEmission']:
    assert d['unmatedCourt'][k]==round(phys['court'][k],4)
for k,name in [('emergenceMs','firstMs'),('endMs','lastMs')]:
    assert d['fertilizedLineage']['transferMap']['childWorld'][k]==phys['child'][name]
print('Lineage cross-check against 15CC physical record OK')
p=read('p1')
assert p['script']==hashfile(root/'p1.mjs')
base=raw('court_bottleneck')['arms'][0]
for field,src in [('mean','peakP1Mean'),('pip','peakPip'),('songMotor','peakSongMotor'),('emission','peakEmission'),('clasp','peakClasp'),('asp','peakAspEngage')]:
    assert round(p['control']['pk'][field],4)==base[src]
s=get(Path('thirst_circuit/social.json'))
idx=next(i for i,k in enumerate(s['groups']['pc']) if s['cells'][str(k)][0]==p['control']['atMax']['cell'][0])
for key,arr in s['edges'].items():
    if key.startswith('pc>'):
        print(key,sum(arr[k+2] for k in range(0,len(arr),3) if arr[k+1]==idx))
for mode in ('control','scalarHigh','off'):
    print(mode,p[mode]['pk'])
q=read('window')
assert q['script']==hashfile(root/'window.mjs')
assert len(q['runs'])==6
for t in q['runs']:
    if t['duration']!=270:
        env='stage19mm' if t['height'] else 'freeFloor'
        name='cut_tdtWing' if t['duration'] else 'control'
        ref=next(x for x in read('landing')[env] if x['arm']==name)
        for key in ('firstSupport','firstQuiet'):
            assert ref[key+'Ms']==t[key]
        assert round(t['frames'][-1]['stroke'],4)==ref['endStroke']
    print(t['height'],t['duration'],t['firstSupport'],t['firstQuiet'],round(t['frames'][-1]['stroke'],4))
