import { describe, expect, it } from "vitest";
import type { StateInfo } from "@/types/api";
import {
  amplitudeRows,
  countRows,
  distributionEntropy,
  marginalsFromProbabilities,
  marginalsFromState,
  totalProbability,
} from "@/utils/results";

const SQRT_HALF = Math.SQRT1_2;

function state(amplitudes: number[][], numQubits: number): StateInfo {
  return {
    num_qubits: numQubits,
    amplitudes,
    probabilities: [],
    norm: 1,
  };
}

describe("amplitudeRows", () => {
  it("derives magnitude, phase and probability per index", () => {
    const rows = amplitudeRows(
      state(
        [
          [SQRT_HALF, 0],
          [0, 0],
          [0, 0],
          [SQRT_HALF, 0],
        ],
        2,
      ),
    );
    expect(rows).toHaveLength(4);
    expect(rows[0]?.label).toBe("00");
    expect(rows[3]?.label).toBe("11");
    expect(rows[0]?.magnitude).toBeCloseTo(SQRT_HALF, 12);
    expect(rows[0]?.probability).toBeCloseTo(0.5, 12);
    expect(rows[0]?.phase).toBeCloseTo(0, 12);
  });

  it("reads imaginary components correctly", () => {
    const [row] = amplitudeRows(state([[0, 1]], 1));
    expect(row?.real).toBe(0);
    expect(row?.imag).toBe(1);
    expect(row?.magnitude).toBe(1);
    expect(row?.phase).toBeCloseTo(Math.PI / 2, 12);
  });
});

describe("marginals", () => {
  it("computes a 50/50 marginal on both qubits of a Bell pair", () => {
    const bell = state(
      [
        [SQRT_HALF, 0],
        [0, 0],
        [0, 0],
        [SQRT_HALF, 0],
      ],
      2,
    );
    expect(marginalsFromState(bell, 0).p1).toBeCloseTo(0.5, 12);
    expect(marginalsFromState(bell, 1).p1).toBeCloseTo(0.5, 12);
    expect(marginalsFromState(bell, 0).p0).toBeCloseTo(0.5, 12);
  });

  it("maps |01> to q0 = 1 and q1 = 0", () => {
    const one = state(
      [
        [0, 0],
        [1, 0],
        [0, 0],
        [0, 0],
      ],
      2,
    );
    expect(marginalsFromState(one, 0).p1).toBeCloseTo(1, 12);
    expect(marginalsFromState(one, 1).p1).toBeCloseTo(0, 12);
  });

  it("computes marginals from probability lists", () => {
    const marginals = marginalsFromProbabilities(
      [
        { state: "00", index: 0, probability: 0.5 },
        { state: "11", index: 3, probability: 0.5 },
      ],
      1,
    );
    expect(marginals.p1).toBeCloseTo(0.5, 12);
  });
});

describe("measurement helpers", () => {
  it("sorts counts by descending frequency then label", () => {
    const rows = countRows({ "00": 500, "11": 300, "01": 300 }, 1100);
    expect(rows.map((row) => row.label)).toEqual(["00", "01", "11"]);
    expect(rows[0]?.fraction).toBeCloseTo(500 / 1100, 12);
  });

  it("computes a normalised Shannon entropy", () => {
    const entropy = distributionEntropy([
      { state: "00", index: 0, probability: 0.5 },
      { state: "11", index: 3, probability: 0.5 },
    ]);
    expect(entropy).toBeCloseTo(1, 12);
  });

  it("sums probability mass", () => {
    expect(
      totalProbability([
        { state: "0", index: 0, probability: 0.25 },
        { state: "1", index: 1, probability: 0.75 },
      ]),
    ).toBeCloseTo(1, 12);
  });

  it("handles an empty distribution", () => {
    expect(distributionEntropy([])).toBe(0);
    expect(totalProbability([])).toBe(0);
    expect(countRows({}, 0)).toEqual([]);
  });
});
