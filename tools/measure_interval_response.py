"""Extract the D. melanogaster rows of Ohashi et al. Table 1.
These are published fits to the interval response, NOT synaptic kinetics.
This table is only consumed by the independent audience experiment.
"""
from pathlib import Path
import argparse
import json
import hashlib
import math
from xml.etree import ElementTree

URL = 'https://pmc-oa-opendata.s3.amazonaws.com/PMC9825394.1/'
# The original JATS is available from Europe PMC. Recheck article and table
# identities independently because mirror serialisations may differ.
OUTPUT = Path(__file__).resolve().parents[1] / 'audit/interval_reference.json'


def parse(text, supplement):
    root = ElementTree.fromstring(text)
    doi = root.find('.//article-meta/article-id[@pub-id-type="doi"]').text
    assert doi == '10.1038/s41598-022-27349-7'
    rows = [[''.join(c.itertext()).strip() for c in row]
            for row in root.findall('.//table-wrap[@id="Tab1"]//tr')]
    assert rows[0] == ['Species', 'ID', 'a', 'tau_b', 'c', 'tau_d', 'peak']
    assert rows[1][:2] == ['D. melanogaster', 'Average']
    measurements = [list(map(float, rows[1][2:]))]
    for row in rows[2:]:
        if row[0].startswith('D.'):
            break
        assert int(row[0]) == len(measurements)
        measurements.append(list(map(float, row[1:])))
    assert len(measurements) > 10 and all(len(z) == 5 for z in measurements)
    a, b, c, d, peak = measurements[0]
    intervals = list(range(15, 106, 10))
    amplitudes = [a * math.exp(-i/b) - c * math.exp(-i/d) for i in intervals]
    assert intervals[amplitudes.index(max(amplitudes))] == 25
    assert abs(peak-21.6406) < 0.0001
    body = ''.join(root.find('.//body').itertext())
    assert '20 pulses' in body and '47.2' in body and '100' in body
    assert hashlib.sha256(supplement).hexdigest() == 'c8f8f8cd41c0ffaf9f641d9c106ab4bd1780bdfe46c083c8d9ed240eeec2befe'
    return dict(doi=doi, jats='https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9825394/fullTextXML',
                jatsHash=hashlib.sha256(text).hexdigest(),
                supplementaryMethods=URL+'41598_2022_27349_MOESM1_ESM.pdf',
                supplementSha256=hashlib.sha256(supplement).hexdigest(),
                source='Published fits, Table 1, adult female D. melanogaster, population followed by individuals',
                columns=rows[0][2:], estimates=measurements,
                intervalsMs=intervals, pulseCycles=1, pulses=20, waveformHz=167,
                observedHz=170, peakToPeakMmPerS=47.2, cameraMs=100,
                fittedProfile=[round(v/sum(amplitudes),7) for v in amplitudes])


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('jats', type=Path)
    p.add_argument('supplement', type=Path)
    p.add_argument('--check', action='store_true')
    args = p.parse_args()
    d = parse(args.jats.read_bytes(), args.supplement.read_bytes())
    if args.check:
        assert d == json.loads(OUTPUT.read_text())
    else:
        OUTPUT.write_text(json.dumps(d, indent=2) + '\n')
    print(len(d['estimates'])-1, d['fittedProfile'])
