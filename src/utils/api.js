/**
 * Shared API utility for all Supabase Edge Function calls.
 * Adds the Supabase anon key to the Authorization and apikey headers required by Edge Functions.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

function requireConfig(value, name) {
  if (!value) {
    throw new Error(`Missing ${name}. Configure it in the frontend environment.`);
  }
  return value;
}

/** Returns headers needed for every Edge Function request */
function getEdgeHeaders(extra = {}) {
  const anonKey = requireConfig(SUPABASE_ANON_KEY, "VITE_SUPABASE_ANON_KEY");
  return {
    "Authorization": `Bearer ${anonKey}`,
    "apikey": anonKey,
    ...extra,
  };
}

/**
 * POST JSON to a Supabase Edge Function.
 * @param {string} fn  - Function name (e.g. "chat")
 * @param {object} body - JSON-serialisable body
 */
export async function edgePost(fn, body) {
  const baseUrl = requireConfig(API_BASE_URL, "VITE_API_BASE_URL");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/${fn}`, {
    method: "POST",
    headers: getEdgeHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[${fn}] ${res.status}: ${text}`);
  }
  return res.json();
}

/**
 * GET from a Supabase Edge Function (optional path suffix and query params).
 * @param {string} fn    - Function name (e.g. "voice-token")
 * @param {string} [suffix] - Optional path suffix (e.g. "/some-id")
 * @param {object} [params] - Optional query parameters
 */
export async function edgeGet(fn, suffix = "", params = {}) {
  const baseUrl = requireConfig(API_BASE_URL, "VITE_API_BASE_URL");
  const url = new URL(`${baseUrl.replace(/\/$/, "")}/${fn}${suffix}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), {
    method: "GET",
    headers: getEdgeHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[${fn}] ${res.status}: ${text}`);
  }
  return res.json();
}

/**
 * POST multipart/form-data to a Supabase Edge Function (for file uploads).
 * @param {string} fn       - Function name (e.g. "voice-to-text")
 * @param {FormData} formData - FormData object
 */
export async function edgePostForm(fn, formData) {
  const baseUrl = requireConfig(API_BASE_URL, "VITE_API_BASE_URL");
  // Don't set Content-Type — browser sets it with boundary automatically
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/${fn}`, {
    method: "POST",
    headers: getEdgeHeaders(),
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`[${fn}] ${res.status}: ${text}`);
  }
  return res.json();
}

/** POST JSON to the FastAPI machine-learning service. */
export async function backendPost(path, body) {
  const baseUrl = requireConfig(BACKEND_URL, "VITE_BACKEND_URL");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend ${res.status}: ${text}`);
  }
  return res.json();
}

/** POST multipart/form-data to the FastAPI machine-learning service. */
export async function backendPostForm(path, formData) {
  const baseUrl = requireConfig(BACKEND_URL, "VITE_BACKEND_URL");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend ${res.status}: ${text}`);
  }
  return res.json();
}

/** GET JSON from the FastAPI machine-learning service. */
export async function backendGet(path) {
  const baseUrl = requireConfig(BACKEND_URL, "VITE_BACKEND_URL");
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend ${res.status}: ${text}`);
  }
  return res.json();
}

export function getSupabaseConfig() {
  const functionsUrl = requireConfig(API_BASE_URL, "VITE_API_BASE_URL");
  const supabaseUrl = functionsUrl.replace(/\/functions\/v1\/?$/, "");
  if (supabaseUrl === functionsUrl) {
    throw new Error("VITE_API_BASE_URL must end in /functions/v1 to configure Supabase.");
  }
  return {
    url: supabaseUrl,
    anonKey: requireConfig(SUPABASE_ANON_KEY, "VITE_SUPABASE_ANON_KEY"),
  };
}
