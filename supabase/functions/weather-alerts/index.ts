import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, json, error } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;

  if (req.method !== "GET") {
    return error("Method not allowed", 405);
  }

  // Extract location from URL path: /weather-alerts/<location>
  const url = new URL(req.url);
  const pathParts = url.pathname.split("/").filter(Boolean);
  const location = pathParts[pathParts.length - 1];

  if (!location || location === "weather-alerts") {
    return error("Location is required. Use /weather-alerts/<location>", 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return error("Weather alerts storage is not configured.", 503);
  }

  let decodedLocation: string;
  try {
    decodedLocation = decodeURIComponent(location);
  } catch {
    return error("Location path is invalid.", 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data, error: dbError } = await supabase
    .from("weather_alerts")
    .select("*")
    .eq("location_name", decodedLocation)
    .order("created_at", { ascending: false })
    .limit(100);

  if (dbError) {
    return error(`Database error: ${dbError.message}`, 500);
  }

  return json(data ?? []);
});
