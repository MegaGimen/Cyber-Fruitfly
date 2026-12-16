from pursuit_lif import Full, test, OUT,json
if __name__=='__main__':
    with open(OUT/'full.jsonl','w') as log:
        for amp,bias in [(50,0),(100,12)]:
            for side in (1,-1):
                label=f'full_{amp}_{side}'
                model=Full(amp=amp,bias=bias,gain=.025)
                results=test('reverse',side,ms=2000,model=model,label=label,gain=.025)
                results.update(amp=amp,bias=bias,label=label)
                print(json.dumps(results),file=log,flush=True)
                print(results,flush=True)
