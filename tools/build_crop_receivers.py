"""Audit the existing male IPCs. Evaluate anatomical overlap without
assuming that an unassigned transmitter is excitatory or inhibitory.
"""
import argparse,csv,json
from collections import Counter
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
raw=root/'native_fly/graph'
out=root/'thirst_circuit/crop_receivers.json'

def extract():
    with open(raw/'nodes.csv') as f:
        labels=list(csv.DictReader(f))
    with open(root/'fly-brain/public/data/neurons.bin','rb')as f:
        n=int.from_bytes(f.read(4),'little')
        assert n==len(labels)
        f.seek(8+30*n)
        nt=f.read(n)
    ptr,post,count=(np.load(raw/(k+'.npy'),mmap_mode='r') for k in ('ptr','post','counts'))
    network=json.loads((root/'thirst_circuit/circuit.json').read_text())['unified']
    ipc=[]
    for slot in network['endocrineLocal']['ipc']:
        node=network['nodes'][slot]
        i=node['idx']
        assert labels[i]['type']=='IPC' and int(labels[i]['bodyId'])==node['bodyId']
        ipc.append([slot,i,node['bodyId'],nt[i]])
    assert len(ipc)==16 and set(i for _,i,_,_ in ipc)=={i for i,row in enumerate(labels) if row['type']=='IPC'}
    assert all(v[3]==0 for v in ipc)
    dh=[i for i,row in enumerate(labels) if row['type']=='DH44']
    assert len(dh)==6
    def links(i):
        return [(int(post[j]),int(count[j]))for j in range(ptr[i],ptr[i+1])]
    direct=Counter()
    pools={'oral':{'MN9','MN11','MN12'},'taste':{'LB3a','LB3b','LB3c','LgAG2'},
           'dsog':{'DNg70','DNg98'},'dh44':{'DH44'}}
    candidates=Counter()
    for _,i,_,_ in ipc:
        for j,n in links(i):
            direct[labels[j]['type']]+=n
            candidates[j]+=n
    detail={}
    for k,bank in pools.items():
        rows=[]
        for i,num in candidates.items():
            if labels[i]['type']=='IPC':continue
            total=sum(cnt for j,cnt in links(i)if labels[j]['type']in bank)
            if total:rows.append([int(labels[i]['bodyId']),num,total])
        detail[k]=dict(targets=sorted(bank),direct=sum(direct[t] for t in bank),
          sharedIntermediates=len(rows),maxWeakerLeg=max([min(n,m)for _,n,m in rows]or[0]))
    return dict(specimen='MaleCNS v1',cells=ipc,
      columns=['local','index','body','transmitter'],dh44=[[i,int(labels[i]['bodyId']),nt[i]]for i in dh],
      allContacts=sum(direct.values()),ipcContacts=direct['IPC'],routes=detail)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--check',action='store_true')
    d=extract()
    text=json.dumps(d,indent=2)+'\n'
    if p.parse_args().check:assert text==out.read_text()
    else:out.write_text(text)
    print(d['allContacts'],d['ipcContacts'],d['routes'])
