import { useState } from "react";
import { CameraView } from "./CameraView";
import { OverheadView } from "./OverheadView";
import { formatAge, formatDirection, formatTime, pigeonBearing, secondsSince } from "./turretMath";
import type { EventType, TurretData } from "./types";
import { useNow } from "./useNow";

const LABELS: Record<EventType, string> = { spotted: "Spotted", sprayed: "Sprayed" };

interface Props {
  data: TurretData | null; // null until the first load finishes
  failed: boolean; // the latest check didn't get through
}

export function Dashboard({ data, failed }: Props) {
  const now = useNow();
  const [view, setView] = useState<"camera" | "overhead">("camera");
  // null means follow the newest event as new ones arrive
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const events = data?.events ?? [];
  const sprayedToday = data?.sprayedToday ?? [];
  const newest = events[0];
  const picked = events.find((e) => e.id === selectedId);
  const shown = picked ?? newest;
  const emptyText = data ? "No events yet" : failed ? "Couldn't load events" : "Loading…";
  const flip = () => setView(view === "camera" ? "overhead" : "camera");

  return (
    <main className="dashboard">
      <header>
        <h1>Pigeon Patrol</h1>
        <p>Turret T-01</p>
        <span role="status" className="muted">
          {failed && "Couldn't connect. Trying again…"}
        </span>
      </header>

      <section className="panel viewer" aria-label="Event view">
        {!shown && <p className="empty-view">{emptyText}</p>}
        {shown && (view === "camera" ? <CameraView event={shown} /> : <OverheadView event={shown} sprayedToday={sprayedToday} />)}
        <div className="viewer-bar">
          <p className="caption">
            {shown && (
              <>
                <strong>{formatTime(shown.createdAt, now)}</strong>{" "}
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
          <Stat label="Sprays today" value={data ? sprayedToday.length : "–"} />
          <Stat label="Spotted today" value={data ? data.spottedToday : "–"} />
          <Stat label="Last spray" value={newest ? `${formatAge(secondsSince(newest.createdAt, now))} ago` : "–"} />
        </dl>

        <section className="panel" aria-label="Events">
          <h2 className="log-title">Events</h2>
          <ol className="log" aria-label="Event log, newest first">
            {events.length === 0 && <li className="muted">{emptyText}</li>}
            {events.map((e) => (
              <li key={e.id}>
                <button aria-pressed={e === shown} onClick={() => setSelectedId(e === newest ? null : e.id)}>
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
