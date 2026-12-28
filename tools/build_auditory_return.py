"""BANC 888. Audit returns among existing female auditory/receptivity
neurons with a bounded Arrow stream. IDs remain decimal strings in JS.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import sys

import pyarrow as pa
from pyarrow import compute as pc, ipc

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'reproduction'))
from banc_data import files, folder, verify


def load(file):
    return json.loads((ROOT / file).read_text())


def stream(path, ids):
    with pa.OSFile(str(path), 'rb') as f:
        cols = ['pre', 'post', 'count']
        header = ipc.open_file(f).schema
        options = ipc.IpcReadOptions(use_threads=False,
                                     included_fields=sorted(header.get_field_index(k) for k in cols))
        table = ipc.open_file(f, options=options)
        keep = pa.array(sorted(ids), type=header.field('post').type)
        for k in range(table.num_record_batches):
            block = table.get_batch(k).select(cols)
            mask = pc.is_in(block.column(1), value_set=keep)
            if pc.any(mask).as_py():
                yield from zip(*(v.to_pylist() for v in block.filter(mask).columns))


def extract():
    net = load('thirst_circuit/auditory.json')
    previous = load('reproduction/banc.json')
    groups = net['groups']
    address = {ident: (key, j) for key, values in groups.items() for j, ident in enumerate(values)}
    assert len(address) == sum(map(len, groups.values())) == len(net['cells'])
    for k in set(groups) & set(previous['groups']):
        assert groups[k] == previous['groups'][k]
    name, generation, size, checksum = files[2]
    path = folder / name
    assert net['provenance'][name] == [generation, size, checksum]
    if not verify(path, size, checksum):
        raise ValueError('Wrong release ' + name)
    missing = defaultdict(list)
    found = Counter()
    verified = Counter()
    inbound = Counter()
    masked = set(['vpo', 'reject'])
    for i, j, contacts in stream(path, address):
        pre, post = str(i), str(j)
        if pre == post:
            continue
        inbound[post] += contacts
        if pre not in address:
            continue
        src, k = address[pre]
        dst, m = address[post]
        if dst.startswith('JO-'):
            continue
        edge = src + '>' + dst
        if edge == 'pC1>pC1':
            edges = previous['edges']
        else:
            edges = net['edges']
        if edge in edges:
            verified[edge, m, k, contacts] += 1
        else:
            assert src in masked or dst == 'pC1', edge
            missing[edge].extend([m, k, contacts])
            found[edge] += contacts
    for key, row in {**net['edges'], 'pC1>pC1': previous['edges']['pC1>pC1']}.items():
        for m, k, n in zip(row[::3], row[1::3], row[2::3]):
            assert verified.pop((key, m, k, n)) == 1
    assert not verified
    assert all(inbound[i] > 0 for i in groups['pC1'])
    print('contacts', dict(sorted(found.items())), flush=True)
    print('pC1 incoming', [inbound[i] for i in groups['pC1']], flush=True)
    for key, row in sorted(missing.items()):
        src = key.split('>')[0]
        types = Counter()
        for k, amount in zip(row[1::3], row[2::3]):
            cell = net['cells'][groups[src][k]]
            types[(cell[1], cell[3])] += amount
        print(key, len(row) // 3, types.most_common(10), flush=True)
    return dict(source='BANC v888', table=name, generation=generation, checksum=checksum,
                auditorySha256=hashlib.sha256((ROOT/'thirst_circuit/auditory.json').read_bytes()).hexdigest(),
                fullInputs={k: [inbound[n] for n in ids] for k, ids in groups.items()
                            if any(key.endswith('>' + k) for key in found)},
                edges=dict(sorted(missing.items())))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--out', type=Path, default=ROOT/'thirst_circuit/auditory_return.json')
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    raw = extract()
    if args.check:
        assert json.loads(args.out.read_bytes()) == raw
    else:
        args.out.write_text(json.dumps(raw, separators=(',', ':')) + '\n')
