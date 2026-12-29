"""Check the transmitter classes and prediction confidence of existing relays
against the original MaleCNS v1 annotations. This report never changes the graph.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import pyarrow as pa
from pyarrow import ipc, compute as pc

root = Path(__file__).resolve().parents[1]
path = root / 'doomfly/connectome_data/malecns_v1/neurotransmitters.feather'
net = json.loads((root/'thirst_circuit/court_inputs.json').read_bytes())
src = json.loads((root/'thirst_circuit/court_recurrent.json').read_bytes())
expected = ['unclear', 'acetylcholine', 'gaba', 'glutamate', 'dopamine', 'serotonin', 'octopamine']
units = {net['cells'][str(i)][0]:(expected[t],net['cells'][str(i)][1])
         for i,t in zip(src['owners'],src['transmitters'],strict=True)}
assert len(units) == len(src['owners'])
seen = set()
d = dict(source=str(path.relative_to(root)),sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
         n=len(units),counts=dict(sorted(Counter(z[0] for z in units.values()).items())),unassigned=[])
with pa.OSFile(str(path),'rb') as handle:
    table = ipc.open_file(handle)
    use = pa.array(list(units))
    for index in range(table.num_record_batches):
        batch = table.get_batch(index)
        for val in batch.filter(pc.is_in(batch.column('body'),value_set=use)).to_pylist():
            i = val['body']
            nt, cell = units[i]
            assert i not in seen and nt == val['consensus_nt']
            seen.add(i)
            if nt not in ('gaba','acetylcholine','glutamate'):
                d['unassigned'].append(dict(body=i,name=cell,consensus=nt,measured=val['ground_truth'],
                    automatic=val['predicted_nt'],confidence=val['predicted_nt_confidence'],typePrediction=val['celltype_predicted_nt']))
assert seen == units.keys()
d['unassigned'].sort(key=lambda q:q['body'])
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--check',action='store_true')
dest = root/'audit/relay_transmitters.json'
if p.parse_args().check:
    assert json.loads(dest.read_bytes()) == d
else:
    dest.write_text(json.dumps(d,indent=2,allow_nan=False)+'\n')
print(d['counts'],len(d['unassigned']))
