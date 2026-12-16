from neuroflight import *
for mode in ['motor','gap']:
    for name,opts in [('base',{}),('nostim',dict(stim=False)),('noair',dict(air=False)),('cut',dict(cut='synapses')),('wingcut',dict(cut='wings')),('test',dict(seed=137)),('test2',dict(seed=71))]:
        runflight('f_'+mode+'_'+name,ms=600,mode=mode,**opts)
