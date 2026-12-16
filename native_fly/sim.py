"""CPU MaleCNS experiment. Only motor spikes may write actuator commands."""
import argparse, ctypes as C, csv, json, math, time
from pathlib import Path
import numpy as np
import mujoco as mj

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
GRAPH = HERE/'graph'
PUBLIC = ROOT/'fly-brain/public'
MAP = json.loads((PUBLIC/'data/bodymap.json').read_text())
DT = .1  # neural and mechanical substep, ms
WINDOW = 2  # feedback period, ms
STEPS = round(WINDOW / DT)

def world():
    xml=(PUBLIC/'body/fly_physics.xml').read_text()
    floor='<geom name="floor" type="plane" size="3 3 .1" friction="1" solref=".0002 1" rgba=".45 .48 .51 1"/>'
    model=mj.MjModel.from_xml_string(xml.replace('<worldbody>', '<worldbody>'+floor))
    assert np.isclose(model.opt.timestep,DT/1000)
    d=mj.MjData(model)
    d.qpos[2]=.132
    mj.mj_forward(model,d)
    return model,d

class CNS:
    def __init__(self, gain=.275):
        report=json.loads((GRAPH/'verified.json').read_text())
        n=report['neurons']
        self.nodes=list(csv.DictReader(open(GRAPH/'nodes.csv')))
        ids=np.fromfile(PUBLIC/'data/neurons.bin','<i8',count=n,offset=8)
        assert np.array_equal(ids,[int(row['bodyId']) for row in self.nodes])
        self.types=np.array([row['type'] for row in self.nodes])
        self.motor=np.array([row['superclass'] in ('vnc_motor','cb_motor') for row in self.nodes])
        self.sensory=np.array(['sensory' in row['superclass'] for row in self.nodes])
        self.n=n
        self.ptr=np.load(GRAPH/'ptr.npy')
        self.post=np.load(GRAPH/'post.npy')
        counts=np.load(GRAPH/'counts.npy',mmap_mode='r')
        assert self.ptr.dtype==np.int64 and self.ptr.shape==(n+1,) and self.ptr[0]==0
        assert np.all(np.diff(self.ptr)>=0) and self.ptr[-1]==len(self.post)==len(counts)==report['edges']
        assert self.post.dtype==np.int32 and self.post.min()>=0 and self.post.max()<n
        assert self.post.flags.c_contiguous and int(counts.sum())==report['contacts']
        sign=np.fromfile(PUBLIC/'data/ntsign.bin','<f4')
        assert sign.size==n and np.isfinite(sign).all() and np.max(np.abs(sign))<=1.001
        self.weight=np.repeat(sign*np.float32(gain),np.diff(self.ptr))
        self.weight*=counts
        self.v=np.full(n,-52,'f4')
        self.g=np.zeros(n,'f4')
        self.rfc=np.zeros(n,'i2')
        self.previous=np.zeros(n,'f4')
        self.queue=np.zeros((round(1.8/DT)+1,n),'i4')
        self.qcount=np.zeros(len(self.queue),'i4')
        self.clock=np.zeros(1,'i8')
        self.spikes=np.zeros(n,'i4')
        self.active=np.zeros(n,'i4')
        self.flags=np.zeros(n,'u1')
        self.na=np.zeros(1,'i4')
        self.last=np.full(n,-1,'i8')
        lib=C.CDLL(str(ROOT/'doomfly/outputs/doom/libneural.so'))
        self.advance=lib.neural_advance
        self.advance.argtypes=[C.c_int]+[C.c_void_p]*11+[C.c_int,C.c_float]+[C.c_void_p]*5
        self.advance.restype=None

    def step(self, drive):
        assert drive.dtype==np.float32 and drive.shape==(self.n,) and drive.flags.c_contiguous
        self.spikes.fill(0)
        arrays=[self.ptr,self.post,self.weight,self.v,self.g,self.rfc,drive,self.previous,
                self.queue,self.qcount,self.clock,self.spikes,self.active,self.flags,self.na,self.last]
        addresses=[x.ctypes.data for x in arrays]
        self.advance(self.n,*addresses[:11],STEPS,DT,*addresses[11:])
        return self.spikes

