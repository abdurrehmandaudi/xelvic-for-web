import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { applyReport, UploadsContext } from "@/context/uploads";
import type {
  UploadDraft,
  UploadJob,
  UploadReport,
  UploadsValue,
} from "@/context/uploads";
import { useToast } from "@/hooks/useToast";
import { ApiError, errorMessage } from "@/utils/errors";
import type { Drop } from "@/types/api";

/**
 * Permanent client refusals should stop the retry affordance, but timeout and
 * throttling responses are transient even though they use a 4xx status.
 * Keeping those jobs retryable is important for uploads because a 408/425/429
 * otherwise leaves the user with a failed item that cannot be recovered from
 * the upload tray.
 */
export function isUploadRefusal(cause: unknown) {
  if (!(cause instanceof ApiError) || cause.status < 400 || cause.status >= 500) return false;
  return cause.status !== 408 && cause.status !== 425 && cause.status !== 429;
}

/** Dispose a queued draft at most once, even if success and dismissal race. */
export async function disposeUploadDraftOnce(registry: WeakSet<object>, draft: UploadDraft) {
  if (!draft.dispose || registry.has(draft)) return;
  registry.add(draft);
  try {
    await draft.dispose();
  } catch {
    // Disposal is best-effort; upload state must still settle.
  }
}

/** Keep a rapid double-click from starting two posts for the same queued job. */
export function canRetryUpload(running: ReadonlyMap<string, unknown>, id: string) {
  return !running.has(id);
}

export function UploadsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const drafts = useRef(new Map<string, UploadDraft>());
  const running = useRef(new Map<string, AbortController>());
  const thumbs = useRef(new Map<string, string>());
  const gone = useRef(new Set<string>());
  const disposedDrafts = useRef(new WeakSet<object>());
  const disposeDraft = useCallback((draft: UploadDraft) => disposeUploadDraftOnce(disposedDrafts.current, draft), []);

  const patch = useCallback((id: string, answer: Partial<UploadJob>) => {
    if (gone.current.has(id)) return;
    setJobs((current) =>
      current.map((job) => (job.id === id ? { ...job, ...answer } : job)),
    );
  }, []);

  const drop = useCallback((id: string) => {
    const url = thumbs.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      thumbs.current.delete(id);
    }
    drafts.current.delete(id);
    running.current.delete(id);
    setJobs((current) => current.filter((job) => job.id !== id));
  }, []);

  const go = useCallback(
    async (id: string, draft: UploadDraft) => {
      const controller = new AbortController();
      running.current.set(id, controller);
      const report: UploadReport = (next) => {
        if (gone.current.has(id)) return;
        setJobs((current) =>
          current.map((job) => (job.id === id ? applyReport(job, next) : job)),
        );
      };
      try {
        const made = await draft.run(report, controller.signal);
        if (gone.current.has(id)) return;
        // A queued editor export is retained while its post is retryable, but
        // once the server accepts it the temporary OPFS/file-backed source is
        // no longer needed. Release it before the job is hidden so successful
        // publishes cannot accumulate orphan export leases.
        await disposeDraft(draft);
        await queryClient.invalidateQueries({ queryKey: ["videos"] });
        await queryClient.invalidateQueries({ queryKey: ["drops"] });
        await queryClient.invalidateQueries({ queryKey: ["feed"] });
        toast({
          title:
            draft.kind === "video"
              ? "Video posted"
              : draft.kind === "vibe"
                ? "Vibe posted"
                : "Drop posted",
          tone: "success",
        });
        gone.current.add(id);
        window.setTimeout(() => {
          gone.current.delete(id);
          drop(id);
        }, 900);
        return made as Drop | null | undefined;
      } catch (cause) {
        if (controller.signal.aborted || gone.current.has(id)) return;
        const message = errorMessage(cause);
        patch(id, {
          failed: true,
          line: null,
          progress: null,
          trouble: message,
          retryable: !isUploadRefusal(cause),
        });
      } finally {
        running.current.delete(id);
      }
    },
    [disposeDraft, drop, patch, queryClient, toast],
  );

  const start = useCallback<UploadsValue["start"]>(
    (draft) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const url = draft.thumb ? URL.createObjectURL(draft.thumb) : null;
      if (url) thumbs.current.set(id, url);
      drafts.current.set(id, draft);
      setJobs((current) => [
        ...current,
        {
          id,
          kind: draft.kind,
          title: draft.title,
          words: draft.words,
          note: draft.note ?? null,
          thumbUrl: url,
          line: "Getting ready...",
          progress: 0,
          failed: false,
          trouble: null,
          retryable: true,
        },
      ]);
      void go(id, draft);
      return id;
    },
    [go],
  );

  const retry = useCallback(
    (id: string) => {
      if (!canRetryUpload(running.current, id)) return;
      const draft = drafts.current.get(id);
      if (!draft) return;
      patch(id, {
        failed: false,
        trouble: null,
        progress: 0,
        line: "Getting ready...",
      });
      void go(id, draft);
    },
    [go, patch],
  );

  const dismiss = useCallback(
    (id: string) => {
      gone.current.add(id);
      const draft = drafts.current.get(id);
      running.current.get(id)?.abort();
      // A cancelled export is intentionally retained while retry is possible.
      // Explicit dismissal is the terminal discard action, so release any
      // OPFS/file-backed lease owned by the queued draft as well.
      if (draft) void disposeDraft(draft);
      drop(id);
      window.setTimeout(() => gone.current.delete(id), 0);
    },
    [disposeDraft, drop],
  );

  const value = useMemo<UploadsValue>(
    () => ({ jobs, start, retry, dismiss }),
    [dismiss, jobs, retry, start],
  );

  return (
    <UploadsContext.Provider value={value}>{children}</UploadsContext.Provider>
  );
}
