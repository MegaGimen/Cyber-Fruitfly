"""Complete the existing PSI and elevator afferents within the existing
sensory and thoracic rate pools. Neither copies of already assigned edges
nor current from cells without a rate in this model are allowed.
"""
from pathlib import Path
import csv
import json
from collections import Counter
import argparse
import numpy as np

root = Path(__file__).resolve().parents[1]
raw = root/'native_fly/graph'
packed = root/'fly-brain/public/data'
out = root/'thirst_circuit/psi_inputs.json'


def table(k):
    return json.loads((root/(k+'.json')).read_bytes())


def build():
    names = list(csv.DictReader((raw/'nodes.csv').open()))
    nt_sign = np.fromfile(packed/'ntsign.bin', dtype='<f4')
    with (packed/'neurons.bin').open('rb') as f:
        n = int.from_bytes(f.read(4), 'little')
        assert len(names) == n == len(nt_sign)
        f.seek(8+30*n)
        nt = f.read(n)
        assert len(nt) == n
    ptr, post, count = (np.load(raw/(k+'.npy'), mmap_mode='r') for k in ('ptr','post','counts'))
    t, init, jump, wing, landing, ttm = [table(k) for k in (
        'motor/projections','motor/initiation','motor/jump-map',
        'thirst_circuit/wing_power','thirst_circuit/landing_inputs','thirst_circuit/ttm_inputs')]
    target = t['groups']['psi']+t['groups']['raise']
    assert len(set(target)) == len(target) == 14
    covered = {}
    for part in (t, init, jump, wing, landing):
        for key, values in part['edges'].items():
            pre, dst = key.split('>')
            if dst not in ('upper','raise','psi'):
                continue
            for i in range(0,len(values),3):
                b = part['groups'][dst][values[i]]
                a = part['groups'][pre][values[i+1]]
                assert b in target and covered.get((a,b),values[i+2]) == values[i+2]
                covered[a,b] = values[i+2]
    banks = {k:t['groups'][k] for k in (
        'gf','long','land','moon','raise','psi','gfc','tect','restrict','wingsIN',
        'dvmIN','drive','boost','swerve','bridge','saccade','bank','glide','vertical',
        'bristles','contact','wingCS','legCS','haltere','posture','touchIN','flowIN')}
    banks.update({k:init['groups'][k] for k in ('inhibit','lower','legIN')})
    banks['start'] = init['groups']['drive']
    banks['in13'] = [v['idx'] for v in ttm['targets']['in13']]
    banks.update({k:landing['groups'][k] for k in ('relay','local','vpre')})
    owners = {}
    for k,g in banks.items():
        for j,i in enumerate(g):
            owners.setdefault(i,(k,j))
    mask = np.zeros(n,dtype=bool)
    mask[target] = True
    loads = Counter()
    assigned = Counter()
    mapped = Counter()
    edges = {}
    available = set()
    for base in range(0,len(post),500000):
        ix = np.flatnonzero(mask[post[base:base+500000]])+base
        for i,p in zip(np.searchsorted(ptr,ix,side='right')-1,ix):
            a,b,c = int(i), int(post[p]),int(count[p])
            loads[b] += c
            if (a,b) in covered:
                assert covered[a,b] == c
                assigned[b] += c
                continue
            if a not in owners or a==b:
                continue
            assert (a,b) not in available
            available.add((a,b))
            k,j = owners[a]
            if k in ('bristles','contact','wingCS','legCS','haltere'):
                sign = t['cells'][str(a)][3]
            elif k=='psi':
                # The chemical PSI relay to wing MNs is excitatory. Other
                # targets retain their predicted sign and uncertainty here.
                sign = float(nt_sign[a]) if nt[a] in (1,2,3) else 0
            else:
                sign = float(nt_sign[a]) if nt[a] in (1,2,3) else 0
            mapped[b] += c
            edges.setdefault(k,[]).append([j,target.index(b),c,sign,a,int(names[a]['bodyId']),nt[a]])
    assert sum(assigned.values())==sum(covered.values())
    assert sum(assigned[k]for k in target[:2])==16
    stats=[dict(idx=k,body=int(names[k]['bodyId']),type=names[k]['type'],
                total=loads[k],prior=assigned[k],added=mapped[k])for k in target]
    assert sum(v['total'] for v in stats[:2]) == 10835
    assert sum(v['total'] for v in stats[2:]) == 68545
    return dict(specimen='MaleCNS v1',targets=stats,
                layout=ttm['layout'],pairs=len(available),previousPairs=len(covered),edges=edges)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    check=parser.parse_args().check
    d=build()
    data=(json.dumps(d,separators=(',',':'))+'\n').encode()
    if check:
        assert data==out.read_bytes()
    else:
        out.write_bytes(data)
    print('pairs',d['pairs'],'previous',d['previousPairs'])
    for g in [d['targets'][:2],d['targets'][2:]]:
        print(g[0]['type'],[sum(r[k] for r in g)for k in ('total','prior','added')])
