"""Extract omitted fast-transmitter MaleCNS v1.0 edges between free local
cells already running in thirst_circuit/recruitment.json (`launch`) and the
registered male courtship pools (`social.json` + `court_inputs.json`).

Zero new membranes are created. Every (pre, post) pair already registered in
social, court_inputs, recruitment, display, plp_pair, direction, or frontal
is excluded. Only fast transmitters (ACh=1, GABA=2, Glu=3) with nonzero
ntsign are included, with exact intact MaleCNS total incoming synapse counts
(`fullIn`) stored for lesion-invariant normalization.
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
SOURCE_FILES = (
    'social.json',
    'court_inputs.json',
    'recruitment.json',
    'display.json',
    'plp_pair.json',
    'direction.json',
    'frontal_network.json',
)
TARGETS = ('pc', 'pip', 'pmp', 'engage')
COURT_SOURCES = (
    'pc', 'relay', 'mal', 'vis', 'dc1', 'lc1', 'aspK',
    'vab', 'ppn', 'va', 'da', 'an', 'pip', 'pmp', 'engage',
)
FAST_NT = {1, 2, 3}


def packed(items, fmt):
    raw = np.asarray(items, dtype=fmt)
    assert np.array_equal(raw, items)
    return dict(bytes=int(raw.nbytes), data=base64.b64encode(raw.tobytes()).decode())


def add_existing_edges(existing, db):
    groups = db['groups']
    for key, edge in db['edges'].items():
        if '>' not in key:
            continue
        pre_k, post_k = key.split('>', 1)
        if pre_k not in groups or post_k not in groups:
            continue
        pg, qg = groups[pre_k], groups[post_k]
        for i in range(0, len(edge), 3):
            dst, src = edge[i], edge[i + 1]
            existing.add((pg[src], qg[dst]))


def extract():
    social = json.loads((DATA / 'social.json').read_text())
    court = json.loads((DATA / 'court_inputs.json').read_text())
    rec = json.loads((DATA / 'recruitment.json').read_text())
    disp = json.loads((DATA / 'display.json').read_text())
    plp = json.loads((DATA / 'plp_pair.json').read_text())
    direction = json.loads((DATA / 'direction.json').read_text())
    frontal = json.loads((DATA / 'frontal_network.json').read_text())

    row, post, counts = [np.load(GRAPH / (k + '.npy'), mmap_mode='r') for k in ('ptr', 'post', 'counts')]
    signs = np.fromfile(ROOT / 'fly-brain/public/data/ntsign.bin', dtype='<f4')
    with (ROOT / 'fly-brain/public/data/neurons.bin').open('rb') as f:
        size = int.from_bytes(f.read(4), 'little')
        assert size == len(signs)
        f.seek(8 + size * 30)
        nt = np.frombuffer(f.read(size), dtype=np.uint8)
        assert len(nt) == size

    full_in = np.zeros(size, dtype=np.int64)
    np.add.at(full_in, post, counts)

    rec_local = rec['local']
    rec_local_set = set(rec_local)
    assert len(rec_local) == len(rec_local_set)

    # Free launch slots: unique membranes owned strictly by recruitment.mjs
    excluded_slots = (
        {r[0] for r in rec['owners']}
        | set(rec['maps']['oct'])
        | set(rec['maps']['drive'])
        | {r[2] for r in disp['sharedLaunch']}
        | {r[2] for r in direction['launch']}
        | {plp['owner'][0]}
    )
    free_launch = {
        rec_local[i]: i
        for i in range(len(rec_local))
        if i not in excluded_slots
    }

    # Collect all already-registered (pre_gid, post_gid) pairs
    existing = set()
    add_existing_edges(existing, social)
    add_existing_edges(existing, court)
    add_existing_edges(existing, disp)
    for key, rows in plp['projections'].items():
        for r in rows:
            existing.add((r[3], plp['sites'][r[1]][0]))
    for j, n in enumerate(plp['output'][0]):
        if n > 0:
            existing.add((plp['sites'][0][0], social['groups']['engage'][j]))
    # Frontal edges involving launch/local/middle/pc/engage/pmp
    front_local_gids = [r[0] for r in frontal['newCells']]
    front_groups = {
        'local': front_local_gids,
        'middle': court['groups']['middle'],
        'launch': rec_local,
        'pc': social['groups']['pc'],
        'engage': social['groups']['engage'],
        'pmp': social['groups']['pmp'],
        'vis': social['groups']['vis'],
        'lc': social['groups']['lc'],
    }
    for key, edges in frontal['edges'].items():
        pre_k, post_k = key.split('>', 1)
        if pre_k in front_groups and post_k in front_groups:
            pg, qg = front_groups[pre_k], front_groups[post_k]
            for r in edges:
                existing.add((pg[r[0]], qg[r[1]]))
    # Recruitment local->local edges (4-tuples: pre_slot, post_slot, count, denom)
    for key, arr in rec['edges'].items():
        pre_k, tag = key.split('>', 1)
        if pre_k == 'local':
            for i in range(0, len(arr), 4):
                existing.add((rec_local[arr[i]], rec_local[arr[i + 1]]))

    # Target maps for Direction A: launch -> court
    target_maps = {
        tk: {gid: slot for slot, gid in enumerate(social['groups'][tk])}
        for tk in TARGETS
    }

    # Direction A scan: find active free_launch cells that project to pc/pip/pmp/engage
    out_raw = {tk: {} for tk in TARGETS}
    active_gids = []
    for i in range(len(rec_local)):
        gid = rec_local[i]
        if gid not in free_launch:
            continue
        if int(nt[gid]) not in FAST_NT or float(signs[gid]) == 0.0:
            continue
        begin, stop = map(int, row[gid:gid + 2])
        found = False
        for dst, w in zip(post[begin:stop].tolist(), counts[begin:stop].tolist()):
            if dst == gid or w <= 0 or (gid, dst) in existing:
                continue
            for tk in TARGETS:
                tmap = target_maps[tk]
                if dst in tmap:
                    out_raw[tk].setdefault(gid, []).append((tmap[dst], int(w)))
                    found = True
        if found:
            active_gids.append(gid)

    active_local = {gid: k for k, gid in enumerate(active_gids)}
    launch_slots = [free_launch[gid] for gid in active_gids]
    launch_body_ids = [int(rec['ids'][s][0]) for s in launch_slots]
    launch_types = [rec['ids'][s][1] for s in launch_slots]
    launch_signs = [float(signs[gid]) for gid in active_gids]
    launch_nt = [int(nt[gid]) for gid in active_gids]
    launch_full_in = [int(full_in[gid]) for gid in active_gids]

    # Pack Direction A CSR per target (indexed by k in 0..len(active_gids))
    launch_to_court = {}
    launch_to_court_stats = {}
    for tk in TARGETS:
        offsets, columns, weights = [0], [], []
        pos_syn = neg_syn = 0
        for gid in active_gids:
            edges = out_raw[tk].get(gid, ())
            edges_sorted = sorted(edges, key=lambda x: x[0])
            sg = float(signs[gid])
            seen_cols = set()
            for col, w in edges_sorted:
                assert col not in seen_cols and w > 0
                seen_cols.add(col)
                columns.append(col)
                weights.append(w)
                if sg > 0:
                    pos_syn += w
                else:
                    neg_syn += w
            offsets.append(len(columns))
        launch_to_court[tk] = dict(
            pairs=len(columns),
            contacts=sum(weights),
            offsets=packed(offsets, '<u4'),
            columns=packed(columns, '<u2'),
            weights=packed(weights, '<u2'),
        )
        launch_to_court_stats[tk] = dict(pairs=len(columns), pos=pos_syn, neg=neg_syn)

    target_full_in = {
        tk: [int(full_in[gid]) for gid in social['groups'][tk]]
        for tk in TARGETS
    }

    # Direction B: court -> launch (into those exact active_gids)
    # Include all registered social source pools + court_inputs.middle
    all_sources = list(COURT_SOURCES) + ['middle']
    court_to_launch = {}
    source_signs = {}
    source_nt = {}
    court_to_launch_stats = {}
    seen_b = set()
    for sk in all_sources:
        sgroups = court['groups'][sk] if sk == 'middle' else social['groups'][sk]
        offsets, columns, weights = [0], [], []
        s_signs = []
        s_nt = []
        pos_syn = neg_syn = 0
        for gid in sgroups:
            sg = float(signs[gid])
            nti = int(nt[gid])
            s_signs.append(sg)
            s_nt.append(nti)
            # Exclude cells already inside recruitment.local to prevent double-counting
            if nti not in FAST_NT or sg == 0.0 or gid in rec_local_set:
                offsets.append(len(columns))
                continue
            begin, stop = map(int, row[gid:gid + 2])
            seen_cols = set()
            row_edges = []
            for dst, w in zip(post[begin:stop].tolist(), counts[begin:stop].tolist()):
                if dst not in active_local or dst == gid or w <= 0:
                    continue
                if (gid, dst) in existing or (gid, dst) in seen_b:
                    continue
                seen_b.add((gid, dst))
                col = active_local[dst]
                assert col not in seen_cols
                seen_cols.add(col)
                row_edges.append((col, int(w)))
            for col, w in sorted(row_edges, key=lambda x: x[0]):
                columns.append(col)
                weights.append(w)
                if sg > 0:
                    pos_syn += w
                else:
                    neg_syn += w
            offsets.append(len(columns))
        source_signs[sk] = s_signs
        source_nt[sk] = s_nt
        court_to_launch[sk] = dict(
            pairs=len(columns),
            contacts=sum(weights),
            offsets=packed(offsets, '<u4'),
            columns=packed(columns, '<u2'),
            weights=packed(weights, '<u2'),
        )
        court_to_launch_stats[sk] = dict(pairs=len(columns), pos=pos_syn, neg=neg_syn)

    # Sanity check: zero overlap between Direction A pairs and existing
    a_pairs = set()
    for tk in TARGETS:
        for gid, edges in out_raw[tk].items():
            for col, _ in edges:
                a_pairs.add((gid, social['groups'][tk][col]))
    assert not (a_pairs & existing)
    assert not (a_pairs & seen_b)

    return dict(
        specimen=social['specimen'],
        sources={k: hashlib.sha256((DATA / k).read_bytes()).hexdigest() for k in SOURCE_FILES},
        freeLaunchCount=len(free_launch),
        activeLaunchCount=len(active_gids),
        launchSlots=launch_slots,
        launchGlobalIds=active_gids,
        launchBodyIds=launch_body_ids,
        launchTypes=launch_types,
        launchSigns=launch_signs,
        launchNt=launch_nt,
        launchFullIn=launch_full_in,
        targetFullIn=target_full_in,
        launchToCourt=launch_to_court,
        sourceSigns=source_signs,
        sourceNt=source_nt,
        courtToLaunch=court_to_launch,
        summary=dict(
            launchToCourt=launch_to_court_stats,
            courtToLaunch=court_to_launch_stats,
            launchToCourtPairs=sum(v['pairs'] for v in launch_to_court_stats.values()),
            launchToCourtContacts=sum(v['pos'] + v['neg'] for v in launch_to_court_stats.values()),
            courtToLaunchPairs=sum(v['pairs'] for v in court_to_launch_stats.values()),
            courtToLaunchContacts=sum(v['pos'] + v['neg'] for v in court_to_launch_stats.values()),
        ),
    )


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    result = extract()
    target = DATA / 'launch_court.json'
    if args.check:
        assert result == json.loads(target.read_bytes()), 'launch_court.json mismatch'
    else:
        target.write_text(json.dumps(result, separators=(',', ':')) + '\n')
    print(json.dumps(dict(
        activeLaunchCount=result['activeLaunchCount'],
        freeLaunchCount=result['freeLaunchCount'],
        bytes=target.stat().st_size,
        summary=result['summary'],
    ), indent=2))
