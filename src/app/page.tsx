import Dashboard from "@/components/Dashboard";
import { getSchedule } from "@/lib/schedule";

export const dynamic = "force-dynamic";

export default async function Page() {
  const initial = await getSchedule();
  return <Dashboard initial={initial} />;
}
