import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CircuitDraft, CircuitOperation, NormalizedCircuitDefinition } from "@/types/domain";
import {
  MAX_OPERATIONS,
  clampQubits,
  createCircuitDraft,
  definitionToOperations,
  makeOperation,
  operationsWithinWidth,
} from "@/utils/circuit";

export const STARTER_CIRCUIT_NAME = "Bell pair";

export function createStarterCircuit(): CircuitDraft {
  return createCircuitDraft({
    name: STARTER_CIRCUIT_NAME,
    numQubits: 2,
    operations: [
      makeOperation("H", [0]),
      makeOperation("CNOT", [0, 1]),
    ],
  });
}

interface CircuitState {
  circuits: Record<string, CircuitDraft>;
  activeCircuitId: string;
  createCircuit: (input: {
    name: string;
    numQubits: number;
    operations?: CircuitOperation[];
  }) => string;
  createBlankCircuit: (numQubits?: number) => string;
  duplicateActive: () => string;
  deleteCircuit: (id: string) => void;
  setActiveCircuit: (id: string) => void;
  renameCircuit: (id: string, name: string) => void;
  setNumQubits: (numQubits: number) => number;
  addOperation: (operation: CircuitOperation) => string | null;
  updateOperation: (
    id: string,
    patch: Partial<Pick<CircuitOperation, "gate" | "qubits" | "params">>,
  ) => void;
  removeOperation: (id: string) => void;
  duplicateOperation: (id: string) => string | null;
  moveOperation: (id: string, direction: -1 | 1) => void;
  clearOperations: () => void;
  replaceOperations: (operations: CircuitOperation[]) => void;
  applyDefinition: (definition: NormalizedCircuitDefinition) => void;
  importDefinition: (definition: NormalizedCircuitDefinition) => string;
  replaceState: (circuits: Record<string, CircuitDraft>, activeId: string) => void;
}

function timestamp(): string {
  return new Date().toISOString();
}

const starter = createStarterCircuit();

