import type { CircuitDefinition, GateInfo } from "@/types/api";
import type {
  CircuitDraft,
  CircuitOperation,
  NormalizedCircuitDefinition,
  ValidationIssue,
} from "@/types/domain";
import { createId } from "@/utils/id";

/** Hard limits mirrored from the FastAPI backend (`simulation.engine`). */
export const MAX_QUBITS = 12;
export const MAX_OPERATIONS = 500;
export const MAX_SHOTS = 100_000;
export const MAX_SEED = 2 ** 32 - 1;
export const MIN_QUBITS = 1;
export const MIN_SHOTS = 1;

export function clampQubits(value: number): number {
  if (!Number.isFinite(value)) return MIN_QUBITS;
  return Math.min(MAX_QUBITS, Math.max(MIN_QUBITS, Math.round(value)));
}

export function clampShots(value: number): number {
  if (!Number.isFinite(value)) return 1024;
  return Math.min(MAX_SHOTS, Math.max(MIN_SHOTS, Math.round(value)));
}

/** Resolve a user-typed gate name against the backend catalogue. */
export function findGate(
  name: string,
  gates: GateInfo[],
): GateInfo | undefined {
  const needle = name.trim().toUpperCase();
  return gates.find((gate) => gate.name.toUpperCase() === needle);
}

/** Canonical catalogue spelling for known gates; trimmed input otherwise. */
export function canonicalGateName(name: string, gates: GateInfo[]): string {
  return findGate(name, gates)?.name ?? name.trim();
}

/** Default parameters for a newly placed gate. */
export function defaultParams(gate: GateInfo | undefined): number[] {
  if (!gate || gate.num_params === 0) return [];
  return Array.from({ length: gate.num_params }, () => Math.PI / 2);
}

export function makeOperation(
  gate: string,
  qubits: number[],
  params: number[] = [],
): CircuitOperation {
  return {
    id: createId("op"),
    gate,
    qubits: [...qubits],
    params: [...params],
  };
}

export interface NewCircuitInput {
  name: string;
  numQubits: number;
  operations?: CircuitOperation[];
}

export function createCircuitDraft(input: NewCircuitInput): CircuitDraft {
  const now = new Date().toISOString();
  return {
    id: createId("circuit"),
    name: input.name.trim() || "Untitled circuit",
    numQubits: clampQubits(input.numQubits),
    operations: input.operations ?? [],
    createdAt: now,
    updatedAt: now,
  };
}

export function toCircuitDefinition(draft: CircuitDraft): CircuitDefinition {
  return {
    name: draft.name,
    num_qubits: draft.numQubits,
    operations: draft.operations.map((operation) => ({
      gate: operation.gate.trim(),
      qubits: operation.qubits.map((qubit) => Math.trunc(qubit)),
      params: operation.params.map((param) => param),
    })),
  };
}

/**
 * Structural validation of an untrusted JSON circuit definition.
 * This intentionally does not consult the gate catalogue; call
 * {@link validateCircuit} afterwards for semantic checks.
 */
