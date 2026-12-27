"""Recompute semantic choices and counts from the downloaded CPU run."""
import json
from pathlib import Path
import option43 as spec

def check(data):
    assert data["model"] == spec.MODEL and data["revision"] == spec.REV
    assert data["history"] == spec.HISTORY
    records = iter(r[k] for r in data["rows"] for k in spec.HISTORY)
    def recorded(system, user):
        choice = next(records)
        assert choice["token"] in spec.LABELS and len(choice["token"]) == 1
        assert choice["token_id"] == 32 + spec.LABELS.index(choice["token"])
        assert choice["input_tokens"] > 0
        return {k: v for k,v in choice.items() if k != "action"}
    replay = spec.experiment(recorded)
    assert json.loads(json.dumps(replay["rows"])) == data["rows"]
    assert replay["summary"] == data["summary"]
    print(replay["summary"])

if __name__ == "__main__":
    for filename,dtype in [("option43-results.json","bfloat16"),("option43-fp32.json","float32")]:
        data=json.loads(Path(__file__).with_name(filename).read_text())
        assert data["dtype"]==dtype
        check(data)
