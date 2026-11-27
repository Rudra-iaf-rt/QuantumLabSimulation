import { describe, expect, it } from "vitest";
import {
  allBasisLabels,
  basisIndex,
  basisLabel,
  labelFromQubitBits,
  qubitBit,
  qubitSignificance,
} from "@/utils/basis";

describe("little-endian basis helpers", () => {
  it("maps index 1 to label 01 for two qubits", () => {
    expect(basisLabel(1, 2)).toBe("01");
  });

  it("maps index 2 to label 10 for two qubits", () => {
    expect(basisLabel(2, 2)).toBe("10");
  });

  it("prints the most significant qubit first", () => {
    expect(basisLabel(4, 3)).toBe("100");
    expect(basisLabel(3, 3)).toBe("011");
  });

  it("round-trips labels through the integer index", () => {
    for (let index = 0; index < 16; index += 1) {
      expect(basisIndex(basisLabel(index, 4))).toBe(index);
    }
  });

  it("reads qubit bits with qubit 0 as the least significant bit", () => {
    expect(qubitBit(1, 0)).toBe(1);
    expect(qubitBit(1, 1)).toBe(0);
    expect(qubitBit(3, 0)).toBe(1);
    expect(qubitBit(3, 1)).toBe(1);
  });

  it("builds labels from qubit-zero-first bits", () => {
    expect(labelFromQubitBits([1, 0])).toBe("01");
    expect(labelFromQubitBits([0, 1])).toBe("10");
  });

  it("explains qubit significance in label order", () => {
    expect(qubitSignificance(0, 3)).toContain("bit weight 1");
    expect(qubitSignificance(0, 3)).toContain("label position 3");
    expect(qubitSignificance(2, 3)).toContain("bit weight 4");
  });

  it("rejects out-of-range indices", () => {
    expect(() => basisLabel(4, 2)).toThrow(RangeError);
    expect(() => basisIndex("12")).toThrow();
  });

  it("enumerates every basis label in index order", () => {
    expect(allBasisLabels(2)).toEqual(["00", "01", "10", "11"]);
  });
});
