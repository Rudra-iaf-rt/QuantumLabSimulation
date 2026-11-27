import type { CircuitOperation, NormalizedCircuitDefinition } from "@/types/domain";
import { makeOperation } from "@/utils/circuit";

export interface PresetOperation {
  gate: string;
  qubits: number[];
  params?: number[];
}

export interface AlgorithmPreset {
  id: string;
  name: string;
  category: "entanglement" | "interference" | "oracle" | "search" | "rotation";
  summary: string;
  detail: string;
  numQubits: number;
  operations: PresetOperation[];
  expectation: string;
  tags: string[];
}

export const ALGORITHM_PRESETS: AlgorithmPreset[] = [
  {
    id: "bell-pair",
    name: "Bell pair",
    category: "entanglement",
    summary: "Hadamard followed by a controlled-NOT creates a maximally entangled pair.",
    detail:
      "H on q0 prepares |+⟩; CNOT(control q0 → target q1) maps the product state to (|00⟩ + |11⟩)/√2. Qubit 0 is the control because it is the first entry in the qubits array.",
    numQubits: 2,
    operations: [
      { gate: "H", qubits: [0] },
      { gate: "CNOT", qubits: [0, 1] },
    ],
    expectation:
      "Ideal outcomes |00⟩ and |11⟩ at 50% each. Intermediate |01⟩ and |10⟩ amplitudes are zero.",
    tags: ["2 qubits", "2 ops", "entanglement"],
  },
  {
    id: "ghz-3",
    name: "GHZ state (3 qubits)",
    category: "entanglement",
    summary: "Three-qubit Greenberger–Horne–Zeilinger state.",
    detail:
      "H on q0, then CNOT(0→1) and CNOT(1→2). Each controlled-NOT propagates the superposition along the register, leaving only |000⟩ and |111⟩ populated.",
    numQubits: 3,
    operations: [
      { gate: "H", qubits: [0] },
      { gate: "CNOT", qubits: [0, 1] },
      { gate: "CNOT", qubits: [1, 2] },
    ],
    expectation:
      "Ideal outcomes |000⟩ and |111⟩ at 50% each; all other basis states have zero probability.",
    tags: ["3 qubits", "3 ops", "entanglement"],
  },
  {
    id: "uniform-superposition",
    name: "Uniform superposition",
    category: "interference",
    summary: "Hadamard on every wire produces an equal superposition.",
    detail:
      "Four Hadamards applied to |0000⟩ produce 1/4 amplitude on each of the 16 computational basis states. Qubit order in labels is most-significant-first, so q3 is leftmost.",
    numQubits: 4,
    operations: [
      { gate: "H", qubits: [0] },
      { gate: "H", qubits: [1] },
      { gate: "H", qubits: [2] },
      { gate: "H", qubits: [3] },
    ],
    expectation:
      "All 16 basis states at 6.25% ideal probability. Measurement counts fluctuate by shot noise.",
    tags: ["4 qubits", "4 ops", "superposition"],
  },
  {
    id: "deutsch-jozsa",
    name: "Deutsch–Jozsa (balanced)",
    category: "oracle",
    summary: "One-query discrimination of a balanced oracle from a constant one.",
    detail:
      "X prepares the ancilla q1 in |1⟩, Hadamards create phase kickback, CNOT(0→1) implements the balanced function f(x)=x, and the final H on q0 interferes the two paths. The ancilla q1 is not measured in the decision.",
    numQubits: 2,
    operations: [
      { gate: "X", qubits: [1] },
      { gate: "H", qubits: [0] },
      { gate: "H", qubits: [1] },
      { gate: "CNOT", qubits: [0, 1] },
      { gate: "H", qubits: [0] },
    ],
    expectation:
      "q0 is deterministically 1 for the balanced oracle, so labels 10 and 11 each appear at 50% (q1 is the discarded ancilla). A constant oracle would give q0 = 0.",
    tags: ["2 qubits", "5 ops", "oracle"],
  },
  {
    id: "grover-2",
    name: "Grover search (2 qubits)",
    category: "search",
    summary: "Single-iteration amplitude amplification marks |11⟩.",
    detail:
      "H⊗H creates the uniform state. The phase oracle CZ flips the sign of |11⟩, then the diffusion operator H⊗H · X⊗X · CZ · X⊗X · H⊗H reflects about the mean. CZ is symmetric, so its qubit order does not affect the result.",
    numQubits: 2,
    operations: [
      { gate: "H", qubits: [0] },
      { gate: "H", qubits: [1] },
      { gate: "CZ", qubits: [0, 1] },
      { gate: "H", qubits: [0] },
      { gate: "H", qubits: [1] },
      { gate: "X", qubits: [0] },
      { gate: "X", qubits: [1] },
      { gate: "CZ", qubits: [0, 1] },
      { gate: "X", qubits: [0] },
      { gate: "X", qubits: [1] },
      { gate: "H", qubits: [0] },
      { gate: "H", qubits: [1] },
    ],
    expectation:
      "Ideal probability 100% for |11⟩ after one Grover iteration. With noise or readout error the peak broadens.",
    tags: ["2 qubits", "12 ops", "search"],
  },
  {
    id: "rotation-probe",
    name: "Rotation probe",
    category: "rotation",
    summary: "RY(π/3) on a single qubit demonstrates parametric gates.",
    detail:
      "RY(θ) rotates |0⟩ to cos(θ/2)|0⟩ + sin(θ/2)|1⟩. With θ = π/3 the ideal P(1) is sin²(π/6) = 0.25. Edit the parameter in the inspector or JSON editor to sweep the angle.",
    numQubits: 1,
    operations: [{ gate: "RY", qubits: [0], params: [Math.PI / 3] }],
    expectation:
      "Ideal P(0) = 75%, P(1) = 25%. The state has real amplitudes cos(π/6) and sin(π/6).",
    tags: ["1 qubit", "1 op", "parametric"],
  },
];

export function presetOperations(preset: AlgorithmPreset): CircuitOperation[] {
  return preset.operations.map((operation) =>
    makeOperation(operation.gate, operation.qubits, operation.params ?? []),
  );
}

export function presetDefinition(
  preset: AlgorithmPreset,
): NormalizedCircuitDefinition {
  return {
    name: preset.name,
    num_qubits: preset.numQubits,
    operations: preset.operations.map((operation) => ({
      gate: operation.gate,
      qubits: [...operation.qubits],
      params: [...(operation.params ?? [])],
    })),
  };
}

export interface JsonExample {
  id: string;
  label: string;
  description: string;
  definition: NormalizedCircuitDefinition;
}

export const JSON_EXAMPLES: JsonExample[] = [
  ...ALGORITHM_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.name,
    description: preset.summary,
    definition: presetDefinition(preset),
  })),
  {
    id: "empty-3q",
    label: "Empty 3-qubit register",
    description:
      "No operations. Executing returns |000⟩; the API accepts an empty operation list.",
    definition: { name: "Empty register", num_qubits: 3, operations: [] },
  },
];
