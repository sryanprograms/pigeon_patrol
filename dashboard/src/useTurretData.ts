import { useEffect, useState } from "react";
import { fetchTurretData } from "./turretData";
import type { TurretData } from "./types";

export const REFRESH_MS = 15_000;

/** Checks for new events every 15 seconds. If a check fails, keeps what it had and tries again. */
export function useTurretData() {
  const [data, setData] = useState<TurretData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      try {
        const next = await fetchTurretData();
        if (stopped) return;
        setData(next);
        setFailed(false);
      } catch (error) {
        if (stopped) return;
        console.error("Couldn't load events", error);
        setFailed(true);
      }
      timer = setTimeout(refresh, REFRESH_MS);
    }

    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  return { data, failed };
}
