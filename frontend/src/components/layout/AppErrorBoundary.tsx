import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { CircleAlert } from "lucide-react";

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled application error", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-dvh items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-lg border border-danger/40 bg-surface">
          <div className="flex items-center gap-2 border-b border-line bg-danger/10 px-4 py-3 text-danger">
            <CircleAlert className="size-4" />
            <h1 className="text-sm font-semibold">Workstation error</h1>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-xs leading-5 text-muted">
              The interface stopped rendering. No backend state was modified.
              Reload the workstation to recover.
            </p>
            <pre className="max-h-40 overflow-auto border border-line bg-canvas p-2 font-mono text-3xs text-danger/90">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-8 border border-accent/60 bg-accent px-3 text-xs font-medium text-canvas"
            >
              Reload workstation
            </button>
          </div>
        </div>
      </div>
    );
  }
}
