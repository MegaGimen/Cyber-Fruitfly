"""Only wing motor pool + tarsal permission, no descending-neuron readout in the actuator."""
from neuroflight import runflight
for tag,k in [('base',{}),('test',dict(seed=137)),('test2',dict(seed=71)),('s19',dict(seed=19)),('s202',dict(seed=202)),('idle',dict(stim=False)),('noair',dict(air=False)),('gapcut',dict(cut='gap')),('attitude',dict(cut='attitude')),('legs',dict(cut='legs')),('wingcut',dict(cut='wings')),('cut',dict(cut='synapses')),('novel',dict(seed=606))]:
    runflight('power_'+tag,ms=600,mode='power',**k)
