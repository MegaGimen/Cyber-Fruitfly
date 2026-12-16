from full import *
start=naive.copy()
for scale in [1,.7,.5,.4,.32,.25,.2,.15,.12,.1,.08,.06]:
    b.weight*=scale/(getattr(run,'scale',1.))
    run.scale=scale
    naive[:]=start*scale
    out=[]
    for i in [0,1]:
        r=run('ORN',i,0)
        out.append([r['activeKC'],run.last[indexes['kc']].sum(),r['mbon'],run.last[indexes['apl']].sum()])
    print(scale,out,flush=True)
