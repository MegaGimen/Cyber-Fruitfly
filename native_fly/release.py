from neuroflight import *
for k,params in [('base',{}),('test',dict(seed=137)),('test2',dict(seed=71)),('noair',dict(air=False)),('legs',dict(cut='legs')),('wingcut',dict(cut='wings')),('cut',dict(cut='synapses')),('idle',dict(stim=False)),('s19',dict(seed=19)),('s202',dict(seed=202))]:
    runflight('release_'+k,ms=600,mode='release',**params)