export const useCircuitStore = create<CircuitState>()(
  persist(
    (set, get) => ({
      circuits: { [starter.id]: starter },
      activeCircuitId: starter.id,

      createCircuit: (input) => {
        const draft = createCircuitDraft(input);
        set((state) => ({
          circuits: { ...state.circuits, [draft.id]: draft },
          activeCircuitId: draft.id,
        }));
        return draft.id;
      },

      createBlankCircuit: (numQubits = 2) => {
        const draft = createCircuitDraft({
          name: "Untitled circuit",
          numQubits,
          operations: [],
        });
        set((state) => ({
          circuits: { ...state.circuits, [draft.id]: draft },
          activeCircuitId: draft.id,
        }));
        return draft.id;
      },

      duplicateActive: () => {
        const state = get();
        const source = state.circuits[state.activeCircuitId];
        if (!source) return state.activeCircuitId;
        const copy = createCircuitDraft({
          name: `${source.name} copy`,
          numQubits: source.numQubits,
          operations: source.operations.map((operation) =>
            makeOperation(operation.gate, operation.qubits, operation.params),
          ),
        });
        set((current) => ({
          circuits: { ...current.circuits, [copy.id]: copy },
          activeCircuitId: copy.id,
        }));
        return copy.id;
      },

      deleteCircuit: (id) => {
        set((state) => {
          const circuits = { ...state.circuits };
          delete circuits[id];
          if (Object.keys(circuits).length === 0) {
            const blank = createCircuitDraft({
              name: "Untitled circuit",
              numQubits: 2,
            });
            return {
              circuits: { [blank.id]: blank },
              activeCircuitId: blank.id,
            };
          }
          const activeCircuitId =
            state.activeCircuitId === id
              ? Object.keys(circuits)[0]
              : state.activeCircuitId;
          return { circuits, activeCircuitId };
        });
      },

      setActiveCircuit: (id) => {
        if (!get().circuits[id]) return;
        set({ activeCircuitId: id });
      },

      renameCircuit: (id, name) =>
        set((state) => {
          const circuit = state.circuits[id];
          if (!circuit) return state;
          const trimmed = name.trim().slice(0, 80) || "Untitled circuit";
          return {
            circuits: {
              ...state.circuits,
              [id]: { ...circuit, name: trimmed, updatedAt: timestamp() },
            },
          };
        }),

      setNumQubits: (numQubits) => {
        const width = clampQubits(numQubits);
        const state = get();
        const active = state.circuits[state.activeCircuitId];
        if (!active) return 0;
        const kept = operationsWithinWidth(active.operations, width);
        const removed = active.operations.length - kept.length;
        set({
          circuits: {
            ...state.circuits,
            [active.id]: {
              ...active,
              numQubits: width,
              operations: kept,
              updatedAt: timestamp(),
            },
          },
        });
        return removed;
      },

      addOperation: (operation) => {
        const state = get();
        const active = state.circuits[state.activeCircuitId];
        if (!active) return null;
        if (active.operations.length >= MAX_OPERATIONS) return null;
        set({
          circuits: {
            ...state.circuits,
            [active.id]: {
              ...active,
              operations: [...active.operations, operation],
              updatedAt: timestamp(),
            },
          },
        });
        return operation.id;
      },

      updateOperation: (id, patch) =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          const operations = active.operations.map((operation) =>
            operation.id === id ? { ...operation, ...patch } : operation,
          );
          return {
            circuits: {
              ...state.circuits,
              [active.id]: { ...active, operations, updatedAt: timestamp() },
            },
          };
        }),

      removeOperation: (id) =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          return {
            circuits: {
              ...state.circuits,
              [active.id]: {
                ...active,
                operations: active.operations.filter(
                  (operation) => operation.id !== id,
                ),
                updatedAt: timestamp(),
              },
            },
          };
        }),

      duplicateOperation: (id) => {
        const state = get();
        const active = state.circuits[state.activeCircuitId];
        if (!active) return null;
        const index = active.operations.findIndex(
          (operation) => operation.id === id,
        );
        if (index < 0) return null;
        if (active.operations.length >= MAX_OPERATIONS) return null;
        const source = active.operations[index];
        const copy = makeOperation(source.gate, source.qubits, source.params);
        const operations = [...active.operations];
        operations.splice(index + 1, 0, copy);
        set({
          circuits: {
            ...state.circuits,
            [active.id]: { ...active, operations, updatedAt: timestamp() },
          },
        });
        return copy.id;
      },

      moveOperation: (id, direction) =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          const index = active.operations.findIndex(
            (operation) => operation.id === id,
          );
          const target = index + direction;
          if (index < 0 || target < 0 || target >= active.operations.length) {
            return state;
          }
          const operations = [...active.operations];
          const [moved] = operations.splice(index, 1);
          operations.splice(target, 0, moved);
          return {
            circuits: {
              ...state.circuits,
              [active.id]: { ...active, operations, updatedAt: timestamp() },
            },
          };
        }),

      clearOperations: () =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          return {
            circuits: {
              ...state.circuits,
              [active.id]: {
                ...active,
                operations: [],
                updatedAt: timestamp(),
              },
            },
          };
        }),

      replaceOperations: (operations) =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          return {
            circuits: {
              ...state.circuits,
              [active.id]: {
                ...active,
                operations: operations.slice(0, MAX_OPERATIONS),
                updatedAt: timestamp(),
              },
            },
          };
        }),

      applyDefinition: (definition) =>
        set((state) => {
          const active = state.circuits[state.activeCircuitId];
          if (!active) return state;
          return {
            circuits: {
              ...state.circuits,
              [active.id]: {
                ...active,
                name: definition.name?.trim() || active.name,
                numQubits: clampQubits(definition.num_qubits),
                operations: definitionToOperations(definition),
                updatedAt: timestamp(),
              },
            },
          };
        }),

      importDefinition: (definition) => {
        const draft = createCircuitDraft({
          name: definition.name ?? "Imported circuit",
          numQubits: definition.num_qubits,
          operations: definitionToOperations(definition),
        });
        set((state) => ({
          circuits: { ...state.circuits, [draft.id]: draft },
          activeCircuitId: draft.id,
        }));
        return draft.id;
      },

      replaceState: (circuits, activeId) =>
        set({
          circuits,
          activeCircuitId: circuits[activeId]
            ? activeId
            : Object.keys(circuits)[0],
        }),
    }),
    {
      name: "qls.circuits.v1",
      version: 1,
      partialize: (state) => ({
        circuits: state.circuits,
        activeCircuitId: state.activeCircuitId,
      }),
      merge: (persisted, current) => {
        const incoming = persisted as Partial<CircuitState> | undefined;
        const circuits =
          incoming?.circuits && Object.keys(incoming.circuits).length > 0
            ? incoming.circuits
            : current.circuits;
        const activeCircuitId =
          incoming?.activeCircuitId && circuits[incoming.activeCircuitId]
            ? incoming.activeCircuitId
            : Object.keys(circuits)[0];
        return { ...current, circuits, activeCircuitId };
      },
    },
  ),
);

/** Selector that always returns the active draft (or the starter fallback). */
export function selectActiveCircuit(state: CircuitState): CircuitDraft {
  return state.circuits[state.activeCircuitId] ?? createStarterCircuit();
}
