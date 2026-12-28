"""Determine sex-specific launch membership and first-order female pC1 outputs.

BANC v888 and MaleCNS v1.0 indexes are separate. Match cell types and
hemispheres, only when one annotated BANC target and one model target
have that type and side. This is a homolog hypothesis, not a common ID.
"""
import argparse
import os
import json
import hashlib
from pathlib import Path
from collections import Counter,defaultdict
import pyarrow as pa
import pyarrow.feather as pf
import pyarrow.ipc as ipc
import pyarrow.compute as pc
parser=argparse.ArgumentParser()
parser.add_argument('--check',action='store_true')
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
banc=Path(os.environ.get("CYBER_BANC",root.parent/'banc/888'))
def read(name):
    return json.loads((root/name).read_text())
def extract(path,cols,index,keys):
    table=pf.read_table(path,columns=cols,memory_map=True,use_threads=False)
    query=pa.array(list(keys),type=table[index].type)
    use=table.filter(pc.is_in(table[index],value_set=query))
    return use.to_pylist()
def digest(p):
    h=hashlib.sha256()
    with open(p,'rb')as handle:
        for chunk in iter(lambda:handle.read(2**20),b''): h.update(chunk)
    return h.hexdigest()
brain=read('thirst_circuit/circuit.json')['unified']
q=read('thirst_circuit/recruitment.json')
limb=read('thirst_circuit/stride.json')
nav=read('thirst_circuit/direction.json')
female=read('reproduction/banc.json')
fpc=[female['cells'][str(i)]for i in female['groups']['pC1']]
owners={k:name for k,name,j in q['owners']}
excluded=set(q['maps']['drive']+q['maps']['oct']+[k for t,i,k in nav['launch']])
address={b:['relay',k]for k,(b,t)in enumerate(q['ids'])
         if k not in owners and k not in excluded and t}
for j,n in enumerate(brain['nodes']):
    if n['type']in ('DNa02','DNa01','DNa03','DNg13','DNg100'):address[n['bodyId']]=['brain',j]
for j,(b,t,_)in enumerate(limb['units']):
    if t=='DNb08':address[b]=['stride',j]
all_male=set(address)|{b for b,t in q['ids']}
ann=root/'doomfly/connectome_data/malecns_v1/annotations.feather'
fields=['bodyId','type','somaSide','rootSide','flywireType','dimorphism']
meta={r['bodyId']:r for r in extract(ann,fields,'bodyId',all_male)}
assert len(meta)==len(all_male)
omit=[]
male_only={'male-specific','potentially male-specific'}
for k,(bid,name)in enumerate(q['ids']):
    m=meta[bid]
    own=owners.get(k,'')
    if own=='court.pc' or (m['dimorphism']in male_only and (not own or own.startswith('court.')or own=='filter.ppm')):
        omit.append([k,bid,name,m['dimorphism'],m['flywireType'],own])
assert len([a for a in omit if a[-1]=='court.pc'])==13
print('omit',len(omit),Counter(a[3]for a in omit))
print('shared male-only',[(k,owners.get(k),t)for k,(b,t)in enumerate(q['ids']) if meta[b]['dimorphism']in male_only and k not in [a[0]for a in omit]][:20])
print('omitted effectors',set(excluded)&{a[0]for a in omit})
# BANC contains 10 already modeled pC1a/b/c/d/e cells. Outgoing
# records come directly from the previously examined BANC edge list.
origin=banc/'pre_post_banc_v888.arrow'
mfile=banc/'banc_888_meta.feather'
index={str(x[0]):k for k,x in enumerate(fpc)}
projections=Counter()
with pa.memory_map(str(origin),'r')as f:
    reader=ipc.open_file(f)
    for j in range(reader.num_record_batches):
        chunk=reader.get_batch(j)
        for a,b,n in zip(*(v.to_pylist()for v in chunk.columns)):
            if str(a)in index:
                projections[index[str(a)],str(b)]+=n
male_target=defaultdict(list)
for i,idx in address.items():
    m=meta[i];half=m['somaSide']or m['rootSide']
    if half not in ('L','R')or m['dimorphism']in male_only:continue
    t=m['type']
    if not t or t.startswith('pC1') or t=='oviIN':continue
    male_target[t,half].append(i)
female_target=defaultdict(list)
names={'left':'L','right':'R'}
lookup={}
fields=['banc_888_id','cell_type','side']
for r in extract(mfile,fields,'cell_type',set(k[0]for k in male_target)):
    if r['side']not in names or r['banc_888_id']is None:continue
    t=r['cell_type'],names[r['side']]
    uid=str(r['banc_888_id'])
    female_target[t].append(uid)
    lookup[uid]=t
links=[]
evidence=[]
for (a,b),n in sorted(projections.items()):
    if b not in lookup:continue
    kind=lookup[b]
    chosen=male_target[kind];sources=female_target[kind]
    if len(chosen)!=1 or len(sources)!=1:continue
    unit=chosen[0]
    owner,j=address[unit]
    links.append([a,owner,j,n*fpc[a][3]])
    evidence.append([fpc[a][0],b,n,kind[0],kind[1],unit])
total=sum(r[2]for r in evidence)
print('matched synapses',total,'edges',len(links),'outputs',Counter(q[3] for q in evidence))
print('counts', {t:sum(n for r,b,n,k,h,post in evidence if k==t)for t in ['DNa02','DNg13','DNb08','AVLP491','SIP024']})
print('nonmatches',[(key,len(a),len(female_target[key]))for key,a in male_target.items()if key[0]in ['DNg13','DNb08','DNa02','SIP024','AVLP491']])
assert links and all(0<=r[0]<len(index)for r in links)
db=dict(sources=fpc,omitted=omit,edges=links,addresses=evidence,contacts=total,rawPCContacts=sum(projections.values()),sourceSha=digest(origin),metadataSha=digest(mfile))
data=json.dumps(db,separators=(',',':'),ensure_ascii=False,allow_nan=False)+'\n'
path=root/'thirst_circuit/female_link.json'
if args.check:assert data==path.read_text()
else:path.write_text(data)
