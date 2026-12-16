"""Independent wing-fluid validation for the visual steering adapter."""
from aero import *
from pursuit import Pursuit,Eye,heading,wrap
class TurnAir(Air):
    def step(self,amp,shift=0,roll=0,bias=0):
        d,m=self.d,self.m
        self.phase=(self.phase+218*m.opt.timestep*len(CYCLE))%len(CYCLE)
        i=int(self.phase)
        y,r,p=CYCLE[i]+(CYCLE[(i+1)%len(CYCLE)]-CYCLE[i])*(self.phase-i)
        q=d.qpos[self.idx]
        target=np.array([.3+(y-.3)*(amp+roll)+shift,r,p+bias,.3+(y-.3)*(amp-roll)+shift,r,p-bias])
        d.ctrl[self.acts]=np.clip(target-q,-1,1)
        mj.mj_step(m,d)


class Pilot:
    def __init__(self,side=1,cut='',gain=.025,approach=False,novel=False):
        self.approach=approach;self.novel=novel;self.pitch=0.
        self.eye=Eye()
        self.brain=Pursuit(cut,40,'atlas')
        self.history=[]
        self.side=side
        self.gain=gain
    def sense(self,d,t):
        point=np.array([2.4+7*t,self.side*1.1*math.sin(t*7+.5)])
        if self.novel:point=np.array([2.65+7.2*t,self.side*(.92*math.cos(5.4*t)+.28*math.sin(12*t))])
        theta=heading(d)
        rel=point-d.qpos[:2]
        err=wrap(math.atan2(rel[1],rel[0])-theta)
        cmd=math.tanh(self.brain.update(self.eye.see(d.qpos[:2],theta,point,.21)))
        if self.approach:
            # Visual drive from the two AOTU019 channels, no position or range input.
            drive=self.brain.v[:2].sum()
            self.pitch+=.05*(-.078*min(drive/.028,1.)-self.pitch)
        self.history.append([t,theta,err,cmd,*point,*d.qpos[:3],d.xmat[1,8]])
        return cmd
def bench_flight(side,offset=0.,gain=0.,bias=0.,duration=.35):
    a=TurnAir(True,False)
    pilot=Pilot(side,gain=gain)
    for j in range(int(duration*20000)):
        if j%40==0:
            cmd=pilot.sense(a.d,j*.00005)
        if j%10==0:
            amp,shift,roll=feedback(a,1.055,.93)
        a.step(amp,shift,roll+offset,bias=gain*cmd)
    x=np.array(pilot.history)
    print(side,gain,round(np.degrees(abs(x[:,2])).mean(),2),np.round(x[-1,[1,2,6,7,8,9]],3))
if __name__=='__main__':
    for g in [.1,.15,.2,.28]:
        for s in (1,-1):bench_flight(s,gain=g,duration=.75)
