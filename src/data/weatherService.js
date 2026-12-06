import {
  DEHRADUN_COORDINATES,
  DEHRADUN_LOCATION,
  DEHRADUN_WEATHER_REPORT,
} from "./dehradunReferenceData";

export async function fetchWeather() {
  return DEHRADUN_WEATHER_REPORT;
}

export async function reverseGeocode(lat = DEHRADUN_COORDINATES.lat, lon = DEHRADUN_COORDINATES.lon) {
  return {
    name: "Dehradun",
    state: "Uttarakhand",
    country: "IN",
    lat,
    lon,
    display_name: DEHRADUN_LOCATION,
  };
}
