import numpy as np,hashlib,json,sys,base64
from pathlib import Path
def load(key):
 return json.loads((Path('thirst_circuit')/(key+'.json')).read_text())
t=load('launch_court')
s=load('social')['groups']
g=load('court_inputs')['groups']
l=t['launchGlobalIds']
r=load('recruitment')
assert len(set(l))==492 and [r['local'][i] for i in t['launchSlots']]==l
p=Path('native_fly/graph')
ptr,post,n=[np.load(p/(name+'.npy'),mmap_mode='r') for name in ['ptr','post','counts']]
sign=np.fromfile('fly-brain/public/data/ntsign.bin',dtype='<f4')
amount=np.zeros(len(ptr)-1,dtype='int64')
for i in range(0,len(n),400000):
 np.add.at(amount,post[i:i+400000],n[i:i+400000])
def csr(x,k,fmt):
 return np.frombuffer(base64.b64decode(x[k]['data']),dtype=fmt)
found=set()
report={}
for way in ['launchToCourt','courtToLaunch']:
 a=0
 pairs=0
 for k,v in t[way].items():
  pre,target=(l,s[k]) if way=='launchToCourt' else (g[k] if k=='middle' else s[k],l)
  sg=t['launchSigns'] if way=='launchToCourt' else t['sourceSigns'][k]
  den=t['targetFullIn'][k] if way=='launchToCourt' else t['launchFullIn']
  assert np.array_equal(amount[target],den)
  assert np.array_equal(sign[pre],sg)
  off,cols,w=csr(v,'offsets','<u4'),csr(v,'columns','<u2'),csr(v,'weights','<u2')
  for i,x in enumerate(pre):
   if off[i]==off[i+1]: continue
   row=dict(zip(post[ptr[x]:ptr[x+1]].tolist(),n[ptr[x]:ptr[x+1]].tolist()))
   for j in range(off[i],off[i+1]):
    y=target[cols[j]]
    assert row[y]==int(w[j]) and x!=y and (x,y) not in found
    found.add((x,y));pairs+=1;a+=int(w[j])
 report[way]=dict(pairs=pairs,contacts=a)
for k in ('social','display','court_inputs','direction'):
 d=load(k);groups=d['groups']; overlap=set()
 for name,e in d['edges'].items():
  if '>' not in name:continue
  x,y=name.split('>')
  if x not in groups or y not in groups or not e or not isinstance(e[0],int) or len(e)%3: continue
  for i in range(0,len(e),3):
   if e[i]>=len(groups[y]) or e[i+1]>=len(groups[x]):continue
   ab=groups[x][e[i+1]],groups[y][e[i]]
   if ab in found: overlap.add(ab)
 report[k+'Overlap']=len(overlap)
report['script']=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
print(report)
Path(sys.argv[1]).write_text(json.dumps(report,indent=2)+'\n')
