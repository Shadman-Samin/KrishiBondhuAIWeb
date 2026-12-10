"""Offline contract checks; optional evidence validation is not a mocked SDK run."""
import importlib.util
import json
from pathlib import Path
import sys
import socket
import unittest

SCRIPT = Path(__file__).with_name("agent_workbench.py")


class WorkbenchTest(unittest.TestCase):
    def test_local_config_and_existing_grounding(self):
        self.assertTrue(SCRIPT.is_file(), "workbench implementation is missing")
        spec = importlib.util.spec_from_file_location("agent_workbench", SCRIPT)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.assertEqual(module.BASE_URL, "http://127.0.0.1:11434/v1")
        self.assertEqual(module.MODEL, "qwen2.5:0.5b")
        self.assertEqual(module.MAX_TOKENS, 150)
        passage = module.grounding()
        self.assertIn("Clear drainage channels before monsoon.", passage)
        self.assertLess(len(passage.split()), 60)

    def test_external_network_is_denied_before_sdk_imports(self):
        spec = importlib.util.spec_from_file_location("agent_workbench", SCRIPT)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        module.local_only()
        with self.assertRaisesRegex(OSError, "non-loopback"):
            socket.getaddrinfo("example.com", 443)
        with socket.socket() as connection:
            with self.assertRaisesRegex(OSError, "non-loopback"):
                connection.connect(("1.1.1.1", 443))
        self.assertTrue(socket.getaddrinfo("127.0.0.1", 11434))


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--evidence":
        for filename in sys.argv[2:]:
            record = json.loads(Path(filename).read_text(encoding="utf-8"))
            assert record["success"] is True, record.get("error")
            assert record["response"].strip()
            assert record["base_url"] == "http://127.0.0.1:11434/v1"
            assert record["max_output_tokens"] == 150
            assert record["versions"] and record["command"]
            assert record["network_policy"] == "loopback-only"
            print("PASS genuine-run evidence:", record["framework"], filename)
    else:
        unittest.main()
