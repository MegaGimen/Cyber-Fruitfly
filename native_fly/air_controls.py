"""Preserve visual acceleration but turn off wing asymmetry, or adjust approach by retinal size."""
from flight_pursuit import *
class Near(Pilot):
    def sense(self,d,t):
        cmd=super().sense(d,t)
        size=max(self.brain.base)
        # Slow the approach for large dark images, using only adapted visual activity.
        self.pitch+=.12*(-.048*min(1.,self.brain.v[:2].sum()/.028)*max(0.,1-max(0.,size-.4)) - self.pitch)
        return cmd
if __name__=='__main__':
    with (DEST/'controls.jsonl').open('w') as f:
        for version in ['symmetric','brake']:
            for side in [1,-1]:
                tag=f'flight_606_{side}_'+version
                p=Pilot(side,gain=0,approach=True,novel=True) if version=='symmetric' else Near(side,gain=.2,novel=True)
                q,up,contact=runflight(tag,ms=1000,seed=606,mode='power',pilot=p)
                t,yaw,err,u,tx,ty,x,y,z,vertical=np.array(p.history).T
                mask=t>=.2
                np.savez_compressed(DEST/(tag+'.npz'),pose=q,history=p.history,contact=contact)
                r=dict(label=version,side=side,mae_deg=float(np.degrees(abs(err[mask])).mean()),gap_mm=float(np.hypot(tx-x,ty-y)[mask].mean()*10),end_mm=float(np.hypot(tx[-1]-x[-1],ty[-1]-y[-1])*10),air=bool(not contact[mask].any()),upright=bool(up.min()>.4))
                print(json.dumps(r),file=f,flush=True)
