from walk import *
q,u,l,up,y,r=gait_run('motor',interrupt=True,save='motor_interrupt')
base=np.load(OUT/'motor_base.npz')
np.testing.assert_array_equal(q[:300],base['qpos'][:300])
for name,x in [('intact',base['qpos']),('interrupt',q)]:
    print(name,'net xy mm in final 300ms',np.linalg.norm(x[-1,:2]-x[449,:2])*10)
gait_run('motor',seed=606,save='motor_novel')
