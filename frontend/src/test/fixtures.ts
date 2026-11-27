import type { GateInfo } from "@/types/api";

/**
 * Mirror of the backend gate catalogue (`simulation/gates.py`).
 * Kept in test fixtures so validation tests do not depend on a live server.
 */
export const GATES: GateInfo[] = [
  { name: "I", num_qubits: 1, num_params: 0, param_names: [], description: "Identity." },
  { name: "X", num_qubits: 1, num_params: 0, param_names: [], description: "Pauli-X." },
  { name: "Y", num_qubits: 1, num_params: 0, param_names: [], description: "Pauli-Y." },
  { name: "Z", num_qubits: 1, num_params: 0, param_names: [], description: "Pauli-Z." },
  { name: "H", num_qubits: 1, num_params: 0, param_names: [], description: "Hadamard." },
  { name: "S", num_qubits: 1, num_params: 0, param_names: [], description: "Phase." },
  { name: "T", num_qubits: 1, num_params: 0, param_names: [], description: "pi/8 phase." },
  { name: "RX", num_qubits: 1, num_params: 1, param_names: ["theta"], description: "X rotation." },
  { name: "RY", num_qubits: 1, num_params: 1, param_names: ["theta"], description: "Y rotation." },
  { name: "RZ", num_qubits: 1, num_params: 1, param_names: ["theta"], description: "Z rotation." },
  { name: "CNOT", num_qubits: 2, num_params: 0, param_names: [], description: "Controlled-X." },
  { name: "CZ", num_qubits: 2, num_params: 0, param_names: [], description: "Controlled-Z." },
  { name: "SWAP", num_qubits: 2, num_params: 0, param_names: [], description: "Swap." },
];
