import {
  ArrowRight,
  BarChart3,
  Braces,
  CircleAlert,
  Download,
  FlaskConical,
  Layers,
  ListTree,
  Ruler,
  Sigma,
  Trash2,
  Waves,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BasisStateProbability, StateInfo } from "@/types/api";
import type { ResultTab } from "@/types/domain";
import type { StoredResult } from "@/store/simulation";
import { useSimulationStore } from "@/store/simulation";
import { useCircuitStore } from "@/store/circuit";
import { useSettingsStore } from "@/store/settings";
import { logEntry } from "@/store/console";
import { toast } from "@/store/toasts";
import {
  amplitudeRows,
  countRows,
  distributionEntropy,
  idealProbabilityMap,
  resultEngineMs,
  resultNumQubits,
  resultProbabilities,
  resultStateInfo,
  totalProbability,
} from "@/utils/results";
import {
  formatDuration,
  formatInteger,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from "@/utils/format";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { Stat, StatGrid } from "@/components/ui/Stat";
import { Tabs } from "@/components/ui/Tabs";
import { Field, Select, Toggle } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";

const ACCENT = "#22d3ee";
const INFO = "#58a6ff";
const LINE = "#202a35";
const FAINT = "#64748b";

interface ChartPoint {
  label: string;
  ideal: number;
  observed?: number;
  count?: number;
}

function ChartTooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="border border-line-strong bg-overlay px-2 py-1.5 shadow-float">
      <div className="font-mono text-2xs text-ink">|{label}⟩</div>
      <div className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <div
            key={entry.dataKey ?? entry.name}
            className="flex items-center justify-between gap-3 font-mono text-3xs"
          >
            <span style={{ color: entry.color }}>{entry.name}</span>
            <span className="text-ink">{formatPercent((entry.value ?? 0) / 100, 2)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DistributionChart({ data }: { data: ChartPoint[] }) {
  const hasObserved = data.some((point) => point.observed !== undefined);
  return (
    <div className="h-64 w-full px-1 pt-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={LINE} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: FAINT, fontSize: 9, fontFamily: "IBM Plex Mono, monospace" }}
            tickLine={{ stroke: LINE }}
            axisLine={{ stroke: LINE }}
            interval="preserveStartEnd"
            minTickGap={8}
          />
          <YAxis
            tick={{ fill: FAINT, fontSize: 9, fontFamily: "IBM Plex Mono, monospace" }}
            tickLine={{ stroke: LINE }}
            axisLine={{ stroke: LINE }}
            tickFormatter={(value: number) => `${value}%`}
            width={42}
          />
          <Tooltip
            content={<ChartTooltipContent />}
            cursor={{ fill: "rgb(34 211 238 / 0.06)" }}
          />
          {hasObserved ? (
            <>
              <Legend
                wrapperStyle={{
                  fontSize: 10,
                  fontFamily: "IBM Plex Mono, monospace",
                  color: FAINT,
                }}
              />
              <Bar
                dataKey="ideal"
                name="ideal"
                fill={ACCENT}
                fillOpacity={0.35}
                stroke={ACCENT}
                strokeWidth={1}
                maxBarSize={26}
              />
              <Bar
                dataKey="observed"
                name="observed"
                fill={INFO}
                fillOpacity={0.75}
                maxBarSize={26}
              >
                {data.map((point) => (
                  <Cell key={point.label} fill={INFO} />
                ))}
              </Bar>
            </>
          ) : (
            <Bar dataKey="ideal" name="ideal" maxBarSize={34}>
              {data.map((point, index) => (
                <Cell
                  key={point.label}
                  fill={index === 0 ? ACCENT : "rgb(34 211 238 / 0.55)"}
                />
              ))}
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ProbabilityList({
  probabilities,
  limit = 12,
}: {
  probabilities: BasisStateProbability[];
  limit?: number;
}) {
  const top = probabilities.slice(0, limit);
  return (
    <div className="space-y-1">
      {top.map((entry) => (
        <div key={entry.state} className="flex items-center gap-2">
          <span className="w-16 shrink-0 font-mono text-2xs text-muted">
            |{entry.state}⟩
          </span>
          <span className="h-1.5 flex-1 bg-canvas">
            <span
              className="block h-full bg-accent"
              style={{ width: `${Math.max(0.5, entry.probability * 100)}%` }}
            />
          </span>
          <span className="w-14 shrink-0 text-right font-mono text-3xs text-ink">
            {formatPercent(entry.probability, 2)}
          </span>
        </div>
      ))}
      {probabilities.length > limit ? (
        <p className="pt-1 font-mono text-3xs text-faint">
          +{probabilities.length - limit} more basis states — see the state table.
        </p>
      ) : null}
    </div>
  );
}

function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onChange,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}) {
  const start = total === 0 ? 0 : page * pageSize + 1;
  const end = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex items-center justify-between gap-2 border-t border-line bg-raised/20 px-2.5 py-1.5">
      <span className="font-mono text-3xs text-faint">
        {start}–{end} of {formatInteger(total)}
      </span>
      <div className="flex items-center gap-1">
        <Button
          size="xs"
          variant="ghost"
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
        >
          Prev
        </Button>
        <span className="px-1 font-mono text-3xs text-muted">
          {page + 1}/{Math.max(1, pageCount)}
        </span>
        <Button
          size="xs"
          variant="ghost"
          disabled={page >= pageCount - 1}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

function DistributionTab({ result }: { result: StoredResult }) {
  const probabilities = resultProbabilities(result);
  const measure = result.measure;

  const data = useMemo<ChartPoint[]>(() => {
    if (!measure) {
      return probabilities
        .slice(0, 32)
        .map((entry) => ({ label: entry.state, ideal: entry.probability * 100 }));
    }
    const ideal = idealProbabilityMap(measure.probabilities);
    const observed = idealProbabilityMap(measure.empirical_probabilities);
    const labels = Array.from(new Set([...ideal.keys(), ...observed.keys()]));
    return labels
      .map((label) => ({
        label,
        ideal: (ideal.get(label) ?? 0) * 100,
        observed: (observed.get(label) ?? 0) * 100,
      }))
      .sort(
        (a, b) =>
          (b.observed ?? b.ideal) - (a.observed ?? a.ideal) ||
          b.ideal - a.ideal,
      )
      .slice(0, 32);
  }, [measure, probabilities]);

  if (probabilities.length === 0) {
    return (
      <EmptyState
        title="No distribution available"
        description="The stored result does not include basis-state probabilities."
      />
    );
  }

  const entropy = distributionEntropy(probabilities);
  const mass = totalProbability(probabilities);
  const peak = probabilities[0];

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <Panel>
        <PanelHeader
          title={measure ? "Ideal vs observed distribution" : "Basis-state distribution"}
          eyebrow={
            measure
              ? `${formatInteger(measure.shots)} shots`
              : "Exact state-vector probabilities"
          }
          icon={<BarChart3 className="size-3.5" />}
          actions={
            <Badge tone="accent" mono>
              top {data.length}
            </Badge>
          }
        />
        <PanelBody>
          <DistributionChart data={data} />
          <div className="flex flex-wrap items-center gap-3 border-t border-line px-3 py-2 font-mono text-3xs text-faint">
            <span>
              entropy <span className="text-ink">{formatNumber(entropy, 4)}</span>{" "}
              bits
            </span>
            <span>
              total mass <span className="text-ink">{formatNumber(mass, 6)}</span>
            </span>
            <span>
              non-zero <span className="text-ink">{probabilities.length}</span> /{" "}
              {2 ** resultNumQubits(result)}
            </span>
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader
          title="Leading outcomes"
          eyebrow="Descending probability"
          icon={<Sigma className="size-3.5" />}
        />
        <PanelBody className="p-3">
          <ProbabilityList probabilities={probabilities} limit={14} />
          {peak ? (
            <div className="mt-3 border-t border-line pt-2 font-mono text-3xs text-faint">
              peak <span className="text-accent">|{peak.state}⟩</span> ·{" "}
              {formatPercent(peak.probability, 3)}
            </div>
          ) : null}
        </PanelBody>
      </Panel>
    </div>
  );
}

function StateTab({ state }: { state: StateInfo | null }) {
  const pageSize = useSettingsStore((settings) => settings.resultsPageSize);
  const setPageSize = useSettingsStore((settings) => settings.setResultsPageSize);
  const [page, setPage] = useState(0);
  const [nonZeroOnly, setNonZeroOnly] = useState(true);

  const rows = useMemo(() => (state ? amplitudeRows(state) : []), [state]);
  const filtered = useMemo(
    () => (nonZeroOnly ? rows.filter((row) => row.magnitude > 1e-10) : rows),
    [rows, nonZeroOnly],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(
    safePage * pageSize,
    (safePage + 1) * pageSize,
  );

  if (!state) {
    return (
      <EmptyState
        title="No state vector in this result"
        description="Measurement returns sampled counts and the ideal distribution, not a final state vector. Run Execute or Step to inspect amplitudes."
      />
    );
  }

  return (
    <Panel>
      <PanelHeader
        title="State vector"
        eyebrow={`${state.num_qubits} qubits · little-endian index`}
        icon={<Waves className="size-3.5" />}
        actions={
          <>
            <Toggle
              checked={nonZeroOnly}
              onChange={(value) => {
                setNonZeroOnly(value);
                setPage(0);
              }}
              label="Non-zero only"
            />
            <Field className="w-28">
              <Select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(0);
                }}
                className="h-7"
              >
                {[16, 32, 64, 128, 256].map((size) => (
                  <option key={size} value={size}>
                    {size} rows
                  </option>
                ))}
              </Select>
            </Field>
          </>
        }
      />
      <PanelBody>
        <div className="scroll-area overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-12 text-right">#</th>
                <th className="w-24">Basis</th>
                <th className="w-24 text-right">Re</th>
                <th className="w-24 text-right">Im</th>
                <th className="w-24 text-right">|α|</th>
                <th className="w-20 text-right">Phase</th>
                <th className="w-24 text-right">Probability</th>
                <th className="w-40">Weight</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.index}>
                  <td className="text-right font-mono text-3xs text-faint">
                    {row.index}
                  </td>
                  <td className="font-mono text-2xs text-accent">|{row.label}⟩</td>
                  <td className="text-right font-mono text-2xs text-muted">
                    {formatNumber(row.real, 5)}
                  </td>
                  <td className="text-right font-mono text-2xs text-muted">
                    {formatNumber(row.imag, 5)}
                  </td>
                  <td className="text-right font-mono text-2xs text-ink">
                    {formatNumber(row.magnitude, 5)}
                  </td>
                  <td className="text-right font-mono text-3xs text-faint">
                    {formatNumber(row.phase, 3)}
                  </td>
                  <td className="text-right font-mono text-2xs text-ink">
                    {formatPercent(row.probability, 4)}
                  </td>
                  <td>
                    <span className="block h-1.5 bg-canvas">
                      <span
                        className="block h-full bg-accent/70"
                        style={{
                          width: `${Math.max(0.4, row.probability * 100)}%`,
                        }}
                      />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 ? (
            <EmptyState
              compact
              title="No rows"
              description="All amplitudes are zero, or the non-zero filter removed every row."
            />
          ) : null}
        </div>
        <Pagination
          page={safePage}
          pageCount={pageCount}
          total={filtered.length}
          pageSize={pageSize}
          onChange={setPage}
        />
      </PanelBody>
      <footer className="border-t border-line px-3 py-1.5 font-mono text-3xs text-faint">
        Index bit q = (index ≫ q) & 1. Labels print the most significant qubit
        first, so q{state.num_qubits - 1} is leftmost and q0 rightmost. Norm{" "}
        <span className="text-ink">{formatNumber(state.norm, 8)}</span>.
      </footer>
    </Panel>
  );
}

function MeasurementTab({ result }: { result: StoredResult }) {
  const pageSize = useSettingsStore((settings) => settings.resultsPageSize);
  const [page, setPage] = useState(0);
  const measure = result.measure;

  const rows = useMemo(
    () => (measure ? countRows(measure.counts, measure.shots) : []),
    [measure],
  );
  const ideal = useMemo(
    () => (measure ? idealProbabilityMap(measure.probabilities) : new Map()),
    [measure],
  );

  const chartData = useMemo<ChartPoint[]>(() => {
    if (!measure) return [];
    const observed = idealProbabilityMap(measure.empirical_probabilities);
    const labels = Array.from(new Set([...ideal.keys(), ...observed.keys()]));
    return labels
      .map((label) => ({
        label,
        ideal: (ideal.get(label) ?? 0) * 100,
        observed: (observed.get(label) ?? 0) * 100,
        count: measure.counts[label] ?? 0,
      }))
      .sort(
        (a, b) =>
          (b.count ?? 0) - (a.count ?? 0) || b.ideal - a.ideal,
      )
      .slice(0, 32);
  }, [measure, ideal]);

  if (!measure) {
    return (
      <EmptyState
        icon={<Ruler className="size-4" />}
        title="This result is not a measurement"
        description="Run Measure to sample shot counts. Execute and Step return exact state vectors without sampling noise."
        action={
          <Link
            to="/circuit"
            className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink hover:border-accent/40"
          >
            Open workspace <ArrowRight className="size-3" />
          </Link>
        }
      />
    );
  }

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = rows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <div className="space-y-3">
      <StatGrid columns={4}>
        <Stat
          label="Shots"
          value={formatInteger(measure.shots)}
          icon={<Ruler className="size-3.5" />}
          hint="sampled trajectories"
        />
        <Stat
          label="Distinct outcomes"
          value={rows.length}
          icon={<Layers className="size-3.5" />}
          hint={`${2 ** measure.num_qubits} possible basis states`}
        />
        <Stat
          label="Most frequent"
          value={measure.most_frequent ? `|${measure.most_frequent}⟩` : "—"}
          tone="accent"
          hint={
            measure.most_frequent
              ? `${formatInteger(measure.counts[measure.most_frequent] ?? 0)} counts`
              : "no samples"
          }
        />
        <Stat
          label="Readout error"
          value={formatPercent(measure.readout_error, 2)}
          tone={measure.readout_error > 0 ? "warning" : "neutral"}
          hint={measure.noise_applied ? "state noise applied" : "ideal sampling"}
        />
      </StatGrid>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel>
          <PanelHeader
            title="Sampled counts"
            eyebrow="Empirical frequencies"
            icon={<BarChart3 className="size-3.5" />}
            actions={<Badge tone="info" mono>{rows.length} outcomes</Badge>}
          />
          <PanelBody>
            <div className="scroll-area overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-24">Outcome</th>
                    <th className="w-20 text-right">Count</th>
                    <th className="w-24 text-right">Observed</th>
                    <th className="w-24 text-right">Ideal</th>
                    <th className="w-24 text-right">Δ</th>
                    <th className="w-32">Observed weight</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const idealProbability = ideal.get(row.label) ?? 0;
                    const delta = row.fraction - idealProbability;
                    return (
                      <tr key={row.label}>
                        <td className="font-mono text-2xs text-accent">
                          |{row.label}⟩
                        </td>
                        <td className="text-right font-mono text-2xs text-ink">
                          {formatInteger(row.count)}
                        </td>
                        <td className="text-right font-mono text-2xs text-ink">
                          {formatPercent(row.fraction, 2)}
                        </td>
                        <td className="text-right font-mono text-2xs text-muted">
                          {formatPercent(idealProbability, 2)}
                        </td>
                        <td
                          className={cn(
                            "text-right font-mono text-3xs",
                            Math.abs(delta) < 0.01
                              ? "text-faint"
                              : delta > 0
                                ? "text-success"
                                : "text-warning",
                          )}
                        >
                          {delta >= 0 ? "+" : "−"}
                          {formatPercent(Math.abs(delta), 2)}
                        </td>
                        <td>
                          <span className="block h-1.5 bg-canvas">
                            <span
                              className="block h-full bg-info/80"
                              style={{
                                width: `${Math.max(0.4, row.fraction * 100)}%`,
                              }}
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={safePage}
              pageCount={pageCount}
              total={rows.length}
              pageSize={pageSize}
              onChange={setPage}
            />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Observed vs ideal"
            eyebrow="Top outcomes by count"
            icon={<BarChart3 className="size-3.5" />}
          />
          <PanelBody>
            <DistributionChart data={chartData} />
            <div className="border-t border-line px-3 py-2 text-2xs leading-4 text-faint">
              Ideal probabilities are noise-free. Observed frequencies include
              shot noise
              {measure.readout_error > 0
                ? ` and ${formatPercent(measure.readout_error, 2)} readout error`
                : ""}
              .
            </div>
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}

function TraceTab({ result }: { result: StoredResult }) {
  const steps = result.execute?.intermediate_states ?? [];
  const [selected, setSelected] = useState(0);

  if (result.step) {
    const state = result.step.state;
    return (
      <div className="space-y-3">
        <Panel>
          <PanelHeader
            title={`Step ${result.step.step} of ${result.context.operationCount}`}
            eyebrow="Prefix execution"
            icon={<ListTree className="size-3.5" />}
            actions={
              <Badge tone="warning" mono>
                {result.step.operations_applied} applied
              </Badge>
            }
          />
          <PanelBody className="space-y-3 p-3">
            <dl className="grid grid-cols-2 divide-x divide-y divide-line border border-line text-xs sm:grid-cols-4">
              {[
                [
                  "Applied",
                  result.step.applied_operation
                    ? `${result.step.applied_operation.gate} · q${(result.step.applied_operation.qubits ?? []).join(", q")}`
                    : "initial state",
                ],
                [
                  "Next",
                  result.step.next_operation
                    ? `${result.step.next_operation.gate} · q${(result.step.next_operation.qubits ?? []).join(", q")}`
                    : "end of circuit",
                ],
                ["Norm", formatNumber(state.norm, 8)],
                ["Noise", result.step.noise_applied ? "applied" : "ideal"],
              ].map(([label, value]) => (
                <div key={label} className="px-2.5 py-2">
                  <div className="eyebrow">{label}</div>
                  <div className="mt-0.5 truncate font-mono text-2xs text-ink">
                    {value}
                  </div>
                </div>
              ))}
            </dl>
            <div>
              <div className="eyebrow mb-1.5">Basis probabilities</div>
              <ProbabilityList probabilities={state.probabilities} limit={16} />
            </div>
          </PanelBody>
        </Panel>
        <StateTab state={state} />
      </div>
    );
  }

  if (steps.length === 0) {
    return (
      <EmptyState
        icon={<ListTree className="size-4" />}
        title="No intermediate states"
        description="Enable “Intermediate states” before executing, or use Step in the workspace to walk the operation list."
        action={
          <Link
            to="/circuit"
            className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink hover:border-accent/40"
          >
            Open workspace <ArrowRight className="size-3" />
          </Link>
        }
      />
    );
  }

  const step = steps[Math.min(selected, steps.length - 1)];

  return (
    <div className="space-y-3">
      <Panel>
        <PanelHeader
          title="Execution trace"
          eyebrow={`${steps.length} intermediate states`}
          icon={<ListTree className="size-3.5" />}
          actions={
            <Badge tone="accent" mono>
              {result.execute?.execution_time_ms.toFixed(3)} ms engine
            </Badge>
          }
        />
        <PanelBody>
          <div className="scroll-area max-h-72 overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-12 text-right">Step</th>
                  <th className="w-16">Gate</th>
                  <th className="w-24">Qubits</th>
                  <th className="w-24">Params</th>
                  <th className="w-24 text-right">Norm</th>
                  <th>Leading outcome</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((entry, index) => {
                  const peak = entry.state.probabilities[0];
                  return (
                    <tr
                      key={entry.step}
                      onClick={() => setSelected(index)}
                      className={cn(
                        "cursor-pointer",
                        index === selected && "bg-accent/[0.06]",
                      )}
                    >
                      <td className="text-right font-mono text-3xs text-faint">
                        {entry.step + 1}
                      </td>
                      <td className="font-mono text-2xs text-ink">{entry.gate}</td>
                      <td className="font-mono text-3xs text-muted">
                        q{entry.qubits.join(", q")}
                      </td>
                      <td className="font-mono text-3xs text-warning/90">
                        {entry.params.length > 0
                          ? entry.params.map((value) => formatNumber(value, 4)).join(", ")
                          : "—"}
                      </td>
                      <td className="text-right font-mono text-3xs text-muted">
                        {formatNumber(entry.state.norm, 6)}
                      </td>
                      <td className="font-mono text-3xs text-muted">
                        {peak
                          ? `|${peak.state}⟩ · ${formatPercent(peak.probability, 2)}`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </PanelBody>
      </Panel>

      {step ? (
        <Panel>
          <PanelHeader
            title={`After step ${step.step + 1} · ${step.gate}`}
            eyebrow={`q${step.qubits.join(", q")}`}
            icon={<Waves className="size-3.5" />}
          />
          <PanelBody className="p-3">
            <ProbabilityList probabilities={step.state.probabilities} limit={16} />
          </PanelBody>
        </Panel>
      ) : null}
    </div>
  );
}

export function ResultsPage() {
  const navigate = useNavigate();
  const result = useSimulationStore((state) => state.result);
  const error = useSimulationStore((state) => state.error);
  const clearResult = useSimulationStore((state) => state.clearResult);
  const draft = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const [tab, setTab] = useState<ResultTab>("distribution");
  const [confirmClear, setConfirmClear] = useState(false);

  const state = resultStateInfo(result);
  const numQubits = resultNumQubits(result);
  const engineMs = resultEngineMs(result);
  const probabilities = resultProbabilities(result);

  const tabs = useMemo(
    () => [
      {
        id: "distribution",
        label: "Distribution",
        icon: <BarChart3 className="size-3" />,
        count: probabilities.length,
      },
      {
        id: "state",
        label: "State vector",
        icon: <Waves className="size-3" />,
        count: state ? state.amplitudes.length : undefined,
      },
      {
        id: "measurement",
        label: "Measurement",
        icon: <Ruler className="size-3" />,
        count: result?.measure
          ? Object.keys(result.measure.counts).length
          : undefined,
      },
      {
        id: "trace",
        label: "Trace",
        icon: <ListTree className="size-3" />,
        count:
          result?.execute?.intermediate_states?.length ??
          (result?.step ? 1 : undefined),
      },
    ],
    [probabilities.length, state, result],
  );

  const exportResult = () => {
    if (!result) return;
    const payload = {
      exported_at: new Date().toISOString(),
      kind: result.kind,
      requested_at: result.at,
      client_latency_ms: result.latencyMs,
      circuit: {
        id: result.context.circuitId,
        name: result.context.circuitName,
        num_qubits: result.context.numQubits,
        operation_count: result.context.operationCount,
      },
      request: result.request,
      response: result.execute ?? result.measure ?? result.step ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `qls-${result.kind}-${result.at.replace(/[:.]/g, "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    logEntry({
      level: "info",
      message: "Simulation result exported",
      detail: `${result.kind} · ${result.context.circuitName}`,
    });
    toast({
      level: "info",
      title: "Result exported",
      message: "The stored backend response was written to a JSON file.",
    });
  };

  if (!result) {
    return (
      <div className="space-y-3 p-3 sm:p-4">
        <PageHeader
          eyebrow="Simulation results / state inspection"
          title="No result in this session"
          description="Results are shown only after a real backend response. Execute, measure or step a circuit to populate this view."
        />
        {error ? (
          <ErrorState
            title="Last simulation failed"
            message={error.message}
            details={error.details}
            onRetry={() => navigate("/circuit")}
            retryLabel="Open workspace"
          />
        ) : (
          <Panel>
            <PanelBody>
              <EmptyState
                icon={<FlaskConical className="size-4" />}
                title="Nothing has been simulated yet"
                description="The workstation never fabricates results. Run the active circuit or load a verified algorithm preset to produce a real state vector or measurement sample."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate("/circuit")}
                      icon={<ArrowRight className="size-3" />}
                    >
                      Open circuit workspace
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate("/algorithms")}
                      icon={<FlaskConical className="size-3" />}
                    >
                      Browse algorithms
                    </Button>
                  </div>
                }
              />
            </PanelBody>
          </Panel>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              title: "Execute",
              body: "Returns the exact final state vector, norm and basis-state probabilities, optionally with every intermediate state.",
              icon: Waves,
            },
            {
              title: "Measure",
              body: "Samples the circuit for a configured shot count and returns counts, empirical frequencies and the ideal distribution.",
              icon: Ruler,
            },
            {
              title: "Step",
              body: "Returns the state after a prefix of the operation list, so you can inspect the circuit one gate at a time.",
              icon: ListTree,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Panel key={item.title}>
                <PanelBody className="p-3">
                  <div className="flex items-center gap-1.5">
                    <Icon className="size-3.5 text-accent" />
                    <span className="text-xs font-medium text-ink">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-1 text-2xs leading-4 text-faint">{item.body}</p>
                </PanelBody>
              </Panel>
            );
          })}
        </div>
      </div>
    );
  }

  const measure = result.measure;
  const norm = state?.norm ?? null;
  const entropy = probabilities.length
    ? distributionEntropy(probabilities)
    : null;

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <PageHeader
        eyebrow="Simulation results / real backend response"
        title={`${result.context.circuitName} · ${result.kind}`}
        description="Everything below is derived from the stored FastAPI response. Amplitudes use the little-endian state index; labels print the most significant qubit first."
        meta={
          <>
            <Badge
              tone={
                result.kind === "measure"
                  ? "info"
                  : result.kind === "step"
                    ? "warning"
                    : "accent"
              }
              mono
            >
              {result.kind}
            </Badge>
            <Badge tone="neutral" mono>
              {numQubits} qubits
            </Badge>
            <Badge tone="neutral" mono>
              {result.context.operationCount} operations
            </Badge>
            {result.request.noise ? (
              <Badge tone="warning" mono>
                noise · {result.request.noise.model}
              </Badge>
            ) : (
              <Badge tone="neutral" mono>
                ideal
              </Badge>
            )}
            <Badge tone="neutral" mono>
              {formatTimestamp(result.at)}
            </Badge>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={exportResult}
              icon={<Download className="size-3.5" />}
            >
              Export JSON
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmClear(true)}
              icon={<Trash2 className="size-3.5" />}
            >
              Clear
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate("/circuit")}
              icon={<Braces className="size-3.5" />}
            >
              Workspace
            </Button>
          </>
        }
      />

      {error ? (
        <div className="flex items-start gap-2 border border-danger/30 bg-danger/5 px-3 py-2">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" />
          <div className="min-w-0">
            <p className="text-2xs font-medium text-danger">
              A newer request failed; the result below is the last successful
              response.
            </p>
            <p className="mt-0.5 font-mono text-3xs text-muted">
              {error.message}
            </p>
          </div>
        </div>
      ) : null}

      <StatGrid columns={4}>
        <Stat
          label="Client round-trip"
          value={formatDuration(result.latencyMs)}
          icon={<Sigma className="size-3.5" />}
          hint="request → response"
        />
        <Stat
          label="Engine time"
          value={engineMs === null ? "—" : `${engineMs.toFixed(3)} ms`}
          hint="reported by the backend"
        />
        {measure ? (
          <>
            <Stat
              label="Shots"
              value={formatInteger(measure.shots)}
              icon={<Ruler className="size-3.5" />}
              hint={`${Object.keys(measure.counts).length} observed outcomes`}
            />
            <Stat
              label="Peak outcome"
              value={measure.most_frequent ? `|${measure.most_frequent}⟩` : "—"}
              tone="accent"
              hint={
                measure.most_frequent
                  ? formatPercent(
                      (measure.counts[measure.most_frequent] ?? 0) /
                        measure.shots,
                      2,
                    )
                  : "no samples"
              }
            />
          </>
        ) : (
          <>
            <Stat
              label="Norm"
              value={norm === null ? "—" : formatNumber(norm, 8)}
              tone={norm !== null && Math.abs(norm - 1) < 1e-6 ? "success" : "warning"}
              hint="Euclidean norm of the state"
            />
            <Stat
              label="Entropy"
              value={entropy === null ? "—" : formatNumber(entropy, 4)}
              unit="bits"
              icon={<BarChart3 className="size-3.5" />}
              hint={`${probabilities.length} non-zero basis states`}
            />
          </>
        )}
      </StatGrid>

      <Tabs
        items={tabs}
        value={tab}
        onChange={(value) => setTab(value as ResultTab)}
        ariaLabel="Result views"
      />

      {tab === "distribution" ? <DistributionTab result={result} /> : null}
      {tab === "state" ? <StateTab state={state} /> : null}
      {tab === "measurement" ? <MeasurementTab result={result} /> : null}
      {tab === "trace" ? <TraceTab result={result} /> : null}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 font-mono text-3xs text-faint">
        <span>
          {result.context.circuitName} · {result.context.numQubits}q ·{" "}
          {result.context.operationCount} ops
          {result.request.seed !== null
            ? ` · seed ${result.request.seed}`
            : " · random seed"}
        </span>
        <span>
          {draft
            ? `active circuit: ${draft.name} (${draft.operations.length} ops)`
            : "no active circuit"}
        </span>
      </footer>

      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear this result?"
        eyebrow="Simulation results"
        icon={<Trash2 className="size-4" />}
        description="The in-memory result is discarded. Run history and persisted circuits are not affected."
        size="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                clearResult();
                setConfirmClear(false);
              }}
            >
              Clear result
            </Button>
          </>
        }
      >
        <p className="text-xs leading-5 text-muted">
          The {result.kind} response for {result.context.circuitName} will be
          removed from this session.
        </p>
      </Dialog>
    </div>
  );
}
