from fastapi import FastAPI, HTTPException, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from supabase import create_client, Client
from groq import APIError as GroqAPIError
from postgrest.exceptions import APIError as PostgrestAPIError
import os
import asyncio
import httpx
import json
import pickle
import logging
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv
from typing import AsyncGenerator, List, Optional
from uuid import UUID
from groq import Groq, AsyncGroq
import io
import joblib
import numpy as np

from schemas import (
    Profile, ProfileBase, Field, FieldCreate,
    SoilReport, Recommendation, Alert,
    ChatRequest, ChatMessage, CropRecommendationRequest, ClimateRiskRequest
)
from climate_reliability import assess_reliability
import local_weather_store

# Load environment variables from the repository root, independent of the working directory.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    local_weather_store.initialize_local_weather_store()
    await asyncio.to_thread(load_pretrained_disease_model)
    yield


app = FastAPI(
    title="Kisaan Bandhu AI API",
    description="Climate Intelligence System for Resilient Agriculture",
    version="1.1.0",
    lifespan=lifespan,
)

# Enable CORS for frontend connectivity
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Supabase & Groq
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
ELEVENLABS_AGENT_ID = os.getenv("ELEVENLABS_AGENT_ID") or os.getenv("VITE_ELEVENLABS_AGENT_ID")
BHASHINI_API_KEY = os.getenv("BHASHINI_API_KEY")
BHASHINI_USER_ID = os.getenv("BHASHINI_USER_ID")

supabase: Optional[Client] = (
    create_client(SUPABASE_URL, SUPABASE_KEY)
    if SUPABASE_URL and SUPABASE_KEY
    else None
)
supabase_admin: Optional[Client] = (
    create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
    else None
)
groq_client = AsyncGroq(api_key=GROQ_API_KEY)
logger = logging.getLogger(__name__)

MODEL_DIR = Path(__file__).resolve().parent / "models"
MODEL_PATHS = {
    "crop": Path(os.getenv("CROP_MODEL_PATH", MODEL_DIR / "crop_recommendation.joblib")),
    "climate": Path(os.getenv("CLIMATE_MODEL_PATH", MODEL_DIR / "climate_risk.joblib")),
}
MODEL_CACHE = {}
CLIMATE_FEATURE_NAMES = [
    "temperature_anomaly_c",
    "precipitation_24h_mm",
    "precipitation_5d_mm",
    "humidity_pct",
    "wind_speed_ms",
]


def load_model_bundle(name: str):
    if name not in MODEL_PATHS:
        raise ValueError(f"Unknown model: {name}")
    path = MODEL_PATHS[name]
    if not path.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"The trained {name} model is not installed. Run backend/evaluate_baselines.py to train it.",
        )
    cached = MODEL_CACHE.get(name)
    if cached and cached[0] == path and cached[1] == path.stat().st_mtime:
        return cached[2]
    try:
        bundle = joblib.load(path)
    except (OSError, ValueError, pickle.UnpicklingError, ModuleNotFoundError) as exc:
        logger.exception("Could not load %s model artifact", name)
        raise HTTPException(status_code=503, detail=f"The trained {name} model artifact could not be loaded.") from exc
    if not isinstance(bundle, dict) or "model" not in bundle:
        raise HTTPException(status_code=503, detail=f"The trained {name} model artifact has an invalid format.")
    MODEL_CACHE[name] = (path, path.stat().st_mtime, bundle)
    return bundle


def checked_feature_vector(values, names, name):
    try:
        vector = np.asarray([[float(values[field]) for field in names]], dtype=float)
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=f"Missing or invalid {name} model features.") from exc
    if not np.isfinite(vector).all():
        raise HTTPException(status_code=422, detail=f"{name} model features must be finite numbers.")
    return vector


def climate_risk_score(probabilities, class_names):
    weights = {"low": 0.0, "moderate": 50.0, "high": 100.0}
    return sum(float(probability) * weights[class_name] for probability, class_name in zip(probabilities, class_names))


