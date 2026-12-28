"""One DSKMP1B/DSKMP3 register and its available upstream contacts.

Uses specimen instances rather than matching all MP1-like names. Keep a
complete denominator per target. No individual CCKLR identities inferred.
"""
import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
raw = root / 'native_fly/graph'
tc = root / 'thirst_circuit'


def raw_table(k):
    return json.loads((root / (k + '.json')).read_bytes())


def table(k):
    return raw_table('thirst_circuit/'+k)


def build(instances):
    assert hashlib.sha256(instances.read_bytes()).hexdigest() == 'c6c2cc1123d538a9dd859c0ecd2f13c6ce1826a264f24627dbbd5fd1a7843d5b'
    labels = instances.read_text().splitlines()
    body, types = [], []
    with (raw / 'nodes.csv').open() as f:
        for row in csv.DictReader(f):
            body.append(int(row['bodyId']))
            types.append(row['type'])
    assert len(labels) == len(body)
    mp1 = [i for i,t in enumerate(labels) if 'DSKMP1B' in t]
    mp3 = [i for i,t in enumerate(types) if t == 'DSKMP3']
    assert [body[i] for i in mp1] == [10504,10724]
    assert [body[i] for i in mp3] == [12353,12522,12691,12791]
    assert all(types[i]=='DNp62' for i in mp1)
    ids=mp1+mp3
    central=[]
    for k in ('circuit','afferents','segmental_taste','dendrite','state_relays','taste_feedback','oral_returns','restraint'):
        d=table(k)
        q=d.get('unified',d.get('convergence',d))
        assert q.get('base',0)==len(central)
        central.extend(q['nodes'])
    assert not set(ids)&set(x['idx'] for x in central)
    touch=raw_table('motor/projections')['groups']
    display=table('display')
    social=table('social')['groups']
    cortical=table('court_inputs')['groups']['middle']
    slots={'leg':[touch['touchIN'].index(mp1[0]), 0], 'display':[display['groups']['convergence'].index(mp1[1]),1]}
    assert all(i not in table('recruitment')['local'] for i in ids)
    assert not set(ids)&set(c[0] for c in table('peer_inputs')['cells'])
    assert not set(ids)&set(cortical)
    sources={}
    def add(key,indices):
        for j,i in enumerate(indices):
            sources.setdefault(i,(key,j))
    add('peptide',ids)
    add('central',[q['idx'] for q in central])
    add('interneurons',cortical)
    for k in ['pc','relay','mal','vab','ppn','vis','dc1','lc1','aspK','lc','va','da','tarsal']:
        add('court.'+k,social[k])
    for k in ('an','engage'):
        add('engagement.'+k,social[k])
    for k in ('pip','pmp','tn','vpr','dpr'):
        add('song.'+k,social[k])
    for k in ('tla','mdn','touchIN'):
        add('legs.'+k,touch[k])
    add('launch',table('recruitment')['local'])
    add('frontal',[r[0] for r in table('frontal_network')['newCells']])
    for k in display['local']+['seven','tactile','MBON11']:
        add('display.'+k,display['groups'][k])
    ptr, post, weights=[np.load(raw/(k+'.npy'),mmap_mode='r') for k in ['ptr','post','counts']]
    sign=np.fromfile(root/'fly-brain/public/data/ntsign.bin',dtype='<f4')
    flags=np.zeros(len(labels),dtype=bool)
    flags[ids]=True
    count=Counter()
    used=Counter()
    edges=defaultdict(list)
    seen=set()
    for first in range(0,len(post),200000):
        indexes=np.flatnonzero(flags[post[first:first+200000]])+first
        pre=np.searchsorted(ptr,indexes,side='right')-1
        for i,j,n in zip(pre.tolist(), post[indexes].tolist(),weights[indexes].tolist(),strict=True):
            count[j]+=n
            if i not in sources or i==j:
                continue
            assert (i,j) not in seen
            seen.add((i,j))
            key,slot=sources[i]
            edges[key].append([slot,ids.index(j),n,body[i],types[i],float(sign[i])])
            used[j]+=n
    assert sum(count[i] for i in mp1)==8136 and sum(count[i] for i in mp3)==7795
    assert sum(r[2] for r in edges['peptide'] if r[0]>=2 and r[1]<2)==139
    donors=defaultdict(list)
    for i,c in enumerate(central):
        k=c['type']
        if k in ['LB3b','LB3c']:
            donors['lip'+c['side']].append([i,c['bodyId']])
        if k in ['LgAG2','LgLG4'] and c['leg'] in [0,1]:
            donors['front'+str(c['leg'])].append([i,c['bodyId']])
    assert {k:len(v) for k,v in donors.items()}=={'lipL':17,'lipR':17,'front0':11,'front1':9}
    f=raw_table('audit/dsk_measurement')
    def endpoint(key):
        a,b=f['otherReadouts'][key]['groups']
        return [a['mean'],b['mean']]
    return {'source':'MaleCNS v1','study':f['doi'],'archive':f['sha256'],
        'sites':[[i,body[i],labels[i],types[i],count[i],used[i]] for i in ids],
        'shared':slots,'edges':dict(sorted(edges.items())),'receptors':dict(donors),
        'positivePerSide':{'front':8,'lip':5},
        'arcLightSD':endpoint('arcLightSD'),'intensity':endpoint('DSKIntensity'),
        'lightOverStarved':f['panel7G']['lightOverStarved']}


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--instances',required=True,type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    obj=build(args.instances)
    target=tc/'sulfakinin.json'
    text=json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n'
    if args.check:
        if target.read_text()!=text:
            raise SystemExit('DSK contacts or measurement mismatch')
    else:
        target.write_text(text)
    print(obj['sites'],obj['shared'])
    print('paths',len(obj['edges']),sum(len(x)for x in obj['edges'].values()))
