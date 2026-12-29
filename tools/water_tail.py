"""Recover receptor time scales from Lau et al. 2017, Supplementary Fig. 3.
Forward validation has no access to the simulator, any trajectory or seed.
The grid spans 1/8 bin to 8x the series duration. Non-negative fits solve
linear normal equations including every lower-dimensional face. No neural
weights or behaviour labels are fitted.
"""
from pathlib import Path
from itertools import combinations
import argparse,json,hashlib
import numpy as np
root=Path(__file__).resolve().parents[1]
raw=(root/'dew/bins.json').read_bytes()
measured=json.loads(raw)
bin_s=measured['binMs']/1000
y=np.asarray(measured['corrected'])
n=len(y)
assert n==10
span=n*bin_s
edges=np.arange(n+1)*bin_s
tau=np.geomspace(bin_s/8,8*span,96)
exponent=np.linspace(1/16,2,96)
# The recorded frequencies are bin means, not point samples.
decay=(np.exp(-edges[:-1,None]/tau)-np.exp(-edges[1:,None]/tau))*tau/bin_s
powers=np.stack([(np.log((edges[1:,None]+s)/(edges[:-1,None]+s))/bin_s if p==1
  else ((edges[1:,None]+s)**(1-p)-(edges[:-1,None]+s)**(1-p))/((1-p)*bin_s))
  for p in exponent for s in [tau]])
powers=powers.transpose(0,2,1).reshape(-1,n)
pair=np.array(list(combinations(range(len(tau)),2)))
single=decay.T[:,:,None]
two=np.stack([decay[:,pair[:,j]].T for j in range(2)],axis=-1)
def floor(M):return np.concatenate((M,np.ones_like(M[:,:,:1])),axis=2)
models={'hold':None,'relax':floor(single),'two':two,'residual':floor(two),'power':powers[:,:,None]}

def fit(name,k):
    if name=='hold':
        return dict(floor=float(y[k-1]),terms=[]),np.full(n,y[k-1])
    M=models[name]
    error=np.inf
    terms=range(M.shape[2])
    for size in range(1,M.shape[2]+1):
        for active in combinations(terms,size):
            z=M[:,:k,:][:,:,list(active)]
            v=z.transpose(0,2,1)
            rhs=v@y[:k,None]
            coeff=np.linalg.solve(v@z,rhs)[:,:,0]
            output=(z@coeff[:,:,None])[:,:,0]
            err=np.sum((output-y[None,:k])**2,axis=1)
            err[np.any(coeff<0,axis=1)]=np.inf
            best=int(np.argmin(err))
            if err[best]<error:
                index=best;error=err[best];weights=np.zeros(M.shape[2])
                weights[list(active)]=coeff[best]
    predicted=M[index]@weights
    if name=='power':
        h,j=divmod(index,len(tau))
        model=dict(floor=0,terms=[dict(A=weights[0],shift=tau[j],p=exponent[h])])
    else:
        slots=[index] if name=='relax'else pair[index]
        model=dict(floor=weights[-1] if len(weights)>len(slots)else 0,
          terms=[dict(A=weights[i],tau=tau[z])for i,z in enumerate(slots)if weights[i]>0])
    return model,predicted

def at(model,t):
    return model['floor']+sum(u['A']*(np.exp(-t/u['tau']) if 'tau'in u else (t+u['shift'])**(-u['p'])) for u in model['terms'])

def report():
    result=dict(article='https://doi.org/10.1038/s41598-017-16849-6',
        source='https://pmc-oa-opendata.s3.amazonaws.com/PMC5711950.1/41598_2017_16849_MOESM1_ESM.pdf#page=6',
        sha256=hashlib.sha256(raw).hexdigest(),binSeconds=bin_s,observationsHz=y.tolist(),endSeconds=span,
        samplesSeconds=[2,3,4,5,10,20,60,120,300],models={})
    for name in models:
        runs=[]
        for k in range(5,n):
            m,v=fit(name,k)
            runs.append(dict(prefix=k,estimateHz=v[k:].tolist(),mae=float(np.mean(abs(v[k:]-y[k:])))))
        m,v=fit(name,n)
        obj=dict(model=m,folds=runs,score=float(np.mean([r['mae'] for r in runs])),
            predictedBinsHz=v.tolist(),heldOutBins=list(range(5,n)))
        obj['continuationHz']=[y[-1]*at(m,t)/at(m,span)for t in result['samplesSeconds']]
        result['models'][name]=obj
    result['chosen']=min(models,key=lambda k:result['models'][k]['score'])
    result['scope']='No observation beyond 2 s. Normalized to the measured end bin for continuity. Each training fold predicts only later time bins.'
    return result
def rounded(x):
    if isinstance(x,(float,np.floating)):return float(f'{x:.10g}')
    if isinstance(x,list):return [rounded(q) for q in x]
    if isinstance(x,dict):return {k:rounded(y) for k,y in x.items()}
    return x
if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('--check',action='store_true')
    d=rounded(report())
    out=root/'thirst_circuit/water_tail.json'
    text=json.dumps(d,indent=2,allow_nan=False)+'\n'
    if arg.parse_args().check:assert text==out.read_text()
    else:out.write_text(text)
    for name,r in d['models'].items():
        print(name,round(r['score'],5),[round(x,4)for x in r['continuationHz']],r['model'])
    print('chosen',d['chosen'])
