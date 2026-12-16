"""Full MaleCNS control. Clamp only approximated LC10a visual activity in this assay."""
from pursuit import *
from sim import CNS

class Full:
    def __init__(self,cut='',gain=1,flip='atlas',amp=50,bias=0):
        self.eye=Pursuit(gain=0,flip=flip)
        self.ids=np.load(OUT/'visual.npz')['idx']
        self.b=CNS()
        self.drive=np.zeros(self.b.n,'f4')
        self.gain=gain
        self.amp=amp
        self.bias=bias
        self.v=np.zeros(8)
        self.cut=cut
        if cut=='relay':
            for i in self.ids[-8:-4]:
                self.b.weight[self.b.ptr[i]:self.b.ptr[i+1]]=0
    def update(self,pixels):
        self.eye.update(pixels)
        self.drive[self.ids[:-8]]=self.amp*self.eye.lc if self.cut!='blind' else 0
        self.drive[self.ids[-4:]]=self.bias
        z=self.b.step(self.drive)
        self.z=z[self.ids]
        self.v+=(500*self.z[-8:]-self.v)*(1-math.exp(-DT/.025))
        return self.gain*(self.v[-2]-self.v[-1])
def screen(amp,bias):
    b=Full(amp=amp,bias=bias)
    eye=Eye()
    for angle in [0,25,-25,65,-65,12,-12,0]:
        responses=[]
        for k in range(100):
            pix=(abs(np.degrees(eye.angle)-angle-4*math.sin(k*.08))<7).astype(float) if angle else np.zeros(360)
            b.update(pix)
            responses.append(b.z)
        q=np.sum(responses[10:],0)
        print(amp,bias,angle,int(q[:-8].sum()),*q[-8:],flush=True)
if __name__=='__main__':
    for amp,bias in [(50,0),(50,10),(100,12)]:screen(amp,bias)
