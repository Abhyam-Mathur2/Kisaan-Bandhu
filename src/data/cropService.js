import { backendPost } from "../utils/api";
import { fetchWeather } from "./weatherService";

const SOIL_FIELDS = {
  nitrogen: ["n", "nitrogen", "availablenitrogen", "nitrogenkgha", "nkgha"],
  phosphorus: ["p", "phosphorus", "availablephosphorus", "phosphoruskgha", "pkgha", "p2o5", "availablep2o5"],
  potassium: ["k", "potassium", "availablepotassium", "potassiumkgha", "kkgha", "k2o", "availablek2o"],
  ph: ["ph", "soilph", "phvalue"],
};

const LOCATION_FIELDS = ["district", "block", "taluk", "tehsil", "village", "city", "state"];

function normalizedKey(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function readNumericField(record, aliases, label) {
  const key = Object.keys(record).find((candidate) => aliases.includes(normalizedKey(candidate)));
  const value = Number(key ? record[key] : NaN);
  if (!Number.isFinite(value)) {
    throw new Error(`The configured data.gov.in soil resource has no valid ${label} value.`);
  }
  return value;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findCoordinate(record, names) {
  const key = Object.keys(record).find((candidate) => {
    const normalized = normalizedKey(candidate);
    return names.some((name) => normalized === name || normalized.startsWith(name));
  });
  const value = Number(key ? record[key] : NaN);
  return Number.isFinite(value) ? value : null;
}

function findLocationKey(record, field) {
  return Object.keys(record).find((candidate) => {
    const normalized = normalizedKey(candidate);
    return normalized === field || normalized.startsWith(`${field}name`);
  });
}

function selectSoilRecord(records, lat, lon, locationParts) {
  const coordinateMatches = records
    .map((record) => ({
      record,
      lat: findCoordinate(record, ["lat", "latitude"]),
      lon: findCoordinate(record, ["lon", "lng", "longitude"]),
    }))
    .filter((entry) => entry.lat !== null && entry.lon !== null);

  if (coordinateMatches.length) {
    const nearest = coordinateMatches
      .map((entry) => ({ ...entry, distance: haversineKm(lat, lon, entry.lat, entry.lon) }))
      .sort((left, right) => left.distance - right.distance)[0];
    if (nearest.distance > 50) {
      throw new Error("No data.gov.in soil sample is available within 50 km of your location.");
    }
    return { ...nearest.record, sampleDistanceKm: Number(nearest.distance.toFixed(1)) };
  }

  const searchTerms = locationParts.map(normalizedKey).filter(Boolean);
  if (!searchTerms.length) {
    throw new Error("The data.gov.in soil resource has no coordinates; location could not be matched.");
  }
  const matched = records.find((record) => {
    const values = LOCATION_FIELDS.flatMap((field) => {
      const key = findLocationKey(record, field);
      return key ? [normalizedKey(record[key])] : [];
    });
    return values.some((value) => searchTerms.some((term) => value === term || value.includes(term)));
  });
  if (!matched) {
    throw new Error("No data.gov.in soil record matched your current location.");
  }
  return matched;
}

async function reverseGeocode(lat, lon, apiKey, baseUrl) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    limit: "1",
    appid: apiKey,
  });
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/geo/1.0/reverse?${params}`);
  if (!response.ok) {
    throw new Error(`OpenWeather reverse geocoding HTTP ${response.status}`);
  }
  const locations = await response.json();
  return Array.isArray(locations) && locations.length
    ? [locations[0].name, locations[0].state, locations[0].country].filter(Boolean)
    : [];
}

async function fetchSoilReport(lat, lon) {
  const baseUrl = import.meta.env.VITE_DATA_GOV_BASE_URL;
  const resourceId = import.meta.env.VITE_DATA_GOV_SOIL_RESOURCE_ID;
  const apiKey = import.meta.env.VITE_DATA_GOV_API_KEY;
  const openWeatherApiKey = import.meta.env.VITE_OPENWEATHER_API_KEY;
  const openWeatherBaseUrl = import.meta.env.VITE_OPENWEATHER_BASE_URL;
  if (!baseUrl || !resourceId || !apiKey) {
    throw new Error("Configure VITE_DATA_GOV_BASE_URL, VITE_DATA_GOV_SOIL_RESOURCE_ID, and VITE_DATA_GOV_API_KEY.");
  }
  if (!openWeatherApiKey || !openWeatherBaseUrl) {
    throw new Error("Configure VITE_OPENWEATHER_API_KEY and VITE_OPENWEATHER_BASE_URL for soil location matching.");
  }

  const url = new URL(`${baseUrl.replace(/\/$/, "")}/${encodeURIComponent(resourceId)}`);
  url.searchParams.set("api-key", apiKey);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1000");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`data.gov.in soil request HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (!Array.isArray(payload.records) || payload.records.length === 0) {
    throw new Error("The configured data.gov.in soil resource returned no records.");
  }

  const locationParts = await reverseGeocode(
    lat,
    lon,
    openWeatherApiKey,
    openWeatherBaseUrl
  );
  const record = selectSoilRecord(payload.records, lat, lon, locationParts);
  return {
    nitrogen: readNumericField(record, SOIL_FIELDS.nitrogen, "nitrogen"),
    phosphorus: readNumericField(record, SOIL_FIELDS.phosphorus, "phosphorus"),
    potassium: readNumericField(record, SOIL_FIELDS.potassium, "potassium"),
    ph: readNumericField(record, SOIL_FIELDS.ph, "pH"),
    source: "data.gov.in",
    source_location: Object.fromEntries(
      LOCATION_FIELDS
        .map((field) => {
          const key = findLocationKey(record, field);
          return key ? [field, record[key]] : null;
        })
        .filter(Boolean)
    ),
    sample_distance_km: record.sampleDistanceKm ?? null,
  };
}

export async function fetchCropRecommendation({ lat, lon }, currentWeather = null) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("Allow location access to request a crop recommendation for your farm.");
  }

  const [weather, soil] = await Promise.all([
    currentWeather || fetchWeather(lat, lon),
    fetchSoilReport(lat, lon),
  ]);
  const result = await backendPost("/crop-recommendation", {
    ...soil,
    location: weather.location,
    coordinates: { lat, lon },
    temperature: weather.current.main.temp,
    humidity: weather.current.main.humidity,
    rainfall: weather.climateFeatures.rainfall5dMm,
    rainfall_period_days: 5,
  });
  if (!Array.isArray(result?.recommendations) || result.recommendations.length !== 3) {
    throw new Error("The crop recommendation service returned an invalid response.");
  }
  return result;
}
