"""Audit DA1--VA1v routes in the same MaleCNS release. No inferred weights."""
from contact_table import save, repo, out
import numpy as np
import pyarrow.feather as ft
from collections import Counter

raw = repo / "doomfly/connectome_data/malecns_v1"
labels = ft.read_table(
    raw / "annotations.feather",
    columns=["bodyId", "type", "status", "somaSide", "synonyms"],
).to_pandas()
q = labels[labels.status == "Traced"].reset_index(drop=True)
nt = (
    ft.read_table(
        raw / "neurotransmitters.feather",
        columns=["body", "ground_truth", "consensus_nt"],
    )
    .to_pandas()
    .set_index("body")
)
keys = [
    "ORN_DA1",
    "ORN_VA1v",
    "DA1_lPN",
    "DA1_vPN",
    "VA1v_adPN",
    "VA1v_vPN",
    "v2LN36",
    "il3LN6",
    "lLN2P_a",
    "ALON3",
    "M_vPNml55",
]
pools = {k: q.index[q.type == k].tolist() for k in keys}
byId = {k: list(map(int, q.bodyId[v])) for k, v in pools.items()}
assert byId["v2LN36"] == [515161, 521581]
for i in pools["v2LN36"]:
    assert "TC-LN" in q.synonyms[i] and nt.loc[q.bodyId[i]].ground_truth == "glutamate"
ptr, post, w = [
    np.load(repo / ("native_fly/graph/" + k + ".npy"), mmap_mode="r")
    for k in ["ptr", "post", "counts"]
]
types = q.type.to_numpy()
byBody = {}
byType = {}
for name, group in pools.items():
    c = Counter()
    for i in group:
        records = []
        for j in range(ptr[i], ptr[i + 1]):
            dest = post[j]
            if types[dest] not in pools:
                continue
            c[types[dest]] += int(w[j])
            if types[dest] == "v2LN36" or name == "v2LN36":
                records.append([int(q.bodyId[dest]), int(w[j])])
        if records:
            byBody[str(q.bodyId[i])] = records
    byType[name] = dict(c)
save(out / "va_contacts.json", dict(ids=byId, counts=byType, synapses=byBody))
save(
    repo / "unified/va_ids.json",
    dict(indices={"v2LN36": pools["v2LN36"]}, ids={"v2LN36": byId["v2LN36"]}),
)
print({k: v.get("v2LN36", 0) for k, v in byType.items()}, byType["v2LN36"])
