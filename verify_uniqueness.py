import json
from pathlib import Path
root = Path(__file__).resolve().parent
ident = json.loads((root / "scenario_identity.json").read_text(encoding="utf-8"))
assert ident["problem_id"] == "#10984"
assert ident["scene"] == "广告投放"
assert "PulseAds" in ident["product_name"]
print("Uniqueness check PASS: #10984 / PulseAds / 广告投放")
