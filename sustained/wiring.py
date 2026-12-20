"""Check the published female DNa10 inputs, male VNC outputs and local male CNS."""
from pathlib import Path
from collections import Counter
from hashlib import sha256
import ast, mmap, csv, struct, sys, json, zipfile, io

here = Path(__file__).resolve().parent
repo = here.parent
data = repo / "native_fly/graph"
reference = repo / "fly-brain/public/data"
if sys.byteorder != "little":
    raise ValueError("little endian data")


def array(k, desc, fmt):
    with (data / (k + ".npy")).open("rb") as f:
        assert f.read(8) == b"\x93NUMPY\x01\x00"
        size = int.from_bytes(f.read(2), "little")
        head = ast.literal_eval(f.read(size).decode("ascii").strip())
        assert head["descr"] == desc and not head["fortran_order"]
        m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        values = memoryview(m)[10 + size :].cast(fmt)
        assert values.shape == head["shape"]
        return m, values


primary, ptr = array("ptr", "<i8", "q")
dest, to = array("post", "<i4", "i")
weights, count = array("counts", "<u2", "H")
n = len(ptr) - 1
assert n == 165122 and len(to) == len(count) == ptr[-1]
nodes = (reference / "neurons.bin").read_bytes()
sign = memoryview((reference / "ntsign.bin").read_bytes()).cast("f")
kind = bytearray(n)
plp = []


def drop():
    dest.madvise(mmap.MADV_DONTNEED)
    weights.madvise(mmap.MADV_DONTNEED)


with (data / "nodes.csv").open() as f:
    for k, row in enumerate(csv.DictReader(f)):
        if row["type"] == "PLP213":
            plp.append(k)
        kind[k] = int(row["superclass"] == "cb_intrinsic")
assert len(plp) == 2
drive = json.loads((repo / "motor/projections.json").read_bytes())
u = json.loads((repo / "motor/initiation.json").read_bytes())
g = drive["groups"]
groups = dict(
    loom=g["loom"],
    lift=g["drive"],
    boost=g["boost"],
    takeoff=u["groups"]["drive"],
    raiseIN=g["raise"],
    plp=plp,
    vertical=g["vertical"],
    steerMN=g["steerMN"],
)
source = tuple(groups)[:5]
assert len(set(i for k in source for i in groups[k])) == sum(
    len(groups[k]) for k in source
)


# Reconstruct the presynaptic set before querying any behavior.
def upstream(cells):
    found = set()
    lookup = set(cells)
    for i in range(n):
        for j in range(ptr[i], ptr[i + 1]):
            if to[j] in lookup:
                found.add(i)
                break
        if i % 512 == 511:
            drop()
    drop()
    return found


pre = upstream(plp)
turn = upstream(groups["vertical"])
available = {v for k in source[1:] for i in groups[k] for v in to[ptr[i] : ptr[i + 1]]}
groups["middle"] = sorted(i for i in available & pre if kind[i] and i not in plp)
assert len(groups["middle"]) > 0
pool = {i for a in groups.values() for i in a}
needed = pool | pre | turn
cells = {}
with (data / "nodes.csv").open() as f:
    for i, r in enumerate(csv.DictReader(f)):
        if i in needed:
            assert int(r["bodyId"]) == struct.unpack_from("<q", nodes, 8 + i * 8)[0]
            cells[i] = [
                int(r["bodyId"]),
                r["type"],
                nodes[8 + 32 * n + i],
                sign[i],
                nodes[8 + 30 * n + i],
            ]
for key in ("loom", "lift", "boost", "takeoff", "raiseIN", "vertical", "steerMN"):
    db = u if key == "takeoff" else drive
    assert all(cells[i][:2] == db["cells"][str(i)][:2] for i in groups[key]), key
assert all(cells[i][1] == "PLP213" and cells[i][3:] == [-1, 2] for i in plp)


def direct(a, b):
    lookup = {i: j for j, i in enumerate(b)}
    out = []
    for j, i in enumerate(a):
        for k in range(ptr[i], ptr[i + 1]):
            if to[k] in lookup:
                out.extend((lookup[to[k]], j, count[k]))
        if j % 100 == 99:
            drop()
    drop()
    return out


def rank(a, b):
    types = Counter()
    group = sorted(a)
    edges = direct(group, b)
    for _, i, v in zip(edges[::3], edges[1::3], edges[2::3]):
        types[cells[group[i]][1]] += v
    return dict(
        total=sum(types.values()),
        sources=len(group),
        classes=sorted(types.items(), key=lambda row: (-row[1], row[0])),
    )


keys = (
    [f"{g}>plp" for g in source]
    + [f"{g}>middle" for g in source[1:]]
    + ["middle>plp", "plp>vertical", "vertical>steerMN", "vertical>plp"]
)
links = {k: direct(*[groups[z] for z in k.split(">")]) for k in keys}
target = drive["edges"]["vertical>steerMN"]
assert sorted(zip(*[target[i::3] for i in range(3)])) == sorted(
    zip(*[links["vertical>steerMN"][i::3] for i in range(3)])
)
result = dict(groups=groups, cells={i: cells[i] for i in sorted(pool)}, edges=links)
catalog = dict(inputs=rank(pre, plp), down=rank(turn, groups["vertical"]))
path = Path(sys.argv[1]) / "connectomics.zip"
official = {}
with zipfile.ZipFile(path) as z:
    for name in z.namelist():
        if not name.endswith(".csv"):
            continue
        contents = z.read(name)
        raw = list(csv.DictReader(io.StringIO(contents.decode())))
        assert raw
        types = Counter()
        selected = []
        if "FAFB/" in name:
            for r in raw:
                types[r["pre_cell_type"]] += int(r["weight"])
                if r["pre_cell_type"] in ("PLP213", "LPT27", "LPT49", "LPLC4"):
                    selected.append(r)
            label = "FAFB"
        else:
            for r in raw:
                types[r["type_post"]] += int(r["weight"])
                if r["type_post"] in {
                    "i2 MN",
                    "b3 MN",
                    "i1 MN",
                    "b1 MN",
                    "b2 MN",
                    "ps1 MN",
                    "tp2 MN",
                }:
                    selected.append(r)
            label = "MANC"
        official[label] = dict(
            sha256=sha256(contents).hexdigest(),
            rows=len(raw),
            total=sum(types.values()),
            name=name,
            examples=selected,
            types=dict(types.most_common(24)),
        )


def save(file, text):
    if "--check" in sys.argv:
        assert file.read_text() == text
    else:
        file.write_text(text)


save(here / "coupling.json", json.dumps(result, separators=(",", ":")) + "\n")
save(
    repo / "results/night/altitude-inputs.json",
    json.dumps(
        dict(dataset="10.22002/j5ncb-76c22", official=official, local=catalog), indent=2
    )
    + "\n",
)
print({k: len(a) for k, a in groups.items()})
print({k: sum(v[2::3]) for k, v in links.items()})
print(
    "FAFB and MaleCNS PLP213",
    official["FAFB"]["types"]["PLP213"],
    sum(links["plp>vertical"][2::3]),
)
