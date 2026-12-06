import asyncio
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import numpy as np
from fastapi import HTTPException
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")
os.environ.setdefault("GROQ_API_KEY", "test-groq-key")

import evaluate_baselines
from climate_reliability import assess_reliability
from schemas import ClimateRiskRequest

ORIGINAL_CWD = os.getcwd()
os.chdir(BACKEND_DIR)
import main
os.chdir(ORIGINAL_CWD)


FEATURES = {
    "temperature_anomaly_c": 1.0,
    "precipitation_24h_mm": 1.0,
    "precipitation_5d_mm": 5.0,
    "humidity_pct": 60.0,
    "wind_speed_ms": 2.0,
}


class FixedProbabilityModel:
    classes_ = np.asarray(["low", "moderate", "high"])

    def predict_proba(self, features):
        return np.tile([0.2, 0.6, 0.2], (len(features), 1))


def climate_bundle():
    return {
        "model": FixedProbabilityModel(),
        "feature_names": list(FEATURES),
        "class_names": ["low", "moderate", "high"],
        "feature_reference": dict(FEATURES),
        "feature_ranges": {
            key: {"lower": value - 10, "upper": value + 10}
            for key, value in FEATURES.items()
        },
        "model_version": "test-version",
    }


def climate_request(features=None, observed_at=None):
    return ClimateRiskRequest(
        location="Test farm",
        coordinates={"lat": 20.0, "lon": 78.0},
        weather_features=features or dict(FEATURES),
        current_weather={"dt": observed_at} if observed_at is not None else {},
    )


class ClimateReliabilityTests(unittest.TestCase):
    def test_feature_completeness_and_missing_context_are_explicit(self):
        assessment = assess_reliability(
            FEATURES,
            observed_at=datetime.now(timezone.utc),
            feature_ranges=climate_bundle()["feature_ranges"],
        )
        self.assertEqual(assessment["data_completeness"], 0.625)
        self.assertEqual(
            assessment["missing_indicators"],
            ["historical_context", "soil_data", "satellite_data"],
        )
        self.assertEqual(assessment["tier"], "moderate")
        self.assertFalse(assessment["insufficient_data"])

    def test_missing_and_invalid_features_are_insufficient(self):
        assessment = assess_reliability(
            {"temperature_anomaly_c": 100.0},
            observed_at=datetime.now(timezone.utc),
        )
        self.assertEqual(assessment["tier"], "insufficient_data")
        self.assertTrue(assessment["insufficient_data"])
        self.assertIn("humidity_pct", assessment["missing_indicators"])
        self.assertIn("temperature_anomaly_c", assessment["invalid_indicators"])

    def test_stale_data_and_out_of_distribution_inputs_are_flagged(self):
        old_time = datetime.now(timezone.utc) - timedelta(days=2)
        assessment = assess_reliability(
            FEATURES,
            observed_at=old_time,
            feature_ranges={
                **climate_bundle()["feature_ranges"],
                "humidity_pct": {"lower": 70.0, "upper": 90.0},
            },
        )
        self.assertEqual(assessment["data_freshness"]["status"], "stale")
        self.assertEqual(assessment["tier"], "insufficient_data")
        self.assertIn("humidity_pct", assessment["out_of_distribution_indicators"])

    def test_unknown_training_ranges_mark_ood_check_unavailable(self):
        assessment = assess_reliability(
            FEATURES, observed_at=datetime.now(timezone.utc)
        )
        self.assertFalse(assessment["out_of_distribution_check_available"])
        self.assertIn("OOD checks could not run", assessment["explanation"])


class ClimateEvaluationTests(unittest.TestCase):
    def test_calibrated_probabilities_are_valid_and_metrics_are_reported(self):
        rng = np.random.RandomState(42)
        x = rng.normal(size=(90, 4))
        y = np.asarray(["low", "moderate", "high"] * 30)
        estimator = RandomForestClassifier(n_estimators=20, random_state=42)
        calibrated = CalibratedClassifierCV(estimator=estimator, method="sigmoid", cv=3)
        calibrated.fit(x[:60], y[:60])
        probabilities = calibrated.predict_proba(x[60:])
        self.assertTrue(np.allclose(probabilities.sum(axis=1), 1.0))
        metrics = evaluate_baselines.climate_metrics(
            calibrated.predict(x[60:]),
            probabilities,
            y[60:],
            ["low", "moderate", "high"],
        )
        self.assertIn("per_class", metrics)
        self.assertIn("pr_auc_macro_ovr", metrics)
        self.assertIn("brier_score", metrics)
        self.assertIn("expected_calibration_error", metrics)
        self.assertEqual(set(metrics["per_class"]), {"low", "moderate", "high"})


