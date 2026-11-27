import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  ArrowRight,
  Braces,
  Check,
  CircleAlert,
  Download,
  FileJson,
  FilePlus2,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type {
  CircuitDraft,
  NormalizedCircuitDefinition,
  ValidationIssue,
} from "@/types/domain";
import { useConnection, useGateCatalogueQuery } from "@/hooks/useBackend";
import { useSimulationRunner } from "@/features/simulation/useSimulationRunner";
import { useCircuitStore } from "@/store/circuit";
import { logEntry } from "@/store/console";
import { toast } from "@/store/toasts";
import {
  MAX_OPERATIONS,
  circuitDepth,
  definitionToOperations,
  formatCircuitJson,
  hasBlockingIssues,
  parseCircuitJson,
  validateCircuit,
} from "@/utils/circuit";
import { JSON_EXAMPLES } from "@/data/presets";
import { formatInteger } from "@/utils/format";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Select } from "@/components/ui/Field";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { Kbd } from "@/components/ui/Misc";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  QLS_THEME,
  circuitJsonSchema,
  ensureEditorTheme,
  jsonDefaults,
} from "@/services/monaco";

function draftFromDefinition(
  definition: NormalizedCircuitDefinition,
  source: CircuitDraft,
): CircuitDraft {
  const now = new Date().toISOString();
  return {
    id: source.id,
    name: definition.name?.trim() || source.name,
    numQubits: definition.num_qubits,
    operations: definitionToOperations(definition),
    createdAt: source.createdAt,
    updatedAt: now,
  };
}

function IssueRow({ issue }: { issue: ValidationIssue }) {
  return (
    <li
      className={cn(
        "border px-2 py-1 text-2xs leading-4",
        issue.severity === "error"
          ? "border-danger/25 bg-danger/5 text-danger/90"
          : "border-warning/25 bg-warning/5 text-warning/90",
      )}
    >
      <div className="flex items-start gap-1.5">
        {issue.severity === "error" ? (
          <CircleAlert className="mt-0.5 size-3 shrink-0" />
        ) : (
          <AlertTriangle className="mt-0.5 size-3 shrink-0" />
        )}
        <span className="min-w-0 break-words">
          <span className="font-mono text-3xs uppercase">{issue.path}</span>
          <span className="block">{issue.message}</span>
        </span>
      </div>
    </li>
  );
}

