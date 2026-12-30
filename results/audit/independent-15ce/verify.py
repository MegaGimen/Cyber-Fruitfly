import hashlib,json
from pathlib import Path
base=Path(__file__).parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def here(f):return json.loads((base/(f+'.json')).read_text())
def original(k):return json.loads(Path('results/audit/phase15ce_'+k+'.json').read_text())
for study,script in [('landing_timecourse','landing_timecourse'),('lineage','lineage_probe'),('oral_pose','oral_pose_budget'),('launch_court','launch_court_study')]:
 assert original(study)['harness']==sha(Path('audit/'+script+'.mjs'))
o=here('oral')
assert o['arms']==original('oral_pose')['arms']
rows=[r for a in o['arms'] for r in a['rows']]
assert len(rows)==30 and all(r[k]!=None for k in ['head','rostrum','haustellum','poseAt','lipLowMm'] for r in rows)
print('Oral replay OK')
ordered=lambda a:sorted(a,key=lambda x:x['room'])
assert ordered(here('inventory'))==ordered(original('inventory_180s'))
s=original('survival_180s')
for r in s['rows']:
 v=here('resume/'+r['mode'])
 assert v['runtimeSha256']==s['runtimeSha256']
 u=v['rows'][0]
 assert u['restores'][-1]['ms']==180000 and u['tag']==r['tag'] and u['alive'] and u['dayMs']==180360
 print('Resumed',u['mode'],u['dayMs'])
t=original('launch_court')
arms=t['orchardArms']+t['controlArms']+t['unseenArms']
assert len(arms)==24 and all(a['engagedMs']==a['ejected']==a['spermReceived']==0 for a in arms)
for key in ['launchToCourt','courtToLaunch']:
 for k in ['pairs','contacts']:
  assert here('graph')[key][k]==t['bridgeStats'][key+k.title()]
assert here('graph')['script']==sha(base/'graph.py')
p=here('paired')
assert p['script']==sha(base/'paired.mjs')
for name,a in zip(['intact','off'],arms[:2]):
 for k in ['physicalSha','neuralSha']:assert p[name][k]==a[k]
 assert p[name]['spikes']==a['aspSpikes']
 print(name,p[name]['peaks'])
for k in ['feedback','forward']:
 assert [e[k]>0 for e in p['pulse']['epochs']]==[True,False,True]
assert p['pulse']['early']!=p['intact']['early']
d=here('drink')
assert d['script']==sha(base/'drink.mjs')
for k in ('intact','off'):
 a=d[k]
 assert abs(sum(a['drawn'])-a['residual']-a['foodNL']-a['waterNL'])<1e-6
 print(k,a['ms'],a['waterNL'],a['foodNL'],a['visits'])
