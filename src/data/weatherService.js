

function buildRainPrediction(forecastJson) {
  const items = Array.isArray(forecastJson?.list) ? forecastJson.list.slice(0, 8) : [];
  if (items.length === 0) {
    throw new Error("OpenWeather forecast response contains no forecast periods.");
  }

  const hourlyChances = items.map((item) => Math.round(Number(item.pop || 0) * 100));
  const chance24h = Math.max(...hourlyChances);
  const expectedRainMm24h = Number(
    items.reduce((sum, item) => sum + Number(item.rain?.["3h"] || 0), 0).toFixed(1)
  );

  const likelyStart = items.find((item) => Number(item.pop || 0) >= 0.4);
  const likelyStartLocal = likelyStart?.dt_txt
    ? new Date(likelyStart.dt_txt).toLocaleString()
    : null;

  return {
    chance24h,
    expectedRainMm24h,
    likelyStartLocal,
    hourlyChances,
  };
}

function toWeatherPayload(currentJson, forecastJson, lat, lon) {
  const forecastItems = Array.isArray(forecastJson?.list) ? forecastJson.list : [];
  const temperature = Number(currentJson?.main?.temp);
  const humidity = Number(currentJson?.main?.humidity);
  const windSpeedMs = Number(currentJson?.wind?.speed);
  if (
    !forecastItems.length
    || !Number.isFinite(temperature)
    || !Number.isFinite(humidity)
    || !Number.isFinite(windSpeedMs)
  ) {
    throw new Error("OpenWeather returned incomplete current or forecast data.");
  }
  const rainPrediction = buildRainPrediction(forecastJson);
  const city = currentJson?.name;
  const country = currentJson?.sys?.country;
  const readableLocation = city && country
    ? `${city}, ${country}`
    : city || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;

  const nextFiveDayItems = forecastItems.slice(0, 40);
  const temperatures = nextFiveDayItems.map((item) => Number(item.main?.temp));
  if (temperatures.some((value) => !Number.isFinite(value))) {
    throw new Error("OpenWeather forecast is missing temperature values.");
  }
  const averageForecastTemperature = temperatures.reduce((sum, value) => sum + value, 0)
    / nextFiveDayItems.length;
  const rainfall5dMm = nextFiveDayItems.reduce(
    (sum, item) => sum + Number(item.rain?.["3h"] || 0),
    0
  );

  return {
    location: readableLocation,
    city,
    country,
    temperature: Math.round(temperature),
    humidity: Math.round(humidity),
    windSpeed: Math.round(windSpeedMs * 3.6),
    precipitationChance: rainPrediction.chance24h,
    description: currentJson.weather?.[0]?.description || "Current conditions",
    rainPrediction,
    climateFeatures: {
      temperatureAnomalyC: Number((averageForecastTemperature - temperature).toFixed(2)),
      rainfall24hMm: Number(rainPrediction.expectedRainMm24h.toFixed(2)),
      rainfall5dMm: Number(rainfall5dMm.toFixed(2)),
      humidityPct: humidity,
      windSpeedMs,
    },
    current: currentJson,
    forecast: forecastJson,
    fetchedAt: new Date().toISOString(),
    coordinates: { lat, lon },
  };
}

export async function fetchWeather(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("A valid geolocation is required to fetch live weather.");
  }
  const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY;
  const baseUrl = import.meta.env.VITE_OPENWEATHER_BASE_URL;

  if (!apiKey) {
    throw new Error("Missing VITE_OPENWEATHER_API_KEY. Configure live weather access.");
  }
  if (!baseUrl) {
    throw new Error("Missing VITE_OPENWEATHER_BASE_URL. Configure the OpenWeather API base URL.");
  }

  const normalizedBaseUrl = baseUrl.replace(/\/$/, "");
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    appid: apiKey,
    units: "metric",
  });
  const currentUrl = `${normalizedBaseUrl}/data/2.5/weather?${params}`;
  const forecastUrl = `${normalizedBaseUrl}/data/2.5/forecast?${params}`;

  try {
    const [currentResponse, forecastResponse] = await Promise.all([
      fetch(currentUrl),
      fetch(forecastUrl),
    ]);

    if (!currentResponse.ok) {
      throw new Error(`OpenWeather current HTTP ${currentResponse.status}`);
    }

    if (!forecastResponse.ok) {
      throw new Error(`OpenWeather forecast HTTP ${forecastResponse.status}`);
    }

    const [currentData, forecastData] = await Promise.all([
      currentResponse.json(),
      forecastResponse.json(),
    ]);

    return toWeatherPayload(currentData, forecastData, lat, lon);
  } catch (error) {
    throw new Error(`Live OpenWeather request failed: ${error.message}`);
  }
}
