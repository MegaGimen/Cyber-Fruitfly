"""Test a stimulus through actual MaleCNS descending and motor pools, with mechanical aids."""
from aero import *
def runflight(name='fly',ms=400,cut='',seed=42,mode='assist',air=True,stim=True,amp=1.055,ref=.93,pilot=None):
    b=CNS()
    if pilot is None:
        a=Air(air,True)
    else:
        from sightflight import TurnAir
        a=TurnAir(air,True)
    m,d=a.m,a.d
    winggeoms={i for i in range(m.ngeom) if m.geom(i).name.startswith("wing_")}
    s=Receptors(b,m,d)
    ix=np.unique(s.pools)
    b.v[ix]+=np.random.default_rng(seed).uniform(0,7,len(ix))
    gf=np.where(b.types=='DNp01')[0]
    flight=np.where(np.char.startswith(b.types,'DNg02')|(b.types=='DNa08'))[0]
    power=MAP['wing']['power']
    ttm=MAP['jump']
    if cut=='synapses':b.weight.fill(0)
    # Current injection is only at descending neurons, never the legs/wing motor pools.
    # Optional GF->TTM rapid electrical coupling proxy; not part of chemical connectome.
    a0=np.array([m.actuator(k+'_T2_'+sd).id for sd in ['left','right'] for k in ['femur','tibia']])
    pools=[gf,flight,power,ttm]
    trace=[]; rates=np.zeros(4); muscle=np.zeros(2); winghits=0; first=-1
    prev=np.zeros(2)
    released=False
    unloaded=0
    for t in range(0,ms,2):
        if cut=="vacuum" and t==300: m.opt.density=m.opt.viscosity=0.
        drive=s.read(t,'body')
        if stim and t>=100:
            drive[flight]=30
            if t<110:drive[gf]=350 if mode in ('release','fore','power') else 100
        if mode in ('gap','motor','open','release','fore','power') and cut not in ('synapses','gap'):
            drive[ttm]=prev*160
        sp=b.step(drive)
        prev=sp[gf].copy()
        counts=np.array([sp[g].sum() for g in pools])
        rates+=(np.array([sp[g].mean() for g in pools])*500-rates)*(1-np.exp(-2/12))
        muscle*=np.exp(-2/9)
        if cut!='legs':muscle=np.minimum(1.,muscle+sp[ttm])
        if mode in ('gap','assist','release','fore','power'):muscle[:]=muscle.mean()
        d.ctrl[a0]=np.repeat(muscle,2)*np.tile([1.4,.65],2)
        # Steady tonic power is present even on the ground. In assisted mode require
        # coincident descending drive to engage the thoracic oscillator.
        gate=min(rates[2]/75,1.)
        if mode in ('motor','open'):
            gate=np.clip((rates[2]-90)/50,0.,1.)
        elif mode not in ('raw','power'):gate*=np.clip((rates[1]-20)/50,0.,1.)
        if mode in ('release','fore','power'):
            # Proposed contact reflex: wing stroke only after losing ground support
            # for two complete sensor windows. No position or time-of-launch test.
            touching=any(int(geom)==0 for geom in d.contact.geom[:,0])
            if mode in ('fore','power'):
                # Alternate hypothesis: unloading the front feet can precede hindfoot separation.
                touching=any(d.sensor('touch_claw_T1_'+side).data[0]>0 for side in ('left','right'))
            unloaded=0 if touching else unloaded+1
            if touching:released=False
            if unloaded>=(4 if mode in ('fore','power') else 2):released=True
            if not released:gate=0.
        if cut=='wings':gate=0.
        if gate>.05 and first==-1:first=t
        steering=0 if pilot is None else pilot.sense(d,t/1000.)
        contact=0
        for j in range(40):
            if gate>.05:
                if j%10==0:u=feedback(a,amp*gate,ref+(pilot.pitch if pilot else 0)) if mode not in ('raw','open') and cut!='attitude' else (amp*gate,0,0)
                if pilot is None:a.step(*u)
                else:a.step(*u,bias=pilot.gain*steering)
            else:
                d.ctrl[a.acts]=0
                mj.mj_step(m,d)
            if d.ncon:
                for pair in d.contact.geom:
                    if pair[0]==0:
                        contact+=1
                        if pair[1] in winggeoms:winghits+=1
        trace.append((d.qpos.copy(),d.ctrl.copy(),counts.copy(),rates.copy(),d.body('thorax').xmat[8],contact,gate))
    q,u,n,h,up,contact,gate=map(np.array,zip(*trace))
    assert np.isfinite(q).all() and not any(w.number for w in d.warning)
    free=2*(len(contact)-1-np.flatnonzero(contact)[-1]) if contact.any() else ms
    print(name,'first',first,'power before/after',np.round([h[20:50,2].mean(),h[-50:,2].mean()]),'TTM',n[:,3].sum(),'winghits',winghits,'up min',up.min().round(3),'xyz mm',np.round(q[-1,:3]*10,2),'max z mm',round(q[:,2].max()*10,2),'airborne tail ms',free)
    np.savez_compressed(OUT/(name+'.npz'),mode=mode,cut=cut,seed=seed,stim=stim,air=air,ms=np.arange(2,ms+1,2),qpos=q,ctrl=u,counts=n,hz=h,up=up,contact=contact,gate=gate,winghits=winghits)
    return q,up,contact
if __name__=='__main__':
    for mode in ('raw','assist','gap'):
        runflight('flight_'+mode,mode=mode)
