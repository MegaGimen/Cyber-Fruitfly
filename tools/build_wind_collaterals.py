"""Use only existing MaleCNS owners. Count active inputs independently of
the complete per-target anatomical load. No behavioural measurement is read.
"""
from pathlib import Path
import argparse,csv,json
from collections import Counter
import numpy as np
root=Path(__file__).resolve().parents[1]
graph=root/'native_fly/graph'
packed=root/'fly-brain/public/data'
target=root/'thirst_circuit/wind_collaterals.json'

def read(k):
    return json.loads((root/(k+'.json')).read_bytes())

def build():
    t,p,w,landing,init,launch=[read(k) for k in ('motor/projections','motor/periphery',
        'thirst_circuit/wing_power','thirst_circuit/landing_inputs','motor/initiation','thirst_circuit/recruitment')]
    nodes=list(csv.DictReader((graph/'nodes.csv').open()))
    sign=np.fromfile(packed/'ntsign.bin',dtype='<f4')
    with (packed/'neurons.bin').open('rb')as f:
        size=int.from_bytes(f.read(4),'little')
        assert size==len(sign)==len(nodes)
        f.seek(8+30*size)
        nt=f.read(size)
    ptr,post,cnt=(np.load(graph/(k+'.npy'),mmap_mode='r')for k in ('ptr','post','counts'))
    core=[x['idx'] for x in read('thirst_circuit/circuit')['unified']['nodes']]
    wind=p['groups']['windIN']
    jo=p['groups']['jo']
    relay=w['groups']['relay']
    duplicate={}
    for k,d in (('core',core),('relay',relay)):
        duplicate[k]=[[j,d.index(i),i,int(nodes[i]['bodyId'])]for j,i in enumerate(wind)if i in d]
    assert [len(x)for x in duplicate.values()]==[3,8]
    assert len(set(i for a in duplicate.values() for _,_,i,_ in a))==11
    # In the existing periphery the same five contacts to DNa04 are
    # present in the wing relay file. The relay owner retains them.
    excluded=set()
    for part in (t,p,w,landing,init):
        g=part['groups']
        for key,values in part['edges'].items():
            a,b=key.split('>')
            if a not in ('jo','windIN','relay'):continue
            for e in range(0,len(values),3):
                i,j=g[a][values[e+1]],g[b][values[e]]
                excluded.add((i,j))
    common=set(wind)&set(relay)
    bank=[p['edges']['windIN>bank'][k:k+3] for k in range(0,len(p['edges']['windIN>bank']),3)]
    old={(wind[i],p['groups']['bank'][j],n)for j,i,n in bank if wind[i]in common}
    same=set()
    r=w['edges']['relay>bank']
    for k in range(0,len(r),3):
        j,i,n=r[k:k+3]
        if relay[i]in common:same.add((relay[i],w['groups']['bank'][j],n))
    assert same==old and sum(n for _,_,n in old)==5
    # Register unshared descending/flight inputs and only the free
    # launch owners. Occurrences already assigned elsewhere stay there.
    slots={}
    for key in ('drive','boost','bridge','gf','long','land','flowIN','saccade'):
        for j,i in enumerate(t['groups'][key]):
            assert i not in slots
            slots[i]=(key,j)
    for j,i in enumerate(relay):
        assert i not in slots
        slots[i]=('relay',j)
    taken={i for i,*_ in launch['owners']}
    for j,i in enumerate(launch['local']):
        if j in taken or i in slots:continue
        slots[i]=('launch',j)
    rows=[];receivers={};active=Counter()
    for key,g in (('jo',jo),('windIN',wind)):
        for slot,i in enumerate(g):
            polarity=p['cells'][str(i)][3] if key=='jo' else float(sign[i]) if nt[i]in (1,2,3) else 0
            for k in range(ptr[i],ptr[i+1]):
                j=int(post[k])
                if i==j or j not in slots or (i,j)in excluded:continue
                if j not in receivers:receivers[j]=len(receivers)
                rows.append([key,slot,receivers[j],int(cnt[k]),polarity,int(nodes[i]['bodyId']),nt[i]])
                active[j]+=int(cnt[k])
    loads=Counter()
    mask=np.zeros(size,dtype=bool)
    mask[list(receivers)]=True
    for k in range(0,len(post),500000):
        p0=post[k:k+500000]
        local=np.flatnonzero(mask[p0])+k
        for j,count in zip(post[local],cnt[local]):loads[int(j)]+=int(count)
    targets=[]
    for i in receivers:
        a,j=slots[i]
        assert loads[i]>=active[i]
        targets.append([a,j,i,int(nodes[i]['bodyId']),loads[i],active[i]])
    return dict(specimen='MaleCNS v1',shared=duplicate,bankDuplicate=[list(t)for t in sorted(old)],targets=targets,
        targetLayout=['group','slot','idx','bodyId','total','represented'],rows=rows,
        edgeLayout=['source','slot','recipient','contacts','sign','bodyId','nt'])

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('--check',action='store_true')
    d=build()
    data=(json.dumps(d,separators=(',',':'))+'\n').encode()
    if a.parse_args().check:assert data==target.read_bytes()
    else:target.write_bytes(data)
    print(len(d['rows']),sum(r[3]for r in d['rows']),len(d['targets']))
    q=Counter()
    for t in d['targets']:q[t[0]]+=t[5]
    print(q)
