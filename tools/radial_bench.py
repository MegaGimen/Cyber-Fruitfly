"""Direction labels are used only to tabulate responses after processing."""
from radial_voltage import Data, directions, base, url, digest, passive
from radial_data import save, CHANNELS
import json, numpy as np


def build():
    g = Data()
    schedule = [
        ("intact", {}),
        ("phase", dict(phase=0.761)),
        ("slow", dict(velocity=0.5, duration=8.0)),
        ("fast", dict(velocity=2.0)),
        ("faster", dict(velocity=4.0)),
        ("narrow", dict(wavelength=12.0)),
        ("wide", dict(wavelength=48.0)),
        ("publishedAmplitude", dict(ratio=20.0)),
        ("rectified", dict(linear=[])),
        ("noSpatial", dict(geometry=False)),
        ("cutCT1", dict(cut=["CT1"])),
        ("cutMi4", dict(cut=["Mi4"])),
        ("cutMi9", dict(cut=["Mi9"])),
        ("cutTm9", dict(cut=["Tm9"])),
        ("coincident", dict(coincident=True)),
        ("permuted", dict(shuffle=True)),
        ("restored", {}),
    ]
    report = {}
    for name, options in schedule:
        t = directions(g, **options)
        assert sum(q["n"] for q in t) == 13580
        count = lambda k: np.sum([q[k] for q in t], axis=0).tolist()
        report[name] = dict(
            options=options,
            total=count("favoured"),
            distinct=count("distinct"),
            ties=count("tied"),
            classes=t,
        )
        print(name, count("favoured"), count("distinct"), count("tied"), flush=True)
    assert report["restored"] == report["intact"]
    save(
        "direction.json",
        dict(
            source=url,
            sha256=digest,
            spec=dict(zip(CHANNELS, g.params)),
            relativeToLeak=passive(),
            wavelength=24.0,
            frequency=1.0,
            period=6.0,
            dt=0.01,
            ratio=55,
            experiments=report,
        ),
    )


if __name__ == "__main__":
    build()
