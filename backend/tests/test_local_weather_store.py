import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import local_weather_store


def assessment(risk_tier="high", created_at="2026-12-06T15:00:00+00:00"):
    return {
        "location_name": "Test Farm",
        "latitude": 20.0,
        "longitude": 78.0,
        "risk_score": 82.0,
        "risk_tier": risk_tier,
        "weather_features": {"humidity_pct": 70.0},
        "feature_drivers": [{"feature": "humidity_pct"}],
        "mitigation_advice": "Check the local weather advisory.",
        "created_at": created_at,
    }


class LocalWeatherStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_directory.name) / "weather.db"
        self.path_patcher = patch.object(
            local_weather_store, "DATABASE_PATH", self.database_path
        )
        self.path_patcher.start()
        local_weather_store.initialize_local_weather_store()

    def tearDown(self):
        self.path_patcher.stop()
        self.temp_directory.cleanup()

    def test_high_risk_assessment_creates_location_alert(self):
        local_weather_store.save_climate_assessment(assessment(), create_alert=True)

        alerts = local_weather_store.get_location_alerts("test farm")
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["severity"], "high")
        self.assertEqual(alerts[0]["risk_score"], 82.0)
        self.assertEqual(
            alerts[0]["feature_drivers"],
            [{"feature": "humidity_pct"}],
        )

    def test_non_high_risk_assessment_does_not_create_alert(self):
        local_weather_store.save_climate_assessment(
            assessment(risk_tier="moderate"),
            create_alert=False,
        )

        self.assertEqual(local_weather_store.get_location_alerts("Test Farm"), [])

    def test_high_risk_alerts_are_deduplicated_per_location_and_hour(self):
        local_weather_store.save_climate_assessment(
            assessment(created_at="2026-12-06T15:00:00+00:00"),
            create_alert=True,
        )
        local_weather_store.save_climate_assessment(
            assessment(created_at="2026-12-06T15:30:00+00:00"),
            create_alert=True,
        )

        alerts = local_weather_store.get_location_alerts("Test Farm")
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["created_at"], "2026-12-06T15:30:00+00:00")


if __name__ == "__main__":
    unittest.main()
