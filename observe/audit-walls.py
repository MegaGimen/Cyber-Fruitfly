"""Check the numbers in essay.md against recorded runs."""
from pathlib import Path
import csv,json,statistics
root=Path(__file__).resolve().parents[1]/'results/walls'
base=root/'legacy'
def load(n):
 return [json.loads(s) for s in (base/(n+'.jsonl')).read_text().splitlines()]
t,c,v=[load(k) for k in ('trials','cuts','variation')]
assert (len(t),len(c),len(v))==(50,40,72)
for i,median in zip([1,6,7,8,9],[1.98,1.49,1.80,1.53,None]):
 r=[s for s in t if s['i']==i]
 assert len({s['seed'] for s in r})==10
 assert statistics.median(s['firstMeal'] for s in r)==median if median else all(s['firstMeal'] is None and s['walls'][0][3] for s in r)
 if i in [6,7,8]:
  assert all(len(s['atMeal'])==(2 if i==8 else 1) and all(z==([0,1,0,0] if i==7 else [1,0,0,0]) for z in s['atMeal']) for s in r)
for cut,expected in [('escape',[0,10,10,10]),('flight',[0,10,10,10]),('smell',[10,0,0,3]),('walk',[10,0,0,0])]:
 r=[s for s in c if s['key']==cut]
 assert [sum(bool(s[k]) for s in r) for k in ['over','around','collisions','firstMeal']]==expected
for variant,hits,eaten in [('visual',9,24),('edge',23,24),('passive',24,0)]:
 r=[s for s in v if s['variant']==variant]
 assert len(r)==24 and sum(s['collisions']>0 for s in r)==hits and sum(s['firstMeal']!=None for s in r)==eaten
# Recheck the old paper/results above. The current plant can land on an
# obstacle: distinguish touching the top from both clearing and wall strikes.
base=root
t,c,v=[load(k) for k in ('trials','cuts','variation')]
assert (len(t),len(c),len(v))==(50,40,72)
for i,seconds in zip([1,6,7,8,9],[3.5,2.095,3.325,2.35,None]):
 r=[s for s in t if s['i']==i]
 assert len(r)==len({s['seed'] for s in r})==10
 if seconds:
  assert all(s['firstMeal'] is not None and s['intake']>.01 for s in r)
  assert abs(statistics.median(s['firstMeal'] for s in r)-seconds)<.001
 else:
  assert all(s['firstMeal'] is None and s['walls'][0][3]>0 for s in r)
 for s in r:
  if i==6:
   assert s['atMeal']==[[1,0,0,0]] and s['walls'][0][4]>0
  if i==7:assert s['atMeal']==[[0,1,0,0]]
  if i==8:assert s['atMeal']==[[1,0,0,0],[0,0,1,0]]
for cut,expected in [('escape',[0,10,10,10]),('flight',[0,10,10,10]),('smell',[3,7,0,5]),('walk',[0,0,0,0])]:
 r=[s for s in c if s['key']==cut]
 assert len({s['seed'] for s in r})==10
 assert [sum(bool(s[k]) for s in r) for k in ['over','around','collisions','firstMeal']]==expected
for variant,hits,eaten in [('visual',1,24),('edge',24,17),('passive',24,0)]:
 r=[s for s in v if s['variant']==variant]
 assert len(r)==24 and sum(s['collisions']>0 for s in r)==hits and sum(s['firstMeal']!=None for s in r)==eaten
rows=[]
for s in t:
 rows.append(dict(batch='preset',scene=s['scene'],seed=s['seed'],time=s['firstMeal'],intake=s['intake'],height=s['maxZ'],over=sum(w[0] for w in s['walls']),around=sum(w[1] for w in s['walls']),top=sum(w[2] for w in s['walls']),collisions=sum(w[3] for w in s['walls'])))
for s in c+v:
 rows.append(dict(batch='cut' if 'key' in s else 'variation',scene=s.get('key',s.get('variant')),seed=s['seed'],time=s['firstMeal'],intake=s['intake'],height=s['maxZ'],over=s['over'],around=s['around'],top=s['top'],collisions=s['collisions'],barrier=s.get('height',2.5),halfWidth=s.get('span',10),x=s.get('x',0)))
with open(base/'all.csv','w',encoding='utf-8-sig') as f:
 out=csv.DictWriter(f,rows[-1].keys(),lineterminator='\n');out.writeheader();out.writerows(rows)
print('Verified both the original and current 162-run cohorts')