export interface ParsedDefinitionResult {
  definition?: NormalizedCircuitDefinition;
  error?: string;
  issues: ValidationIssue[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonErrorPosition(message: string): {
  line: number;
  column: number;
} | null {
  const lineColumn = /line (\d+) column (\d+)/i.exec(message);
  if (lineColumn) {
    return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
  }
  const position = /position (\d+)/i.exec(message);
  if (position) {
    return { line: 1, column: Number(position[1]) + 1 };
  }
  return null;
}

export function parseCircuitJson(text: string): ParsedDefinitionResult {
  if (!text.trim()) {
    return {
      issues: [
        {
          path: "$",
          message: "Editor is empty. Paste a circuit definition or load an example.",
          severity: "error",
        },
      ],
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid JSON document.";
    const position = jsonErrorPosition(message);
    return {
      error: position
        ? `JSON parse error at line ${position.line}, column ${position.column}: ${message}`
        : `JSON parse error: ${message}`,
      issues: [
        {
          path: "$",
          message: "Document is not valid JSON.",
          severity: "error",
        },
      ],
    };
  }

  if (!isRecord(raw)) {
    return {
      issues: [
        {
          path: "$",
          message: "Root value must be a JSON object.",
          severity: "error",
        },
      ],
    };
  }

  const issues: ValidationIssue[] = [];

  if (raw.name !== undefined && typeof raw.name !== "string") {
    issues.push({
      path: "name",
      message: "name must be a string when present.",
      severity: "error",
    });
  }

  if (
    typeof raw.num_qubits !== "number" ||
    !Number.isInteger(raw.num_qubits)
  ) {
    issues.push({
      path: "num_qubits",
      message: "num_qubits must be an integer.",
      severity: "error",
    });
  } else if (raw.num_qubits < MIN_QUBITS || raw.num_qubits > MAX_QUBITS) {
    issues.push({
      path: "num_qubits",
      message: `num_qubits must be between ${MIN_QUBITS} and ${MAX_QUBITS}.`,
      severity: "error",
    });
  }

  if (!Array.isArray(raw.operations)) {
    issues.push({
      path: "operations",
      message: "operations must be an array.",
      severity: "error",
    });
  } else {
    if (raw.operations.length > MAX_OPERATIONS) {
      issues.push({
        path: "operations",
        message: `operations exceeds the backend limit of ${MAX_OPERATIONS}.`,
        severity: "error",
      });
    }
    raw.operations.forEach((operation, index) => {
      const path = `operations[${index}]`;
      if (!isRecord(operation)) {
        issues.push({
          path,
          message: "operation must be an object.",
          severity: "error",
        });
        return;
      }
      if (typeof operation.gate !== "string" || !operation.gate.trim()) {
        issues.push({
          path: `${path}.gate`,
          message: "gate must be a non-empty string.",
          severity: "error",
        });
      }
      if (
        !Array.isArray(operation.qubits) ||
        operation.qubits.some(
          (qubit) => typeof qubit !== "number" || !Number.isInteger(qubit),
        )
      ) {
        issues.push({
          path: `${path}.qubits`,
          message: "qubits must be an array of integers.",
          severity: "error",
        });
      }
      if (
        operation.params !== undefined &&
        (!Array.isArray(operation.params) ||
          operation.params.some(
            (param) => typeof param !== "number" || !Number.isFinite(param),
          ))
      ) {
        issues.push({
          path: `${path}.params`,
          message: "params must be an array of finite numbers.",
          severity: "error",
        });
      }
    });
  }

  if (issues.length > 0) return { issues };

  const operations = (raw.operations as unknown[]).map((operation) => {
    const record = operation as Record<string, unknown>;
    return {
      gate: String(record.gate).trim(),
      qubits: (record.qubits as number[]).map((qubit) => Math.trunc(qubit)),
      params: Array.isArray(record.params)
        ? (record.params as number[]).map((param) => param)
        : [],
    };
  });

  return {
    definition: {
      name: typeof raw.name === "string" ? raw.name : undefined,
      num_qubits: raw.num_qubits as number,
      operations,
    },
    issues: [],
  };
}

/** Convert a definition returned by the API or editor into internal operations. */
export function definitionToOperations(
  definition: NormalizedCircuitDefinition,
): CircuitOperation[] {
  return definition.operations.map((operation) =>
    makeOperation(operation.gate, operation.qubits, operation.params),
  );
}

export function formatCircuitJson(draft: CircuitDraft): string {
  return JSON.stringify(toCircuitDefinition(draft), null, 2);
}

/**
 * Validate a circuit against backend physics limits and the live gate catalogue.
 * Errors block execution; warnings do not.
 */
export function validateCircuit(
  draft: CircuitDraft,
  gates: GateInfo[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (
    !Number.isInteger(draft.numQubits) ||
    draft.numQubits < MIN_QUBITS ||
    draft.numQubits > MAX_QUBITS
  ) {
    issues.push({
      path: "circuit.num_qubits",
      message: `Circuit width must be an integer between ${MIN_QUBITS} and ${MAX_QUBITS}.`,
      severity: "error",
    });
  }

  if (draft.operations.length > MAX_OPERATIONS) {
    issues.push({
      path: "circuit.operations",
      message: `Circuit has ${draft.operations.length} operations; the backend limit is ${MAX_OPERATIONS}.`,
      severity: "error",
    });
  }

  if (draft.operations.length === 0) {
    issues.push({
      path: "circuit.operations",
      message:
        "No operations: execution returns the |0…0⟩ state. Add a gate to begin.",
      severity: "warning",
    });
  }

  if (gates.length === 0) {
    issues.push({
      path: "gates",
      message:
        "Gate catalogue unavailable. Start the backend to validate gate names and arity.",
      severity: "error",
    });
  }

  draft.operations.forEach((operation, index) => {
    const path = `operations[${index}]`;
    const label = `${operation.gate || "?"} @ ${operation.qubits.join(",")}`;

    if (!operation.gate.trim()) {
      issues.push({
        path,
        message: "Gate name is empty.",
        severity: "error",
      });
      return;
    }

    const info = findGate(operation.gate, gates);
    if (gates.length > 0 && !info) {
      issues.push({
        path,
        message: `Unknown gate "${operation.gate}". Supported: ${gates
          .map((gate) => gate.name)
          .join(", ")}.`,
        severity: "error",
      });
      return;
    }

    if (info) {
      if (operation.qubits.length !== info.num_qubits) {
        issues.push({
          path: `${path}.qubits`,
          message: `${info.name} requires ${info.num_qubits} qubit${
            info.num_qubits === 1 ? "" : "s"
          }, received ${operation.qubits.length}.`,
          severity: "error",
        });
      }
      if (operation.params.length !== info.num_params) {
        issues.push({
          path: `${path}.params`,
          message: `${info.name} requires ${info.num_params} parameter${
            info.num_params === 1 ? "" : "s"
          }, received ${operation.params.length}.`,
          severity: "error",
        });
      }
    }

    if (operation.qubits.length === 0) {
      issues.push({
        path: `${path}.qubits`,
        message: "At least one qubit is required.",
        severity: "error",
      });
    }

    const seen = new Set<number>();
    operation.qubits.forEach((qubit) => {
      if (!Number.isInteger(qubit)) {
        issues.push({
          path: `${path}.qubits`,
          message: `Qubit index ${qubit} is not an integer.`,
          severity: "error",
        });
      } else if (qubit < 0 || qubit >= draft.numQubits) {
        issues.push({
          path: `${path}.qubits`,
          message: `Qubit ${qubit} is outside 0…${draft.numQubits - 1}.`,
          severity: "error",
        });
      }
      if (seen.has(qubit)) {
        issues.push({
          path: `${path}.qubits`,
          message: `Qubit ${qubit} is repeated; multi-qubit gates need distinct qubits.`,
          severity: "error",
        });
      }
      seen.add(qubit);
    });

    operation.params.forEach((param, paramIndex) => {
      if (!Number.isFinite(param)) {
        issues.push({
          path: `${path}.params[${paramIndex}]`,
          message: `Parameter ${paramIndex + 1} of ${label} is not finite.`,
          severity: "error",
        });
      }
    });
  });

  return issues;
}

export function hasBlockingIssues(issues: ValidationIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

/**
 * Greedy dependency depth: each operation starts after the previous operation
 * touching any of its qubits. This reflects the backend's sequential
 * application order while reporting the true critical path.
 */
export function circuitDepth(draft: CircuitDraft): number {
  const lastDepth = new Map<number, number>();
  let depth = 0;
  for (const operation of draft.operations) {
    let start = 0;
    for (const qubit of operation.qubits) {
      start = Math.max(start, lastDepth.get(qubit) ?? 0);
    }
    const finish = start + 1;
    for (const qubit of operation.qubits) {
      lastDepth.set(qubit, finish);
    }
    depth = Math.max(depth, finish);
  }
  return depth;
}

export function qubitOperationCounts(draft: CircuitDraft): number[] {
  const counts = Array.from({ length: draft.numQubits }, () => 0);
  for (const operation of draft.operations) {
    for (const qubit of operation.qubits) {
      if (qubit >= 0 && qubit < counts.length) counts[qubit] += 1;
    }
  }
  return counts;
}

export function operationsOnQubit(
  draft: CircuitDraft,
  qubit: number,
): Array<{ operation: CircuitOperation; index: number }> {
  return draft.operations
    .map((operation, index) => ({ operation, index }))
    .filter(({ operation }) => operation.qubits.includes(qubit));
}

/** Canonicalise every known gate name without changing operation order. */
export function canonicalizeOperations(
  operations: CircuitOperation[],
  gates: GateInfo[],
): CircuitOperation[] {
  return operations.map((operation) => ({
    ...operation,
    gate: canonicalGateName(operation.gate, gates),
  }));
}

/** Remove operations that reference qubits outside the new width. */
export function operationsWithinWidth(
  operations: CircuitOperation[],
  numQubits: number,
): CircuitOperation[] {
  return operations.filter((operation) =>
    operation.qubits.every((qubit) => qubit >= 0 && qubit < numQubits),
  );
}

export type GateGroup = "single" | "rotation" | "two";

export function gateGroup(gate: GateInfo): GateGroup {
  if (gate.num_qubits === 2) return "two";
  if (gate.num_params > 0) return "rotation";
  return "single";
}

export function describeQubits(qubits: number[]): string {
  return qubits.map((qubit) => `q${qubit}`).join(" → ");
}
