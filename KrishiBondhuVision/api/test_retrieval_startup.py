"""Optional persistence must not delay the default lexical retrieval path."""
import unittest
from unittest.mock import patch

from .rag import store


class RetrievalStartupTests(unittest.TestCase):
    def test_default_retrieval_never_initialises_chroma(self):
        with (patch.dict("os.environ", {"RAG_VECTOR_STORE": "python"}),
              patch("api.rag.vector_store.VectorStore") as vector_store):
            self.assertIsNone(store._vs())
            self.assertTrue(store.retrieve("rice blast"))
        vector_store.assert_not_called()

    def test_failed_graph_seed_does_not_become_an_available_database(self):
        with (patch.object(store, "_GRAPH_TRIED", False),
              patch.object(store, "_GRAPH_DB", None),
              patch("api.graph.ensure", return_value=False) as ensure):
            self.assertIsNone(store._graph_db())
            self.assertIsNone(store._graph_db())
        ensure.assert_called_once()


if __name__ == "__main__":
    unittest.main()
