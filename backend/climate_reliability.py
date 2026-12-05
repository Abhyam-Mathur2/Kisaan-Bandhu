"""Reliability checks for weather-stress proxy predictions."""

from datetime import datetime, timezone


FEATURE_RANGES = {
    "temperature_anomaly_c": (-30.0, 30.0),
    "precipitation_24h_mm": (0.0, 500.0),
    "precipitation_5d_mm": (0.0, 1500.0),
    "humidity_pct": (0.0, 100.0),
    "wind_speed_ms": (0.0, 100.0),
}
EXPECTED_CONTEXT = ("historical_context", "soil_data", "satellite_data")


def assess_reliability(
    features,
    observed_at=None,
    feature_ranges=None,
    available_context=(),
    now=None,
):
    """Assess input reliability independently of the model's predicted probability."""
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    missing_features = [name for name in FEATURE_RANGES if name not in features]
    invalid_features = []
    ranges = feature_ranges or {}
    for name, value in features.items():
        bounds = FEATURE_RANGES.get(name)
        if bounds is None:
            continue
        try:
            numeric_value = float(value)
        except (TypeError, ValueError):
            invalid_features.append(name)
            continue
        if not bounds[0] <= numeric_value <= bounds[1]:
            invalid_features.append(name)

    missing_context = [name for name in EXPECTED_CONTEXT if name not in available_context]
    missing_indicators = missing_features + missing_context
    completeness_denominator = len(FEATURE_RANGES) + len(EXPECTED_CONTEXT)
    completeness = (
        len(FEATURE_RANGES) - len(missing_features)
        + len(EXPECTED_CONTEXT) - len(missing_context)
    ) / completeness_denominator

    freshness = {
        "status": "unknown",
        "observed_at": None,
        "age_hours": None,
    }
    if observed_at is not None:
        if isinstance(observed_at, (int, float)):
            try:
                timestamp = datetime.fromtimestamp(observed_at, tz=timezone.utc)
            except (OverflowError, OSError, ValueError):
                timestamp = None
        elif isinstance(observed_at, datetime):
            timestamp = observed_at
            if timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            timestamp = timestamp.astimezone(timezone.utc)
        elif isinstance(observed_at, str):
            try:
                timestamp = datetime.fromisoformat(
                    observed_at.replace("Z", "+00:00")
                )
            except ValueError:
                timestamp = None
            if timestamp is not None and timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            if timestamp is not None:
                timestamp = timestamp.astimezone(timezone.utc)
        else:
            timestamp = None
        if timestamp is not None:
            age_hours = (now - timestamp).total_seconds() / 3600
            freshness = {
                "status": (
                    "future" if age_hours < -0.5 else
                    "fresh" if age_hours <= 6 else
                    "aging" if age_hours <= 24 else
                    "stale"
                ),
                "observed_at": timestamp.isoformat(),
                "age_hours": round(max(0.0, age_hours), 2),
            }

    out_of_distribution = []
    for name, value in features.items():
        limits = ranges.get(name)
        if limits is None or name in invalid_features:
            continue
        lower = limits.get("lower") if isinstance(limits, dict) else limits[0]
        upper = limits.get("upper") if isinstance(limits, dict) else limits[1]
        if float(value) < lower or float(value) > upper:
            out_of_distribution.append(name)

    reasons = []
    score = 1.0
    if missing_features:
        reasons.append("One or more required weather features are missing.")
        score -= 0.4
    if invalid_features:
        reasons.append("One or more weather features are outside physically valid ranges.")
        score -= 0.5
    if missing_context:
        reasons.append(
            "Historical, soil, and satellite context are not available to this proxy model."
        )
        score -= 0.2
    if freshness["status"] == "unknown":
        reasons.append("Weather observation time is unavailable.")
        score -= 0.1
    elif freshness["status"] == "aging":
        reasons.append("Weather observation is more than 6 hours old.")
        score -= 0.15
    elif freshness["status"] == "stale":
        reasons.append("Weather observation is more than 24 hours old.")
        score -= 0.35
    elif freshness["status"] == "future":
        reasons.append("Weather observation timestamp is in the future.")
        score -= 0.5
    if out_of_distribution:
        reasons.append("Inputs fall outside the model's observed training range.")
        score -= min(0.35, 0.15 * len(out_of_distribution))
    if not ranges:
        reasons.append("Training feature ranges are unavailable; OOD checks could not run.")
        score -= 0.1

    score = round(max(0.0, min(1.0, score)), 3)
    if (
        missing_features
        or invalid_features
        or freshness["status"] in {"stale", "future"}
    ):
        tier = "insufficient_data"
    elif score >= 0.9:
        tier = "high"
    elif score >= 0.6:
        tier = "moderate"
    else:
        tier = "low"
    if not reasons:
        reasons.append("All supplied inputs passed the configured reliability checks.")

    return {
        "tier": tier,
        "data_completeness": round(completeness, 3),
        "data_freshness": freshness,
        "prediction_confidence": score,
        "insufficient_data": tier == "insufficient_data",
        "missing_indicators": missing_indicators,
        "invalid_indicators": invalid_features,
        "out_of_distribution_indicators": out_of_distribution,
        "out_of_distribution_check_available": bool(ranges),
        "explanation": " ".join(reasons),
    }
