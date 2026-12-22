"""Reference display for JS tests. One stimulus in memory at a time."""
from loom_display import Display
from radial_voltage import Data
import sys
import numpy as np


def stream(f):
    d = Display(Data())
    for j in range(33):
        x = d.image(j)
        f.write(x.astype("<f4").tobytes())


if __name__ == "__main__":
    with open(sys.argv[1], "wb") as f:
        stream(f)