def climate_drivers(bundle, vector, baseline_score, feature_names):
    model = bundle["model"]
    reference = bundle.get("feature_reference")
    if not isinstance(reference, dict):
        raise HTTPException(status_code=503, detail="Climate model is missing feature reference values.")

    effects = []
    for index, feature in enumerate(feature_names):
        counterfactual = vector.copy()
        try:
            counterfactual[0, index] = float(reference[feature])
        except (KeyError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=503, detail="Climate model feature references are invalid.") from exc
        probabilities = model.predict_proba(counterfactual)[0]
        class_names = bundle.get("class_names") or [str(value).lower() for value in model.classes_]
        contribution = baseline_score - climate_risk_score(probabilities, class_names)
        effects.append({
            "feature": feature,
            "value": float(vector[0, index]),
            "contribution": float(contribution),
        })

    total_effect = sum(abs(item["contribution"]) for item in effects)
    for item in effects:
        item["importance"] = (
            abs(item["contribution"]) / total_effect if total_effect else 0.0
        )
    effects.sort(key=lambda item: abs(item["contribution"]), reverse=True)
    labels = {
        "temperature_anomaly_c": "Forecast temperature change",
        "precipitation_24h_mm": "24-hour precipitation",
        "precipitation_5d_mm": "5-day precipitation",
        "humidity_pct": "Humidity",
        "wind_speed_ms": "Wind speed",
    }
    units = {
        "temperature_anomaly_c": "°C",
        "precipitation_24h_mm": "mm",
        "precipitation_5d_mm": "mm",
        "humidity_pct": "%",
        "wind_speed_ms": "m/s",
    }
    return [
        {
            **item,
            "label": labels[item["feature"]],
            "unit": units[item["feature"]],
        }
        for item in effects[:3]
    ]


def require_persistence():
    if supabase_admin is None:
        raise HTTPException(status_code=503, detail="Supabase service-role storage is not configured.")
    return supabase_admin


def require_supabase_client():
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase storage is not configured.")
    return supabase


def require_groq():
    if not GROQ_API_KEY:
        raise HTTPException(status_code=503, detail="Groq agronomic reasoning is not configured.")


def persistence_error_detail(exc, feature, table):
    if exc.code == "42501":
        return (
            f"{feature} could not be saved because the backend Supabase credentials "
            "lack write access. Set SUPABASE_SERVICE_ROLE_KEY to this project's "
            "service_role key and restart the backend."
        )
    return f"{feature} could not be saved to Supabase. Verify the {table} table and its schema."


