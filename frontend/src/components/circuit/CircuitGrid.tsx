import { Plus, X } from "lucide-react";
import type { GateInfo } from "@/types/api";
import type { CircuitDraft, CircuitOperation } from "@/types/domain";
import { findGate } from "@/utils/circuit";
import { formatAngleCompact } from "@/utils/angle";
import { cn } from "@/utils/cn";

const ROW_HEIGHT = 36;
const COLUMN_WIDTH = 60;

export interface CircuitGridProps {
  draft: CircuitDraft;
  gates: GateInfo[];
  armed: boolean;
  pendingQubit: number | null;
  selectedOperationId: string | null;
  onCellClick: (qubit: number) => void;
  onSelectQubit: (qubit: number) => void;
  onSelectOperation: (id: string) => void;
  onRemoveOperation: (id: string) => void;
}

function GateGlyph({
  operation,
  gate,
  selected,
}: {
  operation: CircuitOperation;
  gate: GateInfo | undefined;
  selected: boolean;
}) {
  const label = gate?.name ?? operation.gate;
  return (
    <span
      className={cn(
        "relative z-10 flex min-h-6 min-w-9 flex-col items-center justify-center border px-1 py-0.5 font-mono leading-none",
        selected
          ? "border-accent bg-accent/15 text-accent shadow-[0_0_14px_-4px_rgb(var(--c-accent)/0.9)]"
          : "border-line-strong bg-overlay text-ink",
        !gate && "border-danger/60 text-danger",
      )}
    >
      <span className="text-2xs">{label}</span>
      {operation.params.length > 0 ? (
        <span className="mt-0.5 text-3xs text-warning/90">
          {formatAngleCompact(operation.params[0])}
        </span>
      ) : null}
    </span>
  );
}

function ControlDot({ selected }: { selected: boolean }) {
  return (
    <span
      className={cn(
        "relative z-10 size-2 rounded-full ring-2",
        selected
          ? "bg-accent ring-accent/30"
          : "bg-accent/90 ring-accent/20",
      )}
    />
  );
}

function TargetGlyph({
  operation,
  gate,
  selected,
}: {
  operation: CircuitOperation;
  gate: GateInfo | undefined;
  selected: boolean;
}) {
  const name = gate?.name ?? operation.gate;
  if (name === "CNOT") {
    return (
      <span
        className={cn(
          "relative z-10 flex size-5 items-center justify-center rounded-full border bg-canvas font-mono text-xs leading-none",
          selected ? "border-accent text-accent" : "border-accent/70 text-accent",
        )}
      >
        ⊕
      </span>
    );
  }
  if (name === "SWAP") {
    return (
      <span
        className={cn(
          "relative z-10 flex size-5 items-center justify-center font-mono text-sm leading-none",
          selected ? "text-accent" : "text-ink",
        )}
      >
        ×
      </span>
    );
  }
  return (
    <span
      className={cn(
        "relative z-10 flex min-h-5 min-w-5 items-center justify-center border bg-overlay px-1 font-mono text-2xs leading-none",
        selected
          ? "border-accent text-accent"
          : "border-line-strong text-ink",
      )}
    >
      {name === "CZ" ? "Z" : name}
    </span>
  );
}

