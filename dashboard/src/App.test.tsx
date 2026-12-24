import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { OverheadView } from "./OverheadView";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const logButtons = () => within(screen.getByRole("list", { name: /event log/i })).getAllByRole("button");
const header = () => screen.getByRole("banner").textContent;
const caption = () => document.querySelector(".caption")?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 14, 32, 0) });
  render(<App />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("starts on the camera view, live, showing the newest event", () => {
  screen.getByText("Camera");
  expect(caption()).toBe("Live 14:31:12 Sprayed About 23° left");
  expect(header()).toContain("Online");
  expect(header()).toContain("Sample data");
});

test("both arrows flip the view", () => {
  click("Next view");
  screen.getByText("Overhead");
  click("Previous view");
  screen.getByText("Camera");
});

test("tapping an event replays it in both views, and Live returns to the newest", () => {
  fireEvent.click(logButtons()[3]!);
  expect(caption()).toBe("Replay 14:17:43 Spotted About 5° left");
  screen.getByRole("img", { name: /76% confidence/ });
  click("Next view");
  screen.getByRole("img", { name: /Pigeon 5° left, Gun centered/ });
  click("Live");
  expect(caption()).toContain("Live 14:31:12");
});

test("new events show up when live, but don't interrupt a replay", () => {
  click("+ New event");
  expect(caption()).toContain("Live 14:32:00 Spotted");
  fireEvent.click(logButtons()[2]!);
  const replaying = caption();
  click("+ New event");
  expect(caption()).toBe(replaying);
});

test("nothing on the page can control the turret", () => {
  expect(document.body.textContent).not.toMatch(/arm|sign in|password/i);
  expect(document.querySelector("input, form")).toBeNull();
});

test("offline shows when the turret was last seen", () => {
  click("Offline");
  expect(header()).toContain("Offline");
  screen.getByText("12m ago");
});

test("stays online while heartbeats keep arriving", () => {
  act(() => void vi.advanceTimersByTime(120_000));
  expect(header()).toContain("Online");
});

test("handles having no events", () => {
  click("No events");
  screen.getByText("No events yet");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Live" }).disabled).toBe(true);
});

test("overhead view says so when pan wasn't recorded", () => {
  render(
    <OverheadView
      sprayedToday={[]}
      event={{ id: 1, createdAt: "", type: "spotted", confidence: 0.8, cx: 1280, cy: 0, pan: null, tilt: null }}
    />,
  );
  screen.getByRole("img", { name: /Pigeon 51° right, Gun not recorded/ });
});