@app.post("/crop-recommendation")
async def recommend_crops(request: CropRecommendationRequest):
    if not request.location.strip():
        raise HTTPException(status_code=422, detail="A live farm location is required.")
    if request.ph < 0 or request.ph > 14 or request.humidity < 0 or request.humidity > 100:
        raise HTTPException(status_code=422, detail="Soil pH must be 0–14 and humidity must be 0–100 percent.")
    if request.rainfall_period_days < 1:
        raise HTTPException(status_code=422, detail="rainfall_period_days must be a positive number.")

    supabase_client = require_persistence()
    require_groq()
    bundle = load_model_bundle("crop")
    feature_names = bundle.get("feature_names")
    expected_names = ["nitrogen", "phosphorus", "potassium", "ph", "temperature", "humidity", "rainfall"]
    if feature_names != expected_names:
        raise HTTPException(status_code=503, detail="Crop model feature schema is incompatible with the API.")
    features = {
        "nitrogen": request.nitrogen,
        "phosphorus": request.phosphorus,
        "potassium": request.potassium,
        "ph": request.ph,
        "temperature": request.temperature,
        "humidity": request.humidity,
        "rainfall": request.rainfall,
    }
    vector = checked_feature_vector(features, feature_names, "crop recommendation")
    model = bundle["model"]
    if not hasattr(model, "predict_proba"):
        raise HTTPException(status_code=503, detail="Crop model does not provide confidence scores.")

    probabilities = model.predict_proba(vector)[0]
    class_names = [str(value) for value in model.classes_]
    ranked_indices = np.argsort(probabilities)[::-1][:3]
    candidates = [
        {"crop": class_names[index], "confidence": float(probabilities[index])}
        for index in ranked_indices
    ]

    try:
        response = await groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            temperature=0.2,
            max_tokens=700,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an agronomist. Explain only the supplied candidate crops using the supplied "
                        "live soil/weather inputs. Do not invent measurements, guarantees, or pesticide dosages. "
                        "Return JSON with a recommendations array containing one object per candidate, with "
                        "rationale (string) and actions (array of 2-3 short strings)."
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps({
                        "location": request.location,
                        "soil": {
                            "nitrogen": request.nitrogen,
                            "phosphorus": request.phosphorus,
                            "potassium": request.potassium,
                            "ph": request.ph,
                            "source": request.source,
                            "source_location": request.source_location,
                        },
                        "weather": {
                            "temperature_c": request.temperature,
                            "humidity_percent": request.humidity,
                            "rainfall_mm": request.rainfall,
                            "rainfall_period_days": request.rainfall_period_days,
                        },
                        "candidates": candidates,
                    }),
                },
            ],
        )
    except GroqAPIError as exc:
        raise HTTPException(status_code=502, detail="Groq could not generate crop agronomy reasoning.") from exc

    try:
        reasoning = json.loads(response.choices[0].message.content or "")
        details = reasoning["recommendations"]
        if not isinstance(details, list) or len(details) != len(candidates):
            raise ValueError("Unexpected recommendation count.")
        recommendations = []
        for candidate, detail in zip(candidates, details):
            rationale = detail.get("rationale")
            actions = detail.get("actions")
            if not isinstance(rationale, str) or not rationale.strip():
                raise ValueError("Recommendation rationale is missing.")
            if not isinstance(actions, list) or not all(isinstance(action, str) and action.strip() for action in actions):
                raise ValueError("Recommendation actions are invalid.")
            recommendations.append({
                **candidate,
                "rationale": rationale.strip(),
                "actions": actions[:3],
            })
    except (json.JSONDecodeError, KeyError, TypeError, ValueError, IndexError) as exc:
        raise HTTPException(status_code=502, detail="Groq returned invalid crop recommendation reasoning.") from exc

    try:
        supabase_client.table("crop_recommendations").insert([
            {
                "crop_suggested": item["crop"],
                "confidence": item["confidence"],
                "rationale": item["rationale"],
                "actions": item["actions"],
            }
            for item in recommendations
        ]).execute()
    except PostgrestAPIError as exc:
        logger.exception("Could not save crop recommendations to Supabase")
        raise HTTPException(
            status_code=503,
            detail=persistence_error_detail(exc, "Crop recommendations", "crop_recommendations"),
        ) from exc

    return {
        "location": request.location,
        "recommendations": recommendations,
        "soil_source": request.source,
        "soil_location": request.source_location,
        "soil_sample_distance_km": request.sample_distance_km,
        "rainfall_period_days": request.rainfall_period_days,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/climate-risk/predict")
async def predict_climate_risk(request: ClimateRiskRequest):
    if not request.location.strip():
        raise HTTPException(status_code=422, detail="A live farm location is required.")
    bundle = load_model_bundle("climate")
    feature_names = bundle.get("feature_names")
    if feature_names != CLIMATE_FEATURE_NAMES:
        raise HTTPException(status_code=503, detail="Climate model feature schema is incompatible with the API.")
    vector = checked_feature_vector(request.weather_features, feature_names, "climate risk")
    reliability = assess_reliability(
        request.weather_features,
        observed_at=(request.current_weather or {}).get("dt"),
        feature_ranges=bundle.get("feature_ranges"),
    )
    if reliability["invalid_indicators"]:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Climate risk inputs are outside supported physical ranges.",
                "invalid_features": reliability["invalid_indicators"],
            },
        )
    model = bundle["model"]
    if not hasattr(model, "predict_proba"):
        raise HTTPException(status_code=503, detail="Climate model does not provide class probabilities.")
    class_names = bundle.get("class_names") or [str(value).lower() for value in model.classes_]
    class_names = [str(value).lower() for value in class_names]
    if len(class_names) != len(model.classes_) or set(class_names) != {"low", "moderate", "high"}:
        raise HTTPException(status_code=503, detail="Climate model class labels are invalid.")

    probabilities = model.predict_proba(vector)[0]
    risk_score = climate_risk_score(probabilities, class_names)
    predicted_index = int(np.argmax(probabilities))
    risk_tier = class_names[predicted_index]
    drivers = climate_drivers(bundle, vector, risk_score, feature_names)
    now = datetime.now(timezone.utc)
    risk_probabilities = {
        name: float(probabilities[index])
        for index, name in enumerate(class_names)
    }
    contributing_factors = [
        {
            **driver,
            "direction": (
                "increases relative proxy risk"
                if driver["contribution"] > 0
                else "decreases relative proxy risk"
                if driver["contribution"] < 0
                else "no estimated change relative to reference"
            ),
        }
        for driver in drivers
    ]
    explanation = {
        "basis": "Random Forest probability changes against training-set median features.",
        "factors": contributing_factors,
        "limitations": [
            "This is weather-stress proxy classification, not observed crop damage.",
            "No crop, growth-stage, soil, satellite, or historical context was used.",
        ],
    }
    factors_text = ", ".join(
        f"{item['label']} {item['direction']}"
        for item in contributing_factors[:2]
    )
    mitigation_advice = (
        f"The weather-stress proxy class is {risk_tier} "
        f"(model probability {risk_probabilities[risk_tier]:.0%}). "
        f"Leading model factors: {factors_text or 'no dominant factor identified'}. "
        "This is not a crop-damage estimate; check current official local advisories "
        "before making farm-management decisions."
    )
    missing_input_indicators = reliability["missing_indicators"]

    assessment = {
        "location_name": request.location,
        "latitude": request.coordinates.lat,
        "longitude": request.coordinates.lon,
        "risk_score": round(risk_score, 2),
        "risk_tier": risk_tier,
        "weather_features": request.weather_features,
        "feature_drivers": drivers,
        "mitigation_advice": mitigation_advice,
        "created_at": now.isoformat(),
    }
    try:
        local_weather_store.save_climate_assessment(
            assessment,
            create_alert=(
                risk_tier == "high" and not reliability["insufficient_data"]
            ),
        )
    except (OSError, sqlite3.Error) as exc:
        logger.exception("Could not save climate risk assessment locally")
        raise HTTPException(
            status_code=503,
            detail="Climate prediction could not be saved to local storage.",
        ) from exc

    return {
        "location": request.location,
        "risk_score": round(risk_score, 2),
        "risk_tier": risk_tier,
        "riskScore": round(risk_score, 2),
        "riskTier": risk_tier,
        "risk_category": risk_tier,
        "severity_level": risk_tier,
        "risk_probabilities": risk_probabilities,
        "prediction_target_type": "weather_stress_proxy",
        "model_version": bundle.get("model_version", "legacy-unversioned"),
        "prediction_timestamp": now.isoformat(),
        "drivers": drivers,
        "explanation": explanation,
        "reliability": reliability,
        "reliability_tier": reliability["tier"],
        "data_completeness": reliability["data_completeness"],
        "data_freshness": reliability["data_freshness"],
        "missing_input_indicators": missing_input_indicators,
        "prediction_confidence": reliability["prediction_confidence"],
        "model_probability_confidence": float(np.max(probabilities)),
        "insufficient_data": reliability["insufficient_data"],
        "mitigation_advice": mitigation_advice,
        "mitigationAdvice": mitigation_advice,
        "label_disclaimer": bundle.get(
            "label_disclaimer",
            bundle.get(
                "label_description",
                "Weather-stress proxy trained on threshold-derived labels; it is not an observed crop-loss prediction.",
            ),
        ),
        "fetched_at": now.isoformat(),
    }

