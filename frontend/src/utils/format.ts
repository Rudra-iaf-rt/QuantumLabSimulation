const SUPERSCRIPT: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

function superscript(value: number): string {
  return String(value)
    .split("")
    .map((character) => SUPERSCRIPT[character] ?? character)
    .join("");
}

/** Format a float for compact scientific display. */
export function formatNumber(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  if (Math.abs(value) >= 1000 || Math.abs(value) < 0.001) {
    return value.toExponential(Math.min(digits, 4)).replace("e+", "e");
  }
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

/** Format an integer with locale separators. */
export function formatInteger(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    value,
  );
}

/** Format a probability as a percentage with fixed precision. */
export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

/** Format milliseconds for latency and execution metadata. */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  if (ms < 1) return `${ms.toFixed(2)} ms`;
  if (ms < 1000) return `${ms.toFixed(1)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/** Render an ISO timestamp in a compact technical format. */
export function formatTimestamp(iso: string | number | null | undefined): string {
  if (iso === null || iso === undefined) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

/** Render only the clock portion of a timestamp for console rows. */
export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--:--";
  return new Intl.DateTimeFormat("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

/** Human-friendly relative time for recent activity lists. */
export function formatRelative(iso: string): string {
  const date = new Date(iso).getTime();
  if (Number.isNaN(date)) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - date) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h ago`;
  return `${Math.round(seconds / 86_400)} d ago`;
}

/** Format an angle in radians using exact pi fractions where possible. */
export function formatAngle(theta: number): string {
  if (!Number.isFinite(theta)) return "—";
  const ratio = theta / Math.PI;
  const fractions: Array<[number, string]> = [
    [0, "0"],
    [0.25, "π/4"],
    [0.5, "π/2"],
    [0.75, "3π/4"],
    [1, "π"],
    [1.25, "5π/4"],
    [1.5, "3π/2"],
    [1.75, "7π/4"],
    [2, "2π"],
    [-0.25, "−π/4"],
    [-0.5, "−π/2"],
    [-1, "−π"],
    [-1.5, "−3π/2"],
    [-2, "−2π"],
  ];
  for (const [value, label] of fractions) {
    if (Math.abs(ratio - value) < 1e-9) return `${label} rad`;
  }
  return `${formatNumber(theta, 4)} rad`;
}

/** Add thousands separators to a shot count. */
export function formatShots(value: number): string {
  return formatInteger(value);
}

/** Render an amplitude magnitude using scientific notation when tiny. */
export function formatAmplitude(value: number): string {
  if (Math.abs(value) < 1e-12) return "0";
  return value.toFixed(6);
}

/** Format an integer as a power of two (e.g. 4096 -> 2^12). */
export function formatPowerOfTwo(value: number): string {
  if (value <= 0 || (value & (value - 1)) !== 0) return formatInteger(value);
  return `2${superscript(Math.log2(value))}`;
}
