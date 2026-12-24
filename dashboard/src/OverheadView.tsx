import { formatDirection, GUN_REACH, gunBearing, pigeonBearing } from "./turretMath";
import type { TurretEvent } from "./types";

const TURRET = { x: 160, y: 160 };
const EDGE = 51; // half of the 102 degree camera view
const RADIUS = 138;
const TICKS = Array.from({ length: 21 }, (_, i) => (i - 10) * 5);

function pointAt(degrees: number, radius: number) {
  const radians = (degrees * Math.PI) / 180;
  return { x: TURRET.x + radius * Math.sin(radians), y: TURRET.y - radius * Math.cos(radians) };
}

function wedge(degrees: number, radius: number) {
  const from = pointAt(-degrees, radius);
  const to = pointAt(degrees, radius);
  return `M${TURRET.x} ${TURRET.y}L${from.x} ${from.y}A${radius} ${radius} 0 0 1 ${to.x} ${to.y}Z`;
}

interface Props {
  event: TurretEvent;
  sprayedToday: TurretEvent[];
}

/**
 * Shows direction only. How far anything sits from the turret means nothing.
 * Dots are the pigeons sprayed today, and the brighter middle is where the gun can reach.
 */
export function OverheadView({ event, sprayedToday }: Props) {
  const pigeon = pigeonBearing(event.cx);
  const gun = event.pan === null ? null : gunBearing(event.pan);
  const gunText = gun === null ? "Gun not recorded" : `Gun ${formatDirection(gun)}`;

  return (
    <svg
      viewBox="0 0 320 180"
      role="img"
      aria-label={`Seen from above, approximate: Pigeon ${formatDirection(pigeon)}, ${gunText}. ${sprayedToday.length} sprayed today.`}
    >
      <path d={wedge(EDGE, RADIUS)} className="field-of-view" />
      <path d={wedge(GUN_REACH, RADIUS)} className="gun-reach" />
      {TICKS.map((degrees) => {
        const major = degrees % 15 === 0;
        const a = pointAt(degrees, RADIUS + 4);
        const b = pointAt(degrees, RADIUS + (major ? 11 : 7));
        return <line key={degrees} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={major ? "tick major" : "tick"} />;
      })}

      {/* Drawn pointing straight up, then turned, so they swing when another event is picked */}
      {gun !== null && <path d={wedge(4, RADIUS)} className="gun-beam" style={{ transform: `rotate(${gun}deg)` }} />}
      {sprayedToday.map((e) => {
        const at = pointAt(pigeonBearing(e.cx), RADIUS - 12);
        return <circle key={e.id} cx={at.x} cy={at.y} r="2.5" className="sprayed-dot" />;
      })}
      <g className="pigeon-line" style={{ transform: `rotate(${pigeon}deg)` }}>
        <path d={`M${TURRET.x} ${TURRET.y - 12}V${TURRET.y - RADIUS + 18}`} />
        <circle cx={TURRET.x} cy={TURRET.y - RADIUS + 12} r="5" />
      </g>
      <circle cx={TURRET.x} cy={TURRET.y} r="8" className="turret-ring" />
      <circle cx={TURRET.x} cy={TURRET.y} r="3.5" className="turret" />
    </svg>
  );
}
