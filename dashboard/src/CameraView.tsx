import { useEffect, useState } from "react";
import { fetchPhoto } from "./turretData";
import type { TurretEvent } from "./types";

/** The event's own photo. The turret has already drawn the target on it. */
export function CameraView({ event }: { event: TurretEvent }) {
  // The key starts fresh for each photo, so the last one never shows under the wrong event
  return <Photo key={event.photoPath} path={event.photoPath} confidence={event.confidence} />;
}

function Photo({ path, confidence }: { path: string; confidence: number }) {
  const [address, setAddress] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let loaded: string | undefined;
    fetchPhoto(path).then(
      (result) => {
        loaded = result;
        if (stopped) URL.revokeObjectURL(result);
        else setAddress(result);
      },
      (error) => {
        console.error("Couldn't load photo", error);
        if (!stopped) setFailed(true);
      },
    );
    return () => {
      stopped = true;
      if (loaded) URL.revokeObjectURL(loaded);
    };
  }, [path]);

  if (failed) return <p className="empty-view">Couldn't load this photo</p>;
  if (!address) return <p className="empty-view">Loading photo…</p>;
  return <img src={address} alt={`Turret photo: pigeon, ${Math.round(confidence * 100)}% confidence`} />;
}
