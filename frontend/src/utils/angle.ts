import { formatAngle, formatNumber } from "./format";

/**
 * Parse a human-entered radian angle. Supports plain decimals, `pi` / `π`,
 * simple fractions such as `pi/2`, and sums such as `pi/4 + 0.1`.
 * Returns null when the expression is not understood.
 */
export function parseAngleExpression(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalised = trimmed
    .replace(/π/g, "pi")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");

  const terms = normalised.split(/(?=[+-])/);
  let total = 0;

  for (const term of terms) {
    if (!term) continue;
    const sign = term.startsWith("-") ? -1 : 1;
    const body = term.replace(/^[+-]/, "");
    const fraction = /^(\d+(?:\.\d+)?\*?)?pi(?:\/(\d+(?:\.\d+)?))?$/.exec(body);
    if (fraction) {
      const coefficient = fraction[1]
        ? Number(fraction[1].replace("*", ""))
        : 1;
      const denominator = fraction[2] ? Number(fraction[2]) : 1;
      if (denominator === 0) return null;
      total += sign * ((coefficient * Math.PI) / denominator);
      continue;
    }
    const numeric = /^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/.exec(body);
    if (numeric) {
      const numerator = Number(numeric[1]);
      const denominator = numeric[2] ? Number(numeric[2]) : 1;
      if (denominator === 0) return null;
      total += sign * (numerator / denominator);
      continue;
    }
    return null;
  }

  return Number.isFinite(total) ? total : null;
}

export function angleInputValue(theta: number): string {
  const ratio = theta / Math.PI;
  const fractions: Array<[number, string]> = [
    [0, "0"],
    [0.25, "pi/4"],
    [0.5, "pi/2"],
    [0.75, "3pi/4"],
    [1, "pi"],
    [1.5, "3pi/2"],
    [2, "2pi"],
    [-0.25, "-pi/4"],
    [-0.5, "-pi/2"],
    [-1, "-pi"],
  ];
  for (const [value, label] of fractions) {
    if (Math.abs(ratio - value) < 1e-9) return label;
  }
  return formatNumber(theta, 6);
}

export function describeAngle(theta: number): string {
  return `${formatAngle(theta)} (${formatNumber(theta, 6)})`;
}

/** Compact symbolic angle for circuit glyphs, e.g. `3π/4`. */
export function formatAngleCompact(theta: number): string {
  return angleInputValue(theta).replace(/pi/g, "π").replace(/\*/g, "");
}
