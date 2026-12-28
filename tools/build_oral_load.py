"""Count physical input contacts onto already registered oral neurons.

This is a one-time reduction of the male specimen, not another simulator.
No responses, scenes or traces are input. The measured input count is kept
separate from the local counts and from the signed effective currents.
"""
import argparse
import csv
import json
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
local = root / 'thirst_circuit'
specimen = root / 'native_fly' / 'graph'


def get(name):
    return json.loads((local / (name + '.json')).read_bytes())


def build():
    cells = get('circuit')['unified']['nodes']
    for k in ['afferents', 'segmental_taste', 'dendrite', 'state_relays', 'taste_feedback', 'oral_returns']:
        d = get(k)
        d = d.get('convergence', d)
        assert len(cells) == d['base']
        cells.extend(d['nodes'])
    st, fb, rec = map(get, ('state_relays', 'taste_feedback', 'oral_returns'))
    targets = {j for _, j, _ in st['edges'] if j < st['base']}
    typed = set(fb['terminals'])
    targets.update(j for i, j, _ in fb['edges']
                   if i >= fb['base'] > j and j not in typed and 'oral' in cells[j]['mods'])
    targets.update(rec['targets'])
    assert all('oral' in cells[j]['mods'] for j in targets)
    pos = {cells[j]['idx']: j for j in targets}
    assert len(pos) == len(targets)
    confirmed = set()
    with (specimen / 'nodes.csv').open() as f:
        for idx, record in enumerate(csv.DictReader(f)):
            if idx in pos:
                j = pos[idx]
                assert int(record['bodyId']) == cells[j]['bodyId']
                confirmed.add(j)
    assert confirmed == targets
    ptr, post, count = (np.load(specimen / (k + '.npy'), mmap_mode='r') for k in ['ptr', 'post', 'counts'])
    assert len(post) == len(count) == ptr[-1] and idx + 2 == len(ptr)
    denom = np.zeros(len(ptr) - 1, dtype=np.int64)
    for i in range(0, len(post), 200_000):
        r = slice(i, i + 200_000)
        denom += np.bincount(post[r], weights=count[r], minlength=len(denom)).astype(np.int64)
    total = int(denom.sum())
    assert total == 124025046
    rows = [[j, cells[j]['bodyId'], int(denom[cells[j]['idx']])] for j in sorted(targets)]
    assert all(w > 0 for j, _, w in rows)
    return {'source': 'MaleCNS v1', 'contacts': total, 'receiver': rows}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    dest = local / 'recipient_loads.json'
    table = build()
    text = json.dumps(table, separators=(',', ':')) + '\n'
    if parser.parse_args().check:
        if dest.read_text() != text:
            raise SystemExit('Oral input counts differ from the registered specimen')
    else:
        dest.write_text(text)
    print(len(table['receiver']), 'oral recipients.', sum(w for _, _, w in table['receiver']), 'contacts.')
