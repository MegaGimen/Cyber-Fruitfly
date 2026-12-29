"""Recover only between-cell feedback inside the existing local relay set.
Read MaleCNS v1 CSR rows for the specified cells. Exclude previously assigned
edges to the shared PLP092 cell. All signs are applied by the consumer.
"""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'thirst_circuit'
GRAPH = ROOT / 'native_fly/graph'


def packed(items, fmt):
    raw = np.asarray(items, dtype=fmt)
    assert np.array_equal(raw, items)
    return dict(bytes=raw.nbytes, data=base64.b64encode(raw.tobytes()).decode())


def extract():
    net = json.loads((DATA/'court_inputs.json').read_text())
    pair = json.loads((DATA/'plp_pair.json').read_text())
    owners = net['groups']['middle']
    local = {key: j for j, key in enumerate(owners)}
    assert len(owners) == len(local)
    assert 'middle>middle' not in net['edges']
    preassigned = {(i, pair['owner'][1]): n for i, dst, n, *r in pair['projections']['middle'] if dst == 1}
    assert owners[pair['owner'][1]] == pair['sites'][1][0]
    original_count = sum(preassigned.values())
    row, post, counts = [np.load(GRAPH/(k + '.npy'), mmap_mode='r') for k in ('ptr', 'post', 'counts')]
    signs = np.fromfile(ROOT/'fly-brain/public/data/ntsign.bin', dtype='<f4')
    with (ROOT/'fly-brain/public/data/neurons.bin').open('rb') as f:
        size = int.from_bytes(f.read(4), 'little')
        assert size == len(signs)
        f.seek(8 + size * 30)
        nt = f.read(size)
        assert len(nt) == size
    # Maintain file order within each presynaptic row.
    offsets, columns, weights, existing = [0], [], [], 0
    for j, global_id in enumerate(owners):
        assert float(signs[global_id]) == net['cells'][str(global_id)][3]
        begin, stop = map(int,row[global_id:global_id+2])
        used = set()
        for dst, count in zip(post[begin:stop].tolist(), counts[begin:stop].tolist()):
            if dst not in local or dst == global_id:
                continue
            k = local[dst]
            assert k not in used and count > 0
            used.add(k)
            if (j,k) in preassigned:
                assert preassigned.pop((j,k)) == count
                existing += 1
                continue
            assert k != pair['owner'][1]
            columns.append(k)
            weights.append(count)
        offsets.append(len(columns))
    assert not preassigned
    return dict(specimen=net['specimen'], owners=owners, transmitters=[nt[i] for i in owners],
                omitted=[existing, original_count],
                sources={k:hashlib.sha256((DATA/k).read_bytes()).hexdigest() for k in ('court_inputs.json','plp_pair.json')},
                pairs=len(columns), contacts=sum(weights), offsets=packed(offsets, '<u4'),
                columns=packed(columns,'<u2'), weights=packed(weights,'<u2'))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    result = extract()
    target = DATA/'court_recurrent.json'
    if args.check:
        assert result == json.loads(target.read_bytes())
    else:
        target.write_text(json.dumps(result, separators=(',',':'))+'\n')
    print(len(result['owners']),result['pairs'],result['contacts'],result['omitted'])
