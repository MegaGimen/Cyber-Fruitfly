from cord import OUT,np
import json
from walk import TRIPOD
def metrics(name):
    a=np.load(OUT/(name+'.npz'))
    q=a['qpos']
    assert np.isfinite(q).all() and np.max(abs(np.linalg.norm(q[:,3:7],axis=1)-1))<1e-5
    if 'load' in a:
        load=a['load'][100:]
        frac=load@TRIPOD/(load.sum(1)+1e-8)
        # Require each alternating bout to dominate in a 10 ms moving average.
        avg=np.convolve(frac,np.ones(5)/5,'valid')
        signs=np.sign(avg[abs(avg)>.35])
        alt=int(np.count_nonzero(np.diff(signs)))
        duty=(load>.001).mean(0)
        dx=10*(q[-1,0]-q[100,0])
        end=np.sign(avg[-140:]); end=end[abs(avg[-140:])>.35]
        late=int(np.count_nonzero(np.diff(end)))
        ok=dx>5 and np.min(a['up'])>.8 and alt>=10 and late>=3 and np.all((duty>.1)&(duty<.9))
        return dict(pass_walk=bool(ok),forward_mm=round(float(dx),3),alternations=alt,late_alternations=late,min_up=round(float(a['up'].min()),3),stance=duty.round(3).tolist())
    last=np.flatnonzero(a['contact'])
    tail=int(len(q)-last[-1]-1)*2 if len(last) else 2*len(q)
    ok=tail>=400 and a['up'].min()>.4 and a['winghits']==0 and q[-1,2]>.3
    return dict(pass_flight=bool(ok),tail_ms=tail,z_mm=round(float(10*q[-1,2]),3),min_up=round(float(a['up'].min()),3),wing_contact_events=int(a['winghits']))
if __name__=='__main__':
    report={}
    for path in sorted(OUT.glob('*.npz')):
        if path.stem.startswith(('walk_','motor_','fore_','release_','f_','power_','flight_')):
            report[path.stem]=metrics(path.stem)
    (OUT/'audit.json').write_text(json.dumps(report,indent=2))
    for k,v in report.items():
        if k.startswith(('motor','power')):print(k,v)
