import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  retrieveRelevantMemories,
  type StoredFarmerMemory,
} from "./memory_logic.ts";

interface FarmerMemoryRetrievalOptions {
  farmerId: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  query: string;
}

export async function fetchRelevantFarmerMemories({
  farmerId,
  supabaseUrl,
  serviceRoleKey,
  query,
}: FarmerMemoryRetrievalOptions) {
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: farmer, error: farmerError } = await supabase
    .from("memory_farmers")
    .select("id")
    .eq("id", farmerId)
    .eq("identity_kind", "demo")
    .maybeSingle();

  if (farmerError || !farmer) {
    throw new Error("Could not verify the configured demo farmer for memory retrieval.");
  }

  const { data: memoryRows, error: memoryError } = await supabase
    .from("farmer_memories")
    .select("id, category, content, status")
    .eq("farmer_id", farmerId)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (memoryError) {
    throw new Error("Could not retrieve active farmer memories.");
  }

  const memories: StoredFarmerMemory[] = Array.isArray(memoryRows)
    ? memoryRows.filter((memory): memory is StoredFarmerMemory =>
      typeof memory?.id === "string"
      && typeof memory?.category === "string"
      && typeof memory?.content === "string"
      && typeof memory?.status === "string"
    )
    : [];

  return retrieveRelevantMemories(memories, query);
}
