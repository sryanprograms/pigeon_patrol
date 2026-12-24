import { Dashboard } from "./Dashboard";
import { useTurretData } from "./useTurretData";

export function App() {
  const { data, failed } = useTurretData();
  return <Dashboard data={data} failed={failed} />;
}
