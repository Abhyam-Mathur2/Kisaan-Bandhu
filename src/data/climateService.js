import { backendPost } from "../utils/api";
import { fetchWeather } from "./weatherService";

export async function fetchClimateRiskAssessment({ lat, lon }, currentWeather = null) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("Allow location access to assess weather stress for your farm.");
  }

  const weather = currentWeather || await fetchWeather(lat, lon);
  const result = await backendPost("/climate-risk/predict", {
    location: weather.location,
    coordinates: { lat, lon },
    weather_features: {
      temperature_anomaly_c: weather.climateFeatures.temperatureAnomalyC,
      precipitation_24h_mm: weather.climateFeatures.rainfall24hMm,
      precipitation_5d_mm: weather.climateFeatures.rainfall5dMm,
      humidity_pct: weather.climateFeatures.humidityPct,
      wind_speed_ms: weather.climateFeatures.windSpeedMs,
    },
    current_weather: weather.current,
    forecast_weather: weather.forecast,
  });
  if (
    !Number.isFinite(result?.riskScore)
    || !["low", "moderate", "high"].includes(result?.riskTier)
    || !Array.isArray(result?.drivers)
  ) {
    throw new Error("The climate risk service returned an invalid response.");
  }
  return {
    ...result,
    riskProbabilities: result.risk_probabilities,
    reliabilityTier: result.reliability_tier,
    insufficientData: result.insufficient_data,
    dataFreshness: result.data_freshness,
    labelDisclaimer: result.label_disclaimer,
  };
}
