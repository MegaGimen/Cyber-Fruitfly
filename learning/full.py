"""Transfer only the learned edge multipliers, then stimulate the 165122-node LIF graph."""
from pathlib import Path
import sys,json,numpy as np
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT/'native_fly'))
from sim import CNS
d=ROOT/'results/learning'
stim=json.loads((d/'gains.json').read_text())
g=json.loads((HERE/'mushroom.json').read_text())
b=CNS()
ids={int(r['bodyId']):i for i,r in enumerate(b.nodes)}
indexes={k:np.array([ids[i] for i in x]) for k,x in g['ids'].items()}
edges=[]
for j,row in enumerate(g['km']):
    for i,w in row:
        cell=indexes['kc'][i]
        start,end=b.ptr[cell:cell+2]
        e,=np.flatnonzero(b.post[start:end]==indexes['mbon'][j])+start
        assert np.isclose(b.weight[e],.275*w)
        edges.append(e)
assert len(set(edges))==2725
naive=b.weight[edges].copy()
def run(mode,odor,sign,bias=0,pattern=None,tonic=0):
    b.v.fill(-52);b.last.fill(-1)
    for name in ['g','rfc','previous','queue','qcount','clock','spikes','active','flags','na']:
        getattr(b,name).fill(0)
    b.weight[edges]=naive*(np.concatenate(stim['g'][str(sign)]) if pattern is None else pattern)
    drive=np.zeros(b.n,'f4')
    if mode=='ORN':
        drive[indexes['orn']]=np.repeat(stim['profile'][odor],g['groups'])*55
    else:
        drive[indexes['kc']]=np.array(stim['kc'][odor])*32
    drive[indexes["kc"]]-=bias
    drive[indexes['mbon']]=tonic
    rec=np.zeros(b.n,np.int64)
    for _ in range(125):rec+=b.step(drive)
    run.last=rec
    return dict(mode=mode,odor=odor,sign=sign,activeKC=int((rec[indexes['kc']]>0).sum()),mbon=rec[indexes['mbon']].tolist())
if __name__=='__main__':
    with open(d/'full.jsonl','w') as f:
        for mode in ['ORN','KC']:
            for odor in [0,1]:
                for sign in [0,-1,1]:
                    r=run(mode,odor,sign)
                    print(json.dumps(r),file=f,flush=True)
                    print(r,flush=True)
