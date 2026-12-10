import unittest

from api.rag import store


class ChunkTests(unittest.TestCase):
    def test_variable_chunks_preserve_sections_and_source(self):
        self.assertTrue(callable(getattr(store, "chunk_text", None)), "Variable chunker is missing")
        text = ("Crop symptoms. Organic treatment: remove affected leaves promptly. "
                "Chemical treatment: consult a qualified advisor. Prevention: keep good drainage.")
        chunks = store.chunk_text(text, max_words=12)
        self.assertEqual(" ".join(chunks), text)
        self.assertGreater(len({len(chunk.split()) for chunk in chunks}), 1)
        self.assertTrue(all(len(chunk.split()) <= 12 for chunk in chunks))
        self.assertFalse(any("Organic treatment:" in c and "Chemical treatment:" in c for c in chunks))

    def test_oversized_sentence_is_bounded_without_losing_words(self):
        self.assertTrue(callable(getattr(store, "chunk_text", None)), "Variable chunker is missing")
        text = " ".join(f"word{i}" for i in range(17)) + "."
        chunks = store.chunk_text(text, max_words=6)
        self.assertEqual(" ".join(chunks), text)
        self.assertEqual([len(c.split()) for c in chunks], [6, 6, 5])

    def test_duplicate_removal_preserves_different_doses(self):
        self.assertTrue(callable(getattr(store, "deduplicate_passages", None)), "Deduplication is missing")
        passages = [
            {"doc": "rice_blast", "text": "Check leaves. Remove affected leaves."},
            {"doc": "rice_blast", "text": "CHECK leaves!  Remove affected leaves."},
            {"doc": "rice_blast", "text": "Neem oil 5 ml/L."},
            {"doc": "rice_blast", "text": "Neem oil 6 ml/L."},
        ]
        self.assertEqual(store.deduplicate_passages(passages), [passages[0], passages[2], passages[3]])


if __name__ == "__main__":
    unittest.main()
