"""Generate standard git unified patches for reference and alternative solutions."""
import difflib
from pathlib import Path

root = Path(__file__).resolve().parent.parent
orig = (root / "workspace" / "miniprogram/pages/orders/orders.js").read_bytes().decode("utf-8").splitlines(keepends=True)

for name, src in [("reference.patch", "_ref_orders.js"), ("alternative.patch", "_alt_orders.js")]:
    new = (Path(__file__).parent / src).read_bytes().decode("utf-8").splitlines(keepends=True)
    diff = difflib.unified_diff(
        orig, new,
        fromfile="a/workspace/miniprogram/pages/orders/orders.js",
        tofile="b/workspace/miniprogram/pages/orders/orders.js",
        n=3,
    )
    out = Path(__file__).parent / name
    out.write_text("".join(diff), encoding="utf-8")
    print("wrote", out)
