from walk import *
for k,params in [('base',{}),('cut',dict(cut=True)),('idle',dict(drive=0)),('low',dict(drive=250)),('test',dict(seed=137)),('test2',dict(seed=71)),('s19',dict(seed=19)),('s202',dict(seed=202))]:
    gait_run('motor',save='motor_'+k,**params)
for seed in [0,137,71,19,202]:
    y,ref=trial(350,seed)
    _,fine=trial(350,seed,dt=.25)
    _,cut=trial(350,seed,cut=True)
    print('convergence',seed,ref,fine,cut)
