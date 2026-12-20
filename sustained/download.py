"""Fetch only the CSV members actually used in the CC0 CaltechDATA deposit.

Read selected local ZIP headers and a single DEFLATE stream at a time. The
stored gzip wrapper carries the original ZIP CRC and length. No pickle or
third-party program is loaded. The archive offsets pin version 1.0.
"""
from pathlib import Path
import gzip, struct, hashlib, requests
from argparse import ArgumentParser

entry = "https://data.caltech.edu/api/records/j5ncb-76c22/files/"
members = {
    "movements": (
        "2p",
        "2p/DNa10/translation_up_down/1070_AIMeanFrames_combined.csv",
        170175201,
        34374470,
        76347067,
        630079842,
    ),
    "fluorescence": (
        "2p",
        "2p/DNa10/translation_up_down/1070_dFF_combined.csv",
        206816566,
        3406502,
        14766844,
        3620116701,
    ),
    "ablation": (
        "silencing",
        "silencing/reaper_hid/df.csv",
        91,
        350273905,
        817648524,
        924307535,
    ),
}


def fetch(key, start, n, output):
    url = entry + key + ".zip/content"
    with requests.get(
        url, headers={"Range": f"bytes={start}-{start+n-1}"}, stream=True, timeout=80
    ) as r:
        if r.status_code != 206 or not r.headers.get("Content-Range", "").startswith(
            f"bytes {start}-{start+n-1}/"
        ):
            raise IOError(f"Range response mismatch ({r.status_code})")
        left = n
        while left:
            part = r.raw.read(min(131072, left))
            if not part:
                raise IOError("incomplete response")
            output.write(part)
            left -= len(part)


def member(folder, key):
    archive, name, offset, packed, n, crc = members[key]
    f = folder / (key + ".csv.gz")
    if not f.exists():
        from io import BytesIO

        h = BytesIO()
        fetch(archive, offset, 512, h)
        data = h.getvalue()
        assert data[:4] == b"PK\x03\x04" and struct.unpack_from("<H", data, 8)[0] == 8
        n1, n2 = struct.unpack_from("<HH", data, 26)
        assert name == data[30 : 30 + n1].decode("ascii")
        assert (crc, packed, n) == struct.unpack_from("<III", data, 14)
        begin = offset + 30 + n1 + n2
        chunk = folder / (f.name + ".part")
        if not chunk.exists() or chunk.stat().st_size < 10:
            chunk.write_bytes(b"\x1f\x8b\x08\x00\x00\x00\x00\x00\x00\xff")
        with chunk.open("ab") as output:
            k = output.tell() - 10
            if k < packed:
                fetch(archive, begin + k, packed - k, output)
            if output.tell() == 10 + packed:
                output.write(struct.pack("<II", crc, n))
            assert output.tell() == packed + 18
        target = chunk
    else:
        target = f
    with gzip.open(target, "rb") as csv:
        check = hashlib.sha256()
        length = 0
        while b := csv.read(131072):
            length += len(b)
            check.update(b)
        assert length == n
    print(key, n, check.hexdigest(), flush=True)
    if target != f:
        target.replace(f)


def main():
    cli = ArgumentParser()
    cli.add_argument("folder", type=Path)
    cli.add_argument("--only", choices=members)
    opts = cli.parse_args()
    d = opts.folder
    d.mkdir(exist_ok=True, parents=True)
    anatomy = d / "connectomics.zip"
    if not anatomy.exists():
        with requests.get(
            entry + "connectomics.zip/content", stream=True, timeout=40
        ) as data:
            chunk = data.raw.read(44031)
            assert len(chunk) == 44030
            anatomy.write_bytes(chunk)
    assert (
        hashlib.md5(anatomy.read_bytes(), usedforsecurity=False).hexdigest()
        == "1d77943d8f6124bcdc1b1cc9e0d8154b"
    )
    for x in members:
        if opts.only and opts.only != x:
            continue
        member(d, x)


if __name__ == "__main__":
    main()
