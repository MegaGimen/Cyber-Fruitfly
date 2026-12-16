"""Diagnostic tonic input, compared with no stimulus; never encodes a joint target."""
from cord import *
def probe(target='none',scene='body',ms=1000,seed=42):
    b=CNS()
    m,d=world()
    s=Receptors(b,m,d)
    ix=np.unique(s.pools)
    b.v[ix]+=np.random.default_rng(seed).uniform(0,7,len(ix))
    ix=np.load(OUT/'circuit.npz')['idx']
    motors=Effectors(m,b,.25,'wings')
    groups=[np.where(np.char.startswith(b.types,'DNg02'))[0],np.where(b.types=='DNa08')[0],np.where(b.types=='DNp02')[0],np.where(b.types=='DNp04')[0]]
    watch=np.r_[ix,np.concatenate(groups),motors.used]
    allsp=[]
    for i in range(ms//2):
        drive=s.read(i*2,scene)
        if i>=50:
            if target=='walk':drive[ix[:2]]=30
            if target=='fly':drive[np.concatenate(groups[:2])]=30
            if target=='escape':drive[np.concatenate(groups[2:])]=30
        spikes=b.step(drive)
        allsp.append(spikes[watch].copy())
        motors.apply(spikes,m,d)
    sp=np.array(allsp)
    hz=np.zeros(b.n); hz[watch]=sp[100:].sum(0)*1000/(ms-200)
    print(target,scene,seed,'E1 E2 I1',hz[ix[2:]].reshape(6,3).mean(0).round(2),'DNg100',hz[ix[:2]],'DNg02 DNa08 DNp02 DNp04',[round(hz[g].mean(),1) for g in groups], 'power',hz[MAP['wing']['power']].mean(), 'TTM',hz[MAP['jump']])
    np.savez(OUT/f'probe_{target}_{scene}_{seed}.npz',watch=watch,sp=sp)
if __name__=='__main__':
    for k in ['none','walk','fly','escape']:probe(k)
    for k in ['walk','fly','escape']:probe(k,'silent')
