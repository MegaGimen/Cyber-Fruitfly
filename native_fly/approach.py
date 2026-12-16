from flight_pursuit import DEST,test,json
with (DEST/'approach.jsonl').open('w') as f:
    for seed,novel in [(42,False),(606,True)]:
        for side in (1,-1):
            for cut in (['','blind'] if novel else ['']):
                print(json.dumps(test(side,seed,cut,True,novel)),file=f,flush=True)