class Receptors:
    def __init__(self,brain,m,d):
        self.drive=np.zeros(brain.n,'f4')
        self.channels=[]
        self.burst={}
        self.touch={}
        for s in MAP['sensors']:
            k=s['kind']
            if k=='contact': source=d.sensor('touch_'+s['site']).data
            elif k=='joint_angle': source=d.joint(s['joint']).qpos
            elif k=='load': source=d.sensor(s['sensor']).data
            elif k=='gyro': source=d.sensor('gyro').data
            elif k=='odor' and s['glomerulus']=='DM1': source=d.body('antenna_'+s['antenna']).xpos
            else: continue
            # Reuse upstream tarsal subset assumption; not all leg bristles touch the floor.
            ix=np.array(s['idx'])
            if k=='contact': ix=ix[::4]
            self.channels.append((k,ix,source))
        self.eyes=np.concatenate([e['idx'] for e in MAP['eyes']])
        az,el=[np.radians(np.concatenate([e[k] for e in MAP['eyes']])) for k in ('az','el')]
        self.rays=np.column_stack((np.cos(el)*np.cos(az),np.cos(el)*np.sin(az),np.sin(el)))
        self.head=d.body('head')
        self.rest=self.head.xmat.reshape(3,3).copy()
        self.lamina=np.flatnonzero(np.isin(brain.types,['L1','L2','L3','L4','L5']))
        self.sweet=np.flatnonzero(brain.types=='LB3c')
        self.pools=np.concatenate([self.eyes,self.sweet]+[s[1] for s in self.channels])
        assert brain.sensory[self.pools].all() and not brain.motor[self.pools].any()

    def read(self,ms,scene,feedback=True):
        # Physical stimuli in cm. No object identity, heading command or motor state enters CNS.
        drive=self.drive
        drive.fill(0)
        if scene=='silent': return drive
        for kind,ix,source in self.channels:
            if kind=='odor':
                if scene!='odor': continue
                r2=np.sum((source-[.20,.08,.13])**2)
                value=35*math.exp(-r2/.045)
            elif not feedback: continue
            elif kind=='contact':
                key=ix[0]
                touch=bool(source[0]>0)
                change=touch!=self.touch.get(key,False)
                self.touch[key]=touch
                self.burst[key]=1. if change else self.burst.get(key,0.)*math.exp(-WINDOW/15.)
                value=24*self.burst[key]
            elif kind=='load': value=16*math.tanh(np.linalg.norm(source)/.16)
            elif kind=='joint_angle': value=16*min(1,abs(source[0])/1.35)
            elif kind=='gyro': value=15*math.tanh(np.linalg.norm(source)/10)
            drive[ix]=np.maximum(drive[ix],value)
        if scene=='sugar' and 100<=ms<300:
            drive[self.sweet]=30  # imposed labellar sensory pulse, no food decision
        if scene in ('light','loom','odor','sugar','dim'):
            rays=self.rays @ self.rest @ self.head.xmat.reshape(3,3).T
            brightness=np.where(rays[:,2]>0,1.,.32)
            if scene=='dim' and 100<=ms<300: brightness*=.05
            if scene=='loom' and 100<=ms<600:
                center=np.array([2.-1.74*(ms-100)/500,.04,.18])-self.head.xpos
                # Analytic dark sphere against a two-tone horizon.
                along=rays@center
                brightness[(along>0)&(along**2>center@center-.105**2)]=.01
            drive[self.eyes]=25*brightness
        return drive

class Effectors:
    def __init__(self,m,brain,muscle,cut):
        self.cut=cut
        self.leg_ids=[i for i in range(m.nu) if any(t in m.actuator(i).name for t in ('_T1_', '_T2_', '_T3_'))]
        self.muscle=muscle
        self.limits=m.actuator_ctrlrange
        self.groups=[]
        self.wing=[]
        used=set()
        for g in MAP['muscles']:
            self.groups.append((m.actuator(g['actuator']).id,g['dir'],g['idx']))
            used.update(g['idx'])
        # TTMn -> middle leg extension. No threshold, jump routine or deadline.
        side=np.fromfile(PUBLIC/'data/neurons.bin','u1',offset=8+brain.n*32,count=brain.n)
        for num,sd in enumerate(('left','right'),1):
            jump=[i for i in MAP['jump'] if side[i]==num]
            assert len(jump)==1
            self.groups.append((m.actuator('femur_T2_'+sd).id,1,jump))
            w=MAP['wing']
            pools=[[i for i in w['power'] if side[i]==num]]+[w[k+'_'+sd] for k in ('ampUp','ampDown','unfold')]
            assert all(pools)
            self.wing.append(([m.actuator('wing_'+axis+'_'+sd).id for axis in ('yaw','roll','pitch')],pools))
            used.update(jump+sum(pools,[]))
        self.used=np.array(sorted(used))
        assert brain.motor[self.used].all()
        self.rate=np.zeros(len(self.used))
        self.mat=np.zeros((len(self.groups)+8,len(self.used)))
        pools=[g[2] for g in self.groups]+[p for _,gs in self.wing for p in gs]
        for row,p in zip(self.mat,pools):
            row[np.searchsorted(self.used,p)]=1/len(p)
        self.map=np.zeros((m.nu,len(self.groups)))
        for j,(act,sign,_) in enumerate(self.groups):
            self.map[act,j]=self.limits[act,int(sign>0)]
        # Several muscles pulling on the same joint share finite range.
        # Antagonists use the same small-signal gain before joint limits.
        for act,row in enumerate(self.map):
            for sign in (-1,1):
                mask=row*sign>0
                if mask.any():
                    row[mask]=sign/np.count_nonzero(mask)
        self.phase=0.

    def apply(self,spikes,m,d):
        # Shared low-pass muscle approximation. No DN, global pose or stimulus input.
        self.rate+=(1-math.exp(-WINDOW/25))*(spikes[self.used]*(1000/WINDOW)-self.rate)
        a=self.muscle*(1-np.exp(-self.mat@self.rate*math.log(2)/17))
        d.ctrl[:]=np.clip(self.map@a[:-8],*self.limits.T)
        # Approximate asynchronous wing mechanics. Zero power activity gives zero drive.
        params=a[-8:].reshape(2,4)
        if self.cut=='wings': params.fill(0)
        if self.cut=='legs': d.ctrl[self.leg_ids]=0
        for _ in range(STEPS):
            self.phase=(self.phase+2*math.pi*218*m.opt.timestep)%(2*math.pi)
            for (acts,_),(power,up,down,unfold) in zip(self.wing,params):
                amp=min(1.,power*(1+.3*(up-down)))
                d.ctrl[acts]=[amp*math.sin(self.phase),.4*unfold,amp*math.cos(self.phase)]
            mj.mj_step(m,d)

