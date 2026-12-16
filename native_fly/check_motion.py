from sim import run,ROOT,np,world,mj
m,d=world()
for cut in ('wings','legs'):
    run('light',2000,seed=137,cut=cut,label='long_'+cut)
for name in ('long','long_wings','long_legs'):
    a=np.load(ROOT/'results'/'closed'/(name+'.npz'))
    touch=[]
    for q in a['qpos']:
        d.qpos[:]=q
        mj.mj_forward(m,d)
        floor=m.geom('floor').id
        contacts={m.geom(c.geom1 if c.geom2==floor else c.geom2).name for c in d.contact
                  if floor in (c.geom1,c.geom2) and c.dist<=0}
        touch.append([f'tarsal_claw_T{i}_{s}_collision' in contacts for i in range(1,4) for s in ('left','right')])
    touch=np.asarray(touch)
    print(name,'claw contact fraction',touch.mean(0),'touchdowns',np.sum(touch[1:]&~touch[:-1],axis=0))
