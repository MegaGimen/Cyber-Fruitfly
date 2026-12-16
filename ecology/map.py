import numpy as np,csv,json,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
G=ROOT/'native_fly/graph'
PUB=ROOT/'fly-brain/public'
nodes=list(csv.DictReader(open(G/'nodes.csv')))
typ=np.array([r['type'] for r in nodes])
side=np.fromfile(PUB/'data/neurons.bin','u1',offset=8+len(nodes)*32,count=len(nodes))
sign=np.fromfile(PUB/'data/ntsign.bin','<f4')
ptr,q,counts=[np.load(G/(k+'.npy'),mmap_mode='r') for k in ['ptr','post','counts']]
def group(*t):return np.flatnonzero(np.isin(typ,t))
def outflow(ids):
 a=np.zeros(len(nodes))
 for i in ids:
    s=slice(ptr[i],ptr[i+1])
    np.add.at(a,q[s],counts[s])
 return a
def incoming(ids):
 # avoid allocating an all-neuron dense tensor
 m=np.zeros(len(nodes),bool);m[ids]=True
 k=np.flatnonzero(m[q])
 return np.bincount(np.searchsorted(ptr,k,side='right')-1,counts[k],minlength=len(nodes))
def explore(A,B):
 p=outflow(A);r=incoming(B)
 z=p*r
 print(typ[A[0]],len(A),typ[B[0]],len(B),'direct',p[B].sum(),'bridges',np.sum(z>0),[(typ[i],int(p[i]),int(r[i]),round(sign[i],1)) for i in np.argsort(-z)[:8] if z[i]>0])
if __name__=='__main__':
 for a,b in [(group('LB3c','LB3b'),group('MN9')),(group('ORN_DM1'),group('DM1_lPN')),(group('LC10a'),group('pIP10')),(group('LC10a'),np.flatnonzero(np.char.startswith(typ,'pC1_'))),(group('ORN_VA1v'),group('pIP10')),(group('LPLC2','LC4'),group('DNp01')),(group('LgLG1a','LgLG1b','LgLG2','LgLG5','LgLG6','LgLG7','LgLG8'),np.flatnonzero(np.char.startswith(typ,'pC1_')))]:
  if len(a)*len(b):explore(a,b)

def project(a,b):
    x=np.zeros((len(a),len(b)))
    for j,i in enumerate(a):
        s=slice(ptr[i],ptr[i+1])
        x[j]=np.bincount(q[s],counts[s],minlength=len(nodes))[b]*sign[i]
    return x.T
def matrix(a,b):
    return dict(src=a.tolist(),dst=b.tolist(),w=project(a,b).round(5).tolist())
def relay(a,b):
    hidden=np.flatnonzero((outflow(a)>0)&(incoming(b)>0))
    return [matrix(a,hidden),matrix(hidden,b)]
def make():
    import pandas as pd
    from scipy.stats import rankdata
    from scipy.sparse import csr_matrix
    data=np.load(ROOT/'results/pursuit/visual.npz')
    x=data['rf'][:,0]
    for sd in (1,2):
        mask=data['side'][:-8]==sd
        x[mask]=-15+180*(rankdata(-x[mask])-.5)/mask.sum()
    az=x*np.where(data['side'][:-8]==1,1,-1)
    lc=data['idx'][:-8]
    side0=pd.read_feather(ROOT/'doomfly/connectome_data/malecns_v1/annotations.feather',columns=['bodyId','rootSide']).set_index('bodyId').loc[[int(r['bodyId']) for r in nodes]].rootSide.values
    orn=group('ORN_DM1');pn=group('DM1_lPN')
    pn=pn[np.argsort(side[pn])]
    dm=matrix(orn,pn)
    dm['left']=(side0[orn]=='L').astype(int).tolist()
    assert set(side0[orn])=={'L','R'}
    c=np.load(ROOT/'results/mechanisms/circuit.npz')
    out=dict(az=az.round(3).tolist(),optic=matrix(lc,data['idx'][-8:-4]),
             down=matrix(data['idx'][-8:-4],data['idx'][-4:]),relay=matrix(data['idx'][-4:-2],data['idx'][-2:]),
             taste=relay(group('LB3b','LB3c'),group('MN9')),smell=dm,
             song=relay(lc,group('pIP10')),scent=matrix(group('ORN_VA1v'),group('VA1v_adPN')),
             giant=matrix(group('LC4','LPLC2'),group('DNp01')),jump=matrix(group('DNp01'),group('TTMn')),
             cpg=dict(w=c['w'].tolist(),src=c['idx'].tolist(),dst=c['idx'].tolist(),size=c['size'].tolist()))
    groups=[]
    for a in out.values():
        for r in (a if isinstance(a,list) else [a]):
            if isinstance(r,dict):groups.extend(r['src']+r['dst'])
    out['cells']={i:[int(nodes[i]['bodyId']),typ[i]] for i in sorted(set(groups))}
    print('mapped',len(out['cells']))
    (HERE/'circuits.json').write_text(json.dumps(out,separators=(',',':')))
if __name__=='__main__':make()
