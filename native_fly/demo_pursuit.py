"""Reproduce the branch test and verify identical histories before the target turns."""
from pursuit import test, OUT, np
if __name__=='__main__':
    for side in (1,-1):
        for cut in ('','relay'):
            print(test('veer',side,cut,ms=2000,label=f'demo_{side}_{cut}'))
    for cut in ('','relay'):
        a,b=(np.load(OUT/f'demo_{i}_{cut}.npz') for i in (1,-1))
        np.testing.assert_array_equal(a['turn'][:201],b['turn'][:201])
        np.testing.assert_array_equal(a['qpos'][:201],b['qpos'][:201])
        if cut:
            np.testing.assert_array_equal(a['qpos'],b['qpos'])
            assert not a['turn'].any()
        else:
            for begin,direction in [(500,1),(900,-1)]:
                assert direction*a['yaw'][begin:begin+100].mean()>0
                assert direction*b['yaw'][begin:begin+100].mean()<0
    print('Branch controls passed')
