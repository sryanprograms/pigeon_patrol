export type EventType = "spotted" | "sprayed";

export interface TurretEvent {
  id: number;
  createdAt: string; // ISO time
  type: EventType;
  confidence: number; // 0 to 1
  cx: number; // pixel in the 1280x720 camera frame
  cy: number;
  pan: number | null; // servo degrees; not saved by the turret until step 4
  photoPath: string;
}

/** Everything the page shows. View only on purpose: nothing here can be sent to the turret. */
export interface TurretData {
  events: TurretEvent[]; // the latest ones with a photo, newest first
  sprayedToday: TurretEvent[];
  spottedToday: number;
}
