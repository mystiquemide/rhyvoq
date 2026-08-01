export function short(value: string | null, head = 6, tail = 4): string {
  if (!value) return "—";
  if (value.length <= head + tail + 2) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function groupInt(value: string): string {
  try {
    return BigInt(value).toLocaleString("en-US");
  } catch {
    return value;
  }
}

export function uba(value: string): string {
  return `${groupInt(value)} UBA`;
}

export function fmtTimestamp(unixSeconds: string): string {
  const n = Number(unixSeconds);
  if (!Number.isFinite(n)) return unixSeconds;
  const d = new Date(n * 1000);
  return d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
}

export type DeadlineState = "Window open" | "Passed" | "Invalid";

export function deadlineState(lastUnderlyingTimestamp: string): DeadlineState {
  const n = Number(lastUnderlyingTimestamp);
  if (!Number.isFinite(n) || n < 0) return "Invalid";
  const nowSeconds = Math.floor(Date.now() / 1000);
  return nowSeconds > n ? "Passed" : "Window open";
}

export const EXPLORER_BASE = "https://coston2-explorer.flare.network";

export function explorerAddress(address: string): string {
  return `${EXPLORER_BASE}/address/${address}`;
}

export function explorerTx(hash: string): string {
  return `${EXPLORER_BASE}/tx/${hash}`;
}
