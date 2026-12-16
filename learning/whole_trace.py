"""Measure all ten KC ensembles in the reduced-gain full brain. Do not modify stimulus labels."""
from full import *
b.weight*=.32;naive[:]*=.32
stim['profile']=[[max(x or 0,0) for x in o] for o in g['odor'].values()]
traces=[]
for odor in range(len(stim['profile'])):
    r=run('ORN',odor,0)
    traces.append(run.last[indexes['kc']].tolist())
    print(r,flush=True)
(d/'kc_counts.json').write_text(json.dumps(traces))
