// Named to match the events table that uploader.py writes, plus the columns planned for step 4.

export type EventType = "spotted" | "sprayed";

export interface TurretEvent {
  id: number;
  createdAt: string; // ISO time
  type: EventType;
  confidence: number; // 0 to 1
  cx: number; // pixel in the 1280x720 camera frame
  cy: number;
  pan: number | null; // servo degrees, or null if it wasn't recorded
  tilt: number | null;
}

/**
 * Everything the page needs. It is view only on purpose: there is nothing here to send
 * to the turret. Step 2 replaces the sample version with Supabase.
 */
export interface TurretFeed {
  name: string;
  events: TurretEvent[]; // newest first
  lastSeen: string | null; // ISO time of the last heartbeat, or null if there has never been one
}