# Constants for AI
GROQ_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
BANDHU_SYSTEM_PROMPT = """
You are 'Bandhu', a calm, composed, and highly knowledgeable agricultural assistant. 
Your goal is to help Indian farmers with resilient farming practices, weather insights, crop recommendations, and government schemes.
Speak in a friendly, brotherly tone. Support Hindi, English, and other regional languages.
Keep responses concise and actionable.
"""

# Middleware to handle Windows-specific connection reset errors
@app.middleware("http")
async def handle_connection_reset(request, call_next):
    try:
        return await call_next(request)
    except ConnectionResetError:
        # This is common on Windows with uvicorn and doesn't usually impact the user
        print("ConnectionResetError caught and handled.")
        from fastapi.responses import Response
        return Response(status_code=204)

# --- BHASHINI CONFIGURATION ---
BHASHINI_ENDPOINT = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline"

async def bhashini_asr(audio_content: str, source_lang: str = "hi"):
    """
    Sends audio to Bhashini for high-accuracy Indian language transcription.
    source_lang 'hi' covers many dialects, but Bhashini supports specific codes.
    """
    async with httpx.AsyncClient() as client:
        payload = {
            "pipelineTasks": [
                {
                    "taskType": "asr",
                    "config": {
                        "language": {"sourceLanguage": source_lang},
                        "serviceId": "ai4bharat/whisper-medium-en-hi--gpu" # Example Service ID
                    }
                }
            ],
            "inputData": {"audio": [{"audioContent": audio_content}]}
        }
        headers = {
            "Content-Type": "application/json",
            "Authorization": BHASHINI_API_KEY,
            "userID": BHASHINI_USER_ID
        }
        try:
            response = await client.post(BHASHINI_ENDPOINT, json=payload, headers=headers, timeout=30.0)
            data = response.json()
            # Bhashini returns transcription in pipelineResponse
            return data['pipelineResponse'][0]['output'][0]['source']
        except Exception as e:
            print(f"Bhashini Error: {e}")
            return None

