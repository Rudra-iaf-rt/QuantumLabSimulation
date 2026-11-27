import { MousePointerClick, Plus, SlidersHorizontal } from "lucide-react";
import type { GateInfo } from "@/types/api";
import { gateGroup } from "@/utils/circuit";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LoadingState, ErrorState } from "@/components/ui/States";
import { Tooltip } from "@/components/ui/Tooltip";

const GROUP_ORDER = ["single", "rotation", "two"] as const;
const GROUP_TITLE = {
  single: "Fixed single-qubit",
  rotation: "Rotations",
  two: "Two-qubit",
} as const;

export interface GatePaletteProps {
  gates: GateInfo[];
  selectedGate: string | null;
  pendingQubit: number | null;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onSelect: (gate: string | null) => void;
  onOpenPlacement: () => void;
}

export function GatePalette({
  gates,
  selectedGate,
  pendingQubit,
  loading = false,
  error = false,
  onRetry,
  onSelect,
  onOpenPlacement,
}: GatePaletteProps) {
  const selected = gates.find((gate) => gate.name === selectedGate);

  return (
    <aside className="flex shrink-0 flex-col border-b border-line bg-surface lg:w-52 lg:border-b-0 lg:border-r">
      <div className="flex h-9 items-center justify-between border-b border-line bg-raised/40 px-3">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="size-3.5 text-faint" />
          <span className="text-xs font-semibold text-ink">Gate palette</span>
        </div>
        <Badge tone="neutral" mono>
          {gates.length}
        </Badge>
      </div>

      <div className="scroll-area min-h-0 flex-1 overflow-y-auto p-2.5">
        {loading ? (
          <LoadingState label="Loading gate catalogue" rows={5} />
        ) : error ? (
          <ErrorState
            compact
            title="Catalogue unavailable"
            message="Gate metadata could not be fetched."
            onRetry={onRetry}
          />
        ) : (
          <div className="space-y-3">
            {GROUP_ORDER.map((group) => {
              const items = gates.filter((gate) => gateGroup(gate) === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <div className="eyebrow mb-1.5">{GROUP_TITLE[group]}</div>
                  <div className="flex flex-wrap gap-1 lg:grid lg:grid-cols-3">
                    {items.map((gate) => {
                      const active = gate.name === selectedGate;
                      return (
                        <Tooltip
                          key={gate.name}
                          content={
                            <span>
                              <span className="font-mono text-accent">
                                {gate.name}
                              </span>{" "}
                              · {gate.num_qubits}q
                              {gate.num_params > 0
                                ? ` · ${gate.param_names.join(", ")}`
                                : ""}
                              <span className="mt-1 block text-faint">
                                {gate.description}
                              </span>
                            </span>
                          }
                        >
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => onSelect(active ? null : gate.name)}
                            className={cn(
                              "flex h-8 w-12 flex-col items-center justify-center border font-mono text-2xs transition-colors lg:w-full",
                              active
                                ? "border-accent/70 bg-accent/15 text-accent shadow-[0_0_12px_-4px_rgb(var(--c-accent)/0.8)]"
                                : "border-line bg-raised text-ink hover:border-line-strong hover:bg-overlay",
                            )}
                          >
                            <span>{gate.name}</span>
                            {gate.num_params > 0 ? (
                              <span className="text-3xs leading-none text-warning">
                                θ
                              </span>
                            ) : null}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-line p-2.5">
        {selected ? (
          <div className="border border-accent/30 bg-accent/[0.06] px-2 py-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-xs text-accent">
                {selected.name}
              </span>
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="font-mono text-3xs text-faint hover:text-ink"
              >
                disarm
              </button>
            </div>
            <p className="mt-0.5 text-3xs leading-4 text-muted">
              {selected.num_qubits === 1
                ? "Click a wire to append."
                : pendingQubit === null
                  ? "Click the control wire first."
                  : `Control = q${pendingQubit}. Click a target wire.`}
            </p>
          </div>
        ) : (
          <p className="flex items-start gap-1 text-3xs leading-4 text-faint">
            <MousePointerClick className="mt-0.5 size-3 shrink-0" />
            Arm a gate, then click a wire. Without a gate, clicking a wire
            inspects that qubit.
          </p>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-center"
          onClick={onOpenPlacement}
          icon={<Plus className="size-3" />}
        >
          Place operation…
        </Button>
      </div>
    </aside>
  );
}
