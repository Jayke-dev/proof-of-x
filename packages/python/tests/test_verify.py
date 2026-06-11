"""Unit tests for proof_of_x.verify (SPEC §4) — all eight failure codes + success.

No network: a fake ``http_get`` returns crafted indexer responses.
"""

import base64
import unittest

from proof_of_x import hash_content, verify

# Canonical "typical-text-post" inputs (SPEC §8.2).
CONTENT = "Hello world."
URL = "https://example.com/posts/1"
RID = "post-1"
NS = "acme"
SENDER = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
HASH = hash_content(CONTENT, URL, RID)
NOTE = f"{NS}-proof:sha256:{HASH}"


def b64(s: bytes) -> str:
    return base64.b64encode(s).decode("ascii")


def make_get(status=200, txn="__valid__"):
    """Return an http_get stub yielding (status, body)."""
    if txn == "__valid__":
        txn = {
            "sender": SENDER,
            "confirmed-round": 12345678,
            "payment-transaction": {"receiver": SENDER, "amount": 0},
            "note": b64(NOTE.encode("utf-8")),
        }
    body = {"transaction": txn} if txn is not None else {}

    def _get(url):
        return status, body

    return _get


def base_kwargs(**over):
    kw = dict(
        content=CONTENT,
        canonical_url=URL,
        resource_id=RID,
        namespace=NS,
        expected_sender=SENDER,
        tx_id="TXID",
        indexer_url="https://idx.example/",
    )
    kw.update(over)
    return kw


class VerifyTests(unittest.TestCase):
    def test_valid(self):
        r = verify(http_get=make_get(), **base_kwargs())
        self.assertTrue(r["valid"])
        self.assertEqual(r["txn"]["sender"], SENDER)
        self.assertEqual(r["txn"]["confirmed_round"], 12345678)
        self.assertEqual(r["txn"]["note"], NOTE)

    def test_indexer_unreachable(self):
        def boom(url):
            raise OSError("connection refused")

        r = verify(http_get=boom, **base_kwargs())
        self.assertEqual(r, {"valid": False, "reason": "indexer-unreachable"})

    def test_tx_not_found_404(self):
        r = verify(http_get=make_get(status=404, txn=None), **base_kwargs())
        self.assertEqual(r["reason"], "tx-not-found")

    def test_tx_not_found_missing_transaction(self):
        r = verify(http_get=make_get(txn=None), **base_kwargs())
        self.assertEqual(r["reason"], "tx-not-found")

    def test_indexer_error_500(self):
        r = verify(http_get=make_get(status=500, txn=None), **base_kwargs())
        self.assertEqual(r["reason"], "indexer-error")

    def test_sender_mismatch(self):
        r = verify(http_get=make_get(), **base_kwargs(expected_sender="B" * 56))
        self.assertEqual(r["reason"], "sender-mismatch")

    def test_not_self_payment(self):
        txn = {
            "sender": SENDER,
            "payment-transaction": {"receiver": "C" * 56, "amount": 0},
            "note": b64(NOTE.encode()),
        }
        r = verify(http_get=make_get(txn=txn), **base_kwargs())
        self.assertEqual(r["reason"], "not-self-payment")

    def test_not_zero_payment(self):
        txn = {
            "sender": SENDER,
            "payment-transaction": {"receiver": SENDER, "amount": 1},
            "note": b64(NOTE.encode()),
        }
        r = verify(http_get=make_get(txn=txn), **base_kwargs())
        self.assertEqual(r["reason"], "not-zero-payment")

    def test_malformed_note(self):
        txn = {
            "sender": SENDER,
            "payment-transaction": {"receiver": SENDER, "amount": 0},
            "note": b64(b"\xff\xfe"),  # invalid UTF-8
        }
        r = verify(http_get=make_get(txn=txn), **base_kwargs())
        self.assertEqual(r["reason"], "malformed-note")

    def test_note_mismatch(self):
        txn = {
            "sender": SENDER,
            "payment-transaction": {"receiver": SENDER, "amount": 0},
            "note": b64(b"acme-proof:sha256:deadbeef"),
        }
        r = verify(http_get=make_get(txn=txn), **base_kwargs())
        self.assertEqual(r["reason"], "note-mismatch")

    def test_invalid_namespace_raises(self):
        with self.assertRaises(ValueError):
            verify(http_get=make_get(), **base_kwargs(namespace="-bad"))


if __name__ == "__main__":
    unittest.main()
