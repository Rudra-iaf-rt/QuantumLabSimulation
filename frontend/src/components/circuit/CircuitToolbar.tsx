import {
  Braces,
  Copy,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { GateInfo } from "@/types/api";
import type { CircuitDraft } from "@/types/domain";
import {
  MAX_QUBITS,
  MAX_OPERATIONS,
  circuitDepth,
  hasBlockingIssues,
  validateCircuit,
} from "@/utils/circuit";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, NumberStepper } from "@/components/ui/Field";
import { Tooltip } from "@/components/ui/Tooltip";

export interface CircuitToolbarProps {
  draft: CircuitDraft;
  gates: GateInfo[];
  selectedGate: string | null;
  pendingQubit: number | null;
  onWidthChange: (width: number) => void;
  onOpenPlacement: () => void;
  onClear: () => void;
  onDuplicate: () => void;
  onDisarm: () => void;
}

export function CircuitToolbar({
  draft,
  gates,
  selectedGate,
  pendingQubit,
  onWidthChange,
  onOpenPlacement,
  onClear,
  onDuplicate,
  onDisarm,
}: CircuitToolbarProps) {
  const issues = validateCircuit(draft, gates);
  const blocked = hasBlockingIssues(issues);
  const warnings = issues.filter((issue) => issue.severity === "warning").length;

  return (
    <div className="shrink-0 border-b border-line bg-surface/80">
      <div className="flex flex-wrap items-center gap-2 px-2.5 py-2">
        <Field label="Qubits" className="w-[7.5rem]">
          <NumberStepper
            ariaLabel="Circuit qubit count"
            value={draft.numQubits}
            min={1}
            max={MAX_QUBITS}
            onChange={onWidthChange}
          />
        </Field>

        <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" />

        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenPlacement}
          icon={<Plus className="size-3.5" />}
        >
          Place operation…
        </Button>
        <Tooltip content="Duplicate the active circuit">
          <Button
            variant="ghost"
            size="sm"
            onClick={onDuplicate}
            icon={<Copy className="size-3.5" />}
          >
            Duplicate
          </Button>
        </Tooltip>
        <Tooltip content="Remove every operation from this circuit">
          <Button
            variant="ghost"
            size="sm"
            disabled={draft.operations.length === 0}
            onClick={onClear}
            icon={<Trash2 className="size-3.5" />}
          >
            Clear
          </Button>
        </Tooltip>
        <Link
          to="/editor"
          className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink transition-colors hover:border-accent/40"
        >
          <Braces className="size-3.5" /> JSON editor
        </Link>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral" mono>
            {draft.operations.length}/{MAX_OPERATIONS} ops
          </Badge>
          <Badge tone="neutral" mono>
            depth {circuitDepth(draft)}
          </Badge>
          <Badge tone={blocked ? "danger" : warnings > 0 ? "warning" : "success"}>
            {blocked
              ? "blocked"
              : warnings > 0
                ? `${warnings} warning${warnings === 1 ? "" : "s"}`
                : "ready"}
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 bg-canvas/30 px-2.5 py-1 font-mono text-3xs text-faint">
        <span className="flex items-center gap-2">
          <span className="text-accent">q0 = LSB</span>
          <span>·</span>
          <span>bit strings MSB-first</span>
          <span>·</span>
          <span>CNOT/CZ control = qubits[0]</span>
          <span>·</span>
          <span>new operations append at end</span>
        </span>
        {selectedGate ? (
          <span className="flex items-center gap-1.5 text-accent">
            {pendingQubit !== null
              ? `control q${pendingQubit} selected — click target`
              : "gate armed — click a wire"}
            <button
              type="button"
              onClick={onDisarm}
              aria-label="Disarm gate"
              className="text-faint hover:text-ink"
            >
              <X className="size-3" />
            </button>
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <RotateCcw className="size-3" /> click a wire to inspect a qubit
          </span>
        )}
      </div>
    </div>
  );
}
