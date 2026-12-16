"""Matched interventions. Save all runs before evaluating pathway dependence."""
import numpy as np
from sim import run, ROOT
out=ROOT/'results'/'closed'
for scene,cut in [('sugar','none'),('sugar','synapses'),('sugar','motor'),('silent','none'),
                  ('light','none'),('sugar','feedback'),('loom','none'),('body','none'),('odor','none')]:
    run(scene,600,cut)
run('light',2000,seed=137,label='long')
def load(name):
    with np.load(out/(name+'.npz')) as x:
        return dict(x)
s,cut,motor,quiet,light,feedback,loom=[load(k) for k in (
    'sugar_none','sugar_synapses','sugar_motor','silent_none','light_none','sugar_feedback','loom_none')]
def col(a,k):
    return a['totals'][:,list(a['groups']).index(k)]
assert col(cut,'sweet').sum()>0 and not col(cut,'motor').any()
assert not quiet['totals'].any() and not quiet['ctrl'].any()
assert col(motor,'motor').sum()>0 and not motor['ctrl'].any()
for x in (cut,motor):
    np.testing.assert_array_equal(x['qpos'],quiet['qpos'])
assert not np.array_equal(s['qpos'],quiet['qpos'])
assert not np.array_equal(s['sensory_drive'],motor['sensory_drive'])
assert not np.array_equal(s['motor_spikes'],feedback['motor_spikes'])
for other in [light,loom]:
    for key in ('qpos','totals','ctrl','sensory_drive'):
        np.testing.assert_array_equal(s[key][:50],other[key][:50])
assert not np.array_equal(col(loom,'retina'),col(light,'retina'))
print('matched controls passed; MN9 during sugar vs light',*[col(x,'MN9')[50:150].sum() for x in (s,light)])
