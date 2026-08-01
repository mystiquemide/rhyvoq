import type { Health, Incident, IncidentDetail, Evidence } from "./types";

export const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:3000";

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BACKEND_URL}${path}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Backend ${path} returned ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<Health | null> {
  try {
    return await getJson<Health>("/health");
  } catch {
    return null;
  }
}

export async function fetchIncidents(): Promise<{ incidents: Incident[]; count: number } | null> {
  try {
    return await getJson<{ incidents: Incident[]; count: number }>("/incidents");
  } catch {
    return null;
  }
}

export async function fetchIncident(id: string): Promise<IncidentDetail | null> {
  try {
    return await getJson<IncidentDetail>(`/incidents/${id}`);
  } catch {
    return null;
  }
}

export async function fetchEvidence(id: string): Promise<Evidence | null> {
  try {
    return await getJson<Evidence>(`/incidents/${id}/evidence`);
  } catch {
    return null;
  }
}
