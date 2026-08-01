"use client";

import { useEffect, useState } from "react";
import { short } from "@/lib/format";
import { CHAIN_ID } from "@/lib/constants";

interface Eip1193 {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
}

function getProvider(): Eip1193 | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum;
  return eth ?? null;
}

export function WalletPanel({ ready }: { ready: boolean }) {
  const [hasWallet, setHasWallet] = useState<boolean | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHasWallet(getProvider() !== null);
  }, []);

  async function connect() {
    const provider = getProvider();
    if (!provider) return;
    setBusy(true);
    setError(null);
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const cid = (await provider.request({ method: "eth_chainId" })) as string;
      setAddress(accounts[0] ?? null);
      setChainId(parseInt(cid, 16));
    } catch {
      setError("Wallet connection was cancelled");
    } finally {
      setBusy(false);
    }
  }

  const wrongNetwork = chainId !== null && chainId !== CHAIN_ID;

  return (
    <div className="panel px-6 py-6">
      <div className="label mb-5">Wallet and signer</div>

      {hasWallet === false ? (
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="dot dot-off" />
            <span className="text-[14px]" style={{ color: "var(--text)" }}>No browser wallet detected</span>
          </div>
          <p className="text-[13px]" style={{ color: "var(--muted)" }}>
            Install a Coston2-compatible wallet to sign the operator transaction. The private key never enters this page.
          </p>
        </div>
      ) : address === null ? (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <span className="dot dot-pending" />
            <span className="text-[14px]" style={{ color: "var(--text)" }}>Wallet not connected</span>
          </div>
          <button onClick={connect} disabled={busy} className="btn">
            {busy ? "Connecting" : "Connect wallet to continue"}
          </button>
          {error && <div className="mt-3 mono text-[12px]" style={{ color: "var(--coral)" }}>{error}</div>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="label">Connected</span>
            <span className="mono text-[13px]" style={{ color: "var(--text)" }}>{short(address, 8, 6)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="label">Network</span>
            <span className="mono text-[13px]" style={{ color: wrongNetwork ? "var(--coral)" : "var(--emerald)" }}>
              {wrongNetwork ? `Wrong network (${chainId})` : `Coston2 · ${chainId}`}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="label">Operator authorization</span>
            <span className="mono text-[13px]" style={{ color: "var(--muted)" }}>verified at signing</span>
          </div>
          {wrongNetwork && (
            <div className="mono text-[12px]" style={{ color: "var(--coral)" }}>Switch to Coston2 to continue.</div>
          )}
        </div>
      )}

      <div className="mt-6 pt-5 border-t" style={{ borderColor: "var(--hairline)" }}>
        <button
          className={`btn ${ready && address && !wrongNetwork ? "btn-primary" : ""} w-full justify-center`}
          disabled={!ready || !address || wrongNetwork}
        >
          {ready ? "Open wallet to sign" : "Proof not confirmed yet"}
        </button>
        <p className="mt-3 text-[12px] text-center" style={{ color: "var(--muted-2)" }}>
          The console shows this confirmation step before the wallet opens. The browser never receives the operator private key.
        </p>
      </div>
    </div>
  );
}
