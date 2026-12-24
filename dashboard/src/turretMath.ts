import type { TurretEvent } from "./types";

export const FRAME_WIDTH = 1280;
export const FRAME_HEIGHT = 720;
export const CAMERA_FOV = 102; // degrees, Camera Module 3 Wide
export const GUN_REACH = 45; // degrees each way, from PAN_MIN and PAN_MAX in turret.py
const OFFLINE_AFTER_SEC = 30;

/** Degrees right of center. Approximate: ignores lens distortion. */
export function pigeonBearing(cx: number): number {
  return (cx / FRAME_WIDTH - 0.5) * CAMERA_FOV;
}

/** Degrees right of center. Matches the mapping in turret.py; check it after calibration. */
export function gunBearing(pan: number): number {
  return 90 - pan;
}

/** "29° right", "17° left" or "centered" */
export function formatDirection(bearing: number): string {
  const degrees = Math.round(bearing);
  if (degrees === 0) return "centered";
  return `${Math.abs(degrees)}° ${degrees > 0 ? "right" : "left"}`;
}

export function secondsSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
}

export function isOffline(lastSeen: string | null, now: number): boolean {
  return lastSeen === null || secondsSince(lastSeen, now) > OFFLINE_AFTER_SEC;
}

export function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

function isSameDay(iso: string, now: number): boolean {
  return new Date(iso).toDateString() === new Date(now).toDateString();
}

/** "14:32:07" for today, "Dec 23 14:32:07" for any other day. */
export function formatTime(iso: string, now: number): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-US", { hourCycle: "h23" });
  if (isSameDay(iso, now)) return time;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${time}`;
}

export function eventsToday(events: TurretEvent[], type: TurretEvent["type"], now: number): TurretEvent[] {
  return events.filter((e) => e.type === type && isSameDay(e.createdAt, now));
}
