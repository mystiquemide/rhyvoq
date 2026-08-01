const BASE = "http://127.0.0.1:3000";

const vaults = [
  "0x8a3f21C6b04e9F2b7bE0a1D9c5471aE8f2D0c113",
  "0xC2b7bE0a1D9c5471aE8f2D0c1138a3f21C6b04e9",
  "0x5471aE8f2D0c1138a3f21C6b04e9C2b7bE0a1D9c",
];
const redeemers = [
  "0x4B2a9C7d5E1f8A3b6C0d2E4f7A9b1C3d5E6f8A0b",
  "0x71C3a5E9d2F4b8A16c0D3e5F7a9B1c2D4e6F8a0C",
  "0x9b1C3d5E6f8A0b4B2a9C7d5E1f8A3b6C0d2E4f7A",
];
const dests = [
  "rPT1XaSb9k3mUoLq7hVnDfW2yZ8cJ4tRbe",
  "rL8fW2yZ8cJ4tRbePT1XaSb9k3mUoLq7h",
  "rW2yZ8cJ4tRbePT1XaSb9k3mUoLq7hL8f",
  "rSb9k3mUoLq7hL8fW2yZ8cJ4tRbePT1Xa",
  "rk3mUoLq7hL8fW2yZ8cJ4tRbePT1XaSb9",
  "rmUoLq7hL8fW2yZ8cJ4tRbePT1XaSb9k3",
];
const ts = [1722400000, 1722600000, 1900000000, 1721000000, 1920000000, 1722900000];
const vals = [1000000, 2500000, 750000, 5000000, 1200000, 3300000];
const fees = [0, 3125, 938, 6250, 1500, 4125];
const withTx = [true, true, false, true, false, true];

import { createHash } from "node:crypto";

function hex64(seed) {
  const a = createHash("sha256").update(`rhyvoq-${seed}-a`).digest("hex");
  const b = createHash("sha256").update(`rhyvoq-${seed}-b`).digest("hex");
  return "0x" + (a + b).slice(0, 64);
}

async function main() {
  for (let i = 0; i < 6; i++) {
    const id = 90000021 + i;
    const body = {
      redemptionRequestId: String(id),
      agentVault: vaults[i % 3],
      redeemer: redeemers[i % 3],
      underlyingAddress: dests[i],
      valueUBA: String(vals[i]),
      feeUBA: String(fees[i]),
      firstUnderlyingBlock: String(19548000 + i * 3000),
      lastUnderlyingBlock: String(19549452 + i * 3000),
      lastUnderlyingTimestamp: String(ts[i]),
      paymentReference: hex64(id * 7 + 3),
    };
    if (withTx[i]) body.sourceTxHash = hex64(id * 13 + 99);
    const res = await fetch(`${BASE}/fixtures/redemption`, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": `seedfile-${id}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    console.log(res.status, id, res.ok ? "ok" : data.message ?? data.error);
  }
  const list = await (await fetch(`${BASE}/incidents`)).json();
  console.log("TOTAL", list.count, "->", list.incidents.map((x) => `${x.redemptionRequestId}:${x.status}`).join(", "));
}

main().catch((e) => {
  console.error("SEED FAILED", e.message);
  process.exit(1);
});
