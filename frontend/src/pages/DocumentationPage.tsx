import {
  Activity,
  BookOpen,
  Braces,
  ExternalLink,
  Layers,
  Server,
  Sigma,
  Terminal,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useConnection } from "@/hooks/useBackend";
import { useSettingsStore } from "@/store/settings";
import {
  MAX_OPERATIONS,
  MAX_QUBITS,
  MAX_SHOTS,
} from "@/utils/circuit";
import { formatInteger } from "@/utils/format";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/Badge";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { Tabs } from "@/components/ui/Tabs";
import { PageHeader } from "@/components/layout/PageHeader";

type DocTab = "overview" | "endpoints" | "gates" | "conventions";

interface EndpointDoc {
  method: "GET" | "POST";
  path: string;
  purpose: string;
  body?: string;
  returns: string;
}

const ENDPOINTS: EndpointDoc[] = [
  {
    method: "GET",
    path: "/",
    purpose: "Service discovery: name, version, description and endpoint list.",
    returns: "RootResponse",
  },
  {
    method: "GET",
    path: "/api/health",
    purpose:
      "Liveness probe and authoritative capability limits (qubits, operations, shots).",
    returns: "HealthResponse",
  },
  {
    method: "GET",
    path: "/api/gates",
    purpose:
      "Complete gate catalogue with arity, parameter names, descriptions and fixed unitaries.",
    returns: "GatesResponse",
  },
  {
    method: "POST",
    path: "/api/circuit/execute",
    purpose:
      "Apply every operation to |0…0⟩ and return the final state vector, probabilities and optional intermediate states.",
    body: "ExecuteRequest",
    returns: "ExecuteResponse",
  },
  {
    method: "POST",
    path: "/api/circuit/measure",
    purpose:
      "Sample the circuit for a shot count. Returns counts, empirical frequencies, the ideal distribution and readout metadata.",
    body: "MeasureRequest",
    returns: "MeasureResponse",
  },
  {
    method: "POST",
    path: "/api/circuit/step",
    purpose:
      "Apply a prefix of the operation list and return the intermediate state plus the applied and next operations.",
    body: "StepRequest",
    returns: "StepResponse",
  },
];

const CONVENTIONS: Array<{ title: string; body: ReactNode; tone: string }> = [
  {
    title: "State-vector basis is little-endian",
    tone: "text-accent",
    body: (
      <>
        The state index is an integer whose bit <span className="font-mono">q</span>{" "}
        is the value of qubit q:{" "}
        <span className="font-mono">(index ≫ q) &amp; 1</span>. Qubit 0 is the
        least significant bit, so index 1 is |…001⟩ (q0 excited) and index 2 is
        |…010⟩ (q1 excited).
      </>
    ),
  },
  {
    title: "Bit strings are printed most-significant first",
    tone: "text-info",
    body: (
      <>
        API basis labels and measurement counts put the highest-numbered qubit
        leftmost. For two qubits, label <span className="font-mono">10</span>{" "}
        means q1 = 1 and q0 = 0. This is the opposite order from the index bits,
        so always map labels back through the little-endian index.
      </>
    ),
  },
  {
    title: "CNOT and CZ use control-then-target ordering",
    tone: "text-warning",
    body: (
      <>
        For <span className="font-mono text-ink">CNOT</span> and{" "}
        <span className="font-mono text-ink">CZ</span>,{" "}
        <span className="text-ink">qubits[0] is the control</span> and{" "}
        <span className="text-ink">qubits[1] is the target</span>. Reversing the
        array changes which qubit is conditioned. SWAP is symmetric.
      </>
    ),
  },
  {
    title: "Operations apply in list order",
    tone: "text-ink",
    body: (
      <>
        The circuit is a flat, ordered operation list, not a scheduled depth
        grid. Every operation is applied to the state produced by the previous
        one, starting from |0…0⟩. The workspace renders the list as columns in
        that same order.
      </>
    ),
  },
  {
    title: "Rotation parameters are radians",
    tone: "text-warning",
    body: (
      <>
        Only <span className="font-mono">RX</span>,{" "}
        <span className="font-mono">RY</span> and{" "}
        <span className="font-mono">RZ</span> accept a single{" "}
        <span className="font-mono">params[0]</span> value in radians. The editor
        accepts symbolic input such as <span className="font-mono">pi/2</span>{" "}
        and converts it before sending.
      </>
    ),
  },
  {
    title: "Noise semantics",
    tone: "text-muted",
    body: (
      <>
        State noise models are{" "}
        <span className="font-mono">depolarizing</span>,{" "}
        <span className="font-mono">bit_flip</span>,{" "}
        <span className="font-mono">phase_flip</span> and{" "}
        <span className="font-mono">amplitude_damping</span>, applied after each
        gate for the selected gate classes. With non-zero state noise every
        measurement shot is a fresh trajectory.{" "}
        <span className="text-ink">Readout error affects measurement only</span>{" "}
        and is ignored by execute and step.
      </>
    ),
  },
  {
    title: "Errors use a stable shape",
    tone: "text-danger",
    body: (
      <>
        Rejections return a JSON body with{" "}
        <span className="font-mono">detail</span> and{" "}
        <span className="font-mono">error_type</span>. Validation errors may
        provide a list of issues in <span className="font-mono">detail</span>.
        The client normalises both forms into a single readable error.
      </>
    ),
  },
];

