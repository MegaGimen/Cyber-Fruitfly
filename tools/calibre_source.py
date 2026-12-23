"""Read MaleCNS SWCs one at a time, independently of stimulus and outcome."""
import os, sys, gzip, hashlib, json, time
from pathlib import Path
import requests

base = Path(__file__).resolve().parents[1]
store = Path(os.environ.get("CYBER_CALIBRE", "/tmp/cyber-calibre"))
root = "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-"


def load(key):
    return json.loads((base / key).read_text())


def select():
    local = load("sap/slice.json")["cells"]
    a = load("motor/water.json")["groups"]
    group = set(a["relay"] + a["motor"])
    return [
        (
            idx,
            body,
            label,
            i in group or label in ["GNG175", "GNG229", "GNG087", "GNG588"],
        )
        for idx, (i, body, label, *_) in enumerate(local)
    ]


def dest(body, fine):
    return store / ("fine" if fine else "coarse") / (str(body) + ".swc.gz")


def uri(body, fine):
    return root + ("highres-" if fine else "") + "swc/" + str(body) + ".swc"


def download(client, body, fine):
    target = dest(body, fine)
    if target.exists():
        return target.stat().st_size
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".partial")
    for attempt in range(4):
        try:
            with client.get(uri(body, fine), timeout=(12, 60), stream=True) as r:
                if r.status_code == 404:
                    return 0
                r.raise_for_status()
                with gzip.open(tmp, "wb", compresslevel=1) as f:
                    expected = True
                    for v in r.iter_content(65536):
                        if expected:
                            assert (
                                b"neuclease" in v[:80] if fine else b"NeuTu" in v[:80]
                            )
                        expected = False
                        f.write(v)
                assert not expected
            tmp.replace(target)
            return target.stat().st_size
        except requests.RequestException:
            tmp.unlink(missing_ok=True)
            if attempt == 3:
                raise
            time.sleep(2**attempt)


def main():
    client = requests.Session()
    panel = select()
    failed = []
    for fine in [False, True]:
        total = 0
        for k, (i, body, t, extra) in enumerate(panel):
            if fine and not extra:
                continue
            if "--pilot" in sys.argv and body not in [17709, 512730, 13961, 16134]:
                continue
            try:
                size = download(client, body, fine)
            except Exception as e:
                print(i, body, str(e)[:96], flush=True)
                failed.append((i, body, fine))
                continue
            total += size
            if not size or k % 25 == 0 or fine or "--pilot" in sys.argv:
                print(int(fine), i, body, t, size, total, flush=True)
        print("stored", fine, total, flush=True)
    if failed:
        raise RuntimeError(failed)


if __name__ == "__main__":
    main()
