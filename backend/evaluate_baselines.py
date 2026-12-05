"""Benchmark and train the crop and climate-risk models used by the API."""

import argparse
import csv
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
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
RANDOM_SEED = 42
EXPERIMENT_VERSION = "climate-proxy-evaluation-v2"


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
    one_hot = np.eye(len(all_classes))[
        [all_classes.index(label) for label in labels]
    ]
    confidence = np.max(probabilities, axis=1)
    correct = np.asarray(predictions) == np.asarray(labels)
    calibration_error = 0.0
    for lower in np.linspace(0.0, 1.0, 11)[:-1]:
        upper = lower + 0.1
        mask = (
            (confidence >= lower)
            & (confidence < upper if upper < 1.0 else confidence <= upper)
        )
        if np.any(mask):
            calibration_error += (
                np.mean(mask)
                * abs(float(np.mean(correct[mask])) - float(np.mean(confidence[mask])))
            )
    per_class = {}
    for index, label in enumerate(all_classes):
        per_class[label] = {
            "precision": float(
                precision_score(labels, predictions, labels=[label], average="macro", zero_division=0)
            ),
            "recall": float(
                recall_score(labels, predictions, labels=[label], average="macro", zero_division=0)
            ),
        }
    try:
        pr_auc_macro = float(
            average_precision_score(one_hot, probabilities, average="macro")
        )
    except ValueError:
        pr_auc_macro = None
    return {
        "accuracy": float(accuracy_score(labels, predictions)),
        "precision_macro": float(
            precision_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "recall_macro": float(
            recall_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "macro_f1": float(
            f1_score(labels, predictions, labels=all_classes, average="macro", zero_division=0)
        ),
        "per_class": per_class,
        "pr_auc_macro_ovr": pr_auc_macro,
        "brier_score": float(
            np.mean(np.sum((one_hot - probabilities) ** 2, axis=1))
        ),
        "expected_calibration_error": float(calibration_error),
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
    dates = np.asarray([date.fromisoformat(row["date"]) for row in rows])
    present_classes = set(labels)
    if present_classes != set(CLIMATE_LABELS):
        raise RuntimeError(
            "The selected NASA POWER period produced only these proxy risk classes: "
            f"{sorted(present_classes)}. The model requires low, moderate, and high examples."
        )

    latest_date = max(dates)
    temporal_test_start = sorted(set(dates))[int(len(set(dates)) * 0.8)]
    temporal_train_end = temporal_test_start - timedelta(days=5)
    temporal_train = np.flatnonzero(dates < temporal_train_end)
    temporal_test = np.flatnonzero(dates >= temporal_test_start)
    splitter = GroupShuffleSplit(
        n_splits=1, test_size=0.25, random_state=RANDOM_SEED
    )
    location_train, location_test = next(
        splitter.split(features, labels, groups)
    )
    splits = {
        "temporal_holdout": {
            "train": temporal_train,
            "test": temporal_test,
            "description": (
                "Latest 20% of unique dates held out; five-day embargo prevents "
                "overlapping five-day feature windows at the boundary."
            ),
            "test_start": temporal_test_start.isoformat(),
            "test_end": latest_date.isoformat(),
        },
        "location_grouped_holdout": {
            "train": location_train,
            "test": location_test,
            "description": (
                "25% of locations held out with GroupShuffleSplit; no location "
                "appears in both partitions."
            ),
            "held_out_locations": sorted(set(groups[location_test])),
        },
    }

    def candidate_models():
        return {
            "logistic_regression": make_pipeline(
                StandardScaler(),
                LogisticRegression(
                    max_iter=2000,
                    class_weight="balanced",
                    random_state=RANDOM_SEED,
                ),
            ),
            "decision_tree": DecisionTreeClassifier(
                class_weight="balanced", random_state=RANDOM_SEED
            ),
            "random_forest": RandomForestClassifier(
                n_estimators=300,
                class_weight="balanced_subsample",
                n_jobs=-1,
                random_state=RANDOM_SEED,
            ),
            "gradient_boosting": GradientBoostingClassifier(
                random_state=RANDOM_SEED
            ),
        }

    results = {}
    for split_name, split in splits.items():
        train_indices = split["train"]
        test_indices = split["test"]
        train_x, train_y = features[train_indices], labels[train_indices]
        test_x, test_y = features[test_indices], labels[test_indices]
        train_groups = groups[train_indices]
        if set(train_y) != set(CLIMATE_LABELS):
            raise RuntimeError(
                f"{split_name} training partition does not contain every class."
            )
        if not len(test_indices):
            raise RuntimeError(f"{split_name} produced an empty test partition.")

        model_results = {
            "threshold_baseline": climate_metrics(
                climate_baseline_predictions(test_x),
                climate_probabilities(
                    climate_baseline_predictions(test_x), CLIMATE_LABELS
                ),
                test_y,
                CLIMATE_LABELS,
            )
        }
        for model_name, estimator in candidate_models().items():
            LOGGER.info("Evaluating %s on %s", model_name, split_name)
            estimator.fit(train_x, train_y)
            predictions = estimator.predict(test_x)
            probabilities = class_probabilities(
                estimator, test_x, CLIMATE_LABELS
            )
            model_results[model_name] = {
                "uncalibrated": climate_metrics(
                    predictions, probabilities, test_y, CLIMATE_LABELS
                ),
                "calibration": {},
            }

            group_count = len(set(train_groups))
            if group_count < 3:
                LOGGER.warning(
                    "Skipping grouped calibration for %s/%s: fewer than 3 training locations",
                    split_name,
                    model_name,
                )
                continue
            cv_splits = list(
                GroupKFold(n_splits=3).split(train_x, train_y, train_groups)
            )
            for method in ("sigmoid", "isotonic"):
                calibrated = CalibratedClassifierCV(
                    estimator=candidate_models()[model_name],
                    method=method,
                    cv=cv_splits,
                )
                try:
                    calibrated.fit(train_x, train_y)
                    calibrated_probabilities = class_probabilities(
                        calibrated, test_x, CLIMATE_LABELS
                    )
                except ValueError as exc:
                    LOGGER.warning(
                        "Could not fit %s calibration for %s/%s: %s",
                        method,
                        split_name,
                        model_name,
                        exc,
                    )
                    model_results[model_name]["calibration"][method] = {
                        "status": "unavailable",
                        "reason": str(exc),
                    }
                    continue
                model_results[model_name]["calibration"][method] = {
                    "status": "evaluated",
                    "metrics": climate_metrics(
                        calibrated.predict(test_x),
                        calibrated_probabilities,
                        test_y,
                        CLIMATE_LABELS,
                    ),
                }
        results[split_name] = {
            "description": split["description"],
            "train_rows": int(len(train_indices)),
            "test_rows": int(len(test_indices)),
            **{
                key: value
                for key, value in split.items()
                if key not in {"train", "test", "description"}
            },
            "model_results": model_results,
        }

    final_model = candidate_models()["random_forest"].fit(features, labels)
    feature_ranges = {}
    for index, name in enumerate(CLIMATE_FEATURES):
        lower, upper = np.quantile(features[:, index], [0.01, 0.99])
        feature_ranges[name] = {
            "lower": float(lower),
            "upper": float(upper),
        }
    return {
        "artifact": {
            "model": final_model,
            "feature_names": CLIMATE_FEATURES,
            "class_names": [str(label) for label in final_model.classes_],
            "feature_reference": dict(
                zip(CLIMATE_FEATURES, np.median(features, axis=0).tolist())
            ),
            "feature_ranges": feature_ranges,
            "model_version": (
                f"{EXPERIMENT_VERSION}-{start_date:%Y%m%d}-{end_date:%Y%m%d}"
            ),
            "prediction_target": "weather_stress_proxy",
            "training_source": NASA_POWER_CITATION,
            "label_description": (
                "Weather-stress proxy labels derived from disclosed temperature, "
                "rainfall, humidity, and wind thresholds; not observed crop-loss labels."
            ),
        },
        "evaluation": results,
        "row_count": len(rows),
        "class_counts": {
            label: int(np.sum(labels == label)) for label in CLIMATE_LABELS
        },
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
    parser.add_argument(
        "--climate-only",
        action="store_true",
        help="Evaluate and train only the climate proxy, leaving the crop model unchanged.",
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
    previous_results = {}
    if args.climate_only and RESULTS_PATH.is_file():
        previous_results = json.loads(RESULTS_PATH.read_text(encoding="utf-8"))
    crop = None if args.climate_only else train_crop_models()
    climate = train_climate_model(args.start_date, args.end_date)

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    if crop is not None:
        joblib.dump(crop["artifact"], MODEL_DIR / "crop_recommendation.joblib", compress=3)
    joblib.dump(climate["artifact"], MODEL_DIR / "climate_risk.joblib", compress=3)

    results = {
        **previous_results,
        "experiment": {
            "version": EXPERIMENT_VERSION,
            "random_seed": RANDOM_SEED,
            "scikit_learn_version": sklearn.__version__,
            "prediction_target": "weather_stress_proxy",
            "not_evaluated": [
                "historical agricultural impact prediction",
                "future agricultural risk forecasting",
            ],
            "label_caveat": (
                "Proxy labels are deterministic functions of the same weather features. "
                "Classifier scores measure reproduction of that proxy rule, not crop "
                "damage prediction or independent forecast skill."
            ),
            "leakage_controls": [
                "All model fitting and calibration use training partitions only.",
                "Temporal test period is the latest 20% of dates.",
                "Five-day temporal embargo prevents overlapping feature windows at the split.",
                "Location holdout groups all observations from a site into one partition.",
            ],
            "model_configurations": {
                "logistic_regression": {
                    "class_weight": "balanced",
                    "max_iter": 2000,
                    "standard_scaler": "training-fold-only pipeline",
                },
                "decision_tree": {
                    "class_weight": "balanced",
                    "random_state": RANDOM_SEED,
                },
                "random_forest": {
                    "n_estimators": 300,
                    "class_weight": "balanced_subsample",
                    "random_state": RANDOM_SEED,
                },
                "gradient_boosting": {"random_state": RANDOM_SEED},
                "calibration": {
                    "methods": ["sigmoid", "isotonic"],
                    "folds": 3,
                    "grouping": "location; training partition only",
                },
            },
        },
        "sources": {
            **previous_results.get("sources", {}),
            **({
                "crop": {
                "citation": CROP_DATASET_CITATION,
                "download_url": CROP_DATASET_URL,
                "license": "CC BY 4.0",
                }
            } if crop is not None else {}),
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
        **({
            "crop_recommendation": {
                "rows": crop["row_count"],
                "classes": crop["class_count"],
                "metrics": crop["metrics"],
            }
        } if crop is not None else {}),
        "climate_risk": {
            "rows": climate["row_count"],
            "proxy_class_counts": climate["class_counts"],
            "evaluation": climate["evaluation"],
        },
    }
    RESULTS_PATH.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(results, indent=2))
    print(f"\nSaved climate model artifact to {MODEL_DIR / 'climate_risk.joblib'}")
    print(f"Saved evaluation metrics to {RESULTS_PATH}")


if __name__ == "__main__":
    main()
