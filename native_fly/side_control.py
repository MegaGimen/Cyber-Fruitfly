"""Permute LC10a input labels within hemisphere, conserving laterality and input strengths."""
from pursuit import *
if __name__=='__main__':
    s=np.load(OUT/'visual.npz')['side'][:-8]
    rng=np.random.default_rng(119)
    perm=np.arange(len(s))
    for i in [1,2]:perm[s==i]=rng.permutation(perm[s==i])
    with open(OUT/'within.jsonl','w') as f:
        for i,seed in enumerate([0,137,71,19,202,606]):
            for side in (1,-1):
                model=Pursuit(gain=40,flip='atlas')
                model.visual=model.visual[:,perm]
                r=test('free'+str(i),side,seed=seed,ms=2000,model=model)
                print(json.dumps(r),file=f,flush=True)
