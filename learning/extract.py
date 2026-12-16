"""Extract signed anatomical counts and measured DoOR profiles, with explicit missing data."""
from pathlib import Path
import numpy as np,pandas as pd,sys,json
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT/'ecology'))
from map import group,typ,nodes,side,project,q,ptr,counts,sign
D=ROOT/'results/learning'
def table(name):return pd.read_csv(D/(name+'.csv'),sep=';',index_col=0)
responses=table('door')
names=table('odor')
mapping=table('door_mappings')
panel=['3-octanol','4-methylcyclohexanol','benzaldehyde','isopentyl acetate','ethyl acetate','ethyl butyrate','methyl salicylate','pentyl acetate','1-hexanol','2-heptanone']
channels={}
for _,r in mapping.iterrows():
    rc=r.receptor
    if rc not in responses.columns or not r.adult==True:continue
    gl=r.glomerulus
    if not isinstance(gl,str): continue
    src=group('ORN_'+gl)
    pn=group(gl+'_lPN',gl+'_adPN')
    if len(src) and len(pn) and rc.startswith('Or'):
        channels.setdefault(gl,(src,pn,[]))[2].append(rc)
pn=np.unique(np.concatenate([p for _,p,_ in channels.values()]))
kc=group('KCg-m')
mbon=np.r_[group('MBON11'),group('MBON01')]
dan=np.r_[group('PPL101'),group('PAM01')]
apl=group('APL')
print('glomeruli',list(channels),'PN',len(pn),'KC',len(kc),'APL',len(apl))
def rows(a,b):
    mat=project(a,b)
    return [[[int(i),round(float(row[i]),4)] for i in np.flatnonzero(row)] for row in mat]
orn=np.concatenate([v[0] for v in channels.values()])
allids=np.r_[orn,pn,kc,mbon,dan,apl]
def ids(a):return [int(nodes[i]['bodyId']) for i in a]
out=dict(odor={},channels=list(channels),receptors=[r for a,b,r in channels.values()],
         groups=[len(a) for a,b,r in channels.values()],ids={k:ids(v) for k,v in dict(orn=orn,pn=pn,kc=kc,mbon=mbon,dan=dan,apl=apl).items()},
         op=rows(orn,pn),pk=rows(pn,kc),ka=rows(kc,apl),ak=rows(apl,kc),km=rows(kc,mbon),dk=rows(dan,kc),dm=rows(dan,mbon))
for name in panel:
    ref=names[names.Name==name].InChIKey.iloc[0]
    v=pd.Series([(responses.loc[ref,rs]-responses.loc['SFR',rs]).mean() for rs in out['receptors']])
    print(name,v.count(),v.max())
    out['odor'][name]=[None if pd.isna(x) else round(float(x),6) for x in v]
for k in ('op','pk','ka','ak','km','dk','dm'): print(k,sum(map(len,out[k])))
print('MBON IDs',out['ids']['mbon'],'nt',sign[mbon], 'KCs driven',sum(bool(x) for x in out['pk']))
print('dan->mbon',[(sum(v for i,v in row if i<2),sum(v for i,v in row if i>=2)) for row in out['dm']])
(HERE/'mushroom.json').write_text(json.dumps(out,separators=(',',':'),allow_nan=False))
