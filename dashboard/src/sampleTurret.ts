// Fake data for reviewing the design. Step 2 replaces this file with Supabase.
import { useEffect, useState } from "react";
import type { EventType, TurretEvent, TurretFeed } from "./types";

export type Scenario = "online" | "offline" | "empty";

const HEARTBEAT_MS = 5000;

// Where real pigeons sit in sample-roof.jpg: [cx, cy, confidence]
type Bird = [number, number, number];
const BIRDS: Bird[] = [
  [175, 202, 0.8],
  [357, 199, 0.76],
  [463, 196, 0.79],
  [571, 189, 0.76],
  [754, 175, 0.81],
  [944, 170, 0.86],
  [1041, 152, 0.78],
];
const [A, B, C, D, E, F, G] = BIRDS as [Bird, Bird, Bird, Bird, Bird, Bird, Bird];

// [seconds ago, type, bird]
const SAMPLE: [number, EventType, Bird][] = [
  [48, "sprayed", B],
  [50, "spotted", B],
  [462, "spotted", F],
  [857, "spotted", D],
  [1836, "sprayed", G],
  [1838, "spotted", G],
  [2710, "sprayed", A],
  [2713, "spotted", A],
  [3905, "spotted", C],
  [4423, "spotted", E],
  [5310, "sprayed", E],
  [5312, "spotted", E],
];

function makeEvent(id: number, time: number, type: EventType, [cx, cy, confidence]: Bird): TurretEvent {
  // The gun only turns toward a bird when it is about to spray. Same formula as turret.py.
  const aimed = type === "sprayed";
  return {
    id,
    createdAt: new Date(time).toISOString(),
    type,
    confidence,
    cx,
    cy,
    pan: aimed ? 135 - (cx / 1280) * 90 : 90,
    tilt: aimed ? 110 - (cy / 720) * 40 : 90,
  };
}

function sampleEvents(): TurretEvent[] {
  const now = Date.now();
  return SAMPLE.map(([ago, ...rest], i) => makeEvent(SAMPLE.length - i, now - ago * 1000, ...rest));
}

function lastSeenFor(scenario: Scenario): string {
  const age = scenario === "offline" ? 12 * 60 * 1000 : 0;
  return new Date(Date.now() - age).toISOString();
}

export function useSampleTurret() {
  const [scenario, setScenario] = useState<Scenario>("online");
  const [events, setEvents] = useState(sampleEvents);
  const [lastSeen, setLastSeen] = useState(() => lastSeenFor("online"));

  useEffect(() => {
    if (scenario === "offline") return;
    const timer = setInterval(() => setLastSeen(new Date().toISOString()), HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [scenario]);

  function chooseScenario(next: Scenario) {
    setScenario(next);
    setLastSeen(lastSeenFor(next));
    setEvents(next === "empty" ? [] : sampleEvents());
  }

  function addEvent() {
    const bird = BIRDS[Math.floor(Math.random() * BIRDS.length)]!;
    setEvents((old) => [makeEvent((old[0]?.id ?? 0) + 1, Date.now(), "spotted", bird), ...old]);
  }

  const feed: TurretFeed = { name: "T-01", events, lastSeen };
  return { feed, scenario, chooseScenario, addEvent };
}
