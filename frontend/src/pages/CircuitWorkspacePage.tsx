import {
  Braces,
  Copy,
  FlaskConical,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { GateInfo } from "@/types/api";
import { useConnection, useGateCatalogueQuery } from "@/hooks/useBackend";
import { RunControls } from "@/features/simulation/RunControls";
import { useCircuitStore } from "@/store/circuit";
import { useSimulationStore } from "@/store/simulation";
import { useUiStore } from "@/store/ui";
import { logEntry } from "@/store/console";
import { toast } from "@/store/toasts";
import {
  MAX_OPERATIONS,
  defaultParams,
  findGate,
  hasBlockingIssues,
  makeOperation,
  validateCircuit,
} from "@/utils/circuit";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { CircuitGrid } from "@/components/circuit/CircuitGrid";
import { CircuitToolbar } from "@/components/circuit/CircuitToolbar";
import { GatePalette } from "@/components/circuit/GatePalette";
import { PlacementDialog } from "@/components/circuit/PlacementDialog";

export function CircuitWorkspacePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const draft = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const addOperation = useCircuitStore((state) => state.addOperation);
  const removeOperation = useCircuitStore((state) => state.removeOperation);
  const setNumQubits = useCircuitStore((state) => state.setNumQubits);
  const clearOperations = useCircuitStore((state) => state.clearOperations);
  const createBlank = useCircuitStore((state) => state.createBlankCircuit);
  const duplicateActive = useCircuitStore((state) => state.duplicateActive);
  const resetSession = useSimulationStore((state) => state.resetSession);
  const setInspector = useUiStore((state) => state.setInspector);
  const clearInspector = useUiStore((state) => state.clearInspector);
  const selection = useUiStore((state) => state.inspector);
  const connection = useConnection();
  const gatesQuery = useGateCatalogueQuery();
  const gates = useMemo(
    () => gatesQuery.data?.data.gates ?? [],
    [gatesQuery.data],
  );

  const [armedGate, setArmedGate] = useState<string | null>(null);
  const [pendingQubit, setPendingQubit] = useState<number | null>(null);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const armedInfo = findGate(armedGate ?? "", gates);

  useEffect(() => {
    const requested = searchParams.get("gate");
    if (!requested || gates.length === 0) return;
    const info = findGate(requested, gates);
    if (!info) return;
    setArmedGate(info.name);
    const next = new URLSearchParams(searchParams);
    next.delete("gate");
    setSearchParams(next, { replace: true });
  }, [gates, searchParams, setSearchParams]);

  useEffect(() => {
    setPendingQubit(null);
    clearInspector();
  }, [draft?.id, clearInspector]);

  useEffect(() => {
    if (armedGate && gates.length > 0 && !findGate(armedGate, gates)) {
      setArmedGate(null);
      setPendingQubit(null);
    }
  }, [armedGate, gates]);

  useEffect(() => {
    if (pendingQubit !== null && pendingQubit >= (draft?.numQubits ?? 0)) {
      setPendingQubit(null);
    }
  }, [draft?.numQubits, pendingQubit]);

  useEffect(() => {
    if (
      selection.kind === "operation" &&
      draft &&
      !draft.operations.some((operation) => operation.id === selection.operationId)
    ) {
      clearInspector();
    }
  }, [selection, draft, clearInspector]);

  if (!draft) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="border border-line bg-surface p-6 text-center">
          <p className="text-sm text-ink">No active circuit</p>
          <Button
            className="mt-3"
            variant="primary"
            size="sm"
            onClick={() => createBlank(2)}
          >
            Create circuit
          </Button>
        </div>
      </div>
    );
  }

  const issues = validateCircuit(draft, gates);
  const blocked = hasBlockingIssues(issues);

  const place = (gate: GateInfo, qubits: number[], params: number[]) => {
    const operation = makeOperation(gate.name, qubits, params);
    const id = addOperation(operation);
    if (!id) {
      toast({
        level: "warning",
        title: "Operation limit reached",
        message: `The backend accepts at most ${MAX_OPERATIONS} operations per circuit.`,
      });
      return;
    }
    setInspector({ kind: "operation", operationId: id });
    setPendingQubit(null);
  };

  const handleCellClick = (qubit: number) => {
    if (!armedInfo) {
      setInspector({ kind: "qubit", qubit });
      return;
    }
    if (armedInfo.num_qubits > draft.numQubits) {
      toast({
        level: "warning",
        title: "Circuit too narrow",
        message: `${armedInfo.name} requires ${armedInfo.num_qubits} qubits; widen the circuit first.`,
      });
      return;
    }
    if (armedInfo.num_qubits === 1) {
      place(armedInfo, [qubit], defaultParams(armedInfo));
      return;
    }
    if (pendingQubit === null) {
      setPendingQubit(qubit);
      return;
    }
    if (pendingQubit === qubit) {
      setPendingQubit(null);
      return;
    }
    place(
      armedInfo,
      [pendingQubit, qubit],
      defaultParams(armedInfo),
    );
  };

  const handleWidthChange = (width: number) => {
    const removed = setNumQubits(width);
    if (removed > 0) {
      toast({
        level: "warning",
        title: "Operations removed",
        message: `${removed} operation${
          removed === 1 ? "" : "s"
        } referenced qubits outside the new ${width}-qubit width.`,
      });
      logEntry({
        level: "validation",
        message: `Width changed to ${width} qubits · ${removed} operation(s) removed`,
      });
    }
    setPendingQubit(null);
  };

  const disarm = () => {
    setArmedGate(null);
    setPendingQubit(null);
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="border-b border-line p-3 sm:p-4">
        <PageHeader
          eyebrow="Circuit workspace / ordered operation timeline"
          title={draft.name}
          description="Place gates on qubit wires. Operations execute in column order; new operations append to the end. The state-vector index is little-endian (q0 = least significant bit), while API bit strings print the most significant qubit first."
          meta={
            <>
              <Badge tone="neutral" mono>
                {draft.numQubits} qubits
              </Badge>
              <Badge tone="neutral" mono>
                {draft.operations.length} operations
              </Badge>
              <Badge tone={blocked ? "danger" : "success"} mono>
                {blocked ? "validation blocked" : "ready"}
              </Badge>
              {armedInfo ? (
                <Badge tone="accent" mono>
                  armed: {armedInfo.name}
                  {pendingQubit !== null ? ` · control q${pendingQubit}` : ""}
                </Badge>
              ) : null}
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  createBlank(draft.numQubits);
                  disarm();
                }}
                icon={<Plus className="size-3.5" />}
              >
                New circuit
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  duplicateActive();
                  disarm();
                }}
                icon={<Copy className="size-3.5" />}
              >
                Duplicate
              </Button>
              <Link
                to="/algorithms"
                className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink transition-colors hover:border-accent/40"
              >
                <FlaskConical className="size-3.5" /> Algorithms
              </Link>
              <Link
                to="/editor"
                className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink transition-colors hover:border-accent/40"
              >
                <Braces className="size-3.5" /> Editor
              </Link>
            </>
          }
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <GatePalette
          gates={gates}
          selectedGate={armedGate}
          pendingQubit={pendingQubit}
          loading={gatesQuery.isPending}
          error={gatesQuery.isError}
          onRetry={() => void gatesQuery.refetch()}
          onSelect={(gate) => {
            const info = gate ? findGate(gate, gates) : undefined;
            if (info && info.num_qubits > draft.numQubits) {
              toast({
                level: "warning",
                title: "Circuit too narrow",
                message: `${info.name} requires ${info.num_qubits} qubits. Increase the width to arm it.`,
              });
              return;
            }
            setArmedGate(gate);
            setPendingQubit(null);
          }}
          onOpenPlacement={() => setPlacementOpen(true)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <CircuitToolbar
            draft={draft}
            gates={gates}
            selectedGate={armedGate}
            pendingQubit={pendingQubit}
            onWidthChange={handleWidthChange}
            onOpenPlacement={() => setPlacementOpen(true)}
            onClear={() => setClearOpen(true)}
            onDuplicate={() => {
              duplicateActive();
              disarm();
            }}
            onDisarm={disarm}
          />

          <div className="min-h-64 flex-1 overflow-hidden border-b border-line">
            <CircuitGrid
              draft={draft}
              gates={gates}
              armed={armedInfo !== undefined}
              pendingQubit={pendingQubit}
              selectedOperationId={
                selection.kind === "operation" ? selection.operationId : null
              }
              onCellClick={handleCellClick}
              onSelectQubit={(qubit) =>
                setInspector({ kind: "qubit", qubit })
              }
              onSelectOperation={(operationId) =>
                setInspector({ kind: "operation", operationId })
              }
              onRemoveOperation={(id) => {
                removeOperation(id);
                if (
                  selection.kind === "operation" &&
                  selection.operationId === id
                ) {
                  clearInspector();
                }
              }}
            />
          </div>

          <RunControls
            draft={draft}
            online={connection.status === "online"}
            onViewResults={() => navigate("/results")}
          />
        </div>
      </div>

      <PlacementDialog
        open={placementOpen}
        onClose={() => setPlacementOpen(false)}
        gates={gates}
        numQubits={draft.numQubits}
        initialGate={armedGate}
        initialQubit={pendingQubit}
        onPlace={(gate, qubits, params) => place(gate, qubits, params)}
      />

      <Dialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear all operations?"
        eyebrow="Circuit workspace"
        icon={<Trash2 className="size-4" />}
        description="The circuit width and name are preserved. Execution state is reset as well."
        size="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setClearOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                clearOperations();
                resetSession();
                disarm();
                clearInspector();
                setClearOpen(false);
                logEntry({
                  level: "info",
                  message: "Circuit cleared",
                  detail: `${draft.operations.length} operation(s) removed · execution session reset`,
                });
              }}
            >
              Clear {draft.operations.length} operations
            </Button>
          </>
        }
      >
        <p className="text-xs leading-5 text-muted">
          This removes all {draft.operations.length} operation
          {draft.operations.length === 1 ? "" : "s"} from{" "}
          <span className="text-ink">{draft.name}</span>. The action is local to
          this browser; the backend is stateless.
        </p>
      </Dialog>
    </div>
  );
}
