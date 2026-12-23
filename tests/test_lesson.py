import base64
import unittest
from unittest.mock import patch

from core import local_ai
from core.llm_client import build_local_graph_from_text

POINT = {"label": "水的沸点", "summary": "在标准大气压下，水的沸点是100摄氏度。气压降低时水的沸点也会降低。"}


class LessonTests(unittest.TestCase):
    def test_short_course(self):
        text = "## 水的沸点\n" + POINT["summary"]
        graph = build_local_graph_from_text(text, "热学")
        self.assertEqual([n["label"] for n in graph["nodes"]], ["水的沸点"])

    def test_free_text_has_one_fallback(self):
        raw = "课堂笔记中只有单个很短的段落，没有现成的标题和主题行。"
        graph = build_local_graph_from_text(raw, "学习笔记")
        self.assertEqual(len(graph["nodes"]), 1)
        self.assertEqual(graph["nodes"][0]["source_quote"], raw)

    @patch.object(local_ai, "capabilities", return_value={"nli": True})
    def test_question_and_example_not_claims(self, _):
        for text in ["气压降低时水的沸点会升高吗？", "打个比方，气压降低时水的沸点像坐电梯。"]:
            self.assertEqual(local_ai.compare(POINT, text)["kind"], "unknown")

    @patch.object(local_ai, "capabilities", return_value={"nli": True})
    def test_quoted_source(self, _):
        self.assertEqual(local_ai.compare(POINT, "气压降低时水的沸点也会降低。")["kind"], "clear")

    def test_bad_pcm_rejected(self):
        for chunk in ("", "abc!", base64.b64encode(b"x").decode(), "a" * 530000):
            with self.assertRaises(ValueError):
                local_ai.transcribe(chunk)

    @unittest.skipUnless(local_ai.capabilities()["speech"], "Whisper not installed")
    def test_silence(self):
        self.assertEqual(local_ai.transcribe(base64.b64encode(bytes(32000)).decode()), "")

    @unittest.skipUnless(local_ai.capabilities()["nli"], "Local model not installed")
    def test_nli(self):
        result = local_ai.compare(POINT, "气压降低时水的沸点会升高。")
        self.assertEqual(result["kind"], "conflict")
        self.assertIn(result["fix"], POINT["summary"])
        self.assertEqual(result["quote"], "气压降低时水的沸点会升高")


if __name__ == "__main__":
    unittest.main()
