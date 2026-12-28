"""Identify both PLP092 neurons and all represented inputs to those cells.

Select by type and identity, not by response direction. Existing synapses
are retained on their prior axons. The added table holds missing contacts
only, and full receiver counts for the LPLC4 projection from the lamina.
"""
from pathlib import Path
import argparse
import csv
import json
from collections import Counter,defaultdict

import numpy as np

root=Path(__file__).resolve().parents[1]
raw=root/'native_fly/graph'
local=root/'thirst_circuit'


def load(k):
    return json.loads((local/(k+'.json')).read_bytes())


def construct():
    court=load('court_inputs')
    launch=load('recruitment')
    optic=load('frontal_network')
    eye=load('lplc4_fields')
    motor=json.loads((root/'motor/projections.json').read_bytes())
    body,types=[],[]
    with (raw/'nodes.csv').open() as f:
        for row in csv.DictReader(f):
            body.append(int(row['bodyId']))
            types.append(row['type'])
    sign=np.fromfile(root/'fly-brain/public/data/ntsign.bin',dtype='<f4')
    ptr,post,cnt=[np.load(raw/(k+'.npy'),mmap_mode='r') for k in ['ptr','post','counts']]
    assert len(body)==len(sign)==len(ptr)-1
    sites=[i for i,t in enumerate(types) if t=='PLP092']
    assert [body[i] for i in sites]==[10866,11637]
    assert all(sign[i]==1 for i in sites)
    eyes=[c for side in eye['eyes']for c in side['targets']]
    optic_ids=[r[0] for r in eyes]
    lobes={idx:j for j,idx in enumerate(optic_ids)}
    assert len(lobes)==97 and set(lobes)=={i for i,t in enumerate(types)if t=='LPLC4'}
    assert all(body[i]==bid for i,bid,*_ in eyes)
    assert all(i in motor['groups']['loom'] for i in lobes)
    den=np.zeros(len(body),dtype=np.int64)
    for j in range(0,len(post),200000):
        sl=slice(j,j+200000)
        den+=np.bincount(post[sl],weights=cnt[sl],minlength=len(den)).astype(np.int64)
    assert int(den.sum())==124025046
    assert sum(int(den[i])for i in lobes)==253491
    roles={}
    for k,src in court['groups'].items():
        for j,i in enumerate(src):
            assert i not in roles
            roles[i]=(k,j)
    for j,row in enumerate(optic['newCells']):
        i=row[0]
        assert i not in roles
        roles[i]=('frontalLocal',j)
    assert roles[sites[0]][0]=='launch' and roles[sites[1]][0]=='middle'
    li=launch['local'].index(sites[0])
    mi=roles[sites[1]][1]
    assert court['maps']['launch'][roles[sites[0]][1]]==li
    assert li in launch['maps']['lhIN']
    assert all(owner[0]!=li for owner in launch['owners'])
    assert all(x[-1]!=li for x in load('display')['sharedLaunch'])
    existing={}
    for k,flat in court['edges'].items():
        source,dest=k.split('>')
        if dest!='middle': continue
        for out,src,n in zip(flat[::3],flat[1::3],flat[2::3],strict=True):
            if out==mi:
                existing[court['groups'][source][src],sites[1]]=n
    for src,dst,w,n,i,j in optic['edges']['local>middle']:
        if dst==mi:
            assert body[j]==11637
            existing[i,j]=n
    # The launch-only PLP092 previously received one LH input, a sampled
    # view of the same axon. Migrate it rather than summing it twice.
    previous=[]
    for k,row in launch['edges'].items():
        for a,b,n,gain in zip(row[0::4],row[1::4],row[2::4],row[3::4],strict=True):
            if b==li:
                assert k=='lh>relay'
                previous.append([motor['groups']['lh'][a],sites[0],n])
    assert len(previous)==1
    complete={}
    extras=defaultdict(list)
    recurrent=[]
    for i,(kind,slot) in roles.items():
        s=slice(ptr[i],ptr[i+1])
        for j,w in zip(post[s].tolist(),cnt[s].tolist(),strict=True):
            if i==j: continue
            if i in lobes and j in lobes:
                recurrent.append([lobes[i],lobes[j],w*float(sign[i])])
            if j not in sites:continue
            assert (i,j) not in complete
            complete[i,j]=w
            if (i,j) in existing:continue
            extras[kind].append([slot,sites.index(j),w,i,body[i],types[i],float(sign[i])])
    assert all(complete[i,j]==n for (i,j),n in existing.items())
    assert all(complete[i,j]==n for i,j,n in previous)
    assert all(dest==0 or bank=='middle' for bank,edges in extras.items()for _,dest,*r in edges)
    active=court['groups']['engage']
    output=[]
    for k,i in enumerate(sites):
        s=slice(ptr[i],ptr[i+1])
        dest=dict(zip(post[s].tolist(),cnt[s].tolist(),strict=True))
        output.append([dest[j] for j in active])
    assert output==[[69,95],[74,76]]
    # Verify raw frontal and central inputs against all sources in scope.
    assay=[]
    for j in sites:
        totals=Counter()
        for (pre,dst),n in complete.items():
            if dst==j:totals[roles[pre][0]]+=n
        assay.append(dict(totals))
    return dict(specimen='MaleCNS v1',sites=[[i,body[i],types[i],int(den[i])]for i in sites],
        receiving=assay, previous=previous, owner=[li,mi],
        output=output, endpoints=[body[i]for i in active],
        projections=dict(extras), recurrent=recurrent,
        optic=[[i,body[i],int(den[i]),motor['groups']['loom'].index(i)]for i in optic_ids])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--check',action='store_true')
    options=p.parse_args()
    t=construct()
    dest=local/'plp_pair.json'
    s=json.dumps(t,separators=(',',':'))+'\n'
    if options.check:
        if s!=dest.read_text():raise SystemExit('PLP092 input mismatch')
    else:dest.write_text(s)
    print(t['sites'],t['receiving'])
    print(len(t['recurrent']),sum(row[2]for row in t['recurrent']))
