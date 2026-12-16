"""Frozen gains on mirrored independent trajectories and pathway interventions."""
from pursuit import *
import sys
groups={'fixed':['','blind','019','025','relay','shuffle','mirror','raw'],
        'random':['','blind','shuffle','raw']}
def run(part):
    cases=[('reverse',0),('veer',0)] if part=='fixed' else [(f'free{i}',s) for i,s in enumerate([0,137,71,19,202,606])]
    with (OUT/(part+'.jsonl')).open('w') as f:
        for case,seed in cases:
            for cut in groups[part]:
                for side in (1,-1):
                    opts=dict(flip=False) if cut=='raw' else dict(cut=cut)
                    label=f'{case}_{side}_{cut or "intact"}'
                    r=test(case=case,side=side,seed=seed,ms=2000,label=label,**opts)
                    r.update(condition=cut or 'intact',label=label)
                    print(json.dumps(r),file=f,flush=True)
                    print(label,r['error'],r['frontal'],r['mean_cm'],r['min_up'],flush=True)
if __name__=='__main__':run(sys.argv[1])
