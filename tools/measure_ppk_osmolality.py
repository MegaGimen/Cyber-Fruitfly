"""Cross-check Ppk28 imaging against the original workbook using a different
spreadsheet reader. Only the held AHL contrast informs terminal sensitivity.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import mean, median

from openpyxl import load_workbook
from dew_data import fetched
from dew_taste import assets

root = Path(__file__).resolve().parents[1]
target = root / 'thirst_circuit/water_state.json'
audit = root / 'audit/ppk_osmolality.json'


def extract(tab, control, exposed):
    previous = json.loads((root/'results/unified/dew/comparison.json').read_bytes())['calcium']['supp-' + tab]
    originals = {x['name']: x for x in previous['sample']}
    name, = [label for label in w.sheetnames if label.startswith(tab)]
    vals = list(w[name].values)
    rows = vals[2:57]
    on = [i for i, v in enumerate(rows) if int(v[2]) == 1]
    assert on == [20, 21, 22, 23, 24, 25]
    result = {}
    keys = set()
    for group, expected in (('fed', control), ('osmotic' if tab.endswith('_P') else 'dry', exposed)):
        scores = []
        for label in expected:
            assert label not in keys and vals[1].count(label) == 1
            col = vals[1].index(label)
            keys.add(label)
            delta = mean(rows[i][col] for i in on) - mean(rows[i][col] for i in range(10, 20))
            assert originals[label]['condition'] == group
            assert math.isclose(originals[label]['difference'], delta, abs_tol=1e-12)
            scores.append(delta)
        result[group] = {'n': len(scores), 'mean': mean(scores), 'median': median(scores), 'responses': scores}
    assert keys == originals.keys()
    numerator = result['osmotic' if tab.endswith('_P') else 'dry']['responses']
    denominator = result['fed']['responses']
    result['relative'] = mean(numerator)/mean(denominator)
    result['medianRatio'] = median(numerator)/median(denominator)
    # Leave one animal out of either group. This describes sensitivity,
    # not a confidence interval and never feeds a motor parameter.
    loo = [mean(numerator[:i]+numerator[i+1:])/mean(denominator) for i in range(len(numerator))]
    loo += [mean(numerator)/mean(denominator[:i]+denominator[i+1:]) for i in range(len(denominator))]
    result['leaveOneOutRange'] = [min(loo), max(loo)]
    return result


def check_or_write(p, data):
    if opts.check:
        assert json.loads(p.read_bytes()) == data
    else:
        p.write_text(json.dumps(data, indent=2, allow_nan=False)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    opts = parser.parse_args()
    pmc, key, ref = assets[1]
    url = f'https://pmc-oa-opendata.s3.amazonaws.com/PMC{pmc}.1/{key}'
    raw = fetched(key, url, ref)
    from io import BytesIO
    w = load_workbook(BytesIO(raw), data_only=True, read_only=True)
    ctrl = [f'Fly{i}_1hrregAHL_water' for i in range(1, 11)]
    osm = [f'Fly{i}_pseudodess_water' for i in range(1, 11)]
    fed = [f'Fly{i}_fed_water' for i in range(1, 9)]
    dry = [f'Fly{i}_2hrdess_water' for i in range(1, 6)]
    dry[2] = 'Fly3_2hrdesss_water'
    contrast = extract('ppk28_P', ctrl, osm)
    ambient = extract('ppk28_D', fed, dry)
    w.close()
    common = dict(source=url,sha256=hashlib.sha256(raw).hexdigest(),doi='10.7554/eLife.79887')
    check_or_write(audit, dict(**common, presample=[10, 19], stimulus=[20,25],
                              ppk28_P=contrast, ppk28_D=ambient))
    check_or_write(target, dict(**common, bathApproxMOsm=[250,350], regular=contrast['fed']['mean'],
                               high=contrast['osmotic']['mean'], dryControlRatio=ambient['relative']))
    for name, q in [('P',contrast), ('D',ambient)]:
        print(name, q['relative'], q['medianRatio'], q['leaveOneOutRange'])
