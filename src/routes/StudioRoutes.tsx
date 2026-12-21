import { createContext, lazy, Suspense, useContext, useState, type ReactNode } from "react";
import { Route, Routes, useLocation, useNavigate, type Location } from "react-router-dom";
import { ProtectedRoute } from "./ProtectedRoute";
import type { StudioResult } from "@/features/editor/ClipEditor";
import { tr } from "@/i18n/live";

const StudioPage = lazy(() => import("@/features/editor/ClipEditor").then(m => ({ default: m.ClipEditor })));
const path = "/app/studio";
const emptyFiles: File[] = [];

type Launch = (files: File[], onDone: (result: StudioResult) => void) => void;
type Session = { from: Location; files: File[]; onDone: Parameters<Launch>[1] };
const StudioContext = createContext<{ launch: Launch; editing: boolean } | null>(null);

export function useStudio() {
  return useContext(StudioContext);
}

// Keep the originating route mounted so local form fields, object URLs and files
// survive the round trip. History contains only a key, never a file or a callback.
export function StudioRoutes({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [previous, setPrevious] = useState(location.key);
  const inStudio = location.pathname === path;
  const editing = inStudio && !!session && location.state?.studioFrom === session.from.key;
  if (location.key !== previous) {
    setPrevious(location.key);
    if (!editing && session) setSession(null);
  }

  const launch: Launch = (files, onDone) => {
    setSession({ from: location, files, onDone });
    navigate(path, { state: { studioFrom: location.key } });
  };
  const page = (
    <ProtectedRoute>
      <Suspense fallback={<main className="grid h-dvh place-items-center bg-zinc-950 text-white" role="status">{tr("Loading Xelvic Studio…")}</main>}>
        <StudioPage
          open
          files={editing ? session.files : emptyFiles}
          onClose={() => editing ? navigate(-1) : navigate("/app/videos", { replace: true })}
          onDone={editing ? result => { session.onDone(result); navigate(-1); } : undefined}
        />
      </Suspense>
    </ProtectedRoute>
  );

  return (
    <StudioContext.Provider value={{ launch, editing }}>
      <div style={{ display: editing ? "none" : "contents" }}>
        <Routes location={editing ? session.from : location}>
          {children}
          <Route path={path} element={page} />
        </Routes>
      </div>
      {editing && <Routes><Route path={path} element={page} /></Routes>}
    </StudioContext.Provider>
  );
}
