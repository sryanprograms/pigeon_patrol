import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { OverheadView } from "./OverheadView";
import { fetchPhoto, fetchTurretData } from "./turretData";
import type { EventType, TurretData, TurretEvent } from "./types";
import { REFRESH_MS } from "./useTurretData";

vi.mock("./turretData", () => ({ fetchTurretData: vi.fn(), fetchPhoto: vi.fn() }));

const NOW = new Date(2026, 11, 23, 14, 32, 0).getTime();
const event = (id: number, secondsAgo: number, type: EventType, cx: number): TurretEvent => ({
  id, createdAt: new Date(NOW - secondsAgo * 1000).toISOString(), type, confidence: 0.76, cx, cy: 199,
  pan: null, photoPath: `photo-${id}.jpg`,
});
const SPRAYED = event(2, 48, "sprayed", 357);
const OLDER = event(1, 50, "sprayed", 571);
const DATA: TurretData = { events: [SPRAYED, OLDER], sprayedToday: [SPRAYED, OLDER], spottedToday: 7 };

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const logButtons = () => within(screen.getByRole("list", { name: /event log/i })).getAllByRole("button");
const caption = () => document.querySelector(".caption")?.textContent;
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
async function open() {
  render(<App />);
  await wait();
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, "error").mockImplementation(() => {});
  URL.revokeObjectURL = vi.fn();
  vi.mocked(fetchTurretData).mockResolvedValue(DATA);
  vi.mocked(fetchPhoto).mockImplementation(async (path) => `blob:${path}`);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

test("shows the newest event with its own photo", async () => {
  await open();
  expect(caption()).toBe("14:31:12 Sprayed About 23° left");
  expect(screen.getByRole<HTMLImageElement>("img", { name: /76% confidence/ }).src).toBe("blob:photo-2.jpg");
  screen.getByText("48s ago");
  screen.getByText("7"); // spotted birds are counted, not listed
});

test("picking an event shows it in both views", async () => {
  await open();
  fireEvent.click(logButtons()[1]!);
  expect(caption()).toBe("14:31:10 Sprayed About 5° left");
  await wait();
  expect(screen.getByRole<HTMLImageElement>("img", { name: /confidence/ }).src).toBe("blob:photo-1.jpg");
  click("Next view");
  screen.getByRole("img", { name: /Pigeon 5° left, Gun not recorded. 2 sprayed today/ });
});

test("follows new events until you pick an older one, and again once you pick the newest", async () => {
  await open();
  const newer = { ...event(3, 0, "sprayed", 640), createdAt: new Date(NOW + 5000).toISOString() };
  vi.mocked(fetchTurretData).mockResolvedValue({ ...DATA, events: [newer, ...DATA.events] });
  await wait(REFRESH_MS);
  expect(caption()).toContain("14:32:05 Sprayed");
  fireEvent.click(logButtons()[2]!);
  const older = caption();
  const newest = { ...newer, id: 4, cx: 1280 };
  vi.mocked(fetchTurretData).mockResolvedValue({ ...DATA, events: [newest, newer, ...DATA.events] });
  await wait(REFRESH_MS);
  expect(logButtons()).toHaveLength(4);
  expect(caption()).toBe(older);
  fireEvent.click(logButtons()[0]!);
  expect(caption()).toContain("51° right");
  vi.mocked(fetchTurretData).mockResolvedValue({ ...DATA, events: [{ ...newest, id: 5, cx: 0 }, newest] });
  await wait(REFRESH_MS);
  expect(caption()).toContain("51° left");
});

test("nothing on the page can control the turret", async () => {
  await open();
  expect(document.body.textContent).not.toMatch(/arm|sign in|password/i);
  expect(document.querySelector("input, form")).toBeNull();
});

test("says so when it can't connect, then recovers", async () => {
  vi.mocked(fetchTurretData).mockRejectedValueOnce(new Error("offline"));
  await open();
  screen.getByText(/Couldn't connect/);
  expect(screen.queryByText("0")).toBeNull();
  await wait(REFRESH_MS);
  expect(screen.queryByText(/Couldn't connect/)).toBeNull();
  expect(caption()).toContain("Sprayed");
});

test("a failed check keeps the events already on the page", async () => {
  await open();
  vi.mocked(fetchTurretData).mockRejectedValue(new Error("offline"));
  await wait(REFRESH_MS);
  screen.getByText(/Couldn't connect/);
  expect(logButtons()).toHaveLength(2);
});

test("says so when a photo won't load", async () => {
  vi.mocked(fetchPhoto).mockRejectedValue(new Error("missing"));
  await open();
  screen.getByText("Couldn't load this photo");
});

test("handles having no events", async () => {
  vi.mocked(fetchTurretData).mockResolvedValue({ events: [], sprayedToday: [], spottedToday: 0 });
  await open();
  expect(screen.getAllByText("No events yet")).toHaveLength(2);
});

test("overhead view shows the gun once its angle is recorded", () => {
  render(<OverheadView sprayedToday={[]} event={{ ...OLDER, cx: 1280, pan: 45 }} />);
  screen.getByRole("img", { name: /Pigeon 51° right, Gun 45° right/ });
});
