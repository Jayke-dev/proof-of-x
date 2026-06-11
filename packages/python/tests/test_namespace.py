"""Unit tests for proof_of_x.namespace (SPEC §3.3)."""

import unittest

from proof_of_x import is_valid_namespace, validate_namespace


class NamespaceTests(unittest.TestCase):
    def test_valid_namespaces(self):
        for ns in ["a", "tmm", "sk", "atl", "acme", "a1", "1a", "a-b", "abcdefghijklmnop"]:
            self.assertTrue(is_valid_namespace(ns), ns)

    def test_invalid_namespaces(self):
        for ns in [
            "",                    # empty
            "-a",                  # leading hyphen
            "A",                   # uppercase
            "tmm_proof",           # underscore
            "a b",                 # space
            "abcdefghijklmnopq",   # 17 chars
            "café",                # non-ASCII
            "a.b",                 # dot
        ]:
            self.assertFalse(is_valid_namespace(ns), ns)

    def test_validate_raises_with_spec_message(self):
        with self.assertRaises(ValueError) as ctx:
            validate_namespace("-bad")
        self.assertIn("/^[a-z0-9][a-z0-9-]{0,15}$/", str(ctx.exception))

    def test_validate_passes_silently(self):
        self.assertIsNone(validate_namespace("acme"))


if __name__ == "__main__":
    unittest.main()
