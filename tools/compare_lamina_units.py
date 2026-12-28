"""Check luminance conventions against Pang et al., figures 3 and 6.

The four variants are photometry controls on published photoreceptor
stimuli, never chamber actions. No behavioural trace enters the comparison.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import numpy as np
from scipy.io import loadmat

base=Path(__file__).resolve().parents[1]
reference=json.loads((base/'results/unified/optic/lamina.json').read_bytes())
variants=['difference','doubleDifference','weber','fixedGray']


def drive(name, levels, dt):
    # Fixed gray refers to half the display's linear intensity. The other
    # three arms use the motion channel's existing 120-ms mean.
    background=0.5
    out=[]
    for level in levels:
        if name=='difference':v=level-background
        if name=='doubleDifference':v=2*(level-background)
        if name=='weber':v=min(1,max(-1,(level-background)/max(1e-12,background)))
        if name=='fixedGray':v=2*level-1
        out.append(v)
        background=level-(level-background)*np.exp(-dt/.12)
    return np.array(out)


def voltage(stim,tau,c):
    # Pinned time constants and response scales in the existing reference.
    v=0.;y=0.;out=[]
    for u in stim:
        x=u*c['bright' if u>0 else 'dark']
        v,y=(v-tau/c['tauV']*(v+c['w']*y+x),
             y+tau/c['tauY']*(-y+v*(1-c['g'] if v>0 else c['g'])))
        out.append(v)
    return np.array(out)


def squared(x,y):
    return float(np.corrcoef(x,y)[0,1]**2)


def compare(directory):
    def load(key):
        p=directory/key
        assert sha256(p.read_bytes()).hexdigest()==reference['hashes'][key]
        return loadmat(p,simplify_cells=True)
    info={'source':reference['source'],'flash':{},'natural':{}}
    for k in ['L1','L2']:
        c=reference['cells'][k]
        r=load(k+'_highLum.mat')
        target=-r['meanResp']
        dt=float(r['t'][1]-r['t'][0])
        gain=np.mean(c['reporterGains'][:2])
        offset=c['reporterGains'][2]
        info['flash'][k]={}
        for arm in variants:
            scores=[]
            for polarity in [0,1]:
                i=np.full(63,.5);i[2:5]=polarity
                model=voltage(drive(arm,i,dt),dt,c)*gain+offset
                x=target[polarity]
                scores.append(float(1-((x-model)**2).sum()/((x-x.mean())**2).sum()))
            info['flash'][k][arm]=scores
        assert np.allclose(info['flash'][k]['fixedGray'],c['highR2'],atol=1e-6)
    q=load('L2_2s_natstim_corrected_fixedtiming.mat')
    raw=load('L2_2s_natstim.fig')['hgS_070000']['children'][1]['children'][0]['properties']
    t=q['t_fixed']
    dt=t[1]-t[0]
    stimulus=np.interp(t,raw['XData'],raw['YData'])
    response=-q['meanResp_fixed']
    cells=-q['indivResp_fixed']
    info['naturalSamples']=int(len(stimulus))
    info['recordings']=int(len(cells))
    for arm in variants:
        signal=drive(arm,stimulus,dt)
        v=voltage(signal,dt,reference['cells']['L2'])
        info['natural'][arm]={}
        for lag in (6,5):
            def score(trace):return squared(v[:-lag],trace[lag:])
            info['natural'][arm][str(lag)]={'meanR2':score(response),'medianCellR2':float(np.median([score(x) for x in cells]))}
    assert abs(info['natural']['fixedGray']['6']['meanR2']-reference['natural']['samples']['6']['feedback']['r2'])<1e-6
    return info


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    data=compare(args.folder)
    dst=base/'audit/lamina_units.json'
    text=json.dumps(data,indent=2,allow_nan=False)+'\n'
    if args.check:
        if dst.read_text()!=text:raise SystemExit('Photometry comparison changed')
    else:dst.write_text(text)
    for arm in variants:
        print(arm,*(np.round(data['flash'][k][arm],4)for k in ['L1','L2']),
              round(data['natural'][arm]['6']['meanR2'],4),round(data['natural'][arm]['6']['medianCellR2'],4))
