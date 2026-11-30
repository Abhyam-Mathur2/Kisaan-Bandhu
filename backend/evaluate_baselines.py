"""Benchmark and train the crop and climate-risk models used by the API."""

import argparse
import csv
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.tree import DecisionTreeClassifier


ROOT = Path(__file__).resolve().parent
MODEL_DIR = ROOT / "models"
RESULTS_PATH = ROOT / "evaluation_results.json"
CROP_DATASET_URL = "https://ndownloader.figshare.com/files/47707906"
CROP_DATASET_CITATION = (
    "Mali, S. (2024). Crop Recommendation dataset (v2). Figshare. "
    "https://doi.org/10.6084/m9.figshare.26308696.v2 (CC BY 4.0)"
)
NASA_POWER_ENDPOINT = "https://power.larc.nasa.gov/api/temporal/daily/point"
NASA_POWER_CITATION = "NASA POWER daily meteorological data (CC BY 4.0)"
CLIMATE_FEATURES = [
    "temperature_anomaly_c",
    "precipitation_24h_mm",
    "precipitation_5d_mm",
    "humidity_pct",
    "wind_speed_ms",
]
CROP_FEATURES = [
    "nitrogen",
    "phosphorus",
    "potassium",
    "ph",
    "temperature",
    "humidity",
    "rainfall",
]
INDIAN_AGRICULTURAL_LOCATIONS = [
    ("Punjab", 30.90, 75.85),
    ("Haryana", 29.06, 76.08),
    ("Uttar Pradesh", 26.85, 80.95),
    ("Rajasthan", 26.91, 75.79),
    ("Bihar", 25.60, 85.13),
    ("West Bengal", 22.57, 88.36),
    ("Maharashtra", 19.75, 75.71),
    ("Karnataka", 15.32, 75.71),
    ("Andhra Pradesh", 16.51, 80.64),
    ("Tamil Nadu", 11.02, 76.96),
]
CLIMATE_LABELS = ["low", "moderate", "high"]
USER_AGENT = "KisaanBandhuModelTraining/1.0"
LOGGER = logging.getLogger("evaluate_baselines")


def fetch_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Could not retrieve training data from {url}: {exc}") from exc


