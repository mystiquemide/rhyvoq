export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="32" height="32" rx="6" fill="#0F0F11" />
      <rect x="1" y="1" width="30" height="30" rx="5" fill="none" stroke="#2A2A2E" />
      <path d="M11.3 24 V8 H16 a4.3 4.3 0 0 1 0 8.6 H11.3" fill="none" stroke="#F2EEE7" strokeWidth="2.8" />
      <path d="M14.4 16.2 L21 24" fill="none" stroke="#E7A46B" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}
