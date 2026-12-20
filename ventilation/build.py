"""Rebuild fixed airflow and gas fields on one CPU without a running fly."""
import sys, tempfile, subprocess, json, time, resource, gzip, os
from pathlib import Path
from hashlib import sha256
from argparse import ArgumentParser

here = Path(__file__).resolve().parent
repo = here.parent
src = here / "solver.cc"
dest = repo / "results/life/ventilation"
parser = ArgumentParser()
parser.add_argument("--resume", action="store_true")
parser.add_argument("--check", action="store_true")
parser.add_argument("--binary", type=Path)
args = parser.parse_args()
assert sys.byteorder == "little"
dest.mkdir(parents=True, exist_ok=True)
ref = subprocess.check_output(
    [
        "node",
        "--max-old-space-size=60",
        "--input-type=module",
        "-e",
        """
import {weather,ambient}from './observe/world/weather.mjs'
import {diffusivity}from './observe/world/volatiles.mjs'
const env=weather(ambient({temperature:25,humidity:55,pressure:101.325,windX:-8,windY:-2.7}),0)
console.log(JSON.stringify([1e6*env.mu/env.rho,diffusivity(env.temperature,env.pressure)]))
""",
    ],
    cwd=repo,
)
nu, D = json.loads(ref)
version = sha256(src.read_bytes()).hexdigest()


def write(p, s):
    t = p.with_suffix(".part")
    t.write_bytes(s)
    t.replace(p)


with tempfile.TemporaryDirectory(prefix="chamber-wind-") as d:
    folder = Path(d)
    exe = args.binary or (folder / "flow")
    if not args.binary:
        subprocess.run(
            [
                os.getenv("CXX", "g++"),
                "-Wall",
                "-Wextra",
                "-O3",
                "-std=c++17",
                "-ffp-contract=off",
                src,
                "-o",
                exe,
            ],
            check=True,
        )
    for spacing in [1, 0.5]:
        for form in ["empty", "high", "wide"]:
            stem = form + ("-coarse" if spacing == 1 else "")
            info = dest / (stem + ".json")
            binary = dest / (stem + ".gz")
            if args.resume and not args.check and info.exists():
                v = json.loads(info.read_bytes())
                assert (
                    v["version"] == version
                    and v["field"]
                    == sha256(gzip.decompress(binary.read_bytes())).hexdigest()
                )
                continue
            work = folder / "field.bin"
            before = time.perf_counter()

            def cpu():
                s = resource.getrusage(resource.RUSAGE_CHILDREN)
                return s.ru_utime + s.ru_stime

            start = cpu()
            x = json.loads(
                subprocess.check_output(
                    [exe, form, str(spacing), str(nu), str(D), work]
                )
            )
            meta = dict(
                cpu=cpu() - start,
                seconds=time.perf_counter() - before,
                peakKiB=resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,
            )
            raw = work.read_bytes()
            x.update(version=version, field=sha256(raw).hexdigest())
            assert x["nx"] * x["ny"] * (4 * (4 + x["nz"]) + 1) == len(raw)
            if args.check:
                old = json.loads(info.read_bytes())
                for k, v in x.items():
                    assert old[k] == v, k
                assert gzip.decompress(binary.read_bytes()) == raw
            else:
                write(binary, gzip.compress(raw, compresslevel=6, mtime=0))
                x["performance"] = meta
                write(info, (json.dumps(x, indent=2) + "\n").encode())
            print(
                stem,
                x["flowSteps"],
                x["pressureSteps"],
                x["solveSteps"],
                x["residual"],
                x["divergence"],
                meta,
                flush=True,
            )