# --- ELEVENLABS VOICE FACILITATOR ROUTES ---

@app.get("/voice/token")
async def get_voice_token():
    """
    Mints a signed ElevenLabs conversation token for secure WebRTC sessions.
    Called by the frontend to avoid exposing the API key in client-side code.
    """
    missing_settings = [
        setting
        for setting, value in (
            ("ELEVENLABS_API_KEY", ELEVENLABS_API_KEY),
            ("ELEVENLABS_AGENT_ID or VITE_ELEVENLABS_AGENT_ID", ELEVENLABS_AGENT_ID),
        )
        if not value
    ]
    if missing_settings:
        raise HTTPException(
            status_code=500,
            detail=f"Missing backend environment variable(s): {', '.join(missing_settings)}.",
        )
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                "https://api.elevenlabs.io/v1/convai/conversation/token",
                params={"agent_id": ELEVENLABS_AGENT_ID},
                headers={"xi-api-key": ELEVENLABS_API_KEY},
                timeout=10.0,
            )
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail=resp.text)
        return resp.json()  # {"token": "...", ...}
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail=f"Could not reach ElevenLabs: {exc}")


# --- BANDHU AI ASSISTANT ROUTES ---

@app.post("/ai/chat")
async def chat_with_bandhu(request: ChatRequest):
    last_error = None
    for model_name in GROQ_MODELS:
        try:
            groq_messages = [{"role": "system", "content": BANDHU_SYSTEM_PROMPT}]
            for msg in request.messages:
                groq_messages.append({"role": msg.role, "content": msg.content})

            chat_completion = await groq_client.chat.completions.create(
                messages=groq_messages,
                model=model_name,
                temperature=0.6,
                max_tokens=1024,
            )
            
            return {
                "response": chat_completion.choices[0].message.content,
                "model_used": model_name
            }
        except Exception as e:
            print(f"Model {model_name} failed: {str(e)}")
            last_error = e
            continue
            
    raise HTTPException(status_code=500, detail=f"Bandhu is currently unavailable. Error: {str(last_error)}")

