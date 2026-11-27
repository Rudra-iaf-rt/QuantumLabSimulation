import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import {
  createBrowserRouter,
  RouterProvider,
  useRouteError,
} from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardPage } from "@/pages/DashboardPage";
import { CircuitWorkspacePage } from "@/pages/CircuitWorkspacePage";
import { ResultsPage } from "@/pages/ResultsPage";
import { AlgorithmsPage } from "@/pages/AlgorithmsPage";
import { DocumentationPage } from "@/pages/DocumentationPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { LoadingState } from "@/components/ui/States";

const CodeEditorPage = lazy(() =>
  import("@/pages/CodeEditorPage").then((module) => ({
    default: module.CodeEditorPage,
  })),
);

function EditorFallback() {
  return (
    <div className="p-4">
      <LoadingState label="Loading Monaco editor and JSON language service…" rows={4} />
    </div>
  );
}

function RouteError() {
  const error = useRouteError();
  const message =
    error instanceof Error ? error.message : "The route failed to render.";
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-lg border border-danger/40 bg-surface p-4">
        <p className="eyebrow text-danger">Route error</p>
        <h1 className="mt-1 text-sm font-semibold text-ink">
          This view could not be rendered
        </h1>
        <p className="mt-1.5 text-xs leading-5 text-muted">{message}</p>
        <a
          href="/"
          className="mt-3 inline-flex h-8 items-center border border-line-strong bg-raised px-3 text-xs text-ink hover:border-accent/40"
        >
          Return to dashboard
        </a>
      </div>
    </div>
  );
}

function SuspenseRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<EditorFallback />}>{children}</Suspense>;
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "circuit", element: <CircuitWorkspacePage /> },
      {
        path: "editor",
        element: (
          <SuspenseRoute>
            <CodeEditorPage />
          </SuspenseRoute>
        ),
      },
      { path: "results", element: <ResultsPage /> },
      { path: "algorithms", element: <AlgorithmsPage /> },
      { path: "docs", element: <DocumentationPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
