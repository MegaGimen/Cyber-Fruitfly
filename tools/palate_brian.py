"""Independent Brian2 evaluation of the event integrator on FlyWire v630.
Re-evaluate every neuron reached by any recorded spike and every one of
those emitters' outgoing synapses. Reject even one unexpected emitter.
"""
import brian2 as b
import numpy as np
import json, os, sys, hashlib
from pathlib import Path

top = Path(__file__).resolve().parents[1]
cache = Path(os.environ.get("CYBER_PALATE", "/tmp/cyber-palate"))
folder = top / "results/unified/palate"


def read(q):
    return json.loads(q.read_text())


def replay():
    b.prefs.codegen.target = "numpy"
    b.start_scope()
    b.defaultclock.dt = 0.1 * b.ms
    header = read(folder / "ref630.json")
    path = cache / "ref630.u32"
    with path.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == header["digest"]
    signal = read(cache / "spikes630.json")
    target = read(folder / "positive.json")[0]
    assert target["spec"] == {"seed": 0, "load": False, "dep": False, "hz": 100}
    assert (
        hashlib.sha256(
            json.dumps(signal["input"], separators=(",", ":")).encode()
        ).hexdigest()
        == target["hash"]
    )
    h = hashlib.sha256()
    for t, i, k in signal["emitted"]:
        h.update(f"{t},{i},{k}\n".encode())
    assert h.hexdigest() == target["digest"]
    g = np.memmap(path, dtype="<u4", mode="r")
    n = header["n"]
    m = header["edges"]
    ptr = g[m : m + n + 1]
    sign = g[-n:].view("<i4")
    assert len(g) == m + 3 * n + 1 and ptr[-1] == m
    t, j = np.asarray(signal["input"], dtype=np.int64).T
    tx, ix, count = np.asarray(signal["emitted"], dtype=np.int64).T
    assert np.all(count == 1)
    sensory = np.array([v["index"] for v in header["sugar"]])
    assert np.array_equal(np.sort(sensory), np.unique(j))
    emit = np.unique(ix)
    bits = np.concatenate([g[ptr[i] : ptr[i + 1]] for i in emit])
    post = (bits & 262143).astype(np.int64)
    pre = np.repeat(emit, (ptr[emit + 1] - ptr[emit]).astype(np.int64))
    weights = (bits >> 18) * sign[pre].astype(np.int64)
    # No neuron outside this set has even one incoming event. The support
    # depends only on which cells fired, not when or how often.
    population = np.unique(np.concatenate([post, emit, sensory]))
    assert np.isin(ix, population).all() and np.isin(post, population).all()
    ind = np.full(n, -1, dtype=np.int64)
    ind[population] = np.arange(len(population))
    cell = b.NeuronGroup(
        len(population),
        """dv/dt = (-52*mV - v + g) / (20*ms) : volt (unless refractory)
            dg/dt = -g / (5*ms) : volt (unless refractory)
            rfc : second""",
        method="linear",
        threshold="v > -45*mV",
        reset="v = -52*mV; g=0*mV",
        refractory="rfc",
    )
    cell.v = -52 * b.mV
    cell.g = 0 * b.mV
    cell.rfc = 2.2 * b.ms
    cell.rfc[ind[sensory]] = 0 * b.ms
    syn = b.Synapses(cell, cell, "w : volt", on_pre="g_post += w", delay=1.8 * b.ms)
    syn.connect(i=ind[pre], j=ind[post])
    syn.w = weights * 0.275 * b.mV
    local = np.full(n, -1, dtype=np.int64)
    local[sensory] = np.arange(len(sensory))
    inp = b.SpikeGeneratorGroup(len(sensory), local[j], t * 0.1 * b.ms)
    stim = b.Synapses(inp, cell, on_pre="v_post += 68.75*mV")
    stim.connect(i=np.arange(len(sensory)), j=ind[sensory])
    sp = b.SpikeMonitor(cell)
    net = b.Network(cell, syn, inp, stim, sp)
    print("evaluating", len(population), len(bits), len(t), flush=True)
    net.run(1000 * b.ms, namespace={})
    observed = sorted(
        zip(
            np.rint(np.asarray(sp.t / b.defaultclock.dt)).astype(int).tolist(),
            population[np.asarray(sp.i)].tolist(),
        )
    )
    expected = sorted(zip(tx.tolist(), ix.tolist()))
    extra = sorted(set(observed) - set(expected))
    missed = sorted(set(expected) - set(observed))
    print(
        "matches",
        len(expected),
        len(observed),
        len(extra),
        len(missed),
        extra[:6],
        missed[:6],
        flush=True,
    )
    assert expected == observed and not set(y for x, y in observed) - set(emit.tolist())
    motor = header["target"]["index"]
    decoded = [x for x, y in observed if y == motor]
    assert len(decoded) == target["stats"]["MN9"]["events"]
    result = dict(
        runtime=b.__version__,
        seed=0,
        inputSHA=target["hash"],
        digest=target["digest"],
        referenceN=n,
        referenceEdges=m,
        emitters=len(emit),
        closure=len(population),
        silentOutside=n - len(population),
        checkedOutgoing=len(bits),
        events=len(observed),
        mn9Ticks=decoded,
    )
    s = json.dumps(result, indent=2) + "\n"
    p = folder / "brian.json"
    if "--check" in sys.argv:
        assert s == p.read_text()
    else:
        p.write_text(s)


if __name__ == "__main__":
    replay()
