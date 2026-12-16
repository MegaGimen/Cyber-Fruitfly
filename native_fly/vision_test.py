from sim import run,np,ROOT
for bias in [0.,9.]:
    pair=[]
    for scene in ('light','dim'):
        name=f'vision_{scene}_{int(bias)}'
        run(scene,400,seed=73,lamina=bias,label=name)
        pair.append(np.load(ROOT/'results/closed'/(name+'.npz')))
    a,b=pair
    np.testing.assert_array_equal(a['totals'][:50],b['totals'][:50])
    print('100-300 ms',a['groups'],a['totals'][50:150].sum(0),b['totals'][50:150].sum(0))
    print('different motor spikes',np.count_nonzero(a['motor_spikes']!=b['motor_spikes']))
