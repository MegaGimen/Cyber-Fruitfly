from aero import *
def launch(jump=1.,delay=.008,ms=250,air=True,amp=1.05):
    a=Air(air,True);m,d=a.m,a.d
    his=[];strike=0
    legs=[m.actuator(k+'_T2_'+s).id for s in ['left','right'] for k in ['femur','tibia']]
    for j in range(ms*20):
        t=j*.00005
        if j%10==0:
            u=feedback(a,amp,.93)
            d.ctrl[legs]=np.tile([1.4,.65],2)*jump*max(0,min((t-.02)/.004,1,(.04-t)/.01))
        if t<.02+delay:mj.mj_step(m,d)
        else:a.step(*u)
        if j%5==0:
            for c in d.contact:
                if c.geom1==0 and 'wing' in m.geom(c.geom2).name:strike+=1
        if j%100==99:his.append([*d.qpos[:3],*d.body('thorax').xmat[6:9]])
    return np.array(his),strike
if __name__=='__main__':
    for j in [0,.4,.7,1.]:
        for delay in [.005,.01,.016]:
            h,n=launch(j,delay)
            print(j,delay,'wing hit',n,'min up',h[:,5].min().round(2),'end',h[-1].round(2))
