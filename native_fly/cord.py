"""Six copies of a published circuit, selected by type and anatomical side, no phase assignments."""
from sim import *
from scipy.signal import find_peaks
OUT=ROOT/'results/mechanisms'
OUT.mkdir(exist_ok=True,parents=True)
TYPE=['IN17A001','INXXX466','IN16B036']
LEGS=['T'+str(k)+'_'+s for k in (1,2,3) for s in ['left','right']]

def extract():
    import pandas as pd
    ann=pd.read_feather(ROOT/'doomfly/connectome_data/malecns_v1/annotations.feather',columns=['bodyId','somaSide','somaNeuromere'])
    nodes=pd.read_csv(GRAPH/'nodes.csv').join(ann.set_index('bodyId'),on='bodyId')
    core=[]
    for leg in LEGS:
        seg,sd=leg.split('_')
        for typ in TYPE:
            x=nodes[(nodes.somaNeuromere==seg)&(nodes.somaSide==sd[0].upper())&(nodes.type==typ)]
            assert len(x)==1
            core.append(x.index[0])
    idx=np.r_[nodes.index[nodes.type=='DNg100'],core]
    nodes.iloc[idx].to_csv(OUT/'circuit.csv')
    ptr,post,count=[np.load(GRAPH/(x+'.npy'),mmap_mode='r') for x in ['ptr','post','counts']]
    sign=np.fromfile(PUBLIC/'data/ntsign.bin','<f4')
    size=np.fromfile(PUBLIC/'data/neuron_size.bin','<f4')
    w=np.zeros((len(idx),len(idx)))
    for k,i in enumerate(idx):
        sl=slice(ptr[i],ptr[i+1])
        w[:,k]=np.bincount(post[sl],weights=count[sl],minlength=len(nodes))[idx]*sign[i]
    np.savez(OUT/'circuit.npz',idx=idx,w=w,size=size[idx]/998603428.5)
    print('cells',idx,'size',size[idx]/998603428.5)
    print('raw counts, signed',w[2:5,:5])

class Circuit:
    def __init__(self,seed=0,cut=False):
        x=np.load(OUT/'circuit.npz')
        self.idx=x['idx']
        self.w=x['w']*.03
        if cut:self.w[:,3::3]=0
        rng=np.random.default_rng(seed)
        def noise(mu,sig):return rng.normal(mu,sig,20) if seed else np.full(20,mu,dtype=float)
        self.a=noise(1,.1)/x['size']
        self.th=noise(7.5,.6)*x['size']
        self.tau=noise(20,2)
        self.cap=noise(200,10)
        self.r=np.zeros(20)
    def update(self,u,ms=2,dt=1.):
        inp=np.zeros(20);inp[:2]=u
        def f(r):
            return (np.maximum(self.cap*np.tanh(self.a*(self.w@r+inp-self.th)/self.cap),0)-r)/self.tau
        for _ in range(round(ms/dt)):
            self.r+=dt*f(self.r+dt*.5*f(self.r))
        return self.r[2:].reshape(6,3)

def trial(drive,seed=0,cut=False,dt=1):
    c=Circuit(seed,cut)
    y=np.array([c.update(drive,dt=dt).copy() for i in range(750)])
    r=y[250:,:,0]
    return y,np.array([len(find_peaks(a,prominence=1)[0]) for a in r.T])

if __name__=='__main__':
    extract()
    for d in [0,200,250,300,350,400,500,700,900,1200]:
        y,p=trial(d)
        print(d,'cycles',p,'span',np.ptp(y[250:,:,0],axis=0).round(1))
