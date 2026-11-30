import { fetchClimateRiskAssessment } from "./climateService";
import { fetchCropRecommendation } from "./cropService";
import { fetchWeather } from "./weatherService";

export async function fetchLiveAdvisoryContext(coordinates) {
  const weather = await fetchWeather(coordinates.lat, coordinates.lon);
  const [crop, climate] = await Promise.all([
    fetchCropRecommendation(coordinates, weather),
    fetchClimateRiskAssessment(coordinates, weather),
  ]);
  const cropSummary = crop.recommendations
    .map((item) => `${item.crop} (${Math.round(item.confidence * 100)}%): ${item.rationale}`)
    .join("; ");
  const driverSummary = climate.drivers
    .map((item) => `${item.label} ${item.value}`)
    .join(", ");

  return [
    `Location: ${weather.location}.`,
    `Current temperature ${weather.temperature} C, humidity ${weather.humidity}%, wind ${weather.windSpeed} km/h.`,
    `Forecast precipitation: ${weather.climateFeatures.rainfall24hMm} mm in 24 hours; ${weather.climateFeatures.rainfall5dMm} mm in 5 days.`,
    `Top crops from live soil and weather inputs: ${cropSummary}.`,
    `Weather-stress proxy: ${climate.riskTier}, score ${Math.round(climate.riskScore)}/100. Main drivers: ${driverSummary}.`,
    `Mitigation: ${climate.mitigationAdvice}`,
  ].join("\n");
}
