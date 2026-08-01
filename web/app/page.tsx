import Link from "next/link";
import { fetchHealth, fetchIncidents } from "@/lib/api";
import { FXRP_ASSET_MANAGER, explorerAddress } from "@/lib/constants";
import { ExplorerLink } from "@/components/ui";

export const dynamic = "force-dynamic";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=2400&auto=format&fit=crop";

function ProviderRow({ ok, label, note }: { ok: boolean; label: string; note: string }) {
  return (
    <div className="flex items-center justify-between py-3.5 border-b" style={{ borderColor: "var(--hairline)" }}>
      <div className="flex items-center gap-3">
        <span className={`dot ${ok ? "dot-ok" : "dot-off"}`} />
        <span className="text-[14px]" style={{ color: "var(--text)" }}>{label}</span>
      </div>
      <span className="mono text-[12px]" style={{ color: ok ? "var(--emerald)" : "var(--muted)" }}>{note}</span>
    </div>
  );
}

export default async function LandingPage() {
  const [health, incidentData] = await Promise.all([fetchHealth(), fetchIncidents()]);
  const p = health?.providers;
  const connected = p ? [p.flareRpcConfigured, p.xrplRpcConfigured, p.fdcConfigured].filter(Boolean).length : 0;
  const indexed = incidentData?.count ?? 0;

  const stats: { label: string; value: string; tone?: "ok" }[] = [
    { label: "Incidents indexed", value: String(indexed) },
    { label: "Providers connected", value: health ? `${connected} of 3` : "0 of 3", tone: health && connected === 3 ? "ok" : undefined },
    { label: "Execution mode", value: health?.executionMode ?? "offline" },
    { label: "Network", value: health ? `${health.network.name} · ${health.network.chainId}` : "Coston2 · 114" },
  ];

  return (
    <div>
      <section className="relative overflow-hidden border-b" style={{ borderColor: "var(--hairline)" }}>
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 0.16 }}
        />
        <div
          className="absolute inset-0"
          style={{ background: "radial-gradient(120% 85% at 80% 6%, rgba(231,164,107,0.24), rgba(201,104,59,0.05) 38%, transparent 62%), linear-gradient(180deg, rgba(10,10,11,0.45) 0%, rgba(10,10,11,0.72) 55%, var(--canvas) 100%)" }}
        />
        <div className="relative mx-auto max-w-[1200px] px-6 pt-20 pb-14 md:pt-28 md:pb-20">
          <div className="reveal reveal-1 flex flex-wrap items-center gap-x-4 gap-y-2 mb-7">
            <span className="mono text-[12px]" style={{ color: "var(--muted)" }}>FXRP redemption failure recovery · Coston2</span>
            <span className="inline-flex items-center gap-2 mono text-[12px] px-2.5 py-1 border" style={{ borderColor: "var(--hairline)", color: health ? "var(--emerald)" : "var(--coral)" }}>
              <span className={`dot ${health ? "dot-ok" : "dot-fail"}`} />
              {health ? `${connected} of 3 services connected` : "backend offline"}
            </span>
          </div>
          <h1 className="reveal reveal-1 text-[42px] leading-[1.05] md:text-[68px] md:leading-[1.02] max-w-[16ch] font-medium tracking-[-0.02em]">
            Recover missed FXRP redemptions
          </h1>
          <p className="reveal reveal-2 mt-7 text-[17px] md:text-[19px] leading-relaxed max-w-[62ch]" style={{ color: "var(--muted)" }}>
            Monitor redemption deadlines, verify the XRP payment window, collect the FDC non-payment proof, and review the protocol default action from one operator console.
          </p>
          <div className="reveal reveal-3 mt-9 flex flex-wrap items-center gap-4">
            <Link href="/incidents" className="btn btn-primary">
              Open incident console
              <span aria-hidden>→</span>
            </Link>
            <a href="https://dev.flare.network/fassets/developer-guides/fassets-redemption-default" target="_blank" rel="noreferrer" className="btn">
              Read the workflow
            </a>
          </div>
          <div className="reveal reveal-4 mt-11 pt-7 border-t mono text-[13px] flex flex-wrap items-center gap-x-3 gap-y-2" style={{ borderColor: "var(--hairline)", color: "var(--muted)", maxWidth: "640px" }}>
            <span>redemption request</span><span aria-hidden style={{ color: "var(--brand-a)" }}>→</span>
            <span>payment evidence</span><span aria-hidden style={{ color: "var(--brand-a)" }}>→</span>
            <span>FDC proof</span><span aria-hidden style={{ color: "var(--brand-a)" }}>→</span>
            <span>protocol default</span>
          </div>
        </div>
      </section>

      <section className="border-b" style={{ borderColor: "var(--hairline)" }}>
        <div className="mx-auto max-w-[1200px] px-6 grid grid-cols-2 md:grid-cols-4">
          {stats.map((s, i) => {
            const leftBorder = i === 1 || i === 3 ? "border-l" : i === 2 ? "md:border-l" : "";
            const topBorder = i >= 2 ? "border-t md:border-t-0" : "";
            return (
              <div
                key={s.label}
                className={`py-7 md:py-8 px-4 md:px-6 ${leftBorder} ${topBorder}`}
                style={{ borderColor: "var(--hairline)" }}
              >
                <div className="mono text-[26px] md:text-[34px] leading-none" style={{ color: s.tone === "ok" ? "var(--emerald)" : "var(--text)" }}>
                  {s.value}
                </div>
                <div className="label mt-3">{s.label}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-16 md:py-20 grid md:grid-cols-2 gap-12 md:gap-16">
        <div>
          <div className="label mb-5 flex items-center gap-3">
            <span className={`dot ${health ? "dot-ok" : "dot-fail"}`} />
            Live from GET /health
          </div>
          <div className="panel">
            <div className="px-5">
              <ProviderRow ok={Boolean(p?.flareRpcConfigured)} label="Flare RPC · Asset Manager" note={p?.flareRpcConfigured ? "connected" : "not configured"} />
              <ProviderRow ok={Boolean(p?.xrplRpcConfigured)} label="XRPL payment provider" note={p?.xrplRpcConfigured ? "connected" : "not configured"} />
              <ProviderRow ok={Boolean(p?.fdcConfigured)} label="FDC verifier and DA" note={p?.fdcConfigured ? "connected" : "not configured"} />
              <div className="flex items-center justify-between py-3.5">
                <div className="flex items-center gap-3">
                  <span className="dot dot-pending" />
                  <span className="text-[14px]" style={{ color: "var(--text)" }}>Operator wallet</span>
                </div>
                <span className="mono text-[12px]" style={{ color: "var(--muted)" }}>signs on demand</span>
              </div>
            </div>
          </div>
          {!health && (
            <p className="mt-4 text-[13px]" style={{ color: "var(--coral)" }}>
              Backend unreachable. Expected Coston2 chain ID 114. Start the API and retry.
            </p>
          )}
          {health && (
            <div className="mt-4 mono text-[12px] flex flex-wrap items-center gap-4" style={{ color: "var(--muted)" }}>
              <span>{health.service} v{health.version}</span>
              <span>mode {health.executionMode}</span>
              <span>{health.network.name} · {health.network.chainId}</span>
            </div>
          )}
        </div>

        <div>
          <div className="label mb-5">How recovery works</div>
          <ol className="space-y-6">
            {[
              ["01", "Discover", "Ingest RedemptionRequested events from the FXRP Asset Manager and track each redemption window."],
              ["02", "Verify", "Check the XRP Ledger for a matching payment inside the block and timestamp deadlines."],
              ["03", "Prove", "Request and confirm the FDC ReferencedPaymentNonexistence proof when no valid payment exists."],
              ["04", "Default", "Review and submit redemptionPaymentDefault for the authorized operator, then export the evidence."],
            ].map(([n, t, d]) => (
              <li key={n} className="flex gap-5">
                <span className="mono text-[13px] pt-0.5" style={{ color: "var(--brand-a)" }}>{n}</span>
                <div>
                  <div className="text-[15px]" style={{ color: "var(--text)" }}>{t}</div>
                  <div className="text-[14px] mt-1 leading-relaxed" style={{ color: "var(--muted)" }}>{d}</div>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-9 pt-6 border-t flex items-center justify-between" style={{ borderColor: "var(--hairline)" }}>
            <span className="label">FXRP Asset Manager</span>
            <ExplorerLink href={explorerAddress(FXRP_ASSET_MANAGER)}>{FXRP_ASSET_MANAGER}</ExplorerLink>
          </div>
        </div>
      </section>

      <footer className="border-t" style={{ borderColor: "var(--hairline)" }}>
        <div className="mx-auto max-w-[1200px] px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <span className="mono text-[12px]" style={{ color: "var(--muted-2)" }}>Rhyvoq · Coston2 testnet · evidence-first</span>
          <span className="text-[12px]" style={{ color: "var(--muted-2)" }}>
            Hero image by Alexandre Debiève on{" "}
            <a href="https://unsplash.com" target="_blank" rel="noreferrer" className="underline" style={{ color: "var(--muted)" }}>Unsplash</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
