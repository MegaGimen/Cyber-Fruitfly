"""Compare direct rate-to-muscle output and isolated CPG with assisted joint decoding."""
from cord import *
TRIPOD=np.array([1,-1,-1,1,1,-1])
def projection():
    c=Circuit()
    ids=c.idx[2:]
    post,ptr,counts=[np.load(GRAPH/(name+'.npy'),mmap_mode='r') for name in ['post','ptr','counts']]
    sizes=np.fromfile(PUBLIC/'data/neuron_size.bin','<f4')/998603428.5
    sign=np.fromfile(PUBLIC/'data/ntsign.bin','<f4')
    mn=np.unique(sum([g['idx'] for g in MAP['muscles'] if '_T' in g['actuator']],[]))
    W=np.zeros((len(mn),18))
    for j,i in enumerate(ids):
        sel=slice(ptr[i],ptr[i+1])
        W[:,j]=np.bincount(post[sel],weights=counts[sel],minlength=len(sign))[mn]*sign[i]
    return mn,W*.03,sizes[mn]

def feet(m,d):
    return np.array([d.sensor('touch_claw_'+name).data[0] for name in LEGS])

def gait_run(mode='native',drive=350,seed=0,cut=False,ms=1200,save='',tau=20,interrupt=False):
    m,d=world()
    c=Circuit(seed,cut)
    c.tau*=tau/20
    mn,W,size=projection()
    g=json.loads((PUBLIC/'body/gait.json').read_text())
    joints=[(m.actuator(j+'_'+leg).id,g['params'][leg[:2]][j]) for leg in LEGS for j in g['joints']]
    ji=np.array([i for i,_ in joints])
    off,a1,p1,a2,p2=np.array([j for _,j in joints]).T
    adh=[m.actuator('adhere_claw_'+l).id for l in LEGS]
    ix={k:i for i,k in enumerate(mn)}
    A=np.zeros((m.nu,len(mn)))
    for group in MAP['muscles']:
        if '_T' not in group['actuator']:continue
        A[m.actuator(group['actuator']).id,[ix[i] for i in group['idx']]]+=group['dir']/len(group['idx'])
    rates=np.zeros(len(mn))
    # Estimate the orbit's centre and scale with constant stimulation, never prescribe its period.
    hist=np.array([c.update(drive).copy() for _ in range(400)])[-200:,:,:2]
    mean=hist.mean(0)
    inv=[]
    for h in hist.transpose(1,0,2):
        L=np.linalg.cholesky(np.cov(h.T)+np.eye(2)*1e-6)
        inv.append(np.linalg.inv(L))
    rhythmic=np.ptp(hist[:,:,0],axis=0)>1.
    src=int(np.argmax(np.ptp(hist[:,:,1],axis=0)))
    if mode=='motor':
        # A motor readout alone: two causal quadrature samples of the same MN.
        # No oscillator in this adapter. Estimate its lag and range on a prior warm-up.
        hist_mn=[]
        for _ in range(400):
            y=c.update(drive)
            rates+=(np.maximum(200*np.tanh((W@y.ravel()/size-7.5)/200),0)-rates)*.1
            hist_mn.append(rates.copy())
        hist_mn=np.array(hist_mn[-250:])
        src=np.argmax(np.ptp(hist_mn,axis=0))
        signal=hist_mn[:,src]
        peaks=find_peaks(signal,prominence=1)[0]
        lag=round(np.median(np.diff(peaks))/4) if len(peaks)>=3 else 1
        half=np.ptp(signal)/2
        buffer=list(signal[-lag:])
        centre=signal.max()-half
        enabled=len(peaks)>=3 and half>.5
    trace=[]
    for k in range(ms//2):
        if interrupt and k==300:c.w[:,3::3]=0
        y=c.update(drive)
        rates+=(np.maximum(200*np.tanh((W@y.ravel()/size-7.5)/200),0)-rates)*.1
        if mode=='native':
            d.ctrl[:]=np.clip(.25*(A@(1-np.exp(-rates*np.log(2)/17))),*m.actuator_ctrlrange.T)
        else:
            z=np.einsum('ijk,ik->ij',inv,y[:,:2]-mean)
            phi=np.arctan2(z[:,1],z[:,0])
            amp=rhythmic.astype(float)
            if mode=='coupled':
                phi=phi[src]+(TRIPOD<0)*np.pi
                amp[:]=amp[src]
            if mode=='motor':
                prev=buffer.pop(0)
                buffer.append(rates[src])
                phi=math.atan2(prev-centre,rates[src]-centre)+(TRIPOD<0)*np.pi
                amp.fill(float(enabled))
            if mode=='local': phi=np.where(rhythmic,phi,0.)
            ph=np.repeat(phi,len(g['joints']))
            d.ctrl[ji]=np.clip(np.repeat(amp,len(g['joints']))*(off+a1*np.cos(ph+p1)+a2*np.cos(2*ph+p2)),*m.actuator_ctrlrange[ji].T)
            d.ctrl[adh]=amp*((phi+g['adhPhase'])%(2*np.pi)<2*np.pi*g['duty'])
        mj.mj_step(m,d,nstep=20)
        trace.append((d.qpos.copy(),d.ctrl.copy(),feet(m,d),d.body('thorax').xmat[8],y.copy(),rates.copy()))
    q,u,load,up,y,r=map(np.array,zip(*trace))
    assert not any(w.number for w in d.warning)
    # Exclude start-up. Require alternating support, stable upright motion and forward displacement.
    l=load[100:]
    contact=l>.001
    ratio=(l@TRIPOD)/(l.sum(1)+1e-8)
    a=len(find_peaks(ratio,height=.25,distance=20)[0])
    b=len(find_peaks(-ratio,height=.25,distance=20)[0])
    cycles=np.array([len(find_peaks(x,prominence=1)[0]) for x in y[100:,:,0].T])
    print(mode,drive,seed,cut,'src',src,'E1 cycles',cycles,'active MN',sum(r.max(0)>1),'dx mm',round(10*(q[-1,0]-q[100,0]),3),'dy',round(10*q[-1,1],2),'up',round(up.min(),3),'load peaks',a,b,'duty',contact.mean(0).round(2))
    if save: np.savez_compressed(OUT/(save+'.npz'),qpos=q,ctrl=u,load=load,up=up,rate=y,mn_rate=r,mn=mn,mode=mode,interrupt=interrupt,src=src,seed=seed,drive=drive,ms=np.arange(2,ms+1,2))
    return q,u,load,up,y,r

if __name__=='__main__':
    for mode in ['native','local','coupled']:
        gait_run(mode,save='walk_'+mode)
    gait_run('coupled',cut=True,save='walk_cut')
