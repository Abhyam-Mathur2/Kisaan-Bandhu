export const DEHRADUN_COORDINATES = Object.freeze({
  lat: 30.3165,
  lon: 78.0322,
});

export const DEHRADUN_LOCATION = "Dehradun, Uttarakhand";

export const DEHRADUN_CITY_FORECAST = {
  date: "7 December 2026",
  shortDate: "7 Dec",
  maxTemperatureC: 23,
  minTemperatureC: 9,
  skyCondition: "Mainly clear, becoming partly cloudy towards afternoon or evening.",
  sourceName: "India Meteorological Department (IMD), Dehradun City Forecast",
  sourceUrl: "https://mausam.imd.gov.in/dehradun/mcdata/DehradunCityForecast.pdf",
  issuedAt: "6 December 2026",
};

export const DEHRADUN_WEATHER_REPORT = {
  location: DEHRADUN_LOCATION,
  city: "Dehradun",
  country: "IN",
  temperature: 20.4,
  maxTemperatureC: 20.4,
  minTemperatureC: 11.2,
  humidity: null,
  windSpeed: null,
  precipitationChance: null,
  description: "IMD reported a high of 20.4 C and a low of 11.2 C on 6 December 2026.",
  rainPrediction: {
    chance24h: null,
    expectedRainMm24h: 0.1,
    likelyStartLocal: null,
    hourlyChances: [],
  },
  climateFeatures: {
    rainfall24hMm: 0.1,
    rainfall5dMm: null,
    humidityPct: null,
    windSpeedMs: null,
  },
  reportDate: "6 December 2026",
  sourceName: "India Meteorological Department (IMD)",
  sourceUrl: "https://mausam.imd.gov.in/imd_latest/contents/Todaysweather_mc.php?id=31",
  rainfallSourceName: "IMD Dehradun daily rainfall report",
  rainfallSourceUrl: "https://mausam.imd.gov.in/dehradun/mcdata/DAILY_RAINFALL.pdf",
  fetchedAt: "2026-12-06T08:30:00+05:30",
  coordinates: DEHRADUN_COORDINATES,
  cityForecast: DEHRADUN_CITY_FORECAST,
};

export const DEHRADUN_IMD_FORECAST = {
  location: DEHRADUN_LOCATION,
  riskTier: "No Dehradun district alert listed",
  riskScore: null,
  riskProbabilities: null,
  reliabilityTier: "IMD district forecast",
  insufficientData: false,
  dataFreshness: { status: "Issued 6 December 2026 at 18:00 IST; seven-day forecast" },
  labelDisclaimer: "Forecast conditions can change; consult the latest IMD bulletin.",
  mitigationAdvice: "The IMD bulletin says dry weather is likely in the remaining Uttarakhand districts; Dehradun is not listed among districts forecast to receive rain or snowfall.",
  forecastSummary: "For Dehradun city on 7 December, IMD forecasts mainly clear skies becoming partly cloudy, with a high of 23 C and a low of 9 C.",
  sourceName: "India Meteorological Department (IMD), District-Level Weather Forecast",
  sourceUrl: "https://mausam.imd.gov.in/dehradun/mcdata/DISTRICT_FORECAST.pdf",
  issuedAt: "6 December 2026, 18:00 IST",
  validPeriod: "Seven days from issue",
  cityForecast: DEHRADUN_CITY_FORECAST,
};

export const DEHRADUN_CROP_REFERENCE = {
  location: DEHRADUN_LOCATION,
  crop: "Wheat",
  varieties: ["DBW 371", "DBW 372"],
  summary: "ICAR-IISWC reported distributing DBW 371 and DBW 372 to farmers in Raipur Block, Dehradun, and described them as recommended for northern India.",
  yieldNote: "The ICAR report gives a 40–50 quintal/hectare yield potential for the Dehradun region; this is a potential, not a yield guarantee.",
  sourceName: "ICAR-IISWC",
  sourceUrl: "https://icar.gov.in/en/icar-iiswc-introduces-new-wheat-varieties-farmers-raipur-block-dehradun",
  sourceDate: "30 October 2025",
  soilGuidance: "For field-specific fertilizer advice, use nutrient values from your current Soil Health Card; soil tests vary by field.",
  soilSourceName: "Uttarakhand Agriculture Department, Soil Testing guidance",
  soilSourceUrl: "https://agriculture.uk.gov.in/scheme/soil-health-management-soil-testing/",
  soilSourceDate: "1 February 2025",
};

export const DEHRADUN_MARKET_REPORT = {
  state: "Uttarakhand",
  city: "Dehradun",
  reportDate: "5 December 2026",
  checkedDate: "7 December 2026",
  availabilityNote: "The latest Dehradun mandi report available at the time checked was dated 5 December; no prices dated 7 December were listed.",
  sourceName: "Mandi Bhav India (sources listed: Agmarknet, eNAM, NECC)",
  sourceUrl: "https://mandibhavindia.in/en/mandi/uttarakhand/dehradun/dehradun",
  records: [
    { state: "Uttarakhand", district: "Dehradun", market: "Dehradun", commodity: "Apple", variety: "Grade B", arrivalDate: "05/12/2026", minPrice: 6500, maxPrice: 10500, modalPrice: 9500 },
    { state: "Uttarakhand", district: "Dehradun", market: "Dehradun", commodity: "Tomato", variety: "Grade B", arrivalDate: "05/12/2026", minPrice: 800, maxPrice: 1450, modalPrice: 1200 },
    { state: "Uttarakhand", district: "Dehradun", market: "Dehradun", commodity: "Cabbage", variety: "Grade B", arrivalDate: "05/12/2026", minPrice: 850, maxPrice: 1250, modalPrice: 1050 },
    { state: "Uttarakhand", district: "Dehradun", market: "Dehradun", commodity: "Potato", variety: "Grade B", arrivalDate: "01/12/2026", minPrice: 450, maxPrice: 750, modalPrice: 600 },
  ],
};
