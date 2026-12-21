"""Use the unmodified observer with a single extra-input removal in its factory."""
from pathlib import Path
import hashlib, subprocess, sys, json

root = Path(__file__).resolve().parents[1]
original = (root / "night/extended.mjs").read_bytes()


def version():
    h = hashlib.sha256(original)
    for path in [
        "tools/akh_days.py",
        "dimming/AKH_DAYS.md",
        "dimming/extra.mjs",
        "dimming/EXTRA.md",
    ]:
        h.update((root / path).read_bytes())
    return h.hexdigest()


if __name__ == "__main__":
    args = sys.argv[1:]
    assert args and all(
        x in ["--check", "1-12-normal", "2-12-normal", "3-12-normal"] for x in args
    )
    if args != ["--check"]:
        subprocess.run(
            [sys.executable, "tools/extra_report.py", "--check"], cwd=root, check=True
        )
        assert all(
            json.loads((root / "results/night/extra/scores.json").read_bytes())[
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
        "import {removeDirect} from '../dimming/extra.mjs'\nconst code = '"
        + version()
        + "'",
    )
    key = "if (floorTest) assert.deepEqual(floor, await seal())"
    replace(key, "assert.ok(floorTest)\nlocked.tag='akh-one'\n" + key)
    key = "const w = assemble(new Habitat(structuredClone(spec.cfg)), locked.params)"
    replace(key, key + "\n  removeDirect(w)")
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
