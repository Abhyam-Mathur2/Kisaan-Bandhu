import { useEffect, useState } from "react";
import { fetchWeather } from "../data/weatherService";
import { fetchClimateRiskAssessment } from "../data/climateService";
import { subscribeToLocationAlerts } from "../data/alertsService";

export function useLocationAlerts(coordinates) {
  const [result, setResult] = useState(null);
  const { lat, lon } = coordinates;
  const requestKey = `${lat}:${lon}`;

  useEffect(() => {
    let active = true;
    let unsubscribe;
    let riskErrorMessage = null;

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      Promise.resolve().then(() => {
        if (active) {
          setResult({
            requestKey,
            alerts: [],
            location: null,
            weather: null,
            isLoading: false,
            error: "Allow location access to load weather alerts for your area.",
            riskError: null,
          });
        }
      });
      return undefined;
    }

    fetchWeather(lat, lon)
      .then((weather) => {
        if (!active) {
          return;
        }
        setResult({
          requestKey,
          alerts: [],
          location: weather.location,
          weather,
          isLoading: true,
          error: null,
          riskError: null,
        });
        Promise.resolve()
          .then(() => fetchClimateRiskAssessment({ lat, lon }, weather))
          .catch((riskError) => {
            if (active) {
              riskErrorMessage = `Live climate assessment failed: ${riskError.message}`;
              setResult((current) => current?.requestKey === requestKey
                ? {
                    ...current,
                    riskError: riskErrorMessage,
                  }
                : current);
            }
          });
        subscribeToLocationAlerts(
          weather.location,
          (items) => {
            if (!active) {
              return;
            }
            setResult({
              requestKey,
              alerts: items,
              location: weather.location,
              weather,
              isLoading: false,
              error: null,
              riskError: riskErrorMessage,
            });
          },
          (subscriptionError) => {
            if (!active) {
              return;
            }
            setResult({
              requestKey,
              alerts: [],
              location: weather.location,
              weather,
              isLoading: false,
              error: subscriptionError.message || "Unable to subscribe to live weather alerts.",
              riskError: riskErrorMessage,
            });
          }
        )
          .then((stop) => {
            if (active) {
              unsubscribe = stop;
            } else {
              stop();
            }
          })
          .catch((subscriptionError) => {
            if (active) {
              setResult({
                requestKey,
                alerts: [],
                location: weather.location,
                weather,
                isLoading: false,
                error: subscriptionError.message || "Unable to subscribe to live weather alerts.",
                riskError: riskErrorMessage,
              });
            }
          });
      })
      .catch((loadError) => {
        if (active) {
          setResult({
            requestKey,
            alerts: [],
            location: null,
            weather: null,
            isLoading: false,
            error: loadError.message || "Unable to load alerts for this location.",
            riskError: null,
          });
        }
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [lat, lon, requestKey]);

  const current = result?.requestKey === requestKey;
  return current
    ? result
    : { alerts: [], location: null, weather: null, isLoading: true, error: null, riskError: null };
}
