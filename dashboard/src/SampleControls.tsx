import type { Scenario } from "./sampleTurret";

const SCENARIOS: [Scenario, string][] = [
  ["online", "Online"],
  ["offline", "Offline"],
  ["empty", "No events"],
];

interface Props {
  scenario: Scenario;
  onChoose: (scenario: Scenario) => void;
  onAddEvent: () => void;
}

/** For reviewing the design only. Goes away in step 2. */
export function SampleControls({ scenario, onChoose, onAddEvent }: Props) {
  return (
    <aside className="sample" aria-label="Sample controls">
      <span className="muted">Sample controls (for review only)</span>
      <div className="row">
        {SCENARIOS.map(([id, label]) => (
          <button key={id} aria-pressed={scenario === id} onClick={() => onChoose(id)}>
            {label}
          </button>
        ))}
        <button onClick={onAddEvent}>+ New event</button>
      </div>
    </aside>
  );
}
