import { ArrowLeft, Compass, LayoutDashboard, SearchX } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Panel, PanelBody } from "@/components/ui/Panel";

export function NotFoundPage() {
  const location = useLocation();

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <Panel className="w-full max-w-lg">
        <PanelBody className="space-y-4 p-6 text-center">
          <div className="mx-auto flex size-10 items-center justify-center border border-line-strong bg-raised text-faint">
            <SearchX className="size-5" />
          </div>
          <div>
            <p className="eyebrow">Routing error · 404</p>
            <h1 className="mt-1 text-lg font-semibold tracking-tight text-ink">
              No such workstation view
            </h1>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-muted">
              Nothing is mounted at{" "}
              <span className="font-mono text-ink">{location.pathname}</span>.
              The backend was not contacted.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <Link
              to="/"
              className="inline-flex h-8 items-center gap-1.5 border border-accent/70 bg-accent px-3 text-xs font-medium text-canvas transition-colors hover:bg-accent/90"
            >
              <LayoutDashboard className="size-3.5" /> Dashboard
            </Link>
            <Link
              to="/circuit"
              className="inline-flex h-8 items-center gap-1.5 border border-line-strong bg-raised px-3 text-xs text-ink transition-colors hover:border-accent/40"
            >
              <Compass className="size-3.5" /> Circuit workspace
            </Link>
            <Button
              variant="ghost"
              size="md"
              onClick={() => window.history.back()}
              icon={<ArrowLeft className="size-3.5" />}
            >
              Go back
            </Button>
          </div>
        </PanelBody>
      </Panel>
    </div>
  );
}
