import roof from "./sample-roof.jpg";
import { FRAME_HEIGHT, FRAME_WIDTH } from "./turretMath";
import type { TurretEvent } from "./types";

const BOX = 120;
const CORNER = 26;

/** One sample photo with a box drawn on top. Step 2 shows the event's own annotated snapshot. */
export function CameraView({ event }: { event: TurretEvent }) {
  const percent = Math.round(event.confidence * 100);
  const left = event.cx - BOX / 2;
  const top = event.cy - BOX / 2;
  const corners = [
    `M${left} ${top + CORNER}v-${CORNER}h${CORNER}`,
    `M${left + BOX - CORNER} ${top}h${CORNER}v${CORNER}`,
    `M${left + BOX} ${top + BOX - CORNER}v${CORNER}h-${CORNER}`,
    `M${left + CORNER} ${top + BOX}h-${CORNER}v-${CORNER}`,
  ].join("");

  return (
    <svg
      viewBox={`0 0 ${FRAME_WIDTH} ${FRAME_HEIGHT}`}
      role="img"
      aria-label={`Sample camera picture: pigeon, ${percent}% confidence`}
    >
      <image href={roof} width={FRAME_WIDTH} height={FRAME_HEIGHT} />
      <path d={corners} className="target" />
    </svg>
  );
}
