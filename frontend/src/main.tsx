import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { AppErrorBoundary } from "@/components/layout/AppErrorBoundary";
import { createQueryClient } from "@/services/queryClient";
import { logEntry } from "@/store/console";
import { useSettingsStore } from "@/store/settings";

const queryClient = createQueryClient();

logEntry({
  level: "info",
  message: "Quantum Lab Simulator workstation initialised",
  detail: `mode ${import.meta.env.MODE} · API ${useSettingsStore.getState().apiBaseUrl}`,
});

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root was not found in index.html");
}

createRoot(container).render(
  <StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
