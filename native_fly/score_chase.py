"""Audit every trial, including negative controls, using recorded states."""
from pursuit import *
def rows(file):return [json.loads(x) for x in (OUT/(file+'.jsonl')).read_text().splitlines()]
def traces(k):return np.load(OUT/(k+'.npz'))
def metrics(x):
    return dict(n=len(x),mae_deg=round(float(np.mean([r['error'] for r in x])),2),
                frontal_pct=round(float(np.mean([r['frontal'] for r in x])*100),1),
                mean_gap_mm=round(float(np.mean([r['mean_cm'] for r in x])*10),2))
report={}
for name,n in [('fixed',32),('random',48),('full',4),('voltage',4)]:
    rr=rows(name)
    assert len(rr)==n
    for row in rr:
        a=traces(row['label'])
        assert np.isfinite(a['qpos']).all() and a['up'].min()>.8
        p=a['target']-a['qpos'][:,:2]
        e=np.abs(wrap(np.arctan2(p[:,1],p[:,0])-a['yaw']))[100:]
        assert abs(row['error']-np.degrees(e).mean())<.006
        assert abs(row['frontal']-np.mean(e<np.pi/6))<.0006
    report[name]={}
    for condition in sorted(set(r.get('condition',r.get('amp')) for r in rr)):
        report[name][condition]=metrics([r for r in rr if r.get('condition',r.get('amp'))==condition])
    print(name,report[name])
rr=rows('random')
def array(group):return np.array([r['error'] for r in rr if r['condition']==group])
report['wins']={c:int(np.sum(array('intact')<array(c))) for c in ['blind','shuffle','raw']}
print(report['wins'])
# Yoked: exact same motions, but score the reflected target instead.
yoked=[]
for r in rr:
    if r['condition']!='intact':continue
    a=traces(r['label'])
    dr=a['target']*[1,-1]-a['qpos'][:,:2]
    e=abs(wrap(np.arctan2(dr[:,1],dr[:,0])-a['yaw']))[100:]
    yoked.append(dict(error=float(np.degrees(e).mean()),frontal=float(np.mean(e<np.pi/6)),mean_cm=float(np.linalg.norm(dr,axis=1)[100:].mean())))
report['yoked']=metrics(yoked)
print('yoked',report['yoked'])
for side in [1,-1]:
    np.testing.assert_array_equal(traces(f'reverse_{side}_blind')['qpos'],traces(f'reverse_{side}_relay')['qpos'])
a,b=traces('veer_1_intact'),traces('veer_-1_intact')
np.testing.assert_array_equal(a['qpos'][:201],b['qpos'][:201])
np.testing.assert_array_equal(a['turn'][:201],b['turn'][:201])
for begin,end in [(500,600),(900,1000)]:
    values=[round(float(np.degrees(x['yaw'][begin:end]).mean()),2) for x in (a,b)]
    report[str(begin*2)+'ms']=values
    print(begin*2,values)
    assert values[0]*values[1]<0
if len(rows('within'))==12:
    report['within']=metrics(rows('within'))
    print('within',report['within'])
(OUT/'summary.json').write_text(json.dumps(report,indent=2))
