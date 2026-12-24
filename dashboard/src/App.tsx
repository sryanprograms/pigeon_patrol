import { Dashboard } from "./Dashboard";
import { SampleControls } from "./SampleControls";
import { useSampleTurret } from "./sampleTurret";

export function App() {
  const sample = useSampleTurret();
  return (
    <>
      <Dashboard feed={sample.feed} />
      <SampleControls scenario={sample.scenario} onChoose={sample.chooseScenario} onAddEvent={sample.addEvent} />
    </>
  );
}