def run(scene='light',duration=600,cut='none',gain=.275,muscle=.25,seed=42,lamina=0.,output=ROOT/'results'/'closed',label=None):
    if duration<=0 or duration%WINDOW or not (0<gain<=1 and 0<muscle<=1): raise ValueError('invalid duration or gain')
    t0=time.perf_counter()
    b=CNS(gain)
    m,d=world()
    receptors=Receptors(b,m,d)
    # Avoid artificial population-wide synchrony from identical receptor initial conditions.
    ids=np.unique(receptors.pools)
    b.v[ids]+=np.random.default_rng(seed).uniform(0,7,len(ids))
    effectors=Effectors(m,b,muscle,cut)
    if cut=='synapses': b.weight.fill(0)
    off=np.zeros(b.n,'i4')
    t=np.arange(0,duration,WINDOW)
    positions=np.empty((len(t),m.nq))
    controls=np.empty((len(t),m.nu))
    sensory=np.zeros((len(t),len(receptors.pools)),dtype='f4')
    motor=np.zeros((len(t),len(effectors.used)),dtype='i4')
    groups={'retina':receptors.eyes,'sweet':receptors.sweet,'MN9':np.where(b.types=='MN9')[0],
            'takeoff':np.where(np.isin(b.types,['DNp01','DNp02','DNp04']))[0],
            'power':MAP['wing']['power'],'TTMn':MAP['jump'],
            'motor':effectors.used,'all':slice(None),'lamina':receptors.lamina}
    totals=np.zeros((len(t),len(groups)),dtype='i8')
    up=np.empty(len(t))
    for k,ms in enumerate(t):
        drive=receptors.read(ms,scene,cut!='feedback')
        if lamina: drive[receptors.lamina]=lamina
        sensory[k]=drive[receptors.pools]
        spikes=b.step(drive)
        motor[k]=spikes[effectors.used]
        totals[k]=[spikes[g].sum() for g in groups.values()]
        effectors.apply(off if cut=='motor' else spikes,m,d)
        mj.mj_forward(m,d)
        positions[k]=d.qpos
        controls[k]=d.ctrl
        up[k]=d.body('thorax').xmat[8]
    assert np.isfinite(positions).all() and abs(d.time-duration*.001)<1e-8 and not any(w.number for w in d.warning)
    summary=dict(scene=scene,cut=cut,gain=gain,muscle=muscle,seed=seed,lamina=lamina,ms=duration,
                 spikes=dict(zip(groups,totals.sum(0).tolist())),
                 active_motor_neurons=int((motor.sum(0)>0).sum()),
                 active_actuators=int((np.abs(controls).max(0)>0).sum()),
                 upright_fraction=float(np.mean(up>.8)),min_up=float(up.min()),
                 displacement_mm=float(np.linalg.norm(positions[-1,:2])*10),
                 max_height_mm=float(positions[:,2].max()*10),wall_s=round(time.perf_counter()-t0,2))
    output.mkdir(exist_ok=True,parents=True)
    base=output/(label or f'{scene}_{cut}')
    np.savez_compressed(str(base)+'.npz',ms=t+WINDOW,qpos=positions,ctrl=controls,up=up,
                        motor_spikes=motor,motor_indices=effectors.used,groups=list(groups),totals=totals,
                        sensory_drive=sensory,sensory_indices=receptors.pools)
    (output/(base.name+'.json')).write_text(json.dumps(summary,indent=2))
    print(json.dumps(summary),flush=True)
    return summary

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--scene',choices=['silent','body','light','loom','sugar','odor','dim'],default='light')
    p.add_argument('--duration',type=int,default=600)
    p.add_argument('--cut',choices=['none','synapses','motor','feedback','wings','legs'],default='none')
    p.add_argument('--gain',type=float,default=.275)
    p.add_argument('--muscle',type=float,default=.25)
    p.add_argument('--lamina',type=float,default=0.)
    p.add_argument('--seed',type=int,default=42)
    p.add_argument('--output',type=Path,default=ROOT/'results'/'closed')
    p.add_argument('--label')
    run(**vars(p.parse_args()))
