"""Build a chapter index using the bibliographic records of the cited versions."""

import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

root = Path(__file__).resolve().parents[1]
folder = root / "results" / "world"
kinds = {
    "paper": "期刊条目",
    "preprint": "预印本",
    "reviewed": "经评议的预印本",
    "thesis": "学位论文",
    "dataset": "数据集",
}
article_domains = {
    "doi.org",
    "www.nature.com",
    "pubmed.ncbi.nlm.nih.gov",
    "pmc.ncbi.nlm.nih.gov",
    "elifesciences.org",
    "www.eneuro.org",
    "thesis.library.caltech.edu",
    "escholarship.org",
    "www.ocf.berkeley.edu",
    "academic.oup.com",
    "www.sciencedirect.com",
}


def index():
    rows = json.loads((folder / "references.json").read_text())
    ids = {}
    urls = {}
    for r in rows:
        ident = r.get("doi", r["links"][0]).lower()
        assert ident not in ids and r["type"] in kinds, ident
        assert r["author"] and r["journal"] and r["title"] and r["year"] > 1800
        ids[ident] = r
        for source in r["links"]:
            assert source not in urls, source
            u = urlparse(source)
            if u.netloc == "doi.org":
                assert ident == u.path[1:].lower()
            elif u.netloc == "pubmed.ncbi.nlm.nih.gov":
                assert u.path.strip("/") == r["PMID"]
            urls[source] = ident
    sections = {}
    cites = defaultdict(dict)
    seen = set()
    section = None
    for line in (root / "essay.md").read_text().splitlines():
        m = re.match(r"^#{2,3} (\d+(?:\.\d+)?)\.? (.+)$", line)
        if m:
            section = m[1]
            sections[section] = m[2]
        for label, url in re.findall(r"\[([^\[\]]+)\]\((https?://[^()\s]+)\)", line):
            if urlparse(url).netloc in article_domains:
                assert section and url in urls, url
                seen.add(url)
                cites[urls[url]].setdefault(section, label)
    assert set(urls) == seen, set(urls) - seen
    assert set(ids) == set(cites)
    totals = Counter(x["type"] for x in rows)
    stats = "、".join(f"{totals[k]} 份{v}" for k, v in kinds.items())
    result = [
        "# 果蝇回路与身体实验的参考文献",
        "",
        "[实验记录](../../essay.md) · [运行方式](../../observe/WORLD.md) · [全部结果](README.md) · [书目数据](references.json)",
        "",
        f"按[正文](../../essay.md)首次引用的章节分组，合并同一出版物的 DOI、PMC 和 PubMed 链接。"
        f"共 {len(rows)} 条，包括 {stats}。同一篇后续引用的章节也列在首列。"
        "书目列第一作者、发表年份和来源。论文中的实验结论、连接图中的候选投射及本项目的估计参数，请分别对照正文。",
        "",
        "题录在 2026 年 12 月按原链接核对，使用了 [PubMed](https://pubmed.ncbi.nlm.nih.gov/)、"
        "[Crossref](https://www.crossref.org/)、[DataCite](https://datacite.org/)及学位论文首页。"
        "同一论文的网上首发年和卷期年份可能不同。预印本按所引用的版本标注。"
        "网站、代码仓库和另列的补充文件可从正文直接打开。此表限于本项目实际引用的资料。",
    ]
    for sec, label in sections.items():
        group = [ident for ident, targets in cites.items() if next(iter(targets)) == sec]
        if not group:
            continue
        result.extend(
            [
                "",
                f"## {sec}　{label}",
                "",
                "| 正文节号 | 文中用途 | 题名 | 第一作者 · 年份 · 来源 |",
                "|---|---|---|---|",
            ]
        )
        for ident in group:
            r = ids[ident]
            url = "https://doi.org/" + r["doi"] if "doi" in r else r["links"][0]
            ref = "、".join(cites[ident])
            usage = cites[ident][sec].replace("|", "｜")
            title = r["title"].replace("|", "｜")
            tag = " · " + kinds[r["type"]] if r["type"] != "paper" else ""
            result.append(
                f"| {ref} | {usage} | [{title}]({url}) | {r['author']} · {r['year']} · {r['journal']}{tag} |"
            )
    return "\n".join(result) + "\n", len(rows), len(seen)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    text, n, links = index()
    target = folder / "references.md"
    if args.check:
        assert target.read_text() == text
    else:
        target.write_text(text)
    print("Bibliography:", n, "records covering", links, "references")
