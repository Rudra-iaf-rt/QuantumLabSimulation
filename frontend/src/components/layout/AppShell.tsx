import { Outlet } from "react-router-dom";
import { ConsoleDock } from "./ConsoleDock";
import { Inspector } from "./Inspector";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { ToastHost } from "@/components/ui/ToastHost";
import { useSettingsStore } from "@/store/settings";
import { cn } from "@/utils/cn";

export function AppShell() {
  const density = useSettingsStore((state) => state.density);
  const reduceMotion = useSettingsStore((state) => state.reduceMotion);

  return (
    <div
      className={cn(
        "flex h-dvh min-h-0 flex-col overflow-hidden bg-canvas text-ink",
        reduceMotion && "reduce-motion",
      )}
      data-density={density}
    >
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1">
            <main
              id="main-content"
              className="scroll-area min-w-0 flex-1 overflow-y-auto"
            >
              <Outlet />
            </main>
            <Inspector />
          </div>
          <ConsoleDock />
        </div>
      </div>
      <ToastHost />
    </div>
  );
}