@app.post("/ai/voice-to-text")
async def voice_to_text(file: UploadFile = File(...)):
    try:
        contents = await file.read()
        file_tuple = (file.filename, contents)
        transcription = await groq_client.audio.transcriptions.create(
            file=file_tuple,
            model="whisper-large-v3",
            response_format="json",
        )
        return {"text": transcription.text}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

import io
import json
from PIL import Image
import numpy as np

# Try importing torch for model inference
try:
    import torch
    import torch.nn as nn
    from torchvision import models, transforms
    HAS_TORCH = True
except ImportError:
    HAS_TORCH = False

# Load disease knowledge base
BACKEND_DIR = Path(__file__).resolve().parent
with (BACKEND_DIR / "disease_knowledge.json").open("r", encoding="utf-8") as f:
    DISEASE_KNOWLEDGE = json.load(f)

# Load class indices if they exist
try:
    with (BACKEND_DIR / "class_indices.json").open("r", encoding="utf-8") as f:
        CLASS_INDICES = json.load(f)
except FileNotFoundError:
    CLASS_INDICES = {
        "0": "Potato Early Blight",
        "1": "Potato Late Blight",
        "2": "Tomato Early Blight",
        "3": "Tomato Late Blight",
        "4": "Tomato Yellow Leaf Curl Virus",
        "5": "Healthy"
    }

PRETRAINED_DISEASE_MODEL_ID = "neghani/plantvillage-resnet18"
PRETRAINED_DISEASE_MODEL_REVISION = "e5c713fe76c83137b315696ba4659e3fc6078385"
pretrained_disease_model = None
pretrained_image_processor = None
pretrained_disease_model_load_attempted = False

DISEASE_KNOWLEDGE_ALIASES = {
    "Apple___Apple_scab": "Apple Scab Leaf",
    "Apple___Cedar_apple_rust": "Apple rust leaf",
    "Apple___healthy": "Apple leaf",
    "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot": "Corn Gray leaf spot",
    "Corn_(maize)___Common_rust_": "Corn rust leaf",
    "Corn_(maize)___Northern_Leaf_Blight": "Corn leaf blight",
    "Grape___Black_rot": "grape leaf black rot",
    "Grape___healthy": "grape leaf",
    "Peach___healthy": "Peach leaf",
    "Pepper,_bell___Bacterial_spot": "Bell_pepper leaf spot",
    "Pepper,_bell___healthy": "Bell_pepper leaf",
    "Potato___Early_blight": "Potato leaf early blight",
    "Potato___Late_blight": "Potato leaf late blight",
    "Squash___Powdery_mildew": "Squash Powdery mildew leaf",
    "Tomato___Bacterial_spot": "Tomato leaf bacterial spot",
    "Tomato___Early_blight": "Tomato Early blight leaf",
    "Tomato___Late_blight": "Tomato leaf late blight",
    "Tomato___Leaf_Mold": "Tomato mold leaf",
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus": "Tomato leaf yellow virus",
    "Tomato___healthy": "Tomato leaf",
}

# Global variables for model
model = None
device = None
preprocess = None

if HAS_TORCH:
    try:
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        num_classes = len(CLASS_INDICES)
        
        # Reconstruct the architecture
        model = models.mobilenet_v2(weights=None)
        num_ftrs = model.classifier[1].in_features
        model.classifier[1] = nn.Sequential(
            nn.Linear(num_ftrs, 512),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(512, num_classes)
        )
        
        model_path = BACKEND_DIR / "plant_disease_model.pth"
        if not model_path.is_file():
            raise FileNotFoundError(f"Disease model artifact is missing: {model_path}")
        model.load_state_dict(torch.load(model_path, map_location=device))
        logger.info("Successfully loaded PyTorch plant disease model.")
        
        model.to(device)
        model.eval()
        
        preprocess = transforms.Compose([
            transforms.Resize(256),
            transforms.CenterCrop(224),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])
    except Exception:
        logger.exception("Could not load the PyTorch plant disease model")
        model = None
        preprocess = None

