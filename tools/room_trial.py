"""Run the registered room-size control with the original long runner and sensors."""
import hashlib, sys, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
original = (root / "night/extended.mjs").read_bytes()


def version():
    h = hashlib.sha256(original)
    for p in ["dimming/ROOM.md", "tools/room_trial.py"]:
        h.update((root / p).read_bytes())
    return h.hexdigest()


if __name__ == "__main__":
    source = original.decode()
    # The existing entry point has no cfg argument. Reuse the observer,
    # registration, stepping, checkpoints and grading verbatim.
    key = "const code = sha(await readFile(new URL('./extended.mjs', import.meta.url)))"
    assert source.count(key) == 1
    source = source.replace(key, "const code = '" + version() + "'")
    key = "if (floorTest) assert.deepEqual(floor, await seal())"
    assert source.count(key) == 1
    source = source.replace(
        key,
        """assert.ok(floorTest)
locked.tag='room100'
for(const spec of locked.crossing){
 assert.equal(spec.cfg.limits,undefined)
 spec.cfg.limits={x:152,y:132,z:138}
}
"""
        + key,
    )
    key = "const w = assemble(new Habitat(structuredClone(spec.cfg)), locked.params)"
    assert source.count(key) == 1
    source = source.replace(
        key,
        key
        + """
assert.deepEqual(w.limits,{x:152,y:132,z:138})""",
    )
    source = source.replace(
        "cfg: scene(i, 1, 'normal')",
        "cfg: {...scene(i, 1, 'normal'),limits:{x:152,y:132,z:138}}",
    )
    args = sys.argv[1:]
    assert args and all(
        k in ["--check", "1-12-normal", "2-12-normal", "3-12-normal"] for k in args
    )
    completed = subprocess.run(
        [
            "node",
            "--max-old-space-size=112",
            "--max-semi-space-size=3",
            "--input-type=module",
            "-",
            "--floor",
            *args,
        ],
        input=source.encode(),
        cwd=root / "night",
    )
    sys.exit(completed.returncode)