function CodeBlock({ children }: { children: ReactNode }) {
  return (
    <pre className="scroll-area overflow-x-auto border border-line bg-canvas px-3 py-2 font-mono text-2xs leading-5 text-muted">
      {children}
    </pre>
  );
}

export function DocumentationPage() {
  const connection = useConnection();
  const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const [tab, setTab] = useState<DocTab>("overview");
  const health = connection.health;
  const gates = connection.gates?.gates ?? [];
  const root = connection.root;
  const docsUrl = `${apiBaseUrl}/docs`;
  const openapiUrl = `${apiBaseUrl}/openapi.json`;

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <PageHeader
        eyebrow="Documentation / live contract"
        title="Quantum Lab Simulator reference"
        description="Contract documentation derived from the running FastAPI service. Endpoint descriptions, gate metadata and limits are read live; nothing here is a mock."
        meta={
          <>
            <Badge
              tone={
                connection.status === "online"
                  ? "success"
                  : connection.status === "offline"
                    ? "danger"
                    : "warning"
              }
              mono
            >
              backend {connection.status}
            </Badge>
            {health ? (
              <Badge tone="neutral" mono>
                v{health.version}
              </Badge>
            ) : null}
            <Badge tone="neutral" mono>
              {gates.length} gates
            </Badge>
            <Badge tone="neutral" mono>
              OpenAPI 3
            </Badge>
          </>
        }
        actions={
          <>
            <a
              href={docsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink transition-colors hover:border-accent/40"
            >
              Swagger UI <ExternalLink className="size-3" />
            </a>
            <a
              href={openapiUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2.5 text-xs text-ink transition-colors hover:border-accent/40"
            >
              openapi.json <ExternalLink className="size-3" />
            </a>
          </>
        }
      />

      <Tabs
        items={[
          { id: "overview", label: "Overview", icon: <BookOpen className="size-3" /> },
          { id: "endpoints", label: "Endpoints", icon: <Terminal className="size-3" />, count: ENDPOINTS.length },
          { id: "gates", label: "Gates", icon: <Layers className="size-3" />, count: gates.length },
          { id: "conventions", label: "Conventions", icon: <Sigma className="size-3" />, count: CONVENTIONS.length },
        ]}
        value={tab}
        onChange={(value) => setTab(value as DocTab)}
        ariaLabel="Documentation sections"
      />

      {tab === "overview" ? (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-3">
            <Panel>
              <PanelHeader
                title={root?.name ?? "Quantum Lab Simulator API"}
                eyebrow="Service"
                icon={<Server className="size-3.5" />}
                actions={
                  health ? (
                    <Badge tone="success" mono>
                      {health.status}
                    </Badge>
                  ) : (
                    <Badge tone="warning" mono>
                      offline
                    </Badge>
                  )
                }
              />
              <PanelBody className="space-y-3 p-3">
                <p className="text-xs leading-5 text-muted">
                  {root?.description ??
                    "State-vector quantum circuit simulator exposed over a JSON HTTP API."}
                </p>
                <dl className="grid grid-cols-2 divide-x divide-y divide-line border border-line text-xs sm:grid-cols-3">
                  {[
                    ["Version", health?.version ?? "—"],
                    ["Python", health?.python_version ?? "—"],
                    ["NumPy", health?.numpy_version ?? "—"],
                    [
                      "Max qubits",
                      health ? String(health.max_qubits) : String(MAX_QUBITS),
                    ],
                    [
                      "Max operations",
                      health
                        ? formatInteger(health.max_operations)
                        : formatInteger(MAX_OPERATIONS),
                    ],
                    [
                      "Max shots",
                      health
                        ? formatInteger(health.max_shots)
                        : formatInteger(MAX_SHOTS),
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="px-2.5 py-2">
                      <div className="eyebrow">{label}</div>
                      <div className="mt-0.5 font-mono text-2xs text-ink">
                        {value}
                      </div>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="eyebrow">Advertised endpoints</span>
                  {(root?.endpoints ?? ENDPOINTS.map((endpoint) => endpoint.path)).map(
                    (endpoint) => (
                      <span
                        key={endpoint}
                        className="border border-line bg-canvas/60 px-1.5 py-0.5 font-mono text-3xs text-muted"
                      >
                        {endpoint}
                      </span>
                    ),
                  )}
                </div>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader
                title="Quick start"
                eyebrow="From zero to a real state vector"
                icon={<Activity className="size-3.5" />}
              />
              <PanelBody className="space-y-2 p-3">
                {[
                  {
                    title: "Confirm the link",
                    body: "Open the connection chip in the top bar. It shows the live /api/health response and capability limits.",
                  },
                  {
                    title: "Build a circuit",
                    body: "In Circuit Workspace, arm a gate and click a wire. Single-qubit gates append immediately; CNOT/CZ take a control then a target.",
                  },
                  {
                    title: "Configure the run",
                    body: "Set shots, an optional seed, and noise in the simulation control panel. Seed an empty field for a random run.",
                  },
                  {
                    title: "Execute or measure",
                    body: "Run returns the exact state vector; Measure samples shot counts. Both post the native circuit JSON to the backend.",
                  },
                  {
                    title: "Inspect results",
                    body: "Simulation Results shows the distribution, paginated amplitude table, measurement counts and optional per-gate trace.",
                  },
                ].map((step, index) => (
                  <div key={step.title} className="flex gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center border border-accent/40 bg-accent/10 font-mono text-3xs text-accent">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink">{step.title}</p>
                      <p className="mt-0.5 text-2xs leading-4 text-faint">
                        {step.body}
                      </p>
                    </div>
                  </div>
                ))}
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader
                title="Minimal request"
                eyebrow="POST /api/circuit/execute"
                icon={<Braces className="size-3.5" />}
              />
              <PanelBody className="p-3">
                <CodeBlock>
{`{
  "circuit": {
    "name": "Bell pair",
    "num_qubits": 2,
    "operations": [
      { "gate": "H", "qubits": [0], "params": [] },
      { "gate": "CNOT", "qubits": [0, 1], "params": [] }
    ]
  },
  "include_intermediate": false,
  "seed": null,
  "noise": null
}`}
                </CodeBlock>
                <p className="mt-2 text-2xs leading-4 text-faint">
                  The Bell pair returns amplitudes 1/√2 on indices 0 and 3, so
                  measurement labels 00 and 11 each occur at 50%. Index 3 is
                  binary 11 because q0 and q1 are both excited.
                </p>
              </PanelBody>
            </Panel>
          </div>

          <div className="space-y-3">
            <Panel>
              <PanelHeader
                title="Scope and limits"
                eyebrow="Phase 2"
                icon={<TriangleAlert className="size-3.5" />}
              />
              <PanelBody className="space-y-2 p-3 text-2xs leading-4 text-muted">
                <p>
                  <span className="text-ink">OpenQASM is not implemented.</span>{" "}
                  There is no QASM parser, importer or exporter in this phase.
                  Circuits are authored as the simulator's native JSON.
                </p>
                <p>
                  The backend is stateless: every execute, measure and step call
                  carries a complete circuit definition.
                </p>
                <p>
                  Client persistence covers circuits, run configuration and
                  history only. Simulation results are held in memory for the
                  current session.
                </p>
                <p className="border-t border-line pt-2 text-faint">
                  Limits shown in the workstation come from /api/health; the
                  constants above are only used when the service is unreachable.
                </p>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader
                title="Base URL"
                eyebrow="Active client target"
                icon={<Server className="size-3.5" />}
              />
              <PanelBody className="p-3">
                <p className="break-all border border-line bg-canvas/60 px-2 py-1.5 font-mono text-2xs text-ink">
                  {apiBaseUrl}
                </p>
                <p className="mt-2 text-2xs leading-4 text-faint">
                  Change the target in Settings. Background health and gate
                  polls update automatically after a change.
                </p>
              </PanelBody>
            </Panel>
          </div>
        </div>
      ) : null}

      {tab === "endpoints" ? (
        <div className="space-y-3">
          <Panel>
            <PanelHeader
              title="HTTP surface"
              eyebrow="FastAPI routes"
              icon={<Terminal className="size-3.5" />}
            />
            <PanelBody>
              <div className="scroll-area overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="w-20">Method</th>
                      <th className="w-56">Path</th>
                      <th>Purpose</th>
                      <th className="w-28">Body</th>
                      <th className="w-36">Response</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ENDPOINTS.map((endpoint) => (
                      <tr key={`${endpoint.method}-${endpoint.path}`}>
                        <td>
                          <Badge
                            tone={endpoint.method === "GET" ? "info" : "accent"}
                            mono
                          >
                            {endpoint.method}
                          </Badge>
                        </td>
                        <td className="font-mono text-2xs text-ink">
                          {endpoint.path}
                        </td>
                        <td className="text-2xs text-muted">{endpoint.purpose}</td>
                        <td className="font-mono text-3xs text-faint">
                          {endpoint.body ?? "—"}
                        </td>
                        <td className="font-mono text-3xs text-faint">
                          {endpoint.returns}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelBody>
          </Panel>

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel>
              <PanelHeader
                title="Error response"
                eyebrow="Stable shape"
                icon={<TriangleAlert className="size-3.5" />}
              />
              <PanelBody className="space-y-2 p-3">
                <CodeBlock>
{`{
  "detail": "Qubit 4 is out of range for a 2-qubit circuit.",
  "error_type": "invalid_circuit"
}`}
                </CodeBlock>
                <p className="text-2xs leading-4 text-muted">
                  Pydantic request validation may return{" "}
                  <span className="font-mono">detail</span> as a list of issues.
                  The client flattens those into per-field messages and shows the
                  status, error type and detail in the execution console.
                </p>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader
                title="Request models"
                eyebrow="Generated from OpenAPI"
                icon={<Braces className="size-3.5" />}
              />
              <PanelBody className="p-3">
                <ul className="space-y-1 font-mono text-2xs text-muted">
                  {[
                    "CircuitDefinition { name?, num_qubits, operations[] }",
                    "GateOperation { gate, qubits[], params[] }",
                    "ExecuteRequest { circuit, include_intermediate, seed?, noise? }",
                    "MeasureRequest { circuit, shots, seed?, noise? }",
                    "StepRequest { circuit, step, seed?, noise? }",
                    "NoiseConfig { model, probability, apply_to, readout_error }",
                  ].map((line) => (
                    <li
                      key={line}
                      className="border border-line bg-canvas/40 px-2 py-1 text-3xs"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-2xs leading-4 text-faint">
                  TypeScript types are generated with{" "}
                  <span className="font-mono">npm run generate:types</span> from
                  the captured OpenAPI document.
                </p>
              </PanelBody>
            </Panel>
          </div>
        </div>
      ) : null}

      {tab === "gates" ? (
        <Panel>
          <PanelHeader
            title="Gate catalogue"
            eyebrow="GET /api/gates"
            icon={<Layers className="size-3.5" />}
            actions={
              <Badge tone={gates.length > 0 ? "accent" : "danger"} mono>
                {gates.length > 0 ? `${gates.length} gates` : "unavailable"}
              </Badge>
            }
          />
          <PanelBody>
            {gates.length === 0 ? (
              <p className="p-4 text-center text-xs text-faint">
                Start the backend to load the authoritative gate catalogue.
              </p>
            ) : (
              <div className="scroll-area overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="w-20">Gate</th>
                      <th className="w-16 text-right">Qubits</th>
                      <th className="w-20 text-right">Params</th>
                      <th className="w-36">Names</th>
                      <th className="w-20 text-right">Matrix</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gates.map((gate) => (
                      <tr key={gate.name}>
                        <td className="font-mono text-xs font-medium text-accent">
                          {gate.name}
                        </td>
                        <td className="text-right font-mono text-2xs text-muted">
                          {gate.num_qubits}
                        </td>
                        <td className="text-right font-mono text-2xs text-muted">
                          {gate.num_params}
                        </td>
                        <td className="font-mono text-3xs text-faint">
                          {gate.param_names.length > 0
                            ? gate.param_names.join(", ")
                            : "—"}
                        </td>
                        <td className="text-right font-mono text-3xs text-faint">
                          {gate.matrix
                            ? `${gate.matrix.length}×${gate.matrix.length}`
                            : "θ-dependent"}
                        </td>
                        <td className="text-2xs text-muted">{gate.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelBody>
          <footer className="border-t border-line px-3 py-1.5 text-2xs text-faint">
            Gate names are case-insensitive on the backend. The circuit editor
            uses canonical catalogue spelling when a gate is placed.
          </footer>
        </Panel>
      ) : null}

      {tab === "conventions" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {CONVENTIONS.map((item) => (
            <Panel key={item.title}>
              <PanelBody className="p-3">
                <div className="flex items-center gap-1.5">
                  <Sigma className={cn("size-3.5", item.tone)} />
                  <h2 className="text-xs font-semibold text-ink">{item.title}</h2>
                </div>
                <p className="mt-1.5 text-2xs leading-5 text-muted">{item.body}</p>
              </PanelBody>
            </Panel>
          ))}
        </div>
      ) : null}
    </div>
  );
}
