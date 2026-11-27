import { describe, expect, it } from "vitest";
import {
  MAX_OPERATIONS,
  circuitDepth,
  createCircuitDraft,
  definitionToOperations,
  formatCircuitJson,
  hasBlockingIssues,
  makeOperation,
  operationsWithinWidth,
  parseCircuitJson,
  validateCircuit,
} from "@/utils/circuit";
import { GATES } from "./fixtures";

const bellJson = JSON.stringify({
  name: "Bell pair",
  num_qubits: 2,
  operations: [
    { gate: "H", qubits: [0], params: [] },
    { gate: "CNOT", qubits: [0, 1], params: [] },
  ],
});

describe("parseCircuitJson", () => {
  it("accepts the native contract", () => {
    const result = parseCircuitJson(bellJson);
    expect(result.error).toBeUndefined();
    expect(result.issues).toHaveLength(0);
    expect(result.definition?.num_qubits).toBe(2);
    expect(result.definition?.operations[1]).toEqual({
      gate: "CNOT",
      qubits: [0, 1],
      params: [],
    });
  });

  it("reports an empty editor", () => {
    const result = parseCircuitJson("   ");
    expect(result.definition).toBeUndefined();
    expect(result.issues[0]?.message).toContain("empty");
  });

  it("reports JSON syntax errors", () => {
    const result = parseCircuitJson("{ nope }");
    expect(result.error).toContain("JSON parse error");
    expect(result.issues[0]?.severity).toBe("error");
  });

  it("rejects a non-object root", () => {
    const result = parseCircuitJson("[]");
    expect(result.issues[0]?.message).toContain("Root value");
  });

  it("rejects a missing operations array", () => {
    const result = parseCircuitJson(JSON.stringify({ num_qubits: 2 }));
    expect(result.issues.some((issue) => issue.path === "operations")).toBe(true);
  });

  it("rejects an out-of-range width", () => {
    const result = parseCircuitJson(
      JSON.stringify({ num_qubits: 13, operations: [] }),
    );
    expect(result.issues.some((issue) => issue.path === "num_qubits")).toBe(true);
  });

  it("rejects a non-integer qubit index", () => {
    const result = parseCircuitJson(
      JSON.stringify({
        num_qubits: 2,
        operations: [{ gate: "H", qubits: [0.5], params: [] }],
      }),
    );
    expect(
      result.issues.some((issue) => issue.path === "operations[0].qubits"),
    ).toBe(true);
  });

  it("defaults omitted params to an empty array", () => {
    const result = parseCircuitJson(
      JSON.stringify({
        num_qubits: 1,
        operations: [{ gate: "H", qubits: [0] }],
      }),
    );
    expect(result.definition?.operations[0]?.params).toEqual([]);
  });

  it("formats a draft back into a parseable definition", () => {
    const draft = createCircuitDraft({
      name: "Bell",
      numQubits: 2,
      operations: [makeOperation("H", [0]), makeOperation("CNOT", [0, 1])],
    });
    const text = formatCircuitJson(draft);
    const parsed = parseCircuitJson(text);
    expect(parsed.definition).toEqual({
      name: "Bell",
      num_qubits: 2,
      operations: [
        { gate: "H", qubits: [0], params: [] },
        { gate: "CNOT", qubits: [0, 1], params: [] },
      ],
    });
  });
});

