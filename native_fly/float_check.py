from neuroflight import *
q,up,cont=runflight('power_vacuum',mode='power',cut='vacuum',ms=410)
orig=np.load(OUT/'power_base.npz')
np.testing.assert_array_equal(q[:150],orig['qpos'][:150])
for t in (300,320,340,350):
    idx=t//2-1
    print(t,'ms height mm',orig['qpos'][idx,2]*10,q[idx,2]*10,'vacuum contacts',cont[idx])
runflight('power_extended',mode='power',ms=1600)
