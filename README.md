# 🌾 Kisaan Bandhu

**Kisaan Bandhu** is a comprehensive *Climate Intelligence System for Resilient Agriculture*, built to empower Indian farmers with real-time, actionable insights. Featuring a state-of-the-art AI Voice Facilitator, it provides ultra-low latency, multi-lingual agricultural assistance directly to farmers on their mobile devices or desktops.

## ✨ Key Features

- 🎙️ **Bandhu Voice Facilitator**: Ultra-low latency, multilingual voice conversational AI powered by **ElevenLabs WebRTC**, with a choice of English, Hindi, and major Indian languages.
- 💬 **AI Smart Chat**: Context-aware agricultural assistant powered by **Groq (Llama 3)**, understanding both Hindi and English text/voice inputs via **Whisper**.
- 🦠 **Crop Disease Detection**: Upload photos of infected leaves for instant AI analysis and actionable mitigation strategies.
- ⛅ **Dehradun Weather & Alerts**: Dated India Meteorological Department observations and district forecasts.
- 💰 **Finance & Government Schemes**: Curated access to active agricultural schemes, subsidies, and financial support.
- 📈 **Market Insights**: Dated reported mandi prices for Dehradun.

---

## 🛠️ Technology Stack

**Frontend**
- React 18 & Vite
- Tailwind CSS & Framer Motion
- Lucide React (Icons)
- `@elevenlabs/react` (v1.0.0 WebRTC SDK)

**Backend**
- **FastAPI** exposes the crop-recommendation and climate-stress models for backend development.
- **Supabase Edge Functions** handle chat and voice tokens.
- **SQLite** stores backend climate assessments and weather alerts.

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

The Vite variables are public in the browser bundle. Keep the Supabase service-role, Groq, and ElevenLabs keys on the server only. The Dehradun dashboard pages use dated source records rather than live weather, soil, market, or climate API calls. The 7 December 2026 snapshot includes the IMD city forecast for that date; the latest mandi prices available in the cited source were dated 5 December. Weather and alerts link to IMD reports; crop varieties link to ICAR; mandi prices link to the cited market report. District-wide soil NPK/pH values are not bundled because they vary by field; use a current Soil Health Card for field-specific fertilizer advice.

For local development, the voice assistant requests its signed conversation token from the FastAPI backend at `/voice/token`. Keep `ELEVENLABS_API_KEY` and `ELEVENLABS_AGENT_ID` in the root `.env` as server-only variables; the local voice flow does not call the Supabase `voice-token` Edge Function.

The page language picker offers English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, and Urdu. Shared navigation, landing, sign-in/sign-up text, and dashboard page headings are localized; source reports and some detailed dashboard copy remain in their original language.

The voice language selector sends the selected language to the ElevenLabs agent for each call. Enable the same additional languages in the agent's **Additional Languages** settings and configure suitable voices there; languages not enabled in the agent may not work. See the [ElevenLabs language setup guide](https://elevenlabs.io/docs/eleven-agents/customization/voice/customization/language).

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

Climate-risk assessments and high-risk weather alerts are stored locally in `backend/local_data/weather.db`. They do not require Supabase tables or service-role credentials.

Disease detection prefers the Apache-2.0 [`neghani/plantvillage-resnet18`](https://huggingface.co/neghani/plantvillage-resnet18) classifier, pinned to a fixed model revision and downloaded to the local Hugging Face cache on first backend startup. Its 38 labels cover a fixed set of crops and diseases; it is not an exact diagnostic tool, and field-photo performance can be substantially lower than its PlantVillage test score. If the pretrained model cannot be downloaded or loaded, the bundled local classifier is used as a fallback.

### 4. Deploy Supabase Edge Functions
Use the provided PowerShell script to deploy:

```powershell
# Logs in, sets secrets, and deploys all 8 edge functions
.\deploy-functions.ps1
```
*(If you are on Linux/Mac, you can deploy them manually using `supabase functions deploy <name>`)*

### Long-term chat memory (prototype; opt-in)

Bandhu chat can persist conversation sessions and extract/retrieve farmer-specific memories through the Supabase `chat` Edge Function. Apply the memory migrations before enabling it:

```powershell
supabase db push
supabase secrets set GROQ_API_KEY=your_groq_api_key SUPABASE_URL=https://your-project.supabase.co SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
supabase functions deploy chat
```

The seeded demo owner is `00000000-0000-4000-8000-000000000001`. Set `DEMO_MEMORY_FARMER_ID` as an Edge Function secret to that value only when shared demo memory is acceptable. The app currently uses mock login, so all users would share this one memory owner; leave it unset on public or production deployments until memory ownership is connected to authenticated farmer accounts. The memory migrations add database tables and functions, but do not enable memory by themselves.

The local ElevenLabs voice-token flow remains on the FastAPI backend; these Supabase settings apply to chat memory and summaries only.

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
