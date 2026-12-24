import { createClient } from "@supabase/supabase-js";
import type { EventType, TurretData, TurretEvent } from "./types";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("Missing Supabase settings. See dashboard/.env.example.");

const supabase = createClient(url, key, { auth: { persistSession: false } });

// The public may only read these columns, so "*" would be refused
const COLUMNS = "id, created_at, event_type, confidence, cx, cy, annotated_path";
const LOG_LENGTH = 100;

interface Row {
  id: number;
  created_at: string;
  event_type: EventType;
  confidence: number;
  cx: number;
  cy: number;
  annotated_path: string;
}

function toEvent(row: Row): TurretEvent {
  return {
    id: row.id,
    createdAt: row.created_at,
    type: row.event_type,
    confidence: row.confidence,
    cx: row.cx,
    cy: row.cy,
    pan: null,
    photoPath: row.annotated_path,
  };
}

export async function fetchTurretData(): Promise<TurretData> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const today = midnight.toISOString();

  const [latest, sprayed, spotted] = await Promise.all([
    supabase
      .from("events")
      .select(COLUMNS)
      .not("annotated_path", "is", null)
      .order("id", { ascending: false })
      .limit(LOG_LENGTH)
      .returns<Row[]>(),
    supabase.from("events").select(COLUMNS).eq("event_type", "sprayed").gte("created_at", today).returns<Row[]>(),
    supabase.from("events").select("id", { count: "exact", head: true }).eq("event_type", "spotted").gte("created_at", today),
  ]);
  const error = latest.error ?? sprayed.error ?? spotted.error;
  if (error) throw error;

  return {
    events: (latest.data ?? []).map(toEvent),
    sprayedToday: (sprayed.data ?? []).map(toEvent),
    spottedToday: spotted.count ?? 0,
  };
}

/** Returns an address the page can show. The bucket is private, so a plain link wouldn't open. */
export async function fetchPhoto(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from("turret-media").download(path);
  if (error) throw error;
  return URL.createObjectURL(data);
}
