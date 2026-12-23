"""Extract the authors' FlyWire v630 input list without executing notebooks.
Build a local, checked CSR from their original table. Never mix the two animals.
"""
from pathlib import Path
import hashlib, requests, numpy as np, pyarrow.parquet as pq, ast, sys, os, json, csv

root = Path(__file__).resolve().parents[1]
ref = "91bdd1e7dcf193f3e7ca5a8933497fcef63b7960"
source = (
    "https://raw.githubusercontent.com/philshiu/Drosophila_brain_model/" + ref + "/"
)
raw = Path(os.environ.get("CYBER_SHIU", root.parent / "Drosophila_brain_model"))
cache = Path(os.environ.get("CYBER_PALATE", "/tmp/cyber-palate"))
cache.mkdir(parents=True, exist_ok=True)
files = {
    "2023_03_23_completeness_630_final.csv": "e6b71e17671a9bdb05f55e4bc6774640a1418cb7a05125e0fc994ad40f9bfdfb",
    "2023_03_23_connectivity_630_final.parquet": "94db8c650533bc36ffa3223f2e62325d5648b8d6bd31c3a4e1c804628c7557b3",
    "figures.ipynb": "33cd73c0b4b4a291c51b7bab639c4fa28978e49e111ff0d6adbca5687addb84c",
    "model.py": "fc45837d7122c6ce2a7f3f2f23c515992e4b232aadb919efabb72337fac88e4e",
}


def file(name):
    p = raw / name
    if not p.is_file():
        p = cache / name
        if not p.is_file():
            r = requests.get(source + name, stream=True, timeout=65)
            r.raise_for_status()
            tmp = p.with_suffix(".part")
            with tmp.open("wb") as f:
                for v in r.iter_content(1024 * 128):
                    f.write(v)
            with tmp.open("rb") as f:
                assert hashlib.file_digest(f, "sha256").hexdigest() == files[name]
            tmp.replace(p)
    with p.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == files[name]
    return p


def constant(cell, name):
    t = ast.parse("".join(cell["source"]))
    (match,) = [
        n
        for n in t.body
        if isinstance(n, ast.Assign)
        and isinstance(n.targets[0], ast.Name)
        and n.targets[0].id == name
    ]
    return ast.literal_eval(match.value)


def run():
    fp = [file(k) for k in files]
    u = json.loads(fp[2].read_text())["cells"]
    stimulus = constant(u[4], "neu_sugar")
    motor = constant(u[8], "id_mn9")
    assert len(set(stimulus)) == len(stimulus) == 21 and motor == 720575940660219265
    with fp[0].open() as f:
        ids = np.array([int(row[""]) for row in csv.DictReader(f)], np.int64)
    n = len(ids)
    assert n == 127400 and len(np.unique(ids)) == n

    def index(k):
        (i,) = np.flatnonzero(ids == k)
        return int(i)

    data = pq.ParquetFile(fp[1])
    m = data.metadata.num_rows
    path = cache / "ref630.u32"
    ptr = np.zeros(n + 1, dtype="<u4")
    fan = np.zeros(n, dtype="<u4")
    sign = np.zeros(n, dtype="<i4")
    position = 0
    last = -1
    total = 0
    tmp = path.with_suffix(".new")
    with tmp.open("wb") as f:
        for batch in data.iter_batches(
            batch_size=85000,
            columns=[
                "Presynaptic_Index",
                "Postsynaptic_Index",
                "Presynaptic_ID",
                "Postsynaptic_ID",
                "Connectivity",
                "Excitatory",
                "Excitatory x Connectivity",
            ],
            use_threads=False,
        ):
            x, y, a, b, w, z, s = [t.to_numpy() for t in batch.columns]
            assert np.array_equal(ids[x], a) and np.array_equal(ids[y], b)
            assert 0 <= x.min() <= x.max() < n and 0 <= y.min() <= y.max() < n
            assert last <= x[0] and np.all(x[:-1] <= x[1:])
            assert w.min() > 0 and w.max() <= 4095 and np.all(w * z == s)
            assert np.all(np.abs(z) == 1)
            assert np.all((sign[x] == 0) | (sign[x] == z))
            sign[x] = z
            assert np.all(sign[x] == z)
            ptr[1:] += np.bincount(x, minlength=n).astype("<u4")
            fan += np.bincount(y, weights=w, minlength=n).astype("<u4")
            ((w << 18) | y).astype("<u4").tofile(f)
            total += int(w.sum())
            position += len(x)
            last = int(x[-1])
        ptr = ptr.cumsum().astype("<u4")
        assert position == m == int(ptr[-1]) and int(fan.sum()) == total
        for buff in (ptr, fan, sign):
            buff.tofile(f)
    with tmp.open("rb") as f:
        sha = hashlib.file_digest(f, "sha256").hexdigest()
    report = dict(
        source=source,
        files=files,
        n=n,
        edges=m,
        contacts=total,
        sugar=[dict(id=str(q), index=index(q)) for q in stimulus],
        target=dict(id=str(motor), index=index(motor)),
        digest=sha,
    )
    dest = root / "results/unified/palate/ref630.json"
    text = json.dumps(report, indent=2) + "\n"
    if "--check" in sys.argv:
        assert dest.read_text() == text
    else:
        dest.write_text(text)
    tmp.replace(path)
    print(n, m, total, sha, report["target"])


if __name__ == "__main__":
    run()
