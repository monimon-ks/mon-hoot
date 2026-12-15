/** mon-hoot's own mascot: a little owl. */
export function Owl({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="18" fill="#5b2bb5" />
      <path d="M12 16 L22 21 M52 16 L42 21" stroke="#ffb627" strokeWidth="4" strokeLinecap="round" />
      <circle cx="23" cy="29" r="10" fill="#fff" />
      <circle cx="41" cy="29" r="10" fill="#fff" />
      <circle cx="25" cy="30" r="4.5" fill="#1d0b40" />
      <circle cx="39" cy="30" r="4.5" fill="#1d0b40" />
      <path d="M28 41 L32 48 L36 41 Z" fill="#ffb627" />
    </svg>
  );
}

export function Logo({ big = false }: { big?: boolean }) {
  return (
    <div className="flex items-center gap-2 select-none">
      <Owl size={big ? 72 : 34} />
      <span className={`font-black tracking-tight ${big ? "text-6xl" : "text-2xl"}`}>
        mon<span className="text-beak">-</span>hoot<span className="text-beak">!</span>
      </span>
    </div>
  );
}
