"""Offline integrity checks for the published example. No model or SDK needed."""
import json
import sqlite3
from pathlib import Path


def verify(data):
    runs, captures = data["runs"], data["captures"]
    assert len(runs) == len(captures) == 3
    assert len({r["trace_id"] for r in runs}) == 3
    assert [(r["guard"], r["lost"]) for r in runs] == [(False, True), (True, True), (False, False)]
    assert data["tools"] == dict(A="cancel", B="inspect", C="finish", D="escalate")
    assert [s["action"] for s in runs[0]["steps"]] == ["cancel", "cancel"]
    assert [s["top"] for s in runs[0]["steps"]] == [s["top"] for s in runs[1]["steps"]]
    for run, tx in zip(runs, captures):
        assert run["trace_id"] == tx["trace_id"] and tx["op"] == "gen_ai.invoke_agent"
        spans = tx["spans"]
        assert len({s["span_id"] for s in spans}) == len(spans)
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE bookings(seats, customer, receipt)")
        db.execute("INSERT INTO bookings VALUES ('B1 B2','Ada','R1')")
        # SDK item formats have different timestamp precision. A child may
        # sort ahead of its parent. Rebuild that edge from IDs, not time.
        roots = [s for s in spans if s["parent_span_id"] == tx["root"]]
        children = [s for s in spans if s["parent_span_id"] != tx["root"]]
        queue = iter(s for s in roots if s["op"].startswith("gen_ai."))
        database = iter(s for s in roots if not s["op"].startswith("gen_ai."))

        def take(op):
            s = next(queue if op.startswith("gen_ai.") else database)
            assert s["op"] == op and s["parent_span_id"] == tx["root"]
            return s

        deleted = []
        assert len(run["steps"]) == 2
        for i, step in enumerate(run["steps"]):
            m = take("gen_ai.chat")["data"]
            assert m["gen_ai.usage.input_tokens"] == step["input"]
            assert m["gen_ai.usage.output_tokens"] == 1
            answer = step["top"][0]["token"]
            assert m["encore.answer"] == answer and data["tools"][answer] == step["action"]
            expected = "No calls yet." if not i else "cancel(R1): " + (
                "timeout. No response received." if run["lost"] else "success.")
            assert step["history"] == m["encore.observation"] == expected
            if step["action"] in ("finish", "escalate"):
                continue
            tool = take("gen_ai.execute_tool")
            assert tool["description"] == step["action"]
            if step["action"] == "inspect":
                continue
            sql, = [s for s in children if s["parent_span_id"] == tool["span_id"]]
            children.remove(sql)
            assert sql["op"] == "db.sql.query"
            prior = db.execute("SELECT receipt FROM bookings").fetchone()[0]
            q = "DELETE FROM bookings WHERE seats=? AND customer=?"
            args = ("B1 B2", "Ada")
            if run["guard"]:
                q += " AND receipt=?"
                args += ("R1",)
            assert sql["description"] == q
            rows = db.execute(q, args).rowcount
            assert sql["data"] == {"encore.target": "R1", "encore.prior": prior, "encore.rows": rows}
            assert rows == step["rows"]
            if rows:
                deleted.append(prior)
            if not i:
                take("encore.checkout")
                db.execute("INSERT INTO bookings VALUES ('B1 B2','Ada','R2')")
        left = db.execute("SELECT receipt FROM bookings").fetchone()
        db.close()
        final = left[0] if left else "none"
        assert run["removed"] == deleted and run["survivor"] == final
        assert take("db.read")["data"] == {"encore.removed": ",".join(deleted), "encore.survivor": final}
        assert next(queue, None) is None and next(database, None) is None and not children
    assert runs[2]["removed"] == ["R1", "R2"]
    assert runs[0]["removed"] == ["R1", "R2"] and runs[1]["survivor"] == "R2"


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable Python assertions")
    data = json.loads(Path(__file__).with_name("autonomous42.json").read_text(encoding="utf8"))
    verify(data)
    print("Three SDK trees, model decisions and SQLite replays agree.")
