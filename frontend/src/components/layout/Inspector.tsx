import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Copy,
  Layers,
  Link2,
  MoveLeft,
  MoveRight,
  Sigma,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { GateInfo } from "@/types/api";
import type { CircuitDraft, CircuitOperation } from "@/types/domain";
import { useGateCatalogueQuery } from "@/hooks/useBackend";
import { useCircuitStore } from "@/store/circuit";
import { useSimulationStore } from "@/store/simulation";
import { useUiStore } from "@/store/ui";
import {
  canonicalGateName,
  circuitDepth,
  defaultParams,
  describeQubits,
  findGate,
  hasBlockingIssues,
  makeOperation,
  qubitOperationCounts,
  validateCircuit,
} from "@/utils/circuit";
import { cn } from "@/utils/cn";
import {
  formatAngle,
  formatInteger,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from "@/utils/format";
import { resultMarginals } from "@/utils/results";
import { qubitSignificance } from "@/utils/basis";
import { AngleInput } from "@/components/ui/AngleInput";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { Tooltip } from "@/components/ui/Tooltip";

function ComplexValue({ real, imag }: { real: number; imag: number }) {
  if (Math.abs(imag) < 1e-10) {
    return <span className="font-mono">{formatNumber(real, 4)}</span>;
  }
  return (
    <span className="whitespace-nowrap font-mono">
      {formatNumber(real, 3)}
      {imag >= 0 ? " + " : " − "}
      {formatNumber(Math.abs(imag), 3)}i
    </span>
  );
}

function MatrixView({ gate }: { gate: GateInfo }) {
  if (!gate.matrix) {
    return (
      <div className="border border-line bg-canvas/50 px-2.5 py-2 text-2xs leading-4 text-faint">
        Parametric gate. The backend evaluates the unitary from the configured
        angle; no fixed matrix is published.
      </div>
    );
  }
  const size = gate.matrix.length;
  const labels = Array.from({ length: size }, (_, index) =>
    index.toString(2).padStart(Math.log2(size), "0"),
  );
  return (
    <div className="scroll-area overflow-x-auto border border-line">
      <table className="data-table">
        <thead>
          <tr>
            <th className="w-8">·</th>
            {labels.map((label) => (
              <th key={label} className="text-center">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {gate.matrix.map((row, rowIndex) => (
            <tr key={rowIndex}>
              <th className="bg-raised/30 px-2 text-left font-mono text-3xs text-faint">
                {labels[rowIndex]}
              </th>
              {row.map(([real, imag], columnIndex) => (
                <td key={columnIndex} className="text-center text-2xs">
                  <ComplexValue real={real} imag={imag} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarginalBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "accent" | "info";
}) {
  return (
    <div>
      <div className="flex items-center justify-between font-mono text-2xs">
        <span className="text-muted">{label}</span>
        <span className="text-ink">{formatPercent(value, 2)}</span>
      </div>
      <div className="mt-1 h-1.5 bg-canvas">
        <div
          className={cn(
            "h-full transition-[width] duration-200",
            tone === "accent" ? "bg-accent" : "bg-info",
          )}
          style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
        />
      </div>
    </div>
  );
}

function NameEditor({ draft }: { draft: CircuitDraft }) {
  const rename = useCircuitStore((state) => state.renameCircuit);
  const [name, setName] = useState(draft.name);

  useEffect(() => {
    setName(draft.name);
  }, [draft.id, draft.name]);

  const commit = () => {
    if (name.trim() && name.trim() !== draft.name) {
      rename(draft.id, name);
    } else {
      setName(draft.name);
    }
  };

  return (
    <Field label="Circuit name" htmlFor="circuit-name">
      <TextInput
        id="circuit-name"
        value={name}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            (event.target as HTMLInputElement).blur();
          }
          if (event.key === "Escape") {
            setName(draft.name);
            (event.target as HTMLInputElement).blur();
          }
        }}
        className="h-7"
      />
    </Field>
  );
}

function Overview({
  draft,
  gates,
}: {
  draft: CircuitDraft;
  gates: GateInfo[];
}) {
  const issues = validateCircuit(draft, gates);
  const blocking = hasBlockingIssues(issues);
  const result = useSimulationStore((state) => state.result);
  const config = useSimulationStore((state) => state.config);
  const setInspector = useUiStore((state) => state.setInspector);
  const counts = qubitOperationCounts(draft);
  const depth = circuitDepth(draft);

  return (
    <div className="space-y-4 p-3">
      <NameEditor draft={draft} />

      <div className="grid grid-cols-2 divide-x divide-y divide-line border border-line">
        {[
          ["Qubits", String(draft.numQubits)],
          ["Operations", String(draft.operations.length)],
          ["Depth", String(depth)],
          [
            "Validation",
            blocking
              ? `${issues.filter((issue) => issue.severity === "error").length} errors`
              : "Ready",
          ],
        ].map(([label, value], index) => (
          <div key={label} className={cn("px-2.5 py-2", index > 1 && "border-t-0")}>
            <div className="eyebrow">{label}</div>
            <div
              className={cn(
                "mt-0.5 font-mono text-sm",
                label === "Validation" && blocking
                  ? "text-danger"
                  : label === "Validation"
                    ? "text-success"
                    : "text-ink",
              )}
            >
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="border border-line bg-canvas/50 p-2.5">
        <div className="flex items-center gap-1.5">
          <Sigma className="size-3 text-accent" />
          <span className="eyebrow">Basis convention</span>
        </div>
        <p className="mt-1.5 text-2xs leading-4 text-muted">
          State index is{" "}
          <span className="text-ink">little-endian</span>: qubit 0 is the least
          significant bit. API bit strings print the{" "}
          <span className="text-ink">most significant qubit first</span>, so q
          {draft.numQubits - 1} is leftmost and q0 is rightmost.
        </p>
        <p className="mt-1.5 text-2xs leading-4 text-muted">
          For <span className="font-mono text-ink">CNOT</span> and{" "}
          <span className="font-mono text-ink">CZ</span>,{" "}
          <span className="text-ink">qubits[0] is the control</span> and
          qubits[1] the target. Operations apply in column order.
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="eyebrow">Validation</span>
          <Badge tone={blocking ? "danger" : "success"}>
            {blocking ? "blocked" : "ready"}
          </Badge>
        </div>
        {issues.length === 0 ? (
          <p className="mt-1.5 border border-success/20 bg-success/5 px-2 py-1.5 text-2xs text-success">
            Circuit satisfies the live gate catalogue and backend limits.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {issues.slice(0, 6).map((issue, index) => {
              const match = /^operations\[(\d+)\]/.exec(issue.path);
              const operation =
                match !== null
                  ? draft.operations[Number(match[1])]
                  : undefined;
              return (
                <li key={`${issue.path}-${index}`}>
                  <button
                    type="button"
                    disabled={!operation}
                    onClick={() => {
                      if (operation) {
                        setInspector({
                          kind: "operation",
                          operationId: operation.id,
                        });
                      }
                    }}
                    className={cn(
                      "w-full border px-2 py-1 text-left text-2xs leading-4",
                      issue.severity === "error"
                        ? "border-danger/25 bg-danger/5 text-danger/90"
                        : "border-warning/25 bg-warning/5 text-warning/90",
                      operation && "hover:border-line-strong",
                    )}
                  >
                    <span className="font-mono text-3xs uppercase">
                      {issue.severity}
                    </span>{" "}
                    · {issue.message}
                  </button>
                </li>
              );
            })}
            {issues.length > 6 ? (
              <li className="text-2xs text-faint">
                {issues.length - 6} more issue(s) — see console after a run.
              </li>
            ) : null}
          </ul>
        )}
      </div>

      <div>
        <span className="eyebrow">Qubit activity</span>
        <div className="mt-1.5 space-y-1">
          {counts.map((count, qubit) => (
            <button
              key={qubit}
              type="button"
              onClick={() => setInspector({ kind: "qubit", qubit })}
              className="flex w-full items-center gap-2 border border-line bg-canvas/40 px-2 py-1 text-left transition-colors hover:border-line-strong"
            >
              <span className="w-6 font-mono text-2xs text-accent">q{qubit}</span>
              <span className="h-1 flex-1 bg-raised">
                <span
                  className="block h-full bg-accent/60"
                  style={{
                    width: `${
                      draft.operations.length > 0
                        ? (count / draft.operations.length) * 100
                        : 0
                    }%`,
                  }}
                />
              </span>
              <span className="w-8 text-right font-mono text-3xs text-faint">
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="border border-line">
        <div className="panel-header h-7 min-h-0 py-1">
          <span className="eyebrow">Run configuration</span>
          <span className="font-mono text-3xs text-faint">
            {config.noiseEnabled ? "noise on" : "ideal"}
          </span>
        </div>
        <dl className="grid grid-cols-[5.5rem_1fr] text-2xs">
          {[
            ["Shots", formatInteger(config.shots)],
            ["Seed", config.seed.trim() || "random"],
            ["Noise", config.noiseEnabled ? config.noiseModel : "disabled"],
            [
              "Readout",
              config.noiseEnabled ? formatPercent(config.readoutError, 2) : "—",
            ],
          ].map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="border-t border-line px-2 py-1 font-mono text-3xs uppercase text-faint first:border-t-0">
                {label}
              </dt>
              <dd className="border-t border-line px-2 py-1 font-mono text-3xs text-ink first:border-t-0">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {result ? (
        <div className="border border-line bg-canvas/40 p-2.5">
          <div className="flex items-center justify-between">
            <span className="eyebrow">Last result</span>
            <Badge tone="accent">{result.kind}</Badge>
          </div>
          <p className="mt-1 text-2xs text-muted">
            {result.context.circuitName} · {result.context.numQubits} qubits ·{" "}
            {result.context.operationCount} ops
          </p>
          <p className="mt-0.5 font-mono text-3xs text-faint">
            {formatTimestamp(result.at)} · {formatNumber(result.latencyMs, 1)} ms
          </p>
          <Link
            to="/results"
            className="mt-2 inline-flex items-center gap-1 text-2xs text-accent hover:underline"
          >
            Open simulation results <ArrowRight className="size-3" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function adjustQubits(
  current: number[],
  arity: number,
  width: number,
): number[] {
  const unique = Array.from(new Set(current)).filter(
    (qubit) => qubit >= 0 && qubit < width,
  );
  if (unique.length > arity) return unique.slice(0, arity);
  if (unique.length < arity) {
    for (let qubit = 0; qubit < width && unique.length < arity; qubit += 1) {
      if (!unique.includes(qubit)) unique.push(qubit);
    }
  }
  return unique;
}

function OperationInspector({
  draft,
  operation,
  index,
  gates,
}: {
  draft: CircuitDraft;
  operation: CircuitOperation;
  index: number;
  gates: GateInfo[];
}) {
  const updateOperation = useCircuitStore((state) => state.updateOperation);
  const removeOperation = useCircuitStore((state) => state.removeOperation);
  const duplicateOperation = useCircuitStore((state) => state.duplicateOperation);
  const moveOperation = useCircuitStore((state) => state.moveOperation);
  const clearInspector = useUiStore((state) => state.clearInspector);
  const setInspector = useUiStore((state) => state.setInspector);

  const gate = findGate(operation.gate, gates);
  const isControlled = gate?.name === "CNOT" || gate?.name === "CZ";

  const changeGate = (name: string) => {
    const info = findGate(name, gates);
    const qubits = info
      ? adjustQubits(operation.qubits, info.num_qubits, draft.numQubits)
      : operation.qubits;
    const params = info
      ? info.num_params === operation.params.length
        ? operation.params
        : defaultParams(info)
      : [];
    updateOperation(operation.id, {
      gate: canonicalGateName(name, gates),
      qubits,
      params,
    });
  };

  const setQubitAt = (position: number, value: number) => {
    const qubits = [...operation.qubits];
    qubits[position] = value;
    updateOperation(operation.id, { qubits });
  };

  const setParamAt = (position: number, value: number) => {
    const params = [...operation.params];
    params[position] = value;
    updateOperation(operation.id, { params });
  };

  return (
    <div className="space-y-4 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="flex size-7 items-center justify-center border border-accent/40 bg-accent/10 font-mono text-xs font-semibold text-accent">
              {gate?.name ?? "?"}
            </span>
            <div>
              <div className="text-xs font-medium text-ink">
                Operation {index + 1}
              </div>
              <div className="font-mono text-3xs text-faint">
                {describeQubits(operation.qubits)} · {operation.params.length}{" "}
                parameter{operation.params.length === 1 ? "" : "s"}
              </div>
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to circuit overview"
          onClick={clearInspector}
          icon={<X className="size-3.5" />}
        />
      </div>

      {!gate ? (
        <div className="border border-danger/40 bg-danger/10 px-2.5 py-2 text-2xs text-danger">
          This gate is not in the live catalogue. Choose a supported gate before
          running.
        </div>
      ) : null}

      <Field label="Gate" htmlFor="op-gate">
        <Select
          id="op-gate"
          value={gate?.name ?? operation.gate}
          onChange={(event) => changeGate(event.target.value)}
        >
          {!gate ? (
            <option value={operation.gate}>{operation.gate} (unknown)</option>
          ) : null}
          {gates.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name} · {item.num_qubits}q
              {item.num_params > 0 ? ` · ${item.num_params}θ` : ""}
            </option>
          ))}
        </Select>
      </Field>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="label mb-0">Qubits</span>
          {isControlled ? (
            <span className="font-mono text-3xs uppercase text-warning">
              first = control
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {operation.qubits.map((qubit, position) => (
            <Field
              key={position}
              label={
                isControlled
                  ? position === 0
                    ? "Control"
                    : "Target"
                  : `Qubit ${position + 1}`
              }
            >
              <Select
                aria-label={`Qubit ${position + 1}`}
                value={qubit}
                onChange={(event) =>
                  setQubitAt(position, Number(event.target.value))
                }
                className="h-7"
              >
                {Array.from({ length: draft.numQubits }, (_, option) => (
                  <option key={option} value={option}>
                    q{option}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
        {isControlled ? (
          <p className="mt-1 text-2xs leading-4 text-faint">
            {gate?.name} applies when the control is |1⟩. The target receives X
            (CNOT) or Z (CZ).
          </p>
        ) : null}
      </div>

      {gate && gate.num_params > 0 ? (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label mb-0">
              {gate.param_names[0] ?? "Parameter"} (radians)
            </span>
            <span className="font-mono text-3xs text-faint">
              {formatAngle(operation.params[0] ?? 0)}
            </span>
          </div>
          <AngleInput
            value={operation.params[0] ?? 0}
            onChange={(value) => setParamAt(0, value)}
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {[
              ["0", 0],
              ["π/4", Math.PI / 4],
              ["π/2", Math.PI / 2],
              ["π", Math.PI],
              ["3π/2", (3 * Math.PI) / 2],
              ["2π", 2 * Math.PI],
            ].map(([label, value]) => (
              <button
                key={label}
                type="button"
                onClick={() => setParamAt(0, value as number)}
                className="border border-line bg-raised px-1.5 py-0.5 font-mono text-3xs text-muted transition-colors hover:border-accent/40 hover:text-accent"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {gate ? (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="eyebrow">Unitary</span>
            <span className="font-mono text-3xs text-faint">
              {gate.matrix ? `${gate.matrix.length}×${gate.matrix.length}` : "θ"}
            </span>
          </div>
          <MatrixView gate={gate} />
        </div>
      ) : null}

      {gate ? (
        <div>
          <span className="eyebrow">Catalogue description</span>
          <p className="mt-1 text-2xs leading-4 text-muted">{gate.description}</p>
        </div>
      ) : null}

      <div className="border-t border-line pt-3">
        <span className="eyebrow">Sequence actions</span>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={index === 0}
            onClick={() => moveOperation(operation.id, -1)}
            icon={<MoveLeft className="size-3" />}
          >
            Move earlier
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={index >= draft.operations.length - 1}
            onClick={() => moveOperation(operation.id, 1)}
            icon={<MoveRight className="size-3" />}
          >
            Move later
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const id = duplicateOperation(operation.id);
              if (id) setInspector({ kind: "operation", operationId: id });
            }}
            icon={<Copy className="size-3" />}
          >
            Duplicate
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              removeOperation(operation.id);
              clearInspector();
            }}
            icon={<Trash2 className="size-3" />}
          >
            Delete
          </Button>
        </div>
        <p className="mt-2 flex items-center gap-1 text-2xs text-faint">
          <Layers className="size-3" /> Applied at position {index + 1} of{" "}
          {draft.operations.length}.
        </p>
      </div>
    </div>
  );
}

function QubitInspector({
  draft,
  qubit,
  gates,
}: {
  draft: CircuitDraft;
  qubit: number;
  gates: GateInfo[];
}) {
  const setInspector = useUiStore((state) => state.setInspector);
  const clearInspector = useUiStore((state) => state.clearInspector);
  const addOperation = useCircuitStore((state) => state.addOperation);
  const result = useSimulationStore((state) => state.result);
  const operations = draft.operations
    .map((operation, index) => ({ operation, index }))
    .filter(({ operation }) => operation.qubits.includes(qubit));
  const marginals =
    result && result.context.numQubits === draft.numQubits
      ? resultMarginals(result, qubit)
      : null;

  const quickGates = ["H", "X", "Y", "Z"].map((name) => ({
    name,
    info: findGate(name, gates),
  }));

  return (
    <div className="space-y-4 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center border border-accent/40 bg-accent/10 font-mono text-sm font-semibold text-accent">
            q{qubit}
          </span>
          <div>
            <div className="text-xs font-medium text-ink">Qubit {qubit}</div>
            <div className="font-mono text-3xs text-faint">
              {qubitSignificance(qubit, draft.numQubits)}
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to circuit overview"
          onClick={clearInspector}
          icon={<X className="size-3.5" />}
        />
      </div>

      <div className="grid grid-cols-3 divide-x divide-line border border-line">
        {[
          ["Weight", `2^${qubit}`, String(2 ** qubit)],
          ["Label pos", `${draft.numQubits - qubit}`, "from right"],
          ["Ops", String(operations.length), "on wire"],
        ].map(([label, value, hint]) => (
          <div key={label} className="px-2 py-1.5">
            <div className="eyebrow">{label}</div>
            <div className="font-mono text-xs text-ink">{value}</div>
            <div className="text-3xs text-faint">{hint}</div>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="eyebrow">Marginal occupation</span>
          {result ? (
            <span className="font-mono text-3xs text-faint">
              {result.kind} · {result.context.circuitName}
            </span>
          ) : null}
        </div>
        {marginals ? (
          <div className="space-y-2 border border-line bg-canvas/40 p-2.5">
            <MarginalBar label="P(|0⟩)" value={marginals.p0} tone="accent" />
            <MarginalBar label="P(|1⟩)" value={marginals.p1} tone="info" />
            <p className="text-3xs leading-4 text-faint">
              Derived from the last result with {draft.numQubits} qubits. Run
              again after editing to refresh.
            </p>
          </div>
        ) : (
          <p className="border border-line bg-canvas/40 px-2.5 py-2 text-2xs leading-4 text-faint">
            No matching result for this width. Execute or measure the circuit to
            populate marginal probabilities.
          </p>
        )}
      </div>

      <div>
        <span className="eyebrow">Quick place on q{qubit}</span>
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {quickGates.map(({ name, info }) => (
            <Button
              key={name}
              size="sm"
              variant="secondary"
              disabled={!info || draft.operations.length >= 500}
              onClick={() => {
                if (!info) return;
                addOperation(
                  makeOperation(
                    info.name,
                    [qubit],
                    defaultParams(info),
                  ),
                );
              }}
              className="justify-center font-mono"
            >
              {name}
            </Button>
          ))}
        </div>
      </div>

      <div>
        <span className="eyebrow">Operations on this wire</span>
        {operations.length === 0 ? (
          <p className="mt-1.5 border border-line bg-canvas/40 px-2.5 py-2 text-2xs text-faint">
            No operations touch q{qubit}.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {operations.map(({ operation, index }) => (
              <li key={operation.id}>
                <button
                  type="button"
                  onClick={() =>
                    setInspector({
                      kind: "operation",
                      operationId: operation.id,
                    })
                  }
                  className="flex w-full items-center justify-between border border-line bg-canvas/40 px-2 py-1 text-left transition-colors hover:border-line-strong"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-6 font-mono text-3xs text-faint">
                      #{index + 1}
                    </span>
                    <span className="font-mono text-2xs text-ink">
                      {operation.gate}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 font-mono text-3xs text-faint">
                    {operation.qubits.length > 1 ? (
                      <Link2 className="size-3" />
                    ) : null}
                    {describeQubits(operation.qubits)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function Inspector() {
  const open = useUiStore((state) => state.inspectorOpen);
  const setOpen = useUiStore((state) => state.setInspectorOpen);
  const selection = useUiStore((state) => state.inspector);
  const draft = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const gatesQuery = useGateCatalogueQuery();
  const gates = gatesQuery.data?.data.gates ?? [];

  if (!open || !draft) return null;

  const operation =
    selection.kind === "operation"
      ? draft.operations.find((item) => item.id === selection.operationId)
      : undefined;
  const operationIndex = operation
    ? draft.operations.findIndex((item) => item.id === operation.id)
    : -1;

  return (
    <>
      <button
        type="button"
        aria-label="Close inspector"
        className="fixed inset-x-0 bottom-0 top-12 z-30 bg-black/50 backdrop-blur-[1px] xl:hidden"
        onClick={() => setOpen(false)}
      />
      <aside
        aria-label="Inspector"
        className="fixed inset-y-12 right-0 z-40 flex w-[20rem] max-w-[88vw] flex-col border-l border-line bg-surface shadow-float xl:static xl:z-auto xl:h-full xl:w-[19.5rem] xl:shadow-none"
      >
        <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line bg-raised/40 px-3">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="size-3.5 text-faint" />
            <span className="text-xs font-semibold text-ink">Inspector</span>
            <Badge tone={selection.kind === "none" ? "neutral" : "accent"}>
              {selection.kind === "none" ? "circuit" : selection.kind}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            {selection.kind !== "none" ? (
              <Tooltip content="Back to circuit overview">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Back to overview"
                  onClick={() => useUiStore.getState().clearInspector()}
                  icon={<ArrowLeft className="size-3.5" />}
                />
              </Tooltip>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close inspector"
              onClick={() => setOpen(false)}
              icon={<X className="size-3.5" />}
            />
          </div>
        </header>

        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
          {selection.kind === "operation" ? (
            operation && operationIndex >= 0 ? (
              <OperationInspector
                draft={draft}
                operation={operation}
                index={operationIndex}
                gates={gates}
              />
            ) : (
              <div className="p-4 text-center">
                <Boxes className="mx-auto size-5 text-faint" />
                <p className="mt-2 text-xs text-muted">
                  The selected operation no longer exists.
                </p>
                <Button
                  className="mt-2"
                  size="sm"
                  variant="secondary"
                  onClick={() => useUiStore.getState().clearInspector()}
                >
                  Back to circuit
                </Button>
              </div>
            )
          ) : selection.kind === "qubit" ? (
            <QubitInspector draft={draft} qubit={selection.qubit} gates={gates} />
          ) : (
            <Overview draft={draft} gates={gates} />
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-line bg-raised/20 px-3 py-1.5 font-mono text-3xs text-faint">
          <span>live catalogue</span>
          <span>{gates.length} gates · {draft.numQubits}q</span>
        </footer>
      </aside>
    </>
  );
}
