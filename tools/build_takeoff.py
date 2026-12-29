"""20 MaleCNS targets. Count all their incoming contacts as load, and extract
the IN13A022, GFC2 recurrent and efferent contacts without duplicate owners.
No simulation file, frame, trial outcome or stimulus is read.
"""
from pathlib import Path
import argparse
import csv
import hashlib
import json
from collections import Counter
import numpy as np

root = Path(__file__).resolve().parents[1]
graph = root/'native_fly/graph'
data = root/'fly-brain/public/data'
output = root/'thirst_circuit/ttm_inputs.json'

def table(k):
    return json.loads((root/(k+'.json')).read_bytes())

def build():
    t = table('motor/projections')
    w = table('thirst_circuit/landing_inputs')
    init = table('motor/initiation')
    labels = list(csv.DictReader((graph/'nodes.csv').open()))
    signs = np.fromfile(data/'ntsign.bin', dtype='<f4')
    with (data/'neurons.bin').open('rb') as f:
        n = int.from_bytes(f.read(4), 'little')
        assert n == len(labels) == len(signs)
        f.seek(8 + n * 30)
        nt = f.read(n)
        assert len(nt) == n
    ptr, post, counts = (np.load(graph/(k+'.npy'), mmap_mode='r') for k in ('ptr','post','counts'))
    ins = [i for i,r in enumerate(labels) if r['type']=='IN13A022']
    rel, mn = [t['groups'][k] for k in ('gfc','jump')]
    assert [len(v) for v in (ins, rel, mn)] == [8,10,2]
    assert all(nt[i]==2 and signs[i]==-1 for i in ins)
    assert all(nt[i]==1 and signs[i]==1 for i in rel)
    banks = dict(in13=ins, gfc=rel, jump=mn)
    targets = {i:(k,j) for k,g in banks.items() for j,i in enumerate(g)}
    assert len(targets)==20
    # Only owners with rate or afferent coordinates in the same 0..1
    # units are sampled. No separate simulated copies of the leg CPG or MNs.
    for k in ('wingCS','bristles','contact','legCS','haltere','gf','long','land','moon',
              'raise','psi','tect','restrict','posture','touchIN'):
        banks[k] = t['groups'][k]
    for k in ('legIN','inhibit'):
        banks[k] = init['groups'][k]
    for k in ('local','relay','vpre'):
        banks[k] = w['groups'][k]
    owners = {}
    for k,g in banks.items():
        for j,i in enumerate(g):
            owners.setdefault(i,(k,j))
    # Each row of the CSR belongs to one presynaptic cell. Select just
    # the requested 20 columns in bounded memory, retaining unrounded counts.
    loads = Counter()
    edges = {}
    touched = set()
    mask = np.zeros(n,dtype=bool)
    mask[list(targets)] = True
    for base in range(0,len(post),500000):
        keys = np.nonzero(mask[post[base:base+500000]])[0]+base
        sources = np.searchsorted(ptr,keys,side='right')-1
        for src,p in zip(sources,keys):
            src,dst,number = int(src),int(post[p]),int(counts[p])
            loads[dst] += number
            if src==dst or src not in owners:
                continue
            key,x = owners[src]
            to,y = targets[dst]
            if to!='in13' and key!='in13' and (key,to)!=('gfc','gfc'):
                continue
            if key=='jump':
                # No fast central receptor assignment for MN glutamate.
                continue
            assert (src,dst) not in touched
            touched.add((src,dst))
            sign = float(signs[src])
            sensory = key in ('wingCS','bristles','contact','legCS','haltere')
            if sensory:
                sign=t['cells'][str(src)][3]
            elif nt[src] not in (1,2,3):
                sign=0
            edges.setdefault(key+'>'+to,[]).append([x,y,number,sign,src,int(labels[src]['bodyId']),nt[src]])
    sums = {k:sum(v[2] for v in rows) for k,rows in edges.items()}
    assert sums['gfc>gfc']==1089 and sums['gfc>in13']==387 and sums['in13>jump']==987
    assert sums['wingCS>in13']==620 and sums['bristles>in13']==849
    physical = {k:[dict(idx=i,body=int(labels[i]['bodyId']),full=loads[i],nt=nt[i]) for i in g]
                for k,g in banks.items() if k in ('jump','gfc','in13')}
    assert sum(o['full'] for o in physical['gfc'])==29238
    return dict(specimen='MaleCNS v1',targets=physical,
        layout=['preSlot','postSlot','contacts','polarity','preIndex','preBody','preNT'],
        pairs=len(touched),contacts=sums,edges=edges)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    check=parser.parse_args().check
    d=build()
    encoded=(json.dumps(d,separators=(',',':'))+'\n').encode()
    if check:
        assert encoded==output.read_bytes()
    else:
        output.write_bytes(encoded)
    print(d['pairs'], d['contacts'], hashlib.sha256(encoded).hexdigest())
