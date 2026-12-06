import { fetchDehradunDistrictForecast } from "./climateService";
import { fetchRegionalCropReference } from "./cropService";
import { fetchWeather } from "./weatherService";

export async function fetchLiveAdvisoryContext(coordinates) {
  const weather = await fetchWeather(coordinates.lat, coordinates.lon);
  const [crop, climate] = await Promise.all([
    fetchRegionalCropReference(coordinates, weather),
    fetchDehradunDistrictForecast(coordinates, weather),
  ]);

  return [
    `Location: ${weather.location}.`,
    `IMD observations for ${weather.reportDate}: maximum ${weather.maxTemperatureC} C, minimum ${weather.minTemperatureC} C, and ${weather.rainPrediction.expectedRainMm24h} mm rainfall in the past 24 hours.`,
    `IMD city forecast for ${weather.cityForecast.date}: maximum ${weather.cityForecast.maxTemperatureC} C, minimum ${weather.cityForecast.minTemperatureC} C; ${weather.cityForecast.skyCondition}`,
    `IMD district forecast: ${climate.forecastSummary} Source: ${climate.sourceUrl}`,
    `ICAR regional crop reference: ${crop.summary} Varieties: ${crop.varieties.join(", ")}. Source: ${crop.sourceUrl}`,
    `Soil note: ${crop.soilGuidance} Source: ${crop.soilSourceUrl}`,
  ].join("\n");
}
