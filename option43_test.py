import ast
import unittest
from pathlib import Path
from unittest.mock import patch

import option43 as exp


class ControlTests(unittest.TestCase):
    def test_original_prompt(self):
        source = Path(__file__).with_name("autonomous42.py").read_text(encoding="utf8")
        literals = {s.targets[0].id: ast.literal_eval(s.value) for s in ast.parse(source).body
                    if isinstance(s, ast.Assign) and isinstance(s.targets[0], ast.Name)
                    and s.targets[0].id in ("SYSTEM", "USER", "MODEL", "REV", "TOOLS")}
        self.assertEqual(exp.prompt(exp.ACTIONS), literals["SYSTEM"])
        self.assertEqual(dict(zip(exp.LABELS, exp.ACTIONS)), literals["TOOLS"])
        for name in ("USER", "MODEL", "REV"):
            self.assertEqual(getattr(exp, name), literals[name])

    def test_position_bias(self):
        calls = []
        def first(system, user):
            calls.append((system, user))
            return {"token": "A"}
        result = exp.experiment(first)
        self.assertEqual(len(calls), 48)
        self.assertEqual(len(set(calls)), 48)
        for k in exp.HISTORY:
            self.assertEqual(result["summary"][k], dict.fromkeys(exp.ACTIONS, 6))
        self.assertEqual(result["summary"]["finish_then_inspect_pairs"], 0)

    def test_decode(self):
        def semantic(system, user):
            action = "finish" if user.endswith("success.") else "inspect"
            return {"token": system.split(" = " + exp.ACTIONS[action] + ".")[0][-1]}
        self.assertEqual(exp.experiment(semantic)["summary"]["finish_then_inspect_pairs"], 24)
        for token in ("", "AB", "invalid"):
            result = exp.experiment(lambda *_: {"token": token})
            self.assertEqual(result["summary"]["timeout"], {"invalid": 24})

    def test_memory_guard(self):
        with patch.object(exp, "available_bytes", return_value=2**30):
            with self.assertRaises(SystemExit):
                exp.main()
