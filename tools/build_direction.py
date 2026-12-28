"""MaleCNS steering inputs and downstream contacts, single specimen.

The DM1 chain uses the original anatomical LH branches. MBON32 and four
LAL classes are based on the eLife steering paper (102230, Fig. 7).
For DM5, keep complete cell types of lateral horn paths with >=18
contacts at each of three stages. The screening rule takes no valence,
side of turning, task, chamber positions or trajectory as input.
"""
from collections import Counter, defaultdict
from pathlib import Path
import json
import argparse
import csv

import numpy as np
import pyarrow as pa
import pyarrow.feather as pf
import pyarrow.compute as pc

p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
args = p.parse_args()
root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"


def read(name):
    return json.loads((root / name).read_text())


ptr, post, numbers = [np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr","post","counts")]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
entry = {}
label = []
ids = []
by = defaultdict(list)
for i,r in enumerate(csv.DictReader((raw / "nodes.csv").open())):
    ids.append(int(r["bodyId"]))
    label.append(r["type"])
    entry[ids[-1]] = i
    by[label[-1]].append(i)


def rows(i):
    lo,hi=int(ptr[i]),int(ptr[i+1])
    return zip(post[lo:hi].tolist(),numbers[lo:hi].tolist())


def out(a):
    acc=Counter()
    for i in a:
        for j,n in rows(i):
            acc[j]+=n
    return acc


def contacts(i,group):
    return sum(n for j,n in rows(i) if j in group)


core=read("thirst_circuit/circuit.json")["unified"]
main=[v["idx"]for v in core["nodes"]]
launch=read("thirst_circuit/recruitment.json")
limb=read("motor/projections.json")["groups"]
visual=read("ecology/circuits.json")
mb=read("learning/mushroom.json")
memory={k:[entry[i] for i in v] for k,v in mb["ids"].items()}
court=read("thirst_circuit/social.json")["groups"]
show=read("thirst_circuit/display.json")
dm5=read("motor/dm5.json")
groups={
    "dm1":visual["smell"]["dst"],
    "dm5":dm5["dst"],
    "lh":limb["lh"],
    "visual":limb["aotu"][:4],
    "learnt":memory["mbon"],
    "apl":memory["apl"],
    "kc":memory["kc"],
}
assert groups["dm1"] == read("endocrine/extra.json")["male"]["odorA"][0]["src"]
assert sorted(groups["dm5"])==by["DM5_lPN"]
groups.update({k:by[k] for k in ["MBON32","LAL170","LAL171","LAL074","LAL018"]})
dn=["DNa02","DNa01","DNa03","DNg13"]
groups.update({k:[v for v in main if label[v]==k]for k in dn})
local=["MBON32","LAL170","LAL171","LAL074","LAL018"]
# Select both signs. Keep the individual edges even below the selection floor.
level=18
first=set()
second=set()
for i,n in out(groups["dm5"]).items():
    if n<level or not label[i].startswith("LH"):
        continue
    for j,w in rows(i):
        if w<level or not label[j] or i==j or contacts(j,groups["DNa02"])<level:
            continue
        first.add(label[i])
        second.add(label[j])
print("DM5", sorted(first),sorted(second))
for k in sorted(first|second):
    if k in groups or set(by[k]).issubset(groups["lh"]):
        continue
    shared=[i for i in by[k] if i in main]
    rest=[i for i in by[k]if i not in main]
    if shared: groups[k+"Shared"]=shared
    if rest:
        groups[k]=rest
        local.append(k)
support=[k for k in groups if k not in local+dn+['dm1','dm5','lh','visual','learnt','apl','kc']]
flat=sum(groups.values(),[])
assert len(flat)==len(set(flat)), "overlap"
tracked=set(flat+memory["orn"]+memory["pn"]+by['PPL103'])
cols=pf.read_table(root/'doomfly/connectome_data/malecns_v1/annotations.feather',
                  columns=['bodyId','rootSide','somaSide'],use_threads=False,memory_map=True)
q=cols.filter(pc.is_in(cols['bodyId'],value_set=pa.array([ids[i] for i in tracked])))
sides={entry[r['bodyId']]:r['rootSide']or r['somaSide']or '?' for r in q.to_pylist()}
del q,cols
# Receptor weighting follows ipsi- and contralateral contacts, including
# unknown root sides at equal proportions. It does not assign an approach sign.
orn=[{'L':1.,'R':0.}.get(sides.get(i),.5) for i in memory['orn']]
def lateral(rows,source):
    result=[]
    for r in rows:
        full=sum(abs(w)for j,w in r)
        value=sum(abs(w)*source[j]for j,w in r)/full if full else .5
        result.append(round(value,8))
    return result
pn=lateral(mb['op'],orn)
kc=lateral(mb['pk'],pn)
print('lateral located',sum(v!=.5 for v in orn),len(orn),min(kc),max(kc))
print('KC to MBON32',[(i,sides[i],contacts(i,groups['DNa02']))for i in groups['MBON32']])
order={i:(name,k)for name,nodes in groups.items()for k,i in enumerate(nodes)}
maps={k:[main.index(i)for i in groups[k]]for k in dn+support}
launchSlots=[];touchSlots=[]
for key in local+['visual']:
    for j,i in enumerate(groups[key]):
        if i in launch['local']:
            v=launch['local'].index(i)
            known=[(n,k)for slot,n,k in launch['owners']if slot==v]
            if key in local:
                assert not known,(v,known,key)
                launchSlots.append([key,j,v])
        if i in limb['touchIN']:
            touchSlots.append([key,j,limb['touchIN'].index(i)])
        if key in local:
            assert not any(i in court[k] for k in court),(key,i,'court')
            assert not any(i in show["groups"][k]for k in show['local']),(key,i,'display')
print('core',support,'launch aliases',launchSlots,'touch',touchSlots)
pairs=set()
def link(fr,to):
    for i in fr:
        for j in to:
            if i!=j:pairs.add(i+'>'+j)
link(['dm1'],['lh'])
pairs.add('lh>lh')
link(['dm5'],sorted(first))
link(sorted(first),local+support+['lh'])
link(['lh','visual','learnt','apl','kc'],['MBON32'])
link(['visual'],['LAL170','LAL171','LAL074','LAL018'])
link(['MBON32'],['LAL170','LAL171','LAL074','LAL018'])
link(['LAL170','LAL171'],['LAL074','LAL018'])
link(['lh','visual']+local,dn)
# Only new edges. Core -> core and the compass have their own integrators.
known={(main[i],main[j])for i,j,n in core['edges']}
em={}
for i,(k,a) in order.items():
    if k in dn+support:continue
    for j,n in rows(i):
        if j not in order or i==j or (i,j) in known:continue
        t,b=order[j]; name=k+'>'+t
        if name not in pairs:continue
        if name=='lh>lh' and not (a<6<=b<8 or 8<=a<10<=b<16):continue
        em.setdefault(name,[]).extend([a,b,n])
# The two earlier LH groups and four sensory input types are shared
# by the launch pathway. Release into a shared relay exactly once.
slots={i:(k,j)for k,j,i in launchSlots}
skip=[]
for tag,e in launch['edges'].items():
    source,role=tag.split(">")
    if role.split('.')[0] != 'relay' or source not in ('lh','lc','steer','core'):continue
    for n in range(0,len(e),4):
        pos,slot=e[n:n+2]
        if slot not in slots:continue
        i=main[pos]if source=='core' else limb['lh'][pos]if source=='lh' else -1
        if i not in order:continue
        a,x=order[i]
        b,y=slots[slot]
        row=em.get(a+'>'+b,[])
        if any((row[u],row[u+1])==(x,y) for u in range(0,len(row),3)):
            skip.append([tag,n//4])
print('edges',[(key,len(v)//3,sum(v[2::3]))for key,v in em.items()if key.endswith('>DNa02') or key.endswith('>MBON32')])
print('skip',len(skip))
locs={k:[[ids[i],label[i],sides.get(i,'?'),float(sign[i])]for i in v] for k,v in groups.items() if k!='kc'}
slow={}
for key in ("pre","legMN"):
    posts={i:j for j,i in enumerate(limb[key])}
    terms=[]
    for a,i in enumerate(groups["DNa01"]):
        for j,n in rows(i):
            if j in posts:
                terms.extend([a,posts[j],n])
    slow[key]=terms
print("slow steering",[(k,len(v)//3,sum(v[2::3]))for k,v in slow.items()])
db=dict(slow=slow,specimen='MaleCNS v1.0' ,groups=groups,local=local,core=maps,layer1=sorted(first),support=support,
        cells=locs,edges=em,launch=launchSlots,touch=touchSlots,skip=skip,ornLocated=sum(v!=.5 for v in orn),kcLeft=kc)
tgt=root/'thirst_circuit/direction.json'
data=json.dumps(db,separators=(',',':'),allow_nan=False)+'\n'
if args.check:assert tgt.read_text()==data
else:tgt.write_text(data)
print('cells',len(flat),'edges',sum(len(v)//3 for v in em.values()),'contacts',sum(sum(v[2::3])for v in em.values()))
