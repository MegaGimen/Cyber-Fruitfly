"""MaleCNS v1. Fig 1 and 3 of Liessem et al., doi:10.64898/2025.12.13.693955.
Use specimen group IDs, not all DNg06 cells. Preserve all existing owners.
Only local connectivity and cell annotations are needed for this export.
"""
import argparse,csv,json,hashlib
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root=Path(__file__).resolve().parents[1]
gr=root/'native_fly/graph'
dest=root/'thirst_circuit/landing_ensemble.json'
classes=['PS058','DNp07','DNp10','DNp47','DNg79','DNb05','DNg06','aSP22','IN12A001','IN12B018']
motor_groups=[800073,800383,800898,802944,802751]

def read(k):
    return json.loads((root/(k+'.json')).read_bytes())

def collect():
    t=read('motor/projections')
    wing=read('thirst_circuit/wing_power')
    prior=read('thirst_circuit/landing_inputs')
    contact=read('thirst_circuit/engagement')
    m=read('motor/thermal')
    rows=list(csv.DictReader((gr/'nodes.csv').open()))
    ptr,post,cnt=(np.load(gr/(k+'.npy'),mmap_mode='r')for k in ('ptr','post','counts'))
    ann=pf.read_table(root/'doomfly/connectome_data/malecns_v1/annotations.feather',
        columns=['bodyId','type','instance','group','somaSide'],memory_map=True,use_threads=False)
    cell={int(q['bodyId']):q for q in ann.filter(pc.is_in(ann['type'],value_set=pa.array(classes))).to_pylist()}
    sign=np.fromfile(root/'fly-brain/public/data/ntsign.bin',dtype='<f4')
    with (root/'fly-brain/public/data/neurons.bin').open('rb')as f:
        length=int.from_bytes(f.read(4),'little')
        assert len(rows)==length==len(sign)
        f.seek(8+30*length)
        nt=f.read(length)
    groups=defaultdict(list)
    for i,d in enumerate(rows):
        if d['type'] not in classes:continue
        c=cell[int(d['bodyId'])]
        assert c['type']==d['type']
        if c['type']=='DNg06' and c['group']!=19871:continue
        if c['type'] in classes[-2:]:assert int(c['group']) in motor_groups
        groups[d['type']].append(i)
    assert [len(groups[t])for t in classes]==[2,2,2,2,4,2,5,2,4,6]
    local=sum([groups[k]for k in classes],[])
    idx={i:j for j,i in enumerate(local)}
    registry={k:g for k,g in (('land',t['groups']['land']),('relay',wing['groups']['relay']),
                            ('arm',contact['groups']['arm']),('asp',contact['groups']['asp']))}
    owners={}
    for k,g in registry.items():
        for slot,i in enumerate(g):
            if i in idx:
                assert i not in owners
                owners[i]=(k,slot)
    assert Counter(k for k,j in owners.values())=={'land':4,'relay':2,'arm':3,'asp':2}
    # thermal.dn is an obsolete, non-executed aggregate in CandidateRoom.
    heat=[(idx[i],j) for j,i in enumerate(m['groups']['dn']) if i in idx]
    assert len(heat)==2
    source=t['groups']['loom']
    optic={i:j for j,i in enumerate(source)if rows[i]['type']=='LPLC4'}
    assert len(optic)==97
    dst={i:('state',j) for j,i in enumerate(local)}
    for k in ['legMN','pre']:
        for j,i in enumerate(t['groups'][k]):
            assert i not in dst
            dst[i]=(k,j)
    # Register only the established paths. Contacts already evaluated
    # via the courtship arm belong to that pathway in males; the same
    # physical axons enter the common leg pool directly in females.
    prior_edges={}
    for name,model in [('motor',t),('wing',wing),('landing',prior),('court',contact)]:
        for label,e in model['edges'].items():
            a,b=label.split('>')
            for r in range(0,len(e),3):
                s=model['groups'][a][e[r+1]]
                h=model['groups'][b][e[r]]
                if h not in dst or (s not in idx and s not in optic):continue
                assert (s,h) not in prior_edges
                prior_edges[s,h]=[name,label,e[r+2]]
    fields=defaultdict(list);existing=Counter();edgeTotals=Counter()
    fn=defaultdict(Counter)
    for i in list(optic)+local:
        a=rows[i]['type']
        for r in range(ptr[i],ptr[i+1]):
            j,count=int(post[r]),int(cnt[r])
            if j==i or j not in dst:continue
            target,slot=dst[j]
            b=rows[j]['type']
            route=None
            if a=='LPLC4' and b in classes[:7]:route='eye'
            if a=='PS058' and b in classes[1:7]:route='visualRelay'
            if a in classes[1:8] and b in classes[-2:]:
                route='core'
                fn[int(cell[int(rows[j]['bodyId'])]['group'])][a]+=count
            if a in classes[1:] and target!='state':route=target
            if not route:continue
            owner=prior_edges.get((i,j))
            if owner:
                assert owner[2]==count
                existing[owner[0]+'/'+owner[1]]+=count
                if owner[0]!='court':continue
                if a=='aSP22':
                    # No male-specific source exists in females.
                    continue
                assert b not in classes and target=='legMN'
                route='femaleMN'
            sourceSlot=optic[i] if a=='LPLC4'else idx[i]
            fields[route].append([sourceSlot,slot,count])
            edgeTotals[route]+=count
    assert existing['motor/loom>land']==2361
    assert existing['motor/land>pre']==728
    assert existing['motor/land>legMN']==1007
    assert existing['wing/land>relay']==391
    # In addition to 475 contacts onto IN12A001, 12 contacts
    # converge on DNg79 upstream of the five premotor groups.
    assert sum(v[2] for v in prior_edges.values() if v[:2]==['court','asp>arm'])==487
    assert existing['court/asp>arm']==475
    assert existing['court/asp>fore']==322
    assert existing['court/arm>fore']==1119
    loads=Counter()
    mask=np.zeros(length,dtype=bool)
    mask[local]=True
    for base in range(0,len(post),500000):
        p=post[base:base+500000]
        ix=np.flatnonzero(mask[p])+base
        for k,v in zip(post[ix],cnt[ix]):loads[int(k)]+=int(v)
    units=[]
    for i in local:
        body=int(rows[i]['bodyId']);c=cell[body]
        assert float(sign[i])==(-1 if c['type']=='IN12B018'else 1)
        units.append(dict(idx=i,body=body,type=c['type'],group=int(c['group']),side=c['somaSide'],
            nt=int(nt[i]),sign=int(sign[i]),owner=owners.get(i,['local',idx[i]]),load=loads[i]))
    assert {k:sum(1 for x in units if x['group']==k)for k in motor_groups}==dict.fromkeys(motor_groups,2)
    return dict(specimen='MaleCNS v1',source='10.64898/2025.12.13.693955',cells=units,
        archivalHeat=heat,represented=existing,contacts=edgeTotals,convergence=fn,edges=fields)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--check',action='store_true')
    cfg=ap.parse_args()
    d=collect()
    data=(json.dumps(d,separators=(',',':'))+'\n').encode()
    if cfg.check:assert data==dest.read_bytes()
    else:dest.write_bytes(data)
    print(d['contacts'],d['represented'])
    print({k:sum(v.values())for k,v in d['convergence'].items()},hashlib.sha256(data).hexdigest())
