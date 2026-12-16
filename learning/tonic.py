from full import *
b.weight*=.32
naive[:]*=.32
for tonic in [7,9,12]:
    for o in [0,1]:
        for sign in [0,-1,1]:
            print(tonic,run('ORN',o,sign,tonic=tonic),flush=True)
