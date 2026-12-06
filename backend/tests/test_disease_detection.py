import asyncio
import io
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")
os.environ.setdefault("GROQ_API_KEY", "test-groq-key")

ORIGINAL_CWD = os.getcwd()
os.chdir(BACKEND_DIR)
import main
os.chdir(ORIGINAL_CWD)


def image_bytes():
    image = Image.new("RGB", (32, 32), (40, 100, 40))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


class DiseaseDetectionTests(unittest.TestCase):
    def analyze(self, contents):
        upload = UploadFile(filename="leaf.png", file=io.BytesIO(contents))
        return asyncio.run(main.detect_disease(upload))

    def test_near_threshold_grape_prediction_shows_candidate_but_stays_uncertain(self):
        with (
            patch.object(main, "model", object()),
            patch.object(
                main,
                "run_inference",
                return_value=("Grape___Black_rot", 0.4837, "pretrained_model"),
            ),
        ):
            result = self.analyze(image_bytes())

        self.assertEqual(result["status"], "uncertain")
        self.assertEqual(result["candidate_disease"], "Grape - Black rot")
        self.assertIn("Possible signs", result["symptoms"])
        self.assertIn("not a confirmed diagnosis", result["symptoms"])
        self.assertIn("confirm the disease", result["recommendation"])
        self.assertNotIn("fungicide", result["recommendation"].lower())

    def test_pretrained_grape_prediction_uses_disease_knowledge(self):
        with (
            patch.object(main, "model", object()),
            patch.object(
                main,
                "run_inference",
                return_value=("Grape___Black_rot", 0.5788, "pretrained_model"),
            ),
        ):
            result = self.analyze(image_bytes())

        self.assertEqual(result["status"], "success")
        self.assertEqual(result["disease"], "Grape - Black rot")
        self.assertEqual(result["disease_hindi"], "अंगूर का ब्लैक रॉट")
        self.assertEqual(result["source"], "pretrained_model")
        self.assertIn("circular", result["symptoms"])

    def test_confident_prediction_uses_local_disease_knowledge(self):
        with (
            patch.object(main, "model", object()),
            patch.object(
                main,
                "run_inference",
                return_value=("Tomato leaf bacterial spot", 0.91, "local_model_fallback"),
            ),
        ):
            result = self.analyze(image_bytes())

        self.assertEqual(result["status"], "success")
        self.assertEqual(result["disease"], "Tomato leaf bacterial spot")
        self.assertEqual(result["source"], "local_model_fallback")
        self.assertTrue(result["symptoms"])

    def test_invalid_image_is_rejected(self):
        with self.assertRaises(HTTPException) as raised:
            self.analyze(b"not an image")

        self.assertEqual(raised.exception.status_code, 400)

    def test_oversized_image_is_rejected(self):
        contents = b"x" * (5 * 1024 * 1024 + 1)
        with self.assertRaises(HTTPException) as raised:
            self.analyze(contents)

        self.assertEqual(raised.exception.status_code, 413)

    def test_missing_model_is_reported_instead_of_returning_random_prediction(self):
        with (
            patch.object(main, "pretrained_disease_model_load_attempted", True),
            patch.object(main, "pretrained_disease_model", None),
            patch.object(main, "model", None),
        ):
            with self.assertRaises(HTTPException) as raised:
                self.analyze(image_bytes())

        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
