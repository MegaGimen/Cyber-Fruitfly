"""Two independent CPU demonstrations and their matched interventions."""
from walk import gait_run
from neuroflight import runflight
from validate_motion import metrics
import numpy as np
if __name__=='__main__':
    x=gait_run('motor',save='demo_walk')
    y=gait_run('motor',interrupt=True,save='demo_stop')
    np.testing.assert_array_equal(x[0][:300],y[0][:300])
    for k in ('demo_walk','demo_stop'):
        print(k,metrics(k))
    for key,kwargs in [('air',{}),('no_wings',{'cut':'wings'})]:
        runflight('demo_'+key,600,mode='power',**kwargs)
        print(key,metrics('demo_'+key))
    assert metrics('demo_walk')['pass_walk'] and not metrics('demo_stop')['pass_walk']
    assert metrics('demo_air')['pass_flight'] and not metrics('demo_no_wings')['pass_flight']
