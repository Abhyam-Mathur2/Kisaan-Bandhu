# 🌾 Kisaan Bandhu

**Kisaan Bandhu** is a comprehensive *Climate Intelligence System for Resilient Agriculture*, built to empower Indian farmers with real-time, actionable insights. Featuring a state-of-the-art AI Voice Facilitator, it provides ultra-low latency, multi-lingual agricultural assistance directly to farmers on their mobile devices or desktops.

## ✨ Key Features

- 🎙️ **Bandhu Voice Facilitator**: Ultra-low latency voice conversational AI powered by **ElevenLabs WebRTC**, tuned for Hindi and regional dialects. Speaks naturally like a companion to guide farmers.
- 💬 **AI Smart Chat**: Context-aware agricultural assistant powered by **Groq (Llama 3)**, understanding both Hindi and English text/voice inputs via **Whisper**.
- 🦠 **Crop Disease Detection**: Upload photos of infected leaves for instant AI analysis and actionable mitigation strategies.
- ⛅ **Real-Time Weather Alerts**: Localized weather risk assessments to help farmers plan irrigation and harvests.
- 💰 **Finance & Government Schemes**: Curated access to active agricultural schemes, subsidies, and financial support.
- 📈 **Market Insights**: Access to current Mandi prices and localized market trends.

---

## 🛠️ Technology Stack

**Frontend**
- React 18 & Vite
- Tailwind CSS & Framer Motion
- Lucide React (Icons)
- `@elevenlabs/react` (v1.0.0 WebRTC SDK)

**Backend**
- **FastAPI** serves trained crop-recommendation and climate-stress models.
- **Supabase Edge Functions** handle chat, voice tokens, and location-filtered alerts.
- **Supabase** persists crop recommendations, climate assessments, and high-risk alerts.

**AI Integrations**
- **ElevenLabs**: Conversational AI and voice synthesis.
- **Groq**: Lightning-fast Llama-3 inference and Whisper audio transcription.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- Python 3.10+
- [Supabase CLI](https://supabase.com/docs/guides/cli) installed (`npm install -g supabase`)
- API access: Supabase, Groq, ElevenLabs, OpenWeather, and data.gov.in.

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Abhyam-Mathur2/Kisaan-Bandhu.git
cd Kisaan-Bandhu
npm install
```

### 2. Environment Variables
Create a `.env` file in the root directory based on `.env.example` (or configure via Vite):
```env
# Supabase Edge Functions and FastAPI use separate base URLs.
VITE_API_BASE_URL=https://<YOUR_PROJECT_ID>.supabase.co/functions/v1
VITE_BACKEND_URL=http://localhost:8000
VITE_ELEVENLABS_AGENT_ID=your_elevenlabs_agent_id
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_OPENWEATHER_BASE_URL=https://api.openweathermap.org
VITE_OPENWEATHER_API_KEY=your_openweather_api_key
VITE_DATA_GOV_BASE_URL=https://api.data.gov.in/resource
VITE_DATA_GOV_SOIL_RESOURCE_ID=your_soil_resource_id
VITE_DATA_GOV_API_KEY=your_data_gov_api_key

# Server-only secrets; never prefix these with VITE_.
SUPABASE_URL=https://<YOUR_PROJECT_ID>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
GROQ_API_KEY=your_groq_api_key
ELEVENLABS_API_KEY=your_elevenlabs_api_key
ELEVENLABS_AGENT_ID=your_elevenlabs_agent_id
```

The Vite variables are public in the browser bundle. Keep the Supabase service-role, Groq, and ElevenLabs keys on the server only.

### 3. Install and Run the FastAPI Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python evaluate_baselines.py
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The training command downloads the crop dataset and NASA POWER historical weather observations, benchmarks the models, and writes the API artifacts to `backend/models/` plus metrics to `backend/evaluation_results.json`. It requires an internet connection and reports download or training errors instead of substituting sample data. To select a fixed weather period, pass `--start-date YYYY-MM-DD --end-date YYYY-MM-DD`.

The crop model uses Mali, S. (2024), [Crop Recommendation dataset (v2)](https://doi.org/10.6084/m9.figshare.26308696.v2), licensed CC BY 4.0. Climate weather observations come from [NASA POWER](https://power.larc.nasa.gov/docs/services/api/temporal/daily/), also CC BY 4.0. Climate training labels are an explicitly disclosed weather-stress proxy generated from temperature change, precipitation, humidity, and wind thresholds; they are **not observed crop-loss or field-impact labels**, so the climate score is not a validated estimate of crop damage.

Apply `backend/database/features_v2.sql` in the Supabase SQL editor before using the persisted alerts and climate-risk history.

### 4. Deploy Supabase Edge Functions
Use the provided PowerShell script to deploy:

```powershell
# Logs in, sets secrets, and deploys all 8 edge functions
.\deploy-functions.ps1
```
*(If you are on Linux/Mac, you can deploy them manually using `supabase functions deploy <name>`)*

### 5. Run the Development Server
```bash
npm run dev
```
The app will be available at [http://localhost:5173](http://localhost:5173).

---

## 📂 Project Structure

```
Kisaan-Bandhu/
├── src/
│   ├── components/       # Reusable UI components (BandhuAssistant, Cards, Buttons)
│   ├── pages/            # Application views (Dashboard, VoiceAssistant, etc.)
│   ├── utils/            # Shared utilities (api.js edge function helpers)
│   └── context/          # React contexts (Language support)
├── supabase/
│   ├── functions/        # Deno Edge Functions (chat, voice-token, profile, etc.)
│   └── config.toml       # Supabase CLI configuration
├── backend/              # FastAPI ML API, model training, and evaluation
├── deploy-functions.ps1  # Deployment automation script
└── index.html            # Vite entry point
```

---

## 🤝 Contributing

We welcome contributions! Please follow standard GitHub Flow:
1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License
This project was developed for the CSI Build4Bharat Hackathon. All rights reserved.