function OperationColumn({
  operation,
  index,
  draft,
  gates,
  selected,
  onSelectOperation,
  onRemoveOperation,
}: {
  operation: CircuitOperation;
  index: number;
  draft: CircuitDraft;
  gates: GateInfo[];
  selected: boolean;
  onSelectOperation: (id: string) => void;
  onRemoveOperation: (id: string) => void;
}) {
  const gate = findGate(operation.gate, gates);
  const rawQubits = operation.qubits;
  const validQubits = rawQubits.filter(
    (qubit) => qubit >= 0 && qubit < draft.numQubits,
  );
  const qubits = validQubits.length > 0 ? validQubits : [0];
  const multi = qubits.length > 1;
  const control = qubits[0];
  const target = qubits[1];
  const name = gate?.name ?? operation.gate;
  const isSwap = name === "SWAP";
  const minRow = Math.min(...qubits);
  const maxRow = Math.max(...qubits);

  return (
    <div
      className={cn(
        "group relative border-r border-line/60",
        selected && "bg-accent/[0.035]",
      )}
      style={{ width: COLUMN_WIDTH }}
      data-operation-id={operation.id}
    >
      <div
        className={cn(
          "flex h-7 items-center justify-between border-b border-line/60 px-1.5 font-mono text-3xs",
          selected ? "text-accent" : "text-faint",
        )}
      >
        <span>#{index + 1}</span>
        <button
          type="button"
          aria-label={`Remove operation ${index + 1}`}
          onClick={(event) => {
            event.stopPropagation();
            onRemoveOperation(operation.id);
          }}
          className="opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
        >
          <X className="size-3" />
        </button>
      </div>

      <div className="relative" style={{ height: draft.numQubits * ROW_HEIGHT }}>
        {multi && minRow !== maxRow ? (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-1/2 z-0 w-px -translate-x-1/2",
              selected ? "bg-accent" : "bg-accent/60",
            )}
            style={{
              top: minRow * ROW_HEIGHT + ROW_HEIGHT / 2,
              height: (maxRow - minRow) * ROW_HEIGHT,
            }}
          />
        ) : null}

        {Array.from({ length: draft.numQubits }, (_, qubit) => {
          const endpoint = qubits.includes(qubit);
          const isControl = multi && qubit === control && !isSwap;
          const isTarget = multi && qubit === target;
          return (
            <button
              key={qubit}
              type="button"
              onClick={() => onSelectOperation(operation.id)}
              aria-label={`Operation ${index + 1}: ${name} on q${qubits.join(
                ", q",
              )}`}
              className="relative flex w-full items-center justify-center border-b border-line/40 last:border-b-0 hover:bg-raised/40"
              style={{ height: ROW_HEIGHT }}
            >
              <span
                aria-hidden
                className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-strong"
              />
              {endpoint ? (
                qubits.length === 1 ? (
                  <GateGlyph
                    operation={operation}
                    gate={gate}
                    selected={selected}
                  />
                ) : isControl ? (
                  <ControlDot selected={selected} />
                ) : isSwap ? (
                  <TargetGlyph
                    operation={operation}
                    gate={gate}
                    selected={selected}
                  />
                ) : isTarget ? (
                  <TargetGlyph
                    operation={operation}
                    gate={gate}
                    selected={selected}
                  />
                ) : (
                  <span className="relative z-10 flex size-4 items-center justify-center border border-accent/60 bg-canvas font-mono text-3xs text-accent">
                    ●
                  </span>
                )
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AppendColumn({
  draft,
  armed,
  pendingQubit,
  onCellClick,
  onSelectQubit,
}: {
  draft: CircuitDraft;
  armed: boolean;
  pendingQubit: number | null;
  onCellClick: (qubit: number) => void;
  onSelectQubit: (qubit: number) => void;
}) {
  return (
    <div
      className={cn(
        "relative border-r border-line/60",
        armed && "bg-accent/[0.03]",
      )}
      style={{ width: COLUMN_WIDTH }}
    >
      <div className="flex h-7 items-center justify-center border-b border-line/60 font-mono text-3xs text-faint">
        <Plus className="size-3" />
      </div>
      <div className="relative" style={{ height: draft.numQubits * ROW_HEIGHT }}>
        {Array.from({ length: draft.numQubits }, (_, qubit) => (
          <div
            key={qubit}
            className="relative flex items-center justify-center border-b border-line/40 last:border-b-0"
            style={{ height: ROW_HEIGHT }}
          >
            <span
              aria-hidden
              className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-strong"
            />
            <button
              type="button"
              onClick={() => {
                if (armed) onCellClick(qubit);
                else onSelectQubit(qubit);
              }}
              aria-label={
                armed
                  ? `Append operation on q${qubit}`
                  : `Inspect qubit q${qubit}`
              }
              className={cn(
                "relative z-10 flex size-5 items-center justify-center border text-faint transition-colors",
                pendingQubit === qubit
                  ? "border-warning bg-warning/20 text-warning"
                  : armed
                    ? "border-accent/40 bg-canvas text-accent hover:bg-accent/15"
                    : "border-transparent hover:border-line hover:bg-raised hover:text-ink",
              )}
            >
              <Plus className="size-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CircuitGrid({
  draft,
  gates,
  armed,
  pendingQubit,
  selectedOperationId,
  onCellClick,
  onSelectQubit,
  onSelectOperation,
  onRemoveOperation,
}: CircuitGridProps) {
  return (
    <div className="scroll-area overflow-auto bg-canvas/40">
      <div className="flex min-w-max">
        <div className="sticky left-0 z-20 w-14 shrink-0 border-r border-line bg-surface">
          <div className="flex h-7 items-center justify-end border-b border-line px-2 font-mono text-3xs uppercase tracking-[0.08em] text-faint">
            Wire
          </div>
          {Array.from({ length: draft.numQubits }, (_, qubit) => (
            <button
              key={qubit}
              type="button"
              onClick={() => onSelectQubit(qubit)}
              aria-label={`Inspect qubit q${qubit}`}
              className="flex items-center justify-between border-b border-line/40 px-2 transition-colors last:border-b-0 hover:bg-raised"
              style={{ height: ROW_HEIGHT }}
            >
              <span className="font-mono text-2xs text-accent">q{qubit}</span>
              <span className="font-mono text-3xs text-faint">
                {2 ** qubit}
              </span>
            </button>
          ))}
        </div>

        <div className="relative min-w-0">
          <div className="flex">
            {draft.operations.map((operation, index) => (
              <OperationColumn
                key={operation.id}
                operation={operation}
                index={index}
                draft={draft}
                gates={gates}
                selected={operation.id === selectedOperationId}
                onSelectOperation={onSelectOperation}
                onRemoveOperation={onRemoveOperation}
              />
            ))}
            <AppendColumn
              draft={draft}
              armed={armed}
              pendingQubit={pendingQubit}
              onCellClick={onCellClick}
              onSelectQubit={onSelectQubit}
            />
          </div>

          {draft.operations.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-2 top-9">
              <div className="border border-dashed border-line bg-surface/80 px-3 py-2 text-2xs leading-4 text-faint">
                No operations yet. Arm a gate in the palette and click a wire, or
                use{" "}
                <span className="text-ink">Place operation…</span> for explicit
                control and target selection.
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
