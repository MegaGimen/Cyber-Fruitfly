from full import *
for bias in [8,20,40,80,160]:
    for odor in range(2):
        print(bias,run('ORN',odor,0,bias=bias),flush=True)
