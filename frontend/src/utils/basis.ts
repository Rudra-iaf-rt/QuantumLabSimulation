/**
 * Basis-state helpers.
 *
 * Backend convention (source of truth):
 * - The state-vector index is little-endian: qubit q contributes bit (i >> q) & 1.
 * - API bit strings are most-significant-qubit first, so qubit n-1 is the
 *   leftmost character and qubit 0 the rightmost.
 */

/** Convert a state-vector index to an MSB-first basis label. */
export function basisLabel(index: number, numQubits: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= 2 ** numQubits) {
    throw new RangeError(
      `Basis index ${index} is out of range for ${numQubits} qubit(s)`,
    );
  }
  return index.toString(2).padStart(numQubits, "0");
}

/** Parse an MSB-first basis label back to its integer index. */
export function basisIndex(label: string): number {
  if (!/^[01]+$/.test(label)) {
    throw new Error(`Invalid basis label: ${label}`);
  }
  return Number.parseInt(label, 2);
}

/** Read the value of qubit q from a state-vector index. */
export function qubitBit(index: number, qubit: number): 0 | 1 {
  return ((index >>> qubit) & 1) as 0 | 1;
}

/** Build an MSB-first label from qubit values supplied in qubit-0-first order. */
export function labelFromQubitBits(bitsQubitZeroFirst: number[]): string {
  return [...bitsQubitZeroFirst].reverse().join("");
}

/** Total number of computational basis states for a circuit width. */
export function basisSize(numQubits: number): number {
  return 2 ** numQubits;
}

/** All basis labels in ascending index order. */
export function allBasisLabels(numQubits: number): string[] {
  return Array.from({ length: basisSize(numQubits) }, (_, index) =>
    basisLabel(index, numQubits),
  );
}

/**
 * Explain the bit significance of a qubit in the backend's little-endian
 * index. Qubit 0 is the least significant bit.
 */
export function qubitSignificance(qubit: number, numQubits: number): string {
  const weight = 2 ** qubit;
  const position = numQubits - 1 - qubit;
  return `bit weight ${weight} · label position ${position + 1} from left`;
}