export function CodeEditorPage() {
  const navigate = useNavigate();
  const draft = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const applyDefinition = useCircuitStore((state) => state.applyDefinition);
  const importDefinition = useCircuitStore((state) => state.importDefinition);
  const gatesQuery = useGateCatalogueQuery();
  const connection = useConnection();
  const runner = useSimulationRunner();

  const gates = useMemo(
    () => gatesQuery.data?.data.gates ?? [],
    [gatesQuery.data],
  );
  const [text, setText] = useState("");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [exampleId, setExampleId] = useState<string>(JSON_EXAMPLES[0]?.id ?? "");
  const [confirmImport, setConfirmImport] = useState(false);
  const [editorReady, setEditorReady] = useState(false);
  const modelPath = useRef("inmemory://qls/circuit.json");

  const syncFromCircuit = useCallback(() => {
    if (!draft) return;
    setText(formatCircuitJson(draft));
    setLoadedId(draft.id);
  }, [draft]);

  useEffect(() => {
    if (!draft) return;
    if (loadedId === null) {
      syncFromCircuit();
      return;
    }
    if (loadedId !== draft.id) {
      syncFromCircuit();
    }
  }, [draft, loadedId, syncFromCircuit]);

  useEffect(() => {
    if (!editorReady || gates.length === 0) return;
    jsonDefaults.setDiagnosticsOptions({
      validate: true,
      allowComments: false,
      enableSchemaRequest: false,
      schemas: [
        {
          uri: "http://qls.local/circuit.schema.json",
          fileMatch: ["*"],
          schema: circuitJsonSchema(gates.map((gate) => gate.name)),
        },
      ],
    });
  }, [editorReady, gates]);

  const parsed = useMemo(() => parseCircuitJson(text), [text]);
  const candidate = useMemo(() => {
    if (!parsed.definition || !draft) return null;
    return draftFromDefinition(parsed.definition, draft);
  }, [parsed.definition, draft]);
  const issues = useMemo(
    () => (candidate ? validateCircuit(candidate, gates) : []),
    [candidate, gates],
  );
  const blocking = hasBlockingIssues(issues);
  const pristine = draft ? text === formatCircuitJson(draft) : true;
  const canRun =
    Boolean(parsed.definition) &&
    !blocking &&
    connection.status === "online" &&
    gates.length > 0 &&
    runner.isRunning === null;

  const formatDocument = () => {
    if (!parsed.definition) {
      toast({
        level: "error",
        title: "Cannot format",
        message: "Fix the JSON syntax before formatting.",
      });
      return;
    }
    setText(JSON.stringify(parsed.definition, null, 2));
  };

  const loadExample = (id: string) => {
    const example = JSON_EXAMPLES.find((item) => item.id === id);
    if (!example) return;
    setExampleId(id);
    setText(JSON.stringify(example.definition, null, 2));
    logEntry({
      level: "info",
      message: `Loaded JSON example · ${example.label}`,
      detail: "Not yet applied to the active circuit.",
    });
  };

  const apply = () => {
    if (!parsed.definition || !candidate) return;
    applyDefinition(parsed.definition);
    setText(formatCircuitJson(candidate));
    toast({
      level: "success",
      title: "Circuit updated",
      message: `${parsed.definition.operations.length} operation(s) applied to ${draft?.name ?? "the active circuit"}.`,
    });
    logEntry({
      level: "success",
      message: "JSON definition applied to active circuit",
      detail: `${parsed.definition.num_qubits} qubits · ${parsed.definition.operations.length} operations`,
    });
  };

  const importAsNew = () => {
    if (!parsed.definition) return;
    const id = importDefinition(parsed.definition);
    setLoadedId(id);
    setText(JSON.stringify(parsed.definition, null, 2));
    setConfirmImport(false);
    toast({
      level: "success",
      title: "Circuit imported",
      message: parsed.definition.name ?? "Imported circuit",
    });
    logEntry({
      level: "success",
      message: "JSON definition imported as a new circuit",
      detail: `${parsed.definition.num_qubits} qubits · ${parsed.definition.operations.length} operations`,
    });
  };

  const run = async (kind: "execute" | "measure") => {
    if (!candidate) return;
    const stored = await runner.run(kind, { draft: candidate });
    if (stored) navigate("/results");
  };

  const download = () => {
    if (!parsed.definition) return;
    const blob = new Blob([JSON.stringify(parsed.definition, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(parsed.definition.name ?? "circuit")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const gateCount = parsed.definition?.operations.length ?? 0;

  return (
    <div className="flex min-h-full flex-col">
      <div className="border-b border-line p-3 sm:p-4">
        <PageHeader
          eyebrow="Code editor / circuit JSON"
          title="Circuit definition editor"
          description="Author the exact payload accepted by POST /api/circuit/execute. Monaco validates the document against the live gate catalogue. Apply to the active circuit, import as a new one, or execute the definition directly."
          meta={
            <>
              <Badge tone="neutral" mono>
                {gateCount} operations
              </Badge>
              <Badge tone="neutral" mono>
                {parsed.definition?.num_qubits ?? "—"} qubits
              </Badge>
              <Badge tone={pristine ? "neutral" : "warning"} mono>
                {pristine ? "in sync" : "modified"}
              </Badge>
              <Badge tone={blocking ? "danger" : "success"} mono>
                {blocking ? "invalid" : "valid"}
              </Badge>
            </>
          }
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={syncFromCircuit}
                icon={<RotateCcw className="size-3.5" />}
              >
                Reload
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={formatDocument}
                icon={<Sparkles className="size-3.5" />}
              >
                Format
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!parsed.definition || pristine}
                onClick={apply}
                icon={<Check className="size-3.5" />}
              >
                Apply
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!canRun}
                loading={runner.isRunning === "execute"}
                onClick={() => void run("execute")}
                icon={<Play className="size-3.5" />}
              >
                Execute
              </Button>
            </>
          }
        />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 p-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel className="min-h-[26rem] overflow-hidden">
          <PanelHeader
            title="circuit.json"
            eyebrow="JSON · schema-aware"
            icon={<Braces className="size-3.5" />}
            actions={
              <>
                <span className="hidden font-mono text-3xs text-faint sm:inline">
                  {formatInteger(text.length)} chars
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Download circuit JSON"
                  disabled={!parsed.definition}
                  onClick={download}
                  icon={<Download className="size-3.5" />}
                />
              </>
            }
          />
          <PanelBody className="min-h-0">
            <Editor
              path={modelPath.current}
              language="json"
              theme={QLS_THEME}
              value={text}
              onChange={(value) => setText(value ?? "")}
              beforeMount={() => ensureEditorTheme()}
              onMount={() => setEditorReady(true)}
              loading={
                <div className="flex h-full items-center justify-center font-mono text-2xs text-faint">
                  Loading Monaco editor…
                </div>
              }
              options={{
                fontFamily:
                  '"IBM Plex Mono", "Cascadia Code", Consolas, monospace',
                fontSize: 12,
                lineHeight: 19,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                insertSpaces: true,
                wordWrap: "on",
                renderLineHighlight: "line",
                renderWhitespace: "selection",
                guides: { indentation: true },
                bracketPairColorization: { enabled: true },
                smoothScrolling: false,
                padding: { top: 10, bottom: 10 },
                scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
                suggest: { showWords: false },
                quickSuggestions: { other: true, comments: false, strings: true },
                fixedOverflowWidgets: true,
              }}
            />
          </PanelBody>
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-raised/20 px-2.5 py-1 font-mono text-3xs text-faint">
            <span className="flex items-center gap-1.5">
              <FileJson className="size-3" />
              {parsed.definition
                ? `${parsed.definition.num_qubits} qubits · ${parsed.definition.operations.length}/${MAX_OPERATIONS} operations · depth ${
                    candidate ? circuitDepth(candidate) : 0
                  }`
                : "JSON not yet parseable"}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>Ctrl</Kbd>+<Kbd>↵</Kbd> executes from the workspace
            </span>
          </footer>
        </Panel>

        <div className="space-y-3">
          <Panel>
            <PanelHeader
              title="Validation"
              eyebrow="Structural + catalogue"
              icon={<AlertTriangle className="size-3.5" />}
              actions={
                <Badge tone={blocking ? "danger" : issues.length ? "warning" : "success"}>
                  {blocking
                    ? "blocked"
                    : issues.length
                      ? `${issues.length} warning${issues.length === 1 ? "" : "s"}`
                      : "clean"}
                </Badge>
              }
            />
            <PanelBody>
              {parsed.error ? (
                <div className="border-b border-danger/30 bg-danger/5 px-3 py-2 font-mono text-2xs leading-4 text-danger">
                  {parsed.error}
                </div>
              ) : null}
              {issues.length === 0 && !parsed.error ? (
                <p className="border-b border-success/20 bg-success/5 px-3 py-2 text-2xs text-success">
                  Document satisfies the backend contract and live gate
                  catalogue.
                </p>
              ) : (
                <ul className="scroll-area max-h-64 space-y-1 p-2">
                  {issues.map((issue, index) => (
                    <IssueRow key={`${issue.path}-${index}`} issue={issue} />
                  ))}
                </ul>
              )}
              {parsed.definition ? (
                <dl className="grid grid-cols-[5.5rem_1fr] border-t border-line text-2xs">
                  {[
                    ["Name", parsed.definition.name ?? "—"],
                    ["Qubits", String(parsed.definition.num_qubits)],
                    ["Operations", String(parsed.definition.operations.length)],
                    [
                      "Parametric",
                      String(
                        parsed.definition.operations.filter(
                          (operation) => (operation.params ?? []).length > 0,
                        ).length,
                      ),
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="border-t border-line px-2 py-1 font-mono text-3xs uppercase text-faint first:border-t-0">
                        {label}
                      </dt>
                      <dd className="truncate border-t border-line px-2 py-1 font-mono text-3xs text-ink first:border-t-0">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Examples"
              eyebrow="Verified definitions"
              icon={<FilePlus2 className="size-3.5" />}
            />
            <PanelBody className="space-y-2 p-3">
              <Field label="Load example" htmlFor="json-example">
                <Select
                  id="json-example"
                  value={exampleId}
                  onChange={(event) => loadExample(event.target.value)}
                >
                  {JSON_EXAMPLES.map((example) => (
                    <option key={example.id} value={example.id}>
                      {example.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="text-2xs leading-4 text-faint">
                {JSON_EXAMPLES.find((example) => example.id === exampleId)
                  ?.description ?? "Select a definition to load into the editor."}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!parsed.definition || pristine}
                  onClick={apply}
                  icon={<Upload className="size-3" />}
                  className="justify-center"
                >
                  Apply
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!parsed.definition}
                  onClick={() => setConfirmImport(true)}
                  icon={<FilePlus2 className="size-3" />}
                  className="justify-center"
                >
                  Import new
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canRun}
                  loading={runner.isRunning === "execute"}
                  onClick={() => void run("execute")}
                  icon={<Play className="size-3" />}
                  className="justify-center"
                >
                  Execute
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canRun}
                  loading={runner.isRunning === "measure"}
                  onClick={() => void run("measure")}
                  icon={<Ruler className="size-3" />}
                  className="justify-center"
                >
                  Measure
                </Button>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-center"
                onClick={() => navigate("/results")}
                icon={<ArrowRight className="size-3" />}
              >
                Open results
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Contract notes"
              eyebrow="Backend semantics"
              icon={<Braces className="size-3.5" />}
            />
            <PanelBody className="space-y-2 p-3 text-2xs leading-4 text-muted">
              <p>
                Operations apply in array order from |0…0⟩. The state index is
                little-endian (q0 = LSB); API bit strings print the most
                significant qubit first.
              </p>
              <p>
                <span className="font-mono text-ink">CNOT</span> /{" "}
                <span className="font-mono text-ink">CZ</span>:{" "}
                <span className="text-ink">qubits[0] = control</span>,{" "}
                qubits[1] = target. <span className="font-mono">RX</span>,{" "}
                <span className="font-mono">RY</span>,{" "}
                <span className="font-mono">RZ</span> take one radian parameter.
              </p>
              <p className="border-t border-line pt-2 text-faint">
                OpenQASM is not implemented. This editor authors the native
                simulator JSON contract only.
              </p>
            </PanelBody>
          </Panel>
        </div>
      </div>

      <Dialog
        open={confirmImport}
        onClose={() => setConfirmImport(false)}
        title="Import as a new circuit?"
        eyebrow="JSON editor"
        icon={<FilePlus2 className="size-4" />}
        description="A new locally persisted circuit is created and made active. The current circuit is left untouched."
        size="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmImport(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={importAsNew}
              icon={<FilePlus2 className="size-3.5" />}
            >
              Import circuit
            </Button>
          </>
        }
      >
        <p className="text-xs leading-5 text-muted">
          {parsed.definition
            ? `${parsed.definition.operations.length} operation(s) across ${parsed.definition.num_qubits} qubit(s) will be imported as “${
                parsed.definition.name ?? "Imported circuit"
              }”.`
            : "No valid definition is available."}
        </p>
      </Dialog>
    </div>
  );
}
