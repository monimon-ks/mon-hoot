export const TILE_COLORS = ["bg-t-red", "bg-t-blue", "bg-t-amber", "bg-t-green"];
export const TILE_HEX = ["#e5384f", "#2f6fdb", "#e8a600", "#2e9b3e"];
export const TILE_KEYS = [["1", "q"], ["2", "w"], ["3", "a"], ["4", "s"]];

/** triangle, diamond, circle, square */
export function Shape({ index, size = 28 }: { index: number; size?: number }) {
  const common = { fill: "white", stroke: "rgba(0,0,0,.15)", strokeWidth: 1.5 };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="drop-shadow">
      {index === 0 && <polygon points="16,3 30,28 2,28" {...common} />}
      {index === 1 && <polygon points="16,2 30,16 16,30 2,16" {...common} />}
      {index === 2 && <circle cx="16" cy="16" r="13" {...common} />}
      {index === 3 && <rect x="4" y="4" width="24" height="24" rx="2" {...common} />}
    </svg>
  );
}
