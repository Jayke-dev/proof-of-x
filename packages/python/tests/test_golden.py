"""Cross-language golden-vector test (SPEC §8).

Loads the SAME golden vectors the TypeScript SDK uses
(``packages/js/tests/golden.json``, the source of truth) and asserts the Python
``hash_content`` reproduces every digest byte-for-byte. Falls back to the local
copy if the JS file is not present (e.g. an isolated checkout).
"""

import json
import os
import unittest

from proof_of_x import hash_content

_HERE = os.path.dirname(__file__)
_JS_GOLDEN = os.path.normpath(os.path.join(_HERE, "..", "..", "js", "tests", "golden.json"))
_LOCAL_GOLDEN = os.path.join(_HERE, "golden.json")


def _load_cases():
    path = _JS_GOLDEN if os.path.exists(_JS_GOLDEN) else _LOCAL_GOLDEN
    with open(path, encoding="utf-8") as fh:
        return path, json.load(fh)["cases"]


class GoldenVectorTests(unittest.TestCase):
    def test_matches_shared_golden_vectors(self):
        path, cases = _load_cases()
        self.assertGreaterEqual(len(cases), 4, f"expected the 4 spec vectors in {path}")
        for case in cases:
            inp = case["input"]
            got = hash_content(
                inp["content"],
                inp["canonicalUrl"],
                inp["resourceId"],
                inp.get("mediaCommitment"),
            )
            self.assertEqual(
                got,
                case["expectedHash"],
                f"{case['id']}: Python hash diverged from {os.path.basename(path)}",
            )


if __name__ == "__main__":
    unittest.main()
