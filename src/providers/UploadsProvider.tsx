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

function refusal(cause: unknown) {
  return cause instanceof ApiError && cause.status >= 400 && cause.status < 500;
}

export function UploadsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const drafts = useRef(new Map<string, UploadDraft>());
  const running = useRef(new Map<string, AbortController>());
  const thumbs = useRef(new Map<string, string>());
  const gone = useRef(new Set<string>());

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
          retryable: !refusal(cause),
        });
      } finally {
        running.current.delete(id);
      }
    },
    [drop, patch, queryClient, toast],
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
      running.current.get(id)?.abort();
      drop(id);
      window.setTimeout(() => gone.current.delete(id), 0);
    },
    [drop],
  );

  const value = useMemo<UploadsValue>(
    () => ({ jobs, start, retry, dismiss }),
    [dismiss, jobs, retry, start],
  );

  return (
    <UploadsContext.Provider value={value}>{children}</UploadsContext.Provider>
  );
}
