"""Find bidirectionally connected central cholinergic pairs in the SEZ preparation.

Only the extant local neuron slots are examined. No behavior enters selection.
"""
import argparse
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
here = root / 'thirst_circuit'


def load(k):
    piece = json.loads((here / (k + '.json')).read_bytes())
    return piece.get('unified', piece.get('convergence', piece))


def build():
    neurons = []
    weights = {}
    for key in ['circuit', 'afferents', 'segmental_taste', 'dendrite', 'state_relays', 'taste_feedback', 'oral_returns']:
        part = load(key)
        assert part.get('base', 0) == len(neurons)
        neurons.extend(part['nodes'])
        for pre, post, n in part['edges']:
            assert n > 0
            weights[pre, post] = n
    with (root / 'fly-brain/public/data/neurons.bin').open('rb') as f:
        count = int.from_bytes(f.read(4), 'little')
        f.seek(8 + count * 30)
        nt = f.read(count)
        assert len(nt) == count
    eligible = {i for i, c in enumerate(neurons)
                if 'oral' in c['mods'] and nt[c['idx']] == 1
                and c['type'].startswith(('GNG', 'PRW', 'VES', 'DNge'))}
    pairs = [[i, j, n, weights[j, i]] for (i, j), n in sorted(weights.items())
             if i in eligible and j in eligible and i < j and (j, i) in weights]
    chosen = sorted({i for row in pairs for i in row[:2]})
    for i in chosen:
        assert neurons[i]['sign'] == 1, neurons[i]
    return {'source': 'MaleCNS v1', 'predictedTransmitter': 'ACh',
            'sites': [[i, neurons[i]['bodyId']] for i in chosen], 'pairs': pairs}


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--check', action='store_true')
    check = p.parse_args().check
    data = build()
    text = json.dumps(data, separators=(',', ':')) + '\n'
    dest = here / 'oral_ach.json'
    if check:
        if dest.read_text() != text:
            raise SystemExit('Oral reciprocal pairs changed')
    else:
        dest.write_text(text)
    print(len(data['sites']), 'cells', len(data['pairs']), 'pairs',
          sum(a+b for _, _, a, b in data['pairs']), 'contacts')