class ClimateApiCompatibilityTests(unittest.TestCase):
    def setUp(self):
        main.MODEL_CACHE.clear()

    def predict(self, request):
        with (
            patch.object(main, "load_model_bundle", return_value=climate_bundle()),
            patch.object(main.local_weather_store, "save_climate_assessment"),
        ):
            return asyncio.run(main.predict_climate_risk(request))

    def test_valid_prediction_preserves_legacy_fields_and_adds_reliability(self):
        response = self.predict(
            climate_request(observed_at=datetime.now(timezone.utc).timestamp())
        )
        self.assertEqual(response["riskTier"], "moderate")
        self.assertEqual(response["riskScore"], response["risk_score"])
        self.assertEqual(response["severity_level"], "moderate")
        self.assertIn("drivers", response)
        self.assertIn("mitigationAdvice", response)
        self.assertEqual(response["prediction_target_type"], "weather_stress_proxy")
        self.assertEqual(response["risk_probabilities"]["moderate"], 0.6)
        self.assertEqual(response["model_version"], "test-version")
        self.assertEqual(response["reliability_tier"], "moderate")
        self.assertIn("explanation", response)

    def test_refreshed_artifact_runs_through_the_api(self):
        request = climate_request(
            observed_at=datetime.now(timezone.utc).timestamp()
        )
        with (
            patch.object(main.local_weather_store, "save_climate_assessment"),
        ):
            response = asyncio.run(main.predict_climate_risk(request))
        self.assertTrue(response["model_version"].startswith("climate-proxy-evaluation-v2-"))
        self.assertAlmostEqual(sum(response["risk_probabilities"].values()), 1.0)
        self.assertEqual(response["prediction_target_type"], "weather_stress_proxy")

    def test_missing_and_out_of_range_inputs_are_rejected(self):
        incomplete = dict(FEATURES)
        incomplete.pop("wind_speed_ms")
        with self.assertRaises(HTTPException) as missing:
            self.predict(climate_request(incomplete))
        self.assertEqual(missing.exception.status_code, 422)

        invalid = dict(FEATURES)
        invalid["temperature_anomaly_c"] = 100.0
        with self.assertRaises(HTTPException) as out_of_range:
            self.predict(climate_request(invalid))
        self.assertEqual(out_of_range.exception.status_code, 422)

    def test_climate_prediction_does_not_require_supabase(self):
        with (
            patch.object(main, "supabase_admin", None),
            patch.object(main, "load_model_bundle", return_value=climate_bundle()),
            patch.object(main.local_weather_store, "save_climate_assessment") as save,
        ):
            response = asyncio.run(
                main.predict_climate_risk(
                    climate_request(
                        observed_at=datetime.now(timezone.utc).timestamp()
                    )
                )
            )

        self.assertIn("risk_tier", response)
        save.assert_called_once()

    def test_stale_weather_is_returned_with_insufficient_data_flag(self):
        timestamp = (datetime.now(timezone.utc) - timedelta(days=2)).timestamp()
        response = self.predict(climate_request(observed_at=timestamp))
        self.assertEqual(response["data_freshness"]["status"], "stale")
        self.assertTrue(response["insufficient_data"])
        self.assertEqual(response["reliability_tier"], "insufficient_data")

    def test_missing_model_artifact_returns_service_unavailable(self):
        with tempfile.TemporaryDirectory() as directory:
            missing_path = os.path.join(directory, "not-installed.joblib")
            with patch.dict(main.MODEL_PATHS, {"climate": Path(missing_path)}):
                with self.assertRaises(HTTPException) as missing:
                    main.load_model_bundle("climate")
        self.assertEqual(missing.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
