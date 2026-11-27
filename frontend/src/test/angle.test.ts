import { describe, expect, it } from "vitest";
import {
  angleInputValue,
  describeAngle,
  formatAngleCompact,
  parseAngleExpression,
} from "@/utils/angle";

describe("parseAngleExpression", () => {
  it("parses plain decimals", () => {
    expect(parseAngleExpression("0.7854")).toBeCloseTo(0.7854, 6);
    expect(parseAngleExpression("-1.5")).toBeCloseTo(-1.5, 6);
  });

  it("parses pi fractions", () => {
    expect(parseAngleExpression("pi")).toBeCloseTo(Math.PI, 12);
    expect(parseAngleExpression("π")).toBeCloseTo(Math.PI, 12);
    expect(parseAngleExpression("pi/2")).toBeCloseTo(Math.PI / 2, 12);
    expect(parseAngleExpression("3pi/4")).toBeCloseTo((3 * Math.PI) / 4, 12);
    expect(parseAngleExpression("3*pi/4")).toBeCloseTo((3 * Math.PI) / 4, 12);
  });

  it("parses sums and negative terms", () => {
    expect(parseAngleExpression("pi/4 + 0.1")).toBeCloseTo(
      Math.PI / 4 + 0.1,
      12,
    );
    expect(parseAngleExpression("pi - pi/4")).toBeCloseTo(
      (3 * Math.PI) / 4,
      12,
    );
    expect(parseAngleExpression("-pi/2")).toBeCloseTo(-Math.PI / 2, 12);
  });

  it("parses simple numeric fractions", () => {
    expect(parseAngleExpression("1/2")).toBeCloseTo(0.5, 12);
  });

  it("rejects unreadable expressions and division by zero", () => {
    expect(parseAngleExpression("")).toBeNull();
    expect(parseAngleExpression("abc")).toBeNull();
    expect(parseAngleExpression("pi/0")).toBeNull();
    expect(parseAngleExpression("1/0")).toBeNull();
  });
});

describe("angle formatting", () => {
  it("renders symbolic input values for exact fractions", () => {
    expect(angleInputValue(0)).toBe("0");
    expect(angleInputValue(Math.PI / 4)).toBe("pi/4");
    expect(angleInputValue(Math.PI / 2)).toBe("pi/2");
    expect(angleInputValue(Math.PI)).toBe("pi");
  });

  it("falls back to decimal radians", () => {
    expect(angleInputValue(0.123456)).toBe("0.123456");
  });

  it("renders compact glyph angles", () => {
    expect(formatAngleCompact(Math.PI / 2)).toBe("π/2");
    expect(formatAngleCompact((3 * Math.PI) / 4)).toBe("3π/4");
    expect(formatAngleCompact(0)).toBe("0");
  });

  it("describes an angle in symbolic and numeric form", () => {
    const text = describeAngle(Math.PI / 2);
    expect(text).toContain("π/2");
    expect(text).toContain("1.570796");
  });
});
