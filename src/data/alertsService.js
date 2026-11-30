import { edgeGet, getSupabaseConfig } from "../utils/api";

let supabaseClient;

async function getClient() {
  if (!supabaseClient) {
    const { url, anonKey } = getSupabaseConfig();
    const { createClient } = await import("@supabase/supabase-js");
    supabaseClient = createClient(url, anonKey);
  }
  return supabaseClient;
}

export async function fetchLocationAlerts(location) {
  if (!location) {
    throw new Error("A location is required to load weather alerts.");
  }
  const alerts = await edgeGet(`weather-alerts/${encodeURIComponent(location)}`);
  if (!Array.isArray(alerts)) {
    throw new Error("The weather-alerts service returned an invalid response.");
  }
  return alerts;
}

export async function subscribeToLocationAlerts(location, onAlerts, onError) {
  if (!location) {
    throw new Error("A location is required to subscribe to weather alerts.");
  }

  const client = await getClient();
  let active = true;
  const refresh = () => {
    fetchLocationAlerts(location)
      .then((alerts) => {
        if (active) {
          onAlerts(alerts);
        }
      })
      .catch((error) => {
        if (active) {
          onError(error);
        }
      });
  };
  const channel = client
    .channel(`weather-alerts:${location}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "weather_alerts",
        filter: `location_name=eq.${location}`,
      },
      refresh
    )
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        onError(error || new Error(`Supabase alert subscription ${status.toLowerCase()}.`));
      }
    });
  refresh();

  return () => {
    active = false;
    client.removeChannel(channel);
  };
}