def load_pretrained_disease_model():
    global pretrained_disease_model
    global pretrained_image_processor
    global pretrained_disease_model_load_attempted

    if pretrained_disease_model_load_attempted:
        return
    pretrained_disease_model_load_attempted = True

    if not HAS_TORCH:
        logger.warning("PyTorch is unavailable; the pretrained disease model cannot be loaded.")
        return

    try:
        from transformers import AutoImageProcessor, AutoModelForImageClassification

        processor = AutoImageProcessor.from_pretrained(
            PRETRAINED_DISEASE_MODEL_ID,
            revision=PRETRAINED_DISEASE_MODEL_REVISION,
            use_fast=False,
            trust_remote_code=False,
        )
        candidate_model = AutoModelForImageClassification.from_pretrained(
            PRETRAINED_DISEASE_MODEL_ID,
            revision=PRETRAINED_DISEASE_MODEL_REVISION,
            use_safetensors=True,
            trust_remote_code=False,
        )
        candidate_model.to(device)
        candidate_model.eval()

        pretrained_image_processor = processor
        pretrained_disease_model = candidate_model
        logger.info(
            "Loaded pretrained disease model %s at revision %s",
            PRETRAINED_DISEASE_MODEL_ID,
            PRETRAINED_DISEASE_MODEL_REVISION,
        )
    except Exception:
        logger.exception(
            "Could not load the pretrained disease model; using the bundled model as fallback"
        )


def format_disease_name(label: str) -> str:
    if "___" not in label:
        return label
    crop, disease = label.split("___", 1)
    crop = crop.replace("_", " ").replace(",", "").strip()
    disease = disease.replace("_", " ").strip()
    return f"{crop} - {disease}"


def get_disease_knowledge(label: str):
    knowledge_key = DISEASE_KNOWLEDGE_ALIASES.get(label, label)
    return DISEASE_KNOWLEDGE.get(knowledge_key, {})


async def run_inference(image_bytes: bytes):
    """
    Prefer the pinned pretrained classifier and fall back to the bundled model.
    """
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert('RGB')

        load_pretrained_disease_model()
        if pretrained_disease_model is not None and pretrained_image_processor is not None:
            try:
                model_inputs = pretrained_image_processor(images=img, return_tensors="pt")
                model_inputs = {
                    name: tensor.to(device)
                    for name, tensor in model_inputs.items()
                }
                with torch.inference_mode():
                    logits = pretrained_disease_model(**model_inputs).logits[0]
                probabilities = torch.nn.functional.softmax(logits, dim=0)
                confidence, top_idx = torch.max(probabilities, 0)
                label_map = pretrained_disease_model.config.id2label
                predicted_class = label_map.get(
                    int(top_idx.item()),
                    label_map.get(str(top_idx.item()), "Unknown"),
                )
                if predicted_class != "Unknown":
                    return predicted_class, float(confidence.item()), "pretrained_model"
                raise ValueError("The pretrained model returned an unknown class label.")
            except Exception:
                logger.exception("Pretrained disease inference failed; trying the bundled model")

        if not HAS_TORCH or model is None or preprocess is None:
            raise HTTPException(
                status_code=503,
                detail="No plant disease model is available. Check the backend model installation and logs.",
            )

        input_tensor = preprocess(img)
        input_batch = input_tensor.unsqueeze(0).to(device)
        with torch.inference_mode():
            output = model(input_batch)
        probabilities = torch.nn.functional.softmax(output[0], dim=0)
        confidence, top_idx = torch.max(probabilities, 0)
        predicted_class = CLASS_INDICES.get(str(top_idx.item()), "Unknown")
        return predicted_class, float(confidence.item()), "local_model_fallback"
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Plant disease inference failed")
        raise HTTPException(status_code=500, detail="Plant disease inference failed.") from exc

# --- NEW FEATURE SECTIONS ---