def load_crop_dataset():
    request = urllib.request.Request(CROP_DATASET_URL, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            rows = list(csv.DictReader(response.read().decode("utf-8-sig").splitlines()))
    except (urllib.error.URLError, TimeoutError, UnicodeDecodeError, csv.Error) as exc:
        raise RuntimeError(f"Could not download the Figshare crop dataset: {exc}") from exc

    required = {"N", "P", "K", "temperature", "humidity", "ph", "rainfall", "label"}
    if not rows or not required.issubset(rows[0]):
        raise RuntimeError(
            "The Figshare crop dataset is missing expected columns: "
            + ", ".join(sorted(required))
        )
    try:
        features = np.asarray(
            [
                [
                    float(row["N"]),
                    float(row["P"]),
                    float(row["K"]),
                    float(row["ph"]),
                    float(row["temperature"]),
                    float(row["humidity"]),
                    float(row["rainfall"]),
                ]
                for row in rows
            ],
            dtype=float,
        )
    except (TypeError, ValueError) as exc:
        raise RuntimeError("The Figshare crop dataset contains invalid feature values.") from exc

    labels = np.asarray([row["label"].strip().lower() for row in rows])
    if not np.isfinite(features).all() or np.any(labels == ""):
        raise RuntimeError("The Figshare crop dataset contains missing or non-finite values.")
    return features, labels


def class_probabilities(model, features, all_classes):
    probabilities = model.predict_proba(features)
    class_indices = {label: index for index, label in enumerate(model.classes_)}
    return np.column_stack(
        [
            probabilities[:, class_indices[label]]
            if label in class_indices
            else np.zeros(len(features))
            for label in all_classes
        ]
    )


def crop_metrics(model, features, labels, all_classes):
    probabilities = class_probabilities(model, features, all_classes)
    ranked = np.argsort(probabilities, axis=1)[:, -3:]
    return {
        "top_1_accuracy": float(accuracy_score(labels, model.predict(features))),
        "top_3_accuracy": float(
            np.mean([label in row for label, row in zip(labels, all_classes[ranked])])
        ),
        "macro_f1": float(f1_score(labels, model.predict(features), average="macro")),
    }


def climate_proxy_label(feature):
    """Create disclosed weather-stress proxy labels; these are not crop-loss observations."""
    anomaly = abs(feature["temperature_anomaly_c"])
    rain_5d = feature["precipitation_5d_mm"]
    humidity = feature["humidity_pct"]
    wind = feature["wind_speed_ms"]

    high_risk = (
        anomaly >= 5.0
        or rain_5d >= 75.0
        or wind >= 14.0
        or (humidity <= 35.0 and rain_5d <= 5.0)
    )
    if high_risk:
        return "high"

    moderate_risk = (
        anomaly >= 2.5
        or rain_5d >= 35.0
        or wind >= 9.0
        or (humidity <= 45.0 and rain_5d <= 15.0)
    )
    return "moderate" if moderate_risk else "low"


def fetch_nasa_site(name, latitude, longitude, start_date, end_date):
    query = urllib.parse.urlencode(
        {
            "parameters": "T2M,RH2M,WS10M,PRECTOTCORR",
            "community": "AG",
            "longitude": longitude,
            "latitude": latitude,
            "start": start_date.strftime("%Y%m%d"),
            "end": end_date.strftime("%Y%m%d"),
            "format": "JSON",
        }
    )
    payload = fetch_json(f"{NASA_POWER_ENDPOINT}?{query}")
    try:
        parameters = payload["properties"]["parameter"]
        series = {
            key: parameters[key]
            for key in ("T2M", "RH2M", "WS10M", "PRECTOTCORR")
        }
    except (KeyError, TypeError) as exc:
        raise RuntimeError(f"NASA POWER returned an incomplete response for {name}.") from exc

    common_dates = sorted(set.intersection(*(set(values) for values in series.values())))
    observations = []
    for day in common_dates:
        try:
            values = {key: float(items[day]) for key, items in series.items()}
        except (TypeError, ValueError):
            continue
        if not np.isfinite(list(values.values())).all() or any(
            value <= -900 for value in values.values()
        ):
            continue
        observations.append(
            {
                "date": day,
                "location": name,
                "temperature_c": values["T2M"],
                "humidity_pct": values["RH2M"],
                "wind_speed_ms": values["WS10M"],
                "precipitation_mm": max(0.0, values["PRECTOTCORR"]),
            }
        )
    if len(observations) < 10:
        raise RuntimeError(f"NASA POWER returned too few valid observations for {name}.")
    return observations


def build_climate_dataset(start_date, end_date):
    rows = []
    for name, latitude, longitude in INDIAN_AGRICULTURAL_LOCATIONS:
        LOGGER.info("Downloading NASA POWER weather observations for %s", name)
        observations = fetch_nasa_site(name, latitude, longitude, start_date, end_date)
        for index in range(len(observations) - 4):
            window = observations[index : index + 5]
            current = window[0]
            features = {
                "temperature_anomaly_c": float(
                    np.mean([day["temperature_c"] for day in window])
                    - current["temperature_c"]
                ),
                "precipitation_24h_mm": current["precipitation_mm"],
                "precipitation_5d_mm": float(
                    sum(day["precipitation_mm"] for day in window)
                ),
                "humidity_pct": current["humidity_pct"],
                "wind_speed_ms": current["wind_speed_ms"],
            }
            rows.append(
                {
                    **features,
                    "label": climate_proxy_label(features),
                    "location": name,
                    "date": current["date"],
                }
            )
    if not rows:
        raise RuntimeError("NASA POWER data did not produce any climate training examples.")
    return rows


def climate_baseline_predictions(features):
    return np.asarray(
        [
            climate_proxy_label(dict(zip(CLIMATE_FEATURES, values)))
            for values in features
        ]
    )


def climate_probabilities(predictions, all_classes):
    indices = {label: index for index, label in enumerate(all_classes)}
    probabilities = np.zeros((len(predictions), len(all_classes)), dtype=float)
    for row, label in enumerate(predictions):
        probabilities[row, indices[label]] = 1.0
    return probabilities


def climate_metrics(predictions, probabilities, labels, all_classes):
    return {
        "precision_macro": float(
            precision_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "recall_macro": float(
            recall_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "macro_f1": float(
            f1_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "brier_score": float(
            np.mean(
                np.sum(
                    (np.eye(len(all_classes))[[
                        all_classes.index(label) for label in labels
                    ]] - probabilities) ** 2,
                    axis=1,
                )
            )
        ),
    }


def train_crop_models():
    features, labels = load_crop_dataset()
    all_classes = np.unique(labels)
    train_x, test_x, train_y, test_y = train_test_split(
        features,
        labels,
        test_size=0.2,
        random_state=42,
        stratify=labels,
    )
    candidates = {
        "decision_tree": DecisionTreeClassifier(random_state=42),
        "random_forest": RandomForestClassifier(
            n_estimators=300,
            class_weight="balanced_subsample",
            n_jobs=-1,
            random_state=42,
        ),
        "gradient_boosting": GradientBoostingClassifier(random_state=42),
    }
    metrics = {}
    for name, model in candidates.items():
        LOGGER.info("Benchmarking crop %s", name)
        model.fit(train_x, train_y)
        metrics[name] = crop_metrics(model, test_x, test_y, all_classes)

    final_model = candidates["random_forest"].fit(features, labels)
    return {
        "model": final_model,
        "artifact": {
            "model": final_model,
            "feature_names": CROP_FEATURES,
            "class_names": [str(label) for label in final_model.classes_],
            "training_source": CROP_DATASET_CITATION,
        },
        "metrics": metrics,
        "row_count": len(labels),
        "class_count": len(all_classes),
    }


def train_climate_model(start_date, end_date):
    rows = build_climate_dataset(start_date, end_date)
    features = np.asarray(
        [[row[name] for name in CLIMATE_FEATURES] for row in rows],
        dtype=float,
    )
    labels = np.asarray([row["label"] for row in rows])
    groups = np.asarray([row["location"] for row in rows])
    present_classes = set(labels)
    if present_classes != set(CLIMATE_LABELS):
        raise RuntimeError(
            "The selected NASA POWER period produced only these proxy risk classes: "
            f"{sorted(present_classes)}. The model requires low, moderate, and high examples."
        )

    splitter = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
    train_indices, test_indices = next(splitter.split(features, labels, groups))
    train_y = labels[train_indices]
    if set(train_y) != set(CLIMATE_LABELS):
        raise RuntimeError(
            "The location-held-out climate split does not include every risk class in "
            "training data; extend the training date range or add representative sites."
        )
    train_x = features[train_indices]
    test_x = features[test_indices]
    test_y = labels[test_indices]

    benchmark_model = RandomForestClassifier(
        n_estimators=300,
        class_weight="balanced_subsample",
        n_jobs=-1,
        random_state=42,
    )
    LOGGER.info("Benchmarking climate proxy Random Forest")
    benchmark_model.fit(train_x, train_y)
    model_predictions = benchmark_model.predict(test_x)
    model_probabilities = class_probabilities(
        benchmark_model, test_x, CLIMATE_LABELS
    )
    baseline_predictions = climate_baseline_predictions(test_x)
    baseline_probabilities = climate_probabilities(
        baseline_predictions, CLIMATE_LABELS
    )
    metrics = {
        "threshold_baseline": climate_metrics(
            baseline_predictions,
            baseline_probabilities,
            test_y,
            CLIMATE_LABELS,
        ),
        "random_forest": climate_metrics(
            model_predictions,
            model_probabilities,
            test_y,
            CLIMATE_LABELS,
        ),
    }

    final_model = RandomForestClassifier(
        n_estimators=300,
        class_weight="balanced_subsample",
        n_jobs=-1,
        random_state=42,
    ).fit(features, labels)
    return {
        "artifact": {
            "model": final_model,
            "feature_names": CLIMATE_FEATURES,
            "class_names": [str(label) for label in final_model.classes_],
            "feature_reference": dict(
                zip(CLIMATE_FEATURES, np.median(features, axis=0).tolist())
            ),
            "training_source": NASA_POWER_CITATION,
            "label_description": (
                "Weather-stress proxy labels derived from disclosed temperature, "
                "rainfall, humidity, and wind thresholds; not observed crop-loss labels."
            ),
        },
        "metrics": metrics,
        "row_count": len(rows),
        "class_counts": {
            label: int(np.sum(labels == label)) for label in CLIMATE_LABELS
        },
        "held_out_locations": sorted(set(groups[test_indices])),
    }


def parse_date(value):
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("Use YYYY-MM-DD for training dates.") from exc


def main():
    parser = argparse.ArgumentParser(
        description=(
            "Compare crop classifiers and climate-risk proxy models, then save "
            "the Random Forest artifacts used by the FastAPI endpoints."
        )
    )
    parser.add_argument("--start-date", type=parse_date, default=date(2015, 1, 1))
    parser.add_argument(
        "--end-date",
        type=parse_date,
        default=date(date.today().year - 1, 12, 31),
    )
    args = parser.parse_args()
    if args.start_date >= args.end_date:
        parser.error("--start-date must be earlier than --end-date.")

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    crop = train_crop_models()
    climate = train_climate_model(args.start_date, args.end_date)

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(crop["artifact"], MODEL_DIR / "crop_recommendation.joblib", compress=3)
    joblib.dump(climate["artifact"], MODEL_DIR / "climate_risk.joblib", compress=3)

    results = {
        "sources": {
            "crop": {
                "citation": CROP_DATASET_CITATION,
                "download_url": CROP_DATASET_URL,
                "license": "CC BY 4.0",
            },
            "climate": {
                "citation": NASA_POWER_CITATION,
                "api": NASA_POWER_ENDPOINT,
                "license": "CC BY 4.0",
                "period": {
                    "start": args.start_date.isoformat(),
                    "end": args.end_date.isoformat(),
                },
                "locations": [location[0] for location in INDIAN_AGRICULTURAL_LOCATIONS],
                "label_disclosure": (
                    "Climate categories are a threshold-derived weather-stress proxy, "
                    "not observed crop loss or field-level impact."
                ),
            },
        },
        "crop_recommendation": {
            "rows": crop["row_count"],
            "classes": crop["class_count"],
            "metrics": crop["metrics"],
        },
        "climate_risk": {
            "rows": climate["row_count"],
            "proxy_class_counts": climate["class_counts"],
            "held_out_locations": climate["held_out_locations"],
            "metrics": climate["metrics"],
        },
    }
    RESULTS_PATH.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(results, indent=2))
    print(f"\nSaved model artifacts to {MODEL_DIR}")
    print(f"Saved evaluation metrics to {RESULTS_PATH}")


if __name__ == "__main__":
    main()
