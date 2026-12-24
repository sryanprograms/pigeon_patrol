import { useState } from "react";
import { CameraView } from "./CameraView";
import { OverheadView } from "./OverheadView";
import { eventsToday, formatAge, formatDirection, formatTime, isOffline, pigeonBearing, secondsSince } from "./turretMath";
import type { EventType, TurretFeed } from "./types";
import { useNow } from "./useNow";

const LABELS: Record<EventType, string> = { spotted: "Spotted", sprayed: "Sprayed" };

export function Dashboard({ feed }: { feed: TurretFeed }) {
  const now = useNow();
  const [view, setView] = useState<"camera" | "overhead">("camera");
  // null means Live: always show the newest event, even as new ones arrive
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { events, lastSeen } = feed;
  const picked = events.find((e) => e.id === selectedId);
  const shown = picked ?? events[0];
  const live = !picked;
  const offline = isOffline(lastSeen, now);
  const sprayedToday = eventsToday(events, "sprayed", now);
  const flip = () => setView(view === "camera" ? "overhead" : "camera");

  return (
    <main className="dashboard">
      <header>
        <h1>Pigeon Patrol</h1>
        <p>
          Turret {feed.name} <span className="muted">Sample data</span>
        </p>
        <span role="status" className={offline ? "muted" : "healthy"}>
          {offline ? "× Offline" : "● Online"}
        </span>
      </header>

      <section className="panel viewer" aria-label="Event view">
        {!shown && <p className="empty-view">No events yet</p>}
        {shown && (view === "camera" ? <CameraView event={shown} /> : <OverheadView event={shown} sprayedToday={sprayedToday} />)}
        <div className="viewer-bar">
          <p className="caption">
            {shown && (
              <>
                <strong>{live ? "Live" : "Replay"}</strong> <span>{formatTime(shown.createdAt, now)}</span>{" "}
                <span className={shown.type}>{LABELS[shown.type]}</span>{" "}
                <span className="muted">About {formatDirection(pigeonBearing(shown.cx))}</span>
              </>
            )}
          </p>
          <div className="switcher">
            <button onClick={flip} aria-label="Previous view">‹</button>
            <h2 aria-live="polite">{view === "camera" ? "Camera" : "Overhead"}</h2>
            <button onClick={flip} aria-label="Next view">›</button>
          </div>
        </div>
      </section>

      <div className="side">
        <dl className="panel stats">
          <Stat label="Sprays today" value={sprayedToday.length} />
          <Stat label="Spotted today" value={eventsToday(events, "spotted", now).length} />
          <Stat label="Last seen" value={lastSeen ? `${formatAge(secondsSince(lastSeen, now))} ago` : "Never"} />
        </dl>

        <section className="panel" aria-label="Events">
          <div className="log-bar">
            <h2>Events</h2>
            <button aria-pressed={live} disabled={!shown} onClick={() => setSelectedId(null)}>
              Live
            </button>
          </div>
          <ol className="log" aria-label="Event log, newest first">
            {events.length === 0 && <li className="muted">Nothing logged yet.</li>}
            {events.map((e) => (
              <li key={e.id}>
                <button aria-pressed={e === shown} onClick={() => setSelectedId(e.id)}>
                  <span className={e.type}>{LABELS[e.type]}</span>{" "}
                  <span className="muted">{formatDirection(pigeonBearing(e.cx))}</span>{" "}
                  <span>{formatTime(e.createdAt, now)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
