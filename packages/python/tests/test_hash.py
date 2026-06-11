"""Unit tests for proof_of_x.hash (SPEC §3.1–§3.2)."""

import unicodedata
import unittest

from proof_of_x import hash_content


class HashContentTests(unittest.TestCase):
    def test_empty_all_fields(self):
        # Hash input is the two separators: [0x7C, 0x7C].
        self.assertEqual(
            hash_content("", "", ""),
            "565d240f5343e625ae579a4d45a770f1f02c6368b5ed4d06da4fbe6f47c28866",
        )

    def test_typical_text_post(self):
        self.assertEqual(
            hash_content("Hello world.", "https://example.com/posts/1", "post-1"),
            "934b0a40de486d9b25e66531a6629c305dfc1cde6c521105f3e0725fd9c4804c",
        )

    def test_unicode_is_nfc_normalised(self):
        decomposed = "café"  # e + combining acute
        precomposed = "café"  # é
        self.assertNotEqual(decomposed, precomposed)  # genuinely different code points
        self.assertEqual(unicodedata.normalize("NFC", decomposed), precomposed)
        self.assertEqual(
            hash_content(decomposed, "", ""),
            "7cb6e9d6fe12de32b12ae80168b302cbd1eee830b9e718674b8aae07cf6e5b90",
        )
        # Both spellings hash identically once normalised.
        self.assertEqual(hash_content(decomposed, "", ""), hash_content(precomposed, "", ""))

    def test_media_commitment_appends_one_field(self):
        self.assertEqual(
            hash_content(
                "Photo of the launch.",
                "https://example.com/p/42",
                "42",
                "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
            ),
            "caef82aef22304dd655f711b53043847b5591ed33903631b117f9afb3e651438",
        )

    def test_none_media_differs_from_empty_media(self):
        # Omitting media (None) MUST NOT add a trailing separator; "" adds one.
        self.assertNotEqual(
            hash_content("a", "b", "c"),
            hash_content("a", "b", "c", ""),
        )

    def test_output_is_64_char_lowercase_hex(self):
        h = hash_content("anything", "", "")
        self.assertEqual(len(h), 64)
        self.assertEqual(h, h.lower())
        int(h, 16)  # raises if not hex


if __name__ == "__main__":
    unittest.main()
