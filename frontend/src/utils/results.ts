import type {
  BasisStateProbability,
  StateInfo,
} from "@/types/api";
import type { StoredResult } from "@/store/simulation";
import { basisLabel } from "./basis";

export interface AmplitudeRow {
  index: number;
  label: string;
  real: number;
  imag: number;
  magnitude: number;
  phase: number;
  probability: number;
}

export function amplitudeRows(state: StateInfo): AmplitudeRow[] {
  return state.amplitudes.map(([real, imag], index) => {
    const magnitude = Math.hypot(real, imag);
    return {
      index,
      label: basisLabel(index, state.num_qubits),
      real,
      imag,
      magnitude,
      phase: Math.atan2(imag, real),
      probability: real * real + imag * imag,
    };
  });
}

/** Non-zero probabilities sorted for display, preserving backend ordering. */
export function probabilityRows(
  probabilities: BasisStateProbability[],
): BasisStateProbability[] {
  return probabilities;
}

export function resultProbabilities(
  result: StoredResult | null,
): BasisStateProbability[] {
  if (!result) return [];
  if (result.execute) return result.execute.final_state.probabilities;
  if (result.step) return result.step.state.probabilities;
  if (result.measure) return result.measure.probabilities;
  return [];
}

export function resultNumQubits(result: StoredResult | null): number {
  if (!result) return 0;
  return (
    result.execute?.num_qubits ??
    result.step?.num_qubits ??
    result.measure?.num_qubits ??
    result.context.numQubits
  );
}

export function resultStateInfo(result: StoredResult | null): StateInfo | null {
  if (!result) return null;
  if (result.execute) return result.execute.final_state;
  if (result.step) return result.step.state;
  return null;
}

export function resultEngineMs(result: StoredResult | null): number | null {
  if (!result) return null;
  return (
    result.execute?.execution_time_ms ??
    result.measure?.execution_time_ms ??
    null
  );
}

export interface Marginals {
  p0: number;
  p1: number;
  total: number;
}

/** Marginal occupation of a qubit from exact amplitudes. */
export function marginalsFromState(
  state: StateInfo,
  qubit: number,
): Marginals {
  let p1 = 0;
  let total = 0;
  state.amplitudes.forEach(([real, imag], index) => {
    const probability = real * real + imag * imag;
    total += probability;
    if (((index >>> qubit) & 1) === 1) p1 += probability;
  });
  const p0 = total - p1;
  if (total <= 0) return { p0: 0, p1: 0, total: 0 };
  return { p0: p0 / total, p1: p1 / total, total };
}

/** Marginal occupation of a qubit from the ideal probability list. */
export function marginalsFromProbabilities(
  probabilities: BasisStateProbability[],
  qubit: number,
): Marginals {
  let p1 = 0;
  let total = 0;
  for (const entry of probabilities) {
    total += entry.probability;
    if (((entry.index >>> qubit) & 1) === 1) p1 += entry.probability;
  }
  const p0 = total - p1;
  if (total <= 0) return { p0: 0, p1: 0, total: 0 };
  return { p0: p0 / total, p1: p1 / total, total };
}

export function resultMarginals(
  result: StoredResult | null,
  qubit: number,
): Marginals | null {
  if (!result) return null;
  const state = resultStateInfo(result);
  if (state && qubit < state.num_qubits) {
    return marginalsFromState(state, qubit);
  }
  const probabilities = resultProbabilities(result);
  if (probabilities.length > 0) {
    return marginalsFromProbabilities(probabilities, qubit);
  }
  return null;
}

export interface CountRow {
  label: string;
  count: number;
  fraction: number;
}

export function countRows(
  counts: Record<string, number>,
  shots: number,
): CountRow[] {
  return Object.entries(counts)
    .map(([label, count]) => ({
      label,
      count,
      fraction: shots > 0 ? count / shots : 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function idealProbabilityMap(
  probabilities: BasisStateProbability[],
): Map<string, number> {
  return new Map(probabilities.map((entry) => [entry.state, entry.probability]));
}

export function empiricalProbabilityMap(
  probabilities: BasisStateProbability[],
): Map<string, number> {
  return new Map(probabilities.map((entry) => [entry.state, entry.probability]));
}

/** Total probability mass; useful for normalisation diagnostics. */
export function totalProbability(
  probabilities: BasisStateProbability[],
): number {
  return probabilities.reduce((sum, entry) => sum + entry.probability, 0);
}

/** Shannon entropy of the ideal distribution, in bits. */
export function distributionEntropy(
  probabilities: BasisStateProbability[],
): number {
  return probabilities.reduce((entropy, entry) => {
    if (entry.probability <= 0) return entropy;
    return entropy - entry.probability * Math.log2(entry.probability);
  }, 0);
}
