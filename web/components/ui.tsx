import type { Tone } from "@/lib/status";

const toneColor: Record<Tone, string> = {
  neutral: "var(--muted)",
  pending: "var(--amber)",
  ok: "var(--emerald)",
  fail: "var(--coral)",
};

const toneDot: Record<Tone, string> = {
  neutral: "dot-off",
  pending: "dot-pending",
  ok: "dot-ok",
  fail: "dot-fail",
};

export function StatusPill({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span
      className="inline-flex items-center gap-2 text-[12px] px-2.5 py-1 border mono"
      style={{ borderColor: "var(--hairline)", color: toneColor[tone] }}
    >
      <span className={`dot ${toneDot[tone]}`} />
      {label}
    </span>
  );
}

export function Field({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      <span className={`text-[14px] ${mono ? "mono" : ""}`} style={{ color: "var(--text)" }}>
        {value}
      </span>
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="label mb-4">{children}</div>;
}

export function ExplorerLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="mono text-[13px] inline-flex items-center gap-1.5 hover:text-[var(--text)] transition-colors" style={{ color: "var(--muted)" }}>
      {children}
      <span aria-hidden>↗</span>
    </a>
  );
}
