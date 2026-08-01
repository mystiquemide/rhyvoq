import { fetchIncidents } from "@/lib/api";
import { IncidentQueue } from "@/components/IncidentQueue";

export const dynamic = "force-dynamic";

export default async function IncidentsPage() {
  const data = await fetchIncidents();
  return <IncidentQueue initial={data?.incidents ?? []} reachable={data !== null} />;
}
