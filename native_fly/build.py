"""Stream MaleCNS release into CSR aligned with Lulzx bodymap. No weak-edge cutoff."""
import hashlib, json
from pathlib import Path
import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.ipc as ipc

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/'fly-brain/public/data'
RAW = ROOT/'doomfly/connectome_data/malecns_v1'
OUT = ROOT/'native_fly/graph'

def build():
    OUT.mkdir(exist_ok=True)
    lock=json.loads((ROOT/'doomfly/data-provenance/malecns_v1/source.lock.json').read_text())
    for name, info in lock.items():
        with open(RAW/name,'rb') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest()==info['sha256']
    n=int(np.fromfile(DATA/'neurons.bin','<u4',1)[0])
    ids=np.fromfile(DATA/'neurons.bin','<i8',n,offset=8)
    a=pd.read_feather(RAW/'annotations.feather',columns=['status','bodyId','superclass','type'])
    a=a[a.status=='Traced'].reset_index(drop=True)
    assert np.array_equal(ids,a.bodyId) and len(np.unique(ids))==n
    a.to_csv(OUT/'nodes.csv',index=False)
    index=pd.Index(ids)
    edges=ipc.open_file(pa.memory_map(str(RAW/'edges.feather'),'r'))
    degree=np.zeros(n,np.int64)
    total=0
    with (OUT/'triples.tmp').open('wb') as f:
        for k in range(edges.num_record_batches):
            b=edges.get_batch(k)
            p,q=[index.get_indexer(b[c].to_numpy().astype('i8')) for c in ['body_pre','body_post']]
            ok=(p>=0)&(q>=0)
            if not ok.any(): continue
            w=b['weight'].to_numpy()[ok]
            assert w.min()>0 and w.max()<=65535 and np.all(w==w.astype('u2'))
            total+=int(w.sum())
            degree+=np.bincount(p[ok],minlength=n)
            np.column_stack((p[ok],q[ok],w)).astype('<i4').tofile(f)
    ptr=np.r_[0,degree.cumsum()]
    np.save(OUT/'ptr.npy',ptr)
    e=int(ptr[-1])
    post=np.empty(e,'<i4')
    counts=np.empty(e,'<u2')
    cursor=ptr[:-1].copy()
    with (OUT/'triples.tmp').open('rb') as f:
        while True:
            b=np.fromfile(f,'<i4',3*250000)
            if not len(b): break
            p,q,w=b.reshape(-1,3).T
            order=np.lexsort((q,p))
            freq=np.bincount(p,minlength=n)
            dest=np.arange(len(p))+(cursor-freq.cumsum()+freq)[p[order]]
            post[dest]=q[order]
            counts[dest]=w[order]
            cursor+=freq
    assert np.array_equal(cursor,ptr[1:]) and int(counts.sum())==total
    np.save(OUT/'post.npy',post)
    np.save(OUT/'counts.npy',counts)
    (OUT/'triples.tmp').unlink()
    # Compare every retained (source, destination, count) with the upstream thresholded graph.
    t=json.loads((DATA/'meta.json').read_text())['minWeight']
    with open(DATA/f'graph_w{t}.bin','rb') as f:
        n0,e0=map(int,np.fromfile(f,'<u4',2))
        assert n0==n
        up=np.fromfile(f,'<u4',n+1)
        uq=np.fromfile(f,'<u4',e0)
        uw=np.fromfile(f,'<u2',e0)
    for i in range(n):
        sl=slice(ptr[i],ptr[i+1])
        keep=counts[sl]>=t
        q,w=post[sl][keep],counts[sl][keep]
        order=np.argsort(q)
        us=slice(up[i],up[i+1])
        assert np.array_equal(q[order],uq[us]) and np.array_equal(w[order],uw[us]), i
    summary=dict(neurons=n,edges=e,contacts=total,single=int((counts==1).sum()),upstream_min=t,matched=e0)
    print(summary)
    (OUT/'verified.json').write_text(json.dumps(summary,indent=2))
if __name__=='__main__': build()
