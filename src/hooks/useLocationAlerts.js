import { useEffect, useState } from "react";
import { fetchWeather } from "../data/weatherService";
import { subscribeToLocationAlerts } from "../data/alertsService";

export function useLocationAlerts(coordinates) {
  const [result, setResult] = useState(null);
  const { lat, lon } = coordinates;
  const requestKey = `${lat}:${lon}`;

  useEffect(() => {
    let active = true;
    let unsubscribe;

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
              riskError: null,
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
              error: subscriptionError.message || "Unable to load weather advisories.",
              riskError: null,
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
                error: subscriptionError.message || "Unable to load weather advisories.",
                riskError: null,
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
