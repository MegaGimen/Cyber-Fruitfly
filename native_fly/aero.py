"""MuJoCo wing-fluid experiment. Flight forces only through articulated wings."""
from sim import *
OUT=ROOT/'results/mechanisms'
CYCLE=np.load(ROOT/'fly-brain/body/flysuite/wing_pattern_fmech.npy')
class Air:
    def __init__(self,air=True,ground=False,actuators=""):
        xml=(PUBLIC/'body/fly_physics.xml').read_text()
        legs=[x.split('"')[0] for x in xml.split('<body name="')[1:] if x.startswith(('coxa','femur','tibia','tarsus','claw'))]
        exc=''.join(f'<exclude body1="{leg}" body2="wing_{side}"/>' for leg in legs for side in ('left','right'))
        xml=xml.replace('</mujoco>',f'<contact>{exc}</contact></mujoco>').replace('<worldbody>','<worldbody><geom name="floor" type="plane" size="5 5 .1" friction="1" solref=".0002 1"/>')
        xml=xml.replace('class="wing-fluid" size=', 'class="wing-fluid" fluidshape="ellipsoid" fluidcoef="1 .5 1.5 1.7 1" size=')
        if actuators: xml=xml.replace("</actuator>",actuators+"</actuator>")
        self.xml=xml
        self.m=m=mj.MjModel.from_xml_string(xml)
        m.opt.timestep=.00005
        if not air:m.opt.density=m.opt.viscosity=0
        self.d=d=mj.MjData(m)
        d.qpos[2]=.132 if ground else 1.2
        if not ground:
            th=np.deg2rad(-47.5)
            d.qpos[3:7]=[np.cos(th/2),0,np.sin(th/2),0]
        joints=[m.joint('wing_'+k+'_'+sd) for sd in ['left','right'] for k in ['yaw','roll','pitch']]
        self.idx=np.array([x.qposadr[0] for x in joints])
        self.acts=np.array([m.actuator(x.name).id for x in joints])
        for j in joints:
            m.dof_damping[j.dofadr[0]]=.00776923
        m.actuator_gainprm[self.acts,0]=18
        self.phase=0
        if not ground: d.qpos[self.idx]=np.tile(CYCLE[0],2)
        mj.mj_forward(m,d)
    def step(self,amp,shift=0,roll=0,bias=0):
        d,m=self.d,self.m
        self.phase=(self.phase+218*m.opt.timestep*len(CYCLE))%len(CYCLE)
        i=int(self.phase)
        y,r,p=CYCLE[i]+(CYCLE[(i+1)%len(CYCLE)]-CYCLE[i])*(self.phase-i)
        q=d.qpos[self.idx]
        target=np.array([.3+(y-.3)*(amp+roll)+shift,r,p+bias,.3+(y-.3)*(amp-roll)+shift,r,p+bias])
        d.ctrl[self.acts]=np.clip(target-q,-1,1)
        mj.mj_step(m,d)

def trial(amp,shift,ms=80,air=True,ground=False,bias=0):
    a=Air(air,ground)
    d=a.d
    hist=[]
    for j in range(ms*20):
        a.step(amp,shift,bias=bias)
        if j%20==19:hist.append([*d.qpos[:3],*d.body('thorax').xmat[6:9]])
    return np.array(hist)
if __name__=='__main__':
    for shift in [-.3,-.15,0,.15,.3]:
        x=trial(1.,shift)
        print(shift,x[[9,29,-1]][:,[0,2,3,4,5]].round(3))

def feedback(a,amp,ref=.91):
    # Only relative angular pose and angular rates modulate stroke, no force on thorax.
    d=a.d
    x,y,z=d.body('thorax').xmat[6:]
    pitch=math.atan2(x,z)
    err=pitch-ref
    wx,wy,wz=d.qvel[3:6]
    shift=np.clip(-.21+.62*err-.006*wy,-.65,.3)
    roll=np.clip(-.45*y-.004*(z*wx-x*wz),-.18,.18)
    return amp,shift,roll

def bench(amp=1.12,ref=.91,ms=300,ground=False,air=True,init=0):
    a=Air(air,ground)
    d=a.d
    h=[]
    for j in range(ms*20):
        if j%10==0:u=feedback(a,amp,ref)
        a.step(*u)
        if j%200==199:h.append([*d.qpos[:3],*d.body('thorax').xmat[6:9],*u])
    return np.array(h)
