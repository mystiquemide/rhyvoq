import Link from "next/link";
import { Logo } from "./Logo";

export function TopBar() {
  return (
    <header className="border-b hairline sticky top-0 z-20" style={{ background: "rgba(10,10,11,0.86)", backdropFilter: "blur(8px)", borderColor: "var(--hairline)" }}>
      <div className="mx-auto max-w-[1200px] px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2.5" style={{ color: "var(--text)" }}>
            <Logo size={24} />
            <span className="text-[15px] tracking-[0.22em]">RHYVOQ</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-[13px]" style={{ color: "var(--muted)" }}>
            <Link href="/incidents" className="hover:text-[var(--text)] transition-colors">Incidents</Link>
            <a href="https://dev.flare.network/fassets/developer-guides/fassets-redemption-default" target="_blank" rel="noreferrer" className="hover:text-[var(--text)] transition-colors">Workflow</a>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span className="mono text-[12px] flex items-center gap-2 px-3 py-1.5 border" style={{ borderColor: "var(--hairline)", color: "var(--muted)" }}>
            <span className="dot dot-off" />
            Coston2 · 114
          </span>
        </div>
      </div>
    </header>
  );
}
