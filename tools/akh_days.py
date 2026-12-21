"""Use the unmodified observer with a single input contrast in its factory."""
from pathlib import Path
import hashlib, subprocess, sys, json

root = Path(__file__).resolve().parents[1]
original = (root / "night/extended.mjs").read_bytes()


def version(half=False):
    h = hashlib.sha256(original)
    for path in (
        ["tools/akh_days.py", "dimming/half.mjs", "dimming/HALF.md"]
        if half
        else [
            "tools/akh_days.py",
            "dimming/AKH_DAYS.md",
            "dimming/extra.mjs",
            "dimming/EXTRA.md",
        ]
    ):
        h.update((root / path).read_bytes())
    return h.hexdigest()


if __name__ == "__main__":
    args = sys.argv[1:]
    half = "--half" in args
    if half:
        args.remove("--half")
    name = "half" if half else "extra"
    method = "halfDirect" if half else "removeDirect"
    label = "akh-half" if half else "akh-one"
    assert args and all(
        x in ["--check", "1-12-normal", "2-12-normal", "3-12-normal"] for x in args
    )
    if args != ["--check"]:
        subprocess.run(
            [
                sys.executable,
                "tools/extra_report.py",
                *(["--half"] if half else []),
                "--check",
            ],
            cwd=root,
            check=True,
        )
        assert all(
            json.loads((root / f"results/night/{name}/scores.json").read_bytes())[
                "tests"
            ].values()
        )
    src = original.decode()

    def replace(before, after):
        global src
        assert src.count(before) == 1
        src = src.replace(before, after)

    replace(
        "const code = sha(await readFile(new URL('./extended.mjs', import.meta.url)))",
        f"import {{{method}}} from '../dimming/{name}.mjs'\nconst code = '"
        + version(half)
        + "'",
    )
    key = "if (floorTest) assert.deepEqual(floor, await seal())"
    replace(key, f"assert.ok(floorTest)\nlocked.tag='{label}'\n" + key)
    key = "const w = assemble(new Habitat(structuredClone(spec.cfg)), locked.params)"
    replace(key, key + f"\n  {method}(w)")
    rc = subprocess.run(
        [
            "node",
            "--max-old-space-size=103",
            "--max-semi-space-size=2",
            "--input-type=module",
            "-",
            "--floor",
            *args,
        ],
        cwd=root / "night",
        input=src.encode(),
    ).returncode
    sys.exit(rc)
