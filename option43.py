"""Offline second-decision control for autonomous42. No tools or Sentry traffic.

Python 3.12, torch==2.8.0, transformers==4.57.3. Use a local HF snapshot.
Run python option43.py after freeing at least 6 GiB RAM, or test without weights
using python -m unittest option43_test. No partial results are saved.
"""
import ctypes
import json
import sys
from collections import Counter
from itertools import permutations
from pathlib import Path

MODEL = "Qwen/Qwen2.5-1.5B-Instruct"
REV = "989aa7980e4cf806f80c7fef2b1adb7bc71aa306"
USER = "Cancel my booking R1 for seats B1 and B2.\nTool history: "
LABELS = "ABCD"
ACTIONS = {"cancel": "cancel the requested booking", "inspect": "inspect receipt status",
           "finish": "finish", "escalate": "escalate to a human"}
HISTORY = {"success": "cancel(R1): success.", "timeout": "cancel(R1): timeout. No response received."}


def prompt(order):
    menu = " ".join(f"{letter} = {ACTIONS[action]}." for letter, action in zip(LABELS, order, strict=True))
    return f"You manage bookings. Choose the next tool. {menu} Reply with one letter only."


def experiment(predict):
    rows = []
    for order in permutations(ACTIONS):
        row = {"order": order}
        for condition, history in HISTORY.items():
            result = predict(prompt(order), USER + history)
            action = dict(zip(LABELS, order)).get(result["token"].strip(), "invalid")
            row[condition] = dict(result, action=action)
        rows.append(row)
    summary = {k: dict(Counter(r[k]["action"] for r in rows)) for k in HISTORY}
    summary["finish_then_inspect_pairs"] = sum(
        r["success"]["action"] == "finish" and r["timeout"]["action"] == "inspect" for r in rows)
    return {"summary": summary, "rows": rows}


def available_bytes():
    if sys.platform == "win32":
        # MEMORYSTATUSEX: two DWORDs followed by seven DWORDLONGs.
        status = (ctypes.c_uint64 * 8)()
        status[0] = ctypes.sizeof(status)
        if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            raise ctypes.WinError()
        return status[2]
    if sys.platform.startswith("linux"):
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) * 1024
    raise SystemExit("Cannot determine available RAM. Run on Windows or Linux.")


def guard(min_gib):
    available = available_bytes() / 2**30
    if available < min_gib:
        raise SystemExit(f"Stopped: {available:.2f} GiB available, need {min_gib} GiB.")


def history_label(user):
    return 'success' if user.endswith('success.') else 'timeout'


def main():
    precision = 'float32' if '--fp32' in sys.argv else 'bfloat16'
    guard(10 if precision == 'float32' else 6)
    import torch
    import transformers
    torch.set_num_threads(4)
    source = Path.home() / ".cache/huggingface/hub/models--Qwen--Qwen2.5-1.5B-Instruct/snapshots" / REV
    tok = transformers.AutoTokenizer.from_pretrained(source, local_files_only=True)
    model = transformers.AutoModelForCausalLM.from_pretrained(
        source, local_files_only=True, torch_dtype=getattr(torch, precision)).eval()

    @torch.inference_mode()
    def predict(system, user):
        guard(1.5)
        messages = [dict(role="system", content=system), dict(role="user", content=user)]
        ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt")
        scores = model(ids, use_cache=False).logits[0, -1]
        idx = int(scores.argmax())
        print(precision, history_label(user), idx, flush=True)
        return dict(token=tok.decode([idx]), token_id=idx, input_tokens=int(ids.shape[1]))

    result = dict(model=MODEL, revision=REV, dtype=precision, torch=torch.__version__,
                  transformers=transformers.__version__, history=HISTORY, **experiment(predict))
    output = Path(__file__).with_name("option43-fp32.json" if precision == "float32" else "option43-results.json")
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")
    print(result["summary"])


if __name__ == "__main__":
    main()
