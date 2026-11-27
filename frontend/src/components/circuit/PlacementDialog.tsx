import { Plus, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { GateInfo } from "@/types/api";
import { defaultParams, findGate } from "@/utils/circuit";
import { AngleInput } from "@/components/ui/AngleInput";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Select } from "@/components/ui/Field";

export interface PlacementDialogProps {
  open: boolean;
  onClose: () => void;
  gates: GateInfo[];
  numQubits: number;
  initialGate?: string | null;
  initialQubit?: number | null;
  onPlace: (gate: GateInfo, qubits: number[], params: number[]) => void;
}

function initialQubits(
  gate: GateInfo | undefined,
  width: number,
  seedQubit: number | null,
): number[] {
  const arity = gate?.num_qubits ?? 1;
  const start =
    seedQubit !== null && seedQubit >= 0 && seedQubit < width ? seedQubit : 0;
  const result = [start];
  for (let qubit = 0; qubit < width && result.length < arity; qubit += 1) {
    if (!result.includes(qubit)) result.push(qubit);
  }
  return result.slice(0, arity);
}

export function PlacementDialog({
  open,
  onClose,
  gates,
  numQubits,
  initialGate,
  initialQubit,
  onPlace,
}: PlacementDialogProps) {
  const firstGate = gates[0]?.name ?? "";
  const [gateName, setGateName] = useState(initialGate ?? firstGate);
  const [qubits, setQubits] = useState<number[]>([]);
  const [params, setParams] = useState<number[]>([]);
  const gate = useMemo(
    () => findGate(gateName, gates) ?? gates[0],
    [gateName, gates],
  );

  useEffect(() => {
    if (!open) return;
    const resolved = findGate(initialGate ?? "", gates) ?? gates[0];
    setGateName(resolved?.name ?? "");
    setQubits(initialQubits(resolved, numQubits, initialQubit ?? null));
    setParams(defaultParams(resolved));
  }, [open, initialGate, initialQubit, gates, numQubits]);

  const changeGate = (name: string) => {
    const next = findGate(name, gates);
    setGateName(name);
    setQubitsForGate(next);
  };

  const setQubitsForGate = (next: GateInfo | undefined) => {
    const arity = next?.num_qubits ?? 1;
    const kept = qubits.filter(
      (qubit, index) =>
        qubit < numQubits && qubits.indexOf(qubit) === index && index < arity,
    );
    for (let qubit = 0; qubit < numQubits && kept.length < arity; qubit += 1) {
      if (!kept.includes(qubit)) kept.push(qubit);
    }
    setQubits(kept.slice(0, arity));
    setParams(defaultParams(next));
  };

  const duplicate = new Set(qubits).size !== qubits.length;
  const invalid =
    !gate ||
    qubits.length !== gate.num_qubits ||
    params.length !== gate.num_params ||
    duplicate ||
    qubits.some((qubit) => qubit < 0 || qubit >= numQubits);
  const controlled = gate?.name === "CNOT" || gate?.name === "CZ";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Place operation"
      eyebrow="Explicit gate placement"
      icon={<SlidersHorizontal className="size-4" />}
      description="Choose the gate, then set its qubit operands. Controlled gates use qubits[0] as the control and qubits[1] as the target, matching the backend contract."
      size="md"
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={invalid}
            onClick={() => {
              if (!gate || invalid) return;
              onPlace(gate, qubits, params);
              onClose();
            }}
            icon={<Plus className="size-3.5" />}
          >
            Append operation
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Gate" htmlFor="placement-gate">
          <Select
            id="placement-gate"
            value={gate?.name ?? ""}
            onChange={(event) => changeGate(event.target.value)}
          >
            {gates.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name} · {item.num_qubits} qubit
                {item.num_qubits === 1 ? "" : "s"}
                {item.num_params > 0 ? ` · ${item.param_names.join(", ")}` : ""}
              </option>
            ))}
          </Select>
        </Field>

        {gate ? (
          <p className="border border-line bg-canvas/50 px-2.5 py-2 text-2xs leading-4 text-muted">
            {gate.description}
          </p>
        ) : null}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label mb-0">Qubits</span>
            <span className="font-mono text-3xs text-faint">
              0 … {numQubits - 1}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {qubits.map((qubit, position) => (
              <Field
                key={position}
                label={
                  controlled
                    ? position === 0
                      ? "Control · qubits[0]"
                      : "Target · qubits[1]"
                    : `Qubit ${position + 1}`
                }
              >
                <Select
                  aria-label={`Qubit ${position + 1}`}
                  value={qubit}
                  onChange={(event) => {
                    const next = [...qubits];
                    next[position] = Number(event.target.value);
                    setQubits(next);
                  }}
                >
                  {Array.from({ length: numQubits }, (_, option) => (
                    <option key={option} value={option}>
                      q{option}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>
          {duplicate ? (
            <p className="mt-1 text-2xs text-danger">
              Multi-qubit gates require distinct qubits.
            </p>
          ) : null}
        </div>

        {gate && gate.num_params > 0 ? (
          <Field
            label={`${gate.param_names[0] ?? "Parameter"} · radians`}
            hint="Accepts symbolic values such as pi/2, pi/4 or 0.7854."
          >
            <AngleInput
              value={params[0] ?? 0}
              onChange={(value) => setParams([value])}
            />
          </Field>
        ) : null}

        <div className="flex items-center justify-between border border-line bg-canvas/40 px-2.5 py-1.5 font-mono text-3xs text-faint">
          <span>
            appends as operation #{gates.length > 0 ? "next" : "—"} · width{" "}
            {numQubits}q
          </span>
          <span>
            {gate?.name ?? "—"} · q{qubits.join(", q")}
          </span>
        </div>
      </div>
    </Dialog>
  );
}
