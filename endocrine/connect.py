"""Version-aligned cell sets. IDs never cross specimens."""
from pathlib import Path
import sys,json,numpy as np,pandas as pd,pyarrow.parquet as pq,hashlib
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT/'ecology'))
from map import group,matrix,nodes,side,project,typ
def lr(t):return group(t)[np.argsort(side[group(t)])]
def sequence(*layers):
    return [matrix(a,b) for a,b in zip(layers,layers[1:])]
from urllib.request import urlretrieve
base=ROOT/'results/neural'
base.mkdir(exist_ok=True,parents=True)
rev='a83b2776d60d5764cef36b927f5f9679c16c47a2'
anno=base/'female.tsv'
if not anno.exists():
    urlretrieve('https://raw.githubusercontent.com/flyconnectome/flywire_annotations/'+rev+'/supplemental_files/Supplemental_file1_neuron_annotations.tsv',anno)
df=pd.read_csv(anno,sep='\t',usecols=['root_id','cell_type','hemibrain_type','side','top_nt'],low_memory=False).set_index('root_id')
types=['AN_SMP_2','pC1a','pC1b','pC1c','pC1d','pC1e','DNp37','vpoEN','oviIN','SMP550','oviDNa_a','oviDNb']
female=df[df.cell_type.isin(types)]
ix=pd.Index(female.index)
fw=np.zeros((len(ix),len(ix)),int)
file=ROOT/'Drosophila_brain_model/Connectivity_783.parquet'
for t in pq.ParquetFile(file).iter_batches(columns=['Presynaptic_ID','Postsynaptic_ID','Excitatory x Connectivity'],batch_size=262144):
    a,b,w=[v.to_numpy() for v in t.columns]
    src=ix.get_indexer(a);dst=ix.get_indexer(b);sel=(src>=0)&(dst>=0)
    np.add.at(fw,(dst[sel],src[sel]),w[sel])
assert ((abs(fw).sum(1)+abs(fw).sum(0))>0).all()
def f(name):
    return np.where(female.cell_type.isin(name.split()))[0]
def link(a,b):
    i,j=f(a),f(b)
    val=fw[np.ix_(j,i)]
    assert val.any()
    return dict(src=i.tolist(),dst=j.tolist(),w=val.tolist())
pc='pC1a pC1b pC1c pC1d pC1e'
fem=dict(sag=link('AN_SMP_2',pc),pc=link(pc,pc),receptive=link(pc,'DNp37'),song=link('vpoEN','DNp37'),
         ovigate=link(pc,'oviIN'),release=link('oviIN','oviDNa_a oviDNb'),inh=link('oviIN','SMP550'),
         egg=link('SMP550','oviDNa_a oviDNb'),feedback=link('SMP550','oviIN'))
male=dict(odorA=sequence(lr('DM1_lPN'),group('LHAD1b2_b'),group('CB0356'),lr('DNa02')),
          odorB=sequence(lr('DM1_lPN'),group('LHPD4c1'),group('AVLP316'),lr('DNa02')),
          halt=sequence(group('LB3b','LB3c'),group('GNG132','GNG232','GNG588','GNG135','GNG215','GNG228','GNG230'),group('GNG458'),lr('DNg100')),
          groom=matrix(group('JO-ED2_c','SApp10'),group('DNg07')),
          pheromone=matrix(group('VA1v_adPN'),group('pC1_1a','pC1_2a')),
          social=sequence(group('pC1_1a','pC1_2a'),group('DNp13','AVLP718m'),group('pIP10')),
          wing=matrix(group('DNa08',*[s for s in set(typ) if s.startswith('DNg02_')]),np.where(np.char.startswith(typ,'DVMn')|np.char.startswith(typ,'DLMn'))[0]))
ids=set()
for k,v in male.items():
    for m in v if isinstance(v,list) else [v]:
        ids.update(m['src']+m['dst'])
        assert np.any(m['w'])
for k,v in fem.items():print(k,np.sum(v['w']))
metadata={str(i):[nodes[i]['bodyId'],typ[i]] for i in sorted(ids)}
out=dict(male=male,female=fem,maleCells=metadata,femaleCells=[[str(i),r.cell_type,r.side] for i,r in female.iterrows()],revision=rev,annotationSHA=hashlib.sha256(anno.read_bytes()).hexdigest())
print('male',len(ids),'female',len(ix))
(HERE/'extra.json').write_text(json.dumps(out,allow_nan=False,separators=(',',':')))
