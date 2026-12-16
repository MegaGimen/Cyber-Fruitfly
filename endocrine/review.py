from pathlib import Path
import json,csv
from math import isclose
P=Path(__file__).resolve().parents[1]/'results/neural'
def read(name):
 return [json.loads(s) for s in (P/(name+'.jsonl')).read_text().splitlines()]
for k,total in [('baseline',59),('clamp',30),('lesions',16),('heldout',16)]:
 rows=read(k)
 assert len(rows)==total
 with open(P/(k+'.csv'),'w',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,list(dict.fromkeys(key for r in rows for key in r)),lineterminator='\n')
  w.writeheader()
  for r in rows:w.writerow(r)
x={r['name']:r for r in read('clamp')}
for metric,a,b in [('pn','hungry-left','insulin-only'),('strideBias','hungry-left','insulin-only'),('strideBias','hungry-left','sNPFR-cut'),('mn','sweet-hungry','sweet-fed'),('P1','social-fed','social-fasted'),('P1','social-Dh31','social-fed'),('vpo','virgin','mated'),('vpo','virgin','no-hearing'),('ovi','mated','virgin'),('ovi','mated','no-SPR'),('ovi','mated','no-oviDN'),('ovi','no-oviIN','virgin'),('advance','sweet-no-halt','sweet-hungry')]:
 assert x[a][metric]>x[b][metric],(metric,a,b)
assert isclose(x['social-no-Dh31R']['P1'],x['social-fed']['P1'])
assert abs(x['equal']['strideBias'])<1e-12 and x['unbalanced-equal']['strideBias']!=0
assert all(x[k]['strideBias']==0 for k in ['fasted-no-odor','fed-no-odor','no-DNa02','relay-cut'])
print('All endocrine and disconnection comparisons passed.')
