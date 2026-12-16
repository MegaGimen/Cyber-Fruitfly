"""Derive LC10a column locations solely from presynaptic columnar cells. Preserve signed counts."""
from sim import ROOT, PUBLIC, GRAPH, np, json
import pandas as pd
from scipy.sparse import csr_matrix
OUT=ROOT/'results/pursuit'
OUT.mkdir(exist_ok=True,parents=True)
nodes=pd.read_csv(GRAPH/'nodes.csv')
side=np.fromfile(PUBLIC/'data/neurons.bin',dtype='u1',offset=8+len(nodes)*32,count=len(nodes))
nt=np.fromfile(PUBLIC/'data/ntsign.bin','<f4')
fv=json.load(open(PUBLIC/'vision/flyvis_map.json'))
n=json.load(open(PUBLIC/'vision/flyvis.json'))['N']
u,v=np.fromfile(PUBLIC/'vision/flyvis.bin','<i2',offset=n,count=2*n).reshape(2,-1)
coords=np.full((len(nodes),2),np.nan)
for eye in ['L','R']:
    idx,k=np.array(fv['eyes'][eye]['pairs']).T
    coords[idx,0]=77.5-5.83*v[k]
    coords[idx,1]=5-4.3*(u[k]+v[k]/2)
p,q,w=[np.load(GRAPH/(k+'.npy'),mmap_mode='r') for k in ['ptr','post','counts']]
adj=csr_matrix((w,q,p),shape=(len(nodes),)*2)
types=['LC10a','AOTU019','AOTU025','DNa03','DNa02']
ix=np.concatenate([np.flatnonzero((nodes.type==t)&(side==s)) for t in types for s in (1,2)])
lc=ix[:-8]
found=np.where(np.isfinite(coords[:,0])&nodes.type.str.startswith(('Tm','Mi'),na=False))[0]
proj=adj[found][:,lc].T.astype(float)
print('inputs',proj.nnz,'mapped',np.sum(proj.sum(1).A1>0))
assert (proj.sum(1).A1>0).all()
rf=(proj@coords[found])/proj.sum(1)
rf=np.asarray(rf)
W=adj[ix][:,ix].toarray().astype(float).T*nt[ix]
print('side sums',[(W[-8:,:len(lc)][:,side[lc]==sd].sum(1)) for sd in (1,2)])
print('columns raw quantiles',np.percentile(rf,[1,50,99],axis=0))
for sd in (1,2):
 mask=side[lc]==sd
 for i in range(4):
    ww=W[-8+i,:len(lc)][mask]
    if ww.sum():print('sd',sd,'cell',i,'centroid',(ww@rf[mask]/ww.sum()).round(1))
print(W[-8:,-8:])
np.savez(OUT/'visual.npz',rf=rf,w=W,side=side[ix],ids=nodes.bodyId.values[ix],idx=ix)
