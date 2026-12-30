"""Compare the three replayed panels with the committed reports and check independent controls."""
import hashlib,json
from pathlib import Path
base=Path(__file__).parent
def read(name):
    return json.loads((base/(name+'.json')).read_text())
for name,ref,script in [('landing','landing_reflight','landing_reflight_summary'),('pool','pool_causal','pool_causal_audit'),('ifm','ifm_diagnosis','ifm_diagnosis')]:
    actual=read(name)
    expected=json.loads(Path(f'results/audit/phase15cb_{ref}.json').read_text())
    for key in ('generatedAt','gitHead','dirtyTrackedFiles','node'):
        actual.pop(key)
        expected.pop(key)
    assert actual==expected,name
    print(name,'matches')
for name in ('review','timing'):
    assert read(name)['harness']==hashlib.sha256((base/(name+'.mjs')).read_bytes()).hexdigest()
r=read('review')
for key in ['currentKeep','currentSwap','oldKeep','oldSwap']:
    t=r[key]
    assert abs(t['waterDrawNL']-t['waterNL'])<1e-8
    print(key, t['waterNL'])
for model in ('current','old'):
    keep,swap=[r[model+n] for n in ('Keep','Swap')]
    for k in ('x','y','yaw'):
        assert keep['start'][k]==swap['start'][k]
    assert keep['firstFootMs']==swap['firstFootMs']
print('max continuous angular range in turns',r['seed319421']['peakContinuousTurns'])
print('lip contact transitions', {k:v['events'] for k,v in read('timing')['results'].items()})
