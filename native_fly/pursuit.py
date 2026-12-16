"""A 1-D visual pursuit assay. World coordinates only enter the eye and scorer."""
from walk import OUT as MECH, world, mj, ROOT, PUBLIC, np, json, math, TRIPOD, LEGS
from pathlib import Path
OUT=ROOT/'results/pursuit'
OUT.mkdir(exist_ok=True,parents=True)
DT=.002
def wrap(x):return (x+np.pi)%(2*np.pi)-np.pi
def heading(d):return math.atan2(d.xmat[1,3],d.xmat[1,0])
class Eye:
    # Horizontal panoramic slit. The scene alone has the target location.
    def __init__(self):
        self.angle=np.radians(np.arange(-179.5,180))
        self.rays=np.column_stack((np.cos(self.angle),np.sin(self.angle)))
    def see(self,xy,yaw,point,r=.135):
        c,s=math.cos(yaw),math.sin(yaw)
        vec=(point-xy)@np.array([[c,-s],[s,c]])
        along=self.rays@vec
        return ((along>0)&(vec@vec-along**2<r*r)).astype(float)

class Pursuit:
    def __init__(self,cut='',gain=1.,flip=True):
        a=np.load(OUT/'visual.npz')
        self.cut=cut
        self.gain=gain
        x=a['rf'][:,0]
        # Frontal vs peripheral orientation calibrated to the physiological cell classes.
        x=(150-x) if flip else x
        if flip=='atlas':
            # Angular extent in Collie et al. Spread the compressed column estimates
            # by their within-hemisphere rank, independent of any steering data.
            from scipy.stats import rankdata
            for sd in (1,2):
                keep=a['side'][:-8]==sd
                x[keep]=-15+180*(rankdata(x[keep])-.5)/sum(keep)
        self.az=np.radians(x*np.where(a['side'][:-8]==1,1,-1))
        delta=np.degrees(wrap(self.az[:,None]-Eye().angle))
        def gauss(width):
            v=np.exp(-.5*(delta/width)**2)
            return v/v.sum(1,keepdims=True)
        self.center=gauss(8)
        self.dog=self.center-gauss(28)
        # Feedforward LC10a -> AOTU -> DNa03/02 -> DNa02 only.
        w=a['w'].copy()
        self.visual=w[-8:-4,:-8]
        self.visual/=self.visual.sum(1,keepdims=True)
        self.down=w[-4:,-8:-4]
        self.relay=w[-2:,-4:-2]
        # Common per-cell normalization, not fitted to the target paths.
        self.scale=np.abs(w[-4:,-8:]).sum(1)
        self.base=np.zeros(len(x));self.lc=self.base.copy()
        self.v=np.zeros(8)
        if cut=='019':self.visual[:2]=0
        if cut=='025':self.visual[2:]=0
        if cut=='relay':self.visual.fill(0)
        if cut=='mirror':
            self.visual=self.visual[[1,0,3,2]]
        if cut=='shuffle':
            self.visual=self.visual[:,np.random.default_rng(103).permutation(len(x))]
    def update(self,pixels):
        if self.cut=='blind':pixels=np.zeros_like(pixels)
        c=self.center@pixels
        self.base+=DT/.12*(c-self.base)
        contrast=np.maximum(self.dog@pixels,0.)
        response=contrast*(.35+1.3*np.abs(c-self.base))
        self.lc+=DT/.012*(response-self.lc)
        a=self.v[:4];d=self.v[4:]
        a+=DT/.012*(self.visual@self.lc-a)
        exc=self.down@a
        exc[-2:]+=self.relay@d[:2]
        # Signed variation about a common tonic baseline.
        d+=DT/.014*(exc/self.scale-d)
        diff=d[2]-d[3]
        return self.gain*diff if self.cut!='DN' else 0.

class Legs:
    def __init__(self,m,seed=0):
        # Recreate the neural motor phase train with tonic DNg100 input once.
        g=json.loads((PUBLIC/'body/gait.json').read_text())
        joints=[(m.actuator(j+'_'+leg).id,g['params'][leg[:2]][j],j=='coxa') for leg in LEGS for j in g['joints']]
        self.ix=np.array([i for i,_,_ in joints])
        self.coxa=np.array([v for _,_,v in joints])
        self.sides=np.repeat([1,-1]*3,len(g['joints']))
        self.adh=[m.actuator('adhere_claw_'+l).id for l in LEGS]
        self.limits=m.actuator_ctrlrange[self.ix].T
        self.joints=np.array([j for _,j,_ in joints]).T
        self.g=g
        self.phases=phases(seed)
    def apply(self,k,turn,d):
        phi=self.phases[k]+(TRIPOD<0)*np.pi
        g=self.g
        ph=np.repeat(phi,len(g['joints']))
        off,a1,p1,a2,p2=self.joints
        wave=a1*np.cos(ph+p1)+a2*np.cos(2*ph+p2)
        wave[self.coxa]*=(1-turn*self.sides[self.coxa])
        d.ctrl[self.ix]=np.clip(off+wave,*self.limits)
        d.ctrl[self.adh]=((phi+g['adhPhase'])%(2*np.pi)<2*np.pi*g['duty'])

