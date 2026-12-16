"""Optional raw inputs for research reproductions. No account or API keys required."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import urllib.request

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "tools/inputs.json").read_text())

def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def fetch(target, spec, local):
    dest = root / target
    if dest.exists():
        if digest(dest) == spec['sha256']:
            print("verified", target)
            return
        raise ValueError(f"Existing file has different content: {target}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + '.download')
    print("loading", target, flush=True)
    source = (local / target).open('rb') if local else urllib.request.urlopen(spec['url'], timeout=120)
    with source, part.open('wb') as sink:
        shutil.copyfileobj(source, sink, 1024*1024)
    if digest(part) != spec['sha256']:
        raise ValueError(f"Checksum mismatch: {target}")
    part.replace(dest)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-dir', type=Path, help='Alternative source tree with the same relative file paths')
    parser.add_argument('--all', action='store_true', help='Also download female graph, retinotopy and skeleton inputs')
    parser.add_argument('--foreleg',action='store_true',help='Only Pugliese et al. T1 inputs')
    parser.add_argument('--haltere',action='store_true',help='Only Dhawan et al. haltere contacts')
    args = parser.parse_args()
    for target,spec in manifest.items():
        if args.all or spec['scope']==('haltere' if args.haltere else 'foreleg' if args.foreleg else 'graph'):
            fetch(target,spec,args.from_dir)
