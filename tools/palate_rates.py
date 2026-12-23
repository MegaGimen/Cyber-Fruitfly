"""Extract responses as reported for single sensilla. Not cell-specific spikes."""
from pathlib import Path
import json, csv, requests, hashlib, sys, os, re
from bs4 import BeautifulSoup
import openpyxl

source = "https://pmc.ncbi.nlm.nih.gov/articles/PMC4028494/"
fp = "41586_2024_7854_MOESM4_ESM.xlsx"
url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC11446846.1/" + fp
work = Path(os.getenv("CYBER_PALATE", "/tmp/cyber-palate"))
work.mkdir(exist_ok=True, parents=True)
root = Path(__file__).resolve().parents[1]


def obtain(name, url):
    x = work / name
    if not x.exists():
        q = requests.get(url, timeout=45)
        q.raise_for_status()
        assert q.content and b"Checking your browser" not in q.content
        x.write_bytes(q.content)
    return x


def extract():
    s = BeautifulSoup(obtain("leg.html", source).read_bytes(), "html.parser")
    assert (
        s.find("meta", attrs={"name": "citation_doi"})["content"]
        == "10.1523/JNEUROSCI.0649-14.2014"
    )
    assert "200 to 700 ms" in s.get_text()
    assert "D-Sucrose (100 mm)" in s.select_one("#T1").get_text().replace(
        "d-Sucrose", "D-Sucrose"
    )
    rows = []
    for sec in ["T2", "T3"]:
        table = [
            [x.get_text(strip=True) for x in z.find_all(["td", "th"])]
            for z in s.select("#" + sec + " tr")
        ]
        if sec == "T2":
            names = table[0][1:]
            legs = ["fore"] * 12
        else:
            assert table[0][1:] == ["Midleg", "Foreleg"]
            names = table[1]
            legs = ["mid"] * 11 + ["fore"] * 2
        assert len(names) == len(legs)

        def get(label):
            (z,) = [v[1:] for v in table if v[0] == label]
            assert len(z) == len(names)
            return [[float(x) for x in t.split("±")] for t in z]

        for leg, k, ctrl, q in zip(legs, names, get("TCC"), get("Sucrose")):
            rows.append(
                dict(
                    table=sec,
                    leg=leg,
                    site=k,
                    control=ctrl,
                    sucrose=q,
                    net=round(q[0] - ctrl[0], 1),
                )
            )
    assert len(set((r["leg"], r["site"]) for r in rows)) == len(rows) == 25
    assert [
        r["sucrose"] for r in rows if r["leg"] == "fore" and r["site"] == "f5v"
    ] == [[91.8, 6.3]]
    print(len(rows), [(r["site"], r["net"]) for r in rows if r["leg"] == "fore"])
    h = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
    p = obtain(fp, url)
    sha = hashlib.sha256(p.read_bytes()).hexdigest()
    assert sha == "41c0f799193faf13477a7b537fa3d37d72d88c8cc048ad56f229536169c04d04"
    w = openpyxl.load_workbook(p, read_only=True, data_only=True)
    assert w["FlyWire"]["A1"].value == "ID_left"
    items = [q for q in w["FlyWire"].values if q[4] in ("FG", "BB", "BDN2", "oDN1")]
    ids = {q[i] for q in items for i in [0, 1]}
    assert "720575940628755815" in ids
    lookup = {}
    with open(root / "results/neural/female.tsv") as f:
        for a in csv.DictReader(f, delimiter="\t"):
            if a["root_id"] in ids:
                lookup[a["root_id"]] = [
                    a[k] for k in ["cell_type", "known_nt", "top_nt", "side"]
                ]
    details = {}
    for r in items:
        desc = []
        for i, k in enumerate(r[0:2]):
            assert type(k) == str and k.isnumeric()
            info = lookup.get(k)
            if info:
                assert info[-1] == ["left", "right"][i]
            desc.append([k, info])
        details[r[4]] = dict(
            tableName=r[2], tableType=r[3].strip() if r[3] else None, flyWire=desc
        )
    print(details)
    assert all(q[1][:2] == ["CB0890", "gaba"] for q in details["FG"]["flyWire"])
    z = dict(
        physiology=source,
        tableSHA=h,
        animal="Canton-S female, 5-7 d",
        mM=100,
        ms=[200, 700],
        control="30 mM TCC",
        fields=["mean_Hz", "sem_Hz"],
        sensilla=rows,
        source=url,
        sha256=sha,
        match=details,
    )
    p = root / "results/unified/palate/rates.json"
    text = json.dumps(z, ensure_ascii=False, indent=2) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == text
    else:
        p.write_text(text)


if __name__ == "__main__":
    extract()
