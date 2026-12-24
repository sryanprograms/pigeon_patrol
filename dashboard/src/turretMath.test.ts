import { expect, test } from "vitest";
import { formatAge, formatDirection, formatTime, gunBearing, pigeonBearing } from "./turretMath";

const NOON = new Date(2026, 11, 23, 12, 0, 0).getTime();
const ago = (seconds: number) => new Date(NOON - seconds * 1000).toISOString();

test("pigeon bearing covers the 102 degree view", () => {
  expect(pigeonBearing(0)).toBe(-51);
  expect(pigeonBearing(640)).toBe(0);
  expect(pigeonBearing(1280)).toBe(51);
});

test("gun bearing matches turret.py, where a larger pan points left", () => {
  expect(gunBearing(135)).toBe(-45);
  expect(gunBearing(90)).toBe(0);
  expect(gunBearing(45)).toBe(45);
});

test("directions read in plain words", () => {
  expect([29.5, -17.5, 0.3, -0.3].map(formatDirection)).toEqual(["30° right", "17° left", "centered", "centered"]);
});

test("ages are short", () => {
  expect([4, 60, 3600, 172800].map(formatAge)).toEqual(["4s", "1m", "1h", "2d"]);
});

test("times include the date only when it isn't today", () => {
  expect(formatTime(ago(0), NOON)).toBe("12:00:00");
  expect(formatTime(ago(86400), NOON)).toBe("Dec 22 12:00:00");
  expect(formatTime(new Date(2026, 11, 23, 0, 5, 0).toISOString(), NOON)).toBe("00:05:00");
});
