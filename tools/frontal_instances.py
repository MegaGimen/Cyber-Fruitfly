"""Extract MaleCNS instance names in graph index order, one record batch at a time."""

import csv
import sys
from pathlib import Path

import pyarrow as pa
from pyarrow import ipc

root = Path(__file__).resolve().parents[1]
annotation = root / "doomfly/connectome_data/malecns_v1/annotations.feather"
with (
    (root / "native_fly/graph/nodes.csv").open() as stream,
    pa.memory_map(str(annotation), "r") as source,
):
    items = csv.DictReader(stream)
    columns = ["status", "bodyId", "instance"]
    layout = ipc.open_file(source).schema
    pick = ipc.IpcReadOptions(
        included_fields=[layout.get_field_index(k) for k in columns], use_threads=False
    )
    data = ipc.open_file(source, options=pick)
    n = 0
    for i in range(data.num_record_batches):
        batch = data.get_batch(i)
        for status, body, name in zip(
            *(batch.column(field).to_pylist() for field in columns), strict=True
        ):
            if status != "Traced":
                continue
            assert int(next(items)["bodyId"]) == body
            print(name or "", file=sys.stdout)
            n += 1
    assert n == 165122 and next(items, None) is None