@app.post("/disease-detection/analyze")
async def detect_disease(image: UploadFile = File(...)):
    """
    Analyze a supported plant image with the installed local classifier.
    """
    try:
        image_bytes = await image.read(5 * 1024 * 1024 + 1)
        if len(image_bytes) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Image size exceeds the 5MB limit.")
        if not image_bytes:
            raise HTTPException(status_code=400, detail="The uploaded image is empty.")

        try:
            with Image.open(io.BytesIO(image_bytes)) as uploaded_image:
                if uploaded_image.format not in {"JPEG", "PNG", "WEBP"}:
                    raise HTTPException(
                        status_code=415,
                        detail="Unsupported image type. Upload a JPG, PNG, or WebP image.",
                    )
                if uploaded_image.width * uploaded_image.height > 20_000_000:
                    raise HTTPException(status_code=413, detail="Image dimensions exceed the supported limit.")
                uploaded_image.verify()
        except HTTPException:
            raise
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            raise HTTPException(status_code=400, detail="The uploaded file is not a valid supported image.") from exc

        disease_name, confidence, model_source = await run_inference(image_bytes)
        display_name = format_disease_name(disease_name)
        if confidence < 0.50:
            candidate_knowledge = get_disease_knowledge(disease_name)
            candidate_symptoms = candidate_knowledge.get("symptoms")
            return {
                "disease": "Unable to identify reliably",
                "disease_hindi": "विश्वसनीय पहचान नहीं हो सकी",
                "candidate_disease": display_name,
                "confidence": confidence,
                "symptoms": (
                    f"Possible signs of {display_name}: {candidate_symptoms} "
                    "This is not a confirmed diagnosis."
                    if candidate_symptoms
                    else "The top model match is not confident enough to describe as a diagnosis."
                ),
                "prevention": candidate_knowledge.get(
                    "prevention",
                    "Use a clear, well-lit close-up of the affected leaf, with little background.",
                ),
                "recommendation": (
                    "This is only a possible match. Retake the photo or ask a local agricultural "
                    "expert to confirm the disease before choosing a treatment."
                ),
                "source": model_source,
                "status": "uncertain",
            }

        knowledge = get_disease_knowledge(disease_name)
        return {
            "disease": display_name,
            "disease_hindi": knowledge.get("disease_hindi", display_name),
            "confidence": confidence,
            "symptoms": knowledge.get(
                "symptoms",
                "A matching reference description is not available for this model class.",
            ),
            "prevention": knowledge.get(
                "prevention",
                "Keep the crop monitored and avoid spreading plant material between plants.",
            ),
            "recommendation": knowledge.get(
                "recommendation",
                "Confirm the result with a local agricultural expert before treatment.",
            ),
            "source": model_source,
            "status": "success",
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Plant disease analysis request failed")
        raise HTTPException(status_code=500, detail="Plant disease analysis failed.") from exc

@app.get("/finance/schemes")
async def get_schemes(state: Optional[str] = None):
    supabase_client = require_supabase_client()
    query = supabase_client.table("finance_schemes").select("*")
    if state:
        query = query.eq("state", state)
    res = query.execute()
    return res.data

@app.get("/weather/alerts/{location}")
async def get_weather_alerts(location: str):
    try:
        return local_weather_store.get_location_alerts(location)
    except (OSError, sqlite3.Error) as exc:
        logger.exception("Could not load local weather alerts")
        raise HTTPException(status_code=503, detail="Weather alerts are unavailable from local storage.") from exc

# --- EXISTING ROUTES (KEEP FOR COMPATIBILITY) ---

@app.get("/profile/{user_id}", response_model=Profile)
async def get_profile(user_id: UUID):
    supabase_client = require_supabase_client()
    res = supabase_client.table("profiles").select("*").eq("id", str(user_id)).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    return res.data[0]

@app.get("/fields/{user_id}", response_model=List[Field])
async def get_user_fields(user_id: UUID):
    supabase_client = require_supabase_client()
    res = supabase_client.table("fields").select("*").eq("user_id", str(user_id)).execute()
    return res.data

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
