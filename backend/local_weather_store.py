import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any, Dict, List


DATABASE_PATH = Path(__file__).resolve().parent / "local_data" / "weather.db"


def initialize_local_weather_store() -> None:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DATABASE_PATH, timeout=10)) as connection:
        with connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS climate_risk_assessments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    location_name TEXT NOT NULL COLLATE NOCASE,
                    latitude REAL NOT NULL,
                    longitude REAL NOT NULL,
                    risk_score REAL NOT NULL,
                    risk_tier TEXT NOT NULL CHECK (risk_tier IN ('low', 'moderate', 'high')),
                    weather_features TEXT NOT NULL,
                    feature_drivers TEXT NOT NULL,
                    mitigation_advice TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS local_climate_assessments_location_created_at_idx
                    ON climate_risk_assessments (location_name, created_at DESC);

                CREATE TABLE IF NOT EXISTS weather_alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    location_name TEXT NOT NULL COLLATE NOCASE,
                    alert_type TEXT NOT NULL,
                    description TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    risk_score REAL NOT NULL,
                    feature_drivers TEXT NOT NULL,
                    event_key TEXT NOT NULL UNIQUE,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS local_weather_alerts_location_created_at_idx
                    ON weather_alerts (location_name, created_at DESC);
                """
            )


def save_climate_assessment(
    assessment: Dict[str, Any],
    create_alert: bool = False,
) -> None:
    with closing(sqlite3.connect(DATABASE_PATH, timeout=10)) as connection:
        with connection:
            connection.execute(
                """
                INSERT INTO climate_risk_assessments (
                    location_name, latitude, longitude, risk_score, risk_tier,
                    weather_features, feature_drivers, mitigation_advice, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    assessment["location_name"],
                    assessment["latitude"],
                    assessment["longitude"],
                    assessment["risk_score"],
                    assessment["risk_tier"],
                    json.dumps(assessment["weather_features"]),
                    json.dumps(assessment["feature_drivers"]),
                    assessment["mitigation_advice"],
                    assessment["created_at"],
                ),
            )

            if not create_alert:
                return

            event_key = hashlib.sha256(
                (
                    f"{assessment['location_name'].casefold()}|"
                    f"{assessment['created_at'][:13]}"
                ).encode("utf-8")
            ).hexdigest()
            connection.execute(
                """
                INSERT INTO weather_alerts (
                    location_name, alert_type, description, severity, risk_score,
                    feature_drivers, event_key, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(event_key) DO UPDATE SET
                    description = excluded.description,
                    risk_score = excluded.risk_score,
                    feature_drivers = excluded.feature_drivers,
                    created_at = excluded.created_at
                """,
                (
                    assessment["location_name"],
                    "High weather stress",
                    assessment["mitigation_advice"],
                    "high",
                    assessment["risk_score"],
                    json.dumps(assessment["feature_drivers"]),
                    event_key,
                    assessment["created_at"],
                ),
            )


def get_location_alerts(location: str) -> List[Dict[str, Any]]:
    with closing(sqlite3.connect(DATABASE_PATH, timeout=10)) as connection:
        connection.row_factory = sqlite3.Row
        rows = connection.execute(
            """
            SELECT id, location_name, alert_type, description, severity,
                   risk_score, feature_drivers, created_at
            FROM weather_alerts
            WHERE location_name = ? COLLATE NOCASE
            ORDER BY created_at DESC
            LIMIT 100
            """,
            (location.strip(),),
        ).fetchall()

    return [
        {
            **dict(row),
            "feature_drivers": json.loads(row["feature_drivers"]),
        }
        for row in rows
    ]