from functools import lru_cache
@lru_cache(maxsize=12)
def phases(seed):
    from walk import Circuit,projection,find_peaks
    c=Circuit(seed)
    mn,W,size=projection()
    r=np.zeros(len(mn))
    for _ in range(400):c.update(350)
    def tick():
        y=c.update(350)
        r[:]+=(np.maximum(200*np.tanh((W@y.ravel()/size-7.5)/200),0)-r)*.1
        return r.copy()
    h=np.array([tick() for _ in range(400)])[-250:]
    i=np.argmax(np.ptp(h,axis=0))
    peaks=find_peaks(h[:,i],prominence=1)[0]
    assert len(peaks)>=3
    lag=round(np.median(np.diff(peaks))/4)
    center=h[:,i].max()-np.ptp(h[:,i])/2
    signal=np.r_[h[-lag:,i],[tick()[i] for _ in range(2000)]]-center
    return np.arctan2(signal[:-lag],signal[lag:])

tracks=np.random.default_rng(987615).uniform(-1.,1.,(12,7))
def target(t,case='sine',side=1):
    if case=='sine':return np.array([1.1+3.65*t,side*.57*math.sin(2*math.pi*.85*t+.7)])
    if case=='reverse':return np.array([1.2+3.7*t,side*np.interp(t,[0,.35,.95,1.48,2.1],[.15,.72,-.64,.54,-.45])])
    if case=='lateral':return np.array([1.+3.8*t,.7*side])
    if case.startswith('free'):
        # Independent of fly motion; no heading or relative-position data.
        return np.array([1.35+3.55*t,side*np.interp(t,np.arange(7)*.4,tracks[int(case[4:])])])
    if case=='veer':
        return np.array([1.4+3.65*t,side*np.interp(t,[0,.4,.8,1.2,1.6,2.0],[0.,0.,.85,1.2,.1,-.6])])
    raise ValueError(case)

def test(case='sine',side=1,cut='',gain=40,seed=0,ms=1600,label='',const=None,flip='atlas',model=None):
    m,d=world()
    m.opt.timestep=.0002
    m.opt.noslip_iterations=0
    eyes=Eye(); brain=Pursuit(cut,gain,flip) if model is None else model; legs=Legs(m,seed)
    history=[]
    for k in range(ms//2):
        point=target(k*DT,case,side)
        yaw=heading(d)
        xy=d.qpos[:2]
        pixels=eyes.see(xy,yaw,point)
        response=brain.update(pixels)
        turn=.6*math.tanh(response) if const is None else const
        legs.apply(k,turn,d)
        rel=point-xy
        error=wrap(math.atan2(rel[1],rel[0])-yaw)
        history.append((d.qpos.copy(),point,turn,yaw,error,np.linalg.norm(rel),d.xmat[1,8],brain.v.copy(),pixels.sum()))
        mj.mj_step(m,d,nstep=10)
    q,pos,u,yaw,err,dist,up,v,pix=map(np.array,zip(*history))
    post=slice(100,None)
    assert not any(w.number for w in d.warning)
    stats=dict(case=case,side=side,cut=cut,gain=gain,seed=seed,ms=ms,
               error=round(float(np.degrees(abs(err[post])).mean()),2),
               frontal=round(float((np.abs(err[post])<np.pi/6).mean()),3),
               mean_cm=round(float(dist[post].mean()),3),end_cm=round(float(dist[-1]),3),
               yaw=round(float(np.degrees(yaw[-1])),2),min_up=round(float(up.min()),3),
               mean_turn=round(float(u.mean()),3),peak_turn=round(float(abs(u).max()),3))
    if label:np.savez_compressed(OUT/(label+'.npz'),qpos=q,target=pos,turn=u,yaw=yaw,error=err,dist=dist,up=up,activity=v,ms=np.arange(0,ms,2),pixels=pix)
    return stats

if __name__=='__main__':
    for const in [-.3,0,.3]:
        print(test(ms=600,const=const))
    for g in (10,40,120):
        for sd in (1,-1):print(test(side=sd,gain=g,label=f'sine_{sd}_{g}'))
