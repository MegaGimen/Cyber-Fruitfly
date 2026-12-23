"""Complete presynaptic lookup to bristles and their motor recipients.
No graph ranking or path is supplied to the controller as an instruction.
"""
from bitter_source import root,save,out
from collections import Counter,defaultdict
from bisect import bisect_right
import array,struct,ast,csv,json,sys
names=('unknown','acetylcholine','gaba','glutamate','dopamine','serotonin','octopamine','histamine')
src=root/'native_fly/graph'
def header(f,kind):
 assert f.read(8)==b'\x93NUMPY\x01\x00'
 h=ast.literal_eval(f.read(int.from_bytes(f.read(2),'little')).decode())
 assert h['descr']==kind and not h['fortran_order']
 return h['shape'][0]
def vectors():
 assert sys.byteorder=='little'
 with (src/'ptr.npy').open('rb')as f:
  n=header(f,'<i8')-1
  ptr=array.array('q')
  ptr.fromfile(f,n+1)
 assert n==165122 and ptr[-1]==25563197
 pre=root/'fly-brain/public/data'
 with (pre/'neurons.bin').open('rb') as f:
  assert struct.unpack('<I',f.read(4))[0]==n
  f.seek(8);body=array.array('q');body.fromfile(f,n)
  f.seek(8+30*n);nt=f.read(n)
 with (pre/'ntsign.bin').open('rb')as f:
  sign=array.array('f');sign.fromfile(f,n)
 return ptr,body,nt,sign
def main():
 ptr,body,nt,sign=vectors()
 classes=['LB1a','LB1b','LB1c','LB1d','LB1e','LB3a','LB3b','LB3c','BM_Taste']
 motor=['MN7','MN8']
 groups={k:[]for k in classes+motor}
 with (src/'nodes.csv').open()as f:
  for i,r in enumerate(csv.DictReader(f)):
   n=r['type']
   if n in groups:
    assert int(r['bodyId'])==body[i]
    groups[n].append(i)
    if n in classes:assert r['superclass']=='cb_sensory'
 assert [len(g)for g in groups.values()]==[11,6,16,5,19,17,11,23,40,4,2]
 units={i:k for k in ('BM_Taste',*motor)for i in groups[k]}
 wanted={i:k for k in classes for i in groups[k]}
 source=defaultdict(list);target=defaultdict(list)
 direct=Counter();lookup=bytearray(len(body))
 for i in units:lookup[i]=1
 with (src/'post.npy').open('rb')as p,(src/'counts.npy').open('rb')as c:
  assert header(p,'<i4')==header(c,'<u2')==ptr[-1]
  origin=p.tell();nums=c.tell()
  for i,k in wanted.items():
   p.seek(origin+ptr[i]*4);c.seek(nums+ptr[i]*2)
   u=array.array('i');v=array.array('H')
   count=ptr[i+1]-ptr[i]
   u.fromfile(p,count);v.fromfile(c,count)
   for j,w in zip(u,v,strict=True):
    source[j].append([i,w])
    if j in units:direct[k,units[j]]+=w
  p.seek(origin);c.seek(nums)
  for start in range(0,ptr[-1],262144):
   q=min(ptr[-1]-start,262144)
   u=array.array('i');v=array.array('H');u.fromfile(p,q);v.fromfile(c,q)
   for j,i in enumerate(u):
    if not lookup[i]:continue
    k=bisect_right(ptr,start+j)-1
    target[k].append([i,v[j]])
 assert direct['BM_Taste','MN7']==211 and direct['BM_Taste','MN8']==5
 kept=sorted(set(source)&set(target))
 anno={}
 desired=set(kept)|set(target)|set(wanted)|set(units)
 with (src/'nodes.csv').open()as f:
  for i,r in enumerate(csv.DictReader(f)):
   if i in desired:anno[i]=[body[i],r['type'],names[nt[i]],sign[i],r['superclass']]
 assert len(anno)==len(desired)
 namesByTarget=['BM_Taste','MN7','MN8']
 paths=[]
 for j in kept:
  ing=Counter();eg=Counter()
  for i,k in source[j]:ing[wanted[i]]+=k
  for i,k in target[j]:eg[units[i]]+=k
  if j in wanted or j in units:continue
  paths.append({'index':j,'in':dict(ing),'out':dict(eg)})
 terminals=[]
 for i in sorted(target):
  if names[nt[i]]!='gaba':continue
  assert sign[i]<0
  terminals.append([i,body[i],target[i]])
 positions=[]
 for k in namesByTarget:
  rows=[(p['index'],sum(p['in'].get(q,0)for q in classes[:4]),p['out'][k])for p in paths if k in p['out'] and nt[p['index']]==2]
  rows=sorted([(j,x,y)for j,x,y in rows if x],key=lambda t:(-t[1]*t[2],t[0]))
  print(k,'direct from bitter',sum(direct[q,k]for q in classes[:4]),'GABA donors',len(rows),'top',[(anno[j][1],body[j],x,y)for j,x,y in rows[:5]])
  positions.append(rows)
 data={'groups':groups,'labels':anno,'direct':{k:[direct[k,j]for j in namesByTarget]for k in classes},'order':namesByTarget,'interneurons':paths,'gabaSources':terminals,'bitterGaba':positions}
 save(out/'anatomy.json',data)
 print('selected analogues',len(kept),'presynaptic candidates',len(terminals))
if __name__=='__main__':main()
