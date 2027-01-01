#!/usr/bin/env python3
"""Valida modelos, IDs e igualdad de fuentes/ZIP sin API ni dependencias externas."""
import json
import pathlib
import unittest
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / "motor-n8n" / "workflows" / "kgf"
ZIP = ROOT / "public" / "descargas" / "4n4-windows.zip"
EXPECTED_IDS = {
    "01": "n4kgf01convfactu",
    "02": "n4kgf02solicitud",
    "03": "n4kgf03chatbotia",
    "04": "n4kgf04chatherra",
    "05": "n4kgf05redactorc",
    "06": "n4kgf06clasifica",
    "07": "n4kgf07pideclaud",
}
EXPECTED_AI = {"03", "04", "05", "06"}
MODEL_NODE = "@n8n/n8n-nodes-langchain.lmChatOpenAi"


class ExampleTests(unittest.TestCase):
    def test_models_and_ids(self):
        files = sorted(WORKFLOWS.glob("*.json"))
        self.assertEqual(len(files), 7)
        seen = set()
        model_files = set()
        for file in files:
            key = file.name[:2]
            self.assertNotIn(key, seen)
            seen.add(key)
            data = file.read_text(encoding="utf-8")
            self.assertNotIn("gpt-4o-mini", data, file.name)
            workflow = json.loads(data)
            self.assertEqual(workflow["id"], EXPECTED_IDS[key])
            models = [n for n in workflow["nodes"] if n["type"] == MODEL_NODE]
            if key not in EXPECTED_AI:
                self.assertFalse(models, file.name)
                continue
            model_files.add(key)
            self.assertEqual(len(models), 1, file.name)
            node = models[0]
            self.assertEqual(node["typeVersion"], 1.2)
            self.assertEqual(node["credentials"]["openAiApi"]["id"], "n4credopenai0001")
            self.assertEqual(node["parameters"]["model"]["value"], "gpt-6-luna")
            self.assertEqual(node["parameters"]["model"]["cachedResultName"], "gpt-6-luna")
            options = node["parameters"]["options"]
            self.assertEqual(json.loads(options["extraBody"])["reasoning_effort"], "none")
            self.assertNotIn("reasoningEffort", options)
        self.assertEqual(seen, set(EXPECTED_IDS))
        self.assertEqual(model_files, EXPECTED_AI)

    def test_windows_zip_matches_sources(self):
        with zipfile.ZipFile(ZIP) as archive:
            self.assertIsNone(archive.testzip())
            expected = {}
            for source in WORKFLOWS.glob("*.json"):
                expected["4n4-windows/flujos/kgf/" + source.name] = source
            for source in (ROOT / "windows").iterdir():
                if source.suffix.lower() in {".bat", ".ps1", ".txt"}:
                    expected["4n4-windows/" + source.name] = source
            members = {entry.filename for entry in archive.infolist() if not entry.is_dir()}
            self.assertEqual(members, set(expected))
            for name, source in expected.items():
                content = source.read_bytes()
                if source.parent == ROOT / "windows":
                    content = content.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
                    if source.suffix.lower() == ".ps1":
                        self.assertTrue(content.startswith(b"\xef\xbb\xbf"), name)
                self.assertEqual(archive.read(name), content, name)


if __name__ == "__main__":
    unittest.main(verbosity=2)
