"""Diagnostic only: can a subthreshold signal steer? This bypasses spike generation."""
from pursuit_lif import *
class Voltage(Full):
    def __init__(self,**kwargs):
        super().__init__(**kwargs)
        self.diff=0.
    def update(self,pixels):
        super().update(pixels)
        l,r=self.b.v[self.ids[-2:]]
        self.diff+=(l-r-self.diff)*(1-math.exp(-DT/.025))
        return self.diff*self.gain
if __name__=='__main__':
    with open(OUT/'voltage.jsonl','w') as f:
        for amp in [50,90]:
            for side in (1,-1):
                label=f'voltage_{amp}_{side}'
                r=test('reverse',side,ms=2000,model=Voltage(amp=amp,gain=.2),label=label,gain=.2)
                r.update(amp=amp,label=label)
                print(json.dumps(r),file=f,flush=True)
                print(r,flush=True)
