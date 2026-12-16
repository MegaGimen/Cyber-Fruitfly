from sightflight import Pilot,np,ROOT
from neuroflight import runflight
import json
DEST=ROOT/'results/ecology'
def test(side,seed,cut,approach=False,novel=False):
    tag=f'flight_{seed}_{side}_{cut or "intact"}'
    if approach:tag+='_'+('novel' if novel else 'approach')
    p=Pilot(side,cut,gain=.2,approach=approach,novel=novel)
    q,up,contact=runflight(tag,ms=1000,seed=seed,mode='power',pilot=p)
    t,yaw,err,u,tx,ty,x,y,z,vertical=np.array(p.history).T
    mask=t>=.2
    np.savez_compressed(DEST/(tag+'.npz'),pose=q,history=p.history,contact=contact)
    return dict(approach=approach,novel=novel,end_mm=float(np.hypot(tx[-1]-x[-1],ty[-1]-y[-1])*10),seed=seed,side=side,cut=cut,mae_deg=float(np.degrees(abs(err[mask])).mean()),front=float((abs(err[mask])<np.pi/6).mean()),gap_mm=float(np.hypot(tx-x,ty-y)[mask].mean()*10),air=bool(not contact[mask].any()),upright=bool(up.min()>.4))
if __name__=='__main__':
    with (DEST/'flight.jsonl').open('w') as f:
        for seed in [42,137]:
            for side in (1,-1):
                for cut in ['','blind']:
                    r=test(side,seed,cut)
                    print(json.dumps(r),file=f,flush=True)
