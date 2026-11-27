import { describe, expect, it } from "vitest";
import {
  ALGORITHM_PRESETS,
  JSON_EXAMPLES,
  presetDefinition,
  presetOperations,
} from "@/data/presets";
import {
  circuitDepth,
  createCircuitDraft,
  definitionToOperations,
  hasBlockingIssues,
  parseCircuitJson,
  validateCircuit,
} from "@/utils/circuit";
import { GATES } from "./fixtures";

describe("algorithm presets", () => {
  it("ships a non-empty library with unique ids", () => {
    expect(ALGORITHM_PRESETS.length).toBeGreaterThan(0);
    const ids = new Set(ALGORITHM_PRESETS.map((preset) => preset.id));
    expect(ids.size).toBe(ALGORITHM_PRESETS.length);
  });

  it.each(ALGORITHM_PRESETS.map((preset) => [preset.id, preset] as const))(
    "validates %s against the backend catalogue",
    (_id, preset) => {
      const draft = createCircuitDraft({
        name: preset.name,
        numQubits: preset.numQubits,
        operations: presetOperations(preset),
      });
      const issues = validateCircuit(draft, GATES);
      expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
      expect(hasBlockingIssues(issues)).toBe(false);
      expect(preset.operations.length).toBeLessThanOrEqual(500);
      expect(circuitDepth(draft)).toBeGreaterThan(0);
    },
  );

  it("defines the Bell pair with control-then-target CNOT ordering", () => {
    const bell = ALGORITHM_PRESETS.find((preset) => preset.id === "bell-pair");
    expect(bell?.operations).toEqual([
      { gate: "H", qubits: [0] },
      { gate: "CNOT", qubits: [0, 1] },
    ]);
    expect(presetDefinition(bell!).num_qubits).toBe(2);
  });

  it("uses the documented RY(pi/3) rotation probe", () => {
    const probe = ALGORITHM_PRESETS.find(
      (preset) => preset.id === "rotation-probe",
    );
    expect(probe?.operations[0]?.gate).toBe("RY");
    expect(probe?.operations[0]?.params?.[0]).toBeCloseTo(Math.PI / 3, 12);
  });

  it("keeps Grover's diffusion operator symmetric", () => {
    const grover = ALGORITHM_PRESETS.find((preset) => preset.id === "grover-2");
    expect(grover?.operations.filter((op) => op.gate === "CZ")).toHaveLength(2);
  });
});

describe("JSON examples", () => {
  it("all parse into the native contract", () => {
    expect(JSON_EXAMPLES.length).toBeGreaterThan(ALGORITHM_PRESETS.length);
    for (const example of JSON_EXAMPLES) {
      const parsed = parseCircuitJson(JSON.stringify(example.definition));
      expect(parsed.error).toBeUndefined();
      expect(parsed.issues).toEqual([]);
      expect(parsed.definition).toBeDefined();
    }
  });

  it("all validate against the backend catalogue", () => {
    for (const example of JSON_EXAMPLES) {
      const draft = createCircuitDraft({
        name: example.definition.name ?? example.label,
        numQubits: example.definition.num_qubits,
        operations: definitionToOperations(example.definition),
      });
      const issues = validateCircuit(draft, GATES);
      expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
    }
  });

  it("includes the empty register example accepted by the API", () => {
    const empty = JSON_EXAMPLES.find((example) => example.id === "empty-3q");
    expect(empty?.definition.operations).toEqual([]);
  });
});
