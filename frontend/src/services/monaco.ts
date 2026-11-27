import { loader } from "@monaco-editor/react";
import * as monacoApi from "monaco-editor/editor/editor.api";
import { jsonDefaults } from "monaco-editor/languages/features/json/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/language/json/json.worker?worker";

interface MonacoEnvironmentLike {
  getWorker: (moduleId: string, label: string) => Worker;
}

// Bundle Monaco locally so the workstation never depends on a CDN.
(self as unknown as { MonacoEnvironment: MonacoEnvironmentLike }).MonacoEnvironment =
  {
    getWorker(_moduleId, label) {
      if (label === "json") return new JsonWorker();
      return new EditorWorker();
    },
  };

// The editor API namespace is structurally the same object the loader expects.
loader.config({
  monaco: monacoApi as unknown as typeof import("monaco-editor"),
});

export const monaco = monacoApi;
export { jsonDefaults };

export const QLS_THEME = "qls-dark";

/** Register the restrained graphite/cyan editor theme once. */
export function ensureEditorTheme(): void {
  if (monaco.editor.getEditors().length > 0) return;
  monaco.editor.defineTheme(QLS_THEME, {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "string.key.json", foreground: "7dd3fc" },
      { token: "string.value.json", foreground: "6ee7b7" },
      { token: "number", foreground: "fbbf24" },
      { token: "keyword.json", foreground: "22d3ee" },
      { token: "delimiter.bracket.json", foreground: "93a3b5" },
      { token: "delimiter.comma.json", foreground: "64748b" },
      { token: "delimiter.colon.json", foreground: "64748b" },
      { token: "comment", foreground: "64748b", fontStyle: "italic" },
    ],
    colors: {
      "editor.background": "#080b0f",
      "editor.foreground": "#e4ecf4",
      "editorLineNumber.foreground": "#3f4d5e",
      "editorLineNumber.activeForeground": "#22d3ee",
      "editorCursor.foreground": "#22d3ee",
      "editor.selectionBackground": "#155e754d",
      "editor.inactiveSelectionBackground": "#155e7526",
      "editor.lineHighlightBackground": "#121820",
      "editorIndentGuide.background1": "#202a35",
      "editorIndentGuide.activeBackground1": "#2d3b49",
      "editorBracketMatch.background": "#155e7540",
      "editorBracketMatch.border": "#22d3ee66",
      "editorWidget.background": "#0d1218",
      "editorWidget.border": "#2d3b49",
      "editorSuggestWidget.background": "#0d1218",
      "editorSuggestWidget.border": "#2d3b49",
      "editorSuggestWidget.selectedBackground": "#155e7540",
      "editorHoverWidget.background": "#0d1218",
      "editorHoverWidget.border": "#2d3b49",
      "editorError.foreground": "#f26d6d",
      "editorWarning.foreground": "#f5b544",
      "editorOverviewRuler.border": "#00000000",
      "scrollbarSlider.background": "#2d3b4980",
      "scrollbarSlider.hoverBackground": "#3f4d5ecc",
      "scrollbarSlider.activeBackground": "#64748bcc",
    },
  });
}

/** Build a JSON schema from the live gate catalogue. */
export function circuitJsonSchema(gateNames: string[]): Record<string, unknown> {
  return {
    $schema: "http://json-schema.org/draft-07/schema#",
    title: "Quantum circuit definition",
    type: "object",
    additionalProperties: false,
    required: ["num_qubits", "operations"],
    properties: {
      name: {
        type: "string",
        description: "Optional human-readable circuit name.",
      },
      num_qubits: {
        type: "integer",
        minimum: 1,
        maximum: 12,
        description: "Register width. Qubit 0 is the least significant state bit.",
      },
      operations: {
        type: "array",
        maxItems: 500,
        description:
          "Operations applied in list order, starting from |0…0⟩. New gates append at the end.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["gate", "qubits"],
          properties: {
            gate: {
              type: "string",
              enum: gateNames,
              description:
                "Gate name (case-insensitive on the backend). For CNOT/CZ qubits[0] is the control.",
            },
            qubits: {
              type: "array",
              items: { type: "integer", minimum: 0, maximum: 11 },
              minItems: 1,
              maxItems: 2,
              description:
                "Qubit operands. CNOT/CZ: [control, target]. Qubit 0 is the least significant bit.",
            },
            params: {
              type: "array",
              items: { type: "number" },
              maxItems: 1,
              description:
                "Rotation angle in radians. Only RX, RY and RZ accept one parameter.",
            },
          },
        },
      },
    },
  };
}