describe("validateCircuit", () => {
  function draftFrom(text: string) {
    const parsed = parseCircuitJson(text);
    if (!parsed.definition) throw new Error(parsed.error ?? "invalid fixture");
    return createCircuitDraft({
      name: parsed.definition.name ?? "circuit",
      numQubits: parsed.definition.num_qubits,
      operations: definitionToOperations(parsed.definition),
    });
  }

  it("accepts a valid Bell pair", () => {
    const issues = validateCircuit(draftFrom(bellJson), GATES);
    expect(issues.filter((issue) => issue.severity === "error")).toHaveLength(0);
    expect(hasBlockingIssues(issues)).toBe(false);
  });

  it("rejects an unknown gate", () => {
    const draft = createCircuitDraft({
      name: "bad",
      numQubits: 1,
      operations: [makeOperation("NOPE", [0])],
    });
    const issues = validateCircuit(draft, GATES);
    expect(issues.some((issue) => issue.message.includes("Unknown gate"))).toBe(
      true,
    );
  });

  it("rejects the wrong qubit arity", () => {
    const draft = createCircuitDraft({
      name: "bad",
      numQubits: 2,
      operations: [makeOperation("CNOT", [0])],
    });
    expect(
      validateCircuit(draft, GATES).some((issue) =>
        issue.message.includes("requires 2 qubits"),
      ),
    ).toBe(true);
  });

  it("rejects the wrong parameter count", () => {
    const draft = createCircuitDraft({
      name: "bad",
      numQubits: 1,
      operations: [makeOperation("RY", [0], [])],
    });
    expect(
      validateCircuit(draft, GATES).some((issue) =>
        issue.message.includes("requires 1 parameter"),
      ),
    ).toBe(true);
  });

  it("rejects duplicate qubits in a multi-qubit gate", () => {
    const draft = createCircuitDraft({
      name: "bad",
      numQubits: 2,
      operations: [makeOperation("CNOT", [1, 1])],
    });
    expect(
      validateCircuit(draft, GATES).some((issue) =>
        issue.message.includes("repeated"),
      ),
    ).toBe(true);
  });

  it("rejects qubits outside the register", () => {
    const draft = createCircuitDraft({
      name: "bad",
      numQubits: 2,
      operations: [makeOperation("H", [3])],
    });
    expect(
      validateCircuit(draft, GATES).some((issue) =>
        issue.message.includes("outside"),
      ),
    ).toBe(true);
  });

  it("warns when there are no operations", () => {
    const draft = createCircuitDraft({ name: "empty", numQubits: 2 });
    const issues = validateCircuit(draft, GATES);
    expect(issues.some((issue) => issue.severity === "warning")).toBe(true);
    expect(hasBlockingIssues(issues)).toBe(false);
  });

  it("errors when the gate catalogue is unavailable", () => {
    const draft = createCircuitDraft({ name: "bell", numQubits: 2 });
    expect(
      validateCircuit(draft, []).some(
        (issue) => issue.path === "gates" && issue.severity === "error",
      ),
    ).toBe(true);
  });

  it("blocks circuits above the operation limit", () => {
    const operations = Array.from({ length: MAX_OPERATIONS + 1 }, () =>
      makeOperation("I", [0]),
    );
    const draft = createCircuitDraft({
      name: "huge",
      numQubits: 1,
      operations,
    });
    expect(
      validateCircuit(draft, GATES).some((issue) =>
        issue.message.includes("backend limit"),
      ),
    ).toBe(true);
  });
});

describe("circuit geometry", () => {
  it("computes the critical-path depth of a serial sequence", () => {
    const draft = createCircuitDraft({
      name: "depth",
      numQubits: 2,
      operations: [
        makeOperation("H", [0]),
        makeOperation("CNOT", [0, 1]),
        makeOperation("H", [1]),
      ],
    });
    expect(circuitDepth(draft)).toBe(3);
  });

  it("computes independent parallel depth", () => {
    const draft = createCircuitDraft({
      name: "parallel",
      numQubits: 2,
      operations: [makeOperation("H", [0]), makeOperation("X", [1])],
    });
    expect(circuitDepth(draft)).toBe(1);
  });

  it("drops operations outside a narrowed register", () => {
    const operations = [
      makeOperation("H", [0]),
      makeOperation("CNOT", [0, 1]),
      makeOperation("X", [2]),
    ];
    expect(operationsWithinWidth(operations, 2)).toHaveLength(2);
  });
});
